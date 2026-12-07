/** Small pure helpers shared by the media pipeline, routes, and tests. */

import fs from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'

/**
 * Evaluate an ffprobe rational such as `30000/1001`.
 * @param {unknown} value
 * @returns {number}
 */
export function parseFraction(value) {
  if (typeof value !== 'string' || value.length === 0) return 0
  const [a, b] = value.split('/')
  const numerator = Number(a)
  const denominator = b === undefined ? 1 : Number(b)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return 0
  return numerator / denominator
}

/** Clamp a number into [min, max]. */
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

/** Round to a fixed number of decimals. */
export function round(value, digits = 3) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** A compact, filesystem-safe random id. */
export function createId() {
  return randomBytes(8).toString('base64url').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 11)
}

/** Convert an unknown value to a finite non-negative number. */
export function positiveNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : 0
}

/** Format seconds as `H:MM:SS` or `M:SS`. */
export function formatDuration(seconds) {
  const total = Math.max(0, Number(seconds) || 0)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = Math.floor(total % 60)
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

/** Return the extension of a display filename, lower-cased and bounded. */
export function safeExtension(name) {
  const extension = path.extname(typeof name === 'string' ? name : '').toLowerCase()
  if (!/^\.[a-z0-9]{1,8}$/.test(extension)) return '.bin'
  return extension
}

/** Strip path separators and control characters from a user-supplied title. */
export function sanitizeTitle(value, fallback = 'Untitled video') {
  const text = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : ''
  if (text.length === 0) return fallback
  return text.slice(0, 160)
}

/** Derive a title from a URL or file path without throwing on malformed input. */
export function titleFromSource(value, fallback = 'Untitled video') {
  try {
    if (typeof value !== 'string' || value.trim().length === 0) return fallback
    if (/^https?:\/\//i.test(value)) {
      const url = new URL(value)
      const leaf = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '')
      return sanitizeTitle(leaf || url.hostname, fallback)
    }
    const leaf = value.split(/[\\/]/).filter(Boolean).pop() ?? ''
    return sanitizeTitle(leaf, fallback)
  } catch {
    return fallback
  }
}

/** Sleep for a positive duration. */
export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error('aborted'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, Math.max(0, ms))
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason ?? new Error('aborted'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Read a JSON file, returning the fallback when it is absent or malformed. */
export async function readJson(file, fallback) {
  try {
    const text = await fs.readFile(file, 'utf8')
    return JSON.parse(text)
  } catch {
    return fallback
  }
}

/** Atomically replace a JSON file (write a sibling temp file, then rename). */
export async function writeJsonAtomic(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  await moveFile(temporary, file)
}

/**
 * Move one file, falling back to copy+unlink when a sandboxed filesystem
 * refuses the rename with EXDEV/EPERM. The fallback is not atomic, but it keeps
 * the plugin working on filtered filesystems where rename is unavailable.
 */
export async function moveFile(from, to) {
  try {
    await fs.rename(from, to)
  } catch (error) {
    if (!['EXDEV', 'EPERM', 'EACCES', 'ENOTSUP'].includes(error?.code)) throw error
    await fs.copyFile(from, to)
    await fs.rm(from, { force: true })
  }
}

/** Recursively sum file sizes below a directory, ignoring missing paths. */
export async function directoryBytes(directory) {
  let total = 0
  let entries
  try {
    entries = await fs.readdir(directory, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const entry of entries) {
    const target = path.join(directory, entry.name)
    if (entry.isDirectory()) total += await directoryBytes(target)
    else if (entry.isFile()) {
      try {
        total += (await fs.stat(target)).size
      } catch {
        // A file removed while summing contributes nothing.
      }
    }
  }
  return total
}

/** Convert a model-supplied frame/time pair into a non-negative integer frame. */
export function normalizeFrame(value, frameCount) {
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) return null
  const frame = Math.floor(number)
  if (Number.isInteger(frameCount) && frameCount > 0 && frame >= frameCount) return frameCount - 1
  return frame
}

/** Convert seconds to a frame index for a CFR proxy. */
export function frameFromTime(seconds, fps, frameCount) {
  const value = Math.max(0, Number(seconds) || 0)
  const frame = Math.floor(value * fps + 1e-6)
  return normalizeFrame(frame, frameCount)
}

/** Convert a frame index to its start time in seconds. */
export function timeFromFrame(frame, fps) {
  return Math.max(0, Number(frame) || 0) / fps
}

/** Parse a single HTTP Range header; returns null for `bytes=-N` or malformed input. */
export function parseRange(header, size) {
  if (typeof header !== 'string') return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const [, rawStart, rawEnd] = match
  if (rawStart === '' && rawEnd === '') return null
  let start
  let end
  if (rawStart === '') {
    const suffix = Number(rawEnd)
    if (!Number.isInteger(suffix) || suffix <= 0) return null
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(rawStart)
    end = rawEnd === '' ? size - 1 : Number(rawEnd)
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0) return null
    if (start >= size) return { start, end: size - 1, unsatisfiable: true }
    if (end < start) return null
    end = Math.min(end, size - 1)
  }
  return { start, end }
}
