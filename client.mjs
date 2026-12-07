window.__ModuleLoader__.load({
  id: 'dsh-video-analyzer',
  factory(require) {
    'use strict'
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useRef, useCallback } = React

    const NS = 'videoAnalyzer'
    const PANEL_ID = 'video-analyzer'
    const API = '/api/video-analyzer'
    const STATE_URL = API + '/state'
    const ACTION_URL = API + '/action'
    const UPLOAD_URL = API + '/upload'
    const ANALYSES_URL = API + '/analyses'
    const ANALYZE_URL = API + '/analyze'
    const MODELS_URL = API + '/models'
    const PREVIEW_FRAME_WIDTH = 960
    const POLL_ACTIVE_MS = 1200
    const POLL_IDLE_MS = 8000
    const TOAST_MS = 6000
    const RANGE_ANALYSIS_FRAMES = 4
    const ACTIVE_STATUSES = ['queued', 'uploading', 'probing', 'transcoding', 'finalizing']
    const STATUS_KEYS = {
      queued: 'status.queued',
      uploading: 'status.uploading',
      probing: 'status.probing',
      transcoding: 'status.transcoding',
      finalizing: 'status.finalizing',
      ready: 'status.ready',
      failed: 'status.failed',
      canceled: 'status.canceled',
    }
    const SOURCE_KEYS = {
      upload: 'meta.sourceUpload',
      url: 'meta.sourceUrl',
      path: 'meta.sourcePath',
    }
    const ERROR_KEYS = {
      'upload-too-large': 'error.hint.uploadTooLarge',
      'file-too-large': 'error.hint.fileTooLarge',
      'duration-too-long': 'error.hint.durationTooLong',
      'invalid-url': 'error.hint.invalidUrl',
      'url-not-allowed': 'error.hint.urlNotAllowed',
      'download-failed': 'error.hint.downloadFailed',
      'ffmpeg-missing': 'error.hint.ffmpegMissing',
      'ffprobe-missing': 'error.hint.ffprobeMissing',
      'invalid-settings': 'error.hint.invalidSettings',
      'video-not-ready': 'error.hint.videoNotReady',
      'video-not-found': 'error.hint.videoNotFound',
      'media-missing': 'error.hint.mediaMissing',
      'chat-image-unsupported': 'error.hint.chatImageUnsupported',
      'chat-unavailable': 'error.hint.chatUnavailable',
      'chat-failed': 'error.hint.chatFailed',
      'chat-empty': 'error.hint.chatEmpty',
      'attachments-missing': 'error.hint.attachmentsMissing',
      'no-llm': 'error.hint.noLlm',
      canceled: 'error.hint.canceled',
      unauthorized: 'error.hint.unauthorized',
      network: 'error.hint.network',
      'stream-unsupported': 'error.hint.streamUnsupported',
    }
    const CRF_MIN = 14
    const CRF_MAX = 30
    const MAX_DIMENSION_MIN = 120
    const MAX_DIMENSION_MAX = 4096
    const MEDIA_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/x-msvideo', 'video/mp2t', 'video/x-flv', 'video/x-ms-wmv', 'video/ogg', 'video/3gpp']
    const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]

    const ZH = {
      'panel': '视频分析',
      'app.title': '视频分析',
      'app.subtitle': '导入视频，逐帧查看，让 AI 与智能体理解画面',
      'workspace.label': '视频工作区',
      'common.cancel': '取消',
      'common.close': '关闭',
      'common.confirm': '确认',
      'common.save': '保存',
      'common.saving': '保存中…',
      'common.retry': '重试',
      'common.refresh': '刷新',
      'common.copy': '复制',
      'common.copied': '已复制',
      'common.copyFailed': '复制失败，请手动复制',
      'common.none': '—',
      'common.unknown': '未知',
      'common.untitled': '未命名视频',
      'common.loading': '加载中…',
      'common.working': '处理中…',
      'common.dismiss': '关闭提示',
      'common.errorDetail': '{primary}：{detail}',
      'common.optional': '可选',
      'common.delete': '删除',
      'common.deleteQuestion': '删除？',
      'header.import': '导入视频',
      'header.settings': '设置',
      'header.refresh': '刷新状态',
      'header.refreshing': '正在刷新…',
      'header.ffmpegReady': 'ffmpeg 就绪',
      'header.ffmpegMissing': 'ffmpeg 不可用',
      'header.visionReady': '当前对话模型 {model}',
      'header.visionMissing': '未配置分析模型',
      'header.stale': '状态刷新失败，当前显示的可能不是最新数据。',
      'header.videoCount': '{count} 个视频',
      'status.queued': '排队中',
      'status.uploading': '上传中',
      'status.probing': '读取信息',
      'status.transcoding': '转码中',
      'status.finalizing': '收尾中',
      'status.ready': '就绪',
      'status.failed': '失败',
      'status.canceled': '已取消',
      'status.unknown': '处理中',
      'meta.fps': '{fps} fps',
      'meta.size': '{width}×{height}',
      'meta.frameCount': '{count} 帧',
      'meta.analysisCount': '{count} 条分析',
      'meta.sourceUpload': '上传',
      'meta.sourceUrl': '链接',
      'meta.sourcePath': '本机路径',
      'meta.source': '来源：{source}',
      'library.title': '视频库',
      'library.empty': '还没有视频',
      'library.delete': '删除视频',
      'library.deleteQuestion': '删除？',
      'library.cancel': '取消处理',
      'library.retry': '重新处理',
      'library.open': '打开视频',
      'library.current': '当前',
      'library.analysisCount': '{count} 条分析',
      'empty.title': '还没有视频',
      'empty.subtitle': '导入一个小于 1 小时的视频，生成紧凑代理后即可逐帧查看和分析。',
      'empty.dropTitle': '拖拽视频到这里，或点击选择文件',
      'empty.dropHint': '支持 mp4 / mov / webm / mkv 等常见格式',
      'empty.urlLabel': '网络链接',
      'empty.urlPlaceholder': 'https://example.com/video.mp4',
      'empty.urlAction': '导入链接',
      'empty.pathLabel': '本机路径',
      'empty.pathPlaceholder': 'D:\\videos\\clip.mp4',
      'empty.pathAction': '导入路径',
      'empty.limit': '时长需小于 1 小时；超大文件推荐使用本机路径导入。',
      'empty.feature.timeline': '逐帧步进、精确跳转与时间轴拖拽',
      'empty.feature.range': '自定义分析区间，一次分析多帧',
      'empty.feature.agent': '智能体可用 video_analyzer 工具直接查看画面',
      'empty.invalidUrl': '请输入 http 或 https 开头的视频直链',
      'empty.invalidPath': '请输入本机绝对路径',
      'empty.importing': '正在导入…',
      'import.title': '导入视频',
      'import.tab.upload': '上传文件',
      'import.tab.url': '网络链接',
      'import.tab.path': '本机路径',
      'import.dropTitle': '拖拽视频文件到这里',
      'import.dropHint': '或点击选择文件，支持常见视频格式',
      'import.pick': '选择文件',
      'import.change': '重新选择',
      'import.fileMeta': '{size} · {type}',
      'import.hint': '文件会先上传到 Host，再转码为逐帧保留的紧凑代理；上传过程中可随时取消。',
      'import.titleLabel': '标题',
      'import.titlePlaceholder': '默认使用文件名',
      'import.urlHint': '仅支持 http/https 直链（mp4 / webm / mkv / hls）。',
      'import.pathHint': 'Host 本机可读的绝对路径，适合大文件，无需上传。',
      'import.submit': '开始导入',
      'import.submitting': '正在导入…',
      'import.uploading': '正在上传 {percent}%',
      'import.cancelUpload': '取消上传',
      'import.ffmpegWarn': 'Host 未检测到可用的 ffmpeg，导入后可能无法转码。',
      'import.durationNote': '视频需小于 1 小时。',
      'import.uploadCanceled': '已取消上传',
      'import.uploadFailed': '上传失败',
      'import.fileTooLarge': '文件超过上传上限（{limit}）',
      'import.invalidUrl': '请输入 http 或 https 开头的视频直链',
      'import.invalidPath': '请输入本机绝对路径',
      'import.noFile': '请先选择视频文件',
      'import.selectedFile': '已选择文件',
      'player.play': '播放',
      'player.pause': '暂停',
      'player.prevFrame': '上一帧',
      'player.nextFrame': '下一帧',
      'player.backSeconds': '后退 {seconds} 秒',
      'player.forwardSeconds': '前进 {seconds} 秒',
      'player.speed': '倍速',
      'player.fullscreen': '全屏',
      'player.exitFullscreen': '退出全屏',
      'player.mute': '静音',
      'player.unmute': '取消静音',
      'player.timecode': '{current} / {duration}',
      'player.frameCounter': '帧 {frame} / {total}',
      'player.frameSingle': '第 {frame} 帧',
      'player.videoError': '视频无法播放，请重试或刷新页面',
      'player.retry': '重试播放',
      'player.noFrames': '缺少帧信息',
      'player.stageLabel': '视频画面',
      'player.secondsValue': '{value} 秒',
      'player.posterAlt': '视频封面',
      'player.loading': '正在加载视频…',
      'timeline.label': '视频时间轴',
      'timeline.in': '入点',
      'timeline.out': '出点',
      'timeline.current': '当前位置',
      'timeline.keyboardHint': '聚焦工作区后：按 , / . 逐帧步进，← / → 前后 1 秒。',
      'range.markIn': '标记入点',
      'range.markOut': '标记出点',
      'range.clear': '清空区间',
      'range.summary': '帧 {start}–{end} · {frames} 帧 · {seconds} 秒',
      'range.none': '未选择分析区间',
      'range.jumpLabel': '跳到帧',
      'range.jump': '跳转',
      'range.invalidFrame': '请输入 0–{max} 之间的帧号',
      'range.frames': '{count} 帧',
      'range.seconds': '{seconds} 秒',
      'analysis.previewTitle': '画面预览',
      'analysis.previewAlt': '第 {frame} 帧预览',
      'analysis.frameLabel': '第 {frame} 帧 · {time}',
      'analysis.analyzeFrame': '分析当前帧',
      'analysis.analyzeRange': '分析选中片段',
      'analysis.rangeFramesHint': '将抽取 {count} 帧',
      'analysis.noRange': '先标记入点和出点',
      'analysis.noFrames': '缺少帧信息，无法分析',
      'analysis.chatTitle': 'AI 分析',
      'analysis.chatEmpty': '选一帧或一段画面，向 AI 提问。',
      'analysis.historyLoading': '正在加载历史分析…',
      'analysis.historyError': '历史分析加载失败。',
      'analysis.model': '分析模型',
      'analysis.modelUnknown': '未选择模型',
      'analysis.noModel': '分析模型不可用',
      'analysis.noModelHint': '请先在设置中选择支持图片输入的模型，或打开一个会话后重试。',
      'analysis.imageUnsupported': '当前模型不支持图片输入',
      'analysis.chatUnavailable': '分析对话暂不可用',
      'analysis.attachmentsMissing': '当前部署没有附件服务，无法把画面交给模型',
      'analysis.resolve': '重新检测',
      'analysis.resolving': '检测中…',
      'analysis.composerPlaceholderFrame': '问问 AI 这一帧里发生了什么…',
      'analysis.composerPlaceholderRange': '问问 AI 这段画面发生了什么变化…',
      'analysis.composerPlaceholder': '输入问题，Enter 发送，Shift+Enter 换行',
      'analysis.send': '发送',
      'analysis.stop': '停止',
      'analysis.stopped': '已停止生成',
      'analysis.thinking': '正在分析画面…',
      'analysis.error': '分析失败',
      'analysis.quickFrame': '这一帧发生了什么？',
      'analysis.quickRange': '描述这段画面的变化。',
      'analysis.quickText': '画面里有哪些文字？',
      'analysis.frameChip': '第 {frame} 帧',
      'analysis.rangeChip': '帧 {start}–{end}',
      'analysis.modeFrame': '单帧',
      'analysis.modeRange': '片段',
      'analysis.unsaved': '未保存',
      'analysis.userFrameQuestion': '分析第 {frame} 帧',
      'analysis.userRangeQuestion': '分析帧 {start}–{end}',
      'analysis.defaultFrameQuestion': '请描述这一帧画面里发生了什么，并指出值得注意的细节。',
      'analysis.defaultRangeQuestion': '请描述这段视频画面里发生的变化，并按时间顺序概括。',
      'analysis.framesUsed': '使用了 {count} 帧',
      'analysis.frameUsed': '使用了第 {frame} 帧',
      'analysis.rangeCount': '将抽取 {count} 帧',
      'agent.title': '让智能体直接看画面',
      'agent.body': '在对话中让智能体调用 video_analyzer 工具，就能查看视频帧、读取元数据并逐帧分析。',
      'agent.promptLabel': '可复制的提示词',
      'agent.copy': '复制提示词',
      'agent.copied': '已复制',
      'agent.promptFrame': '用 video_analyzer 查看视频 {id} 的第 {frame} 帧（t={time} 秒），告诉我画面里发生了什么。',
      'agent.promptRange': '用 video_analyzer 查看视频 {id} 的第 {start}–{end} 帧（t={startTime}–{endTime} 秒），描述这段画面的变化。',
      'settings.title': '视频分析设置',
      'settings.subtitle': '转码参数与 AI 分析模型的本地配置',
      'settings.ffmpeg': 'ffmpeg 路径',
      'settings.ffprobe': 'ffprobe 路径',
      'settings.pathHint': '留空使用插件内置的二进制文件。',
      'settings.bundled': '内置版本',
      'settings.available': '可用：{version}',
      'settings.unavailable': '不可用：{message}',
      'settings.preset': '转码预设',
      'settings.presetHint': '越快体积越大；fast 适合大多数场景。',
      'settings.crf': 'CRF 画质',
      'settings.crfHint': '数值越小画质越好、体积越大（14–30，默认 18）。',
      'settings.maxDimension': '最大边长',
      'settings.maxDimensionHint': '0 表示保持原分辨率；限制边长可显著减小代理体积。',
      'settings.keepOriginal': '保留原始文件',
      'settings.keepOriginalHint': '默认只保留紧凑代理；打开后同时保留源文件，占用更多磁盘。',
      'settings.analysis': 'AI 分析模型',
      'settings.followConversation': '默认跟随当前对话使用的模型；下面的手动配置只在没有打开会话时作为回退。',
      'settings.provider': '模型服务',
      'settings.providerAuto': '自动选择',
      'settings.model': '模型',
      'settings.modelAuto': '自动选择（优先视觉模型）',
      'settings.modelsLoading': '正在读取模型列表…',
      'settings.modelsError': '无法读取模型列表：{message}',
      'settings.modelsEmpty': '当前没有可用的模型服务',
      'settings.manual': '手动填写服务与模型 ID',
      'settings.manualProvider': '服务 ID',
      'settings.manualModel': '模型 ID',
      'settings.manualHint': '模型列表不可用时可手动填写；留空表示自动选择。',
      'settings.storage': '存储',
      'settings.dataDir': '数据目录',
      'settings.frameCache': '帧缓存',
      'settings.cacheHint': '当前帧缓存 {size}；清理后下次预览会重新抽帧。',
      'settings.clearCache': '清理帧缓存',
      'settings.clearing': '正在清理…',
      'settings.limitLine': '单文件上限 {size} · 时长上限 {duration}',
      'settings.save': '保存设置',
      'settings.saving': '保存中…',
      'settings.close': '关闭设置',
      'settings.ffmpegWarn': '未检测到可用的 ffmpeg，导入与转码会失败。',
      'settings.ffprobeWarn': '未检测到可用的 ffprobe，无法读取视频信息。',
      'settings.custom': '{value}（自定义）',
      'settings.modelBadgeImage': '支持图片',
      'settings.currentChat': '当前：{model}',
      'settings.currentChatNone': '当前未配置分析模型',
      'settings.loadModels': '刷新列表',
      'toast.imported': '已导入「{title}」',
      'toast.deleted': '已删除「{title}」',
      'toast.canceled': '已取消「{title}」',
      'toast.retried': '已重新加入处理队列',
      'toast.settingsSaved': '设置已保存',
      'toast.cacheCleared': '帧缓存已清理',
      'toast.chatResolved': '分析模型已重新检测',
      'auth.title': '会话已失效',
      'auth.body': '页面与 Host 的连接已过期。刷新页面后即可继续。',
      'auth.refresh': '刷新页面',
      'error.title': '无法读取视频分析状态',
      'error.body': 'Host 没有返回状态。请稍后重试。',
      'error.retry': '重试',
      'error.generic': '操作失败，请稍后重试',
      'error.hint.uploadTooLarge': '视频超过上传大小上限',
      'error.hint.fileTooLarge': '文件超过允许的大小',
      'error.hint.durationTooLong': '视频时长超过 1 小时限制',
      'error.hint.invalidUrl': '链接格式不正确',
      'error.hint.urlNotAllowed': '该链接不被允许',
      'error.hint.downloadFailed': '下载视频失败',
      'error.hint.ffmpegMissing': '没有可用的 ffmpeg',
      'error.hint.ffprobeMissing': '没有可用的 ffprobe',
      'error.hint.invalidSettings': '设置值无效',
      'error.hint.videoNotReady': '视频还在处理中',
      'error.hint.videoNotFound': '视频不存在或已删除',
      'error.hint.mediaMissing': '代理视频文件不存在',
      'error.hint.chatImageUnsupported': '当前模型不支持图片输入',
      'error.hint.chatUnavailable': '分析模型不可用',
      'error.hint.chatFailed': '模型调用失败',
      'error.hint.chatEmpty': '模型没有返回内容',
      'error.hint.attachmentsMissing': '附件服务不可用',
      'error.hint.noLlm': '当前部署没有模型服务',
      'error.hint.canceled': '操作已取消',
      'error.hint.unauthorized': '会话已失效，请刷新页面',
      'error.hint.network': '无法连接 Host',
      'error.hint.streamUnsupported': '浏览器不支持流式响应',
      'workspace.progressTitle': '正在准备视频',
      'workspace.progressBody': '转码完成后即可逐帧播放和分析。',
      'workspace.progress': '进度 {percent}%',
      'workspace.uploading': '上传中 {percent}%',
      'workspace.failedTitle': '视频处理失败',
      'workspace.failedBody': '可以重新处理，或删除后重新导入。',
      'workspace.retry': '重新处理',
      'workspace.queuedTitle': '已加入队列',
      'workspace.queuedBody': 'Host 会尽快开始读取与转码。',
    }

    const EN = {
      'panel': 'Video analyzer',
      'app.title': 'Video analysis',
      'app.subtitle': 'Import a video, inspect it frame by frame, and let AI and the agent understand it',
      'workspace.label': 'Video workspace',
      'common.cancel': 'Cancel',
      'common.close': 'Close',
      'common.confirm': 'Confirm',
      'common.save': 'Save',
      'common.saving': 'Saving…',
      'common.retry': 'Retry',
      'common.refresh': 'Refresh',
      'common.copy': 'Copy',
      'common.copied': 'Copied',
      'common.copyFailed': 'Copy failed; select the text manually',
      'common.none': '—',
      'common.unknown': 'Unknown',
      'common.untitled': 'Untitled video',
      'common.loading': 'Loading…',
      'common.working': 'Working…',
      'common.dismiss': 'Dismiss notification',
      'common.errorDetail': '{primary}: {detail}',
      'common.optional': 'Optional',
      'common.delete': 'Delete',
      'common.deleteQuestion': 'Delete?',
      'header.import': 'Import video',
      'header.settings': 'Settings',
      'header.refresh': 'Refresh state',
      'header.refreshing': 'Refreshing…',
      'header.ffmpegReady': 'ffmpeg ready',
      'header.ffmpegMissing': 'ffmpeg unavailable',
      'header.visionReady': 'Conversation model {model}',
      'header.visionMissing': 'No analysis model',
      'header.stale': 'Refresh failed; the page may show older data.',
      'header.videoCount': '{count} videos',
      'status.queued': 'Queued',
      'status.uploading': 'Uploading',
      'status.probing': 'Probing',
      'status.transcoding': 'Transcoding',
      'status.finalizing': 'Finalizing',
      'status.ready': 'Ready',
      'status.failed': 'Failed',
      'status.canceled': 'Canceled',
      'status.unknown': 'Working',
      'meta.fps': '{fps} fps',
      'meta.size': '{width}×{height}',
      'meta.frameCount': '{count} frames',
      'meta.analysisCount': '{count} analyses',
      'meta.sourceUpload': 'Upload',
      'meta.sourceUrl': 'URL',
      'meta.sourcePath': 'Local path',
      'meta.source': 'Source: {source}',
      'library.title': 'Library',
      'library.empty': 'No videos yet',
      'library.delete': 'Delete video',
      'library.deleteQuestion': 'Delete?',
      'library.cancel': 'Cancel processing',
      'library.retry': 'Process again',
      'library.open': 'Open video',
      'library.current': 'Current',
      'library.analysisCount': '{count} analyses',
      'empty.title': 'No videos yet',
      'empty.subtitle': 'Import a video shorter than one hour; the compact proxy is ready to inspect frame by frame.',
      'empty.dropTitle': 'Drop a video here, or click to choose a file',
      'empty.dropHint': 'mp4 / mov / webm / mkv and other common formats',
      'empty.urlLabel': 'Video URL',
      'empty.urlPlaceholder': 'https://example.com/video.mp4',
      'empty.urlAction': 'Import URL',
      'empty.pathLabel': 'Local path',
      'empty.pathPlaceholder': 'D:\\videos\\clip.mp4',
      'empty.pathAction': 'Import path',
      'empty.limit': 'Videos must be shorter than one hour; for very large files prefer a local path.',
      'empty.feature.timeline': 'Frame stepping, precise seeking, and a draggable timeline',
      'empty.feature.range': 'Pick a frame range and analyze several frames at once',
      'empty.feature.agent': 'The agent can inspect frames directly with the video_analyzer tool',
      'empty.invalidUrl': 'Enter an http or https video URL',
      'empty.invalidPath': 'Enter an absolute local path',
      'empty.importing': 'Importing…',
      'import.title': 'Import video',
      'import.tab.upload': 'Upload file',
      'import.tab.url': 'Video URL',
      'import.tab.path': 'Local path',
      'import.dropTitle': 'Drop a video file here',
      'import.dropHint': 'or click to choose a file; common video formats are supported',
      'import.pick': 'Choose file',
      'import.change': 'Choose another',
      'import.fileMeta': '{size} · {type}',
      'import.hint': 'The file uploads to the Host first and is then transcoded into a compact frame-preserving proxy; you can cancel during the upload.',
      'import.titleLabel': 'Title',
      'import.titlePlaceholder': 'Defaults to the file name',
      'import.urlHint': 'Only direct http/https URLs are supported (mp4 / webm / mkv / hls).',
      'import.pathHint': 'An absolute path the Host can read; ideal for large files and needs no upload.',
      'import.submit': 'Start import',
      'import.submitting': 'Importing…',
      'import.uploading': 'Uploading {percent}%',
      'import.cancelUpload': 'Cancel upload',
      'import.ffmpegWarn': 'No working ffmpeg was detected on the Host; transcoding may fail after import.',
      'import.durationNote': 'Videos must be shorter than one hour.',
      'import.uploadCanceled': 'Upload canceled',
      'import.uploadFailed': 'Upload failed',
      'import.fileTooLarge': 'The file exceeds the upload limit ({limit})',
      'import.invalidUrl': 'Enter an http or https video URL',
      'import.invalidPath': 'Enter an absolute local path',
      'import.noFile': 'Choose a video file first',
      'import.selectedFile': 'Selected file',
      'player.play': 'Play',
      'player.pause': 'Pause',
      'player.prevFrame': 'Previous frame',
      'player.nextFrame': 'Next frame',
      'player.backSeconds': 'Back {seconds} seconds',
      'player.forwardSeconds': 'Forward {seconds} seconds',
      'player.speed': 'Playback speed',
      'player.fullscreen': 'Fullscreen',
      'player.exitFullscreen': 'Exit fullscreen',
      'player.mute': 'Mute',
      'player.unmute': 'Unmute',
      'player.timecode': '{current} / {duration}',
      'player.frameCounter': 'Frame {frame} / {total}',
      'player.frameSingle': 'Frame {frame}',
      'player.videoError': 'The video cannot play; retry or refresh the page',
      'player.retry': 'Reload video',
      'player.noFrames': 'No frame metadata',
      'player.stageLabel': 'Video picture',
      'player.secondsValue': '{value} s',
      'player.posterAlt': 'Video poster',
      'player.loading': 'Loading video…',
      'timeline.label': 'Video timeline',
      'timeline.in': 'In point',
      'timeline.out': 'Out point',
      'timeline.current': 'Current position',
      'timeline.keyboardHint': 'With the workspace focused: press , or . to step one frame, ← or → to jump one second.',
      'range.markIn': 'Mark in',
      'range.markOut': 'Mark out',
      'range.clear': 'Clear range',
      'range.summary': 'Frames {start}–{end} · {frames} frames · {seconds} s',
      'range.none': 'No analysis range selected',
      'range.jumpLabel': 'Go to frame',
      'range.jump': 'Go',
      'range.invalidFrame': 'Enter a frame number between 0 and {max}',
      'range.frames': '{count} frames',
      'range.seconds': '{seconds} s',
      'analysis.previewTitle': 'Frame preview',
      'analysis.previewAlt': 'Preview of frame {frame}',
      'analysis.frameLabel': 'Frame {frame} · {time}',
      'analysis.analyzeFrame': 'Analyze current frame',
      'analysis.analyzeRange': 'Analyze selected range',
      'analysis.rangeFramesHint': '{count} frames will be sampled',
      'analysis.noRange': 'Mark an in and an out point first',
      'analysis.noFrames': 'Frame metadata is missing; analysis is unavailable',
      'analysis.chatTitle': 'AI analysis',
      'analysis.chatEmpty': 'Pick a frame or a range, then ask the AI about it.',
      'analysis.historyLoading': 'Loading previous analyses…',
      'analysis.historyError': 'Cannot load previous analyses.',
      'analysis.model': 'Analysis model',
      'analysis.modelUnknown': 'No model selected',
      'analysis.noModel': 'Analysis model unavailable',
      'analysis.noModelHint': 'Choose an image-capable model in Settings, or open a session and try again.',
      'analysis.imageUnsupported': 'The current model does not accept images',
      'analysis.chatUnavailable': 'Analysis chat is unavailable',
      'analysis.attachmentsMissing': 'This deployment has no attachment service to hand frames to the model',
      'analysis.resolve': 'Detect again',
      'analysis.resolving': 'Detecting…',
      'analysis.composerPlaceholderFrame': 'Ask the AI about this frame…',
      'analysis.composerPlaceholderRange': 'Ask the AI how this range changes…',
      'analysis.composerPlaceholder': 'Ask a question; Enter sends, Shift+Enter adds a line',
      'analysis.send': 'Send',
      'analysis.stop': 'Stop',
      'analysis.stopped': 'Generation stopped',
      'analysis.thinking': 'Analyzing the picture…',
      'analysis.error': 'Analysis failed',
      'analysis.quickFrame': 'What happens in this frame?',
      'analysis.quickRange': 'Describe how this range changes.',
      'analysis.quickText': 'What text appears in the picture?',
      'analysis.frameChip': 'Frame {frame}',
      'analysis.rangeChip': 'Frames {start}–{end}',
      'analysis.modeFrame': 'Single frame',
      'analysis.modeRange': 'Range',
      'analysis.unsaved': 'Not saved',
      'analysis.userFrameQuestion': 'Analyze frame {frame}',
      'analysis.userRangeQuestion': 'Analyze frames {start}–{end}',
      'analysis.defaultFrameQuestion': 'Describe what happens in this frame and point out any notable details.',
      'analysis.defaultRangeQuestion': 'Describe how the picture changes across this range, in time order.',
      'analysis.framesUsed': 'Used {count} frames',
      'analysis.frameUsed': 'Used frame {frame}',
      'analysis.rangeCount': '{count} frames will be sampled',
      'agent.title': 'Let the agent look at the picture',
      'agent.body': 'Ask the agent in chat to call the video_analyzer tool; it can view frames, read metadata, and analyze them one by one.',
      'agent.promptLabel': 'Copyable prompt',
      'agent.copy': 'Copy prompt',
      'agent.copied': 'Copied',
      'agent.promptFrame': 'Use video_analyzer to view frame {frame} of video {id} (t={time} s) and tell me what happens in the picture.',
      'agent.promptRange': 'Use video_analyzer to view frames {start}–{end} of video {id} (t={startTime}–{endTime} s) and describe how the picture changes.',
      'settings.title': 'Video analysis settings',
      'settings.subtitle': 'Local transcoding parameters and AI analysis model',
      'settings.ffmpeg': 'ffmpeg path',
      'settings.ffprobe': 'ffprobe path',
      'settings.pathHint': 'Leave empty to use the bundled binary.',
      'settings.bundled': 'Bundled',
      'settings.available': 'Available: {version}',
      'settings.unavailable': 'Unavailable: {message}',
      'settings.preset': 'Transcode preset',
      'settings.presetHint': 'Faster presets produce larger files; fast suits most videos.',
      'settings.crf': 'CRF quality',
      'settings.crfHint': 'Lower is better quality and larger files (14–30, default 18).',
      'settings.maxDimension': 'Max dimension',
      'settings.maxDimensionHint': '0 keeps the original resolution; limiting it shrinks the proxy a lot.',
      'settings.keepOriginal': 'Keep the original file',
      'settings.keepOriginalHint': 'By default only the compact proxy is kept; enabling this also keeps the source and uses more disk.',
      'settings.analysis': 'AI analysis model',
      'settings.followConversation': 'The analysis panel follows the model selected in the current conversation. The manual route below is only a fallback when no conversation is open.',
      'settings.provider': 'Provider',
      'settings.providerAuto': 'Choose automatically',
      'settings.model': 'Model',
      'settings.modelAuto': 'Choose automatically (prefer an image model)',
      'settings.modelsLoading': 'Loading models…',
      'settings.modelsError': 'Cannot load models: {message}',
      'settings.modelsEmpty': 'No model providers are available',
      'settings.manual': 'Enter provider and model IDs manually',
      'settings.manualProvider': 'Provider ID',
      'settings.manualModel': 'Model ID',
      'settings.manualHint': 'Use manual IDs when the model list is unavailable; empty means automatic.',
      'settings.storage': 'Storage',
      'settings.dataDir': 'Data directory',
      'settings.frameCache': 'Frame cache',
      'settings.cacheHint': 'Frame cache is currently {size}; clearing it re-extracts frames on the next preview.',
      'settings.clearCache': 'Clear frame cache',
      'settings.clearing': 'Clearing…',
      'settings.limitLine': 'Upload limit {size} · duration limit {duration}',
      'settings.save': 'Save settings',
      'settings.saving': 'Saving…',
      'settings.close': 'Close settings',
      'settings.ffmpegWarn': 'No working ffmpeg was detected; import and transcoding will fail.',
      'settings.ffprobeWarn': 'No working ffprobe was detected; video metadata cannot be read.',
      'settings.custom': '{value} (custom)',
      'settings.modelBadgeImage': 'Image input',
      'settings.currentChat': 'Current: {model}',
      'settings.currentChatNone': 'No analysis model configured',
      'settings.loadModels': 'Reload list',
      'toast.imported': 'Imported "{title}"',
      'toast.deleted': 'Deleted "{title}"',
      'toast.canceled': 'Canceled "{title}"',
      'toast.retried': 'Queued for processing again',
      'toast.settingsSaved': 'Settings saved',
      'toast.cacheCleared': 'Frame cache cleared',
      'toast.chatResolved': 'Analysis model detected again',
      'auth.title': 'Session expired',
      'auth.body': 'The page lost its Host session. Refresh the page to continue.',
      'auth.refresh': 'Refresh page',
      'error.title': 'Cannot read video analysis state',
      'error.body': 'The Host did not return a state snapshot. Try again in a moment.',
      'error.retry': 'Retry',
      'error.generic': 'The operation failed; try again',
      'error.hint.uploadTooLarge': 'The video exceeds the upload limit',
      'error.hint.fileTooLarge': 'The file exceeds the allowed size',
      'error.hint.durationTooLong': 'The video is longer than one hour',
      'error.hint.invalidUrl': 'The URL is not valid',
      'error.hint.urlNotAllowed': 'This URL is not allowed',
      'error.hint.downloadFailed': 'Downloading the video failed',
      'error.hint.ffmpegMissing': 'No working ffmpeg',
      'error.hint.ffprobeMissing': 'No working ffprobe',
      'error.hint.invalidSettings': 'The settings are invalid',
      'error.hint.videoNotReady': 'The video is still processing',
      'error.hint.videoNotFound': 'The video does not exist or was deleted',
      'error.hint.mediaMissing': 'The proxy video file is missing',
      'error.hint.chatImageUnsupported': 'The current model does not accept images',
      'error.hint.chatUnavailable': 'The analysis model is unavailable',
      'error.hint.chatFailed': 'The model call failed',
      'error.hint.chatEmpty': 'The model returned no content',
      'error.hint.attachmentsMissing': 'The attachment service is unavailable',
      'error.hint.noLlm': 'This deployment has no model service',
      'error.hint.canceled': 'The operation was canceled',
      'error.hint.unauthorized': 'The session expired; refresh the page',
      'error.hint.network': 'Cannot reach the Host',
      'error.hint.streamUnsupported': 'This browser does not support streaming responses',
      'workspace.progressTitle': 'Preparing the video',
      'workspace.progressBody': 'Frame playback and analysis are available once transcoding finishes.',
      'workspace.progress': 'Progress {percent}%',
      'workspace.uploading': 'Uploading {percent}%',
      'workspace.failedTitle': 'Video processing failed',
      'workspace.failedBody': 'Process it again, or delete it and import another file.',
      'workspace.retry': 'Process again',
      'workspace.queuedTitle': 'Queued',
      'workspace.queuedBody': 'The Host will start probing and transcoding shortly.',
    }

    const CSS = `
.dva-page { box-sizing: border-box; height: 100%; display: flex; flex-direction: column; padding: calc(var(--dsh-frame-top-clearance, 48px) + 6px) clamp(16px, 3vw, 32px) 18px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-family: var(--dsw-font-family); }
.dva-shell { box-sizing: border-box; width: 100%; max-width: 1280px; margin: 0 auto; flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 14px; container-type: inline-size; }
.dva-header { flex: none; display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.dva-brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
.dva-logo { flex: none; width: 42px; height: 42px; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: var(--dsw-alias-label-primary); background: linear-gradient(140deg, var(--dsw-alias-bg-layer-2), var(--dsw-alias-bg-layer-3)); border: 0.5px solid var(--dsw-alias-border-l2); }
.dva-titlewrap { min-width: 0; }
.dva-title { margin: 0; font-size: 19px; line-height: 26px; font-weight: 600; letter-spacing: -0.01em; }
.dva-subtitle { margin: 3px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dva-header-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.dva-chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.dva-chip { display: inline-flex; align-items: center; gap: 6px; max-width: 260px; border-radius: 999px; padding: 3px 9px; font-size: 12px; line-height: 16px; border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dva-chip > span { overflow: hidden; text-overflow: ellipsis; }
.dva-chip-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.dva-chip[data-tone="success"] { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent); }
.dva-chip[data-tone="success"] .dva-chip-dot { background: var(--dsw-alias-state-success-primary); }
.dva-chip[data-tone="error"] { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); }
.dva-chip[data-tone="error"] .dva-chip-dot { background: var(--dsw-alias-state-error-primary); }
.dva-chip[data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent); }
.dva-chip[data-tone="warn"] .dva-chip-dot { background: var(--dsw-alias-state-warn-primary); }
.dva-chip[data-tone="active"] { color: var(--dsw-alias-state-business-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent); }
.dva-chip[data-tone="active"] .dva-chip-dot { background: var(--dsw-alias-state-business-primary); }
.dva-banner { flex: none; display: flex; align-items: center; gap: 8px; border-radius: var(--dsw-radius-sm); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 55%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); color: var(--dsw-alias-state-warn-label); padding: 7px 11px; font-size: 12px; line-height: 18px; }
.dva-body { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; }
.dva-workspace { display: flex; flex-direction: column; gap: 12px; outline: none; }
.dva-workspace:focus-visible { outline: none; }
.dva-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.dva-card { background: var(--dsw-alias-bg-layer-1); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); }
.dva-skeleton { height: 140px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-skeleton); animation: dva-pulse 1.4s ease-in-out infinite; }
.dva-skeleton[data-variant="header"] { height: 46px; }
.dva-skeleton[data-variant="list"] { height: 74px; }
@keyframes dva-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
.dva-spinner { display: inline-block; width: 13px; height: 13px; flex: none; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--dsw-alias-label-tertiary) 35%, transparent); border-top-color: var(--dsw-alias-label-primary); animation: dva-spin 0.8s linear infinite; }
@keyframes dva-spin { to { transform: rotate(360deg); } }
.dva-btn { appearance: none; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 6px 12px; border-radius: var(--dsw-radius-sm); border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 13px; line-height: 18px; cursor: pointer; white-space: nowrap; transition: background-color 120ms ease, border-color 120ms ease, opacity 120ms ease; }
.dva-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.dva-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dva-btn-primary { background: var(--dsw-alias-button-primary-fill); border-color: transparent; color: var(--dsw-alias-label-primary-foreground, #111); font-weight: 500; }
.dva-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
.dva-btn-subtle { background: transparent; border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
.dva-btn-ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.dva-btn-ghost:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.dva-btn-danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); background: transparent; }
.dva-btn-danger:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-danger); }
.dva-btn-sm { min-height: 26px; padding: 3px 8px; font-size: 12px; line-height: 16px; border-radius: 7px; }
.dva-btn-icon { width: 34px; min-height: 34px; padding: 0; }
.dva-btn-icon.dva-btn-sm { width: 26px; min-height: 26px; }
.dva-btn:focus-visible, .dva-input:focus-visible, .dva-textarea:focus-visible, .dva-select:focus-visible, .dva-switch:focus-visible, .dva-tab:focus-visible, .dva-timeline-handle:focus-visible, .dva-dropzone:focus-visible, .dva-dropzone-mini:focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, transparent); outline-offset: 2px; }
.dva-input, .dva-textarea, .dva-select { box-sizing: border-box; width: 100%; min-height: 34px; padding: 6px 10px; border-radius: var(--dsw-radius-sm); border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 13px; line-height: 20px; outline: none; }
.dva-input:focus, .dva-textarea:focus, .dva-select:focus { border-color: var(--dsw-alias-border-l4); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.dva-input::placeholder, .dva-textarea::placeholder { color: var(--dsw-alias-label-caption); }
.dva-textarea { resize: none; }
.dva-select { appearance: auto; cursor: pointer; }
.dva-mono { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-variant-numeric: tabular-nums; }
.dva-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.dva-field-label { font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
.dva-field-hint { margin: 0; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); }
.dva-inline-error { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }
.dva-progress { position: relative; height: 4px; border-radius: 999px; background: var(--dsw-alias-bg-skeleton); overflow: hidden; }
.dva-progress-fill { position: absolute; inset: 0 auto 0 0; border-radius: inherit; background: var(--dsw-alias-state-business-primary); transition: width 200ms ease; }
.dva-empty { display: flex; flex-direction: column; gap: 16px; }
.dva-empty-hero { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; padding: clamp(24px, 6vw, 52px) clamp(16px, 4vw, 40px); }
.dva-empty-title { margin: 0; font-size: 18px; line-height: 26px; font-weight: 600; }
.dva-empty-sub { margin: 0; max-width: 560px; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-tertiary); }
.dva-dropzone { display: flex; flex-direction: column; align-items: center; gap: 8px; width: min(100%, 620px); box-sizing: border-box; margin-top: 10px; padding: 26px 20px; border-radius: var(--dsw-radius-md); border: 1px dashed var(--dsw-alias-border-l4); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 60%, transparent); color: var(--dsw-alias-label-secondary); cursor: pointer; transition: border-color 120ms ease, background-color 120ms ease; }
.dva-dropzone:hover, .dva-dropzone[data-active="true"] { border-color: var(--dsw-alias-state-business-primary); background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent); }
.dva-dropzone-icon { width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--dsw-alias-bg-layer-2); border: 0.5px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-state-business-primary); }
.dva-drop-title { font-size: 14px; line-height: 20px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dva-drop-hint { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.dva-empty-limit { margin: 2px 0 0; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-caption); }
.dva-empty-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.dva-quick-card { padding: 14px; display: flex; flex-direction: column; gap: 8px; }
.dva-quick-label { font-size: 12px; line-height: 16px; font-weight: 500; color: var(--dsw-alias-label-secondary); }
.dva-quick-row { display: flex; gap: 8px; align-items: stretch; }
.dva-quick-row .dva-input { flex: 1; }
.dva-feature-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; padding: 0; margin: 0; list-style: none; }
.dva-feature { display: flex; align-items: flex-start; gap: 9px; padding: 10px 12px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-1); border: 0.5px solid var(--dsw-alias-border-l1); font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dva-feature-icon { flex: none; color: var(--dsw-alias-state-business-primary); margin-top: 1px; }
.dva-library { padding: 12px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.dva-library-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex: none; }
.dva-library-title { margin: 0; font-size: 13px; line-height: 18px; font-weight: 600; }
.dva-library-count { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-caption); white-space: nowrap; }
.dva-library-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(225px, 1fr)); gap: 8px; min-height: 0; }
.dva-lib-card { position: relative; display: flex; flex-direction: column; gap: 8px; padding: 8px; border-radius: var(--dsw-radius-sm); border: 1px solid transparent; background: transparent; transition: background-color 120ms ease, border-color 120ms ease; }
.dva-lib-card:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dva-lib-card[data-active="true"] { background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 38%, transparent); }
.dva-lib-open { appearance: none; display: flex; flex-direction: column; gap: 7px; padding: 0; border: 0; background: transparent; color: inherit; text-align: left; cursor: pointer; font-family: inherit; min-width: 0; }
.dva-lib-poster { position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: 7px; overflow: hidden; background: linear-gradient(135deg, var(--dsw-alias-bg-layer-2), var(--dsw-alias-bg-layer-3)); display: flex; align-items: center; justify-content: center; color: var(--dsw-alias-label-caption); }
.dva-lib-poster-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.dva-lib-body { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.dva-lib-title { font-size: 12px; line-height: 17px; font-weight: 500; color: var(--dsw-alias-label-primary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.dva-lib-meta { font-size: 11px; line-height: 15px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dva-lib-statusline { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dva-lib-statusline .dva-chip { padding: 2px 7px; font-size: 11px; line-height: 14px; }
.dva-lib-progress { flex: 1; min-width: 24px; }
.dva-lib-message { font-size: 11px; line-height: 15px; color: var(--dsw-alias-label-caption); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dva-lib-actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.dva-lib-confirm { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.dva-lib-confirm-label { font-size: 11px; line-height: 16px; color: var(--dsw-alias-state-error-primary); }
.dva-player-card { overflow: hidden; display: flex; flex-direction: column; }
.dva-stage { display: flex; flex-direction: column; min-width: 0; background: var(--dsw-alias-bg-layer-1); }
.dva-video-area { position: relative; aspect-ratio: 16 / 9; background: rgba(0, 0, 0, 0.92); overflow: hidden; }
.dva-video { display: block; width: 100%; height: 100%; object-fit: contain; background: transparent; }
.dva-video-top { position: absolute; inset: 0 0 auto 0; display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 10px 12px 26px; background: linear-gradient(180deg, rgba(0, 0, 0, 0.58), rgba(0, 0, 0, 0)); color: var(--dsw-alias-label-on-color); pointer-events: none; }
.dva-video-title { min-width: 0; font-size: 13px; line-height: 18px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dva-video-meta { margin-top: 2px; font-size: 11px; line-height: 15px; opacity: 0.82; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dva-video-error { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 18px; text-align: center; color: var(--dsw-alias-label-on-color); background: rgba(0, 0, 0, 0.72); font-size: 13px; line-height: 20px; }
.dva-video-loading { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--dsw-alias-label-on-color); font-size: 12px; background: rgba(0, 0, 0, 0.28); pointer-events: none; }
.dva-stage:fullscreen { width: 100vw; height: 100vh; background: var(--dsw-alias-bg-base); }
.dva-stage:fullscreen .dva-video-area { flex: 1; min-height: 0; aspect-ratio: auto; }
.dva-stage:fullscreen .dva-player-controls { padding: 10px 16px; }
.dva-player-controls { flex: none; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 8px 10px; border-top: 0.5px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.dva-control-group { display: flex; align-items: center; gap: 4px; min-width: 0; }
.dva-control-spacer { flex: 1; }
.dva-play-btn { width: 38px; min-height: 34px; padding: 0; border-radius: 50%; }
.dva-seek-label { font-size: 11px; line-height: 16px; font-variant-numeric: tabular-nums; }
.dva-timecode { font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-secondary); font-family: var(--ds-font-family-code, ui-monospace, monospace); font-variant-numeric: tabular-nums; white-space: nowrap; }
.dva-frame-counter { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); font-family: var(--ds-font-family-code, ui-monospace, monospace); font-variant-numeric: tabular-nums; white-space: nowrap; }
.dva-rate-select { width: auto; min-height: 28px; padding: 2px 6px; font-size: 12px; line-height: 16px; }
.dva-editor { display: flex; flex-direction: column; gap: 12px; padding: 12px 14px 14px; }
.dva-editor-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.dva-editor-title { margin: 0; font-size: 12px; line-height: 17px; font-weight: 600; }
.dva-timeline { display: flex; flex-direction: column; gap: 4px; }
.dva-timeline-track { position: relative; height: 34px; border-radius: 7px; cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; }
.dva-timeline-rail { position: absolute; left: 0; right: 0; top: 14px; height: 6px; border-radius: 999px; background: var(--dsw-alias-bg-skeleton); }
.dva-timeline-played { position: absolute; left: 0; top: 14px; height: 6px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 55%, transparent); }
.dva-timeline-range { position: absolute; top: 13px; height: 8px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 28%, transparent); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 55%, transparent); box-sizing: border-box; pointer-events: none; }
.dva-timeline-marker { position: absolute; top: 6px; bottom: 6px; width: 2px; margin-left: -1px; border-radius: 2px; background: var(--dsw-alias-label-primary); pointer-events: none; }
.dva-timeline-handle { position: absolute; top: 7px; width: 12px; height: 20px; margin-left: -6px; border-radius: 5px; background: var(--dsw-alias-state-business-primary); box-shadow: 0 0 0 2px var(--dsw-alias-bg-layer-1); cursor: ew-resize; touch-action: none; z-index: 2; }
.dva-timeline-handle::after { content: ''; position: absolute; left: 4px; right: 4px; top: 7px; height: 6px; border-left: 1px solid var(--dsw-alias-label-on-color); border-right: 1px solid var(--dsw-alias-label-on-color); opacity: 0.7; }
.dva-timeline-handle:focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 60%, transparent); outline-offset: 3px; }
.dva-timeline-labels { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; line-height: 15px; color: var(--dsw-alias-label-caption); font-variant-numeric: tabular-nums; font-family: var(--ds-font-family-code, ui-monospace, monospace); }
.dva-range-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.dva-range-summary { font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.dva-jump { display: flex; align-items: center; gap: 4px; }
.dva-jump-input { width: 86px; min-height: 28px; padding: 2px 7px; font-size: 12px; font-family: var(--ds-font-family-code, ui-monospace, monospace); font-variant-numeric: tabular-nums; }
.dva-kbd-hint { margin: 0; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-caption); }
.dva-range-error { flex-basis: 100%; }
.dva-preview-card { overflow: hidden; display: flex; flex-direction: column; }
.dva-preview-stage { position: relative; aspect-ratio: 16 / 9; background: rgba(0, 0, 0, 0.92); display: flex; align-items: center; justify-content: center; }
.dva-preview-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; display: block; }
.dva-preview-empty { color: var(--dsw-alias-label-on-color); font-size: 12px; line-height: 18px; opacity: 0.8; text-align: center; padding: 16px; }
.dva-preview-body { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px 12px; }
.dva-preview-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-secondary); }
.dva-preview-meta .dva-mono { color: var(--dsw-alias-label-tertiary); font-size: 11px; }
.dva-preview-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.dva-preview-actions .dva-btn { flex: 1; min-width: 0; }
.dva-preview-hint { margin: 0; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-caption); }
.dva-chat { display: flex; flex-direction: column; min-height: 280px; max-height: 520px; overflow: hidden; }
.dva-chat-head { flex: none; display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); }
.dva-chat-title { margin: 0; font-size: 13px; line-height: 18px; font-weight: 600; }
.dva-chat-model { margin-left: auto; display: inline-flex; align-items: center; gap: 5px; border-radius: 999px; border: 0.5px solid var(--dsw-alias-border-l2); padding: 2px 8px; font-size: 11px; line-height: 15px; color: var(--dsw-alias-label-tertiary); max-width: 62%; }
.dva-chat-model span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dva-chat-body { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 12px; display: flex; flex-direction: column; gap: 10px; scrollbar-width: thin; }
.dva-chat-empty { padding: 18px 10px; text-align: center; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.dva-chat-history-state { display: flex; align-items: center; gap: 8px; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-caption); }
.dva-chat-notice { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: var(--dsw-radius-sm); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 9%, transparent); color: var(--dsw-alias-state-warn-label); font-size: 12px; line-height: 18px; }
.dva-chat-notice-title { font-weight: 600; }
.dva-chat-notice-body { color: var(--dsw-alias-label-secondary); }
.dva-chat-notice-actions { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.dva-msg { display: flex; flex-direction: column; gap: 4px; max-width: 100%; }
.dva-msg[data-role="user"] { align-self: flex-end; align-items: flex-end; max-width: 88%; }
.dva-msg[data-role="assistant"] { align-self: stretch; }
.dva-msg-bubble { border-radius: var(--dsw-radius-sm); padding: 8px 10px; font-size: 13px; line-height: 20px; white-space: pre-wrap; overflow-wrap: anywhere; }
.dva-msg[data-role="user"] .dva-msg-bubble { background: var(--dsw-specific-bubble); color: var(--dsw-alias-label-primary); border: 0.5px solid var(--dsw-alias-border-l1); }
.dva-msg[data-role="assistant"] .dva-msg-bubble { background: var(--dsw-alias-bg-layer-2); border: 0.5px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-primary); }
.dva-msg-meta { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; font-size: 10px; line-height: 14px; color: var(--dsw-alias-label-caption); }
.dva-msg-tag { border-radius: 999px; border: 0.5px solid var(--dsw-alias-border-l2); padding: 1px 6px; max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dva-msg-error { color: var(--dsw-alias-state-error-primary); }
.dva-msg-stopped { color: var(--dsw-alias-label-tertiary); }
.dva-cursor { display: inline-block; width: 2px; height: 14px; margin-left: 1px; vertical-align: -2px; background: var(--dsw-alias-label-secondary); animation: dva-blink 1s steps(2, start) infinite; }
@keyframes dva-blink { 50% { opacity: 0; } }
.dva-chat-compose { flex: none; border-top: 0.5px solid var(--dsw-alias-border-l1); padding: 9px 12px 11px; display: flex; flex-direction: column; gap: 7px; }
.dva-chat-chips { display: flex; gap: 5px; flex-wrap: wrap; }
.dva-chip-btn { appearance: none; border: 0.5px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-tertiary); border-radius: 999px; padding: 2px 8px; font-size: 11px; line-height: 16px; font-family: inherit; cursor: pointer; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dva-chip-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-secondary); }
.dva-chip-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dva-chat-inputrow { display: flex; align-items: flex-end; gap: 7px; }
.dva-chat-textarea { flex: 1; min-height: 40px; max-height: 120px; resize: none; }
.dva-chat-send { flex: none; min-height: 40px; }
.dva-agent { display: flex; flex-direction: column; gap: 8px; padding: 12px; }
.dva-agent-head { display: flex; align-items: center; gap: 8px; }
.dva-agent-icon { flex: none; width: 26px; height: 26px; border-radius: 8px; display: flex; align-items: center; justify-content: center; color: var(--dsw-alias-state-business-primary); background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent); }
.dva-agent-title { margin: 0; font-size: 12px; line-height: 17px; font-weight: 600; }
.dva-agent-body { margin: 0; font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-tertiary); }
.dva-agent-prompt { display: flex; flex-direction: column; gap: 6px; }
.dva-agent-prompt-label { font-size: 11px; line-height: 15px; color: var(--dsw-alias-label-caption); }
.dva-agent-prompt-text { margin: 0; padding: 8px 10px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-2); border: 0.5px solid var(--dsw-alias-border-l1); font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 11px; line-height: 17px; color: var(--dsw-alias-label-secondary); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 88px; overflow-y: auto; scrollbar-width: thin; }
.dva-agent-actions { display: flex; justify-content: flex-end; }
.dva-visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
.dva-overlay { position: fixed; inset: 0; z-index: 72; display: flex; align-items: center; justify-content: center; padding: 20px; background: var(--dsw-alias-bg-mask-1); backdrop-filter: var(--dsw-mask-blur, blur(2px)); }
.dva-dialog { box-sizing: border-box; display: flex; flex-direction: column; width: min(100%, 560px); max-height: min(760px, calc(100vh - 40px)); border-radius: var(--dsw-radius-md); border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); box-shadow: 0 22px 60px rgba(0, 0, 0, 0.35); overflow: hidden; }
.dva-dialog[data-size="wide"] { width: min(100%, 660px); }
.dva-dialog-head { flex: none; display: flex; align-items: flex-start; gap: 10px; padding: 16px 18px 12px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); }
.dva-dialog-titles { flex: 1; min-width: 0; }
.dva-dialog-title { margin: 0; font-size: 16px; line-height: 23px; font-weight: 600; }
.dva-dialog-sub { margin: 3px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.dva-dialog-body { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 14px 18px; display: flex; flex-direction: column; gap: 13px; scrollbar-width: thin; }
.dva-dialog-foot { flex: none; display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; padding: 12px 18px; border-top: 0.5px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.dva-dialog-foot-spacer { flex: 1; }
.dva-dialog-error { border-radius: var(--dsw-radius-sm); border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); padding: 8px 10px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }
.dva-tabs { display: flex; gap: 2px; padding: 3px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-2); border: 0.5px solid var(--dsw-alias-border-l1); }
.dva-tab { appearance: none; flex: 1; min-height: 30px; padding: 5px 10px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-tertiary); font-family: inherit; font-size: 12px; line-height: 18px; cursor: pointer; white-space: nowrap; }
.dva-tab:hover:not(:disabled) { color: var(--dsw-alias-label-secondary); }
.dva-tab[aria-selected="true"] { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); font-weight: 500; }
.dva-tab:disabled { opacity: 0.5; cursor: not-allowed; }
.dva-tabpanel { display: flex; flex-direction: column; gap: 11px; }
.dva-dropzone-mini { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 22px 16px; text-align: center; border-radius: var(--dsw-radius-sm); border: 1px dashed var(--dsw-alias-border-l4); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 70%, transparent); color: var(--dsw-alias-label-secondary); cursor: pointer; }
.dva-dropzone-mini:hover, .dva-dropzone-mini[data-active="true"] { border-color: var(--dsw-alias-state-business-primary); background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent); }
.dva-file-card { display: flex; align-items: center; gap: 10px; padding: 9px 11px; border-radius: var(--dsw-radius-sm); border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); min-width: 0; }
.dva-file-icon { flex: none; width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; color: var(--dsw-alias-state-business-primary); background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent); }
.dva-file-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dva-file-name { font-size: 12px; line-height: 17px; font-weight: 500; color: var(--dsw-alias-label-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dva-file-meta { font-size: 11px; line-height: 15px; color: var(--dsw-alias-label-tertiary); }
.dva-upload-progress { display: flex; flex-direction: column; gap: 5px; }
.dva-upload-progress-label { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.dva-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 11px; }
.dva-form-row { display: flex; flex-direction: column; gap: 6px; }
.dva-section { display: flex; flex-direction: column; gap: 10px; }
.dva-section-title { margin: 0; font-size: 13px; line-height: 18px; font-weight: 600; }
.dva-section-body { display: flex; flex-direction: column; gap: 10px; }
.dva-settings-status { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-tertiary); }
.dva-badge { display: inline-flex; align-items: center; border-radius: 999px; padding: 1px 7px; font-size: 10px; line-height: 15px; border: 0.5px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-tertiary); background: var(--dsw-alias-bg-layer-2); white-space: nowrap; }
.dva-badge[data-tone="success"] { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent); }
.dva-badge[data-tone="error"] { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); }
.dva-checkline { display: flex; align-items: center; gap: 7px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dva-checkline input { accent-color: var(--dsw-alias-state-business-primary); width: 15px; height: 15px; margin: 0; }
.dva-switch { appearance: none; position: relative; flex: none; width: 42px; height: 24px; padding: 0; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-2); cursor: pointer; transition: background-color 140ms ease, border-color 140ms ease; }
.dva-switch[aria-checked="true"] { background: var(--dsw-alias-state-business-primary); border-color: transparent; }
.dva-switch:disabled { opacity: 0.5; cursor: not-allowed; }
.dva-switch-knob { position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: var(--dsw-alias-switch-thumb); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); transition: transform 140ms ease; }
.dva-switch[aria-checked="true"] .dva-switch-knob { transform: translateX(18px); }
.dva-cache-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dva-cache-value { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
.dva-model-select-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 9px; }
.dva-overlay-foot-note { margin-right: auto; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-caption); display: inline-flex; align-items: center; gap: 5px; }
.dva-toasts { position: fixed; right: 18px; bottom: 18px; z-index: 90; display: flex; flex-direction: column; gap: 8px; max-width: min(360px, calc(100vw - 36px)); pointer-events: none; }
.dva-toast { pointer-events: auto; display: flex; align-items: flex-start; gap: 8px; border-radius: var(--dsw-radius-sm); border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28); padding: 9px 11px; font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.dva-toast[data-tone="success"] { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 50%, transparent); }
.dva-toast[data-tone="error"] { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 55%, transparent); color: var(--dsw-alias-state-error-primary); }
.dva-toast[data-tone="warn"] { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 55%, transparent); color: var(--dsw-alias-state-warn-label); }
.dva-toast-text { flex: 1; min-width: 0; }
.dva-toast-close { flex: none; appearance: none; border: 0; background: transparent; color: inherit; opacity: 0.6; cursor: pointer; padding: 0; width: 18px; height: 18px; display: flex; align-items: center; justify-content: center; }
.dva-toast-close:hover { opacity: 1; }
.dva-state-card { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: clamp(20px, 5vw, 36px); }
.dva-state-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; }
.dva-state-body { margin: 0; max-width: 520px; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-tertiary); }
.dva-state-detail { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-caption); overflow-wrap: anywhere; }
.dva-workspace-progress { display: flex; flex-direction: column; gap: 10px; padding: 22px; }
.dva-workspace-progress-head { display: flex; align-items: center; gap: 9px; }
.dva-workspace-progress-title { margin: 0; font-size: 15px; line-height: 22px; font-weight: 600; }
.dva-workspace-progress-body { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.dva-workspace-progress-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.dva-workspace-progress-actions { display: flex; gap: 6px; flex-wrap: wrap; }
@media (prefers-reduced-motion: reduce) {
  .dva-skeleton, .dva-spinner, .dva-cursor { animation: none; }
  .dva-btn, .dva-progress-fill, .dva-switch, .dva-switch-knob, .dva-lib-card, .dva-dropzone, .dva-dropzone-mini { transition: none; }
}
@container (min-width: 720px) {
  .dva-workspace { display: grid; grid-template-columns: 232px minmax(0, 1fr); gap: 12px; align-items: start; }
  .dva-col-library { grid-column: 1; }
  .dva-col-centre { grid-column: 2; }
  .dva-col-analysis { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 12px; align-items: start; }
  .dva-col-analysis .dva-agent { grid-column: 1 / -1; }
  .dva-library-list { grid-template-columns: minmax(0, 1fr); }
  .dva-library-list .dva-lib-open { flex-direction: row; align-items: center; gap: 9px; }
  .dva-library-list .dva-lib-poster { width: 96px; flex: none; }
}
@container (min-width: 1120px) {
  .dva-body { overflow: hidden; }
  .dva-workspace { height: 100%; min-height: 0; grid-template-columns: 258px minmax(0, 1fr) 380px; align-items: stretch; }
  .dva-workspace[data-mode="status"] { grid-template-columns: 258px minmax(0, 1fr); align-items: start; }
  .dva-col-library { grid-column: auto; min-height: 0; }
  .dva-col-centre { grid-column: auto; min-height: 0; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; }
  .dva-col-analysis { grid-column: auto; min-height: 0; display: flex; flex-direction: column; }
  .dva-library { height: 100%; box-sizing: border-box; }
  .dva-library-list { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column; gap: 4px; scrollbar-width: thin; padding-right: 1px; }
  .dva-library-list .dva-lib-open { flex-direction: column; align-items: stretch; gap: 7px; }
  .dva-library-list .dva-lib-poster { width: 100%; }
  .dva-chat { flex: 1; max-height: none; min-height: 240px; }
  .dva-preview-stage { max-height: 220px; }
}
@container (min-width: 1320px) {
  .dva-preview-stage { max-height: 260px; }
}
@container (max-width: 719px) {
  .dva-title { font-size: 17px; }
  .dva-subtitle { white-space: normal; }
  .dva-header-actions { width: 100%; justify-content: flex-start; }
  .dva-header-actions .dva-btn-primary { flex: 1; }
  .dva-chips { order: 3; }
  .dva-tabs { flex-wrap: wrap; }
  .dva-tab { flex: 1 1 30%; }
  .dva-dialog { max-height: calc(100vh - 24px); }
  .dva-dialog-head { padding: 14px 14px 10px; }
  .dva-dialog-body { padding: 12px 14px; }
  .dva-dialog-foot { padding: 10px 14px; }
  .dva-overlay { padding: 12px; }
}
@container (max-width: 560px) {
  .dva-subtitle { display: none; }
  .dva-player-controls { gap: 4px; padding: 7px 8px; }
  .dva-play-btn { width: 34px; }
  .dva-timecode { font-size: 11px; }
  .dva-range-row { gap: 4px; }
  .dva-jump-input { width: 70px; }
  .dva-empty-hero { padding: 20px 12px; }
  .dva-empty-grid { grid-template-columns: minmax(0, 1fr); }
  .dva-overlay-foot-note { flex-basis: 100%; }
}
`
    // ---------------------------------------------------------------- helpers --

    function translate(dict, key, params) {
      let text = dict[key] ?? key
      if (params && typeof text === 'string') {
        for (const name of Object.keys(params)) text = text.split('{' + name + '}').join(String(params[name]))
      }
      return text
    }

    function clamp(value, min, max) {
      return Math.min(max, Math.max(min, value))
    }

    function finiteNumber(value) {
      const number = Number(value)
      return Number.isFinite(number) ? number : null
    }

    function formatDuration(seconds) {
      const value = finiteNumber(seconds)
      if (value === null || value < 0) return '0:00'
      const total = Math.floor(value)
      const hours = Math.floor(total / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      const rest = total % 60
      if (hours > 0) return hours + ':' + String(minutes).padStart(2, '0') + ':' + String(rest).padStart(2, '0')
      return minutes + ':' + String(rest).padStart(2, '0')
    }

    function formatSeconds(seconds) {
      const value = finiteNumber(seconds)
      if (value === null || value < 0) return '0.0'
      return value.toFixed(1)
    }

    function formatBytes(bytes) {
      const value = finiteNumber(bytes)
      if (value === null || value < 0) return '—'
      if (value < 1024) return Math.round(value) + ' B'
      const units = ['KB', 'MB', 'GB', 'TB']
      let size = value / 1024
      let index = 0
      while (size >= 1024 && index < units.length - 1) {
        size /= 1024
        index += 1
      }
      const digits = size >= 100 ? 0 : size >= 10 ? 1 : 2
      return size.toFixed(digits) + ' ' + units[index]
    }

    function formatPercent(value) {
      const number = finiteNumber(value)
      if (number === null) return 0
      return clamp(Math.round(number), 0, 100)
    }

    function isReady(video) {
      return !!video && video.status === 'ready'
    }

    function isActiveStatus(status) {
      return ACTIVE_STATUSES.indexOf(status) !== -1
    }

    function statusKey(status) {
      return STATUS_KEYS[status] || 'status.unknown'
    }

    function statusTone(status) {
      if (status === 'ready') return 'success'
      if (status === 'failed') return 'error'
      if (status === 'canceled') return 'idle'
      if (isActiveStatus(status)) return 'active'
      return 'idle'
    }

    function videoTitle(video, t) {
      return video && typeof video.title === 'string' && video.title.length > 0 ? video.title : t('common.untitled')
    }

    function videoMetaParts(video, t) {
      if (!video) return []
      const parts = []
      const duration = finiteNumber(video.durationSec)
      if (duration !== null && duration > 0) parts.push(formatDuration(duration))
      const width = finiteNumber(video.width)
      const height = finiteNumber(video.height)
      if (width !== null && height !== null && width > 0 && height > 0) {
        parts.push(t('meta.size', { width: Math.round(width), height: Math.round(height) }))
      }
      const fps = finiteNumber(video.fps)
      if (fps !== null && fps > 0) parts.push(t('meta.fps', { fps: Math.round(fps * 100) / 100 }))
      return parts
    }

    function videoMetaLine(video, t) {
      const parts = videoMetaParts(video, t)
      return parts.length > 0 ? parts.join(' · ') : ''
    }

    function sourceLabel(video, t) {
      if (!video) return ''
      const key = SOURCE_KEYS[video.sourceKind]
      return key ? t(key) : ''
    }

    function frameUrl(videoId, frame, width) {
      return API + '/frame?id=' + encodeURIComponent(String(videoId))
        + '&frame=' + encodeURIComponent(String(frame))
        + '&width=' + encodeURIComponent(String(width))
    }

    function timeFrameUrl(videoId, time, width) {
      return API + '/frame?id=' + encodeURIComponent(String(videoId))
        + '&t=' + encodeURIComponent(String(time))
        + '&width=' + encodeURIComponent(String(width))
    }

    function rangeBounds(range, frameCount) {
      if (!range || !Number.isFinite(range.start) || !Number.isFinite(range.end)) return null
      const max = Math.max(0, frameCount - 1)
      const start = clamp(Math.trunc(range.start), 0, max)
      const end = clamp(Math.trunc(range.end), 0, max)
      return start <= end ? { start, end } : { start: end, end: start }
    }

    function rangeSeconds(bounds, fps) {
      if (!bounds || !(fps > 0)) return 0
      return (bounds.end - bounds.start + 1) / fps
    }

    function rangeFrameCount(bounds) {
      return bounds ? bounds.end - bounds.start + 1 : 0
    }

    async function readJson(response) {
      try {
        return await response.json()
      } catch {
        return null
      }
    }

    function makeApiError(payload, status) {
      const info = payload && typeof payload === 'object' && payload.error && typeof payload.error === 'object' ? payload.error : null
      const message = info && typeof info.message === 'string' ? info.message : ''
      const code = info && typeof info.code === 'string'
        ? info.code
        : status === 401 ? 'unauthorized' : 'http-' + status
      const error = new Error(message || 'HTTP ' + status)
      error.code = code
      error.status = status
      return error
    }

    function attachNetworkCode(error) {
      const target = error instanceof Error ? error : new Error(String(error || 'network error'))
      if (typeof target.code !== 'string') target.code = 'network'
      if (typeof target.status !== 'number') target.status = 0
      return target
    }

    async function postAction(action, payload) {
      let response
      try {
        response = await fetch(ACTION_URL, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(Object.assign({ action }, payload || {})),
        })
      } catch (error) {
        throw attachNetworkCode(error)
      }
      const payloadJson = await readJson(response)
      if (!response.ok || payloadJson === null || payloadJson.ok === false) throw makeApiError(payloadJson, response.status)
      return payloadJson
    }

    function errorCodesOf(error) {
      const code = error && typeof error.code === 'string' ? error.code : ''
      return { code, key: ERROR_KEYS[code] || '' }
    }

    function describeError(t, error) {
      const { key } = errorCodesOf(error)
      const primary = key ? t(key) : t('error.generic')
      const raw = error && typeof error.message === 'string' ? error.message.trim() : ''
      const detail = raw.length > 0 && raw !== primary ? raw : ''
      return { primary, detail, text: detail ? t('common.errorDetail', { primary, detail }) : primary }
    }

    function chatAvailability(t, snapshot) {
      const capabilities = snapshot && snapshot.capabilities && typeof snapshot.capabilities === 'object' ? snapshot.capabilities : {}
      const chat = capabilities.chat && typeof capabilities.chat === 'object' ? capabilities.chat : null
      if (chat === null) return { usable: false, primary: t('analysis.chatUnavailable'), detail: '' }
      if (chat.image === false) {
        return { usable: false, primary: t('analysis.imageUnsupported'), detail: typeof chat.error === 'string' ? chat.error : '' }
      }
      if (chat.available === false) {
        return { usable: false, primary: t('analysis.noModel'), detail: typeof chat.error === 'string' ? chat.error : '' }
      }
      if (capabilities.attachments === false) {
        return { usable: false, primary: t('analysis.attachmentsMissing'), detail: '' }
      }
      return { usable: true, primary: '', detail: '' }
    }

    function chatModelLabel(snapshot) {
      const chat = snapshot && snapshot.capabilities && snapshot.capabilities.chat
      if (!chat || typeof chat !== 'object') return ''
      const provider = typeof chat.provider === 'string' ? chat.provider : ''
      const model = typeof chat.model === 'string' ? chat.model : ''
      if (provider.length === 0 && model.length === 0) return ''
      return provider.length > 0 && model.length > 0 ? provider + ' / ' + model : provider || model
    }

    function analyzeRequestBody(video, mode, frameInfo, question, language) {
      const body = {
        videoId: video.id,
        mode,
        question: typeof question === 'string' ? question : '',
        language: language === 'en' ? 'en' : 'zh',
      }
      if (mode === 'range' && frameInfo && frameInfo.range) {
        body.startFrame = frameInfo.range.start
        body.endFrame = frameInfo.range.end
        body.count = RANGE_ANALYSIS_FRAMES
      } else {
        body.frame = frameInfo && Number.isFinite(frameInfo.frame) ? frameInfo.frame : 0
      }
      return body
    }

    function analysisRecordLabel(t, record) {
      if (!record || typeof record !== 'object') return t('analysis.chatTitle')
      if (typeof record.question === 'string' && record.question.trim().length > 0) return record.question
      const frames = Array.isArray(record.frames) ? record.frames : []
      const first = frames.length > 0 && Number.isFinite(frames[0] && frames[0].index) ? frames[0].index : null
      const last = frames.length > 0 && Number.isFinite(frames[frames.length - 1] && frames[frames.length - 1].index) ? frames[frames.length - 1].index : null
      if (record.mode === 'range' && first !== null && last !== null) {
        return t('analysis.userRangeQuestion', { start: first, end: last })
      }
      if (first !== null) return t('analysis.userFrameQuestion', { frame: first })
      return t('analysis.chatTitle')
    }

    function historyMetaFrames(record) {
      const frames = record && Array.isArray(record.frames) ? record.frames : []
      return frames.filter(frame => frame && Number.isFinite(frame.index))
    }

    // ------------------------------------------------------------------ icons --

    function Svg(props) {
      return h('svg', {
        width: props.size || 16,
        height: props.size || 16,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: props.strokeWidth || 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        style: props.style || { display: 'block' },
      }, props.children)
    }

    function IconVideo(props) {
      return h(Svg, props,
        h('rect', { key: 'screen', x: 3, y: 5.5, width: 18, height: 13, rx: 2.6 }),
        h('path', { key: 'play', d: 'M10.2 9.4c0-.5.5-.8 1-.5l3.6 2.1c.4.3.4.8 0 1l-3.6 2.1c-.5.3-1 0-1-.5z', fill: 'currentColor', stroke: 'none' }))
    }

    function IconPlay() {
      return h(Svg, null, h('path', { d: 'M8 5.4c0-.6.7-1 1.2-.7l10.2 6.1c.5.3.5 1.1 0 1.4L9.2 18.3c-.5.3-1.2-.1-1.2-.7z', fill: 'currentColor', stroke: 'none' }))
    }

    function IconPause() {
      return h(Svg, null,
        h('rect', { key: 'a', x: 7.5, y: 5.5, width: 3.4, height: 13, rx: 1.1, fill: 'currentColor', stroke: 'none' }),
        h('rect', { key: 'b', x: 13.1, y: 5.5, width: 3.4, height: 13, rx: 1.1, fill: 'currentColor', stroke: 'none' }))
    }

    function IconStepBack() {
      return h(Svg, null,
        h('path', { key: 'bar', d: 'M6 5.5v13' }),
        h('path', { key: 'tri', d: 'M18 5.8c0-.5-.6-.8-1-.5l-8 6.1c-.4.3-.4.9 0 1.2l8 6.1c.4.3 1 0 1-.5z', fill: 'currentColor', stroke: 'none' }))
    }

    function IconStepNext() {
      return h(Svg, null,
        h('path', { key: 'bar', d: 'M18 5.5v13' }),
        h('path', { key: 'tri', d: 'M6 5.8c0-.5.6-.8 1-.5l8 6.1c.4.3.4.9 0 1.2l-8 6.1c-.4.3-1 0-1-.5z', fill: 'currentColor', stroke: 'none' }))
    }

    function IconFullscreen() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9' }),
        h('path', { key: 'b', d: 'M20 9V5.5A1.5 1.5 0 0 0 18.5 4H15' }),
        h('path', { key: 'c', d: 'M4 15v3.5A1.5 1.5 0 0 0 5.5 20H9' }),
        h('path', { key: 'd', d: 'M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15' }))
    }

    function IconExitFullscreen() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M9 4v3.5A1.5 1.5 0 0 1 7.5 9H4' }),
        h('path', { key: 'b', d: 'M15 4v3.5A1.5 1.5 0 0 0 16.5 9H20' }),
        h('path', { key: 'c', d: 'M9 20v-3.5A1.5 1.5 0 0 0 7.5 15H4' }),
        h('path', { key: 'd', d: 'M15 20v-3.5a1.5 1.5 0 0 1 1.5-1.5H20' }))
    }

    function IconSettings() {
      return h(Svg, null,
        h('circle', { key: 'c', cx: 12, cy: 12, r: 3.1 }),
        h('path', { key: 'g', d: 'M12 3.6v2.1M12 18.3v2.1M4.9 7.9l1.8 1.1M17.3 15l1.8 1.1M4.9 16.1l1.8-1.1M17.3 9l1.8-1.1' }))
    }

    function IconRefresh() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M20 12a8 8 0 1 1-2.6-5.9' }),
        h('path', { key: 'b', d: 'M20 4.5V10h-5.4' }))
    }

    function IconPlus() {
      return h(Svg, null, h('path', { d: 'M12 5v14M5 12h14' }))
    }

    function IconTrash() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M4.5 7h15' }),
        h('path', { key: 'b', d: 'M9.5 7V5.4c0-.8.6-1.4 1.4-1.4h2.2c.8 0 1.4.6 1.4 1.4V7' }),
        h('path', { key: 'c', d: 'M6.5 7l.8 11.2c0 .9.8 1.6 1.7 1.6h6c.9 0 1.7-.7 1.7-1.6L17.5 7' }),
        h('path', { key: 'd', d: 'M10.2 10.5v6M13.8 10.5v6' }))
    }

    function IconCopy() {
      return h(Svg, null,
        h('rect', { key: 'a', x: 8.5, y: 8.5, width: 11, height: 11, rx: 2 }),
        h('path', { key: 'b', d: 'M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2' }))
    }

    function IconCheck() {
      return h(Svg, null, h('path', { d: 'M5 12.5l4.2 4.2L19 7' }))
    }

    function IconClose() {
      return h(Svg, null, h('path', { d: 'M6 6l12 12M18 6L6 18' }))
    }

    function IconStop() {
      return h(Svg, null, h('rect', { x: 6.5, y: 6.5, width: 11, height: 11, rx: 2.4, fill: 'currentColor', stroke: 'none' }))
    }

    function IconSend() {
      return h(Svg, null, h('path', { d: 'M12 19V5M6 11l6-6 6 6' }))
    }

    function IconVolume() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M4.5 9.5h3l4-3.2v11.4l-4-3.2h-3z' }),
        h('path', { key: 'b', d: 'M15.5 9a4.2 4.2 0 0 1 0 6M18 6.8a7.8 7.8 0 0 1 0 10.4' }))
    }

    function IconMuted() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M4.5 9.5h3l4-3.2v11.4l-4-3.2h-3z' }),
        h('path', { key: 'b', d: 'M15.5 10l4 4M19.5 10l-4 4' }))
    }

    function IconSparkle() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M12 3.5l1.7 4.3 4.3 1.7-4.3 1.7L12 15.5l-1.7-4.3L6 9.5l4.3-1.7z' }),
        h('path', { key: 'b', d: 'M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z' }))
    }

    function IconFrame() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M8 4H5.5A1.5 1.5 0 0 0 4 5.5V8' }),
        h('path', { key: 'b', d: 'M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8' }),
        h('path', { key: 'c', d: 'M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16' }),
        h('path', { key: 'd', d: 'M16 20h2.5a1.5 1.5 0 0 0 1.5-1.5V16' }),
        h('path', { key: 'e', d: 'M4 12h16' }))
    }

    function IconRange() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M6 5v14M18 5v14' }),
        h('path', { key: 'b', d: 'M9 12h6' }))
    }

    function IconLink() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.4 1.4' }),
        h('path', { key: 'b', d: 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.4-1.4' }))
    }

    function IconFolder() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z' }))
    }

    function IconUpload() {
      return h(Svg, null,
        h('path', { key: 'a', d: 'M12 16V4.5M7.5 9L12 4.5 16.5 9' }),
        h('path', { key: 'b', d: 'M4.5 15.5v2A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5v-2' }))
    }

    function IconAlert() {
      return h(Svg, null,
        h('circle', { key: 'a', cx: 12, cy: 12, r: 8.2 }),
        h('path', { key: 'b', d: 'M12 7.8v5M12 16.2v.2' }))
    }

    function IconFrameSearch() {
      return h(Svg, null,
        h('rect', { key: 'a', x: 3.5, y: 5, width: 13, height: 11, rx: 2 }),
        h('path', { key: 'b', d: 'M9 9.2c0-.4.4-.6.8-.4l3.4 2c.4.2.4.7 0 1l-3.4 2c-.4.2-.8 0-.8-.4z', fill: 'currentColor', stroke: 'none' }),
        h('circle', { key: 'c', cx: 17.4, cy: 17.2, r: 3 }),
        h('path', { key: 'd', d: 'M19.7 19.5l2.3 2.3' }))
    }

    // ------------------------------------------------------------------ atoms --

    function Spinner() {
      return h('span', { className: 'dva-spinner', 'aria-hidden': 'true' })
    }

    function Chip(props) {
      return h('span', { className: 'dva-chip', 'data-tone': props.tone || 'idle', title: props.title || undefined },
        h('span', { className: 'dva-chip-dot', 'aria-hidden': 'true' }),
        h('span', null, props.children))
    }

    function Badge(props) {
      return h('span', { className: 'dva-badge', 'data-tone': props.tone || undefined }, props.children)
    }

    function ProgressBar(props) {
      const value = formatPercent(props.value)
      return h('div', {
        className: 'dva-progress' + (props.className ? ' ' + props.className : ''),
        role: 'progressbar',
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': value,
      }, h('div', { className: 'dva-progress-fill', style: { width: value + '%' } }))
    }

    function IconButton(props) {
      const classes = ['dva-btn', 'dva-btn-icon']
      if (props.variant === 'ghost') classes.push('dva-btn-ghost')
      else if (props.variant === 'subtle') classes.push('dva-btn-subtle')
      if (props.small) classes.push('dva-btn-sm')
      return h('button', {
        type: 'button',
        className: classes.join(' '),
        title: props.title,
        'aria-label': props.label || props.title,
        disabled: !!props.disabled,
        onClick: props.onClick,
      }, props.children)
    }

    function Field(props) {
      return h('div', { className: 'dva-field' },
        props.label !== undefined
          ? h('label', { className: 'dva-field-label', htmlFor: props.id }, props.label)
          : null,
        props.children,
        props.hint ? h('p', { className: 'dva-field-hint' }, props.hint) : null)
    }

    function ToastStack(props) {
      const { toasts, onDismiss, t } = props
      if (!toasts || toasts.length === 0) return null
      return h('div', { className: 'dva-toasts' },
        toasts.map(toast => h('div', { key: toast.id, className: 'dva-toast', 'data-tone': toast.tone, role: 'status' },
          h('span', { className: 'dva-toast-text' }, toast.text),
          h('button', {
            type: 'button',
            className: 'dva-toast-close',
            'aria-label': t('common.dismiss'),
            title: t('common.dismiss'),
            onClick: () => onDismiss(toast.id),
          }, h(IconClose, { size: 12 })))))
    }

    // ------------------------------------------------------------------- hooks --

    function useToasts() {
      const [toasts, setToasts] = useState([])
      const seqRef = useRef(0)
      const timersRef = useRef(new Map())
      useEffect(() => () => {
        for (const timer of timersRef.current.values()) clearTimeout(timer)
        timersRef.current.clear()
      }, [])
      const dismiss = useCallback(id => {
        const timer = timersRef.current.get(id)
        if (timer !== undefined) {
          clearTimeout(timer)
          timersRef.current.delete(id)
        }
        setToasts(prev => prev.filter(toast => toast.id !== id))
      }, [])
      const push = useCallback((tone, text) => {
        if (typeof text !== 'string' || text.length === 0) return
        seqRef.current += 1
        const id = seqRef.current
        setToasts(prev => prev.concat([{ id, tone: tone || 'success', text }]).slice(-3))
        const timer = setTimeout(() => {
          timersRef.current.delete(id)
          setToasts(prev => prev.filter(toast => toast.id !== id))
        }, TOAST_MS)
        timersRef.current.set(id, timer)
      }, [])
      return { toasts, push, dismiss }
    }

    function useWorkspaceState() {
      const [snapshot, setSnapshot] = useState(null)
      const [status, setStatus] = useState('loading')
      const [loadError, setLoadError] = useState(null)
      const [stale, setStale] = useState(false)
      const [refreshing, setRefreshing] = useState(false)
      const [unauthorized, setUnauthorized] = useState(false)
      const snapshotRef = useRef(null)
      const aliveRef = useRef(true)
      const inFlightRef = useRef(false)
      const abortRef = useRef(null)
      const timerRef = useRef(null)
      const fastRef = useRef(false)
      const tickRef = useRef(null)

      const schedule = useCallback(ms => {
        if (!aliveRef.current) return
        if (timerRef.current !== null) {
          clearTimeout(timerRef.current)
          timerRef.current = null
        }
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          const tick = tickRef.current
          if (typeof tick === 'function') tick()
        }, Math.max(150, Math.round(Number(ms) || POLL_IDLE_MS)))
      }, [])

      const nextDelay = useCallback(() => {
        const current = snapshotRef.current
        const videos = current && Array.isArray(current.videos) ? current.videos : []
        const jobs = current && Array.isArray(current.jobs) ? current.jobs : []
        const active = fastRef.current
          || videos.some(video => video && isActiveStatus(video.status))
          || jobs.some(job => job && (job.status === 'queued' || job.status === 'running'))
        return active ? POLL_ACTIVE_MS : POLL_IDLE_MS
      }, [])

      const load = useCallback(async options => {
        const manual = !!(options && options.manual)
        if (!aliveRef.current || inFlightRef.current) return null
        inFlightRef.current = true
        if (manual) setRefreshing(true)
        let controller = null
        if (typeof AbortController === 'function') {
          controller = new AbortController()
          abortRef.current = controller
        }
        try {
          const response = await fetch(STATE_URL, {
            credentials: 'same-origin',
            cache: 'no-store',
            signal: controller ? controller.signal : undefined,
          })
          if (!aliveRef.current) return null
          if (response.status === 401) {
            setUnauthorized(true)
            setStatus('ready')
            return null
          }
          const payload = await readJson(response)
          if (!response.ok || payload === null || payload.ok === false) throw makeApiError(payload, response.status)
          const next = payload.snapshot && typeof payload.snapshot === 'object' ? payload.snapshot : null
          if (!aliveRef.current) return null
          snapshotRef.current = next
          setSnapshot(next)
          setStatus('ready')
          setLoadError(null)
          setStale(false)
          setUnauthorized(false)
          return next
        } catch (error) {
          if (!aliveRef.current) return null
          if (error && error.name === 'AbortError') return null
          if (error && error.status === 401) {
            setUnauthorized(true)
            setStatus('ready')
            return null
          }
          if (snapshotRef.current !== null) setStale(true)
          else {
            setStatus('error')
            setLoadError(error instanceof Error ? error : attachNetworkCode(error))
          }
          return null
        } finally {
          inFlightRef.current = false
          abortRef.current = null
          if (aliveRef.current) {
            if (manual) setRefreshing(false)
            schedule(nextDelay())
          }
        }
      }, [nextDelay, schedule])

      tickRef.current = () => {
        if (!aliveRef.current) return
        if (typeof document !== 'undefined' && document.hidden) {
          schedule(2000)
          return
        }
        void load()
      }

      useEffect(() => {
        aliveRef.current = true
        void load()
        return () => {
          aliveRef.current = false
          inFlightRef.current = false
          if (timerRef.current !== null) {
            clearTimeout(timerRef.current)
            timerRef.current = null
          }
          if (abortRef.current !== null) {
            try {
              abortRef.current.abort()
            } catch {
              // ignore
            }
            abortRef.current = null
          }
        }
      }, [load])

      const refresh = useCallback(() => {
        if (inFlightRef.current) return
        void load({ manual: true })
      }, [load])

      const applySnapshot = useCallback(next => {
        if (!aliveRef.current || !next || typeof next !== 'object') return
        snapshotRef.current = next
        setSnapshot(next)
        setStale(false)
      }, [])

      const setActivity = useCallback(active => {
        fastRef.current = !!active
        schedule(active ? 260 : nextDelay())
      }, [schedule, nextDelay])

      const wake = useCallback(() => {
        schedule(180)
      }, [schedule])

      return {
        snapshot,
        status,
        loadError,
        stale,
        refreshing,
        unauthorized,
        refresh,
        applySnapshot,
        setActivity,
        wake,
        setUnauthorized,
      }
    }

    function useVideoPlayback(video) {
      const videoRef = useRef(null)
      const [currentTime, setCurrentTime] = useState(0)
      const [playing, setPlaying] = useState(false)
      const [rate, setRateState] = useState(1)
      const [muted, setMuted] = useState(false)
      const [videoError, setVideoError] = useState(false)
      const [mediaReady, setMediaReady] = useState(false)
      const [elementDuration, setElementDuration] = useState(0)
      const [reloadToken, setReloadToken] = useState(0)
      const currentTimeRef = useRef(0)
      const rateRef = useRef(1)
      const mutedRef = useRef(false)
      currentTimeRef.current = currentTime
      rateRef.current = rate
      mutedRef.current = muted

      const fps = video && finiteNumber(video.fps) > 0 ? Number(video.fps) : 0
      const frameCount = video && finiteNumber(video.frameCount) > 0 ? Math.trunc(Number(video.frameCount)) : 0
      const hostDuration = video && finiteNumber(video.durationSec) > 0 ? Number(video.durationSec) : 0
      const duration = hostDuration > 0 ? hostDuration : elementDuration
      const currentFrame = fps > 0 && frameCount > 0
        ? clamp(Math.floor(currentTime * fps + 0.0001), 0, frameCount - 1)
        : 0

      const setCurrentTimeBoth = useCallback(seconds => {
        const next = Number.isFinite(seconds) ? Math.max(0, seconds) : 0
        currentTimeRef.current = next
        setCurrentTime(next)
      }, [])

      const seekToSeconds = useCallback(seconds => {
        const element = videoRef.current
        const max = duration > 0 ? duration : element && Number.isFinite(element.duration) ? element.duration : 0
        const target = clamp(Number.isFinite(seconds) ? seconds : 0, 0, Math.max(0, max - 0.0005))
        if (element) {
          try {
            element.currentTime = target
          } catch {
            // media may not be seekable yet
          }
        }
        setCurrentTimeBoth(target)
      }, [duration, setCurrentTimeBoth])

      const seekToFrame = useCallback(frame => {
        if (fps <= 0 || frameCount <= 0) return
        const target = clamp(Math.trunc(Number(frame) || 0), 0, frameCount - 1)
        seekToSeconds((target + 0.5) / fps)
      }, [fps, frameCount, seekToSeconds])

      const seekBy = useCallback(seconds => {
        const element = videoRef.current
        if (element && !element.paused) element.pause()
        seekToSeconds(currentTimeRef.current + seconds)
      }, [seekToSeconds])

      const stepFrame = useCallback(delta => {
        const element = videoRef.current
        if (element && !element.paused) element.pause()
        const base = fps > 0 ? Math.floor(currentTimeRef.current * fps + 0.0001) : 0
        seekToFrame(base + delta)
      }, [fps, seekToFrame])

      const togglePlay = useCallback(() => {
        const element = videoRef.current
        if (!element) return
        if (element.paused) {
          const result = element.play()
          if (result && typeof result.catch === 'function') result.catch(() => {})
        } else {
          element.pause()
        }
      }, [])

      const setRate = useCallback(next => {
        const value = clamp(Number(next) || 1, 0.25, 2)
        setRateState(value)
        const element = videoRef.current
        if (element) element.playbackRate = value
      }, [])

      const toggleMute = useCallback(() => {
        setMuted(prev => {
          const next = !prev
          const element = videoRef.current
          if (element) element.muted = next
          return next
        })
      }, [])

      const retry = useCallback(() => {
        setVideoError(false)
        setMediaReady(false)
        setElementDuration(0)
        setCurrentTimeBoth(0)
        setReloadToken(token => token + 1)
      }, [setCurrentTimeBoth])

      const onLoadedMetadata = useCallback(() => {
        const element = videoRef.current
        if (!element) return
        setMediaReady(true)
        setElementDuration(Number.isFinite(element.duration) ? element.duration : 0)
        element.playbackRate = rateRef.current
        element.muted = mutedRef.current
        setCurrentTimeBoth(element.currentTime || 0)
      }, [setCurrentTimeBoth])

      const onTimeUpdate = useCallback(() => {
        const element = videoRef.current
        if (element) setCurrentTimeBoth(element.currentTime || 0)
      }, [setCurrentTimeBoth])

      const onPlay = useCallback(() => setPlaying(true), [])
      const onPause = useCallback(() => setPlaying(false), [])
      const onEnded = useCallback(() => setPlaying(false), [])
      const onError = useCallback(() => {
        setPlaying(false)
        setVideoError(true)
      }, [])

      const ready = isReady(video)

      useEffect(() => {
        const element = videoRef.current
        if (!element || !ready) return undefined
        let alive = true
        let frameRequest = null
        let interval = null
        const sync = () => {
          if (!alive) return
          setCurrentTimeBoth(element.currentTime || 0)
        }
        if (playing) {
          if (typeof element.requestVideoFrameCallback === 'function') {
            const onFrame = () => {
              if (!alive) return
              sync()
              frameRequest = element.requestVideoFrameCallback(onFrame)
            }
            frameRequest = element.requestVideoFrameCallback(onFrame)
          } else {
            interval = setInterval(sync, 100)
          }
        }
        return () => {
          alive = false
          if (frameRequest !== null && typeof element.cancelVideoFrameCallback === 'function') {
            try {
              element.cancelVideoFrameCallback(frameRequest)
            } catch {
              // ignore
            }
          }
          if (interval !== null) clearInterval(interval)
        }
      }, [playing, reloadToken, ready, setCurrentTimeBoth])

      return {
        videoRef,
        currentTime,
        currentFrame,
        playing,
        rate,
        muted,
        duration,
        fps,
        frameCount,
        videoError,
        mediaReady,
        reloadToken,
        togglePlay,
        seekToFrame,
        seekBy,
        stepFrame,
        setRate,
        toggleMute,
        retry,
        handlers: { onLoadedMetadata, onTimeUpdate, onPlay, onPause, onEnded, onError },
      }
    }

    function usePreviewFrame(frame, playing) {
      const [previewFrame, setPreviewFrame] = useState(frame)
      const frameRef = useRef(frame)
      frameRef.current = frame
      useEffect(() => {
        if (playing) return undefined
        const timer = setTimeout(() => setPreviewFrame(frameRef.current), 80)
        return () => clearTimeout(timer)
      }, [frame, playing])
      useEffect(() => {
        if (!playing) return undefined
        const timer = setInterval(() => setPreviewFrame(frameRef.current), 700)
        return () => clearInterval(timer)
      }, [playing])
      return previewFrame
    }

    // ------------------------------------------------------------------ atoms --

    function Dialog(props) {
      const { t, title, subtitle, busy, onClose, children, footer, size, dialogId } = props
      const dialogRef = useRef(null)
      const restoreRef = useRef(null)
      const latestRef = useRef({ busy, onClose })
      latestRef.current = { busy, onClose }
      const titleId = 'dva-dialog-title-' + (dialogId || 'default')

      useEffect(() => {
        restoreRef.current = typeof document !== 'undefined' ? document.activeElement : null
        const node = dialogRef.current
        if (node) {
          const auto = node.querySelector('[data-autofocus="true"]')
          const fallback = node.querySelector('input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])')
          const target = auto || fallback
          if (target && typeof target.focus === 'function') {
            try {
              target.focus({ preventScroll: true })
            } catch {
              // ignore
            }
          }
        }
        return () => {
          const previous = restoreRef.current
          restoreRef.current = null
          if (previous && typeof previous.focus === 'function') {
            try {
              previous.focus({ preventScroll: true })
            } catch {
              // trigger is gone
            }
          }
        }
      }, [])

      useEffect(() => {
        function onKeyDown(event) {
          const latest = latestRef.current
          if (event.key === 'Escape') {
            if (!latest.busy) {
              event.preventDefault()
              latest.onClose()
            }
            return
          }
          if (event.key !== 'Tab') return
          const node = dialogRef.current
          if (!node || typeof document === 'undefined') return
          const nodes = Array.prototype.slice.call(node.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          )).filter(element => element.getAttribute('tabindex') !== '-1'
            && (element.offsetParent !== null || element === document.activeElement))
          if (nodes.length === 0) return
          const first = nodes[0]
          const last = nodes[nodes.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
      }, [])

      function onMouseDown(event) {
        if (event.target === event.currentTarget && !latestRef.current.busy) latestRef.current.onClose()
      }

      return h('div', { className: 'dva-overlay', onMouseDown },
        h('div', {
          className: 'dva-dialog',
          'data-size': size === 'wide' ? 'wide' : undefined,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': titleId,
          ref: dialogRef,
        },
          h('div', { className: 'dva-dialog-head' },
            h('div', { className: 'dva-dialog-titles' },
              h('h2', { className: 'dva-dialog-title', id: titleId }, title),
              subtitle ? h('p', { className: 'dva-dialog-sub' }, subtitle) : null),
            h('button', {
              type: 'button',
              className: 'dva-btn dva-btn-ghost dva-btn-icon',
              disabled: !!busy,
              'aria-label': t('common.close'),
              title: t('common.close'),
              onClick: () => { if (!latestRef.current.busy) latestRef.current.onClose() },
            }, h(IconClose))),
          h('div', { className: 'dva-dialog-body' }, children),
          footer ? h('div', { className: 'dva-dialog-foot' }, footer) : null))
    }

    function Switch(props) {
      return h('button', {
        type: 'button',
        className: 'dva-switch',
        role: 'switch',
        'aria-checked': props.checked ? 'true' : 'false',
        'aria-label': props.label,
        title: props.label,
        disabled: !!props.disabled,
        onClick: () => { if (!props.disabled && typeof props.onChange === 'function') props.onChange(!props.checked) },
      }, h('span', { className: 'dva-switch-knob', 'aria-hidden': 'true' }))
    }

    function isHttpUrl(value) {
      const text = String(value || '').trim()
      if (!/^https?:\/\//i.test(text)) return false
      try {
        const parsed = new URL(text)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      } catch {
        return false
      }
    }

    function isAbsolutePath(value) {
      const text = String(value || '').trim()
      return /^([A-Za-z]:[\\/]|\\\\|\/)/.test(text) && text.length > 2
    }

    function UploadProgress(props) {
      const { t, percent } = props
      return h('div', { className: 'dva-upload-progress' },
        h('div', { className: 'dva-upload-progress-label' },
          h('span', null, percent === null ? t('common.working') : t('import.uploading', { percent })),
          h('span', { className: 'dva-mono' }, percent === null ? '' : percent + '%')),
        h(ProgressBar, { value: percent === null ? 0 : percent }))
    }

    // -------------------------------------------------------------- empty state --

    function EmptyState(props) {
      const { t, snapshot, onOpenImport, onQuickImport, quickBusy } = props
      const [url, setUrl] = useState('')
      const [path, setPath] = useState('')
      const [urlError, setUrlError] = useState('')
      const [pathError, setPathError] = useState('')
      const [dragging, setDragging] = useState(false)
      const fileInputRef = useRef(null)

      function pickFile(event) {
        const input = event.target
        const file = input && input.files && input.files[0] ? input.files[0] : null
        if (file) onOpenImport({ tab: 'upload', file })
        if (input) input.value = ''
      }

      function onDrop(event) {
        event.preventDefault()
        setDragging(false)
        const files = event.dataTransfer && event.dataTransfer.files
        if (files && files.length > 0) onOpenImport({ tab: 'upload', file: files[0] })
      }

      function submitUrl(event) {
        event.preventDefault()
        const value = url.trim()
        if (!isHttpUrl(value)) {
          setUrlError(t('empty.invalidUrl'))
          return
        }
        setUrlError('')
        onQuickImport('url', value)
      }

      function submitPath(event) {
        event.preventDefault()
        const value = path.trim()
        if (!isAbsolutePath(value)) {
          setPathError(t('empty.invalidPath'))
          return
        }
        setPathError('')
        onQuickImport('path', value)
      }

      const importingUrl = quickBusy === 'url'
      const importingPath = quickBusy === 'path'
      const anyBusy = !!quickBusy

      return h('div', { className: 'dva-empty' },
        h('div', { className: 'dva-card dva-empty-hero' },
          h('h2', { className: 'dva-empty-title' }, t('empty.title')),
          h('p', { className: 'dva-empty-sub' }, t('empty.subtitle')),
          h('div', {
            className: 'dva-dropzone',
            'data-active': dragging ? 'true' : 'false',
            role: 'button',
            tabIndex: 0,
            'aria-label': t('empty.dropTitle'),
            onClick: () => { if (fileInputRef.current) fileInputRef.current.click() },
            onKeyDown: event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                if (fileInputRef.current) fileInputRef.current.click()
              }
            },
            onDragOver: event => { event.preventDefault(); setDragging(true) },
            onDragEnter: event => { event.preventDefault(); setDragging(true) },
            onDragLeave: () => setDragging(false),
            onDrop,
          },
            h('span', { className: 'dva-dropzone-icon' }, h(IconUpload, { size: 22 })),
            h('span', { className: 'dva-drop-title' }, t('empty.dropTitle')),
            h('span', { className: 'dva-drop-hint' }, t('empty.dropHint')),
            h('span', { className: 'dva-empty-limit' }, t('empty.limit'))),
          h('input', {
            ref: fileInputRef,
            type: 'file',
            accept: 'video/*,.mp4,.mov,.m4v,.webm,.mkv,.avi,.flv,.wmv,.ts,.m2ts,.3gp,.ogv',
            className: 'dva-visually-hidden',
            tabIndex: -1,
            onChange: pickFile,
          })),
        h('div', { className: 'dva-empty-grid' },
          h('form', { className: 'dva-card dva-quick-card', onSubmit: submitUrl },
            h('label', { className: 'dva-quick-label', htmlFor: 'dva-empty-url' }, t('empty.urlLabel')),
            h('div', { className: 'dva-quick-row' },
              h('input', {
                id: 'dva-empty-url',
                className: 'dva-input dva-mono',
                type: 'url',
                value: url,
                placeholder: t('empty.urlPlaceholder'),
                spellCheck: false,
                autoComplete: 'off',
                disabled: anyBusy,
                onChange: event => { setUrl(event.target.value); if (urlError) setUrlError('') },
              }),
              h('button', {
                className: 'dva-btn dva-btn-primary',
                type: 'submit',
                disabled: anyBusy || url.trim().length === 0,
              }, importingUrl ? h(Spinner) : h(IconLink), importingUrl ? t('empty.importing') : t('empty.urlAction'))),
            urlError ? h('p', { className: 'dva-inline-error', role: 'alert' }, urlError) : null,
            h('p', { className: 'dva-field-hint' }, t('import.urlHint'))),
          h('form', { className: 'dva-card dva-quick-card', onSubmit: submitPath },
            h('label', { className: 'dva-quick-label', htmlFor: 'dva-empty-path' }, t('empty.pathLabel')),
            h('div', { className: 'dva-quick-row' },
              h('input', {
                id: 'dva-empty-path',
                className: 'dva-input dva-mono',
                type: 'text',
                value: path,
                placeholder: t('empty.pathPlaceholder'),
                spellCheck: false,
                autoComplete: 'off',
                disabled: anyBusy,
                onChange: event => { setPath(event.target.value); if (pathError) setPathError('') },
              }),
              h('button', {
                className: 'dva-btn dva-btn-primary',
                type: 'submit',
                disabled: anyBusy || path.trim().length === 0,
              }, importingPath ? h(Spinner) : h(IconFolder), importingPath ? t('empty.importing') : t('empty.pathAction'))),
            pathError ? h('p', { className: 'dva-inline-error', role: 'alert' }, pathError) : null,
            h('p', { className: 'dva-field-hint' }, t('import.pathHint')))),
        h('ul', { className: 'dva-feature-list' },
          h('li', { className: 'dva-feature' }, h('span', { className: 'dva-feature-icon' }, h(IconFrame, { size: 15 })), h('span', null, t('empty.feature.timeline'))),
          h('li', { className: 'dva-feature' }, h('span', { className: 'dva-feature-icon' }, h(IconRange, { size: 15 })), h('span', null, t('empty.feature.range'))),
          h('li', { className: 'dva-feature' }, h('span', { className: 'dva-feature-icon' }, h(IconSparkle, { size: 15 })), h('span', null, t('empty.feature.agent')))))
    }

    // ------------------------------------------------------------ import dialog --

    function ImportDialog(props) {
      const { t, snapshot, initial, onClose, onImported, notify, onUnauthorized } = props
      const start = initial && typeof initial === 'object' ? initial : {}
      const [tab, setTab] = useState(start.tab === 'url' || start.tab === 'path' ? start.tab : 'upload')
      const [file, setFile] = useState(start.file || null)
      const [url, setUrl] = useState(typeof start.url === 'string' ? start.url : '')
      const [path, setPath] = useState(typeof start.path === 'string' ? start.path : '')
      const [title, setTitle] = useState('')
      const [busy, setBusy] = useState(null)
      const [percent, setPercent] = useState(null)
      const [error, setError] = useState(null)
      const [dragging, setDragging] = useState(false)
      const fileInputRef = useRef(null)
      const xhrRef = useRef(null)
      const aliveRef = useRef(true)

      useEffect(() => () => {
        aliveRef.current = false
        const xhr = xhrRef.current
        xhrRef.current = null
        if (xhr && xhr.readyState !== 4) {
          try {
            xhr.abort()
          } catch {
            // ignore
          }
        }
      }, [])

      const uploadLimit = snapshot && snapshot.limits && finiteNumber(snapshot.limits.maxUploadBytes) !== null
        ? Number(snapshot.limits.maxUploadBytes)
        : snapshot && snapshot.settings && finiteNumber(snapshot.settings.maxUploadBytes) !== null
          ? Number(snapshot.settings.maxUploadBytes)
          : null

      function resetError() {
        if (error) setError(null)
      }

      function chooseFile(event) {
        const input = event.target
        const next = input && input.files && input.files[0] ? input.files[0] : null
        if (next) {
          setFile(next)
          resetError()
        }
        if (input) input.value = ''
      }

      function onDrop(event) {
        event.preventDefault()
        setDragging(false)
        if (busy) return
        const files = event.dataTransfer && event.dataTransfer.files
        if (files && files.length > 0) {
          setFile(files[0])
          resetError()
        }
      }

      function startUpload() {
        if (!file) {
          setError({ text: t('import.noFile') })
          return
        }
        if (uploadLimit !== null && file.size > uploadLimit) {
          setError({ text: t('import.fileTooLarge', { limit: formatBytes(uploadLimit) }) })
          return
        }
        setError(null)
        setBusy('upload')
        setPercent(0)
        const trimmedTitle = title.trim()
        let requestUrl = UPLOAD_URL + '?name=' + encodeURIComponent(file.name || 'video')
        if (trimmedTitle.length > 0) requestUrl += '&title=' + encodeURIComponent(trimmedTitle)
        let xhr
        try {
          xhr = new XMLHttpRequest()
        } catch (cause) {
          setBusy(null)
          setError(describeError(t, attachNetworkCode(cause)))
          return
        }
        xhrRef.current = xhr
        xhr.open('POST', requestUrl, true)
        if (trimmedTitle.length > 0 && /^[\x20-\x7E]*$/.test(trimmedTitle)) {
          try {
            xhr.setRequestHeader('x-video-title', trimmedTitle)
          } catch {
            // non-critical header
          }
        }
        xhr.upload.onprogress = event => {
          if (!aliveRef.current) return
          if (event && event.lengthComputable && event.total > 0) {
            setPercent(clamp(Math.round((event.loaded / event.total) * 100), 0, 100))
          } else {
            setPercent(null)
          }
        }
        xhr.onload = () => {
          if (!aliveRef.current) return
          xhrRef.current = null
          let payload = null
          try {
            payload = JSON.parse(xhr.responseText)
          } catch {
            payload = null
          }
          if (xhr.status === 401) {
            onUnauthorized()
            setBusy(null)
            setError({ text: t('auth.body') })
            return
          }
          if (xhr.status < 200 || xhr.status >= 300 || payload === null || payload.ok === false) {
            setBusy(null)
            setPercent(null)
            setError(describeError(t, makeApiError(payload, xhr.status)))
            return
          }
          setPercent(100)
          setBusy(null)
          onImported(payload)
        }
        xhr.onerror = () => {
          if (!aliveRef.current) return
          xhrRef.current = null
          setBusy(null)
          setPercent(null)
          setError(describeError(t, attachNetworkCode(new Error(t('import.uploadFailed')))))
        }
        xhr.onabort = () => {
          if (!aliveRef.current) return
          xhrRef.current = null
          setBusy(null)
          setPercent(null)
          notify('warn', t('import.uploadCanceled'))
        }
        try {
          xhr.send(file)
        } catch (cause) {
          xhrRef.current = null
          setBusy(null)
          setPercent(null)
          setError(describeError(t, attachNetworkCode(cause)))
        }
      }

      async function submitShare() {
        if (tab === 'upload') {
          startUpload()
          return
        }
        if (tab === 'url') {
          const value = url.trim()
          if (!isHttpUrl(value)) {
            setError({ text: t('import.invalidUrl') })
            return
          }
          setError(null)
          setBusy('import')
          try {
            const payload = await postAction('import_url', { url: value, title: title.trim() || undefined })
            if (!aliveRef.current) return
            onImported(payload)
          } catch (cause) {
            if (!aliveRef.current) return
            if (cause && cause.status === 401) onUnauthorized()
            setError(describeError(t, cause))
          } finally {
            if (aliveRef.current) setBusy(null)
          }
          return
        }
        const value = path.trim()
        if (!isAbsolutePath(value)) {
          setError({ text: t('import.invalidPath') })
          return
        }
        setError(null)
        setBusy('import')
        try {
          const payload = await postAction('import_path', { path: value, title: title.trim() || undefined })
          if (!aliveRef.current) return
          onImported(payload)
        } catch (cause) {
          if (!aliveRef.current) return
          if (cause && cause.status === 401) onUnauthorized()
          setError(describeError(t, cause))
        } finally {
          if (aliveRef.current) setBusy(null)
        }
      }

      function cancelUpload() {
        const xhr = xhrRef.current
        xhrRef.current = null
        if (xhr && xhr.readyState !== 4) {
          try {
            xhr.abort()
          } catch {
            // ignore
          }
        }
        if (aliveRef.current) {
          setBusy(null)
          setPercent(null)
        }
      }

      const ffmpegOk = !(snapshot && snapshot.capabilities && snapshot.capabilities.ffmpeg && snapshot.capabilities.ffmpeg.ok === false)
      const uploading = busy === 'upload'
      const importing = busy === 'import'
      const dialogBusy = uploading || importing
      const submitDisabled = dialogBusy || (tab === 'upload' ? !file : tab === 'url' ? url.trim().length === 0 : path.trim().length === 0)

      const footer = uploading
        ? h(React.Fragment, null,
          h('span', { className: 'dva-overlay-foot-note' }, t('import.durationNote')),
          h('button', {
            type: 'button',
            className: 'dva-btn dva-btn-danger',
            onClick: cancelUpload,
          }, h(IconStop, { size: 14 }), t('import.cancelUpload')))
        : h(React.Fragment, null,
          h('span', { className: 'dva-overlay-foot-note' }, t('import.durationNote')),
          h('button', {
            type: 'button',
            className: 'dva-btn',
            disabled: importing,
            onClick: onClose,
          }, t('common.cancel')),
          h('button', {
            type: 'button',
            className: 'dva-btn dva-btn-primary',
            disabled: submitDisabled,
            onClick: submitShare,
          }, importing ? h(Spinner) : h(IconPlus, { size: 14 }), importing ? t('import.submitting') : t('import.submit')))

      const tabs = [
        { id: 'upload', label: t('import.tab.upload') },
        { id: 'url', label: t('import.tab.url') },
        { id: 'path', label: t('import.tab.path') },
      ]

      return h(Dialog, {
        t,
        dialogId: 'import',
        title: t('import.title'),
        busy: dialogBusy,
        onClose,
        footer,
      },
        h('div', { className: 'dva-tabs', role: 'tablist', 'aria-label': t('import.title') },
          tabs.map(item => h('button', {
            key: item.id,
            type: 'button',
            className: 'dva-tab',
            role: 'tab',
            'aria-selected': tab === item.id ? 'true' : 'false',
            disabled: dialogBusy,
            onClick: () => { setTab(item.id); setError(null) },
          }, item.label))),
        error ? h('div', { className: 'dva-dialog-error', role: 'alert' }, error.text) : null,
        tab === 'upload'
          ? h('div', { className: 'dva-tabpanel' },
            file
              ? h('div', { className: 'dva-file-card' },
                h('span', { className: 'dva-file-icon' }, h(IconVideo, { size: 18 })),
                h('div', { className: 'dva-file-info' },
                  h('span', { className: 'dva-file-name', title: file.name }, file.name),
                  h('span', { className: 'dva-file-meta' }, t('import.fileMeta', {
                    size: formatBytes(file.size),
                    type: file.type || t('common.unknown'),
                  }))),
                h('button', {
                  type: 'button',
                  className: 'dva-btn dva-btn-sm',
                  disabled: dialogBusy,
                  onClick: () => { if (fileInputRef.current) fileInputRef.current.click() },
                }, t('import.change')))
              : h('div', {
                className: 'dva-dropzone-mini',
                'data-active': dragging ? 'true' : 'false',
                role: 'button',
                tabIndex: 0,
                'data-autofocus': 'true',
                'aria-label': t('import.dropTitle'),
                onClick: () => { if (!dialogBusy && fileInputRef.current) fileInputRef.current.click() },
                onKeyDown: event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    if (fileInputRef.current) fileInputRef.current.click()
                  }
                },
                onDragOver: event => { event.preventDefault(); setDragging(true) },
                onDragEnter: event => { event.preventDefault(); setDragging(true) },
                onDragLeave: () => setDragging(false),
                onDrop,
              },
                h('span', { className: 'dva-dropzone-icon' }, h(IconUpload, { size: 20 })),
                h('span', { className: 'dva-drop-title' }, t('import.dropTitle')),
                h('span', { className: 'dva-drop-hint' }, t('import.dropHint')),
                h('span', { className: 'dva-btn dva-btn-subtle dva-btn-sm' }, t('import.pick'))),
            h('input', {
              ref: fileInputRef,
              type: 'file',
              accept: 'video/*,.mp4,.mov,.m4v,.webm,.mkv,.avi,.flv,.wmv,.ts,.m2ts,.3gp,.ogv',
              className: 'dva-visually-hidden',
              tabIndex: -1,
              onChange: chooseFile,
            }),
            uploading ? h(UploadProgress, { t, percent }) : null,
            h('p', { className: 'dva-field-hint' }, t('import.hint')))
          : tab === 'url'
            ? h('div', { className: 'dva-tabpanel' },
              h(Field, {
                id: 'dva-import-url',
                label: t('empty.urlLabel'),
                hint: t('import.urlHint'),
              }, h('input', {
                id: 'dva-import-url',
                className: 'dva-input dva-mono',
                type: 'url',
                value: url,
                placeholder: t('empty.urlPlaceholder'),
                spellCheck: false,
                autoComplete: 'off',
                disabled: dialogBusy,
                'data-autofocus': 'true',
                onChange: event => { setUrl(event.target.value); resetError() },
              })))
            : h('div', { className: 'dva-tabpanel' },
              h(Field, {
                id: 'dva-import-path',
                label: t('empty.pathLabel'),
                hint: t('import.pathHint'),
              }, h('input', {
                id: 'dva-import-path',
                className: 'dva-input dva-mono',
                type: 'text',
                value: path,
                placeholder: t('empty.pathPlaceholder'),
                spellCheck: false,
                autoComplete: 'off',
                disabled: dialogBusy,
                'data-autofocus': 'true',
                onChange: event => { setPath(event.target.value); resetError() },
              }))),
        h(Field, { id: 'dva-import-title', label: t('import.titleLabel') },
          h('input', {
            id: 'dva-import-title',
            className: 'dva-input',
            type: 'text',
            value: title,
            placeholder: t('import.titlePlaceholder'),
            autoComplete: 'off',
            disabled: dialogBusy,
            onChange: event => setTitle(event.target.value),
          })),
        !ffmpegOk ? h('p', { className: 'dva-inline-error' }, t('import.ffmpegWarn')) : null)
    }

    // ---------------------------------------------------------- settings dialog --

    const PRESET_VALUES = ['ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium', 'slow', 'slower']

    function SettingsDialog(props) {
      const { t, snapshot, onClose, onUnauthorized, applySnapshot, notify } = props
      const settings = snapshot && snapshot.settings && typeof snapshot.settings === 'object' ? snapshot.settings : {}
      const capabilities = snapshot && snapshot.capabilities && typeof snapshot.capabilities === 'object' ? snapshot.capabilities : {}
      const ffmpeg = capabilities.ffmpeg && typeof capabilities.ffmpeg === 'object' ? capabilities.ffmpeg : null
      const ffprobe = capabilities.ffprobe && typeof capabilities.ffprobe === 'object' ? capabilities.ffprobe : null
      const chat = capabilities.chat && typeof capabilities.chat === 'object' ? capabilities.chat : null
      const storage = snapshot && snapshot.storage && typeof snapshot.storage === 'object' ? snapshot.storage : {}
      const limits = snapshot && snapshot.limits && typeof snapshot.limits === 'object' ? snapshot.limits : {}

      const [form, setForm] = useState({
        ffmpegPath: typeof settings.ffmpegPath === 'string' ? settings.ffmpegPath : '',
        ffprobePath: typeof settings.ffprobePath === 'string' ? settings.ffprobePath : '',
        preset: typeof settings.preset === 'string' && PRESET_VALUES.indexOf(settings.preset) !== -1 ? settings.preset : 'fast',
        crf: finiteNumber(settings.crf) !== null ? clamp(Math.round(Number(settings.crf)), CRF_MIN, CRF_MAX) : 18,
        maxDimension: finiteNumber(settings.maxDimension) !== null ? Math.max(0, Math.trunc(Number(settings.maxDimension))) : 0,
        keepOriginal: settings.keepOriginal === true,
        chatProvider: typeof settings.chatProvider === 'string' ? settings.chatProvider : '',
        chatModel: typeof settings.chatModel === 'string' ? settings.chatModel : '',
      })
      const [manualModels, setManualModels] = useState(false)
      const [models, setModels] = useState({ status: 'loading', providers: [], error: null })
      const [modelsToken, setModelsToken] = useState(0)
      const [saving, setSaving] = useState(false)
      const [clearing, setClearing] = useState(false)
      const [error, setError] = useState(null)
      const aliveRef = useRef(true)
      const initialChatRef = useRef({ provider: form.chatProvider, model: form.chatModel })

      useEffect(() => () => { aliveRef.current = false }, [])

      useEffect(() => {
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        let active = true
        setModels(prev => ({ status: 'loading', providers: prev.providers, error: null }))
        fetch(MODELS_URL, {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller ? controller.signal : undefined,
        }).then(async response => {
          if (response.status === 401) {
            if (active) onUnauthorized()
            return null
          }
          const payload = await readJson(response)
          if (!response.ok || payload === null || payload.ok === false) throw makeApiError(payload, response.status)
          return payload
        }).then(payload => {
          if (!active || payload === null) return
          setModels({ status: 'ready', providers: Array.isArray(payload.providers) ? payload.providers : [], error: null })
        }).catch(cause => {
          if (!active || !cause || cause.name === 'AbortError') return
          setModels({ status: 'error', providers: [], error: describeError(t, cause) })
        })
        return () => {
          active = false
          if (controller) {
            try {
              controller.abort()
            } catch {
              // ignore
            }
          }
        }
      }, [modelsToken, onUnauthorized])

      function update(key, value) {
        setForm(prev => Object.assign({}, prev, { [key]: value }))
        if (error) setError(null)
      }

      const providerOptions = useMemo(() => {
        const map = new Map()
        for (const provider of models.providers) {
          if (!provider || typeof provider.provider !== 'string') continue
          map.set(provider.provider, typeof provider.name === 'string' && provider.name.length > 0 ? provider.name : provider.provider)
        }
        if (form.chatProvider.length > 0 && !map.has(form.chatProvider)) {
          map.set(form.chatProvider, t('settings.custom', { value: form.chatProvider }))
        }
        return Array.from(map.entries()).map(entry => ({ id: entry[0], label: entry[1] }))
      }, [models.providers, form.chatProvider, t])

      const modelOptions = useMemo(() => {
        const provider = models.providers.find(item => item && item.provider === form.chatProvider)
        const list = provider && Array.isArray(provider.models) ? provider.models : []
        const options = list
          .filter(model => model && typeof model.id === 'string')
          .map(model => ({
            id: model.id,
            label: (typeof model.name === 'string' && model.name.length > 0 ? model.name : model.id)
              + (model.image === true ? ' · ' + t('settings.modelBadgeImage') : ''),
          }))
        if (form.chatModel.length > 0 && !options.some(option => option.id === form.chatModel)) {
          options.push({ id: form.chatModel, label: t('settings.custom', { value: form.chatModel }) })
        }
        return options
      }, [models.providers, form.chatProvider, form.chatModel, t])

      function updateProvider(nextProvider) {
        setForm(prev => {
          const provider = models.providers.find(item => item && item.provider === nextProvider)
          const list = provider && Array.isArray(provider.models) ? provider.models : []
          const keepModel = nextProvider.length === 0 || list.some(model => model && model.id === prev.chatModel)
          return Object.assign({}, prev, { chatProvider: nextProvider, chatModel: keepModel ? (nextProvider.length === 0 ? '' : prev.chatModel) : '' })
        })
        if (error) setError(null)
      }

      async function save() {
        if (saving) return
        setError(null)
        setSaving(true)
        const payload = {
          ffmpegPath: String(form.ffmpegPath || '').trim(),
          ffprobePath: String(form.ffprobePath || '').trim(),
          preset: form.preset,
          crf: clamp(Math.round(Number(form.crf) || 18), CRF_MIN, CRF_MAX),
          maxDimension: form.maxDimension > 0 ? clamp(Math.trunc(form.maxDimension), MAX_DIMENSION_MIN, MAX_DIMENSION_MAX) : 0,
          keepOriginal: !!form.keepOriginal,
          chatProvider: String(form.chatProvider || '').trim(),
          chatModel: String(form.chatModel || '').trim(),
        }
        try {
          const result = await postAction('save_settings', { settings: payload })
          if (!aliveRef.current) return
          if (result && result.snapshot) applySnapshot(result.snapshot)
          const chatChanged = payload.chatProvider !== initialChatRef.current.provider || payload.chatModel !== initialChatRef.current.model
          if (chatChanged) {
            try {
              const resolved = await postAction('resolve_chat', {})
              if (aliveRef.current && resolved && resolved.snapshot) applySnapshot(resolved.snapshot)
            } catch (cause) {
              if (aliveRef.current) notify('warn', describeError(t, cause).text)
            }
          }
          if (!aliveRef.current) return
          notify('success', t('toast.settingsSaved'))
          onClose()
        } catch (cause) {
          if (!aliveRef.current) return
          if (cause && cause.status === 401) onUnauthorized()
          setError(describeError(t, cause))
        } finally {
          if (aliveRef.current) setSaving(false)
        }
      }

      async function clearCache() {
        if (clearing) return
        setClearing(true)
        try {
          const result = await postAction('clear_cache', {})
          if (!aliveRef.current) return
          if (result && result.snapshot) applySnapshot(result.snapshot)
          notify('success', t('toast.cacheCleared'))
        } catch (cause) {
          if (!aliveRef.current) return
          if (cause && cause.status === 401) onUnauthorized()
          setError(describeError(t, cause))
        } finally {
          if (aliveRef.current) setClearing(false)
        }
      }

      const ffmpegOk = !!ffmpeg && ffmpeg.ok === true
      const ffprobeOk = !!ffprobe && ffprobe.ok === true
      const ffmpegBundled = !!(ffmpeg && (ffmpeg.bundled === true || (typeof ffmpeg.path === 'string' && /node_modules|[\\/]@ffmpeg-installer[\\/]/.test(ffmpeg.path))))
      const ffprobeBundled = !!(ffprobe && (ffprobe.bundled === true || (typeof ffprobe.path === 'string' && /node_modules|[\\/]@ffprobe-installer[\\/]/.test(ffprobe.path))))
      const chatReason = chatAvailability(t, snapshot)
      const cacheBytes = finiteNumber(storage.frameCacheBytes)
      const limitBytes = finiteNumber(limits.maxUploadBytes) !== null ? Number(limits.maxUploadBytes) : finiteNumber(settings.maxUploadBytes)
      const limitDuration = finiteNumber(limits.maxDurationSec) !== null ? Number(limits.maxDurationSec) : 3600
      const busy = saving || clearing

      const footer = h(React.Fragment, null,
        h('span', { className: 'dva-overlay-foot-note' }, t('settings.limitLine', {
          size: formatBytes(limitBytes),
          duration: formatDuration(limitDuration),
        })),
        h('button', { type: 'button', className: 'dva-btn', disabled: busy, onClick: onClose }, t('common.cancel')),
        h('button', { type: 'button', className: 'dva-btn dva-btn-primary', disabled: busy, onClick: save },
          saving ? h(Spinner) : h(IconCheck, { size: 14 }),
          saving ? t('settings.saving') : t('settings.save')))

      return h(Dialog, {
        t,
        dialogId: 'settings',
        title: t('settings.title'),
        subtitle: t('settings.subtitle'),
        size: 'wide',
        busy,
        onClose,
        footer,
      },
        error ? h('div', { className: 'dva-dialog-error', role: 'alert' }, error.text) : null,
        h('section', { className: 'dva-section' },
          h('h3', { className: 'dva-section-title' }, t('settings.ffmpeg')),
          h('div', { className: 'dva-form-grid' },
            h(Field, {
              id: 'dva-settings-ffmpeg',
              label: t('settings.ffmpeg'),
              hint: t('settings.pathHint'),
            }, h('input', {
              id: 'dva-settings-ffmpeg',
              className: 'dva-input dva-mono',
              type: 'text',
              value: form.ffmpegPath,
              placeholder: t('settings.bundled'),
              spellCheck: false,
              autoComplete: 'off',
              'data-autofocus': 'true',
              onChange: event => update('ffmpegPath', event.target.value),
            })),
            h(Field, {
              id: 'dva-settings-ffprobe',
              label: t('settings.ffprobe'),
              hint: t('settings.pathHint'),
            }, h('input', {
              id: 'dva-settings-ffprobe',
              className: 'dva-input dva-mono',
              type: 'text',
              value: form.ffprobePath,
              placeholder: t('settings.bundled'),
              spellCheck: false,
              autoComplete: 'off',
              onChange: event => update('ffprobePath', event.target.value),
            }))),
          h('div', { className: 'dva-settings-status' },
            h(Badge, { tone: ffmpegOk ? 'success' : 'error' }, ffmpegOk ? t('header.ffmpegReady') : t('header.ffmpegMissing')),
            ffmpeg && ffmpegOk && typeof ffmpeg.version === 'string' && ffmpeg.version.length > 0
              ? h('span', { className: 'dva-mono' }, ffmpeg.version)
              : null,
            ffmpegBundled ? h(Badge, null, t('settings.bundled')) : null,
            h(Badge, { tone: ffprobeOk ? 'success' : 'error' }, ffprobeOk ? 'ffprobe' : t('header.ffmpegMissing')),
            ffprobe && typeof ffprobe.version === 'string' && ffprobe.version.length > 0 ? h('span', { className: 'dva-mono' }, ffprobe.version) : null,
            ffprobeBundled ? h(Badge, null, t('settings.bundled')) : null),
          !ffmpegOk ? h('p', { className: 'dva-inline-error' }, t('settings.ffmpegWarn')) : null,
          !ffprobeOk ? h('p', { className: 'dva-inline-error' }, t('settings.ffprobeWarn')) : null,
          h('div', { className: 'dva-form-grid' },
            h(Field, {
              id: 'dva-settings-preset',
              label: t('settings.preset'),
              hint: t('settings.presetHint'),
            }, h('select', {
              id: 'dva-settings-preset',
              className: 'dva-select',
              value: form.preset,
              disabled: busy,
              onChange: event => update('preset', event.target.value),
            }, PRESET_VALUES.map(value => h('option', { key: value, value }, value)))),
            h(Field, {
              id: 'dva-settings-crf',
              label: t('settings.crf'),
              hint: t('settings.crfHint'),
            }, h('div', { className: 'dva-form-row' },
              h('input', {
                id: 'dva-settings-crf',
                type: 'range',
                min: CRF_MIN,
                max: CRF_MAX,
                step: 1,
                value: form.crf,
                disabled: busy,
                onChange: event => update('crf', clamp(Math.round(Number(event.target.value) || 18), CRF_MIN, CRF_MAX)),
              }),
              h('input', {
                className: 'dva-input dva-mono',
                type: 'number',
                min: CRF_MIN,
                max: CRF_MAX,
                step: 1,
                value: form.crf,
                disabled: busy,
                onChange: event => update('crf', event.target.value === '' ? CRF_MIN : Number(event.target.value)),
                onBlur: () => update('crf', clamp(Math.round(Number(form.crf) || 18), CRF_MIN, CRF_MAX)),
              }))),
            h(Field, {
              id: 'dva-settings-dimension',
              label: t('settings.maxDimension'),
              hint: t('settings.maxDimensionHint'),
            }, h('input', {
              id: 'dva-settings-dimension',
              className: 'dva-input dva-mono',
              type: 'number',
              min: 0,
              step: 1,
              value: form.maxDimension,
              disabled: busy,
              onChange: event => update('maxDimension', event.target.value === '' ? 0 : Math.max(0, Math.trunc(Number(event.target.value) || 0))),
            })),
            h('div', { className: 'dva-field' },
              h('span', { className: 'dva-field-label' }, t('settings.keepOriginal')),
              h('div', { className: 'dva-checkline' },
                h(Switch, {
                  label: t('settings.keepOriginal'),
                  checked: form.keepOriginal,
                  disabled: busy,
                  onChange: next => update('keepOriginal', next),
                })),
              h('p', { className: 'dva-field-hint' }, t('settings.keepOriginalHint'))))),
        h('section', { className: 'dva-section' },
          h('h3', { className: 'dva-section-title' }, t('settings.analysis')),
          h('p', { className: 'dva-field-hint' }, t('settings.followConversation')),
          h('div', { className: 'dva-settings-status' },
            h(Badge, { tone: chatReason.usable ? 'success' : 'error' },
              chatReason.usable && chatModelLabel(snapshot) ? t('settings.currentChat', { model: chatModelLabel(snapshot) }) : t('settings.currentChatNone')),
            chat && chat.image === true ? h(Badge, { tone: 'success' }, t('settings.modelBadgeImage')) : null,
            h('button', {
              type: 'button',
              className: 'dva-btn dva-btn-sm',
              disabled: busy || models.status === 'loading',
              onClick: () => setModelsToken(token => token + 1),
            }, models.status === 'loading' ? h(Spinner) : h(IconRefresh, { size: 12 }), t('settings.loadModels'))),
          models.status === 'loading' ? h('p', { className: 'dva-field-hint' }, t('settings.modelsLoading')) : null,
          models.status === 'error' && models.error
            ? h('p', { className: 'dva-inline-error' }, t('settings.modelsError', { message: models.error.text }))
            : null,
          models.status === 'ready' && models.providers.length === 0
            ? h('p', { className: 'dva-field-hint' }, t('settings.modelsEmpty'))
            : null,
          manualModels
            ? h('div', { className: 'dva-form-grid' },
              h(Field, { id: 'dva-settings-provider-manual', label: t('settings.manualProvider'), hint: t('settings.manualHint') },
                h('input', {
                  id: 'dva-settings-provider-manual',
                  className: 'dva-input dva-mono',
                  type: 'text',
                  value: form.chatProvider,
                  placeholder: t('settings.providerAuto'),
                  spellCheck: false,
                  autoComplete: 'off',
                  disabled: busy,
                  onChange: event => update('chatProvider', event.target.value),
                })),
              h(Field, { id: 'dva-settings-model-manual', label: t('settings.manualModel') },
                h('input', {
                  id: 'dva-settings-model-manual',
                  className: 'dva-input dva-mono',
                  type: 'text',
                  value: form.chatModel,
                  placeholder: t('settings.modelAuto'),
                  spellCheck: false,
                  autoComplete: 'off',
                  disabled: busy,
                  onChange: event => update('chatModel', event.target.value),
                })))
            : h('div', { className: 'dva-model-select-row' },
              h(Field, { id: 'dva-settings-provider', label: t('settings.provider') },
                h('select', {
                  id: 'dva-settings-provider',
                  className: 'dva-select',
                  value: form.chatProvider,
                  disabled: busy || models.status === 'loading',
                  onChange: event => updateProvider(event.target.value),
                },
                  h('option', { value: '' }, t('settings.providerAuto')),
                  providerOptions.map(option => h('option', { key: option.id, value: option.id }, option.label)))),
              h(Field, { id: 'dva-settings-model', label: t('settings.model') },
                h('select', {
                  id: 'dva-settings-model',
                  className: 'dva-select',
                  value: form.chatModel,
                  disabled: busy || models.status === 'loading' || form.chatProvider.length === 0 || modelOptions.length === 0,
                  onChange: event => update('chatModel', event.target.value),
                },
                  h('option', { value: '' }, t('settings.modelAuto')),
                  modelOptions.map(option => h('option', { key: option.id, value: option.id }, option.label))))),
          h('label', { className: 'dva-checkline' },
            h('input', {
              type: 'checkbox',
              checked: manualModels,
              disabled: busy,
              onChange: event => setManualModels(event.target.checked),
            }),
            h('span', null, t('settings.manual'))),
          h('p', { className: 'dva-field-hint' }, t('settings.manualHint'))),
        h('section', { className: 'dva-section' },
          h('h3', { className: 'dva-section-title' }, t('settings.storage')),
          h('div', { className: 'dva-form-row' },
            h('span', { className: 'dva-field-label' }, t('settings.dataDir')),
            h('span', { className: 'dva-cache-value dva-mono' }, typeof storage.dataDir === 'string' && storage.dataDir.length > 0 ? storage.dataDir : t('common.unknown'))),
          h('div', { className: 'dva-cache-row' },
            h('span', { className: 'dva-field-label' }, t('settings.frameCache')),
            h('span', { className: 'dva-cache-value' }, formatBytes(cacheBytes)),
            h('button', {
              type: 'button',
              className: 'dva-btn dva-btn-sm',
              disabled: busy,
              onClick: clearCache,
            }, clearing ? h(Spinner) : h(IconTrash, { size: 12 }), clearing ? t('settings.clearing') : t('settings.clearCache'))),
          h('p', { className: 'dva-field-hint' }, t('settings.cacheHint', { size: formatBytes(cacheBytes) }))))
    }

    // ---------------------------------------------------------------- library --

    function VideoCard(props) {
      const { t, video, active, pending, confirmDelete, onSelect, onRequestDelete, onCancelDelete, onDelete, onCancel, onRetry } = props
      const [posterFailed, setPosterFailed] = useState(false)
      const ready = video.status === 'ready'
      const frameCount = finiteNumber(video.frameCount)
      const meta = videoMetaLine(video, t)
      const busy = pending === video.id
      let posterSrc = null
      if (typeof video.posterUrl === 'string' && video.posterUrl.length > 0) posterSrc = video.posterUrl
      else if (ready && frameCount !== null && frameCount > 0) posterSrc = frameUrl(video.id, 0, 480)
      const uploading = video.status === 'uploading'
      const uploadPercent = finiteNumber(video.uploadProgress)
      const progress = uploading && uploadPercent !== null ? uploadPercent : finiteNumber(video.progress) !== null ? Number(video.progress) : 0
      const activeStatus = isActiveStatus(video.status)

      const actions = []
      if (activeStatus) {
        actions.push(h('button', {
          key: 'cancel',
          type: 'button',
          className: 'dva-btn dva-btn-ghost dva-btn-sm',
          disabled: busy,
          onClick: () => onCancel(video),
        }, busy && pending === video.id ? h(Spinner) : null, t('library.cancel')))
      }
      if (video.status === 'failed' || video.status === 'canceled') {
        actions.push(h('button', {
          key: 'retry',
          type: 'button',
          className: 'dva-btn dva-btn-ghost dva-btn-sm',
          disabled: busy,
          onClick: () => onRetry(video),
        }, busy ? h(Spinner) : null, t('library.retry')))
      }
      if (confirmDelete) {
        actions.push(h('span', { key: 'confirm', className: 'dva-lib-confirm' },
          h('span', { className: 'dva-lib-confirm-label' }, t('library.deleteQuestion')),
          h('button', {
            type: 'button',
            className: 'dva-btn dva-btn-danger dva-btn-sm',
            disabled: busy,
            onClick: () => onDelete(video),
          }, busy ? h(Spinner) : t('common.confirm')),
          h('button', {
            type: 'button',
            className: 'dva-btn dva-btn-ghost dva-btn-sm',
            disabled: busy,
            onClick: onCancelDelete,
          }, t('common.cancel'))))
      } else {
        actions.push(h('button', {
          key: 'delete',
          type: 'button',
          className: 'dva-btn dva-btn-ghost dva-btn-sm',
          title: t('library.delete'),
          'aria-label': t('library.delete'),
          disabled: busy,
          onClick: onRequestDelete,
        }, h(IconTrash, { size: 13 })))
      }

      const statusNode = activeStatus
        ? h(React.Fragment, null,
          h(Chip, { tone: statusTone(video.status) }, t(statusKey(video.status))),
          h('span', { className: 'dva-lib-meta' }, formatPercent(progress) + '%'))
        : h(Chip, { tone: statusTone(video.status) }, t(statusKey(video.status)))

      return h('div', { className: 'dva-lib-card', 'data-active': active ? 'true' : 'false' },
        h('button', {
          type: 'button',
          className: 'dva-lib-open',
          'aria-label': t('library.open') + ': ' + videoTitle(video, t),
          onClick: () => onSelect(video.id),
        },
          h('span', { className: 'dva-lib-poster' },
            posterSrc && !posterFailed
              ? h('img', {
                className: 'dva-lib-poster-img',
                src: posterSrc,
                alt: t('player.posterAlt'),
                loading: 'lazy',
                onError: () => setPosterFailed(true),
              })
              : h(IconVideo, { size: 20 })),
          h('span', { className: 'dva-lib-body' },
            h('span', { className: 'dva-lib-title', title: videoTitle(video, t) }, videoTitle(video, t)),
            meta ? h('span', { className: 'dva-lib-meta' }, meta) : null,
            h('span', { className: 'dva-lib-statusline' }, statusNode),
            activeStatus ? h(ProgressBar, { value: progress, className: 'dva-lib-progress' }) : null,
            !ready && typeof video.message === 'string' && video.message.length > 0
              ? h('span', { className: 'dva-lib-message', title: video.message }, video.message)
              : null,
            ready && finiteNumber(video.analysisCount) !== null && Number(video.analysisCount) > 0
              ? h('span', { className: 'dva-lib-meta' }, t('library.analysisCount', { count: Number(video.analysisCount) }))
              : null)),
        h('div', { className: 'dva-lib-actions' }, actions))
    }

    function Library(props) {
      const { t, videos, selectedId, pending, onSelect, onDelete, onCancel, onRetry } = props
      const [confirmId, setConfirmId] = useState(null)
      return h('section', { className: 'dva-card dva-library', 'aria-label': t('library.title') },
        h('div', { className: 'dva-library-head' },
          h('h2', { className: 'dva-library-title' }, t('library.title')),
          h('span', { className: 'dva-library-count' }, t('header.videoCount', { count: videos.length }))),
        videos.length > 0
          ? h('div', { className: 'dva-library-list' },
            videos.map(video => h(VideoCard, {
              key: video.id,
              t,
              video,
              active: video.id === selectedId,
              pending,
              confirmDelete: confirmId === video.id,
              onSelect,
              onRequestDelete: () => setConfirmId(video.id),
              onCancelDelete: () => setConfirmId(null),
              onDelete: async target => {
                const removed = await onDelete(target)
                if (removed) setConfirmId(null)
              },
              onCancel,
              onRetry,
            })))
          : h('div', { className: 'dva-chat-empty' }, t('library.empty')))
    }

    // ----------------------------------------------------------------- player --

    function PlayerCard(props) {
      const { t, video, playback } = props
      const stageRef = useRef(null)
      const [isFullscreen, setIsFullscreen] = useState(false)
      const [fullscreenSupported, setFullscreenSupported] = useState(false)

      useEffect(() => {
        const stage = stageRef.current
        setFullscreenSupported(!!(stage && typeof stage.requestFullscreen === 'function'))
      }, [])

      useEffect(() => {
        if (typeof document === 'undefined') return undefined
        function onChange() {
          setIsFullscreen(!!document.fullscreenElement && document.fullscreenElement === stageRef.current)
        }
        document.addEventListener('fullscreenchange', onChange)
        return () => document.removeEventListener('fullscreenchange', onChange)
      }, [])

      function toggleFullscreen() {
        if (typeof document === 'undefined') return
        const stage = stageRef.current
        if (!stage) return
        if (document.fullscreenElement) {
          if (typeof document.exitFullscreen === 'function') {
            const result = document.exitFullscreen()
            if (result && typeof result.catch === 'function') result.catch(() => {})
          }
          return
        }
        if (typeof stage.requestFullscreen === 'function') {
          const result = stage.requestFullscreen()
          if (result && typeof result.catch === 'function') result.catch(() => {})
        }
      }

      function togglePlayFromStage(event) {
        if (event && event.target && event.target.closest && event.target.closest('button, select, input, textarea')) return
        playback.togglePlay()
      }

      const hasFrames = playback.fps > 0 && playback.frameCount > 0
      const videoTitleText = videoTitle(video, t)
      const meta = [videoMetaLine(video, t), sourceLabel(video, t)].filter(part => typeof part === 'string' && part.length > 0).join(' · ')
      const current = formatDuration(playback.currentTime)
      const duration = formatDuration(playback.duration)

      const seekButton = (label, ariaLabel, onClick, disabled) => h('button', {
        type: 'button',
        className: 'dva-btn dva-btn-subtle dva-btn-sm dva-seek-label',
        title: ariaLabel,
        'aria-label': ariaLabel,
        disabled: disabled,
        onClick: onClick,
      }, label)

      return h('section', { className: 'dva-player-card dva-card', 'aria-label': t('player.stageLabel') },
        h('div', { className: 'dva-stage', ref: stageRef },
          h('div', {
            className: 'dva-video-area',
            role: 'group',
            'aria-label': t('player.stageLabel'),
            onClick: togglePlayFromStage,
            onDoubleClick: fullscreenSupported ? toggleFullscreen : undefined,
          },
            h('video', {
              key: 'video-' + playback.reloadToken,
              ref: playback.videoRef,
              className: 'dva-video',
              src: video.mediaUrl || undefined,
              poster: video.posterUrl || undefined,
              preload: 'metadata',
              playsInline: true,
              muted: playback.muted,
              'aria-label': videoTitleText,
              onLoadedMetadata: playback.handlers.onLoadedMetadata,
              onTimeUpdate: playback.handlers.onTimeUpdate,
              onPlay: playback.handlers.onPlay,
              onPause: playback.handlers.onPause,
              onEnded: playback.handlers.onEnded,
              onError: playback.handlers.onError,
            }),
            h('div', { className: 'dva-video-top' },
              h('div', { style: { minWidth: 0 } },
                h('div', { className: 'dva-video-title', title: videoTitleText }, videoTitleText),
                meta ? h('div', { className: 'dva-video-meta' }, meta) : null)),
            !playback.mediaReady && !playback.videoError
              ? h('div', { className: 'dva-video-loading' }, h(Spinner), ' ', t('player.loading'))
              : null,
            playback.videoError
              ? h('div', { className: 'dva-video-error', role: 'alert' },
                h(IconAlert, { size: 22 }),
                h('span', null, t('player.videoError')),
                h('button', {
                  type: 'button',
                  className: 'dva-btn dva-btn-primary dva-btn-sm',
                  onClick: event => { event.stopPropagation(); playback.retry() },
                }, t('player.retry')))
              : null),
          h('div', { className: 'dva-player-controls' },
            h('div', { className: 'dva-control-group' },
              h('button', {
                type: 'button',
                className: 'dva-btn dva-btn-primary dva-play-btn',
                title: playback.playing ? t('player.pause') : t('player.play'),
                'aria-label': playback.playing ? t('player.pause') : t('player.play'),
                onClick: playback.togglePlay,
              }, playback.playing ? h(IconPause) : h(IconPlay)),
              h(IconButton, {
                title: t('player.prevFrame'),
                small: true,
                variant: 'subtle',
                disabled: !hasFrames,
                onClick: () => playback.stepFrame(-1),
              }, h(IconStepBack, { size: 15 })),
              h(IconButton, {
                title: t('player.nextFrame'),
                small: true,
                variant: 'subtle',
                disabled: !hasFrames,
                onClick: () => playback.stepFrame(1),
              }, h(IconStepNext, { size: 15 })),
              seekButton(t('player.secondsValue', { value: '-5' }), t('player.backSeconds', { seconds: 5 }), () => playback.seekBy(-5), false),
              seekButton(t('player.secondsValue', { value: '-1' }), t('player.backSeconds', { seconds: 1 }), () => playback.seekBy(-1), false),
              seekButton(t('player.secondsValue', { value: '+1' }), t('player.forwardSeconds', { seconds: 1 }), () => playback.seekBy(1), false),
              seekButton(t('player.secondsValue', { value: '+5' }), t('player.forwardSeconds', { seconds: 5 }), () => playback.seekBy(5), false)),
            h('div', { className: 'dva-control-group' },
              h('span', { className: 'dva-timecode', 'aria-label': t('player.timecode', { current, duration }) },
                t('player.timecode', { current, duration })),
              hasFrames
                ? h('span', { className: 'dva-frame-counter', title: t('player.frameSingle', { frame: playback.currentFrame }) },
                  t('player.frameCounter', { frame: playback.currentFrame, total: playback.frameCount }))
                : h('span', { className: 'dva-frame-counter' }, t('player.noFrames'))),
            h('div', { className: 'dva-control-spacer' }),
            h('div', { className: 'dva-control-group' },
              h(IconButton, {
                title: playback.muted ? t('player.unmute') : t('player.mute'),
                small: true,
                variant: 'subtle',
                onClick: playback.toggleMute,
              }, playback.muted ? h(IconMuted, { size: 15 }) : h(IconVolume, { size: 15 })),
              h('select', {
                className: 'dva-select dva-rate-select',
                title: t('player.speed'),
                'aria-label': t('player.speed'),
                value: String(playback.rate),
                onChange: event => playback.setRate(Number(event.target.value)),
              }, PLAYBACK_RATES.map(value => h('option', { key: value, value: String(value) }, value + '×'))),
              h(IconButton, {
                title: isFullscreen ? t('player.exitFullscreen') : t('player.fullscreen'),
                small: true,
                variant: 'subtle',
                disabled: !fullscreenSupported,
                onClick: toggleFullscreen,
              }, isFullscreen ? h(IconExitFullscreen, { size: 15 }) : h(IconFullscreen, { size: 15 }))))))
    }

    // --------------------------------------------------------------- timeline --

    function Timeline(props) {
      const { t, duration, frameCount, currentFrame, range, onSeekFrame, onRangeChange, disabled } = props
      const trackRef = useRef(null)
      const dragRef = useRef(null)
      const latestRef = useRef(props)
      latestRef.current = props
      const maxFrame = Math.max(0, frameCount - 1)
      const percent = value => (maxFrame > 0 ? (clamp(value, 0, maxFrame) / maxFrame) * 100 : 0)
      const bounds = rangeBounds(range, frameCount)

      const frameAt = useCallback(clientX => {
        const track = trackRef.current
        if (!track) return 0
        const rect = track.getBoundingClientRect()
        if (!rect || rect.width <= 0) return 0
        const ratio = clamp((clientX - rect.left) / rect.width, 0, 1)
        const count = latestRef.current.frameCount
        return clamp(Math.round(ratio * (Math.max(1, count) - 1)), 0, Math.max(0, count - 1))
      }, [])

      const applyRange = useCallback((kind, frame) => {
        const previous = latestRef.current.range
        const count = latestRef.current.frameCount
        const max = Math.max(0, count - 1)
        const start = previous && Number.isFinite(previous.start) ? clamp(previous.start, 0, max) : 0
        const end = previous && Number.isFinite(previous.end) ? clamp(previous.end, 0, max) : max
        if (kind === 'in') latestRef.current.onRangeChange(clamp(frame, 0, end), end)
        else latestRef.current.onRangeChange(start, clamp(frame, start, max))
        latestRef.current.onSeekFrame(frame)
      }, [])

      function onPointerDown(kind, event) {
        if (latestRef.current.disabled) return
        if (event.pointerType === 'mouse' && event.button !== 0) return
        if (latestRef.current.frameCount <= 0) return
        event.preventDefault()
        event.stopPropagation()
        const target = kind === 'seek' ? trackRef.current : event.currentTarget
        if (target && typeof target.setPointerCapture === 'function') {
          try {
            target.setPointerCapture(event.pointerId)
          } catch {
            // ignore
          }
        }
        dragRef.current = { kind, pointerId: event.pointerId, target }
        if (kind === 'seek') onSeekFrame(frameAt(event.clientX))
        else applyRange(kind, frameAt(event.clientX))
      }

      function onPointerMove(event) {
        const drag = dragRef.current
        if (!drag || drag.pointerId !== event.pointerId) return
        event.preventDefault()
        if (drag.kind === 'seek') onSeekFrame(frameAt(event.clientX))
        else applyRange(drag.kind, frameAt(event.clientX))
      }

      function endDrag(event) {
        const drag = dragRef.current
        if (!drag) return
        if (event && drag.pointerId !== event.pointerId) return
        dragRef.current = null
        const target = drag.target
        if (target && typeof target.releasePointerCapture === 'function') {
          try {
            target.releasePointerCapture(event ? event.pointerId : drag.pointerId)
          } catch {
            // ignore
          }
        }
      }

      function onHandleKey(kind, event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        event.stopPropagation()
        const delta = event.key === 'ArrowLeft' ? -1 : 1
        const previous = latestRef.current.range
        if (!previous) return
        const count = latestRef.current.frameCount
        const max = Math.max(0, count - 1)
        const start = clamp(previous.start, 0, max)
        const end = clamp(previous.end, 0, max)
        if (kind === 'in') latestRef.current.onRangeChange(clamp(start + delta, 0, end), end)
        else latestRef.current.onRangeChange(start, clamp(end + delta, start, max))
      }

      const dragProps = {
        onPointerMove,
        onPointerUp: endDrag,
        onPointerCancel: endDrag,
        onLostPointerCapture: endDrag,
      }

      return h('div', { className: 'dva-timeline' },
        h('div', Object.assign({
          className: 'dva-timeline-track',
          ref: trackRef,
          role: 'group',
          'aria-label': t('timeline.label'),
          onPointerDown: event => onPointerDown('seek', event),
        }, dragProps),
          h('div', { className: 'dva-timeline-rail', 'aria-hidden': 'true' }),
          h('div', { className: 'dva-timeline-played', style: { width: percent(currentFrame) + '%' }, 'aria-hidden': 'true' }),
          bounds
            ? h('div', {
              className: 'dva-timeline-range',
              style: { left: percent(bounds.start) + '%', width: (percent(bounds.end) - percent(bounds.start)) + '%' },
              'aria-hidden': 'true',
            })
            : null,
          h('div', { className: 'dva-timeline-marker', style: { left: percent(currentFrame) + '%' }, 'aria-hidden': 'true' }),
          bounds
            ? h('div', {
              className: 'dva-timeline-handle',
              role: 'slider',
              tabIndex: 0,
              'aria-label': t('timeline.in'),
              'aria-valuemin': 0,
              'aria-valuemax': maxFrame,
              'aria-valuenow': bounds.start,
              'aria-valuetext': t('player.frameSingle', { frame: bounds.start }),
              style: { left: percent(bounds.start) + '%' },
              onPointerDown: event => onPointerDown('in', event),
              onKeyDown: event => onHandleKey('in', event),
              ...dragProps,
            })
            : null,
          bounds
            ? h('div', {
              className: 'dva-timeline-handle',
              'data-kind': 'out',
              role: 'slider',
              tabIndex: 0,
              'aria-label': t('timeline.out'),
              'aria-valuemin': 0,
              'aria-valuemax': maxFrame,
              'aria-valuenow': bounds.end,
              'aria-valuetext': t('player.frameSingle', { frame: bounds.end }),
              style: { left: percent(bounds.end) + '%' },
              onPointerDown: event => onPointerDown('out', event),
              onKeyDown: event => onHandleKey('out', event),
              ...dragProps,
            })
            : null),
        h('div', { className: 'dva-timeline-labels' },
          h('span', null, formatDuration(0)),
          h('span', null, formatDuration(duration))))
    }

    function RangeBar(props) {
      const { t, fps, frameCount, currentFrame, range, onSeekFrame } = props
      const [jump, setJump] = useState('')
      const [jumpError, setJumpError] = useState('')
      const bounds = rangeBounds(range, frameCount)
      const maxFrame = Math.max(0, frameCount - 1)
      const hasFrames = fps > 0 && frameCount > 0
      const seconds = rangeSeconds(bounds, fps)

      function submitJump(event) {
        if (event) event.preventDefault()
        if (!hasFrames) return
        const value = String(jump || '').trim()
        const parsed = Number(value)
        if (!/^\d+$/.test(value) || !Number.isFinite(parsed) || parsed < 0 || parsed > maxFrame) {
          setJumpError(t('range.invalidFrame', { max: maxFrame }))
          return
        }
        setJumpError('')
        onSeekFrame(Math.trunc(parsed))
      }

      return h('div', { className: 'dva-form-row' },
        h('div', { className: 'dva-range-row' },
          h('button', {
            type: 'button',
            className: 'dva-btn dva-btn-sm',
            disabled: !hasFrames,
            onClick: props.onMarkIn,
          }, h(IconRange, { size: 13 }), t('range.markIn')),
          h('button', {
            type: 'button',
            className: 'dva-btn dva-btn-sm',
            disabled: !hasFrames,
            onClick: props.onMarkOut,
          }, h(IconRange, { size: 13 }), t('range.markOut')),
          h('button', {
            type: 'button',
            className: 'dva-btn dva-btn-ghost dva-btn-sm',
            disabled: !bounds,
            onClick: props.onClear,
          }, t('range.clear')),
          h('span', { className: 'dva-range-summary' },
            bounds
              ? t('range.summary', {
                start: bounds.start,
                end: bounds.end,
                frames: rangeFrameCount(bounds),
                seconds: formatSeconds(seconds),
              })
              : t('range.none')),
          h('span', { className: 'dva-control-spacer' }),
          h('div', { className: 'dva-jump' },
            h('label', { className: 'dva-field-label', htmlFor: 'dva-range-jump' }, t('range.jumpLabel')),
            h('input', {
              id: 'dva-range-jump',
              className: 'dva-input dva-jump-input',
              type: 'text',
              inputMode: 'numeric',
              value: jump,
              placeholder: String(currentFrame),
              disabled: !hasFrames,
              onChange: event => { setJump(event.target.value); if (jumpError) setJumpError('') },
              onKeyDown: event => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  event.stopPropagation()
                  submitJump()
                }
              },
            }),
            h('button', {
              type: 'button',
              className: 'dva-btn dva-btn-sm',
              disabled: !hasFrames || jump.trim().length === 0,
              onClick: submitJump,
            }, t('range.jump')))),
        jumpError ? h('p', { className: 'dva-inline-error dva-range-error', role: 'alert' }, jumpError) : null,
        h('p', { className: 'dva-kbd-hint' }, t('timeline.keyboardHint')))
    }

    // ---------------------------------------------------------------- preview --

    function PreviewCard(props) {
      const { t, video, frameCount, currentFrame, currentTime, previewFrame, bounds, busy, chatUsable, chatReason, onAnalyzeFrame, onAnalyzeRange } = props
      const [failed, setFailed] = useState(false)
      const hasFrames = frameCount > 0
      const src = hasFrames
        ? frameUrl(video.id, previewFrame, PREVIEW_FRAME_WIDTH)
        : timeFrameUrl(video.id, currentTime, PREVIEW_FRAME_WIDTH)

      useEffect(() => {
        setFailed(false)
      }, [video.id, previewFrame])

      const frameLabel = t('analysis.frameLabel', { frame: currentFrame, time: formatDuration(currentTime) })
      const frameDisabled = busy || !chatUsable
      const rangeDisabled = busy || !chatUsable || !bounds
      const frameHint = !chatUsable
        ? chatReason.primary
        : bounds
          ? t('analysis.rangeFramesHint', { count: RANGE_ANALYSIS_FRAMES })
          : t('analysis.noRange')

      return h('section', { className: 'dva-preview-card dva-card', 'aria-label': t('analysis.previewTitle') },
        h('div', { className: 'dva-preview-stage' },
          h('img', {
            className: 'dva-preview-img',
            src,
            alt: t('analysis.previewAlt', { frame: currentFrame }),
            draggable: false,
            onError: () => setFailed(true),
          }),
          failed ? h('div', { className: 'dva-preview-empty' }, t('analysis.previewTitle')) : null),
        h('div', { className: 'dva-preview-body' },
          h('div', { className: 'dva-preview-meta' },
            h('span', null, frameLabel),
            hasFrames ? h('span', { className: 'dva-mono' }, currentFrame + ' / ' + frameCount) : null),
          h('div', { className: 'dva-preview-actions' },
            h('button', {
              type: 'button',
              className: 'dva-btn dva-btn-primary dva-btn-sm',
              disabled: frameDisabled,
              title: !chatUsable ? chatReason.primary : t('analysis.analyzeFrame'),
              onClick: onAnalyzeFrame,
            }, h(IconFrameSearch, { size: 14 }), t('analysis.analyzeFrame')),
            h('button', {
              type: 'button',
              className: 'dva-btn dva-btn-sm',
              disabled: rangeDisabled,
              title: !chatUsable ? chatReason.primary : !bounds ? t('analysis.noRange') : t('analysis.analyzeRange'),
              onClick: onAnalyzeRange,
            }, h(IconRange, { size: 14 }), t('analysis.analyzeRange'))),
          h('p', { className: 'dva-preview-hint' }, frameHint)))
    }

    // ------------------------------------------------------------------- chat --

    function ModelTag(props) {
      const label = props.model && typeof props.model === 'object'
        ? [props.model.provider, props.model.model].filter(part => typeof part === 'string' && part.length > 0).join(' / ')
        : ''
      if (label.length === 0) return null
      return h('span', { className: 'dva-msg-tag', title: label }, label)
    }

    function MessageMeta(props) {
      const { t, model, mode, frames, unsaved } = props
      const list = Array.isArray(frames) ? frames.filter(frame => frame && Number.isFinite(frame.index)) : []
      const frameText = list.length > 1
        ? t('analysis.framesUsed', { count: list.length })
        : list.length === 1 ? t('analysis.frameUsed', { frame: list[0].index }) : ''
      return h('div', { className: 'dva-msg-meta' },
        h(ModelTag, { model }),
        h('span', { className: 'dva-msg-tag' }, mode === 'range' ? t('analysis.modeRange') : t('analysis.modeFrame')),
        frameText.length > 0 ? h('span', null, frameText) : null,
        unsaved ? h('span', { className: 'dva-msg-tag' }, t('analysis.unsaved')) : null)
    }

    function ChatPanel(props) {
      const {
        t, snapshot, chatUsable, chatReason, history, historyStatus, historyError,
        onRetryHistory, pending, draft, onDraftChange, onSend, onStop, busy,
        onResolveChat, resolving, bounds,
      } = props
      const bodyRef = useRef(null)
      const textareaRef = useRef(null)
      const scrollKey = [
        history.length,
        pending && pending.assistant ? pending.assistant.status : '',
        pending && pending.assistant && typeof pending.assistant.text === 'string' ? pending.assistant.text.length : 0,
      ].join('|')

      useEffect(() => {
        const node = bodyRef.current
        if (node) node.scrollTop = node.scrollHeight
      }, [scrollKey])

      function insertQuickPrompt(text) {
        onDraftChange(text)
        const node = textareaRef.current
        if (node && typeof node.focus === 'function') node.focus()
      }

      function onComposerKeyDown(event) {
        const composing = (event.nativeEvent && event.nativeEvent.isComposing) || event.isComposing
        if (event.key !== 'Enter' || event.shiftKey || composing) return
        event.preventDefault()
        if (!busy && chatUsable && draft.trim().length > 0) onSend(draft.trim())
      }

      const modelText = chatModelLabel(snapshot) || t('analysis.modelUnknown')
      const placeholder = bounds ? t('analysis.composerPlaceholderRange') : t('analysis.composerPlaceholderFrame')

      const historyNodes = history.map((record, index) => {
        const key = record && typeof record.id === 'string' && record.id.length > 0 ? record.id : 'analysis-' + index
        const question = analysisRecordLabel(t, record)
        const answer = record && typeof record.answer === 'string' ? record.answer : ''
        const model = record && record.model && typeof record.model === 'object' ? record.model : null
        const mode = record && record.mode === 'range' ? 'range' : 'frame'
        const frames = historyMetaFrames(record)
        return h(React.Fragment, { key },
          h('div', { className: 'dva-msg', 'data-role': 'user' },
            h('div', { className: 'dva-msg-bubble' }, question)),
          h('div', { className: 'dva-msg', 'data-role': 'assistant' },
            h('div', { className: 'dva-msg-bubble' }, answer),
            h(MessageMeta, { t, model, mode, frames, unsaved: record && record.unsaved === true })))
      })

      let pendingNodes = null
      if (pending) {
        const assistant = pending.assistant || { text: '', status: 'streaming' }
        const errorInfo = assistant.status === 'error' && assistant.error ? describeError(t, assistant.error) : null
        const hasText = typeof assistant.text === 'string' && assistant.text.length > 0
        const showBubble = hasText || assistant.status === 'streaming'
        pendingNodes = h(React.Fragment, null,
          h('div', { className: 'dva-msg', 'data-role': 'user' },
            h('div', { className: 'dva-msg-bubble' }, pending.question)),
          h('div', { className: 'dva-msg', 'data-role': 'assistant' },
            showBubble
              ? h('div', { className: 'dva-msg-bubble' },
                hasText ? assistant.text : null,
                assistant.status === 'streaming' && !hasText
                  ? h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--dsw-alias-label-tertiary)' } },
                    h(Spinner), t('analysis.thinking'))
                  : null,
                assistant.status === 'streaming' && hasText
                  ? h('span', { className: 'dva-cursor', 'aria-hidden': 'true' })
                  : null)
              : null,
            errorInfo ? h('div', { className: 'dva-msg-error' }, errorInfo.text) : null,
            assistant.status === 'stopped' ? h('div', { className: 'dva-msg-stopped' }, t('analysis.stopped')) : null,
            h(MessageMeta, {
              t,
              model: assistant.model,
              mode: pending.mode,
              frames: assistant.frames,
              unsaved: false,
            })))
      }

      const showEmpty = history.length === 0 && !pending && historyStatus !== 'loading' && chatUsable
      const sendDisabled = !chatUsable || busy || draft.trim().length === 0

      return h('section', { className: 'dva-chat dva-card', 'aria-label': t('analysis.chatTitle') },
        h('div', { className: 'dva-chat-head' },
          h('h2', { className: 'dva-chat-title' }, t('analysis.chatTitle')),
          h('span', { className: 'dva-chat-model', title: chatUsable ? modelText : chatReason.primary },
            h('span', null, chatUsable ? modelText : chatReason.primary))),
        h('div', { className: 'dva-chat-body', ref: bodyRef, role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions text' },
          !chatUsable
            ? h('div', { className: 'dva-chat-notice' },
              h('div', { className: 'dva-chat-notice-title' }, chatReason.primary),
              chatReason.detail ? h('div', { className: 'dva-chat-notice-body' }, chatReason.detail) : null,
              h('div', { className: 'dva-chat-notice-actions' },
                h('button', {
                  type: 'button',
                  className: 'dva-btn dva-btn-sm',
                  disabled: resolving,
                  onClick: onResolveChat,
                }, resolving ? h(Spinner) : h(IconRefresh, { size: 12 }),
                resolving ? t('analysis.resolving') : t('analysis.resolve'))))
            : null,
          historyStatus === 'loading' && history.length === 0
            ? h('div', { className: 'dva-chat-history-state' }, h(Spinner), t('analysis.historyLoading'))
            : null,
          historyStatus === 'error'
            ? h('div', { className: 'dva-chat-history-state' },
              h('span', { className: 'dva-msg-error' }, t('analysis.historyError')),
              historyError ? h('span', null, describeError(t, historyError).text) : null,
              h('button', { type: 'button', className: 'dva-btn dva-btn-sm', onClick: onRetryHistory }, t('common.retry')))
            : null,
          historyNodes,
          pendingNodes,
          showEmpty ? h('div', { className: 'dva-chat-empty' }, t('analysis.chatEmpty')) : null),
        h('div', { className: 'dva-chat-compose' },
          h('div', { className: 'dva-chat-chips' },
            h('button', {
              type: 'button',
              className: 'dva-chip-btn',
              disabled: busy || !chatUsable,
              onClick: () => insertQuickPrompt(t('analysis.quickFrame')),
            }, t('analysis.quickFrame')),
            h('button', {
              type: 'button',
              className: 'dva-chip-btn',
              disabled: busy || !chatUsable,
              onClick: () => insertQuickPrompt(t('analysis.quickRange')),
            }, t('analysis.quickRange')),
            h('button', {
              type: 'button',
              className: 'dva-chip-btn',
              disabled: busy || !chatUsable,
              onClick: () => insertQuickPrompt(t('analysis.quickText')),
            }, t('analysis.quickText'))),
          h('div', { className: 'dva-chat-inputrow' },
            h('textarea', {
              ref: textareaRef,
              className: 'dva-textarea dva-chat-textarea',
              rows: 2,
              value: draft,
              placeholder,
              disabled: !chatUsable || busy,
              onChange: event => onDraftChange(event.target.value),
              onKeyDown: onComposerKeyDown,
            }),
            busy
              ? h('button', {
                type: 'button',
                className: 'dva-btn dva-btn-danger dva-chat-send',
                onClick: onStop,
              }, h(IconStop, { size: 14 }), t('analysis.stop'))
              : h('button', {
                type: 'button',
                className: 'dva-btn dva-btn-primary dva-chat-send',
                disabled: sendDisabled,
                onClick: () => { if (!sendDisabled) onSend(draft.trim()) },
              }, h(IconSend, { size: 14 }), t('analysis.send')))))
    }

    function AgentHintCard(props) {
      const { t, video, currentFrame, currentTime, fps, bounds } = props
      const [copyState, setCopyState] = useState('idle')
      const promptRef = useRef(null)
      const timerRef = useRef(null)
      useEffect(() => () => { if (timerRef.current !== null) clearTimeout(timerRef.current) }, [])

      const prompt = bounds && fps > 0
        ? t('agent.promptRange', {
          id: video.id,
          start: bounds.start,
          end: bounds.end,
          startTime: formatSeconds(bounds.start / fps),
          endTime: formatSeconds(bounds.end / fps),
        })
        : t('agent.promptFrame', {
          id: video.id,
          frame: currentFrame,
          time: formatSeconds(currentTime),
        })

      function markCopied(ok) {
        setCopyState(ok ? 'copied' : 'failed')
        if (timerRef.current !== null) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          setCopyState('idle')
        }, 2200)
      }

      async function copyPrompt() {
        let ok = false
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          try {
            await navigator.clipboard.writeText(prompt)
            ok = true
          } catch {
            ok = false
          }
        }
        if (!ok) {
          const node = promptRef.current
          if (node && typeof node.select === 'function') {
            try {
              node.focus()
              node.select()
              ok = typeof document !== 'undefined' && typeof document.execCommand === 'function' && document.execCommand('copy')
            } catch {
              ok = false
            }
          }
        }
        markCopied(ok)
      }

      return h('section', { className: 'dva-agent dva-card', 'aria-label': t('agent.title') },
        h('div', { className: 'dva-agent-head' },
          h('span', { className: 'dva-agent-icon' }, h(IconSparkle, { size: 15 })),
          h('h2', { className: 'dva-agent-title' }, t('agent.title'))),
        h('p', { className: 'dva-agent-body' }, t('agent.body')),
        h('div', { className: 'dva-agent-prompt' },
          h('span', { className: 'dva-agent-prompt-label' }, t('agent.promptLabel')),
          h('pre', { className: 'dva-agent-prompt-text' }, prompt),
          h('textarea', {
            ref: promptRef,
            className: 'dva-visually-hidden',
            readOnly: true,
            tabIndex: -1,
            'aria-hidden': 'true',
            value: prompt,
          })),
        h('div', { className: 'dva-agent-actions' },
          h('button', {
            type: 'button',
            className: 'dva-btn dva-btn-sm',
            onClick: copyPrompt,
          }, copyState === 'copied' ? h(IconCheck, { size: 13 }) : h(IconCopy, { size: 13 }),
          copyState === 'copied'
            ? t('agent.copied')
            : copyState === 'failed' ? t('common.copyFailed') : t('agent.copy'))))
    }

    // -------------------------------------------------------------- workspace --

    function VideoStatusCard(props) {
      const { t, video, pending, onRetry, onCancel } = props
      const active = isActiveStatus(video.status)
      const running = active && video.status !== 'queued'
      const failed = video.status === 'failed' || video.status === 'canceled'
      const uploading = video.status === 'uploading'
      const uploadPercent = finiteNumber(video.uploadProgress)
      const percent = uploading && uploadPercent !== null ? uploadPercent : finiteNumber(video.progress) !== null ? Number(video.progress) : 0
      const title = failed
        ? t('workspace.failedTitle')
        : running ? t('workspace.progressTitle') : t('workspace.queuedTitle')
      const body = failed
        ? t('workspace.failedBody')
        : running ? t('workspace.progressBody') : t('workspace.queuedBody')
      const message = video.error && typeof video.error.message === 'string' && video.error.message.length > 0
        ? video.error.message
        : typeof video.message === 'string' ? video.message : ''
      const busy = pending === video.id

      return h('section', { className: 'dva-card dva-workspace-progress' },
        h('div', { className: 'dva-workspace-progress-head' },
          h(Chip, { tone: statusTone(video.status) }, t(statusKey(video.status))),
          h('h2', { className: 'dva-workspace-progress-title' }, title)),
        h('p', { className: 'dva-workspace-progress-body' }, body),
        running
          ? h(React.Fragment, null,
            h(ProgressBar, { value: percent }),
            h('div', { className: 'dva-workspace-progress-meta' },
              h('span', null, uploading ? t('workspace.uploading', { percent: formatPercent(percent) }) : t('workspace.progress', { percent: formatPercent(percent) })),
              h('span', null, videoTitle(video, t))))
          : null,
        message.length > 0 ? h('p', { className: 'dva-state-detail' }, message) : null,
        h('div', { className: 'dva-workspace-progress-actions' },
          failed
            ? h('button', {
              type: 'button',
              className: 'dva-btn dva-btn-primary dva-btn-sm',
              disabled: busy,
              onClick: () => onRetry(video),
            }, busy ? h(Spinner) : h(IconRefresh, { size: 13 }), t('workspace.retry'))
            : null,
          active || video.status === 'queued'
            ? h('button', {
              type: 'button',
              className: 'dva-btn dva-btn-sm',
              disabled: busy,
              onClick: () => onCancel(video),
            }, busy ? h(Spinner) : null, t('library.cancel'))
            : null))
    }

    function Workspace(props) {
      const {
        t, video, snapshot, videos, selectedId, onSelect, onDelete, onCancel, onRetry,
        pendingVideoId, setActivity, applySnapshot, notify, onUnauthorized, getLanguage,
      } = props
      const ready = isReady(video)
      const playback = useVideoPlayback(video)
      const previewFrame = usePreviewFrame(playback.currentFrame, playback.playing)
      const [range, setRange] = useState(null)
      const bounds = rangeBounds(range, playback.frameCount)
      const [history, setHistory] = useState([])
      const [historyStatus, setHistoryStatus] = useState('idle')
      const [historyError, setHistoryError] = useState(null)
      const [historyToken, setHistoryToken] = useState(0)
      const [draft, setDraft] = useState('')
      const [pending, setPending] = useState(null)
      const [streaming, setStreaming] = useState(false)
      const [resolving, setResolving] = useState(false)
      const streamingRef = useRef(false)
      const aliveRef = useRef(true)
      const streamAbortRef = useRef(null)
      const workspaceRef = useRef(null)
      const chatReason = chatAvailability(t, snapshot)
      const chatUsable = chatReason.usable
      const canAnalyze = ready && chatUsable && !streaming

      useEffect(() => () => {
        aliveRef.current = false
        if (streamAbortRef.current) {
          try {
            streamAbortRef.current.abort()
          } catch {
            // ignore
          }
          streamAbortRef.current = null
        }
        setActivity(false)
      }, [setActivity])

      useEffect(() => {
        if (!ready) {
          setHistoryStatus('idle')
          return undefined
        }
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        let active = true
        setHistoryStatus('loading')
        setHistoryError(null)
        fetch(ANALYSES_URL + '?id=' + encodeURIComponent(video.id), {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller ? controller.signal : undefined,
        }).then(async response => {
          if (response.status === 401) {
            if (active) onUnauthorized()
            return null
          }
          const payload = await readJson(response)
          if (!response.ok || payload === null || payload.ok === false) throw makeApiError(payload, response.status)
          return payload
        }).then(payload => {
          if (!active || payload === null) return
          const items = Array.isArray(payload.items) ? payload.items.filter(item => item && typeof item === 'object') : []
          setHistory(items)
          setHistoryStatus('ready')
        }).catch(cause => {
          if (!active || !cause || cause.name === 'AbortError') return
          setHistoryStatus('error')
          setHistoryError(cause instanceof Error ? cause : attachNetworkCode(cause))
        })
        return () => {
          active = false
          if (controller) {
            try {
              controller.abort()
            } catch {
              // ignore
            }
          }
        }
      }, [video.id, ready, historyToken, onUnauthorized])

      useEffect(() => {
        if (!range || playback.frameCount <= 0) return
        const max = playback.frameCount - 1
        if (range.start > max || range.end > max || range.start < 0 || range.end < 0) {
          setRange({ start: clamp(range.start, 0, max), end: clamp(range.end, 0, max) })
        }
      }, [playback.frameCount, range])

      function updateRange(start, end) {
        if (playback.frameCount <= 0) return
        const max = playback.frameCount - 1
        const nextStart = clamp(Math.trunc(Number(start) || 0), 0, max)
        const nextEnd = clamp(Math.trunc(Number(end) || 0), 0, max)
        setRange({ start: Math.min(nextStart, nextEnd), end: Math.max(nextStart, nextEnd) })
      }

      function markIn() {
        if (playback.frameCount <= 0) return
        const frame = playback.currentFrame
        const max = playback.frameCount - 1
        const span = Math.max(1, Math.round((playback.fps || 25) * 2))
        setRange(previous => {
          const end = previous && Number.isFinite(previous.end)
            ? clamp(previous.end, 0, max)
            : Math.min(max, frame + span)
          return { start: Math.min(frame, Math.max(0, end)), end: Math.max(0, end) }
        })
      }

      function markOut() {
        if (playback.frameCount <= 0) return
        const frame = playback.currentFrame
        const max = playback.frameCount - 1
        const span = Math.max(1, Math.round((playback.fps || 25) * 2))
        setRange(previous => {
          const start = previous && Number.isFinite(previous.start)
            ? clamp(previous.start, 0, max)
            : Math.max(0, frame - span)
          return { start, end: Math.max(start, Math.min(frame, max)) }
        })
      }

      function updateAssistant(patch) {
        if (!aliveRef.current) return
        setPending(previous => previous
          ? Object.assign({}, previous, { assistant: Object.assign({}, previous.assistant, patch) })
          : previous)
      }

      async function runAnalysis(options) {
        if (!ready || streamingRef.current) return
        if (!chatUsable) return
        const mode = options.mode === 'range' ? 'range' : 'frame'
        const requestRange = mode === 'range' ? bounds : null
        if (mode === 'range' && !requestRange) return
        if (mode === 'frame' && playback.frameCount <= 0 && playback.fps <= 0) return
        const question = typeof options.question === 'string' ? options.question.trim() : ''
        const displayQuestion = question.length > 0
          ? question
          : mode === 'range'
            ? t('analysis.userRangeQuestion', { start: requestRange.start, end: requestRange.end })
            : t('analysis.userFrameQuestion', { frame: playback.currentFrame })
        const mediaQuestion = question.length > 0
          ? question
          : mode === 'range' ? t('analysis.defaultRangeQuestion') : t('analysis.defaultFrameQuestion')
        const frameInfo = mode === 'range'
          ? { range: requestRange, frame: playback.currentFrame }
          : { frame: playback.currentFrame }
        const requestBody = analyzeRequestBody(video, mode, frameInfo, mediaQuestion, getLanguage())
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        streamAbortRef.current = controller
        streamingRef.current = true
        setStreaming(true)
        setActivity(true)
        setPending({
          question: displayQuestion,
          mode,
          range: requestRange,
          frame: mode === 'frame' ? playback.currentFrame : null,
          assistant: { text: '', status: 'streaming', model: null, frames: [], error: null },
        })
        let text = ''
        let model = null
        let frames = []
        let doneEvent = null
        try {
          const response = await fetch(ANALYZE_URL, {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(requestBody),
            signal: controller ? controller.signal : undefined,
          })
          if (!aliveRef.current) return
          if (response.status === 401) {
            onUnauthorized()
            throw Object.assign(new Error(t('auth.body')), { code: 'unauthorized', status: 401 })
          }
          if (!response.ok) {
            const payload = await readJson(response)
            throw makeApiError(payload, response.status)
          }
          if (!response.body || typeof response.body.getReader !== 'function') {
            throw Object.assign(new Error(t('error.hint.streamUnsupported')), { code: 'stream-unsupported', status: 0 })
          }
          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ''
          let closed = false
          while (!closed) {
            const step = await reader.read()
            if (step.done) break
            buffer += decoder.decode(step.value, { stream: true })
            let boundary = buffer.indexOf('\n\n')
            while (boundary !== -1) {
              const chunk = buffer.slice(0, boundary)
              buffer = buffer.slice(boundary + 2)
              boundary = buffer.indexOf('\n\n')
              const dataLines = []
              for (const line of chunk.split('\n')) {
                if (line.indexOf('data:') === 0) dataLines.push(line.slice(5).trimStart())
              }
              if (dataLines.length === 0) continue
              let event = null
              try {
                event = JSON.parse(dataLines.join('\n'))
              } catch {
                event = null
              }
              if (!event || typeof event !== 'object') continue
              if (event.type === 'start') {
                const provider = typeof event.provider === 'string' ? event.provider : ''
                const modelId = typeof event.model === 'string' ? event.model : ''
                model = provider.length > 0 || modelId.length > 0 ? { provider, model: modelId } : null
                if (Array.isArray(event.frames)) {
                  frames = event.frames
                    .filter(item => item && finiteNumber(item.index) !== null)
                    .map(item => ({ index: Math.trunc(Number(item.index)), time: finiteNumber(item.t) }))
                }
                updateAssistant({ model, frames })
              } else if (event.type === 'delta') {
                if (typeof event.text === 'string' && event.text.length > 0) {
                  text += event.text
                  updateAssistant({ text })
                }
              } else if (event.type === 'done') {
                doneEvent = event
                if (typeof event.text === 'string' && event.text.length > 0) {
                  text = event.text
                  updateAssistant({ text })
                }
                if (event.model && typeof event.model === 'object') {
                  const provider = typeof event.model.provider === 'string' ? event.model.provider : ''
                  const modelId = typeof event.model.model === 'string' ? event.model.model : ''
                  if (provider.length > 0 || modelId.length > 0) {
                    model = { provider, model: modelId }
                    updateAssistant({ model })
                  }
                }
                closed = true
              } else if (event.type === 'error') {
                const info = event.error && typeof event.error === 'object' ? event.error : {}
                const failure = new Error(typeof info.message === 'string' && info.message.length > 0 ? info.message : t('analysis.error'))
                failure.code = typeof info.code === 'string' ? info.code : 'chat-failed'
                throw failure
              }
            }
          }
          if (controller && controller.signal.aborted) {
            throw Object.assign(new Error('aborted'), { name: 'AbortError' })
          }
          if (text.trim().length === 0) {
            throw Object.assign(new Error(t('error.hint.chatEmpty')), { code: 'chat-empty', status: 0 })
          }
          const record = {
            id: doneEvent && typeof doneEvent.analysisId === 'string' ? doneEvent.analysisId : null,
            createdAt: Date.now(),
            mode,
            question: mediaQuestion,
            answer: text,
            model,
            frames,
            language: requestBody.language,
            unsaved: !doneEvent || !doneEvent.analysisId,
          }
          if (aliveRef.current) {
            setHistory(previous => previous.concat([record]))
            setPending(null)
          }
        } catch (cause) {
          if (!aliveRef.current) return
          const aborted = !!(cause && cause.name === 'AbortError') || !!(controller && controller.signal.aborted)
          if (aborted) {
            if (text.trim().length > 0) {
              setHistory(previous => previous.concat([{
                id: null,
                createdAt: Date.now(),
                mode,
                question: mediaQuestion,
                answer: text,
                model,
                frames,
                language: requestBody.language,
                unsaved: true,
              }]))
            }
            setPending(null)
          } else {
            if (cause && cause.status === 401) onUnauthorized()
            updateAssistant({
              status: 'error',
              error: {
                code: cause && typeof cause.code === 'string' ? cause.code : 'chat-failed',
                message: cause && typeof cause.message === 'string' ? cause.message : '',
              },
            })
          }
        } finally {
          streamingRef.current = false
          streamAbortRef.current = null
          if (aliveRef.current) {
            setStreaming(false)
            setActivity(false)
          }
        }
      }

      function stopAnalysis() {
        const controller = streamAbortRef.current
        if (controller) {
          try {
            controller.abort()
          } catch {
            // ignore
          }
        }
      }

      function sendFromComposer(question) {
        if (!canAnalyze) return
        const mode = bounds ? 'range' : 'frame'
        setDraft('')
        void runAnalysis({ mode, range: bounds, question })
      }

      function analyzeCurrentFrame() {
        if (!canAnalyze) return
        const question = draft.trim()
        setDraft('')
        void runAnalysis({ mode: 'frame', question })
      }

      function analyzeSelectedRange() {
        if (!canAnalyze || !bounds) return
        const question = draft.trim()
        setDraft('')
        void runAnalysis({ mode: 'range', range: bounds, question })
      }

      async function resolveChat() {
        if (resolving) return
        setResolving(true)
        try {
          const result = await postAction('resolve_chat', {})
          if (!aliveRef.current) return
          if (result && result.snapshot) applySnapshot(result.snapshot)
          notify('success', t('toast.chatResolved'))
        } catch (cause) {
          if (!aliveRef.current) return
          if (cause && cause.status === 401) onUnauthorized()
          notify('error', describeError(t, cause).text)
        } finally {
          if (aliveRef.current) setResolving(false)
        }
      }

      function onWorkspaceKeyDown(event) {
        if (!ready || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
        const target = event.target || {}
        const tag = typeof target.tagName === 'string' ? target.tagName.toLowerCase() : ''
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable) return
        if (typeof target.closest === 'function' && target.closest('[role="slider"]')) return
        if (event.key === ',' || event.key === '.') {
          event.preventDefault()
          playback.stepFrame(event.key === ',' ? -1 : 1)
          return
        }
        if (event.key === ' ' || event.key === 'Spacebar') {
          event.preventDefault()
          playback.togglePlay()
          return
        }
        if (event.key === 'ArrowLeft') {
          event.preventDefault()
          playback.seekBy(-1)
          return
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault()
          playback.seekBy(1)
        }
      }

      function focusWorkspace(event) {
        const target = event.target
        if (!target || !target.closest) return
        if (target.closest('input, textarea, select, button, a, [role="slider"], [contenteditable="true"]')) return
        const node = workspaceRef.current
        if (node && typeof node.focus === 'function') {
          try {
            node.focus({ preventScroll: true })
          } catch {
            // ignore
          }
        }
      }

      const workspaceProps = {
        className: 'dva-workspace',
        'data-mode': ready ? 'ready' : 'status',
        ref: workspaceRef,
        tabIndex: 0,
        role: 'group',
        'aria-label': t('workspace.label'),
        onKeyDown: onWorkspaceKeyDown,
        onMouseDown: focusWorkspace,
      }

      if (!ready) {
        return h('div', workspaceProps,
          h('div', { className: 'dva-col dva-col-library' },
            h(Library, {
              t,
              videos,
              selectedId,
              pending: pendingVideoId,
              onSelect,
              onDelete,
              onCancel,
              onRetry,
            })),
          h('div', { className: 'dva-col dva-col-centre' },
            h(VideoStatusCard, {
              t,
              video,
              pending: pendingVideoId,
              onRetry,
              onCancel,
            })))
      }

      return h('div', workspaceProps,
        h('div', { className: 'dva-col dva-col-library' },
          h(Library, {
            t,
            videos,
            selectedId,
            pending: pendingVideoId,
            onSelect,
            onDelete,
            onCancel,
            onRetry,
          })),
        h('div', { className: 'dva-col dva-col-centre' },
          h(PlayerCard, { t, video, playback }),
          h('section', { className: 'dva-card dva-editor' },
            h('div', { className: 'dva-editor-head' },
              h('h2', { className: 'dva-editor-title' }, t('timeline.label')),
              bounds
                ? h('span', { className: 'dva-range-summary' },
                  t('range.summary', {
                    start: bounds.start,
                    end: bounds.end,
                    frames: rangeFrameCount(bounds),
                    seconds: formatSeconds(rangeSeconds(bounds, playback.fps)),
                  }))
                : null),
            h(Timeline, {
              t,
              duration: playback.duration,
              frameCount: playback.frameCount,
              currentFrame: playback.currentFrame,
              range,
              onSeekFrame: playback.seekToFrame,
              onRangeChange: updateRange,
              disabled: !ready || playback.frameCount <= 0,
            }),
            h(RangeBar, {
              t,
              fps: playback.fps,
              frameCount: playback.frameCount,
              currentFrame: playback.currentFrame,
              range,
              onSeekFrame: playback.seekToFrame,
              onMarkIn: markIn,
              onMarkOut: markOut,
              onClear: () => setRange(null),
            }))),
        h('div', { className: 'dva-col dva-col-analysis' },
          h(PreviewCard, {
            t,
            video,
            frameCount: playback.frameCount,
            currentFrame: playback.currentFrame,
            currentTime: playback.currentTime,
            previewFrame,
            bounds,
            busy: streaming,
            chatUsable,
            chatReason,
            onAnalyzeFrame: analyzeCurrentFrame,
            onAnalyzeRange: analyzeSelectedRange,
          }),
          h(ChatPanel, {
            t,
            snapshot,
            chatUsable,
            chatReason,
            history,
            historyStatus,
            historyError,
            onRetryHistory: () => setHistoryToken(token => token + 1),
            pending,
            draft,
            onDraftChange: setDraft,
            onSend: sendFromComposer,
            onStop: stopAnalysis,
            busy: streaming,
            onResolveChat: resolveChat,
            resolving,
            bounds,
          }),
          h(AgentHintCard, {
            t,
            video,
            currentFrame: playback.currentFrame,
            currentTime: playback.currentTime,
            fps: playback.fps,
            bounds,
          })))
    }

    // -------------------------------------------------------------------- app --

    function AppHeader(props) {
      const { t, snapshot, refreshing, disabled, onRefresh, onOpenSettings, onOpenImport } = props
      const capabilities = snapshot && snapshot.capabilities && typeof snapshot.capabilities === 'object' ? snapshot.capabilities : {}
      const ffmpeg = capabilities.ffmpeg && typeof capabilities.ffmpeg === 'object' ? capabilities.ffmpeg : null
      const chatReason = chatAvailability(t, snapshot)
      const modelLabel = chatModelLabel(snapshot)
      const ffmpegError = ffmpeg && typeof ffmpeg.error === 'string' ? ffmpeg.error : ''
      const chatTitle = chatReason.usable
        ? modelLabel.length > 0 ? t('header.visionReady', { model: modelLabel }) : t('header.visionMissing')
        : chatReason.primary + (chatReason.detail ? ' · ' + chatReason.detail : '')
      return h('header', { className: 'dva-header' },
        h('div', { className: 'dva-brand' },
          h('span', { className: 'dva-logo' }, h(IconVideo, { size: 23 })),
          h('div', { className: 'dva-titlewrap' },
            h('h1', { className: 'dva-title' }, t('app.title')),
            h('p', { className: 'dva-subtitle' }, t('app.subtitle')))),
        h('div', { className: 'dva-header-actions' },
          h('div', { className: 'dva-chips' },
            snapshot && ffmpeg
              ? h(Chip, {
                tone: ffmpeg.ok === true ? 'success' : 'error',
                title: ffmpeg.ok === true ? (ffmpeg.version || '') : ffmpegError,
              }, ffmpeg.ok === true ? t('header.ffmpegReady') : t('header.ffmpegMissing'))
              : null,
            snapshot
              ? h(Chip, {
                tone: chatReason.usable ? 'success' : 'warn',
                title: chatTitle,
              }, chatReason.usable && modelLabel.length > 0 ? t('header.visionReady', { model: modelLabel }) : t('header.visionMissing'))
              : null),
          h(IconButton, {
            title: refreshing ? t('header.refreshing') : t('header.refresh'),
            variant: 'subtle',
            disabled: !!disabled || refreshing,
            onClick: onRefresh,
          }, refreshing ? h(Spinner) : h(IconRefresh)),
          h(IconButton, {
            title: t('header.settings'),
            variant: 'subtle',
            disabled: !!disabled,
            onClick: onOpenSettings,
          }, h(IconSettings)),
          h('button', {
            type: 'button',
            className: 'dva-btn dva-btn-primary',
            disabled: !!disabled,
            onClick: onOpenImport,
          }, h(IconPlus, { size: 15 }), t('header.import'))))
    }

    function App(props) {
      const { t, getLanguage } = props
      const {
        snapshot,
        status,
        loadError,
        stale,
        refreshing,
        unauthorized,
        refresh,
        applySnapshot,
        setActivity,
        wake,
        setUnauthorized,
      } = useWorkspaceState()
      const { toasts, push: pushToast, dismiss: dismissToast } = useToasts()
      const [selectedId, setSelectedId] = useState(null)
      const [importRequest, setImportRequest] = useState(null)
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [pendingVideoId, setPendingVideoId] = useState(null)
      const [quickBusy, setQuickBusy] = useState(null)
      const aliveRef = useRef(true)
      useEffect(() => () => { aliveRef.current = false }, [])
      const handleUnauthorized = useCallback(() => setUnauthorized(true), [setUnauthorized])

      const videos = snapshot && Array.isArray(snapshot.videos) ? snapshot.videos.filter(video => video && typeof video.id === 'string') : []
      const selected = videos.find(video => video.id === selectedId) || null

      useEffect(() => {
        if (videos.length === 0) {
          if (selectedId !== null) setSelectedId(null)
          return
        }
        if (selectedId !== null && videos.some(video => video.id === selectedId)) return
        const preferred = videos.find(video => isReady(video)) || videos[0]
        setSelectedId(preferred ? preferred.id : null)
      }, [videos, selectedId])

      const perform = useCallback(async (action, payload) => {
        try {
          const data = await postAction(action, payload)
          if (data && data.snapshot) applySnapshot(data.snapshot)
          return data
        } catch (cause) {
          if (!aliveRef.current) return null
          if (cause && cause.status === 401) setUnauthorized(true)
          pushToast('error', describeError(t, cause).text)
          return null
        }
      }, [applySnapshot, pushToast, setUnauthorized, t])

      const handleImported = useCallback(payload => {
        if (!aliveRef.current) return
        if (payload && payload.snapshot) applySnapshot(payload.snapshot)
        const video = payload && payload.video && typeof payload.video === 'object' ? payload.video : null
        if (video && typeof video.id === 'string') setSelectedId(video.id)
        pushToast('success', t('toast.imported', { title: video ? videoTitle(video, t) : t('common.untitled') }))
        setImportRequest(null)
        wake()
      }, [applySnapshot, pushToast, t, wake])

      const handleQuickImport = useCallback(async (kind, value) => {
        if (quickBusy || !aliveRef.current) return
        setQuickBusy(kind)
        try {
          const data = await perform(kind === 'url' ? 'import_url' : 'import_path', kind === 'url' ? { url: value } : { path: value })
          if (!data || !aliveRef.current) return
          const video = data.video && typeof data.video === 'object' ? data.video : null
          if (video && typeof video.id === 'string') setSelectedId(video.id)
          pushToast('success', t('toast.imported', { title: video ? videoTitle(video, t) : t('common.untitled') }))
          wake()
        } finally {
          if (aliveRef.current) setQuickBusy(null)
        }
      }, [perform, pushToast, quickBusy, t, wake])

      const handleDelete = useCallback(async video => {
        if (!video || !aliveRef.current) return false
        setPendingVideoId(video.id)
        try {
          const data = await perform('delete', { id: video.id })
          if (!data) return false
          pushToast('success', t('toast.deleted', { title: videoTitle(video, t) }))
          return true
        } finally {
          if (aliveRef.current) setPendingVideoId(null)
        }
      }, [perform, pushToast, t])

      const handleCancel = useCallback(async video => {
        if (!video || !aliveRef.current) return null
        setPendingVideoId(video.id)
        try {
          const data = await perform('cancel', { id: video.id })
          if (!data) return null
          pushToast('success', t('toast.canceled', { title: videoTitle(video, t) }))
          return data
        } finally {
          if (aliveRef.current) setPendingVideoId(null)
        }
      }, [perform, pushToast, t])

      const handleRetry = useCallback(async video => {
        if (!video || !aliveRef.current) return null
        setPendingVideoId(video.id)
        try {
          const data = await perform('retry', { id: video.id })
          if (!data) return null
          pushToast('success', t('toast.retried'))
          wake()
          return data
        } finally {
          if (aliveRef.current) setPendingVideoId(null)
        }
      }, [perform, pushToast, t, wake])

      const reloadPage = useCallback(() => {
        if (typeof window !== 'undefined' && window.location && typeof window.location.reload === 'function') window.location.reload()
      }, [])

      const styleNode = h('style', null, CSS)
      const toastNode = h(ToastStack, { t, toasts, onDismiss: dismissToast })
      const headerProps = {
        t,
        snapshot,
        refreshing,
        disabled: unauthorized || snapshot === null,
        onRefresh: refresh,
        onOpenSettings: () => setSettingsOpen(true),
        onOpenImport: () => setImportRequest({ tab: 'upload' }),
      }

      if (unauthorized) {
        return h('div', { className: 'dva-page' },
          styleNode,
          h('div', { className: 'dva-shell' },
            h(AppHeader, headerProps),
            h('section', { className: 'dva-card dva-state-card' },
              h('h2', { className: 'dva-state-title' }, t('auth.title')),
              h('p', { className: 'dva-state-body' }, t('auth.body')),
              h('button', { type: 'button', className: 'dva-btn dva-btn-primary', onClick: reloadPage },
                h(IconRefresh, { size: 14 }), t('auth.refresh')))),
          toastNode)
      }

      if (status === 'loading' && snapshot === null) {
        return h('div', { className: 'dva-page' },
          styleNode,
          h('div', { className: 'dva-shell' },
            h(AppHeader, headerProps),
            h('div', { className: 'dva-skeleton', 'data-variant': 'header' }),
            h('div', { className: 'dva-skeleton' }),
            h('div', { className: 'dva-skeleton', 'data-variant': 'list' })),
          toastNode)
      }

      if (status === 'error' && snapshot === null) {
        const info = loadError ? describeError(t, loadError) : { primary: t('error.title'), detail: '', text: t('error.body') }
        return h('div', { className: 'dva-page' },
          styleNode,
          h('div', { className: 'dva-shell' },
            h(AppHeader, headerProps),
            h('section', { className: 'dva-card dva-state-card' },
              h('span', { className: 'dva-agent-icon' }, h(IconAlert, { size: 16 })),
              h('h2', { className: 'dva-state-title' }, t('error.title')),
              h('p', { className: 'dva-state-body' }, t('error.body')),
              h('p', { className: 'dva-state-detail' }, info.text),
              h('button', {
                type: 'button',
                className: 'dva-btn dva-btn-primary',
                disabled: refreshing,
                onClick: refresh,
              }, refreshing ? h(Spinner) : h(IconRefresh, { size: 14 }), t('error.retry')))),
          toastNode)
      }

      const settingsNode = settingsOpen && snapshot && !unauthorized
        ? h(SettingsDialog, {
          t,
          snapshot,
          onClose: () => setSettingsOpen(false),
          onUnauthorized: handleUnauthorized,
          applySnapshot,
          notify: pushToast,
        })
        : null
      const importNode = importRequest && !unauthorized
        ? h(ImportDialog, {
          t,
          snapshot,
          initial: importRequest,
          onClose: () => setImportRequest(null),
          onImported: handleImported,
          notify: pushToast,
          onUnauthorized: handleUnauthorized,
        })
        : null

      let bodyNode = null
      if (videos.length === 0) {
        bodyNode = h(EmptyState, {
          t,
          snapshot,
          onOpenImport: request => setImportRequest(request || { tab: 'upload' }),
          onQuickImport: handleQuickImport,
          quickBusy,
        })
      } else if (selected) {
        const workspaceKey = selected.id + ':' + (isReady(selected) ? 'ready:' + String(selected.readyAt || '') : 'pending')
        bodyNode = h(Workspace, {
          key: workspaceKey,
          t,
          video: selected,
          snapshot,
          videos,
          selectedId,
          onSelect: setSelectedId,
          onDelete: handleDelete,
          onCancel: handleCancel,
          onRetry: handleRetry,
          pendingVideoId,
          setActivity,
          applySnapshot,
          notify: pushToast,
          onUnauthorized: handleUnauthorized,
          getLanguage,
        })
      } else {
        bodyNode = h('div', { className: 'dva-skeleton' })
      }

      return h('div', { className: 'dva-page' },
        styleNode,
        h('div', { className: 'dva-shell' },
          h(AppHeader, headerProps),
          stale ? h('div', { className: 'dva-banner', role: 'status' }, h(IconAlert, { size: 14 }), t('header.stale')) : null,
          h('div', { className: 'dva-body' }, bodyNode)),
        toastNode,
        importNode,
        settingsNode)
    }

    // ------------------------------------------------------------- registration --

    function SidebarIcon() {
      return h(Svg, { size: 18, strokeWidth: 1.7 },
        h('rect', { key: 'screen', x: 3, y: 5.5, width: 18, height: 13, rx: 2.6 }),
        h('path', { key: 'play', d: 'M10.2 9.4c0-.5.5-.8 1-.5l3.6 2.1c.4.3.4.8 0 1l-3.6 2.1c-.5.3-1 0-1-.5z', fill: 'currentColor', stroke: 'none' }),
        h('path', { key: 'scan', d: 'M7.5 16.6v.9M10.5 15.9v1.6M13.5 17.2v.3M16.5 15.9v1.6' }))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(function () {
          return ctx.locale.register(NS, { zh: ZH, en: EN })
        }, 'video-analyzer: dictionaries')
        const t = typeof ctx.locale.bind === 'function'
          ? ctx.locale.bind(NS)
          : function (key, params) { return translate(ZH, key, params) }
        const getLanguage = function () {
          try {
            const current = typeof ctx.locale.getLocale === 'function' ? ctx.locale.getLocale() : null
            return current && current.active === 'en' ? 'en' : 'zh'
          } catch {
            return 'zh'
          }
        }
        ctx.slots.inject('main', function () {
          return ctx.slots.register({
            name: 'main',
            key: PANEL_ID,
            locale: NS,
          }, function VideoAnalyzerPanel() {
            return h(App, { t, getLanguage })
          })
        })
        ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 12,
            locale: NS,
            label: function () {
              return t('panel')
            },
          }, SidebarIcon)
        })
      },
    }
  },
})
