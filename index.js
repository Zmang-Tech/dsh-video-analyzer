/**
 * dsh-video-analyzer — Host half.
 *
 * Registers the media pipeline service, the browser routes, and the
 * model-facing `video_analyzer` tool. The Client half lives in client.js and
 * is loaded by `dsh.client` in package.json.
 */

import os from 'node:os'
import path from 'node:path'
import { API_PREFIX, PLUGIN_ID } from './lib/constants.js'
import { createHandlers } from './lib/routes.js'
import { VideoAnalyzerService } from './lib/service.mjs'
import { VideoStore } from './lib/store.js'
import { createToolDefinition } from './lib/tools.js'
import { shortError } from './lib/errors.js'

/** Plugin row name. */
export const name = 'video-analyzer'

/** Host services required for activation; llm/attachments are read lazily. */
export const inject = ['connection', 'tools']

/** Resolve the plugin data directory under the Harness home. */
function resolveDataDirectory(ctx) {
  try {
    const homePath = ctx.get('dshHomePath')
    if (typeof homePath === 'function') return homePath('video-analyzer')
    if (typeof homePath === 'string' && homePath.length > 0) return path.join(homePath, 'video-analyzer')
  } catch {
    // fall through to the environment
  }
  const home = process.env.DSH_HOME?.trim() || path.join(os.homedir(), '.dsh')
  return path.join(home, 'video-analyzer')
}

function makeLogger(ctx) {
  const bind = level => {
    const logger = ctx.logger
    return typeof logger?.[level] === 'function' ? logger[level].bind(logger) : () => {}
  }
  return {
    info: bind('info'),
    warn: bind('warn'),
    error: bind('error'),
    debug: bind('debug'),
  }
}

function disposeRegistration(registration) {
  if (typeof registration === 'function') return registration
  if (registration && typeof registration.dispose === 'function') return () => registration.dispose()
  return null
}

/** Register all exact Fetch routes; a duplicate path is logged, not fatal. */
function registerRoutes(ctx, service, logger) {
  const handlers = createHandlers(service, { logger })
  const get = (route, fetch) => ({ path: route, methods: ['GET', 'HEAD'], requestBody: 'buffered', fetch })
  const post = (route, fetch, body = 'buffered') => ({ path: route, methods: ['POST'], requestBody: body, fetch })
  const routes = [
    get(`${API_PREFIX}/state`, handlers.state),
    post(`${API_PREFIX}/action`, handlers.action),
    post(`${API_PREFIX}/upload`, handlers.upload, 'streaming'),
    get(`${API_PREFIX}/media`, handlers.media),
    get(`${API_PREFIX}/poster`, handlers.poster),
    get(`${API_PREFIX}/frame`, handlers.frame),
    get(`${API_PREFIX}/frames`, handlers.frames),
    get(`${API_PREFIX}/analyses`, handlers.analyses),
    get(`${API_PREFIX}/models`, handlers.models),
    post(`${API_PREFIX}/analyze`, handlers.analyze),
  ]

  ctx.effect(() => {
    const disposers = []
    for (const route of routes) {
      try {
        const registration = ctx.connection.fetch.register(route)
        const dispose = disposeRegistration(registration)
        if (dispose !== null) disposers.push(dispose)
      } catch (error) {
        logger.warn(`[${PLUGIN_ID}] cannot register ${route.path}: ${shortError(error)}`)
      }
    }
    logger.info(`[${PLUGIN_ID}] ${disposers.length}/${routes.length} routes registered`)
    return () => {
      for (const dispose of disposers) {
        try {
          Promise.resolve(dispose()).catch(() => {})
        } catch {
          // ignore teardown failures
        }
      }
    }
  }, `${PLUGIN_ID}: fetch routes`)
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export async function apply(ctx) {
  const logger = makeLogger(ctx)
  const dataDirectory = resolveDataDirectory(ctx)
  const store = new VideoStore(dataDirectory, { logger })
  await store.init()
  const service = new VideoAnalyzerService({ ctx, store, logger })
  await service.init()

  // The page's analysis chat follows the live conversation's selected model.
  // Seed already-created Agents first: a plugin reload must not forget the
  // conversation that is already open when `agent/created` has fired.
  try {
    const registry = ctx.get('agents')
    if (registry && typeof registry.list === 'function') {
      for (const agent of registry.list()) service.setAgent(agent)
    }
  } catch (error) {
    logger.warn(`[${PLUGIN_ID}] cannot seed live agents: ${shortError(error)}`)
  }
  ctx.on('agent/created', ({ agent }) => {
    service.setAgent(agent)
  })
  ctx.on('agent/disposed', ({ agent }) => {
    service.removeAgent(agent)
  })

  registerRoutes(ctx, service, logger)

  ctx.effect(() => {
    let dispose = null
    try {
      dispose = ctx.tools.register(createToolDefinition({ service, ctx, logger }))
      logger.info(`[${PLUGIN_ID}] video_analyzer tool registered`)
    } catch (error) {
      logger.warn(`[${PLUGIN_ID}] cannot register video_analyzer: ${shortError(error)}`)
    }
    return () => {
      if (typeof dispose === 'function') {
        try {
          Promise.resolve(dispose()).catch(() => {})
        } catch {
          // ignore
        }
      }
    }
  }, `${PLUGIN_ID}: video_analyzer tool`)

  ctx.effect(() => () => {
    void service.dispose().catch(error => {
      logger.warn(`[${PLUGIN_ID}] dispose failed: ${shortError(error)}`)
    })
  }, `${PLUGIN_ID}: service lifecycle`)

  logger.info(`[${PLUGIN_ID}] ready (data: ${dataDirectory})`)
}
