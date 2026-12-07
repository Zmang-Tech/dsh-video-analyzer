import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createId,
  formatDuration,
  frameFromTime,
  normalizeFrame,
  parseFraction,
  parseRange,
  safeExtension,
  titleFromSource,
} from '../lib/util.js'
import { formatSeekSeconds } from '../lib/media.js'
import {
  buildAnalysisText,
  formatTimestamp,
  spreadFrames,
} from '../lib/service.mjs'
import { normalizeSettings, publicVideo } from '../lib/store.js'
import { DEFAULT_SETTINGS, MAX_TOOL_FRAMES } from '../lib/constants.js'

test('parseFraction reads ffprobe rationals', () => {
  assert.equal(parseFraction('30000/1001'), 30000 / 1001)
  assert.equal(parseFraction('25/1'), 25)
  assert.equal(parseFraction('0/0'), 0)
  assert.equal(parseFraction('junk'), 0)
  assert.equal(parseFraction(undefined), 0)
})

test('formatDuration formats minutes and hours', () => {
  assert.equal(formatDuration(0), '0:00')
  assert.equal(formatDuration(65), '1:05')
  assert.equal(formatDuration(3661), '1:01:01')
  assert.equal(formatDuration(-4), '0:00')
})

test('safeExtension only keeps short alphanumeric extensions', () => {
  assert.equal(safeExtension('movie.MP4'), '.mp4')
  assert.equal(safeExtension('archive.tar.gz'), '.gz')
  assert.equal(safeExtension('no-extension'), '.bin')
  assert.equal(safeExtension('bad.ext with space'), '.bin')
  assert.equal(safeExtension(undefined), '.bin')
})

test('titleFromSource derives a clean display title', () => {
  assert.equal(titleFromSource('https://cdn.example.com/a%20b.mp4'), 'a b.mp4')
  assert.equal(titleFromSource('C:\\videos\\clip.mkv'), 'clip.mkv')
  assert.equal(titleFromSource('', 'fallback'), 'fallback')
})

test('createId is filesystem-safe and unique enough', () => {
  const values = new Set(Array.from({ length: 200 }, () => createId()))
  assert.equal(values.size, 200)
  for (const value of values) assert.match(value, /^[A-Za-z0-9_-]{6,}$/)
})

test('frame and time helpers are inverse on a CFR proxy', () => {
  assert.equal(frameFromTime(0, 30), 0)
  assert.equal(frameFromTime(1.001, 30), 30)
  assert.equal(normalizeFrame(99, 10), 9)
  assert.equal(normalizeFrame(-1, 10), null)
})

test('parseRange handles ordinary, open and suffix ranges', () => {
  assert.deepEqual(parseRange('bytes=10-19', 100), { start: 10, end: 19 })
  assert.deepEqual(parseRange('bytes=90-', 100), { start: 90, end: 99 })
  assert.deepEqual(parseRange('bytes=-10', 100), { start: 90, end: 99 })
  assert.deepEqual(parseRange('bytes=100-', 100), { start: 100, end: 99, unsatisfiable: true })
  assert.equal(parseRange('bytes=5-1', 100), null)
  assert.equal(parseRange('items=0-1', 100), null)
  assert.equal(parseRange(null, 100), null)
})

test('spreadFrames covers a range with unique sorted indices', () => {
  assert.deepEqual(spreadFrames(0, 100, 3), [0, 50, 100])
  assert.deepEqual(spreadFrames(7, 7, 4), [7])
  assert.deepEqual(spreadFrames(100, 0, 2), [0, 100])
  const many = spreadFrames(0, 1000, 999)
  assert.equal(many.length, MAX_TOOL_FRAMES)
  assert.deepEqual(many, [...many].sort((a, b) => a - b))
})

test('timestamp and analysis prompt describe frames and language', () => {
  assert.equal(formatTimestamp(0), '0:00.000')
  assert.equal(formatTimestamp(65.25), '1:05.250')
  const video = { title: 'Demo', durationSec: 10, width: 640, height: 360, fps: 30, frameCount: 300 }
  const frames = [{ frame: 10, time: 0.333 }, { frame: 20, time: 0.666 }]
  const zh = buildAnalysisText(video, frames, '发生了什么？', 'zh')
  assert.match(zh, /Demo/)
  assert.match(zh, /frame 10/)
  assert.match(zh, /Simplified Chinese/)
  assert.match(zh, /发生了什么？/)
  const en = buildAnalysisText(video, [frames[0]], '', 'en')
  assert.match(en, /English/)
  assert.match(en, /single frame/)
})

test('normalizeSettings validates and clamps', () => {
  const defaults = normalizeSettings(DEFAULT_SETTINGS, {})
  assert.equal(defaults.crf, 18)
  assert.equal(defaults.preset, 'fast')
  const clamped = normalizeSettings(defaults, { crf: 99, maxDimension: 10, preset: 'slow', keepOriginal: true })
  assert.equal(clamped.crf, 30)
  assert.equal(clamped.maxDimension, 120)
  assert.equal(clamped.preset, 'slow')
  assert.equal(clamped.keepOriginal, true)
  assert.throws(() => normalizeSettings(defaults, { crf: 'abc' }), /CRF/)
  assert.throws(() => normalizeSettings(defaults, { maxDimension: -2 }), /最大分辨率/)
  const patched = normalizeSettings(defaults, { ffmpegPath: 'C:\\ffmpeg.exe', chatProvider: 'p', chatModel: 'm' })
  assert.equal(patched.ffmpegPath, 'C:\\ffmpeg.exe')
  assert.equal(patched.chatProvider, 'p')
})

test('publicVideo hides local source values and derives URLs', () => {
  const ready = publicVideo({
    id: 'abc',
    title: 'T',
    status: 'ready',
    sourceValue: 'C:\\secret\\file.mp4',
    files: { proxy: 'proxy.mp4' },
    poster: true,
    createdAt: 1,
    updatedAt: 2,
    durationSec: 1,
    width: 2,
    height: 3,
    fps: 30,
    frameCount: 30,
  })
  assert.equal(ready.sourceValue, undefined)
  assert.equal(ready.mediaUrl, '/api/video-analyzer/media?id=abc')
  assert.equal(ready.posterUrl, '/api/video-analyzer/poster?id=abc')
  const pending = publicVideo({ id: 'x', title: 'T', status: 'transcoding', createdAt: 1, updatedAt: 1 })
  assert.equal(pending.mediaUrl, null)
  assert.equal(pending.posterUrl, null)
})

test('formatSeekSeconds is fixed-point, never scientific notation', () => {
  assert.equal(formatSeekSeconds(0), '0.000000')
  assert.equal(formatSeekSeconds(1e-6), '0.000001')
  assert.equal(formatSeekSeconds(12.5), '12.500000')
})
