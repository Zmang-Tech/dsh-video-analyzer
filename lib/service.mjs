/**
 * VideoAnalyzerService: the one operation layer shared by the page and the
 * `video_analyzer` agent tool.
 *
 * It owns the import queue, the ffmpeg pipeline, frame extraction/caching, the
 * vision-model analysis stream, and the durable analysis history. Transport
 * concerns stay in routes.js; the page and the tool never duplicate media
 * logic.
 */

import fsp from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import {
  ACTIVE_STATUSES,
  ANALYSIS_FRAME_WIDTH,
  MAX_DURATION_SEC,
  MAX_TOOL_FRAMES,
  PREVIEW_FRAME_WIDTH,
} from './constants.js'
import { VideoError, errorInfo, shortError } from './errors.js'
import {
  extractFrame,
  extractPoster,
  jpegDimensions,
  prepareWritableFfmpeg,
  probeMedia,
  probeProxy,
  resolveMediaTools,
  transcodeToProxy,
} from './media.js'
import {
  clamp,
  frameFromTime,
  formatDuration,
  moveFile,
  normalizeFrame,
  positiveNumber,
  safeExtension,
  sanitizeTitle,
  sleep,
  titleFromSource,
} from './util.js'

const ACTIVE_JOB = new Set(['queued', 'running'])
const FRAME_CONCURRENCY = 2

/** Extract a useful message from an arbitrary failure. */
function failureMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

/** Return true for an abort-shaped failure. */
function isAbort(error) {
  return error instanceof VideoError
    ? error.code === 'canceled'
    : error?.name === 'AbortError' || error?.code === 'ABORT_ERR'
}

/** Raise one AbortController when any input signal aborts. */
function linkedController(signals) {
  const controller = new AbortController()
  for (const signal of signals) {
    if (!signal) continue
    if (signal.aborted) {
      controller.abort(signal.reason)
      break
    }
    signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true })
  }
  return controller
}

/** Run a promise with a timeout; the underlying operation is left to settle. */
function withTimeout(promise, ms, message) {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new VideoError('timeout', message, 504)), ms)
      timer.unref?.()
    }),
  ]).finally(() => clearTimeout(timer))
}

/** Compute evenly spread, unique frame indices for a range. */
export function spreadFrames(startFrame, endFrame, count) {
  const start = Math.min(startFrame, endFrame)
  const end = Math.max(startFrame, endFrame)
  const total = Math.max(1, Math.min(MAX_TOOL_FRAMES, Math.trunc(count) || 1))
  if (start === end) return [start]
  const indices = new Set()
  for (let index = 0; index < total; index += 1) {
    indices.add(total === 1 ? Math.round((start + end) / 2) : Math.round(start + ((end - start) * index) / (total - 1)))
  }
  return [...indices].sort((a, b) => a - b)
}

/** Human-readable timestamp `m:ss.mmm`. */
export function formatTimestamp(seconds) {
  const total = Math.max(0, Number(seconds) || 0)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${rest.toFixed(3).padStart(6, '0')}`
}

/** Build the user-facing analysis prompt for one frame set. */
export function buildAnalysisText(video, frames, question, language) {
  const languageName = language === 'en' ? 'English' : 'Simplified Chinese'
  const frameLines = frames.map(item => `- frame ${item.frame} at ${formatTimestamp(item.time)} (${item.time.toFixed(3)} s)`).join('\n')
  const questionText = typeof question === 'string' && question.trim().length > 0
    ? question.trim()
    : frames.length > 1
      ? 'Describe what happens across this segment: actions, changes, on-screen text, people, and objects in order.'
      : 'Describe what is happening in this frame in detail.'
  const modeLine = frames.length > 1
    ? 'The frames below are ordered samples from the requested segment; use them to trace the action and changes over time.'
    : 'The image below is the requested single frame.'
  return [
    `Video: "${video.title}"`,
    `Duration ${formatDuration(video.durationSec)}, ${video.width}x${video.height}, ${video.fps} fps, ${video.frameCount} frames.`,
    modeLine,
    frameLines,
    '',
    `Question: ${questionText}`,
    '',
    `Answer in ${languageName}. Ground every claim in visible evidence. Mention timestamps for segment answers, quote visible text exactly, and say when something is unclear instead of guessing.`,
  ].join('\n')
}

/** Default analysis system prompt. */
const ANALYSIS_SYSTEM = 'You are a meticulous video-frame analyst. You inspect the supplied frames as evidence, ' +
  'separate observation from inference, and answer the user\'s question directly. Never invent details that are not visible.'

/** One video workspace owner. */
export class VideoAnalyzerService {
  /**
   * @param {{ctx: any, store: import('./store.js').VideoStore, logger: any}} options
   */
  constructor(options) {
    this.ctx = options.ctx
    this.store = options.store
    this.logger = options.logger
    /** @type {Map<string, any>} */
    this.jobs = new Map()
    this.queue = []
    this.queueRunning = false
    /** @type {Map<string, {controller: AbortController, kind: string}>} */
    this.activations = new Map()
    /** @type {Map<string, Promise<any>>} */
    this.frameInflight = new Map()
    this.frameActive = 0
    this.frameWaiters = []
    this.toolsCache = { at: 0, value: null, pending: null }
    this.chatResolvedAt = 0
    this.chatStatus = null
    /** @type {Map<string, any>} */
    this.agents = new Map()
    this.latestAgent = null
    this.disposed = false
    this.modelListCache = { at: 0, value: null }
  }

  async init() {
    // Resolve binaries in the background so plugin activation never blocks on
    // a spawn; the first /state call awaits the same promise.
    this.toolsCache.pending = this.loadMediaTools().catch(error => {
      this.logger.warn(`[dsh-video-analyzer] tool resolution failed: ${shortError(error)}`)
      return null
    })
    void this.toolsCache.pending
  }

  // ---------------------------------------------------------------- tools --

  async loadMediaTools() {
    const value = await resolveMediaTools(this.store.settings)
    const ffmpeg = await prepareWritableFfmpeg(
      value.ffmpeg,
      path.join(this.store.dataDir, 'bin'),
      this.logger,
    )
    return {
      at: Date.now(),
      value: {
        ffmpeg: normalizeToolCapability(ffmpeg, { cached: ffmpeg.path !== value.ffmpeg.path }),
        ffprobe: normalizeToolCapability(value.ffprobe),
      },
    }
  }

  async mediaTools(force = false) {
    if (this.toolsCache.pending !== null) {
      const pending = this.toolsCache.pending
      this.toolsCache.pending = null
      const loaded = await pending.catch(() => null)
      if (loaded !== null) this.toolsCache.value = loaded
    }
    if (!force && this.toolsCache.value !== null && Date.now() - this.toolsCache.value.at < 30_000) {
      return this.toolsCache.value.value
    }
    this.toolsCache.value = await this.loadMediaTools()
    return this.toolsCache.value.value
  }

  /** Read an optional Host service without throwing. */
  service(name) {
    try {
      return this.ctx.get(name)
    } catch {
      return undefined
    }
  }

  async capabilities() {
    const tools = await this.mediaTools()
    return {
      ffmpeg: tools.ffmpeg,
      ffprobe: tools.ffprobe,
      attachments: this.service('attachments') !== undefined,
      chat: this.chatCapability(),
    }
  }

  // ----------------------------------------------------------------- state --

  async state() {
    try {
      if (Date.now() - (this.store.storageCache.at || 0) > 15_000) await this.store.refreshStorage()
    } catch {
      // Storage totals are decorative.
    }
    this.pruneJobs()
    return {
      ...this.store.snapshot(),
      jobs: this.publicJobs(),
      capabilities: await this.capabilities(),
    }
  }

  /** Public active/recent jobs with the same shape the page polls. */
  publicJobs() {
    return [...this.jobs.values()].map(job => ({
      id: job.id,
      videoId: job.videoId,
      status: job.status,
      progress: Math.round(job.progress * 10) / 10,
      speed: job.speed ?? null,
      etaSec: job.etaSec ?? null,
      message: job.message ?? '',
    }))
  }

  pruneJobs() {
    const cutoff = Date.now() - 10 * 60_000
    for (const [id, job] of this.jobs) {
      if (!ACTIVE_JOB.has(job.status) && (job.finishedAt ?? 0) < cutoff) this.jobs.delete(id)
    }
  }

  // ----------------------------------------------------------------- queue --

  enqueue(videoId) {
    const job = {
      id: `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      videoId,
      status: 'queued',
      progress: 0,
      speed: null,
      etaSec: null,
      message: '等待处理',
      startedAt: null,
      finishedAt: null,
    }
    this.jobs.set(job.id, job)
    this.queue.push(job)
    void this.drainQueue()
    return job
  }

  async drainQueue() {
    if (this.queueRunning || this.disposed) return
    this.queueRunning = true
    try {
      while (this.queue.length > 0 && !this.disposed) {
        const job = this.queue.shift()
        if (job === undefined) break
        if (job.status === 'canceled') continue
        const queuedVideo = this.store.videos.get(job.videoId)
        if (queuedVideo === undefined || queuedVideo.status === 'canceled') {
          job.status = 'canceled'
          job.finishedAt = Date.now()
          job.message = '已取消'
          continue
        }
        job.status = 'running'
        job.startedAt = Date.now()
        await this.processVideo(job)
      }
    } finally {
      this.queueRunning = false
      if (this.queue.length > 0) void this.drainQueue()
    }
  }

  activeJobFor(videoId) {
    for (const job of this.jobs.values()) {
      if (job.videoId === videoId && ACTIVE_JOB.has(job.status)) return job
    }
    return null
  }

  updateJob(job, patch) {
    Object.assign(job, patch)
    if (job.videoId !== undefined) {
      const video = this.store.videos.get(job.videoId)
      if (video !== undefined) {
        this.store.update(video.id, {
          progress: Number.isFinite(job.progress) ? clamp(job.progress, 0, 100) : video.progress,
          message: job.message ?? video.message,
        })
      }
    }
  }

  // ------------------------------------------------------------- processing --

  async processVideo(job) {
    const videoId = job.videoId
    const video = this.store.videos.get(videoId)
    if (video === undefined) {
      job.status = 'failed'
      job.finishedAt = Date.now()
      return
    }
    const controller = new AbortController()
    this.activations.set(videoId, { controller, kind: 'process' })
    const signal = controller.signal
    let tempProxy = null
    try {
      const tools = await this.mediaTools()
      if (!tools.ffmpeg.ok) throw new VideoError('ffmpeg-missing', `ffmpeg 不可用：${tools.ffmpeg.error ?? '未知错误'}`, 500)
      if (!tools.ffprobe.ok) throw new VideoError('ffprobe-missing', `ffprobe 不可用：${tools.ffprobe.error ?? '未知错误'}`, 500)
      signal.throwIfAborted()

      const source = this.store.sourcePath(video)
      if (source === null || source.length === 0) {
        throw new VideoError('source-missing', '源视频不存在，无法处理', 409)
      }
      if (video.sourceMode !== 'url') {
        try {
          const stat = await fsp.stat(source)
          if (!stat.isFile()) throw new Error('not a file')
        } catch {
          throw new VideoError('source-missing', '源视频不存在或不可读，无法处理', 409)
        }
      }

      this.markVideo(videoId, {
        status: 'probing',
        phase: 'probe',
        progress: 2,
        message: '正在读取视频信息',
        error: null,
      })
      job.progress = 2
      job.message = '正在读取视频信息'

      const sourceFacts = await probeMedia(source, tools.ffprobe.path, { signal })
      if (sourceFacts.durationSec >= MAX_DURATION_SEC) {
        throw new VideoError(
          'duration-too-long',
          `视频时长 ${formatDuration(sourceFacts.durationSec)}，必须小于 1 小时`,
          400,
        )
      }
      if (sourceFacts.durationSec <= 0) {
        throw new VideoError('invalid-duration', '视频时长必须大于 0', 400)
      }
      this.markVideo(videoId, {
        durationSec: sourceFacts.durationSec,
        width: sourceFacts.width,
        height: sourceFacts.height,
        fps: sourceFacts.fps,
        frameCount: sourceFacts.frameCount,
        codec: sourceFacts.codec,
        container: sourceFacts.container,
        hasAudio: sourceFacts.hasAudio,
        originalSizeBytes: sourceFacts.sizeBytes ?? video.originalSizeBytes ?? null,
        status: 'transcoding',
        phase: 'transcode',
        progress: 4,
        message: '正在压缩视频（逐帧保留）',
      })
      job.progress = 4
      job.message = '正在压缩视频（逐帧保留）'

      const directory = this.store.videoDirectory(videoId)
      await fsp.mkdir(directory, { recursive: true })
      tempProxy = path.join(directory, 'proxy.part.mp4')
      const proxy = path.join(directory, 'proxy.mp4')
      try {
        await fsp.rm(tempProxy, { force: true })
      } catch {
        // best effort
      }
      await transcodeToProxy(source, tempProxy, {
        ffmpeg: tools.ffmpeg.path,
        fpsArg: sourceFacts.cfrRateArg,
        crf: this.store.settings.crf,
        preset: this.store.settings.preset,
        maxDimension: this.store.settings.maxDimension,
        durationSec: sourceFacts.durationSec,
        hasAudio: sourceFacts.hasAudio,
        signal,
        onProgress: progress => {
          const percent = 4 + Math.max(0, progress.percent) * 0.9
          job.progress = clamp(percent, 4, 94)
          job.speed = progress.speed ?? null
          job.etaSec = progress.speed && progress.speed > 0
            ? Math.max(0, (sourceFacts.durationSec - progress.outTimeSec) / progress.speed)
            : null
          this.markVideo(videoId, {
            progress: round(job.progress),
            phase: 'transcode',
            message: `正在压缩视频 ${round(job.progress)}%`,
          })
        },
      })
      signal.throwIfAborted()
      await fsp.rm(proxy, { force: true })
      await moveFile(tempProxy, proxy)
      tempProxy = null

      this.markVideo(videoId, {
        status: 'finalizing',
        phase: 'poster',
        progress: 96,
        message: '正在校验并生成封面',
      })
      job.progress = 96
      job.message = '正在校验并生成封面'
      // A retry can reuse the same id with a different proxy; stale frames must
      // never be served for the new timeline.
      await fsp.rm(path.join(this.store.dataDir, 'frames', videoId), { recursive: true, force: true }).catch(() => {})

      const proxyFacts = await probeProxy(proxy, tools.ffprobe.path)
      const proxyStat = await fsp.stat(proxy)
      let poster = false
      try {
        const posterPath = path.join(directory, 'poster.jpg')
        await extractPoster(proxy, tools.ffmpeg.path, proxyFacts.durationSec, posterPath, {
          fps: proxyFacts.fps,
          signal,
        })
        poster = true
      } catch (error) {
        this.logger.warn(`[dsh-video-analyzer] poster skipped for ${videoId}: ${shortError(error)}`)
      }

      if (!this.store.settings.keepOriginal && video.sourceMode === 'managed' && typeof video.files?.source === 'string') {
        try {
          await fsp.rm(path.join(directory, video.files.source), { force: true })
          const files = { ...video.files }
          delete files.source
          this.markVideo(videoId, { files })
        } catch (error) {
          this.logger.warn(`[dsh-video-analyzer] cannot remove original for ${videoId}: ${shortError(error)}`)
        }
      }

      this.markVideo(videoId, {
        status: 'ready',
        phase: 'ready',
        progress: 100,
        uploadProgress: 100,
        message: '已就绪',
        error: null,
        readyAt: Date.now(),
        durationSec: proxyFacts.videoDurationSec || proxyFacts.durationSec || sourceFacts.durationSec,
        width: proxyFacts.width || sourceFacts.width,
        height: proxyFacts.height || sourceFacts.height,
        fps: proxyFacts.fps || sourceFacts.fps,
        frameCount: proxyFacts.frameCount,
        codec: 'h264',
        container: 'mp4',
        hasAudio: proxyFacts.hasAudio,
        proxySizeBytes: proxyStat.size,
        poster,
        files: { ...(video.files ?? {}), proxy: 'proxy.mp4', ...(poster ? { poster: 'poster.jpg' } : {}) },
      })
      job.status = 'done'
      job.progress = 100
      job.finishedAt = Date.now()
      job.message = '已就绪'
      this.logger.info(`[dsh-video-analyzer] ready: ${video.title} (${videoId})`)
    } catch (error) {
      const canceled = isAbort(error) || this.store.videos.get(videoId)?.status === 'canceled'
      const info = errorInfo(error)
      if (this.store.videos.has(videoId)) {
        this.markVideo(videoId, canceled
          ? {
              status: 'canceled',
              phase: 'canceled',
              progress: 0,
              message: '已取消',
              error: { code: 'canceled', message: '操作已取消' },
            }
          : {
              status: 'failed',
              phase: 'failed',
              progress: 0,
              message: info.message,
              error: info,
            })
      }
      job.status = canceled ? 'canceled' : 'failed'
      job.finishedAt = Date.now()
      job.message = canceled ? '已取消' : info.message
      if (!canceled) this.logger.warn(`[dsh-video-analyzer] processing failed for ${videoId}: ${info.message}`)
    } finally {
      if (tempProxy !== null) {
        try {
          await fsp.rm(tempProxy, { force: true })
        } catch {
          // best effort
        }
      }
      this.activations.delete(videoId)
      await this.store.flush().catch(() => {})
    }
  }

  markVideo(id, patch) {
    this.store.update(id, patch)
  }

  /** Media-tool paths or the analysis model changed; drop every derived cache. */
  settingsChanged() {
    this.toolsCache = { at: 0, value: null, pending: null }
    this.chatResolvedAt = 0
    this.chatStatus = null
    this.modelListCache = { at: 0, value: null }
  }

  // ---------------------------------------------------------------- imports --

  async importUrl(input) {
    const raw = typeof input?.url === 'string' ? input.url.trim() : ''
    if (raw.length === 0) throw new VideoError('invalid-url', '请填写视频链接')
    let parsed
    try {
      parsed = new URL(raw)
    } catch {
      throw new VideoError('invalid-url', '链接格式不正确')
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new VideoError('invalid-url', '只支持 http/https 视频直链')
    }
    if (raw.length > 4096) throw new VideoError('invalid-url', '链接过长')
    const label = `${parsed.hostname}${parsed.pathname}`.slice(0, 300)
    const video = this.store.createVideo({
      title: sanitizeTitle(input?.title, titleFromSource(raw, '网络视频')),
      status: 'queued',
      phase: 'queued',
      message: '已加入队列',
      sourceKind: 'url',
      sourceMode: 'url',
      sourceLabel: label,
      sourceValue: parsed.href,
    })
    this.enqueue(video.id)
    return video
  }

  async importPath(input) {
    const raw = typeof input?.path === 'string' ? input.path.trim() : ''
    if (raw.length === 0) throw new VideoError('invalid-path', '请填写本机视频路径')
    if (!path.isAbsolute(raw)) throw new VideoError('invalid-path', '请填写绝对路径')
    const resolved = path.resolve(raw)
    let stat
    try {
      stat = await fsp.stat(resolved)
    } catch {
      throw new VideoError('invalid-path', '文件不存在或无法访问', 404)
    }
    if (!stat.isFile()) throw new VideoError('invalid-path', '路径不是文件')
    if (stat.size > this.store.settings.maxUploadBytes) {
      throw new VideoError('file-too-large', '视频文件超过配置的上传大小上限', 413)
    }
    const video = this.store.createVideo({
      title: sanitizeTitle(input?.title, titleFromSource(resolved)),
      status: 'queued',
      phase: 'queued',
      message: '已加入队列',
      sourceKind: 'path',
      sourceMode: 'external',
      sourceLabel: path.basename(resolved),
      sourceValue: resolved,
      originalSizeBytes: stat.size,
    })
    this.enqueue(video.id)
    return video
  }

  /**
   * Stream a browser upload into the managed video directory. The record is
   * created before the bytes arrive so the page can show per-upload progress.
   * @param {{stream: ReadableStream<Uint8Array>, name: string, title?: string, lengthHint?: number, signal?: AbortSignal}} input
   */
  async receiveUpload(input) {
    const name = sanitizeTitle(input?.name, 'video').slice(0, 160)
    const extension = safeExtension(name)
    const expected = positiveNumber(input?.lengthHint)
    const limit = this.store.settings.maxUploadBytes
    if (expected > 0 && expected > limit) {
      throw new VideoError('upload-too-large', '视频文件超过配置的上传大小上限', 413)
    }
    const video = this.store.createVideo({
      title: sanitizeTitle(input?.title, titleFromSource(name)),
      status: 'uploading',
      phase: 'upload',
      message: '正在上传',
      sourceKind: 'upload',
      sourceMode: 'managed',
      sourceLabel: name,
      sourceValue: name,
    })
    const id = video.id
    const directory = this.store.videoDirectory(id)
    const relative = `source${extension}`
    const finalPath = path.join(directory, relative)
    const temporary = path.join(directory, `source.part${extension}`)
    const controller = linkedController([input?.signal])
    this.activations.set(id, { controller, kind: 'upload' })
    await fsp.mkdir(directory, { recursive: true })
    this.markVideo(id, {
      files: { source: relative },
      status: 'uploading',
      phase: 'upload',
      message: '正在上传',
    })

    let bytes = 0
    let lastUpdate = 0
    const publish = force => {
      const now = Date.now()
      if (!force && now - lastUpdate < 400) return
      lastUpdate = now
      this.markVideo(id, {
        uploadProgress: expected > 0 ? clamp((bytes / expected) * 100, 0, 100) : null,
        message: `正在上传 ${formatBytes(bytes)}`,
      })
    }
    try {
      const counter = new Transform({
        transform: (chunk, _encoding, callback) => {
          bytes += chunk.length
          if (bytes > limit) {
            callback(new VideoError('upload-too-large', '视频文件超过配置的上传大小上限', 413))
            return
          }
          publish(false)
          callback(null, chunk)
        },
      })
      const body = input?.stream
      if (body === null || body === undefined) throw new VideoError('upload-empty', '上传内容为空')
      await pipeline(
        Readable.fromWeb(body),
        counter,
        createWriteStream(temporary),
        { signal: controller.signal },
      )
      if (bytes <= 0) throw new VideoError('upload-empty', '上传内容为空')
      if (controller.signal.aborted) throw new VideoError('canceled', '上传已取消', 499)
      await moveFile(temporary, finalPath)
      this.markVideo(id, {
        status: 'queued',
        phase: 'queued',
        progress: 0,
        uploadProgress: 100,
        message: '上传完成，等待处理',
        originalSizeBytes: bytes,
      })
      this.enqueue(id)
      return video
    } catch (error) {
      try {
        await fsp.rm(temporary, { force: true })
      } catch {
        // best effort
      }
      const canceled = isAbort(error) || input?.signal?.aborted
      if (this.store.videos.has(id)) {
        this.markVideo(id, canceled
          ? {
              status: 'canceled',
              phase: 'canceled',
              uploadProgress: null,
              message: '上传已取消',
              error: { code: 'canceled', message: '上传已取消' },
            }
          : {
              status: 'failed',
              phase: 'failed',
              uploadProgress: null,
              message: failureMessage(error),
              error: errorInfo(error),
            })
      }
      throw error
    } finally {
      this.activations.delete(id)
      await this.store.flush().catch(() => {})
    }
  }

  // ----------------------------------------------------------------- control --

  async cancel(id) {
    const video = this.store.getVideo(id)
    if (!ACTIVE_STATUSES.has(video.status)) {
      if (video.status === 'failed' || video.status === 'canceled') return video
      throw new VideoError('not-active', '该视频当前没有进行中的任务', 409)
    }
    const activation = this.activations.get(id)
    if (activation !== undefined) activation.controller.abort()
    const job = this.activeJobFor(id)
    if (job !== null) {
      job.status = 'canceled'
      job.finishedAt = Date.now()
      job.message = '已取消'
    }
    this.markVideo(id, {
      status: 'canceled',
      phase: 'canceled',
      progress: 0,
      uploadProgress: null,
      message: '已取消',
      error: { code: 'canceled', message: '操作已取消' },
    })
    await this.store.flush().catch(() => {})
    return this.store.getVideo(id)
  }

  async retry(id) {
    const video = this.store.getVideo(id)
    if (video.status !== 'failed' && video.status !== 'canceled') {
      throw new VideoError('not-retryable', '只有失败或已取消的视频可以重试', 409)
    }
    const source = this.store.sourcePath(video)
    if (source === null || source.length === 0) {
      throw new VideoError('source-missing', '原始视频已不存在，无法重试；请重新导入', 409)
    }
    if (video.sourceMode !== 'url') {
      try {
        const stat = await fsp.stat(source)
        if (!stat.isFile()) throw new Error('not a file')
      } catch {
        throw new VideoError('source-missing', '原始视频已不存在，无法重试；请重新导入', 409)
      }
    }
    this.markVideo(id, {
      status: 'queued',
      phase: 'queued',
      progress: 0,
      message: '已重新加入队列',
      error: null,
      uploadProgress: null,
    })
    this.enqueue(id)
    return this.store.getVideo(id)
  }

  async remove(id) {
    const video = this.store.getVideo(id)
    if (ACTIVE_STATUSES.has(video.status)) {
      await this.cancel(id).catch(() => {})
      await sleep(120)
    }
    await this.store.deleteVideo(id)
    return true
  }

  async clearCache() {
    await fsp.rm(path.join(this.store.dataDir, 'frames'), { recursive: true, force: true })
    await fsp.mkdir(path.join(this.store.dataDir, 'frames'), { recursive: true })
    this.store.invalidateStorage()
    await this.store.refreshStorage()
    return true
  }

  // ------------------------------------------------------------------ images --

  /** Extract or read one frame, serialized per cache key and bounded in parallel. */
  async getFrame(video, input = {}) {
    if (video.status !== 'ready') throw new VideoError('video-not-ready', '视频尚未处理完成', 409)
    const width = clamp(Math.trunc(Number(input.width) || PREVIEW_FRAME_WIDTH), 160, 1920)
    const quality = clamp(Math.trunc(Number(input.quality) || 3), 2, 31)
    const frameCount = Math.max(1, Number(video.frameCount) || 1)
    let frame = null
    if (input.frame !== undefined && input.frame !== null && input.frame !== '') {
      frame = normalizeFrame(input.frame, frameCount)
    } else if (input.time !== undefined && input.time !== null && input.time !== '') {
      frame = frameFromTime(input.time, video.fps, frameCount)
    }
    if (frame === null || !Number.isInteger(frame)) {
      throw new VideoError('invalid-frame', '请提供有效的帧号或时间点')
    }
    frame = clamp(frame, 0, frameCount - 1)
    const time = frame / video.fps
    const key = `f${frame}-w${width}-q${quality}`
    const file = this.store.frameCachePath(video.id, key)
    try {
      const data = await fsp.readFile(file)
      if (data.length > 3) {
        const dimensions = jpegDimensions(data)
        return {
          data,
          frame,
          time,
          width: dimensions.width || width,
          height: dimensions.height,
          file,
        }
      }
    } catch {
      // Cache miss; extract below.
    }
    const inflightKey = `${video.id}:${key}`
    if (this.frameInflight.has(inflightKey)) return this.frameInflight.get(inflightKey)
    const task = this.withFrameSlot(async () => {
      const tools = await this.mediaTools()
      if (!tools.ffmpeg.ok) throw new VideoError('ffmpeg-missing', 'ffmpeg 不可用，无法提取视频帧', 500)
      const proxy = this.store.proxyPath(video)
      if (proxy === null) throw new VideoError('proxy-missing', '代理视频不存在，请重新处理', 409)
      const result = await extractFrame(proxy, tools.ffmpeg.path, {
        frame,
        fps: video.fps,
        width,
        quality,
      })
      await fsp.mkdir(path.dirname(file), { recursive: true })
      await fsp.writeFile(file, result.data)
      const dimensions = jpegDimensions(result.data)
      return { data: result.data, frame, time, width: dimensions.width || width, height: dimensions.height, file }
    })
    this.frameInflight.set(inflightKey, task)
    try {
      return await task
    } finally {
      this.frameInflight.delete(inflightKey)
    }
  }

  async withFrameSlot(fn) {
    if (this.frameActive >= FRAME_CONCURRENCY) {
      await new Promise(resolve => this.frameWaiters.push(resolve))
    }
    this.frameActive += 1
    try {
      return await fn()
    } finally {
      this.frameActive -= 1
      const next = this.frameWaiters.shift()
      if (next !== undefined) next()
    }
  }

  /** A browser URL for one exact frame. */
  frameUrl(video, frame, width = PREVIEW_FRAME_WIDTH) {
    return `/api/video-analyzer/frame?id=${encodeURIComponent(video.id)}`
      + `&frame=${encodeURIComponent(String(frame))}&width=${encodeURIComponent(String(width))}`
  }

  /** Build the frame list for a range, without extracting every image. */
  frameList(video, input = {}) {
    if (video.status !== 'ready') throw new VideoError('video-not-ready', '视频尚未处理完成', 409)
    const count = clamp(Math.trunc(Number(input.count) || 6), 1, 12)
    const start = normalizeFrame(input.startFrame ?? 0, video.frameCount) ?? 0
    const end = normalizeFrame(input.endFrame ?? video.frameCount - 1, video.frameCount) ?? 0
    const indices = spreadFrames(start, end, count)
    return indices.map(index => ({
      index,
      t: index / video.fps,
      url: this.frameUrl(video, index, Number(input.width) || PREVIEW_FRAME_WIDTH),
    }))
  }

  /** Resolve frame/time arguments to clamped indices for one chat request. */
  analysisFrames(video, input) {
    if (video.status !== 'ready') throw new VideoError('video-not-ready', '视频尚未处理完成', 409)
    const frameCount = Math.max(1, Number(video.frameCount) || 1)
    const mode = input?.mode === 'range' ? 'range' : 'frame'
    if (mode === 'frame') {
      let frame
      if (input?.frame !== undefined && input.frame !== null) frame = normalizeFrame(input.frame, frameCount)
      else if (input?.time !== undefined) frame = frameFromTime(input.time, video.fps, frameCount)
      else frame = 0
      return { mode, frames: [clamp(frame ?? 0, 0, frameCount - 1)] }
    }
    const start = normalizeFrame(input?.startFrame ?? 0, frameCount) ?? 0
    const end = normalizeFrame(input?.endFrame ?? frameCount - 1, frameCount) ?? 0
    const count = clamp(Math.trunc(Number(input?.count) || 4), 1, MAX_TOOL_FRAMES)
    return { mode, frames: spreadFrames(start, end, count) }
  }

  // -------------------------------------------------------------------- chat --

  setAgent(agent) {
    if (agent === null || agent === undefined) return
    this.agents.set(agent.id, agent)
    this.latestAgent = agent
    this.chatResolvedAt = 0
    this.chatStatus = null
  }

  removeAgent(agent) {
    if (agent === null || agent === undefined) return
    this.agents.delete(agent.id)
    if (this.latestAgent === agent) {
      this.latestAgent = [...this.agents.values()].at(-1) ?? null
      this.chatResolvedAt = 0
      this.chatStatus = null
    }
  }

  latestAgentRoute() {
    const agent = this.latestAgent
    if (agent === null) return null
    try {
      // The conversation's live selection is the authoritative route: it
      // includes a pending model change and the recorded request route.
      const selection = typeof agent.model?.current === 'function' ? agent.model.current() : null
      if (typeof selection?.provider === 'string' && typeof selection?.model === 'string') {
        return {
          provider: selection.provider,
          model: selection.model,
          reasoningEffort: typeof selection.reasoningEffort === 'string' ? selection.reasoningEffort : undefined,
        }
      }
    } catch {
      // fall through to header/options
    }
    try {
      const header = typeof agent.session?.requestHeader === 'function' ? agent.session.requestHeader() : null
      const config = header?.config
      if (typeof config?.provider === 'string' && typeof config?.model === 'string') {
        return {
          provider: config.provider,
          model: config.model,
          reasoningEffort: typeof config.reasoningEffort === 'string' ? config.reasoningEffort : undefined,
        }
      }
    } catch {
      // fall through to options
    }
    try {
      const { provider, model, reasoningEffort } = agent.options ?? {}
      if (typeof provider === 'string' && typeof model === 'string') {
        return {
          provider,
          model,
          reasoningEffort: typeof reasoningEffort === 'string' ? reasoningEffort : undefined,
        }
      }
    } catch {
      // no route
    }
    return null
  }

  chatCapability() {
    const llm = this.service('llm')
    if (llm === undefined) {
      return { available: false, provider: null, model: null, image: null, source: null, error: '当前部署没有可用的模型服务 (llm)' }
    }
    const route = this.latestAgentRoute()
    if (route !== null) {
      return { available: true, provider: route.provider, model: route.model, image: null, source: 'agent', error: null }
    }
    if (this.chatStatus !== null) return { ...this.chatStatus }
    const settings = this.store.settings
    if (settings.chatProvider.length > 0 || settings.chatModel.length > 0) {
      const complete = settings.chatProvider.length > 0 && settings.chatModel.length > 0
      const registered = complete
        ? (typeof llm.listProviders === 'function' ? llm.listProviders() : []).some(provider => provider.id === settings.chatProvider)
        : false
      return {
        available: complete && registered,
        provider: settings.chatProvider || null,
        model: settings.chatModel || null,
        image: null,
        source: 'settings',
        error: !complete
          ? '请同时填写分析模型的服务和模型 ID'
          : !registered ? `模型服务 ${settings.chatProvider} 未注册` : null,
      }
    }
    return {
      available: false,
      provider: null,
      model: null,
      image: null,
      source: null,
      error: '尚未选择分析模型：请先在设置中选择，或打开一个会话后重试',
    }
  }

  /**
   * Resolve the route used by the page's analysis chat.
   * The live conversation's selected model always wins, so the page follows
   * the model the user is already talking to. Settings are only a fallback
   * when no conversation is open; the catalog's first image-capable model is
   * the last resort.
   */
  async resolveChatRoute(force = false) {
    const llm = this.service('llm')
    if (llm === undefined) throw new VideoError('no-llm', '当前部署没有可用的模型服务 (llm)', 409)
    const agentRoute = this.latestAgentRoute()
    const fresh = this.chatStatus !== null && Date.now() - this.chatResolvedAt < 60_000
    const cacheMatchesAgent = agentRoute === null
      ? this.chatStatus?.source !== 'agent'
      : this.chatStatus?.source === 'agent'
        && this.chatStatus.provider === agentRoute.provider
        && this.chatStatus.model === agentRoute.model
        && this.chatStatus.reasoningEffort === agentRoute.reasoningEffort
    if (!force && fresh && cacheMatchesAgent) return { ...this.chatStatus }

    const settings = this.store.settings
    const providers = typeof llm.listProviders === 'function' ? llm.listProviders() : []
    const providerIds = new Set(providers.map(provider => provider.id))
    const resolveRoute = async (provider, model, source, reasoningEffort) => {
      if (!providerIds.has(provider)) {
        throw new VideoError('chat-provider-missing', `模型服务 ${provider} 未注册`, 409)
      }
      const info = await llm.resolveModelInfo(provider, model)
      const modalities = Array.isArray(info?.inputModalities) ? info.inputModalities : undefined
      const image = modalities === undefined ? null : modalities.includes('image')
      const efforts = Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts : []
      const analysisEffort = efforts.length > 0 && typeof efforts[0]?.id === 'string' ? efforts[0].id : undefined
      const maxTokens = Number.isFinite(info?.defaultMaxTokens) && info.defaultMaxTokens > 0
        ? Math.trunc(info.defaultMaxTokens)
        : undefined
      return {
        available: image !== false,
        provider,
        model,
        image,
        source,
        ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
        ...(analysisEffort === undefined ? {} : { analysisEffort }),
        ...(maxTokens === undefined ? {} : { maxTokens }),
        error: image === false
          ? source === 'agent'
            ? '当前对话模型不支持图片输入，请切换到支持视觉的模型'
            : '当前模型不支持图片输入，请选择支持视觉的模型'
          : null,
      }
    }
    let status = null
    if (agentRoute !== null) {
      try {
        status = await resolveRoute(agentRoute.provider, agentRoute.model, 'agent', agentRoute.reasoningEffort)
      } catch (error) {
        status = {
          available: false,
          provider: agentRoute.provider,
          model: agentRoute.model,
          image: null,
          source: 'agent',
          reasoningEffort: agentRoute.reasoningEffort,
          error: failureMessage(error),
        }
      }
    }
    if (status === null && settings.chatProvider.length > 0 && settings.chatModel.length > 0) {
      try {
        status = await resolveRoute(settings.chatProvider, settings.chatModel, 'settings')
      } catch (error) {
        status = {
          available: false,
          provider: settings.chatProvider,
          model: settings.chatModel,
          image: null,
          source: 'settings',
          error: failureMessage(error),
        }
      }
    }
    if (status === null) {
      let fallback = null
      for (const provider of providers) {
        let models = []
        try {
          models = await withTimeout(llm.listModels(provider.id), 8_000, `读取 ${provider.id} 模型列表超时`)
        } catch {
          continue
        }
        const imageModel = models.find(model => Array.isArray(model.inputModalities) && model.inputModalities.includes('image'))
        const first = imageModel ?? models[0]
        if (first !== undefined) {
          fallback = { provider: provider.id, model: first.id }
          if (imageModel !== undefined) break
        }
      }
      if (fallback !== null) {
        try {
          status = await resolveRoute(fallback.provider, fallback.model, 'auto')
        } catch (error) {
          status = null
          this.logger.warn(`[dsh-video-analyzer] auto chat route failed: ${shortError(error)}`)
        }
      }
    }
    if (status === null) {
      status = {
        available: false,
        provider: null,
        model: null,
        image: null,
        source: null,
        error: '找不到可用的视觉模型，请在设置中选择支持图片输入的模型',
      }
    }
    this.chatStatus = status
    this.chatResolvedAt = Date.now()
    return { ...status }
  }

  /** Catalog of selectable analysis models; used by the settings dialog. */
  async listChatModels() {
    const llm = this.service('llm')
    if (llm === undefined) throw new VideoError('no-llm', '当前部署没有可用的模型服务 (llm)', 409)
    if (this.modelListCache.value !== null && Date.now() - this.modelListCache.at < 60_000) {
      return this.modelListCache.value
    }
    const providers = typeof llm.listProviders === 'function' ? llm.listProviders() : []
    const result = []
    for (const provider of providers) {
      let models = []
      try {
        models = await withTimeout(llm.listModels(provider.id), 10_000, `读取 ${provider.id} 模型列表超时`)
      } catch (error) {
        this.logger.warn(`[dsh-video-analyzer] cannot list models for ${provider.id}: ${shortError(error)}`)
      }
      result.push({
        provider: provider.id,
        name: provider.name ?? provider.id,
        models: models.map(model => ({
          id: model.id,
          name: model.name ?? model.id,
          image: Array.isArray(model.inputModalities)
            ? model.inputModalities.includes('image')
            : null,
        })),
      })
    }
    const value = { providers: result, current: this.chatCapability() }
    this.modelListCache = { at: Date.now(), value }
    return value
  }

  /**
   * Run one page analysis: extract the frame(s), attach them as durable
   * images, stream the model answer, and persist the completed pair.
   * @param {{videoId: string, mode?: 'frame'|'range', frame?: number, time?: number, startFrame?: number, endFrame?: number, count?: number, question?: string, language?: string, signal?: AbortSignal, onEvent: (event: any) => void}} input
   */
  async analyze(input) {
    const video = this.store.getVideo(input.videoId)
    const attachments = this.service('attachments')
    if (attachments === undefined) {
      throw new VideoError('attachments-missing', '当前部署没有附件服务，无法把视频帧交给模型', 409)
    }
    const route = await this.resolveChatRoute()
    if (!route.available) {
      throw new VideoError(
        route.image === false ? 'chat-image-unsupported' : 'chat-unavailable',
        route.error ?? '分析模型不可用',
        409,
      )
    }
    const { mode, frames: indices } = this.analysisFrames(video, input)
    const language = input.language === 'en' ? 'en' : 'zh'
    const question = typeof input.question === 'string' ? input.question.slice(0, 4000) : ''
    const startedAt = Date.now()
    const extracted = []
    try {
      for (const index of indices) {
        input.signal?.throwIfAborted()
        const frame = await this.getFrame(video, { frame: index, width: ANALYSIS_FRAME_WIDTH, quality: 2 })
        extracted.push({ index, time: index / video.fps, frame })
      }
      const images = []
      for (const item of extracted) {
        const ref = await attachments.saveImage({
          data: item.frame.data,
          mediaType: 'image/jpeg',
          name: `${video.id}-f${item.index}.jpg`,
        })
        images.push({ ref, index: item.index, time: item.time })
      }
      const prompt = buildAnalysisText(video, extracted, question, language)
      const content = [{ type: 'text', text: prompt }]
      for (const image of images) content.push({ type: 'image', attachment: image.ref })
      input.onEvent?.({
        type: 'start',
        provider: route.provider,
        model: route.model,
        videoId: video.id,
        mode,
        frames: extracted.map(item => ({ index: item.index, t: item.time, frame: item.index })),
      })
      const llm = this.service('llm')
      if (llm === undefined) throw new VideoError('no-llm', '模型服务不可用', 409)
      const abort = new AbortController()
      const unlink = () => abort.abort(input.signal?.reason)
      if (input.signal?.aborted) abort.abort(input.signal.reason)
      else input.signal?.addEventListener('abort', unlink, { once: true })
      const request = (maxTokens) => ({
        provider: route.provider,
        model: route.model,
        // Keep the conversation's model, but use the model's least-reasoning
        // level for this auxiliary image call: max-effort reasoning can spend
        // the whole output budget before emitting visible text.
        ...(route.analysisEffort === undefined ? {} : { reasoningEffort: route.analysisEffort }),
        system: ANALYSIS_SYSTEM,
        messages: [{ role: 'user', content }],
        maxTokens,
        temperature: 0.2,
        signal: abort.signal,
      })
      const streamOnce = async (maxTokens) => {
        let text = ''
        let usage = null
        let finish = null
        for await (const chunk of llm.stream(request(maxTokens))) {
          if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') {
            text += chunk.text
            input.onEvent?.({ type: 'delta', text: chunk.text })
          } else if (chunk?.type === 'usage') {
            usage = chunk.usage ?? null
          } else if (chunk?.type === 'finish') {
            finish = chunk.reason ?? null
          }
        }
        return { text, usage, finish }
      }
      let result = null
      try {
        let maxTokens = Math.min(Math.max(route.maxTokens ?? 4096, 4096), 16384)
        result = await streamOnce(maxTokens)
        // Reasoning-heavy models can consume the whole output budget before
        // emitting visible text. Give the same route one larger-budget retry
        // instead of reporting an unexplained empty answer.
        if (result.text.trim().length === 0 && result.finish?.kind === 'max-tokens') {
          maxTokens = Math.min(Math.max(maxTokens * 2, 8192), 32768)
          this.logger.warn(`[dsh-video-analyzer] analysis hit max-tokens with no text; retrying with maxTokens=${maxTokens}`)
          result = await streamOnce(maxTokens)
        }
      } finally {
        input.signal?.removeEventListener('abort', unlink)
      }
      const { text, usage, finish } = result
      if (finish?.kind === 'aborted') throw new VideoError('canceled', '分析已取消', 499)
      if (finish?.kind === 'error') {
        const failure = finish.failure ?? {}
        throw new VideoError('chat-failed', failure.message ?? '模型调用失败', 502)
      }
      if (text.trim().length === 0) {
        const detail = [
          `finish=${finish?.kind ?? 'unknown'}`,
          usage?.outputTokens !== undefined ? `outputTokens=${usage.outputTokens}` : null,
        ].filter(Boolean).join(', ')
        this.logger.warn(`[dsh-video-analyzer] analysis returned no text (${detail})`)
        throw new VideoError('chat-empty', `模型没有返回文本内容（${detail}）`, 502)
      }
      let analysis = null
      try {
        analysis = await this.store.appendAnalysis(video.id, {
          mode,
          question,
          answer: text,
          model: { provider: route.provider, model: route.model },
          frames: extracted.map(item => ({ index: item.index, time: item.time })),
          language,
          durationMs: Date.now() - startedAt,
          usage,
        })
      } catch (error) {
        this.logger.warn(`[dsh-video-analyzer] cannot persist analysis: ${shortError(error)}`)
      }
      input.onEvent?.({
        type: 'done',
        analysisId: analysis?.id ?? null,
        text,
        usage,
        model: { provider: route.provider, model: route.model },
      })
      return { text, analysis, usage }
    } catch (error) {
      if (!isAbort(error)) {
        this.logger.warn(`[dsh-video-analyzer] analysis failed: ${failureMessage(error)}`)
      }
      throw error
    }
  }

  // ------------------------------------------------------------------- tool --

  /**
   * Frame payloads for the agent tool. The tool owns attachment creation and
   * render projection; this method only guarantees the bytes and metadata.
   */
  async toolFrames(video, input) {
    const indices = this.analysisFrames(video, input).frames
    const width = clamp(Math.trunc(Number(input.width) || ANALYSIS_FRAME_WIDTH), 320, 1920)
    const frames = []
    for (const index of indices) {
      const result = await this.getFrame(video, { frame: index, width, quality: 2 })
      frames.push({
        index,
        time: index / video.fps,
        data: result.data,
        width: result.width || width,
        height: result.height || 0,
        file: result.file ?? null,
      })
    }
    return frames
  }

  // --------------------------------------------------------------- lifecycle --

  async dispose() {
    this.disposed = true
    for (const activation of this.activations.values()) activation.controller.abort()
    this.activations.clear()
    this.queue = []
    await this.store.dispose()
  }
}

/** Normalize one resolved binary into the public capability shape. */
function normalizeToolCapability(value, extra = {}) {
  if (value === null || value === undefined) {
    return { ok: false, path: '', version: '', error: '无法检测可执行文件', source: null, bundled: false }
  }
  return {
    ok: value.ok === true,
    path: value.path ?? '',
    version: value.version ?? '',
    error: value.error ?? null,
    source: value.source ?? null,
    bundled: value.source === 'package' || extra.cached === true,
  }
}

/** Human byte size used in upload status lines. */
export function formatBytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0)
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`
  return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`
}

/** Round helper local to progress messages. */
function round(value) {
  return Math.round(value * 10) / 10
}
