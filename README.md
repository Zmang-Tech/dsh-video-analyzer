# dsh-video-analyzer

**English** · [简体中文](README.zh-CN.md)

<p align="center">
  <img src="docs/screenshot.png" alt="Video analyzer empty workspace with upload, URL, and Host path import sources" width="1000">
  <br>
  <sub>Empty workspace: import by upload, direct URL, or a Host-local path</sub>
</p>

<p align="center">
  <img src="docs/screenshot-workspace.webp" alt="Loaded video workspace with frame preview, timeline, frame stepping, and AI analysis" width="1000">
  <br>
  <sub>Loaded video: frame-accurate player, range selection, and AI analysis</sub>
</p>

A video analysis workspace for [DeepSeek Harness](https://github.com/deepseek-ai). Import a video
shorter than one hour from a browser upload, a direct HTTP(S) URL, or a Host-local path. The plugin
normalizes it to one compact, seekable H.264 proxy and gives both you and the agent frame-accurate
access to every part of the video.

Author: **Zmang-Tech**

## What you get

- **One import, three sources** — drag a local file in, paste a direct video URL, or point at an
  absolute path on the Host machine. The one-hour limit is enforced with ffprobe.
- **One normalized format** — H.264 High / yuv420p / MP4, CRF-controlled, AAC audio, `+faststart`.
  The proxy is constant-frame-rate at the source's maximum frame rate, so **every source frame is
  represented** and frame N deterministically starts at `N / fps`. No frame-rate reduction and no
  frame dropping.
- **Frame-by-frame workspace** — play/pause, previous/next frame, ±1 s, ±5 s, exact timecode and
  frame-number jump, playback speed, fullscreen, and a custom timeline.
- **Frame ranges** — mark in/out points with draggable handles, then ask the vision model to analyze
  the selected segment instead of a single frame.
- **Ask the AI about the current frame or range** — the analysis chat sends the actual decoded frames
  to the model selected in the current conversation and streams the answer back. Each completed
  exchange is saved in the plugin's local analysis history.
- **Agent frame inspection** — the `video_analyzer` tool lets the agent list videos, request any
  frame, request up to eight evenly spaced frames from a range, and see the images itself. It can
  step forward and backward by frame index or timestamp, or import a direct URL on its own.
- **Theme-aware, responsive UI** — a sidebar entry and a main-column workspace using the Host's
  design tokens, in Chinese and English.

## Install

In DeepSeek Harness open **Settings → Plugins → Add plugin** and choose this directory, or install
the bundle from the Plugins page. The package installs two npm binaries on first install:

- `@ffmpeg-installer/ffmpeg`
- `@ffprobe-installer/ffprobe`

They are native packages for the current platform and are about 145 MB total on Windows. No system
ffmpeg is required; if one is already installed you can point the plugin at it in **设置**.

> **Installing from a local checkout:** the profile's local-directory install links this folder
> instead of packing it, and pnpm does not install dependencies of a linked package. Run
> `npm install` in `dsh-video-analyzer/` once before installing the bundle, or install the published
> tarball where dependencies are installed automatically. If ffmpeg is missing, the page shows an
> actionable error and you can also set the ffmpeg/ffprobe paths manually.

After installation, open **视频分析 / Video analyzer** in the sidebar.

Release builds also attach `dsh-video-analyzer-v<version>.zip` to the GitHub release; extract it and
add the extracted folder in **Settings → Plugins → Add plugin**.

## Use

1. Click **导入视频** and pick a tab:
   - **上传文件** — local file picker or drop zone, with real upload progress and cancel.
   - **网络链接** — a direct `http(s)` media URL (MP4/WebM/MKV/HLS and anything else ffmpeg can
     read). Web pages such as a YouTube watch page are not direct media URLs.
   - **本机路径** — an absolute path readable by the Harness Host; ideal for very large local files
     because no bytes travel through the browser.
2. Wait for the processing pipeline: `探测 → 压缩 → 校验/封面`. The library card and header show
   progress; failed videos keep their record so you can retry or delete them.
3. Use the player controls, or the toolbar below the video:
   - `上一帧 / 下一帧` step exactly one frame and pause playback.
   - The frame-number field jumps to an exact frame; the time field accepts seconds.
   - Keyboard `,` / `.` step one frame, `←` / `→` seek one second, `Space` toggles playback while
     the workspace has focus and no form control is focused.
4. Mark a range with **标记入点 / 标记出点** or drag the handles on the timeline. The selection
   summary shows the exact frame span and duration.
5. Ask the analysis chat: **分析当前帧** or **分析选中片段**, or type any question. The model receives
   the decoded frames, not the whole video. The configured model must accept image input.
6. Ask the agent in the main chat, for example:

   > 用 `video_analyzer` 看一下视频 `<id>` 第 120–180 帧发生了什么，并挑几个关键时刻描述。

   The agent calls the tool and receives real frame images to inspect.

## Normalized proxy

| Property | Value |
|---|---|
| Container | MP4 (`+faststart`) |
| Video codec | H.264 High, `yuv420p` |
| Rate control | CRF 18 by default (adjustable 14–30), preset `fast` |
| Frame rate | Constant, source `r_frame_rate` (maximum rate), capped at 120 fps |
| Frames | For sources at or below 120 fps, every source frame is represented; CFR conversion duplicates frames when the source is variable-frame-rate, never drops them. Sources implying a rate above 120 fps are normalized to 120 fps. |
| Audio | AAC 160 kbps when the source has audio |
| Resolution | Source resolution by default; optional max-width downscale in settings |
| Frame mapping | `frame = floor(time × fps)`; frame N starts at `N / fps` |

H.264 is lossy by design, so **not mathematically lossless**. The default CRF 18 is visually
near-transparent for typical content while keeping the file small; "不失帧" here means the frame
set is preserved, not the exact pixel values. If you need archival pixel-exact preservation, keep the
original with **保留原文件** enabled in settings.

The proxy is rebuilt only from the source; the plugin never re-encodes an already compressed proxy.

## Agent tool: `video_analyzer`

| Action | Parameters | Result |
|---|---|---|
| `list` | — | Videos with id, title, status, duration, dimensions, fps, frame count |
| `inspect` | `video_id?` | Full metadata and analysis count |
| `status` | `video_id?` | Active jobs and video statuses |
| `import_url` | `url`, `title?` | Queues a direct URL and returns its video id |
| `frame` | `video_id?`, `frame?` or `time?`, `width?` | One frame image attached to the tool result, with frame/time metadata |
| `frames` | `video_id?`, `start_frame`, `end_frame`, `count?`, `width?` | Up to 8 evenly spaced frame images for segment analysis |
| `models` | — | The currently resolved analysis model and whether it accepts images |

Frame indices are 0-based; times are seconds. If `video_id` is omitted, `frame`/`frames` use the
newest ready video. The agent can inspect adjacent frames to fast-forward or rewind through a scene,
or request a range to review a longer segment.

## Data and privacy

- Plugin data lives in the DeepSeek Harness home:
  `~/.dsh/video-analyzer/` (`videos/<id>/`, `frames/<id>/`, `index.json`).
- Uploaded originals are deleted after a successful transcode unless **保留原文件** is on. Host-local
  path imports are read in place and are never copied or deleted by the plugin.
- On Windows the plugin caches one writable copy of `ffmpeg.exe` under
  `~/.dsh/video-analyzer/bin/` on first use. This is required when the plugin was installed from a
  sandboxed workspace: the workspace ACL marks extracted binaries Low integrity, and a Low-integrity
  ffmpeg cannot write the proxy into the normal plugin data directory. The copy inherits the data
  directory's label and is reused for every later transcode.
- The browser never receives a filesystem path or a video token; it only sees same-origin media URLs
  protected by the existing DSH cookie.
- Direct URLs are fetched by the Host (ffmpeg/ffprobe). DRM-protected streams and sites that require
  a browser session are not supported; authenticated direct URLs may need a local path download.
- The analysis chat sends decoded JPEG frames to the model route selected in settings (or the
  current agent route). The question, answer, frame timestamps, and model identity are stored in the
  video's `analyses.json`. Deleting the video deletes that history.
- No external service is used by the plugin itself.

## Settings

| Field | Default | Meaning |
|---|---|---|
| ffmpeg path | bundled | Override the ffmpeg executable; empty uses the npm package then PATH |
| ffprobe path | bundled | Same for ffprobe |
| CRF | 18 | Lower = better quality and larger files (14–30) |
| Preset | `fast` | x264 speed/efficiency tradeoff |
| Max dimension | 0 | 0 keeps the source width; otherwise downscale to this max width |
| Keep original | off | Keep the uploaded source after transcoding |
| Analysis provider/model | auto | Pin the vision model; empty follows the latest agent route, then the first image-capable catalog model |
| Upload limit | 8 GiB | Maximum bytes for uploads and local files |
| Clear frame cache | — | Remove cached analysis/preview JPEGs; videos are untouched |

## Troubleshooting

- **"ffmpeg 不可用"** — the bundled installer package did not finish installing for this platform.
  Install ffmpeg manually and set its absolute path in settings.
- **"视频时长 ... 必须小于 1 小时"** — the one-hour limit is a hard product rule; trim the video first.
- **Analysis is disabled** — the resolved model does not declare image input. Choose an
  image-capable model in settings, or open a session that uses one.
- **HLS URL fails** — the stream must expose a readable duration; live or event playlists without a
  fixed duration are rejected by the one-hour rule.
- **Large video stays at 0 %** — URL probing may take a while on remote servers; local path imports
  and uploads avoid the network round trip.

## Development

```powershell
cd dsh-video-analyzer
npm install          # installs the platform ffmpeg/ffprobe binaries
npm test             # unit + end-to-end tests (generates a tiny video with ffmpeg)
npm run check        # validate manifest/assets + tests
```

The tests create `.tmp-tests/` under the package and remove it afterwards. The browser half is a
single `client.mjs` loaded by `dsh.client`; it has no build step.

## License

Apache-2.0. © Zmang-Tech. FFmpeg/FFprobe are separate GPL-licensed programs installed through their
npm distributions and invoked as subprocesses; see [NOTICE](NOTICE) for attribution and source links.
