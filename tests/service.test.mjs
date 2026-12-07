import test from 'node:test'
import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { VideoStore } from '../lib/store.js'
import { VideoAnalyzerService, buildAnalysisText } from '../lib/service.mjs'
import { createHandlers } from '../lib/routes.js'
import { createToolDefinition } from '../lib/tools.js'

process.env.DSH_VIDEO_ANALYZER_NO_BINARY_CACHE = '1'

const root = path.resolve('.tmp-tests')

function fakeServices(options = {}) {
  const saved = []
  const attachments = {
    async saveImage(input) {
      saved.push(input)
      return {
        attachmentId: `att_${saved.length}`,
        mediaType: 'image/jpeg',
        bytes: input.data.length,
        width: 2,
        height: 2,
        name: input.name,
      }
    },
  }
  const llm = {
    inputs: [],
    listProviders: () => [{ id: 'fake', name: 'Fake vision' }],
    listModels: async () => [{ id: 'vision', name: 'Vision', inputModalities: ['text', 'image'] }],
    resolveModelInfo: async () => ({ provider: 'fake', model: 'vision', inputModalities: ['text', 'image'] }),
    async *stream(input) {
      this.inputs.push(input)
      yield { type: 'text-delta', text: '画面里有一只猫。' }
      yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
  const ctx = {
    get: name => (name === 'llm' ? llm : name === 'attachments' ? attachments : undefined),
    logger: { info: () => {}, warn: () => {}, error: () => {} },
  }
  return { ctx, llm, attachments, saved, options }
}

async function makeService(name, options = {}) {
  const directory = path.join(root, name)
  await fsp.rm(directory, { recursive: true, force: true })
  await fsp.mkdir(directory, { recursive: true })
  const fake = fakeServices(options)
  const store = new VideoStore(directory, { logger: { info: () => {}, warn: () => {} } })
  await store.init()
  const service = new VideoAnalyzerService({ ctx: fake.ctx, store, logger: { info: () => {}, warn: () => {} } })
  await service.init()
  service.getFrame = async (video, input) => ({
    data: Buffer.from([0xff, 0xd8, 0x01, 0xff, 0xd9]),
    frame: input.frame,
    time: input.frame / video.fps,
    width: 2,
    height: 2,
    file: `frame-${input.frame}.jpg`,
  })
  const video = store.createVideo({
    title: 'Test video',
    status: 'ready',
    sourceKind: 'path',
    sourceMode: 'external',
    sourceValue: 'test.mp4',
  })
  store.update(video.id, {
    status: 'ready',
    durationSec: 10,
    width: 640,
    height: 360,
    fps: 30,
    frameCount: 300,
    poster: true,
    files: { proxy: 'proxy.mp4' },
  })
  return { directory, store, service, video, ...fake }
}

test('resolveChatRoute follows explicit provider/model settings', async () => {
  const { directory, store, service } = await makeService('service-chat')
  try {
    store.saveSettings({ chatProvider: 'fake', chatModel: 'vision' })
    const route = await service.resolveChatRoute(true)
    assert.equal(route.available, true)
    assert.equal(route.image, true)
    assert.equal(route.provider, 'fake')
    assert.equal(route.source, 'settings')
    assert.equal(service.chatCapability().available, true)
  } finally {
    await service.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('conversation model wins over settings and uses lowest analysis effort', async () => {
  const { directory, store, service, video, llm } = await makeService('service-agent-route')
  try {
    llm.resolveModelInfo = async () => ({
      provider: 'fake',
      model: 'vision',
      inputModalities: ['text', 'image'],
      defaultMaxTokens: 8192,
      reasoning: { efforts: [{ id: 'off', name: 'Off' }, { id: 'max', name: 'Max' }] },
    })
    store.saveSettings({ chatProvider: 'fake', chatModel: 'pinned-elsewhere' })
    service.setAgent({
      id: 'agent-1',
      model: { current: () => ({ provider: 'fake', model: 'vision', reasoningEffort: 'max' }) },
      session: { requestHeader: () => null },
      options: {},
    })
    const route = await service.resolveChatRoute(true)
    assert.equal(route.source, 'agent')
    assert.equal(route.provider, 'fake')
    assert.equal(route.model, 'vision')
    assert.equal(route.reasoningEffort, 'max')
    assert.equal(route.analysisEffort, 'off')
    assert.equal(route.maxTokens, 8192)
    assert.equal(service.chatCapability().source, 'agent')

    const result = await service.analyze({ videoId: video.id, mode: 'frame', frame: 1, onEvent: () => {} })
    assert.equal(result.text, '画面里有一只猫。')
    assert.equal(llm.inputs[0].reasoningEffort, 'off')
    assert.equal(llm.inputs[0].maxTokens, 8192)
  } finally {
    await service.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('analyze retries once with a larger budget when reasoning exhausts max-tokens', async () => {
  const { directory, store, service, video, llm } = await makeService('service-retry')
  try {
    llm.resolveModelInfo = async () => ({
      provider: 'fake',
      model: 'vision',
      inputModalities: ['text', 'image'],
      defaultMaxTokens: 4096,
      reasoning: { efforts: [{ id: 'off', name: 'Off' }] },
    })
    let calls = 0
    llm.stream = async function* stream(input) {
      this.inputs.push(input)
      calls += 1
      if (calls === 1) {
        yield { type: 'finish', reason: { kind: 'max-tokens' } }
        return
      }
      yield { type: 'text-delta', text: '第二次拿到了答案。' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    }
    service.setAgent({
      id: 'agent-retry',
      model: { current: () => ({ provider: 'fake', model: 'vision' }) },
      session: { requestHeader: () => null },
      options: {},
    })
    const result = await service.analyze({ videoId: video.id, mode: 'frame', frame: 2, onEvent: () => {} })
    assert.equal(result.text, '第二次拿到了答案。')
    assert.equal(llm.inputs.length, 2)
    assert.ok(llm.inputs[1].maxTokens > llm.inputs[0].maxTokens)
  } finally {
    await service.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})


test('analysisFrames spreads frame and range requests', async () => {
  const { directory, store, service, video } = await makeService('service-frames')
  try {
    const record = store.getVideo(video.id)
    assert.deepEqual(service.analysisFrames(record, { mode: 'frame', frame: 42 }).frames, [42])
    assert.deepEqual(service.analysisFrames(record, { mode: 'frame', time: 1 }).frames, [30])
    assert.deepEqual(service.analysisFrames(record, { mode: 'range', startFrame: 0, endFrame: 299, count: 3 }).frames, [0, 150, 299])
    const list = service.frameList(record, { startFrame: 0, endFrame: 299, count: 4 })
    assert.equal(list.length, 4)
    assert.match(list[0].url, /frame\?id=/)
  } finally {
    await service.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('analyze streams a vision answer and persists history', async () => {
  const { directory, store, service, video, saved } = await makeService('service-analyze')
  try {
    store.saveSettings({ chatProvider: 'fake', chatModel: 'vision' })
    const events = []
    const result = await service.analyze({
      videoId: video.id,
      mode: 'range',
      startFrame: 10,
      endFrame: 100,
      count: 3,
      question: '发生了什么？',
      language: 'zh',
      onEvent: event => events.push(event),
    })
    assert.equal(result.text, '画面里有一只猫。')
    assert.equal(events[0].type, 'start')
    assert.equal(events[0].frames.length, 3)
    assert.equal(events.filter(event => event.type === 'delta').length, 1)
    assert.equal(events.at(-1).type, 'done')
    assert.equal(saved.length, 3)
    assert.equal(saved[0].mediaType, 'image/jpeg')
    const history = await store.listAnalyses(video.id)
    assert.equal(history.length, 1)
    assert.equal(history[0].answer, '画面里有一只猫。')
    assert.equal(history[0].question, '发生了什么？')
  } finally {
    await service.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('analyze rejects a text-only model with a clear code', async () => {
  const { directory, store, service, video, llm } = await makeService('service-text-only')
  try {
    llm.resolveModelInfo = async () => ({ provider: 'fake', model: 'text', inputModalities: ['text'] })
    store.saveSettings({ chatProvider: 'fake', chatModel: 'text' })
    await assert.rejects(
      () => service.analyze({ videoId: video.id, mode: 'frame', frame: 1, onEvent: () => {} }),
      error => error.code === 'chat-image-unsupported',
    )
  } finally {
    await service.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('SSE route emits data events and finishes', async () => {
  const { directory, store, service, video } = await makeService('service-sse')
  try {
    store.saveSettings({ chatProvider: 'fake', chatModel: 'vision' })
    const handlers = createHandlers(service, { logger: { warn: () => {} } })
    const response = await handlers.analyze(new Request('http://localhost/api/video-analyzer/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ videoId: video.id, mode: 'frame', frame: 5, question: 'What?' }),
    }))
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /text\/event-stream/)
    const text = await response.text()
    assert.match(text, /"type":"start"/)
    assert.match(text, /"type":"delta"/)
    assert.match(text, /"type":"done"/)
    assert.doesNotMatch(text, /"type":"error"/)
  } finally {
    await service.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('agent tool frame action attaches images and describes frames', async () => {
  const { directory, store, service, video } = await makeService('service-tool')
  try {
    service.toolFrames = async (_video, input) => {
      assert.equal(input.mode, 'frame')
      return [{
        index: 7,
        time: 7 / 30,
        data: Buffer.from([0xff, 0xd8, 0x01, 0xff, 0xd9]),
        width: 1280,
        height: 720,
        file: 'cached.jpg',
      }]
    }
    const tool = createToolDefinition({ service, ctx: { get: name => name === 'attachments' ? {
      async saveImage() {
        return { attachmentId: 'att_1', mediaType: 'image/jpeg', bytes: 4, width: 1280, height: 720, name: 'frame.jpg' }
      },
    } : undefined } })
    const value = await tool.execute({ action: 'frame', video_id: video.id, frame: 7 })
    assert.equal(value.ok, true)
    assert.equal(value.images.length, 1)
    assert.equal(value.frames[0].index, 7)
    const content = tool.output.render({}, value)
    assert.equal(content[0].type, 'text')
    assert.equal(content[1].type, 'image')
    assert.equal(content[1].attachment.attachmentId, 'att_1')
  } finally {
    await service.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('agent tool list renders without images', async () => {
  const { directory, store, service } = await makeService('service-tool-list')
  try {
    const tool = createToolDefinition({ service, ctx: { get: () => undefined } })
    const value = await tool.execute({ action: 'list' })
    assert.equal(value.ok, true)
    assert.equal(Array.isArray(value.images), false)
    const content = tool.output.render({}, value)
    assert.equal(content.length, 1)
    assert.equal(content[0].type, 'text')
    assert.match(content[0].text, /Test video|No videos/)
  } finally {
    await service.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('image render ignores a list value with no images array', () => {
  const fakeService = {
    store: { list: () => [], resolveVideo: () => { throw new Error('no video') } },
    publicJobs: () => [],
    chatCapability: () => ({ available: false }),
  }
  const tool = createToolDefinition({ service: fakeService, ctx: { get: () => undefined } })
  const content = tool.output.render({}, { ok: false, text: 'failed' })
  assert.equal(content.length, 1)
  assert.equal(content[0].text, 'failed')
})

test('frame time can be selected by timestamp as well as index', async () => {
  const { directory, store, service, video } = await makeService('service-frame-time')
  try {
    const record = store.getVideo(video.id)
    const frames = await service.toolFrames(record, { mode: 'frame', time: 1, width: 640 })
    assert.equal(frames.length, 1)
    assert.equal(frames[0].index, 30)
    assert.ok(Math.abs(frames[0].time - 1) < 0.0001)
  } finally {
    await service.dispose()
    await fsp.rm(directory, { recursive: true, force: true })
  }
})

test('buildAnalysisText includes the frame range and answer language', () => {
  const video = { title: 'T', durationSec: 10, width: 1, height: 1, fps: 30, frameCount: 300 }
  const text = buildAnalysisText(video, [{ frame: 1, time: 0.033 }, { frame: 2, time: 0.066 }], '', 'en')
  assert.match(text, /frame 1/)
  assert.match(text, /frame 2/)
  assert.match(text, /Answer in English/)
})
