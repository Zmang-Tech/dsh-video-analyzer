/**
 * Durable plugin state: one index.json plus one directory per video.
 *
 * The Host is the only writer. Progress updates stay in memory and are flushed
 * on a debounce; status transitions flush promptly. Video ids are random and
 * never derived from a path, and snapshots expose media URLs instead of files.
 */

import fsp from 'node:fs/promises'
import path from 'node:path'
import {
  DEFAULT_MAX_UPLOAD_BYTES,
  DEFAULT_SETTINGS,
  MAX_ANALYSES,
  PRESETS,
  STATE_VERSION,
} from './constants.js'
import { VideoError } from './errors.js'
import {
  clamp,
  createId,
  directoryBytes,
  readJson,
  sanitizeTitle,
  titleFromSource,
  writeJsonAtomic,
} from './util.js'

const MAX_TITLE = 160
const MIN_UPLOAD_BYTES = 64 * 1024 * 1024
const MAX_UPLOAD_LIMIT = 32 * 1024 * 1024 * 1024

/** Validate and normalize a title-like string. */
function normalizeText(value, fallback = '') {
  if (typeof value !== 'string') return fallback
  return value.trim().slice(0, MAX_TITLE)
}

/** Validate a path-like setting. */
function normalizePath(value) {
  return typeof value === 'string' ? value.trim().slice(0, 4096) : ''
}

/**
 * Merge a partial settings patch over current settings.
 * @param {any} current
 * @param {any} patch
 * @returns {any}
 */
export function normalizeSettings(current, patch = {}) {
  const base = { ...DEFAULT_SETTINGS, ...(current ?? {}) }
  const next = { ...base }
  if (patch === null || typeof patch !== 'object') return next
  if (typeof patch.preset === 'string' && PRESETS.includes(patch.preset)) next.preset = patch.preset
  if (patch.crf !== undefined) {
    const crf = Number(patch.crf)
    if (!Number.isInteger(crf)) throw new VideoError('invalid-settings', 'CRF 必须是整数')
    next.crf = clamp(crf, 14, 30)
  }
  if (patch.maxDimension !== undefined) {
    const dimension = Number(patch.maxDimension)
    if (!Number.isInteger(dimension) || dimension < 0) throw new VideoError('invalid-settings', '最大分辨率必须是 0 或正整数')
    next.maxDimension = dimension === 0 ? 0 : clamp(dimension, 120, 4096)
  }
  if (patch.keepOriginal !== undefined) next.keepOriginal = Boolean(patch.keepOriginal)
  if (patch.ffmpegPath !== undefined) next.ffmpegPath = normalizePath(patch.ffmpegPath)
  if (patch.ffprobePath !== undefined) next.ffprobePath = normalizePath(patch.ffprobePath)
  if (patch.chatProvider !== undefined) next.chatProvider = normalizeText(patch.chatProvider, '').slice(0, 200)
  if (patch.chatModel !== undefined) next.chatModel = normalizeText(patch.chatModel, '').slice(0, 200)
  if (patch.maxUploadBytes !== undefined) {
    const bytes = Number(patch.maxUploadBytes)
    if (!Number.isFinite(bytes)) throw new VideoError('invalid-settings', '上传上限必须是数字')
    next.maxUploadBytes = Math.trunc(clamp(bytes, MIN_UPLOAD_BYTES, MAX_UPLOAD_LIMIT))
  }
  return next
}

/** Build the stable public shape of one video record. */
export function publicVideo(video) {
  if (video === null || typeof video !== 'object') return null
  const ready = video.status === 'ready'
  const id = video.id
  return {
    id,
    title: video.title,
    status: video.status,
    phase: video.phase ?? '',
    progress: Number(video.progress) || 0,
    uploadProgress: video.uploadProgress === null || video.uploadProgress === undefined
      ? null
      : Number(video.uploadProgress),
    message: video.message ?? '',
    error: video.error && typeof video.error === 'object'
      ? { code: String(video.error.code ?? 'failed'), message: String(video.error.message ?? '') }
      : null,
    sourceKind: video.sourceKind,
    sourceLabel: video.sourceLabel ?? '',
    createdAt: Number(video.createdAt) || 0,
    updatedAt: Number(video.updatedAt) || 0,
    readyAt: video.readyAt ?? null,
    durationSec: video.durationSec ?? null,
    width: video.width ?? null,
    height: video.height ?? null,
    fps: video.fps ?? null,
    frameCount: video.frameCount ?? null,
    codec: video.codec ?? null,
    originalSizeBytes: video.originalSizeBytes ?? null,
    proxySizeBytes: video.proxySizeBytes ?? null,
    analysisCount: Number(video.analysisCount) || 0,
    posterUrl: ready && video.poster === true ? `/api/video-analyzer/poster?id=${encodeURIComponent(id)}` : null,
    mediaUrl: ready ? `/api/video-analyzer/media?id=${encodeURIComponent(id)}` : null,
  }
}

/** One video directory plus the shared index document. */
export class VideoStore {
  /**
   * @param {string} dataDirectory absolute plugin data directory
   * @param {{logger?: any}} [options]
   */
  constructor(dataDirectory, options = {}) {
    this.dataDir = dataDirectory
    this.videosDir = path.join(dataDirectory, 'videos')
    this.framesDir = path.join(dataDirectory, 'frames')
    this.indexFile = path.join(dataDirectory, 'index.json')
    this.logger = options.logger
    /** @type {Map<string, any>} */
    this.videos = new Map()
    this.settings = { ...DEFAULT_SETTINGS }
    this.saveTimer = null
    this.writeChain = Promise.resolve()
    this.storageCache = { at: 0, value: null }
    this.disposed = false
  }

  async init() {
    await fsp.mkdir(this.videosDir, { recursive: true })
    await fsp.mkdir(this.framesDir, { recursive: true })
    const document = await readJson(this.indexFile, null)
    if (document !== null && typeof document === 'object') {
      try {
        this.settings = normalizeSettings(document.settings, document.settings ?? {})
      } catch (error) {
        this.logger?.warn?.(`[dsh-video-analyzer] invalid stored settings, using defaults: ${error instanceof Error ? error.message : error}`)
        this.settings = { ...DEFAULT_SETTINGS }
      }
      const list = Array.isArray(document.videos) ? document.videos : []
      for (const raw of list) {
        if (raw === null || typeof raw !== 'object') continue
        if (typeof raw.id !== 'string' || !/^[A-Za-z0-9_-]{6,32}$/.test(raw.id)) continue
        try {
          const video = this.repairRecord(raw)
          this.videos.set(video.id, video)
        } catch (error) {
          this.logger?.warn?.(`[dsh-video-analyzer] cannot load video ${raw.id}: ${error instanceof Error ? error.message : error}`)
        }
      }
    }
    // Interrupted work cannot resume a network or child process across restarts.
    for (const video of this.videos.values()) {
      if (['queued', 'uploading', 'probing', 'transcoding', 'finalizing'].includes(video.status)) {
        this.update(video.id, {
          status: 'failed',
          phase: 'interrupted',
          progress: 0,
          message: '插件重启，任务已中断',
          error: { code: 'interrupted', message: '插件重启，任务已中断；可重新导入或重试' },
        }, { flush: false })
      }
    }
    this.scheduleSave()
    this.logger?.info?.(`[dsh-video-analyzer] state loaded: ${this.videos.size} video(s)`)
  }

  /** Fill missing record fields and drop invalid paths/statuses. */
  repairRecord(raw) {
    const status = ['queued', 'uploading', 'probing', 'transcoding', 'finalizing', 'ready', 'failed', 'canceled'].includes(raw.status)
      ? raw.status
      : 'failed'
    const sourceKind = ['upload', 'path', 'url'].includes(raw.sourceKind) ? raw.sourceKind : 'upload'
    const sourceMode = ['managed', 'external', 'url'].includes(raw.sourceMode)
      ? raw.sourceMode
      : sourceKind === 'url' ? 'url' : sourceKind === 'path' ? 'external' : 'managed'
    return {
      id: raw.id,
      title: sanitizeTitle(raw.title, titleFromSource(raw.sourceLabel, 'Untitled video')),
      status,
      phase: typeof raw.phase === 'string' ? raw.phase : '',
      progress: status === 'ready' ? 100 : clamp(Number(raw.progress) || 0, 0, 100),
      uploadProgress: null,
      message: typeof raw.message === 'string' ? raw.message : '',
      error: raw.error && typeof raw.error === 'object'
        ? { code: String(raw.error.code ?? 'failed'), message: String(raw.error.message ?? '') }
        : null,
      sourceKind,
      sourceMode,
      sourceLabel: typeof raw.sourceLabel === 'string' ? raw.sourceLabel : '',
      sourceValue: typeof raw.sourceValue === 'string' ? raw.sourceValue : '',
      files: raw.files && typeof raw.files === 'object' ? { ...raw.files } : {},
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      readyAt: Number(raw.readyAt) || null,
      durationSec: Number(raw.durationSec) || null,
      width: Number(raw.width) || null,
      height: Number(raw.height) || null,
      fps: Number(raw.fps) || null,
      frameCount: Number(raw.frameCount) || null,
      codec: typeof raw.codec === 'string' ? raw.codec : null,
      container: typeof raw.container === 'string' ? raw.container : null,
      originalSizeBytes: Number(raw.originalSizeBytes) || null,
      proxySizeBytes: Number(raw.proxySizeBytes) || null,
      poster: raw.poster === true,
      analysisCount: Number(raw.analysisCount) || 0,
      hasAudio: raw.hasAudio === true,
    }
  }

  /** Directory for one video's managed files. */
  videoDirectory(id) {
    return path.join(this.videosDir, id)
  }

  /** Absolute path to a managed file; only the plugin builds these. */
  managedPath(video, key) {
    const relative = video?.files?.[key]
    if (typeof relative !== 'string' || relative.length === 0) return null
    const base = this.videoDirectory(video.id)
    const resolved = path.resolve(base, relative)
    if (!resolved.startsWith(`${path.resolve(base)}${path.sep}`)) return null
    return resolved
  }

  /** Absolute proxy path for a ready video. */
  proxyPath(video) {
    return this.managedPath(video, 'proxy')
  }

  /** Absolute poster path when a poster exists. */
  posterPath(video) {
    return this.managedPath(video, 'poster')
  }

  /** Absolute path of the retained original, when one exists. */
  sourcePath(video) {
    if (video.sourceMode === 'url' && typeof video.sourceValue === 'string') return video.sourceValue
    if (video.sourceMode === 'external' && typeof video.sourceValue === 'string') return video.sourceValue
    return this.managedPath(video, 'source')
  }

  /** Deterministic cache path for one extracted frame. */
  frameCachePath(videoId, key) {
    return path.join(this.framesDir, videoId, `${key}.jpg`)
  }

  /** Create and insert a fresh record. */
  createVideo(fields) {
    const id = createId()
    const now = Date.now()
    const video = {
      id,
      title: sanitizeTitle(fields.title, 'Untitled video'),
      status: fields.status ?? 'queued',
      phase: fields.phase ?? 'queued',
      progress: 0,
      uploadProgress: null,
      message: fields.message ?? '',
      error: null,
      sourceKind: fields.sourceKind,
      sourceMode: fields.sourceMode,
      sourceLabel: fields.sourceLabel ?? '',
      sourceValue: fields.sourceValue ?? '',
      files: fields.files ?? {},
      createdAt: now,
      updatedAt: now,
      readyAt: null,
      durationSec: null,
      width: null,
      height: null,
      fps: null,
      frameCount: null,
      codec: null,
      container: null,
      originalSizeBytes: fields.originalSizeBytes ?? null,
      proxySizeBytes: null,
      poster: false,
      analysisCount: 0,
      hasAudio: false,
    }
    this.videos.set(id, video)
    this.invalidateStorage()
    this.scheduleSave()
    return video
  }

  /** Read one record by id. */
  getVideo(id) {
    if (typeof id !== 'string') throw new VideoError('invalid-video', '缺少视频 id')
    const video = this.videos.get(id)
    if (video === undefined) throw new VideoError('video-not-found', '视频不存在或已删除', 404)
    return video
  }

  /** Find a ready video, or the newest ready video when id is omitted. */
  resolveVideo(id) {
    if (typeof id === 'string' && id.length > 0) return this.getVideo(id)
    const ready = [...this.videos.values()]
      .filter(video => video.status === 'ready')
      .sort((a, b) => (b.readyAt ?? b.createdAt) - (a.readyAt ?? a.createdAt))
    if (ready.length === 0) throw new VideoError('no-video', '还没有可分析的视频', 404)
    return ready[0]
  }

  /** Patch one record; `flush` writes the state immediately. */
  update(id, patch, options = {}) {
    const video = this.videos.get(id)
    if (video === undefined) return null
    Object.assign(video, patch, { updatedAt: Date.now() })
    this.invalidateStorage()
    if (options.flush) void this.flush()
    else this.scheduleSave()
    return video
  }

  /** All videos, newest first. */
  list() {
    return [...this.videos.values()].sort((a, b) => b.createdAt - a.createdAt)
  }

  /** Snapshot document for the page. */
  snapshot(extra = {}) {
    return {
      version: STATE_VERSION,
      videos: this.list().map(publicVideo),
      settings: { ...this.settings },
      storage: this.storageStats(),
      limits: { maxDurationSec: 3600, maxUploadBytes: this.settings.maxUploadBytes },
      ...extra,
    }
  }

  /** Save validated settings. */
  saveSettings(patch) {
    this.settings = normalizeSettings(this.settings, patch)
    this.invalidateStorage()
    void this.flush()
    return { ...this.settings }
  }

  /** All analyses for one video, oldest first. */
  async listAnalyses(id) {
    this.getVideo(id)
    const file = path.join(this.videoDirectory(id), 'analyses.json')
    const list = await readJson(file, [])
    return Array.isArray(list) ? list : []
  }

  /** Append one analysis and trim the oldest entries. */
  async appendAnalysis(id, record) {
    const video = this.getVideo(id)
    const file = path.join(this.videoDirectory(id), 'analyses.json')
    const list = await readJson(file, [])
    const items = Array.isArray(list) ? list : []
    const entry = {
      id: `an_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
      ...record,
    }
    items.push(entry)
    const trimmed = items.slice(-MAX_ANALYSES)
    await fsp.mkdir(path.dirname(file), { recursive: true })
    await writeJsonAtomic(file, trimmed)
    video.analysisCount = trimmed.length
    this.scheduleSave()
    return entry
  }

  /** Delete a video directory, its frame cache, and its index row. */
  async deleteVideo(id) {
    const video = this.getVideo(id)
    this.videos.delete(id)
    this.invalidateStorage()
    await this.flush()
    const directory = this.videoDirectory(id)
    await fsp.rm(directory, { recursive: true, force: true })
    await fsp.rm(path.join(this.framesDir, id), { recursive: true, force: true })
    if (video.sourceMode === 'external') {
      // An external path is the user's file and is never deleted.
    }
    return true
  }

  /** Storage totals with a small cache because /state polls frequently. */
  storageStats() {
    const now = Date.now()
    if (this.storageCache.value !== null && now - this.storageCache.at < 5_000) return this.storageCache.value
    let proxyBytes = 0
    for (const video of this.videos.values()) proxyBytes += Number(video.proxySizeBytes) || 0
    const frameCacheBytes = this.storageCache.value?.frameCacheBytes ?? 0
    const value = {
      dataDir: this.dataDir,
      videoCount: this.videos.size,
      proxyBytes,
      frameCacheBytes,
    }
    this.storageCache = { at: now, value }
    return value
  }

  /** Recompute frame cache bytes asynchronously (called when the page asks). */
  async refreshStorage() {
    let frameCacheBytes = 0
    try {
      frameCacheBytes = await directoryBytes(this.framesDir)
    } catch {
      frameCacheBytes = 0
    }
    const value = {
      dataDir: this.dataDir,
      videoCount: this.videos.size,
      proxyBytes: this.list().reduce((sum, video) => sum + (Number(video.proxySizeBytes) || 0), 0),
      frameCacheBytes,
    }
    this.storageCache = { at: Date.now(), value }
    return value
  }

  invalidateStorage() {
    this.storageCache = { at: 0, value: null }
  }

  /** Debounced index write. */
  scheduleSave() {
    if (this.disposed) return
    if (this.saveTimer !== null) return
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      void this.flush()
    }, 500)
    this.saveTimer.unref?.()
  }

  /** Serialize one atomic index write. */
  async flush() {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    const document = {
      version: STATE_VERSION,
      settings: this.settings,
      videos: this.list(),
    }
    this.writeChain = this.writeChain
      .then(() => writeJsonAtomic(this.indexFile, document))
      .catch(error => {
        this.logger?.warn?.(`[dsh-video-analyzer] cannot save state: ${error instanceof Error ? error.message : error}`)
      })
    await this.writeChain
  }

  /** Stop timers and flush the final state. */
  async dispose() {
    this.disposed = true
    if (this.saveTimer !== null) clearTimeout(this.saveTimer)
    await this.flush()
  }
}
