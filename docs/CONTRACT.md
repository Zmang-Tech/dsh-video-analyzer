# Video analyzer — implementation contract

This document is the internal contract between the Host half (`index.js`, `lib/`) and the
browser half (`client.mjs`). The plugin's user-facing goal: import one video (< 1 hour) from an
upload or a URL, normalize it into a compact frame-preserving H.264 proxy, and analyze it frame by
frame with a vision model or the agent.

## Package shape

```
index.js              Host entry: routes + agent tool + chat route + lifecycle
client.mjs             Browser entry (single file, window.__ModuleLoader__)
lib/                  Host modules
locale/{en,zh}.json   Plugin Manager metadata
icon.svg              Original artwork
docs/DETAIL.md        Plugin Manager detail document
```

The browser half must use only `require('react')`, React 18 hooks, plain `h()` calls, the Host
theme alias tokens, and same-origin `fetch`/`XMLHttpRequest` to `/api/video-analyzer/*`.

## Data model (snapshot.videos[])

```ts
interface Video {
  id: string
  title: string
  status: 'queued' | 'uploading' | 'probing' | 'transcoding' | 'finalizing' | 'ready' | 'failed' | 'canceled'
  phase: string                 // machine phase, e.g. 'upload', 'probe', 'transcode', 'poster'
  progress: number              // 0..100 processing progress
  uploadProgress: number | null // 0..100 while uploading, null afterwards
  message: string               // short human status line from the Host
  error: null | { code: string; message: string }
  sourceKind: 'upload' | 'path' | 'url'
  sourceLabel: string
  createdAt: number
  updatedAt: number
  readyAt: number | null
  durationSec: number | null
  width: number | null
  height: number | null
  fps: number | null
  frameCount: number | null
  codec: string | null
  originalSizeBytes: number | null
  proxySizeBytes: number | null
  posterUrl: string | null    // '/api/video-analyzer/poster?id=...'
  mediaUrl: string | null     // '/api/video-analyzer/media?id=...'
}
```

## Snapshot

```ts
interface Snapshot {
  version: 1
  videos: Video[]
  jobs: Array<{ id: string; videoId: string; status: string; progress: number; speed: number | null; etaSec: number | null; message: string }>
  settings: {
    preset: string; crf: number; maxDimension: number; keepOriginal: boolean
    ffmpegPath: string; ffprobePath: string; chatProvider: string; chatModel: string
    maxUploadBytes: number
  }
  capabilities: {
    ffmpeg: { ok: boolean; path: string; version: string; error: string | null }
    ffprobe: { ok: boolean; path: string; version: string; error: string | null }
    attachments: boolean
    chat: { available: boolean; provider: string | null; model: string | null; image: boolean | null; source: 'settings'|'agent'|'auto'|null; error: string | null }
  }
  storage: { dataDir: string; videoCount: number; proxyBytes: number; frameCacheBytes: number }
  limits: { maxDurationSec: number; maxUploadBytes: number }
}
```

`GET /api/video-analyzer/state` → `{ ok: true, snapshot }`.

## Routes (all same-origin, browser cookie auth)

| Route | Method | Body / query | Result |
|---|---|---|---|
| `/api/video-analyzer/state` | GET | — | `{ ok, snapshot }` |
| `/api/video-analyzer/action` | POST | `{ action, ... }` | `{ ok, message?, snapshot?, ... }` |
| `/api/video-analyzer/upload` | POST | raw bytes; query `name`; header `x-video-title` | `{ ok, video, snapshot }` |
| `/api/video-analyzer/media` | GET/HEAD | `?id=`; supports `Range` | MP4 bytes (`206` for a range) |
| `/api/video-analyzer/poster` | GET/HEAD | `?id=` | JPEG |
| `/api/video-analyzer/frame` | GET | `?id=&frame=|t=&width=&q=` | JPEG |
| `/api/video-analyzer/frames` | GET | `?id=&startFrame=&endFrame=&count=` | `{ ok, frames: [{ index, t, url }] }` |
| `/api/video-analyzer/analyses` | GET | `?id=` | `{ ok, items: Analysis[] }` |
| `/api/video-analyzer/analyze` | POST | `{ videoId, mode, frame?, startFrame?, endFrame?, count?, question?, language? }` | `text/event-stream` |
| `/api/video-analyzer/models` | GET | — | `{ ok, providers: [{ provider, name, models: [{ id, name, image }] }], current }` |

Failures use `{ ok:false, error:{ code, message } }` with a meaningful HTTP status (400/404/409/413/500).

### Actions

- `import_url` `{ url, title? }`
- `import_path` `{ path, title? }`
- `delete` `{ id }`
- `cancel` `{ id }`
- `retry` `{ id }`
- `save_settings` `{ settings: Partial<Settings> }`
- `clear_cache` `{}`
- `resolve_chat` `{}` → forces a chat-route resolution and returns `capabilities.chat`

Each successful mutating action returns the fresh `snapshot`; import actions also return `video`.

### Analysis stream

SSE frames, each `data: <json>\n\n`:

```json
{"type":"start","provider":"...","model":"...","frames":[{"index":12,"t":0.4,"url":"/api/..."}]}
{"type":"delta","text":"..."}
{"type":"done","text":"...","usage":{},"analysisId":"..."}
{"type":"error","error":{"code":"...","message":"..."}}
```

The Host persists the completed pair (question + answer + model + frame refs) through
`/analyses`, so the client can restore the chat after reload.

## Agent tool

`video_analyzer` actions: `list`, `inspect`, `frame`, `frames`, `import_url`, `status`, `models`.
`frame`/`frames` return real JPEG image blocks when the attachments service is available and
file paths otherwise, always accompanied by a text summary with video title, frame index, and
timestamp. Frame indices are 0-based; times are seconds. `frames` returns at most 8 evenly spaced
images from a frame range.

## Client page requirements

Single page in `main` + sidebar entry `sidebar.panellist` (id `video-analyzer`, order 12).

1. Header: icon, title, subtitle, ffmpeg/vision status chips, import button, refresh, settings.
2. Empty state: drop zone, file picker, URL field, local path field, duration limit note.
3. Library (left, responsive): poster, title, `duration · WxH · fps`, status/progress, delete.
4. Workspace:
   - video player using `snapshot.video.mediaUrl`, native controls plus custom frame toolbar
     (prev/next frame, ±1s/±5s, current frame input, timecode, playback rate, fullscreen);
   - a custom timeline with played progress and an analysis range band (in/out drag handles,
     click to seek, current time marker);
   - frame counter `frame N / total`, frame preview image on the right (server frame endpoint);
   - mark-in/out buttons, clear range, selection length, current-frame analysis, selected-range analysis.
5. Analysis chat: persisted history from `/analyses`; messages; streaming assistant answer from
   `/analyze`; model badge; disabled state + clear reason when no image-capable model.
6. Agent hint card: how to ask the agent to inspect frames (`video_analyzer` tool), with a copyable
   prompt built from the current video/frame/range.
7. Import dialog: file upload (XHR progress, cancel), URL, local path. Delete confirmation.
8. Settings dialog: ffmpeg/ffprobe path, CRF, preset, max dimension, keep original, chat provider/model
   (populated from `/models`), storage path + clear cache. Save via `save_settings`.
9. Poll `/state` every 1.2 s while a job/upload/analysis is active, otherwise 8 s; skip while a
   request is in flight; abort on unmount. No polling after unmount.
10. Every visible string comes from zh/en dictionaries with all keys in both. Theme tokens only.
    Selectors scoped under `.dva-`. Usable from 520 px up.

## Invariants

- Browser never receives a filesystem path to the original or proxy; only media URLs.
- The proxy is H.264 High/yuv420p MP4 with constant frame rate at the source's maximum frame rate
  (capped at 120 fps); for sources at or below 120 fps every source frame is represented.
- `frameCount = round(proxy.duration * proxy.fps)`; frame N starts at `N / fps`.
- The Host is the single writer of plugin state (`<DSH home>/video-analyzer/index.json`).
- No new Session event types; analyses are plugin-owned JSON.
