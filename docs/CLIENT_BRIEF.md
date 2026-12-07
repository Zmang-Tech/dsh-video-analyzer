# Client brief — `client.js`

You are implementing the browser half of `dsh-video-analyzer`. Read
`docs/CONTRACT.md` first; it is the API authority. This brief adds UX and
implementation rules. Write **only** `client.js` in this package. Do not edit
the Host files, package.json, locale files, docs, or tests. Scratch work goes
under `D:\DeepSeek_Plugins\scratch-ui-video\` (outside the package).

## Module format (mandatory)

```js
window.__ModuleLoader__.load({
  id: 'dsh-video-analyzer',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useRef, useCallback } = React
    // components...
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const NS = 'videoAnalyzer'
        const PANEL_ID = 'video-analyzer'
        ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'video-analyzer: dictionaries')
        const t = typeof ctx.locale.bind === 'function' ? ctx.locale.bind(NS) : key => ZH[key] ?? key
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID, locale: NS },
          function VideoAnalyzerPanel() { return h(App, { t }) }))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 12, locale: NS,
          label: () => t('panel'),
        }, SidebarIcon))
      },
    }
  },
})
```

- `require('react')` only. No `@deepseek-ai/*`, no `react-dom`, no JSX, no build step.
- Top level may only define constants/components. All registration inside `apply`.
- Dictionaries must be complete in both `zh` and `en`; visible strings only from dictionaries
  (numbers/status data excepted). Use placeholders `{name}` style with a local `format` helper.
- Use React 18 hooks only. Every effect/controller/timer cleans up.
- One `<style>` element rendered by the page; every selector under `.dva-`; use only
  `--dsw-alias-*` tokens plus `--dsh-frame-top-clearance` and mono font token. No hard-coded
  colors except `rgba(0,0,0,...)` for video letterboxing and status tints via `color-mix`.
- Responsive from 520 px; content max-width 1280 px; page top padding includes
  `var(--dsh-frame-top-clearance, 48px)`, inline 24–32 px.

## Reference implementation

`D:\DeepSeek_Plugins\dsh-pdu-controller\client.js` is the reference for registration,
dictionary shape, CSS token usage, and harness stubbing. It is GBK-encoded; read it with
`Get-Content` via PowerShell or accept mojibake from the read tool and use it only for structure.
Do not reuse its copy.

## Data flow

- `useSnapshot()`: `fetch('/api/video-analyzer/state', {credentials:'same-origin'})`, parse
  `{ok, snapshot}`. Poll every 1.2 s while any video is uploading/processing or a job is active,
  otherwise 8 s. Never stack requests (`inFlight` ref); abort on unmount. If HTTP 401, show a
  "session lost, refresh" card.
- `postAction(action, payload)` → `/action`, throws on `{ok:false}` with `error.message`; all
  mutation buttons disabled in flight; toast with success/failure, clears after ~6 s.
- Upload uses `XMLHttpRequest` with `POST /upload?name=<encoded>&title=<encoded>`, raw `File` body,
  `upload.onprogress` updates a local progress bar/percent; abort button; on load parse JSON.
- `/frame` and `/poster` are `<img src>` URLs; do not fetch them as blobs.
- Analysis: `POST /analyze` with `fetch`, read `response.body.getReader()`, buffer text and split
  on `\n\n`; each event is `data: <json>`. Handle `start`, `delta`, `done`, `error`. AbortController
  cancels a running analysis. On mount/selection change load `/analyses?id=` and render history.
- Never assume nested fields; guard with `?? []`, `?? 0`, `?? null`.

## Page anatomy

1. **Header**: 28 px icon, title, short subtitle, capability chips (`ffmpeg` ready/not ready,
   analysis model provider/model or "未配置"), refresh icon button, settings icon button, primary
   "导入视频" button.
2. **Empty state**: large drop zone accepting drag/drop, click-to-pick; URL input + local absolute
   path input; duration rule "< 1 小时"; three small feature bullets.
3. **Library sidebar** (left, ~264 px; collapses above content under 900 px): video cards with
   16:9 poster (fallback frame or gradient placeholder), title, `duration · WxH · fps`, status
   chip/progress bar, delete button (inline confirm: "删除？" + 确认/取消). Active card highlighted.
4. **Workspace** (right, flexible):
   - **Player card**: `<video>` (no native controls visible by default is fine, but provide all
     needed controls) with 16:9 black stage, poster, `preload="metadata"`, `playsInline`.
     - Top-left overlay: title + metadata.
     - Bottom control bar: play/pause, prev/next frame (paused seek by 1 frame), -1 s/+1 s,
       -5 s/+5 s, timecode `current / duration`, frame `N / total`, speed select (0.25–2×),
       fullscreen button.
     - **Timeline**: custom track under the video. Click/drag seeks; current marker; analysis range
       band with draggable in/out handles. Store selection as `{startFrame,endFrame}` in state.
     - Under timeline: `标记入点`, `标记出点`, `清空区间`, selection summary `帧 A–B · 2.4 s`,
       current-frame numeric input + `跳转`, and a small hint about keyboard `,` / `.` for frame
       stepping and `←`/`→` for ±1 s (register keydown only while the workspace is focused; ignore
       when an input/textarea/select/contenteditable has focus).
   - **Analysis panel** (right, ~380 px; below on narrow screens): frame preview image (server
     `/frame` at current frame), timecode/frame label, buttons `分析当前帧`, `分析选中片段`
     (disabled without a range), `AI 分析` chat.
   - **Chat**: scrollable messages (user bubble / assistant markdown-ish plain text preserved with
     `white-space:pre-wrap`), model badge, streaming cursor while active, abort button, empty hint.
     Composer: textarea (Enter sends, Shift+Enter newline), send button; placeholder depends on
     frame/range. Quick chips: "这一帧发生了什么", "描述这段画面的变化", "画面里有哪些文字".
   - **Agent hint card** below chat: explains the `video_analyzer` tool; a copyable prompt built
     from current video/frame/range, e.g. `用 video_analyzer 查看视频 <id> 的第 <N> 帧（t=...)，
     告诉我画面里发生了什么`; copy button uses `navigator.clipboard.writeText` with fallback.
5. **Import dialog** (modal, no portal): tabs `上传文件` / `网络链接` / `本机路径`.
   - Upload: drop zone + file picker + selected file card (name/size/type), optional title, progress,
     cancel, disabled submit until a file is selected.
   - URL: input, optional title, note "仅支持 http/https 直链（mp4/webm/mkv/hls）".
   - Path: absolute path input, optional title, note "Host 本机可读路径，适合大文件".
   - Modal: role dialog, aria-modal, Escape closes, focus first field, restore focus, click-mask
     close only when not busy.
6. **Settings dialog**: ffmpeg path, ffprobe path, preset select, CRF range/number, max dimension,
   keep original switch, analysis provider/model selects populated by `/models` (include manual
   provider/model text fallback), data dir in mono, clear frame cache button, save. Show "ffmpeg
   bundled" hint when capability path points into node_modules.
7. **Toasts**: bottom-right, role=status, success/warn/error tones, auto clear.

## Player / frame mechanics

The Host proxy is CFR: frame N starts at `N / fps`. Use:
- `seekToFrame(n)`: pause first; `video.currentTime = (clamp(n,0,count-1) + 0.5) / fps`.
- Displayed frame from `currentTime`: `Math.floor(currentTime * fps + 1e-4)` clamped.
- Use `video.requestVideoFrameCallback` when available to update the current frame precisely while
  playing; fall back to `timeupdate` + a `setInterval(100ms)` only while playing. Clean up.
- Step buttons pause then seek ±1 frame. Keyboard `,`/`.` likewise.
- Range handles use pointer events (`setPointerCapture`), clamp to [0, count-1]; in <= out enforced.
- Analysis frame preview uses `/frame?id=&frame=&width=960`; debounce URL changes ~80 ms if needed.
- On metadata loaded, derive nothing from the DOM except duration for display; Host metadata is
  authoritative.

## Dictionary and status mapping

- Map machine status to localized label: queued/uploading/probing/transcoding/finalizing/ready/
  failed/canceled. Map error codes to short hints but always show the server message.
- Localize time/duration formatting (`m:ss`, `h:mm:ss`), file sizes, and percent.
- In English UI, server `message` may be Chinese; show it only as secondary detail, with the
  localized status as the primary label.

## Robustness / harness

- The file must parse in plain browser JS. Create `D:\DeepSeek_Plugins\scratch-ui-video\harness.mjs`
  that stubs `globalThis.window.__ModuleLoader__`, `require('react')` with enough hook
  implementations to invoke the factory and `apply`, and a fake ctx (`slots.inject`,
  `slots.register`, `locale.register`, `locale.bind`, `effect`). Assert:
  - module id is `dsh-video-analyzer`;
  - both `main` and `sidebar.panellist` registrations happen with key/id `video-analyzer`;
  - `apply` returns nothing and registers dictionaries for both `zh` and `en`;
  - every dictionary key exists in both languages;
  - no `@deepseek-ai/` or `react-dom` string appears in `client.js`;
  - no `document.body` write.
  Also `node --check client.js`.
- The harness must not render the full UI (no DOM); it only proves the factory/apply contract and
  dictionary completeness.

## Deliverable report

In your final message: file size, line count, dictionary key count, harness command + result,
implemented tabs/dialogs/actions, and any contract ambiguity you decided. Do not install the plugin
and do not run `plugin_manager`.
