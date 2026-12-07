/**
 * Browser-facing routes for the video workspace. Every JSON outcome uses one
 * envelope: `{ ok: true, ... }` or `{ ok: false, error: { code, message } }`.
 * Media and frame responses are browser-native bytes; the analysis route is an
 * SSE stream so the page can show a model answer as it arrives.
 */

import { createReadStream } from 'node:fs'
import fsp from 'node:fs/promises'
import { Readable } from 'node:stream'
import { errorInfo, statusForError, VideoError } from './errors.js'
import { publicVideo } from './store.js'
import { parseRange } from './util.js'

const MAX_JSON_BYTES = 1024 * 1024

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function errorResponse(error) {
  const info = errorInfo(error)
  let status = statusForError(error)
  if (!Number.isInteger(status) || status < 400 || status > 599) status = 500
  return json({ ok: false, error: info }, status)
}

async function readJsonBody(request) {
  const text = await request.text()
  if (text.length > MAX_JSON_BYTES) throw new VideoError('body-too-large', '请求内容过大', 413)
  if (text.trim().length === 0) return {}
  let value
  try {
    value = JSON.parse(text)
  } catch {
    throw new VideoError('invalid-json', '请求内容不是有效 JSON')
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new VideoError('invalid-json', '请求内容必须是 JSON 对象')
  }
  return value
}

function guarded(handler, logger) {
  return async request => {
    try {
      return await handler(request)
    } catch (error) {
      if (!(error instanceof VideoError)) {
        logger?.warn?.(`[dsh-video-analyzer] route error: ${error instanceof Error ? error.stack ?? error.message : error}`)
      }
      return errorResponse(error)
    }
  }
}

/** Buffer a PNG/JPEG body with the right cache policy, or a HEAD without bytes. */
function imageResponse(request, data, cacheControl = 'private, max-age=3600') {
  const head = request.method === 'HEAD'
  return new Response(head ? null : data, {
    status: 200,
    headers: {
      'content-type': 'image/jpeg',
      'content-length': String(data.length),
      'cache-control': cacheControl,
    },
  })
}

/**
 * Stream one local file with a single HTTP Range; this is what makes the
 * normalized MP4 seekable in the browser.
 */
async function serveVideo(request, file, contentType) {
  let stat
  try {
    stat = await fsp.stat(file)
  } catch {
    throw new VideoError('media-missing', '视频文件不存在', 404)
  }
  const size = stat.size
  const head = request.method === 'HEAD'
  const rangeHeader = request.headers.get('range')
  const range = rangeHeader === null ? null : parseRange(rangeHeader, size)
  if (rangeHeader !== null && range === null) {
    return new Response(null, {
      status: 416,
      headers: { 'content-range': `bytes */${size}`, 'accept-ranges': 'bytes' },
    })
  }
  if (range !== null && range.unsatisfiable) {
    return new Response(null, {
      status: 416,
      headers: { 'content-range': `bytes */${size}`, 'accept-ranges': 'bytes' },
    })
  }
  const start = range?.start ?? 0
  const end = range?.end ?? size - 1
  const length = Math.max(0, end - start + 1)
  const headers = {
    'content-type': contentType,
    'content-length': String(length),
    'accept-ranges': 'bytes',
    'cache-control': 'private, max-age=3600',
  }
  if (range !== null) headers['content-range'] = `bytes ${start}-${end}/${size}`
  if (head || length === 0) return new Response(null, { status: range !== null ? 206 : 200, headers })
  const body = Readable.toWeb(createReadStream(file, { start, end }))
  return new Response(body, { status: range !== null ? 206 : 200, headers })
}

/**
 * Create every handler bound to the service.
 * @param {import('./service.mjs').VideoAnalyzerService} service
 * @param {{logger?: any}} [options]
 */
export function createHandlers(service, options = {}) {
  const logger = options.logger
  const store = service.store

  const videoFromQuery = request => {
    const url = new URL(request.url)
    const id = url.searchParams.get('id')
    if (id === null || id.length === 0) throw new VideoError('missing-video', '缺少视频 id')
    return store.getVideo(id)
  }

  /** GET /api/video-analyzer/state */
  const state = guarded(async () => {
    const snapshot = await service.state()
    return json({ ok: true, snapshot })
  }, logger)

  /** POST /api/video-analyzer/action */
  const action = guarded(async request => {
    const body = await readJsonBody(request)
    const name = String(body.action ?? '').trim()
    switch (name) {
      case 'import_url': {
        const video = await service.importUrl({ url: body.url, title: body.title })
        return json({ ok: true, message: '已加入队列', video: publicVideo(video), snapshot: await service.state() })
      }
      case 'import_path': {
        const video = await service.importPath({ path: body.path, title: body.title })
        return json({ ok: true, message: '已加入队列', video: publicVideo(video), snapshot: await service.state() })
      }
      case 'cancel': {
        const video = await service.cancel(String(body.id ?? ''))
        return json({ ok: true, message: '已取消', video: publicVideo(video), snapshot: await service.state() })
      }
      case 'retry': {
        const video = await service.retry(String(body.id ?? ''))
        return json({ ok: true, message: '已重新加入队列', video: publicVideo(video), snapshot: await service.state() })
      }
      case 'delete': {
        await service.remove(String(body.id ?? ''))
        return json({ ok: true, message: '已删除', snapshot: await service.state() })
      }
      case 'save_settings': {
        const settings = store.saveSettings(body.settings ?? {})
        service.settingsChanged()
        return json({ ok: true, message: '设置已保存', settings, snapshot: await service.state() })
      }
      case 'clear_cache': {
        await service.clearCache()
        return json({ ok: true, message: '帧缓存已清理', snapshot: await service.state() })
      }
      case 'resolve_chat': {
        const chat = await service.resolveChatRoute(true)
        return json({ ok: true, chat, snapshot: await service.state() })
      }
      case 'refresh': {
        return json({ ok: true, snapshot: await service.state() })
      }
      default:
        throw new VideoError('unknown-action', `未知操作：${name || '(空)'}`)
    }
  }, logger)

  /** POST /api/video-analyzer/upload?name=...&title=... */
  const upload = guarded(async request => {
    const url = new URL(request.url)
    const name = url.searchParams.get('name') ?? 'video'
    const title = url.searchParams.get('title') ?? ''
    const lengthHint = Number(request.headers.get('content-length')) || 0
    if (lengthHint > store.settings.maxUploadBytes) {
      throw new VideoError('upload-too-large', '视频文件超过配置的上传大小上限', 413)
    }
    if (request.body === null) throw new VideoError('upload-empty', '上传内容为空')
    const video = await service.receiveUpload({
      stream: request.body,
      name,
      title,
      lengthHint,
      signal: request.signal,
    })
    return json({ ok: true, video: publicVideo(video), snapshot: await service.state() })
  }, logger)

  /** GET /api/video-analyzer/media?id=... */
  const media = guarded(async request => {
    const video = videoFromQuery(request)
    if (video.status !== 'ready') throw new VideoError('video-not-ready', '视频尚未处理完成', 409)
    const file = store.proxyPath(video)
    if (file === null) throw new VideoError('media-missing', '代理视频不存在', 404)
    return serveVideo(request, file, 'video/mp4')
  }, logger)

  /** GET /api/video-analyzer/poster?id=... */
  const poster = guarded(async request => {
    const video = videoFromQuery(request)
    const file = store.posterPath(video)
    if (file === null) throw new VideoError('poster-missing', '还没有封面图', 404)
    return serveVideo(request, file, 'image/jpeg')
  }, logger)

  /** GET /api/video-analyzer/frame?id=&frame=|t=&width=&q= */
  const frame = guarded(async request => {
    const url = new URL(request.url)
    const video = videoFromQuery(request)
    const frame = await service.getFrame(video, {
      frame: url.searchParams.get('frame') ?? undefined,
      time: url.searchParams.get('t') ?? undefined,
      width: url.searchParams.get('width') ?? undefined,
      quality: url.searchParams.get('q') ?? undefined,
    })
    return imageResponse(request, frame.data)
  }, logger)

  /** GET /api/video-analyzer/frames?id=&startFrame=&endFrame=&count= */
  const frames = guarded(async request => {
    const url = new URL(request.url)
    const video = videoFromQuery(request)
    const list = service.frameList(video, {
      startFrame: url.searchParams.get('startFrame') ?? undefined,
      endFrame: url.searchParams.get('endFrame') ?? undefined,
      count: url.searchParams.get('count') ?? undefined,
      width: url.searchParams.get('width') ?? undefined,
    })
    return json({ ok: true, frames: list })
  }, logger)

  /** GET /api/video-analyzer/analyses?id=... */
  const analyses = guarded(async request => {
    const video = videoFromQuery(request)
    const items = await store.listAnalyses(video.id)
    return json({ ok: true, items })
  }, logger)

  /** GET /api/video-analyzer/models */
  const models = guarded(async () => {
    const value = await service.listChatModels()
    return json({ ok: true, ...value })
  }, logger)

  /** POST /api/video-analyzer/analyze — SSE stream of one analysis. */
  const analyze = guarded(async request => {
    const body = await readJsonBody(request)
    const videoId = String(body.videoId ?? '')
    if (videoId.length === 0) throw new VideoError('missing-video', '缺少视频 id')
    const encoder = new TextEncoder()
    const abort = new AbortController()
    const onAbort = () => abort.abort(request.signal.reason)
    if (request.signal.aborted) abort.abort(request.signal.reason)
    else request.signal.addEventListener('abort', onAbort, { once: true })
    let closed = false
    const stream = new ReadableStream({
      start(controller) {
        const send = event => {
          if (closed) return
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
          } catch {
            closed = true
            abort.abort()
          }
        }
        const close = () => {
          if (closed) return
          closed = true
          try {
            controller.close()
          } catch {
            // already closed by cancellation
          }
        }
        void (async () => {
          try {
            await service.analyze({
              videoId,
              mode: body.mode === 'range' ? 'range' : 'frame',
              frame: body.frame,
              time: body.time,
              startFrame: body.startFrame,
              endFrame: body.endFrame,
              count: body.count,
              question: body.question,
              language: body.language === 'en' ? 'en' : 'zh',
              signal: abort.signal,
              onEvent: send,
            })
          } catch (error) {
            const info = errorInfo(error)
            send({ type: 'error', error: info })
          } finally {
            request.signal.removeEventListener('abort', onAbort)
            close()
          }
        })()
      },
      cancel() {
        closed = true
        abort.abort()
      },
    })
    return new Response(stream, {
      status: 200,
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      },
    })
  }, logger)

  return { state, action, upload, media, poster, frame, frames, analyses, models, analyze }
}
