/**
 * Agent-facing `video_analyzer` tool. It reads the same workspace the page
 * shows; the model can list videos, inspect metadata, import a direct URL, and
 * receive real frame images for any frame or range so it can analyze the video
 * itself. Frame indices are 0-based on the normalized CFR proxy.
 */

import { MAX_TOOL_FRAMES } from './constants.js'
import { shortError } from './errors.js'

const ACTIONS = ['list', 'inspect', 'frame', 'frames', 'import_url', 'status', 'models']

/** Compact metadata for one video. */
function summarizeVideo(video) {
  return {
    id: video.id,
    title: video.title,
    status: video.status,
    durationSec: video.durationSec,
    duration: formatDurationText(video.durationSec),
    width: video.width,
    height: video.height,
    fps: video.fps,
    frameCount: video.frameCount,
    codec: video.codec,
    sourceKind: video.sourceKind,
    sourceLabel: video.sourceLabel,
    analysisCount: video.analysisCount ?? 0,
    error: video.error ?? null,
    mediaUrl: video.status === 'ready' ? `/api/video-analyzer/media?id=${video.id}` : null,
  }
}

function formatDurationText(seconds) {
  const total = Math.max(0, Number(seconds) || 0)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${rest.toFixed(2).padStart(5, '0')}`
}

/** Text summary for one frame/frames result. */
function frameSummary(video, frames, mode) {
  const header = mode === 'range'
    ? `Frames from "${video.title}" (${video.fps} fps, ${video.frameCount} frames)`
    : `Frame ${frames[0]?.index ?? 0} from "${video.title}" (${video.fps} fps)`
  const lines = frames.map(item => `- frame ${item.index} at ${item.time.toFixed(3)} s`)
  return `${header}\n${lines.join('\n')}`
}

/**
 * Build the tool definition around the shared service.
 * @param {{service: import('./service.mjs').VideoAnalyzerService, ctx: any, logger: any}} options
 */
export function createToolDefinition(options) {
  const { service, ctx } = options
  const logger = options.logger

  const imageBlocks = value => (Array.isArray(value.images) ? value.images : [])
    .filter(image => image.attachmentId !== undefined)
    .map(image => ({
      type: 'image',
      attachment: {
        attachmentId: image.attachmentId,
        mediaType: image.mediaType,
        bytes: image.bytes,
        width: image.width,
        height: image.height,
        ...(image.name === undefined ? {} : { name: image.name }),
      },
    }))

  const render = (_args, value) => {
    const blocks = [{ type: 'text', text: typeof value.text === 'string' ? value.text : '' }]
    for (const block of imageBlocks(value)) blocks.push(block)
    return blocks
  }

  return {
    name: 'video_analyzer',
    description:
      'Analyze videos imported into the dsh-video-analyzer workspace. Use action=list first. '
      + 'action=frame returns one frame image for the model to inspect; action=frames returns up to 8 evenly '
      + 'spaced images from a frame range so you can analyze a segment, or step through a scene by asking for '
      + 'adjacent frames. Frames are 0-based; all times are seconds. Use action=import_url for a direct HTTP(S) '
      + 'video URL and action=status to follow processing; the user uploads local files from the video panel. '
      + 'Do not guess from metadata alone when the user asks what happens in the video — request frames and look '
      + 'at them.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ACTIONS,
          description: 'Operation to perform.',
        },
        video_id: {
          type: 'string',
          description: 'Video id from action=list. Omit for frame/frames to use the newest ready video.',
        },
        frame: {
          type: 'integer',
          minimum: 0,
          description: '0-based frame index for action=frame. Give frame or time.',
        },
        time: {
          type: 'number',
          minimum: 0,
          description: 'Timestamp in seconds for action=frame when frame is omitted.',
        },
        start_frame: {
          type: 'integer',
          minimum: 0,
          description: 'First frame of the range for action=frames.',
        },
        end_frame: {
          type: 'integer',
          minimum: 0,
          description: 'Last frame of the range for action=frames.',
        },
        count: {
          type: 'integer',
          minimum: 1,
          maximum: MAX_TOOL_FRAMES,
          description: 'Number of evenly spaced frames for action=frames. Default 4.',
        },
        width: {
          type: 'integer',
          minimum: 320,
          maximum: 1920,
          description: 'Extracted frame width in pixels. Default 1280.',
        },
        url: {
          type: 'string',
          description: 'Direct HTTP(S) video URL for action=import_url.',
        },
        title: {
          type: 'string',
          description: 'Optional display title for action=import_url.',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render,
      presentationMeta: (_args, value) => ({ videoId: value.video?.id ?? null }),
    },
    async execute(args) {
      const action = String(args?.action ?? '').trim()
      try {
        switch (action) {
          case 'list': {
            const videos = service.store.list().map(summarizeVideo)
            return {
              ok: true,
              action,
              count: videos.length,
              videos,
              hints: videos.length === 0
                ? ['No videos yet. Import a direct URL with action=import_url, or ask the user to upload a local file in the video panel.']
                : ['Use action=inspect for full metadata, then action=frame or action=frames to look at the video.'],
              text: videos.length === 0 ? 'No videos in the workspace yet.' : JSON.stringify(videos, null, 2),
            }
          }
          case 'inspect': {
            const video = service.store.resolveVideo(args?.video_id)
            const videoInfo = summarizeVideo(video)
            return {
              ok: true,
              action,
              video: videoInfo,
              text: JSON.stringify(videoInfo, null, 2),
            }
          }
          case 'status': {
            const videos = args?.video_id
              ? [summarizeVideo(service.store.getVideo(args.video_id))]
              : service.store.list().map(summarizeVideo)
            return {
              ok: true,
              action,
              jobs: service.publicJobs(),
              videos,
              text: JSON.stringify({ jobs: service.publicJobs(), videos }, null, 2),
            }
          }
          case 'import_url': {
            const video = await service.importUrl({ url: args?.url, title: args?.title })
            return {
              ok: true,
              action,
              video: summarizeVideo(video),
              text: `Import queued for "${video.title}" (${video.id}). Poll action=status with this id until status is ready, then request frames.`,
            }
          }
          case 'frame': {
            const video = service.store.resolveVideo(args?.video_id)
            if (video.status !== 'ready') {
              return { ok: false, action, video: summarizeVideo(video), text: 'Video is not ready yet; poll action=status.' }
            }
            const frames = await service.toolFrames(video, {
              mode: 'frame',
              frame: args?.frame,
              time: args?.time,
              width: args?.width,
            })
            return await attachFrames({ action, video, frames, mode: 'frame' })
          }
          case 'frames': {
            const video = service.store.resolveVideo(args?.video_id)
            if (video.status !== 'ready') {
              return { ok: false, action, video: summarizeVideo(video), text: 'Video is not ready yet; poll action=status.' }
            }
            const frames = await service.toolFrames(video, {
              mode: 'range',
              startFrame: args?.start_frame,
              endFrame: args?.end_frame,
              count: args?.count,
              width: args?.width,
            })
            return await attachFrames({ action, video, frames, mode: 'range' })
          }
          case 'models': {
            const raw = await service.resolveChatRoute(true)
            const chat = JSON.parse(JSON.stringify(raw))
            return {
              ok: true,
              action,
              chat,
              text: JSON.stringify(chat, null, 2),
            }
          }
          default:
            return { ok: false, action, text: `Unknown action "${action}". Available: ${ACTIONS.join(', ')}.` }
        }
      } catch (error) {
        logger?.warn?.(`[dsh-video-analyzer] tool ${action} failed: ${shortError(error)}`)
        return {
          ok: false,
          action,
          error: {
            code: error?.code ?? 'tool-failed',
            message: error instanceof Error ? error.message : String(error),
          },
          text: `video_analyzer failed: ${error instanceof Error ? error.message : String(error)}`,
        }
      }
    },
  }

  /**
   * Persist extracted frames as durable prompt images when the attachment
   * service exists; otherwise return cache paths the model can read.
   */
  async function attachFrames({ action, video, frames, mode }) {
    const images = []
    const imageByFrame = new Map()
    const attachments = (() => {
      try {
        return ctx.get('attachments')
      } catch {
        return undefined
      }
    })()
    if (attachments !== undefined) {
      for (const frame of frames) {
        try {
          const ref = await attachments.saveImage({
            data: frame.data,
            mediaType: 'image/jpeg',
            name: `video-${video.id}-frame-${frame.index}.jpg`,
          })
          const image = {
            index: frame.index,
            time: frame.time,
            attachmentId: ref.attachmentId,
            mediaType: ref.mediaType,
            bytes: ref.bytes,
            width: ref.width,
            height: ref.height,
            name: ref.name,
          }
          images.push(image)
          imageByFrame.set(frame.index, image)
        } catch (error) {
          logger?.warn?.(`[dsh-video-analyzer] cannot attach frame ${frame.index}: ${shortError(error)}`)
        }
      }
    }
    const paths = frames.map(frame => frame.file).filter(file => typeof file === 'string')
    const videoInfo = summarizeVideo(video)
    const text = [
      frameSummary(video, frames, mode),
      images.length > 0
        ? 'The frame images are attached after this text. Inspect them directly.'
        : paths.length > 0
          ? 'No attachment service is available; read these saved JPEG files with the image-reading tool:\n' + paths.join('\n')
          : 'No frame image could be attached.',
      `Video id ${video.id}; frame range ${frames[0]?.index ?? 0}..${frames.at(-1)?.index ?? 0}; ${video.fps} fps.`,
    ].join('\n\n')
    return {
      ok: true,
      action,
      video: videoInfo,
      mode,
      frames: frames.map(frame => {
        const image = imageByFrame.get(frame.index)
        return {
          index: frame.index,
          time: frame.time,
          ...(image === undefined ? {} : {
            attachmentId: image.attachmentId,
            mediaType: image.mediaType,
            bytes: image.bytes,
            width: image.width,
            height: image.height,
            name: image.name,
          }),
          ...(typeof frame.file === 'string' ? { path: frame.file } : {}),
        }
      }),
      images,
      text,
    }
  }
}

export { ACTIONS }
