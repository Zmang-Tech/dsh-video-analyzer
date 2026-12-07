# Changelog

## 0.1.1 — 2026-12-07

- The analysis chat now always follows the model selected in the current conversation; the manual
  model route is only a fallback when no conversation is open.
- Auxiliary frame analysis uses the conversation model's lowest reasoning effort and a proper
  output budget, fixing "模型没有返回内容" on reasoning-heavy models whose reasoning consumed the
  old 1600-token budget.
- Retries once with a larger output budget when reasoning exhausts `max-tokens`, and reports the
  finish reason and output-token count when a model still returns no visible text.
- The model chip and settings now explain that the panel follows the conversation model.

## 0.1.0 — 2026-12-07

- First release by Zmang-Tech.
- Import a video under one hour from an upload, a direct HTTP(S) URL, or a Host-local absolute path.
- Normalize every source frame into an H.264 High / yuv420p / MP4 proxy with AAC audio and
  `+faststart`; constant frame rate at the source maximum rate, no frame dropping.
- Frame-accurate video workspace with frame stepping, ±1 s/±5 s seeking, exact frame jump, playback
  rate, fullscreen, custom timeline, and draggable analysis range handles.
- Vision-model analysis chat for the current frame or a marked frame range, streamed over SSE and
  persisted in local analysis history.
- `video_analyzer` agent tool: list, inspect, status, import URL, one frame, and up to 8 sampled
  frames from a range.
- Chinese and English UI, theme-token styling, bundled ffmpeg/ffprobe, settings for encode quality,
  paths, model route, upload limit, and frame-cache cleanup.
- GitHub Actions CI plus tagged releases producing `dsh-video-analyzer-v<version>.zip`; `dev` is the
  default development branch.
