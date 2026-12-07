import test from 'node:test'
import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { apply, name, inject } from '../index.js'

const root = path.resolve('.tmp-tests')
const dataRoot = path.join(root, 'plugin-home')

function fakeContext() {
  const routes = []
  const tools = []
  const listeners = new Map()
  const effects = []
  const ctx = {
    logger: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} },
    get(service) {
      if (service === 'dshHomePath') return (...segments) => path.join(dataRoot, ...segments)
      return undefined
    },
    on(event, listener) {
      const list = listeners.get(event) ?? []
      list.push(listener)
      listeners.set(event, list)
      return () => {}
    },
    effect(callback) {
      const dispose = callback()
      if (typeof dispose === 'function') effects.push(dispose)
      return () => {}
    },
    connection: {
      fetch: {
        register(route) {
          routes.push(route)
          return async () => {}
        },
      },
    },
    tools: {
      register(tool) {
        tools.push(tool)
        return () => {}
      },
    },
  }
  return { ctx, routes, tools, listeners, effects }
}

test('host plugin registers every route, the tool, and agent listeners', async () => {
  await fsp.rm(dataRoot, { recursive: true, force: true })
  await fsp.mkdir(dataRoot, { recursive: true })
  const { ctx, routes, tools, listeners, effects } = fakeContext()
  assert.equal(name, 'video-analyzer')
  assert.deepEqual(inject, ['connection', 'tools'])
  await apply(ctx)
  try {
    assert.equal(routes.length, 10)
    const paths = routes.map(route => route.path)
    assert.ok(paths.includes('/api/video-analyzer/state'))
    assert.ok(paths.includes('/api/video-analyzer/analyze'))
    const upload = routes.find(route => route.path === '/api/video-analyzer/upload')
    assert.equal(upload.requestBody, 'streaming')
    assert.equal(tools.length, 1)
    assert.equal(tools[0].name, 'video_analyzer')
    assert.equal(typeof tools[0].execute, 'function')
    assert.ok(listeners.get('agent/created')?.length > 0)
    assert.ok(listeners.get('agent/disposed')?.length > 0)
    assert.ok(await fsp.stat(dataRoot).then(stat => stat.isDirectory()))
  } finally {
    for (const dispose of effects.reverse()) {
      try {
        await dispose()
      } catch {
        // teardown best effort
      }
    }
    await fsp.rm(dataRoot, { recursive: true, force: true })
  }
})
