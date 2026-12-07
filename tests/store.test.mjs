import test from 'node:test'
import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { VideoStore, normalizeSettings, publicVideo } from '../lib/store.js'
import { DEFAULT_SETTINGS } from '../lib/constants.js'

const root = path.resolve('.tmp-tests')
const makeStore = async name => {
  const directory = path.join(root, name)
  await fsp.rm(directory, { recursive: true, force: true })
  await fsp.mkdir(directory, { recursive: true })
  const store = new VideoStore(directory, { logger: { info: () => {}, warn: () => {} } })
  await store.init()
  return { store, directory }
}

test('store initializes defaults and persists video records', async () => {
  const { store, directory } = await makeStore('store-basic')
  try {
    const snapshot = store.snapshot()
    assert.equal(snapshot.version, 1)
    assert.deepEqual(snapshot.videos, [])
    assert.equal(snapshot.settings.crf, DEFAULT_SETTINGS.crf)
    const video = store.createVideo({
      title: 'Clip',
      status: 'uploading',
      phase: 'upload',
      sourceKind: 'upload',
      sourceMode: 'managed',
      sourceLabel: 'clip.mp4',
      sourceValue: 'clip.mp4',
      files: { source: 'source.mp4' },
    })
    assert.equal(video.status, 'uploading')
    assert.match(video.id, /^[A-Za-z0-9_-]+$/)
    store.update(video.id, { status: 'ready', phase: 'ready', durationSec: 4, width: 320, height: 180, fps: 25, frameCount: 100, poster: true, proxySizeBytes: 1234 })
    await store.flush()
    const snapshotAgain = store.snapshot()
    const item = snapshotAgain.videos[0]
    assert.equal(item.status, 'ready')
    assert.equal(item.durationSec, 4)
    assert.equal(item.sourceValue, undefined)
    assert.equal(item.mediaUrl, `/api/video-analyzer/media?id=${video.id}`)
    assert.equal(item.posterUrl, `/api/video-analyzer/poster?id=${video.id}`)

    const second = new VideoStore(directory, { logger: { info: () => {}, warn: () => {} } })
    await second.init()
    assert.equal(second.list().length, 1)
    assert.equal(second.list()[0].title, 'Clip')
  } finally {
    await store.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('store marks interrupted active work as failed on reload', async () => {
  const { store, directory } = await makeStore('store-interrupted')
  const video = store.createVideo({
    title: 'Broken',
    status: 'transcoding',
    phase: 'transcode',
    sourceKind: 'url',
    sourceMode: 'url',
    sourceValue: 'https://example.com/a.mp4',
  })
  await store.flush()
  await store.dispose()
  const second = new VideoStore(directory, { logger: { info: () => {}, warn: () => {} } })
  await second.init()
  const loaded = second.getVideo(video.id)
  assert.equal(loaded.status, 'failed')
  assert.equal(loaded.error.code, 'interrupted')
  await second.dispose()
  await fsp.rm(directory, { recursive: true, force: true })
})

test('analyses are capped and retrievable', async () => {
  const { store, directory } = await makeStore('store-analyses')
  try {
    const video = store.createVideo({ title: 'A', status: 'ready', sourceKind: 'path', sourceMode: 'external', sourceValue: 'x.mp4' })
    for (let index = 0; index < 55; index += 1) {
      await store.appendAnalysis(video.id, { answer: `answer ${index}` })
    }
    const items = await store.listAnalyses(video.id)
    assert.equal(items.length, 50)
    assert.equal(items[0].answer, 'answer 5')
    assert.equal(items.at(-1).answer, 'answer 54')
    assert.equal(store.getVideo(video.id).analysisCount, 50)
  } finally {
    await store.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('settings persist and invalid values are rejected', async () => {
  const { store, directory } = await makeStore('store-settings')
  try {
    const saved = store.saveSettings({ crf: 21, preset: 'medium', maxDimension: 1920, keepOriginal: true, chatProvider: 'p', chatModel: 'm' })
    assert.equal(saved.crf, 21)
    await store.flush()
    const second = new VideoStore(directory, { logger: { info: () => {}, warn: () => {} } })
    await second.init()
    assert.equal(second.settings.crf, 21)
    assert.equal(second.settings.maxDimension, 1920)
    assert.equal(second.settings.chatModel, 'm')
    await second.dispose()
    assert.throws(() => store.saveSettings({ crf: 1.5 }), /CRF/)
  } finally {
    await store.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('delete removes the managed directory and chooses the newest ready video', async () => {
  const { store, directory } = await makeStore('store-delete')
  try {
    const old = store.createVideo({ title: 'Old', status: 'ready', sourceKind: 'upload', sourceMode: 'managed', files: { proxy: 'proxy.mp4' } })
    store.update(old.id, { readyAt: 1 })
    const fresh = store.createVideo({ title: 'New', status: 'ready', sourceKind: 'upload', sourceMode: 'managed', files: { proxy: 'proxy.mp4' } })
    store.update(fresh.id, { readyAt: 2 })
    await fsp.mkdir(store.videoDirectory(fresh.id), { recursive: true })
    await fsp.writeFile(path.join(store.videoDirectory(fresh.id), 'proxy.mp4'), 'x')
    assert.equal(store.resolveVideo(undefined).id, fresh.id)
    await store.deleteVideo(fresh.id)
    assert.equal(store.list().length, 1)
    await assert.rejects(() => fsp.stat(store.videoDirectory(fresh.id)))
  } finally {
    await store.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('sourcePath resolves managed, external, and URL sources', async () => {
  const { store, directory } = await makeStore('store-source-path')
  try {
    const managed = store.createVideo({
      title: 'Managed',
      sourceKind: 'upload',
      sourceMode: 'managed',
      sourceValue: 'clip.mp4',
      files: { source: 'source.mp4' },
    })
    assert.equal(store.sourcePath(managed), path.join(store.videoDirectory(managed.id), 'source.mp4'))
    const external = store.createVideo({ title: 'External', sourceKind: 'path', sourceMode: 'external', sourceValue: 'C:\\video.mp4' })
    assert.equal(store.sourcePath(external), 'C:\\video.mp4')
    const remote = store.createVideo({ title: 'Remote', sourceKind: 'url', sourceMode: 'url', sourceValue: 'https://example.com/a.mp4' })
    assert.equal(store.sourcePath(remote), 'https://example.com/a.mp4')
  } finally {
    await store.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('normalizeSettings accepts a reset to defaults', () => {
  const partial = normalizeSettings(DEFAULT_SETTINGS, { preset: 'nope', crf: 18 })
  assert.equal(partial.preset, 'fast')
  assert.equal(partial.crf, 18)
})

test('publicVideo tolerates a minimal record', () => {
  const result = publicVideo({ id: 'x', title: 'T', status: 'queued', sourceKind: 'url', createdAt: 1, updatedAt: 2 })
  assert.equal(result.progress, 0)
  assert.equal(result.mediaUrl, null)
  assert.equal(result.error, null)
})
