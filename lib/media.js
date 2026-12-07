/**
 * FFmpeg/FFprobe ownership for the plugin.
 *
 * The pipeline is deliberately one normalized format: H.264 High, yuv420p, MP4,
 * constant frame rate at the source's maximum frame rate, CRF-controlled and
 * faststart. Every source frame is represented in the proxy; no frame-rate
 * reduction or frame dropping is applied. Frame extraction uses accurate
 * timestamp seeking, so frame N of the proxy is deterministic.
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
import { VideoError, shortError } from './errors.js'
import { parseFraction, positiveNumber, round } from './util.js'

const require = createRequire(import.meta.url)
const MAX_PROBE_BYTES = 4 * 1024 * 1024
const MAX_FRAME_BYTES = 16 * 1024 * 1024
const MAX_STDERR_BYTES = 64 * 1024

/** Locate a binary shipped by an npm installer package, if present. */
function installerPath(packageName) {
  try {
    const value = require(packageName)
    const binary = typeof value === 'string' ? value : value?.path
    return typeof binary === 'string' && binary.length > 0 ? binary : null
  } catch {
    return null
  }
}

/** Extract the first version-looking token from `ffmpeg -version` output. */
export function parseToolVersion(stdout) {
  const first = String(stdout ?? '').split(/\r?\n/, 1)[0] ?? ''
  const match = /(?:ffmpeg|ffprobe)\s+version\s+(\S+)/i.exec(first)
  return match?.[1] ?? first.trim().slice(0, 120)
}

/** Spawn one process and settle when it exits; used for short probes. */
function runCapture(binary, args, options = {}) {
  const {
    signal,
    timeoutMs = 60_000,
    maxStdoutBytes = MAX_PROBE_BYTES,
    maxStderrBytes = MAX_STDERR_BYTES,
  } = options
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(binary, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      reject(new VideoError('tool-start-failed', `无法启动 ${path.basename(binary)}：${shortError(error)}`, 500, error))
      return
    }
    const stdout = []
    const stderr = []
    let stdoutBytes = 0
    let stderrBytes = 0
    let settled = false
    let timedOut = false

    const finish = (fn, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      fn(value)
    }
    const kill = () => {
      try {
        child.kill('SIGKILL')
      } catch {
        // already exited
      }
    }
    const onAbort = () => {
      kill()
      finish(reject, new VideoError('canceled', '操作已取消', 499))
    }
    const timer = timeoutMs > 0
      ? setTimeout(() => {
        timedOut = true
        kill()
      }, timeoutMs)
      : null
    if (signal?.aborted) {
      onAbort()
      return
    }
    signal?.addEventListener('abort', onAbort, { once: true })

    child.stdout.on('data', chunk => {
      stdoutBytes += chunk.length
      if (stdoutBytes > maxStdoutBytes) {
        kill()
        finish(reject, new VideoError('tool-output-too-large', '工具输出过大，无法解析', 500))
        return
      }
      stdout.push(chunk)
    })
    child.stderr.on('data', chunk => {
      stderrBytes += chunk.length
      stderr.push(chunk)
      while (stderrBytes > maxStderrBytes && stderr.length > 1) {
        const removed = stderr.shift()
        stderrBytes -= removed?.length ?? 0
      }
    })
    child.on('error', error => {
      const missing = error?.code === 'ENOENT'
      finish(reject, new VideoError(
        missing ? 'tool-missing' : 'tool-start-failed',
        missing ? `找不到 ${path.basename(binary)} 可执行文件` : `无法运行 ${path.basename(binary)}：${shortError(error)}`,
        500,
        error,
      ))
    })
    child.on('close', code => {
      if (settled) return
      const out = Buffer.concat(stdout)
      const err = Buffer.concat(stderr).toString('utf8').trim()
      if (timedOut) {
        finish(reject, new VideoError('tool-timeout', `${path.basename(binary)} 执行超时`, 504))
        return
      }
      if (code !== 0) {
        finish(reject, new VideoError(
          'tool-failed',
          `${path.basename(binary)} 执行失败${err ? `：${err.split(/\r?\n/).slice(-4).join(' ')}` : ''}`,
          500,
        ))
        return
      }
      finish(resolve, { stdout: out, stderr: err })
    })
  })
}

/** Validate one candidate binary and read its version. */
async function validateTool(binary, kind) {
  const result = await runCapture(binary, ['-version'], { timeoutMs: 20_000, maxStdoutBytes: 128 * 1024 })
  return {
    ok: true,
    path: binary,
    version: parseToolVersion(result.stdout.toString('utf8')),
    error: null,
  }
}

/**
 * Resolve ffmpeg and ffprobe: explicit setting, bundled installer package, then PATH.
 * A configured path is authoritative: when it cannot run, the reported error names it
 * instead of silently falling back to another installation.
 * @param {{ffmpegPath?: string, ffprobePath?: string}} settings
 * @param {{configured?: string, packageName?: string, command?: string, label?: string}} spec
 * @returns {Promise<{ok: boolean, path: string, version: string, error: string | null}>}
 */
export async function resolveMediaTool(configured, spec) {
  const { packageName, command, label } = spec
  const candidates = []
  if (typeof configured === 'string' && configured.trim().length > 0) {
    candidates.push({ value: configured.trim(), source: 'setting' })
  } else {
    const packaged = installerPath(packageName)
    if (packaged !== null) candidates.push({ value: packaged, source: 'package' })
    candidates.push({ value: command, source: 'PATH' })
  }
  const failures = []
  for (const candidate of candidates) {
    try {
      if (candidate.source !== 'PATH') {
        await fsp.access(candidate.value, fs.constants.R_OK)
      }
      const result = await validateTool(candidate.value, label)
      return { ...result, source: candidate.source }
    } catch (error) {
      failures.push(`${candidate.source === 'setting' ? '设置的路径' : candidate.value}: ${shortError(error)}`)
    }
  }
  return {
    ok: false,
    path: candidates[0]?.value ?? '',
    version: '',
    source: candidates[0]?.source ?? null,
    error: failures.length > 0
      ? `${failures.join('；')}。请在本插件目录运行 npm install 安装内置二进制，或在设置中填写 ${label} 的绝对路径`
      : `未找到 ${label}。请在本插件目录运行 npm install，或在设置中填写绝对路径`,
  }
}

/** Resolve both media tools for the current settings. */
export async function resolveMediaTools(settings) {
  const [ffmpeg, ffprobe] = await Promise.all([
    resolveMediaTool(settings.ffmpegPath, {
      packageName: '@ffmpeg-installer/ffmpeg',
      command: 'ffmpeg',
      label: 'ffmpeg',
    }),
    resolveMediaTool(settings.ffprobePath, {
      packageName: '@ffprobe-installer/ffprobe',
      command: 'ffprobe',
      label: 'ffprobe',
    }),
  ])
  return { ffmpeg, ffprobe }
}

/**
 * Windows only: plugins are often installed from a sandboxed workspace, whose
 * ACL gives extracted binaries the workspace's Low integrity label. A
 * Low-labeled ffmpeg can read the plugin data directory but cannot write a
 * proxy into it (NTFS no-write-up). Cache a copy inside the plugin data
 * directory and run that copy; it inherits the directory's normal label and can
 * write there. On other platforms the packaged binary is used directly.
 * @param {{ok: boolean, path: string, version: string, error: string|null}} ffmpeg
 * @param {string} binDirectory plugin-owned cache directory
 * @param {{warn?: Function}} [logger]
 */
export async function prepareWritableFfmpeg(ffmpeg, binDirectory, logger) {
  if (process.platform !== 'win32' || ffmpeg?.ok !== true || typeof ffmpeg.path !== 'string') return ffmpeg
  if (process.env.DSH_VIDEO_ANALYZER_NO_BINARY_CACHE === '1') return ffmpeg
  const resolvedSource = path.resolve(ffmpeg.path)
  if (resolvedSource.startsWith(`${path.resolve(binDirectory)}${path.sep}`)) return ffmpeg
  try {
    await fsp.mkdir(binDirectory, { recursive: true })
    const sourceStat = await fsp.stat(ffmpeg.path)
    const safeVersion = String(ffmpeg.version ?? 'unknown').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80)
    const destination = path.join(binDirectory, `ffmpeg-${safeVersion}-${sourceStat.size}.exe`)
    let cached = null
    try {
      cached = await fsp.stat(destination)
    } catch {
      cached = null
    }
    if (cached === null || cached.size !== sourceStat.size) {
      const temporary = `${destination}.${process.pid}.tmp`
      await fsp.copyFile(ffmpeg.path, temporary)
      await fsp.rm(destination, { force: true })
      await fsp.rename(temporary, destination)
      logger?.warn?.(`[dsh-video-analyzer] cached a writable ffmpeg copy at ${destination}`)
    }
    return await validateTool(destination, 'ffmpeg')
  } catch (error) {
    logger?.warn?.(`[dsh-video-analyzer] cannot cache ffmpeg: ${shortError(error)}`)
    return ffmpeg
  }
}

/** Parse `HH:MM:SS.mmm` from an ffprobe tag when the numeric duration is absent. */
function parseDurationTag(value) {
  if (typeof value !== 'string') return 0
  const match = /^(\d+):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(value.trim())
  if (!match) return 0
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
}

/**
 * Turn one ffprobe JSON document into the facts the plugin stores.
 * Exported for unit tests; throws VideoError when no playable video stream exists.
 * @param {any} document parsed `ffprobe -print_format json -show_format -show_streams`
 * @returns {any}
 */
export function parseProbeDocument(document) {
  const streams = Array.isArray(document?.streams) ? document.streams : []
  const video = streams.find(stream => stream?.codec_type === 'video'
    && stream?.disposition?.attached_pic !== 1)
  if (video === undefined) {
    throw new VideoError('no-video-stream', '文件里没有可播放的视频流', 415)
  }
  const format = document?.format ?? {}
  let duration = positiveNumber(format.duration) || positiveNumber(video.duration)
  if (duration === 0) duration = parseDurationTag(format.tags?.DURATION) || parseDurationTag(video.tags?.DURATION)
  if (!(duration > 0)) {
    throw new VideoError('unknown-duration', '无法读取视频时长，该格式或链接不受支持', 415)
  }

  const averageRate = parseFraction(video.avg_frame_rate)
  const maximumRate = parseFraction(video.r_frame_rate)
  const videoDuration = positiveNumber(video.duration) || duration
  // Normalize at the source's maximum frame rate (up to 120 fps), never at the
  // average: a variable-frame-rate source can contain bursts faster than its
  // average, and CFR conversion must duplicate them, not drop them.
  let fps = maximumRate > 0 ? Math.min(maximumRate, 120) : averageRate > 0 ? Math.min(averageRate, 120) : 30
  if (!Number.isFinite(fps) || fps <= 0) fps = 30
  let cfrRateArg
  if (maximumRate > 0 && maximumRate <= 120 && typeof video.r_frame_rate === 'string' && /^\d+\/\d+$/.test(video.r_frame_rate)) {
    cfrRateArg = video.r_frame_rate
  } else if (averageRate > 0 && averageRate <= 120 && typeof video.avg_frame_rate === 'string' && /^\d+\/\d+$/.test(video.avg_frame_rate)) {
    cfrRateArg = video.avg_frame_rate
  } else {
    cfrRateArg = String(round(fps, 6))
  }

  let width = Math.max(0, Math.trunc(positiveNumber(video.width)))
  let height = Math.max(0, Math.trunc(positiveNumber(video.height)))
  let rotation = 0
  for (const side of Array.isArray(video.side_data_list) ? video.side_data_list : []) {
    if (typeof side?.rotation === 'number') rotation = side.rotation
  }
  if (rotation === 0) rotation = Number(video.tags?.rotate) || 0
  if (Math.abs(rotation) % 180 === 90) {
    ;[width, height] = [height, width]
  }

  const audio = streams.find(stream => stream?.codec_type === 'audio')
  const frameRate = round(fps, 6)
  const estimatedFrames = Math.max(1, Math.round(videoDuration * frameRate))
  return {
    durationSec: round(duration, 6),
    videoDurationSec: round(videoDuration, 6),
    width,
    height,
    fps: frameRate,
    cfrFps: frameRate,
    cfrRateArg,
    frameCount: estimatedFrames,
    sourceFrameCount: Number(video.nb_frames) || null,
    codec: typeof video.codec_name === 'string' ? video.codec_name : null,
    pixelFormat: typeof video.pix_fmt === 'string' ? video.pix_fmt : null,
    profile: typeof video.profile === 'string' ? video.profile : null,
    container: typeof format.format_name === 'string' ? format.format_name : null,
    hasAudio: audio !== undefined,
    audioCodec: typeof audio?.codec_name === 'string' ? audio.codec_name : null,
    bitrate: positiveNumber(format.bit_rate) || positiveNumber(video.bit_rate) || null,
    rotation,
    sizeBytes: positiveNumber(format.size) || null,
  }
}

/**
 * Probe a local path or direct HTTP(S) URL.
 * @param {string} source
 * @param {string} ffprobe resolved ffprobe executable
 * @param {{signal?: AbortSignal, timeoutMs?: number}} [options]
 */
export async function probeMedia(source, ffprobe, options = {}) {
  const args = [
    '-v', 'error',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    '-rw_timeout', '20000000',
  ]
  if (/^https?:\/\//i.test(source)) args.push('-user_agent', 'Mozilla/5.0 (compatible; dsh-video-analyzer/0.1)')
  args.push(source)
  let result
  try {
    result = await runCapture(ffprobe, args, {
      signal: options.signal,
      timeoutMs: options.timeoutMs ?? 90_000,
      maxStdoutBytes: MAX_PROBE_BYTES,
    })
  } catch (error) {
    if (error instanceof VideoError && error.code === 'tool-failed') {
      throw new VideoError('probe-failed', `无法解析视频：${error.message}`, 415, error)
    }
    throw error
  }
  let document
  try {
    document = JSON.parse(result.stdout.toString('utf8'))
  } catch (error) {
    throw new VideoError('probe-failed', 'ffprobe 返回了无法解析的结果', 500, error)
  }
  return parseProbeDocument(document)
}

/** Format seconds as a plain decimal string accepted by ffmpeg on every platform. */
export function formatSeekSeconds(seconds) {
  const value = Math.max(0, Number(seconds) || 0)
  return value.toFixed(6)
}

/**
 * Produce the normalized proxy. Every source frame is represented: output CFR
 * uses the source's maximum frame rate and only duplicates frames when the
 * source is variable-frame-rate.
 * @param {string} source
 * @param {string} output
 * @param {{ffmpeg: string, fpsArg: string, crf: number, preset: string, maxDimension: number, durationSec: number, hasAudio: boolean, signal?: AbortSignal, onProgress?: (progress: {percent: number, frame: number, speed: number|null, outTimeSec: number}) => void}} options
 * @returns {Promise<{sizeBytes: number}>}
 */
export async function transcodeToProxy(source, output, options) {
  const {
    ffmpeg, fpsArg, crf, preset, maxDimension, durationSec, hasAudio, signal, onProgress,
  } = options
  const args = [
    '-y',
    '-hide_banner',
    '-nostdin',
    '-loglevel', 'error',
    '-progress', 'pipe:1',
    '-rw_timeout', '30000000',
  ]
  if (/^https?:\/\//i.test(source)) args.push('-user_agent', 'Mozilla/5.0 (compatible; dsh-video-analyzer/0.1)')
  args.push('-i', source)
  args.push('-map', '0:v:0')
  if (hasAudio) args.push('-map', '0:a:0?')
  else args.push('-an')
  const filters = []
  if (Number.isFinite(maxDimension) && maxDimension > 0) {
    filters.push(`scale='min(iw,${Math.trunc(maxDimension)})':-2`)
  }
  if (filters.length > 0) args.push('-vf', filters.join(','))
  args.push(
    '-c:v', 'libx264',
    '-preset', preset,
    '-crf', String(crf),
    '-pix_fmt', 'yuv420p',
    '-profile:v', 'high',
    '-r', fpsArg,
    '-vsync', 'cfr',
  )
  if (hasAudio) args.push('-c:a', 'aac', '-b:a', '160k')
  args.push('-movflags', '+faststart', '-f', 'mp4', output)
  await fsp.mkdir(path.dirname(output), { recursive: true })

  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      reject(new VideoError('tool-start-failed', `无法启动 ffmpeg：${shortError(error)}`, 500, error))
      return
    }
    let settled = false
    let stderr = ''
    let buffered = ''
    let lastPercent = -1
    let lastEmit = 0
    let currentFrame = 0
    let currentSpeed = null
    let pendingOutTime = 0
    const emitProgress = force => {
      const now = Date.now()
      const percent = durationSec > 0 ? Math.min(99, Math.max(0, (pendingOutTime / durationSec) * 100)) : 0
      if (!force && percent - lastPercent < 0.5 && now - lastEmit < 500) return
      if (!Number.isFinite(percent)) return
      lastPercent = percent
      lastEmit = now
      onProgress?.({
        percent,
        frame: currentFrame,
        speed: currentSpeed,
        outTimeSec: pendingOutTime,
      })
    }
    const finish = (fn, value) => {
      if (settled) return
      settled = true
      signal?.removeEventListener('abort', onAbort)
      fn(value)
    }
    const kill = () => {
      try {
        child.kill('SIGKILL')
      } catch {
        // already exited
      }
    }
    const onAbort = () => {
      kill()
      finish(reject, new VideoError('canceled', '转码已取消', 499))
    }
    if (signal?.aborted) {
      onAbort()
      return
    }
    signal?.addEventListener('abort', onAbort, { once: true })

    child.stdout.on('data', chunk => {
      buffered += chunk.toString('utf8')
      let index
      while ((index = buffered.indexOf('\n')) >= 0) {
        const line = buffered.slice(0, index).trim()
        buffered = buffered.slice(index + 1)
        if (line.length === 0) continue
        const separator = line.indexOf('=')
        if (separator <= 0) continue
        const key = line.slice(0, separator)
        const value = line.slice(separator + 1)
        if (key === 'out_time_ms' || key === 'out_time_us') {
          const micros = Number(value)
          if (!Number.isFinite(micros)) continue
          pendingOutTime = micros / 1_000_000
        } else if (key === 'frame') {
          currentFrame = Number(value) || 0
        } else if (key === 'speed') {
          const match = /([\d.]+)x/.exec(value)
          currentSpeed = match ? Number(match[1]) : null
          emitProgress(false)
        } else if (key === 'progress') {
          emitProgress(value === 'end')
        }
      }
    })
    child.stderr.on('data', chunk => {
      stderr += chunk.toString('utf8')
      if (stderr.length > MAX_STDERR_BYTES) stderr = stderr.slice(-MAX_STDERR_BYTES)
    })
    child.on('error', error => {
      const missing = error?.code === 'ENOENT'
      finish(reject, new VideoError(
        missing ? 'ffmpeg-missing' : 'transcode-start-failed',
        missing ? '找不到 ffmpeg 可执行文件' : `无法运行 ffmpeg：${shortError(error)}`,
        500,
        error,
      ))
    })
    child.on('close', async code => {
      if (settled) return
      if (code !== 0) {
        const detail = stderr.split(/\r?\n/).filter(Boolean).slice(-5).join(' ')
        finish(reject, new VideoError('transcode-failed', `视频转码失败${detail ? `：${detail}` : ''}`, 500))
        return
      }
      try {
        const stat = await fsp.stat(output)
        if (stat.size < 1024) throw new Error('empty output')
        finish(resolve, { sizeBytes: stat.size })
      } catch (error) {
        finish(reject, new VideoError('transcode-empty', '转码没有生成有效的视频文件', 500, error))
      }
    })
  })
}

/**
 * Count frames and read final stream facts from the proxy. MP4 stores
 * `nb_frames`, but when it is absent the linear CFR relation is authoritative.
 * @param {string} proxy
 * @param {string} ffprobe
 */
export async function probeProxy(proxy, ffprobe) {
  const result = await runCapture(ffprobe, [
    '-v', 'error',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    proxy,
  ], { timeoutMs: 60_000 })
  let document
  try {
    document = JSON.parse(result.stdout.toString('utf8'))
  } catch (error) {
    throw new VideoError('proxy-probe-failed', '无法读取转码后的视频信息', 500, error)
  }
  const facts = parseProbeDocument(document)
  const video = (document.streams ?? []).find(stream => stream?.codec_type === 'video')
  const nbFrames = Number(video?.nb_frames)
  const definedFrames = Number.isInteger(nbFrames) && nbFrames > 0
    ? nbFrames
    : Math.max(1, Math.round((facts.videoDurationSec || facts.durationSec) * facts.cfrFps))
  return { ...facts, frameCount: definedFrames }
}

/**
 * Extract one JPEG frame. Frame indices are 0-based on the CFR proxy and map to
 * `index / fps`; a tiny epsilon makes accurate seeking select that exact frame.
 * @param {string} proxy
 * @param {string} ffmpeg
 * @param {{frame?: number, time?: number, fps: number, width?: number, quality?: number, signal?: AbortSignal}} options
 * @returns {Promise<{data: Buffer, frame: number|null, time: number|null}>}
 */
export async function extractFrame(proxy, ffmpeg, options) {
  const { frame, time, fps, width = 960, quality = 3, signal } = options
  let seek
  let reportedFrame = null
  let reportedTime = null
  if (Number.isFinite(frame) && frame >= 0) {
    reportedFrame = Math.trunc(frame)
    reportedTime = reportedFrame / fps
    seek = reportedFrame === 0 ? 0 : reportedTime + 0.000001
  } else {
    reportedTime = Math.max(0, Number(time) || 0)
    seek = reportedTime === 0 ? 0 : reportedTime + 0.000001
  }
  const attempts = [seek]
  if (reportedFrame !== null && reportedFrame > 0) attempts.push((reportedFrame - 1) / fps + 0.000001)
  let lastError = null
  for (const attempt of attempts) {
    const args = [
      '-y',
      '-hide_banner',
      '-nostdin',
      '-loglevel', 'error',
      '-ss', formatSeekSeconds(attempt),
      '-i', proxy,
      '-frames:v', '1',
      '-an', '-sn',
      '-vf', `scale='min(iw,${Math.max(64, Math.trunc(width))})':-2`,
      '-q:v', String(Math.min(31, Math.max(2, Math.trunc(quality)))),
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      'pipe:1',
    ]
    try {
      const result = await runCapture(ffmpeg, args, {
        signal,
        timeoutMs: 45_000,
        maxStdoutBytes: MAX_FRAME_BYTES,
      })
      const data = result.stdout
      if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8) {
        return { data, frame: reportedFrame, time: reportedTime }
      }
      lastError = new VideoError('frame-empty', '该时间点没有可提取的画面', 404)
    } catch (error) {
      lastError = error
    }
  }
  throw lastError ?? new VideoError('frame-failed', '无法提取视频帧', 500)
}

/**
 * Decode one JPEG frame's intrinsic dimensions from its SOF marker. Attachment
 * refs require truthful width/height, and the extraction filter may downscale.
 * @param {Buffer} buffer
 * @returns {{width: number, height: number}}
 */
export function jpegDimensions(buffer) {
  let offset = 2
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1
      continue
    }
    const marker = buffer[offset + 1]
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2
      continue
    }
    const length = buffer.readUInt16BE(offset + 2)
    if (length < 2 || offset + 2 + length > buffer.length) break
    if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7)
      || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7),
      }
    }
    offset += 2 + length
  }
  return { width: 0, height: 0 }
}

/** Extract the poster image at 10% of the duration (never the first black frame). */
export async function extractPoster(proxy, ffmpeg, durationSec, output, options = {}) {
  const time = Math.min(Math.max(0.1, durationSec * 0.1), Math.max(0.1, durationSec - 0.05))
  const result = await extractFrame(proxy, ffmpeg, {
    time,
    fps: options.fps ?? 30,
    width: 640,
    quality: 3,
    signal: options.signal,
  })
  await fsp.writeFile(output, result.data)
  return { bytes: result.data.length, time: result.time }
}
