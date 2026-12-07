import test from 'node:test'
import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { VideoStore } from '../lib/store.js'
import { VideoAnalyzerService } from '../lib/service.mjs'
import { DEFAULT_SETTINGS } from '../lib/constants.js'
import { resolveMediaTools } from '../lib/media.js'
import { createHandlers } from '../lib/routes.js'

process.env.DSH_VIDEO_ANALYZER_NO_BINARY_CACHE = '1'

const root = path.resolve('.tmp-tests')
const dataDirectory = path.join(root, 'integration-data')

function run(binary, args, timeoutMs = 60_000) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { windowsHide: true })
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error(`timed out: ${binary} ${args.join(' ')}`))
    }, timeoutMs)
    child.stderr.on('data', chunk => { stderr += chunk.toString('utf8') })
    child.on('error', error => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', code => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(`exit ${code}: ${stderr.slice(-1000)}`))
    })
  })
}

test('end-to-end: generate video, transcode, verify frames and range media', { timeout: 180_000 }, async () => {
  await fsp.rm(dataDirectory, { recursive: true, force: true })
  await fsp.mkdir(dataDirectory, { recursive: true })
  const source = path.join(dataDirectory, 'source.mp4')
  const tools = await resolveMediaTools(DEFAULT_SETTINGS)
  assert.equal(tools.ffmpeg.ok, true, tools.ffmpeg.error ?? 'ffmpeg missing')
  assert.equal(tools.ffprobe.ok, true, tools.ffprobe.error ?? 'ffprobe missing')
  try {
    await run(tools.ffmpeg.path, [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=4',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-shortest', source,
    ])
    const ctx = { get: () => undefined, logger: { info: () => {}, warn: () => {} } }
    const store = new VideoStore(dataDirectory, { logger: { info: () => {}, warn: () => {} } })
    await store.init()
    const service = new VideoAnalyzerService({ ctx, store, logger: { info: () => {}, warn: () => {} } })
    await service.init()
    try {
      const video = await service.importPath({ path: source, title: 'E2E' })
      const deadline = Date.now() + 120_000
      let current
      while (Date.now() < deadline) {
        const snapshot = await service.state()
        current = snapshot.videos.find(item => item.id === video.id)
        if (current.status === 'ready' || current.status === 'failed') break
        await new Promise(resolve => setTimeout(resolve, 250))
      }
      assert.equal(current.status, 'ready', current.error?.message)
      assert.ok(current.durationSec > 3.8 && current.durationSec < 4.3, `duration ${current.durationSec}`)
      assert.ok(current.frameCount >= 99 && current.frameCount <= 101, `frames ${current.frameCount}`)
      assert.equal(current.width, 320)
      assert.equal(current.height, 180)
      assert.ok(current.proxySizeBytes > 1000)
      const frame = await service.getFrame(store.getVideo(video.id), { frame: 50, width: 240 })
      assert.equal(frame.data[0], 0xff)
      assert.equal(frame.data[1], 0xd8)
      assert.equal(frame.width, 240)
      const handlers = createHandlers(service, { logger: { warn: () => {} } })
      const range = await handlers.media(new Request(`http://localhost/api/video-analyzer/media?id=${video.id}`, {
        headers: { range: 'bytes=0-255' },
      }))
      assert.equal(range.status, 206)
      assert.equal((await range.arrayBuffer()).byteLength, 256)
      const poster = await handlers.poster(new Request(`http://localhost/api/video-analyzer/poster?id=${video.id}`))
      assert.equal(poster.status, 200)
      assert.ok((await poster.arrayBuffer()).byteLength > 500)
      const last = await service.getFrame(store.getVideo(video.id), { frame: current.frameCount - 1, width: 240 })
      assert.ok(last.data.length > 500)
    } finally {
      await service.dispose()
    }
  } finally {
    await fsp.rm(dataDirectory, { recursive: true, force: true })
  }
})
