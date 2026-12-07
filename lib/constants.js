/** Shared constants for the dsh-video-analyzer Host half. */

export const PLUGIN_ID = 'dsh-video-analyzer'
export const PANEL_ID = 'video-analyzer'
export const API_PREFIX = '/api/video-analyzer'
export const DATA_DIRECTORY = 'video-analyzer'
export const STATE_VERSION = 1

/** Hard product limit: a video must be shorter than one hour. */
export const MAX_DURATION_SEC = 3600

/** Upload bytes accepted by default (8 GiB). */
export const DEFAULT_MAX_UPLOAD_BYTES = 8 * 1024 * 1024 * 1024

/** Frame widths used by the UI preview and by model analysis. */
export const PREVIEW_FRAME_WIDTH = 960
export const ANALYSIS_FRAME_WIDTH = 1280
export const MAX_FRAME_WIDTH = 1920

export const PRESETS = ['ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium', 'slow', 'slower']

/** Defaults stored in index.json; every field is user-editable from the page. */
export const DEFAULT_SETTINGS = Object.freeze({
  preset: 'fast',
  crf: 18,
  maxDimension: 0,
  keepOriginal: false,
  ffmpegPath: '',
  ffprobePath: '',
  chatProvider: '',
  chatModel: '',
  maxUploadBytes: DEFAULT_MAX_UPLOAD_BYTES,
})

export const VIDEO_STATUSES = [
  'queued',
  'uploading',
  'probing',
  'transcoding',
  'finalizing',
  'ready',
  'failed',
  'canceled',
]

export const ACTIVE_STATUSES = new Set(['queued', 'uploading', 'probing', 'transcoding', 'finalizing'])

/** Maximum number of model analyses retained per video. */
export const MAX_ANALYSES = 50

/** Tool frame limit for one `frames` call. */
export const MAX_TOOL_FRAMES = 8
