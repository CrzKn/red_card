/**
 * v0.2 Client half: a right-sidebar panel registered into the Harness UI.
 *
 * This is a real React slot component — no iframe, no second React root, and
 * no `require()` of any Harness Client package. The panel talks to the Host
 * over the plugin's own same-origin loopback route (/api/red-card).
 *
 * Shape follows the formal contracts in
 * `dsh-client-ui-sidebar-right/README.md` (Extension seats) and
 * `src/client/tab-registry.ts`, plus `dsh-client-ui-theme` token sheets.
 * @module
 */
window.__ModuleLoader__.load({
  id: '@local/red-card',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = '@local/red-card'
    const TAB_ID = NS
    const TAB_KIND = 'red-card'
    const API = '/api/red-card'
    const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
    const IMAGE_W = 1080
    const IMAGE_H = 1440
    const MIN_BOX = 80

    /** Inline placeholder for a thumbnail whose route has gone stale. */
    const BROKEN_IMAGE = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="128">'
      + '<rect x="1" y="1" width="94" height="126" rx="6" fill="none" stroke="currentColor" stroke-opacity=".35"/>'
      + '<text x="48" y="70" text-anchor="middle" font-size="20" fill="currentColor" fill-opacity=".5">?</text></svg>')

    const zh = {
      'tab.title': 'red_card',
      'guide.description': '选模板、写文案、实时预览，一键生成 1080×1440 轮播 PNG。',
      'section.template': '1 · 选择模板',
      'section.upload': '2 · 上传自己的模板',
      'section.copy': '3 · 编辑文案',
      'section.preview': '4 · 预览与生成',
      'label.refresh': '刷新',
      'label.openFolder': '打开文件夹',
      'label.uploadTemplate': '上传模板',
      'label.uploadTitle': '上传自己的模板',
      'label.close': '关闭',
      'status.folderOpened': '已打开用户模板文件夹',
      'err.folderOpen': '打开文件夹失败',
      'label.retry': '重试',
      'label.dismiss': '关闭提示',
      'label.uploadFile': '背景图',
      'label.templateName': '模板名称',
      'label.textBox': '文字区坐标',
      'label.saveTemplate': '保存到模板库',
      'label.deleteTemplate': '删除',
      'label.builtin': '内置',
      'label.user': '我的',
      'label.cover': '封面（可选，留空则无封面）',
      'label.body': '正文',
      'label.importDoc': '上传文档解析正文',
      'hint.importDoc': '支持 .docx / .txt / .md / .html（暂不支持 PDF），解析后填入上方正文框，仍可继续编辑。',
      'status.imported': '已导入 {name}（{n} 字），正文已填入，可继续编辑。',
      'err.docEmpty': '文档中没有可提取的文字',
      'label.manualPages': '用 --- 单独成行手动分页',
      'label.inputMode': '输入模式',
      'mode.text': '模式 A · 原文自动切页',
      'mode.manual': '模式 B · 手动分页（---）',
      'mode.raw': '原文出图 · 标题加粗、清洗 Markdown',
      'desc.text': '把正文按字数和段落自动切成多页，文字原样保留，适合已经写好的短文。',
      'desc.manual': '用 --- 单独成行手动分隔每一页，精确控制每页内容，适合你已编排好的逐页文案。',
      'desc.raw': '整篇文章原样粘贴：# / ## 标题自动放大加粗、** / > / ` 等符号剥离、正文一字不改；默认整条不跨页，字号 40 左右可把长文排进 18 页，字数上限留空则完全按排版高度装页。',
      'label.fontSize': '正文字号（px）',
      'label.maxChars': '每页字数软上限（可留空）',
      'hint.raw': '把整篇文章原文粘贴进来：# / ## 标题自动放大加粗、** / > / ` 等符号剥离，正文一字不改；默认整条不跨页，字号 40 左右可把长文压进 18 页。字数上限留空则完全按排版高度装页。',
      'label.titleScale': '标题倍率',
      'label.titleBold': '标题加粗',
      'label.keepBlocks': '整条不跨页（推荐）',
      'label.distributeLines': '行距自动撑开（短页铺满卡片）',
      'hint.typography': '标题按「正文字号 × 倍率」放大；默认整条不跨页：一条放不下就整条移到下一页，不会把一条拆成两页；行距撑开可消除短页底部的留白。均为排版优化，不改正文文字。',
      'label.showPageNumber': '显示页码',
      'label.outputDir': '输出目录',
      'label.chooseFolder': '选择文件夹',
      'status.folderPicked': '已选择输出目录：{path}',
      'err.pickerNoService': '当前环境不支持原生文件夹选择，请在输入框中手动填写绝对路径。',
      'label.preview': '生成预览',
      'label.generate': '生成 PNG',
      'label.prev': '上一页',
      'label.next': '下一页',
      'label.hashtags': '话题标签（不会画到图上）',
      'label.copy': '复制',
      'label.copyBody': '复制正文内容',
      'label.copyPaths': '复制全部路径',
      'label.page': '页',
      'label.of': '/',
      'label.lines': '行数',
      'label.library': '模板库目录',
      'alt.preview': '第 {n} 页预览',
      'alt.page': '第 {n} 页成品',
      'hint.hashtags': '#号开头的话题是发布元数据，渲染前会自动剥离，并单独列在下方。',
      'hint.hashtagsGenerated': '#话题是发布元数据，已单独列在这里，没有出现在任何一张图片上。',
      'hint.upload': '上传整张设计好的图，插件会自动识别中央留白卡片并填好坐标；识别不准时可手动微调下面四个数字。',
      'label.autoDetect': '自动识别',
      'label.relocate': '校正文本框',
      'status.detecting': '正在识别留白区域…',
      'status.detected': '已自动识别文字区，可手动微调坐标。',
      'status.notDetected': '没找到明显的留白卡片，请手动填写坐标。',
      'status.relocated': '文字区已校正。',
      'status.relocateFailed': '这张图没识别出留白卡片，保留原坐标。',
      'label.detectedTag': '自动',
      'label.boxEditor': '文字区标框',
      'hint.boxEditor': '拖动蓝框或四角手柄，让它贴合图片中的留白卡片。松手后自动刷新预览——所框即所得。',
      'label.resuggest': '自动建议位置',
      'label.saveBox': '保存此位置',
      'section.style': '文字样式',
      'hint.style': '设置选中模板的文字字号、颜色与字体；改动后自动刷新预览，点「保存样式」写回模板库，之后用这个模板出图都生效。',
      'label.styleFontFamily': '字体',
      'label.styleFontSize': '字号（px）',
      'label.styleColor': '文字颜色',
      'label.saveStyle': '保存样式',
      'label.fontPreview': '字体预览',
      'preview.sample': 'red_card Abc 123 样张',
      'status.styleSaved': '文字样式已保存到模板库，之后用这个模板出图都会用它。',
      'status.styleBuiltin': '内置模板样式不能改写；请上传为自己的模板后再保存样式。',
      'label.noBox': '此模板没有背景图（纯色空白模板无需标框）。',
      'label.editorPlaceholder': '选中一张模板，或先在下方上传图片，即可在此拖动标框。',
      'status.boxSaved': '文字区位置已保存，之后用这个模板出图都会用这里。',
      'status.resuggested': '已给出建议位置，请拖动核对后点「保存此位置」。',
      'status.resuggestFailed': '没有识别出明显的留白卡片，请手动拖动蓝框。',
      'status.livePreview': '预览已按当前标框刷新',
      'status.builtinNoSave': '内置模板的位置不能改写；请上传为自己的模板后再保存标框。',
      'hint.output': '留空则写到插件数据目录下带时间戳的子目录（每次生成互不覆盖）；也可填工作区绝对路径。',
      'status.loading': '正在读取模板库…',
      'status.working': '处理中…',
      'status.previewReady': '预览已生成',
      'status.generated': 'PNG 已生成',
      'status.fontAdjusted': '已动态调整正文字号：{from}px → {to}px，全文 {n} 页已适配上限。',
      'done.title': '生成完成',
      'done.body': '已生成 {n} 页 PNG 图片。',
      'done.dir': '保存位置：{dir}',
      'status.saved': '模板已保存',
      'status.deleted': '模板已删除',
      'status.copied': '已复制到剪贴板',
      'status.empty': '模板库为空，或刚才的读取失败了。',
      'status.attachmentSkipped': '原图暂存到附件库这一步没成功，模板本身已按上传的图片保存，不影响出图。',
      'status.stale': '文案或模板已修改，请重新点「生成预览」/「生成 PNG」。',
      'err.needText': '请先填写正文',
      'err.onlyTags': '正文只有 #话题 标签，剥离后没有可渲染的内容',
      'err.needFile': '请选择图片并填写模板名称',
      'err.tooLarge': '图片超过 20 MiB，请压缩后再上传',
      'err.badImageType': '只支持 PNG / JPEG / WebP 图片',
      'err.emptyPreview': '还没有预览，先点「生成预览」',
      'err.network': '无法连接插件接口',
      'err.timeout': '请求超时，请重试',
      'err.badResponse': '接口返回异常',
      'err.backendNotReady': '插件后端未就绪（返回的不是 JSON）。请重载会话或重新启用插件后再试。',
      'err.readImage': '读取图片失败',
      'placeholder.cover': '例如：周末最值得做的 5 件小事',
      'placeholder.body': '在这里粘贴/编辑正文。空行分段，插件会按段落自动切页；勾选手动分页后，用单独一行的 --- 分页。',
      'placeholder.raw': '把整篇文章原文粘贴到这里，Markdown 符号会自动去掉、文字保持原样。',
      'placeholder.auto': '留空自动',
      'placeholder.name': '例如：米色手账',
      'placeholder.outputDir': '留空使用默认目录',
    }
    const en = {
      'tab.title': 'RedBook Cards',
      'guide.description': 'Pick a template, edit the copy, preview, then export 1080×1440 carousel PNGs.',
      'section.template': '1 · Template',
      'section.upload': '2 · Upload your own',
      'section.copy': '3 · Copywriting',
      'section.preview': '4 · Preview & export',
      'label.refresh': 'Refresh',
      'label.openFolder': 'Open folder',
      'label.uploadTemplate': 'Upload template',
      'label.uploadTitle': 'Upload your own template',
      'label.close': 'Close',
      'status.folderOpened': 'Opened the user templates folder',
      'err.folderOpen': 'Could not open the folder',
      'label.retry': 'Retry',
      'label.dismiss': 'Dismiss',
      'label.uploadFile': 'Background',
      'label.templateName': 'Template name',
      'label.textBox': 'Text box',
      'label.saveTemplate': 'Save to library',
      'label.deleteTemplate': 'Delete',
      'label.builtin': 'Built-in',
      'label.user': 'Mine',
      'label.cover': 'Cover (optional)',
      'label.body': 'Body',
      'label.importDoc': 'Import document',
      'hint.importDoc': 'Supports .docx / .txt / .md / .html (PDF not yet), fills the body box above — still editable.',
      'status.imported': 'Imported {name} ({n} chars). Body filled — keep editing as needed.',
      'err.docEmpty': 'No extractable text in the document',
      'label.manualPages': 'Split pages with --- on its own line',
      'label.inputMode': 'Input mode',
      'mode.text': 'Mode A · auto-paginate raw text',
      'mode.manual': 'Mode B · manual pages (---)',
      'mode.raw': 'Raw article · bold headings, strip Markdown',
      'desc.text': 'Splits the body into pages automatically by length and paragraphs, keeping the wording unchanged — best for short text you have already written.',
      'desc.manual': 'Put --- on its own line to separate pages by hand for precise control — best for page-by-page copy you have already arranged.',
      'desc.raw': 'Paste a whole article as-is: # / ## headings become enlarged and bold, ** / > / ` markers are stripped, the wording stays byte-for-byte; a font size around 40 fits a long article into 18 pages. Leave the char cap blank to auto-estimate from font size.',
      'label.fontSize': 'Body font size (px)',
      'label.maxChars': 'Chars per page (soft cap, optional)',
      'hint.raw': 'Paste a whole article: # / ## headings become enlarged & bold, ** / > / ` markers are stripped, the wording stays byte-for-byte; paragraphs are never split across cards by default, and a font size around 40 fits a long article into 18 pages. Leave the char cap blank to pack purely by laid-out height.',
      'label.titleScale': 'Heading scale',
      'label.titleBold': 'Bold headings',
      'label.keepBlocks': 'Keep each paragraph whole (recommended)',
      'label.distributeLines': 'Spread lines (fill short pages)',
      'hint.typography': 'Headings scale to "body size × scale". By default a paragraph is never split across two cards: if it does not fit, it moves whole to the next card. Line spreading removes the blank band at the bottom of sparse pages. Layout only — the wording is untouched.',
      'label.showPageNumber': 'Show page numbers',
      'label.outputDir': 'Output directory',
      'label.chooseFolder': 'Choose folder',
      'status.folderPicked': 'Output directory set to: {path}',
      'err.pickerNoService': 'Native folder picking is unavailable here — please type an absolute path in the field.',
      'label.preview': 'Preview',
      'label.generate': 'Export PNGs',
      'label.prev': 'Previous',
      'label.next': 'Next',
      'label.hashtags': 'Hashtags (never drawn)',
      'label.copy': 'Copy',
      'label.copyBody': 'Copy body text',
      'label.copyPaths': 'Copy all paths',
      'label.page': 'Page',
      'label.of': '/',
      'label.lines': 'Lines',
      'label.library': 'Library dir',
      'alt.preview': 'Preview of page {n}',
      'alt.page': 'Exported page {n}',
      'hint.hashtags': '#hashtags are publishing metadata: stripped before rendering and listed below separately.',
      'hint.hashtagsGenerated': 'These #hashtags are publishing metadata — listed here, never drawn on any page.',
      'hint.upload': 'Upload the fully designed image; the plugin detects the central blank card and fills the coordinates. Adjust the four numbers below if needed.',
      'label.autoDetect': 'Auto-detect',
      'label.relocate': 'Fix text box',
      'status.detecting': 'Detecting the blank area…',
      'status.detected': 'Blank text area detected — fine-tune the coordinates below if needed.',
      'status.notDetected': 'No clear blank card found; please enter the coordinates manually.',
      'status.relocated': 'Text box adjusted.',
      'status.relocateFailed': 'No blank card detected on this image; original coordinates kept.',
      'label.detectedTag': 'auto',
      'label.boxEditor': 'Text-box editor',
      'hint.boxEditor': 'Drag the blue frame or its four corners to fit the blank card. The preview refreshes on release — what you frame is what you get.',
      'label.resuggest': 'Suggest position',
      'label.saveBox': 'Save this position',
      'section.style': 'Text style',
      'hint.style': 'Set the selected template’s font size, colour and family; the preview refreshes on change. Click “Save style” to persist to the library so future exports with this template use it.',
      'label.styleFontFamily': 'Font family',
      'label.styleFontSize': 'Font size (px)',
      'label.styleColor': 'Text colour',
      'label.saveStyle': 'Save style',
      'label.fontPreview': 'Font preview',
      'preview.sample': 'The quick brown fox 小红书 123',
      'status.styleSaved': 'Text style saved to the library; future exports with this template will use it.',
      'status.styleBuiltin': 'Built-in template styles cannot be changed; upload your own template to save a style.',
      'label.noBox': 'This template has no background image (the plain blank template needs no box).',
      'label.editorPlaceholder': 'Select a template or upload an image below to drag a text box here.',
      'status.boxSaved': 'Text-box position saved; future exports with this template will use it.',
      'status.resuggested': 'Suggested a position — drag to check, then click “Save this position”.',
      'status.resuggestFailed': 'No clear blank card found; please drag the blue frame manually.',
      'status.livePreview': 'Preview refreshed for the current box',
      'status.builtinNoSave': 'Built-in template positions cannot be changed; upload your own template to save a box.',
      'hint.output': 'Leave empty to write into a timestamped subfolder of the plugin data dir (each export keeps its own files); or enter an absolute workspace path.',
      'status.loading': 'Loading template library…',
      'status.working': 'Working…',
      'status.previewReady': 'Preview ready',
      'status.generated': 'PNGs generated',
      'status.fontAdjusted': 'Body font auto-adjusted: {from}px → {to}px; all {n} pages now fit the limit.',
      'done.title': 'Generation complete',
      'done.body': '{n} PNG page(s) generated.',
      'done.dir': 'Saved to: {dir}',
      'status.saved': 'Template saved',
      'status.deleted': 'Template deleted',
      'status.copied': 'Copied',
      'status.empty': 'The template library is empty, or the last read failed.',
      'status.attachmentSkipped': 'Staging the original into the attachment store failed; the template itself was saved from the uploaded image and exporting still works.',
      'status.stale': 'Copy or template changed — click Preview / Export PNGs again.',
      'err.needText': 'Please enter body text first',
      'err.onlyTags': 'The body has only #hashtags; nothing renderable remains after stripping them',
      'err.needFile': 'Pick an image and enter a template name',
      'err.tooLarge': 'Image is larger than 20 MiB — please compress it first',
      'err.badImageType': 'Only PNG / JPEG / WebP images are supported',
      'err.emptyPreview': 'No preview yet — click Preview first',
      'err.network': 'Could not reach the plugin API',
      'err.timeout': 'Request timed out, please retry',
      'err.badResponse': 'Unexpected API response',
      'err.backendNotReady': 'Plugin backend is not ready (the response was not JSON). Reload the session or re-enable the plugin, then try again.',
      'err.readImage': 'Could not read the image',
      'placeholder.cover': 'e.g. 5 small things worth doing this weekend',
      'placeholder.body': 'Paste or edit the body here. Blank lines separate paragraphs; the plugin auto-paginates. With manual paging, use a line containing only ---.',
      'placeholder.raw': 'Paste the whole article here — Markdown markers are stripped and the wording is kept as-is.',
      'placeholder.auto': 'auto',
      'placeholder.name': 'e.g. Cream journal',
      'placeholder.outputDir': 'Leave empty to use the default directory',
    }

    /**
     * Every color resolves through a real `--dsw-*` token first, then another
     * real token, then a last-resort literal. The alias tokens flip with the
     * light/dark palette; the blue accent follows the design-system business
     * primary (falls back to the static blue sheet).
     * Sizes are relative (`em`) so the panel follows the user's text-size
     * setting (`--dsh-content-font-size`) instead of pinning 13/12/11 px.
     */
    const CSS = `
.rb-root{
--rb-fg:var(--dsw-alias-label-primary,var(--dsw-static-neutral-bluish-1000,#1a1a1a));
--rb-muted:var(--dsw-alias-label-secondary,var(--dsw-static-neutral-bluish-700,#6b7280));
--rb-surface:var(--dsw-alias-bg-layer-1,var(--dsw-static-neutral-bluish-00,#fff));
--rb-soft:var(--dsw-alias-bg-layer-2,var(--dsw-alias-bg-layer-1,#f7f7f8));
--rb-border:var(--dsw-alias-border-l3,var(--dsw-static-neutral-200,#e4e4e7));
--rb-accent:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500,#2563eb));
--rb-on-accent:var(--dsw-alias-label-on-color,var(--dsw-static-neutral-bluish-00,#fff));
--rb-danger:var(--dsw-alias-state-error-primary,var(--dsw-static-red-600,#dc2626));
--rb-danger-soft:var(--dsw-alias-interactive-bg-hover-danger,var(--dsw-static-red-50,#fff1f2));
--rb-radius:var(--dsw-radius-sm,8px);
box-sizing:border-box;position:relative;height:100%;overflow-y:auto;padding:8px 12px 28px;
color:var(--rb-fg);font-family:inherit;font-size:var(--dsh-content-font-size,14px);line-height:1.5}
.rb-root.rb-modal-open{overflow:hidden}
.rb-root *,.rb-root *::before,.rb-root *::after{box-sizing:border-box}
.rb-sec{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:16px 0 8px;font-size:.86em;font-weight:600;letter-spacing:.02em;color:var(--rb-muted)}
.rb-sec>span:first-child{min-width:0}
.rb-sec-action{flex:none}
.rb-sec-actions{display:inline-flex;align-items:center;gap:6px}
.rb-module{border-top:1px solid var(--rb-border);margin-top:14px}
.rb-module:first-of-type{border-top:0;margin-top:0}
.rb-module>.rb-sec{margin-top:10px}
.rb-sec-toggle{display:inline-flex;align-items:center;gap:6px;min-width:0;background:none;border:0;padding:0;color:inherit;font:inherit;letter-spacing:inherit;cursor:pointer;text-align:left}
.rb-sec-toggle:hover{color:var(--rb-fg)}
.rb-sec-toggle:focus-visible{outline:2px solid var(--rb-accent);outline-offset:2px;border-radius:3px}
.rb-chevron{flex:none;display:inline-block;width:.62em;height:.62em;border-right:2px solid var(--rb-muted);border-bottom:2px solid var(--rb-muted);transform:rotate(45deg);margin:0 6px 3px 2px;transition:transform .15s ease}
.rb-module[data-open="false"] .rb-chevron{transform:rotate(-45deg)}
.rb-module-body{padding-bottom:2px}
.rb-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rb-field{display:flex;flex-direction:column;gap:5px;margin:8px 0;min-width:0}
.rb-field>label{font-size:.86em;color:var(--rb-muted)}
.rb-field-label-row{display:flex;align-items:center;gap:8px}
.rb-field-label-row>label{font-size:.86em;color:var(--rb-muted)}
.rb-field-label-row>.rb-btn{margin-left:auto;flex:none}
.rb-hint{font-size:.79em;color:var(--rb-muted);margin:4px 0 0}
.rb-import{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px}
.rb-import .rb-hint{margin:0;flex:1 1 200px}
.rb-input,.rb-textarea{width:100%;min-width:0;padding:7px 9px;border:1px solid var(--rb-border);border-radius:var(--rb-radius);background:transparent;color:var(--rb-fg);font:inherit;font-size:.93em;outline:none}
.rb-input::placeholder,.rb-textarea::placeholder{color:var(--rb-muted);opacity:.7}
.rb-input:focus,.rb-textarea:focus{border-color:var(--dsw-alias-state-business-primary,var(--rb-accent));box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,transparent))}
.rb-textarea{min-height:132px;resize:vertical;line-height:1.6}
.rb-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 12px;border:1px solid var(--rb-border);border-radius:var(--rb-radius);background:transparent;color:var(--rb-fg);font:inherit;font-size:.93em;cursor:pointer;white-space:nowrap}
.rb-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,var(--rb-soft))}
.rb-btn:disabled{opacity:.5;cursor:not-allowed}
.rb-btn-primary{background:var(--rb-accent);border-color:var(--rb-accent);color:var(--rb-on-accent);font-weight:600}
.rb-btn-primary:hover:not(:disabled){filter:brightness(.94)}
.rb-btn-mini{padding:3px 8px;font-size:.79em}
.rb-btn-danger{color:var(--rb-danger)}
.rb-check{display:flex;align-items:center;gap:6px;font-size:.86em;color:var(--rb-muted);cursor:pointer}
.rb-tpls{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
.rb-tpl{position:relative;min-width:0;overflow:hidden;border:2px solid transparent;border-radius:var(--rb-radius);padding:3px;background:transparent;cursor:pointer;text-align:left}
.rb-tpl:hover{border-color:var(--rb-border)}
.rb-tpl[data-selected="true"]{border-color:var(--rb-accent)}
.rb-tpl img{display:block;width:100%;max-width:100%;height:auto;border-radius:6px;background:var(--rb-soft);color:var(--rb-muted)}
.rb-tpl-meta{display:flex;align-items:center;gap:4px;margin-top:4px}
.rb-tpl-name{flex:1;min-width:0;font-size:.79em;color:var(--rb-fg);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rb-tpl-tag{flex:none;padding:1px 4px;border-radius:4px;background:var(--rb-soft);color:var(--rb-muted);font-size:.71em}
.rb-tpl-actions{position:absolute;top:6px;right:6px;display:flex;gap:4px}
.rb-tpl-del,.rb-tpl-fix{padding:1px 6px;border-radius:4px;border:1px solid var(--rb-border);background:var(--rb-surface);color:var(--rb-muted);font-size:.79em;cursor:pointer;line-height:1.3}
.rb-tpl-del:hover:not(:disabled){color:var(--rb-danger);border-color:var(--rb-danger)}
.rb-tpl-fix:hover:not(:disabled){color:var(--rb-accent);border-color:var(--rb-accent)}
.rb-tpl-del:disabled,.rb-tpl-fix:disabled{opacity:.5;cursor:not-allowed}
.rb-preview{display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:10px;padding:12px;border:1px solid var(--rb-border);border-radius:var(--rb-radius);background:transparent}
.rb-preview img{display:block;max-width:100%;width:100%;max-width:240px;height:auto;border-radius:6px;background:var(--rb-soft);color:var(--rb-muted)}
.rb-pager{display:flex;align-items:center;gap:10px;font-size:.86em;color:var(--rb-muted)}
.rb-notice,.rb-warning,.rb-error{margin:10px 0 0;padding:8px 10px;border-radius:var(--rb-radius);font-size:.86em;white-space:pre-wrap}
.rb-notice{border:1px solid var(--rb-border);color:var(--rb-fg)}
.rb-warning{display:flex;align-items:flex-start;gap:8px;border:1px solid var(--rb-border);background:var(--rb-soft);color:var(--rb-muted)}
.rb-warning-close{margin-left:auto;flex:none;border:0;background:transparent;color:inherit;cursor:pointer;font-size:1.1em;line-height:1}
.rb-error{border:1px solid var(--rb-danger);background:var(--rb-danger-soft);color:var(--rb-danger)}
.rb-stale{margin:8px 0 0;font-size:.79em;color:var(--rb-muted)}
.rb-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.rb-tag{padding:2px 8px;border-radius:999px;border:1px solid var(--rb-border);font-size:.79em;color:var(--rb-fg)}
.rb-files{margin:8px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:5px}
.rb-file{display:flex;align-items:center;gap:8px;font-size:.79em;color:var(--rb-muted);word-break:break-all}
.rb-file img{width:44px;height:auto;border-radius:4px;border:1px solid var(--rb-border);flex:none;background:var(--rb-soft);color:var(--rb-muted)}
.rb-spinner{display:inline-block;width:10px;height:10px;border:2px solid var(--rb-border);border-top-color:var(--rb-accent);border-radius:50%;animation:rb-spin .7s linear infinite}
@keyframes rb-spin{to{transform:rotate(360deg)}}
.rb-path{font-size:.79em;color:var(--rb-muted);word-break:break-all;margin-top:6px}
.rb-grid4{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.rb-grid4 .rb-input{padding:6px}
.rb-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.rb-grid2 .rb-input{padding:6px;width:100%}
.rb-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.rb-grid3 .rb-input{padding:6px;width:100%}
.rb-swatch{flex:none;width:34px;height:32px;padding:2px;border:1px solid var(--rb-border);border-radius:var(--rb-radius);background:var(--rb-soft);cursor:pointer}
.rb-color-row{display:flex;align-items:center;gap:8px}
.rb-color-row .rb-input{flex:1;min-width:0}
.rb-font-preview{margin-top:8px;padding:10px 12px;border:1px solid var(--rb-border);border-radius:var(--rb-radius);background:var(--rb-soft);overflow:hidden}
.rb-font-preview-label{display:block;margin-bottom:6px;font-size:.78em;color:var(--rb-muted)}
.rb-font-preview-sample{display:block;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rb-modes{display:flex;flex-wrap:wrap;gap:6px 12px;margin:2px 0 4px}
.rb-mode{display:inline-flex;align-items:center;gap:5px;font-size:.82em;color:var(--rb-muted);cursor:pointer}
.rb-mode input{margin:0}
.rb-mode-desc{display:block;margin:8px 0 0;padding:8px 11px;border-left:3px solid var(--rb-muted);border-radius:0 var(--rb-radius) var(--rb-radius) 0;background:var(--rb-soft);color:var(--rb-muted);line-height:1.55}
.rb-box-wrap{position:relative;width:100%;max-width:320px;margin:6px auto 0;line-height:0;user-select:none;touch-action:none}
.rb-box-stage{position:relative;width:100%;border:1px solid var(--rb-border);border-radius:var(--rb-radius);overflow:hidden;background:var(--rb-soft)}
.rb-box-stage>img{display:block;width:100%;height:auto;pointer-events:none}
.rb-box-frame{position:absolute;border:2px dashed var(--dsw-alias-state-business-primary,var(--rb-accent));background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--rb-accent)) 9%,transparent);cursor:move;touch-action:none}
.rb-box-h{position:absolute;width:14px;height:14px;border:2px solid var(--rb-on-accent);background:var(--dsw-alias-state-business-primary,var(--rb-accent));border-radius:3px;touch-action:none}
.rb-box-h[data-corner="nw"]{left:-8px;top:-8px;cursor:nwse-resize}
.rb-box-h[data-corner="ne"]{right:-8px;top:-8px;cursor:nesw-resize}
.rb-box-h[data-corner="sw"]{left:-8px;bottom:-8px;cursor:nesw-resize}
.rb-box-h[data-corner="se"]{right:-8px;bottom:-8px;cursor:nwse-resize}
.rb-box-coord{margin-top:6px;font-size:.76em;color:var(--rb-muted);text-align:center;font-variant-numeric:tabular-nums}
.rb-box-placeholder{display:flex;align-items:center;justify-content:center;min-height:120px;padding:16px;border:1px dashed var(--rb-border);border-radius:var(--rb-radius);color:var(--rb-muted);font-size:.82em;text-align:center;line-height:1.5}
.rb-empty{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:8px 0}
.rb-modal-backdrop{position:absolute;inset:0;z-index:1000;display:flex;align-items:flex-start;justify-content:center;padding:12px 10px;background:var(--dsw-alias-bg-mask,rgba(0,0,0,.45))}
.rb-modal-backdrop--fixed{position:fixed;align-items:center;padding:12px}
.rb-modal{position:relative;width:100%;max-width:100%;max-height:calc(100% - 8px);overflow-y:auto;padding:14px 14px 16px;border:1px solid var(--rb-border);border-radius:var(--rb-radius);background:var(--rb-surface);color:var(--rb-fg);box-shadow:0 12px 32px rgba(0,0,0,.28)}
.rb-modal-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px}
.rb-modal-title{font-size:1em;font-weight:600}
.rb-modal-close{flex:none;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--rb-border);border-radius:var(--rb-radius);background:transparent;color:var(--rb-muted);font-size:1.15em;line-height:1;cursor:pointer}
.rb-modal-close:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,var(--rb-soft));color:var(--rb-fg)}
.rb-done-icon{flex:none;width:34px;height:34px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:var(--dsw-alias-state-success-bg,var(--rb-soft));color:var(--dsw-alias-state-success-fg,var(--rb-accent));font-size:1.1em;font-weight:700}
.rb-done-head{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.rb-done-body{font-size:.9em;line-height:1.6}
.rb-done-dir{word-break:break-all;font-size:.82em;color:var(--rb-muted);margin-top:8px}
.rb-toast{position:fixed;left:50%;top:20%;transform:translateX(-50%);z-index:1100;display:inline-flex;align-items:center;gap:8px;max-width:min(90vw,360px);padding:9px 16px;border:1px solid var(--rb-border);border-radius:999px;background:var(--rb-surface);color:var(--rb-fg);box-shadow:0 8px 28px rgba(0,0,0,.24);font-size:.9em;line-height:1.4;pointer-events:none;animation:rb-toast-in .22s ease-out both}
.rb-toast--leaving{animation:rb-toast-out .45s ease-in both}
.rb-toast-icon{flex:none;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:var(--dsw-alias-state-success-bg,var(--rb-soft));color:var(--dsw-alias-state-success-fg,var(--rb-accent));font-size:.75em;font-weight:700}
@keyframes rb-toast-in{from{opacity:0;transform:translateX(-50%) translateY(-8px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}
@keyframes rb-toast-out{from{opacity:1;transform:translateX(-50%) translateY(0)}to{opacity:0;transform:translateX(-50%) translateY(-8px)}}
`

    function GuideIcon() {
      return h('svg', { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }),
        h('path', { d: 'M7 8h10M7 12h10M7 16h6' }))
    }

    function tabDefinition(copy) {
      return {
        id: TAB_ID,
        kind: TAB_KIND,
        keepMounted: true,
        priority: 'extension',
        title: () => copy('tab.title'),
        guide: [{
          id: 'open',
          order: 40,
          title: () => copy('tab.title'),
          description: () => copy('guide.description'),
          icon: GuideIcon,
        }],
      }
    }

    async function copyText(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text)
          return true
        }
      } catch { /* fall through */ }
      return false
    }

    return {
      // Short Client service names (not package ids) — mirrors the browser-view plugin.
      inject: ['slots', 'locale', 'sidebarRightTabs'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'red-card: locale')
        const translate = typeof ctx.locale.bind === 'function' ? ctx.locale.bind(NS) : null
        const copy = key => (translate ? translate(key) : undefined) ?? zh[key] ?? key
        /** Tiny {n} interpolation so all feedback strings stay in the locale table. */
        const fmt = (key, values) => {
          let out = copy(key)
          if (values) for (const [name, value] of Object.entries(values)) out = out.replaceAll(`{${name}}`, String(value))
          return out
        }
        ctx.effect(() => ctx.sidebarRightTabs.register(tabDefinition(copy)), 'red-card: tab type')

        /** Same-origin fetch with a timeout and a friendly non-JSON (SPA fallback) error. */
        async function api(path, options = {}) {
          const controller = new AbortController()
          const timer = setTimeout(() => controller.abort(), 120000)
          let response
          try {
            response = await fetch(API + path, { ...options, signal: controller.signal })
          } catch (error) {
            clearTimeout(timer)
            if (error && error.name === 'AbortError') throw new Error(copy('err.timeout'))
            throw new Error(`${copy('err.network')}：${error instanceof Error ? error.message : String(error)}`)
          }
          let raw
          try {
            raw = await response.text()
          } catch (error) {
            clearTimeout(timer)
            throw new Error(`${copy('err.network')}：${error instanceof Error ? error.message : String(error)}`)
          }
          clearTimeout(timer)
          const type = String(response.headers && response.headers.get ? response.headers.get('content-type') : '')
          if (!type.toLowerCase().includes('json')) throw new Error(copy('err.backendNotReady'))
          let data
          try { data = JSON.parse(raw) } catch { throw new Error(`${copy('err.badResponse')} (HTTP ${response.status})`) }
          if (!response.ok || data.ok === false) throw new Error(data.error || `HTTP ${response.status}`)
          return data
        }

        function readAsDataURL(file) {
          return new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.onerror = () => reject(new Error(copy('err.readImage')))
            reader.readAsDataURL(file)
          })
        }

        function onImageError(event) {
          const node = event.currentTarget
          if (node && node.src !== BROKEN_IMAGE) node.src = BROKEN_IMAGE
        }

        /**
         * A collapsible panel module: the whole header is a toggle button,
         * with an optional inline action (e.g. Refresh) kept beside it.
         * `open` is owned by Body's openModules state so it survives re-render.
         */
        function CollapsibleSection({ id, title, action, open, onToggle, children }) {
          return h('section', { className: 'rb-module', 'data-open': open ? 'true' : 'false' },
            h('div', { className: 'rb-sec' },
              h('button', {
                type: 'button',
                className: 'rb-sec-toggle',
                'aria-expanded': open ? 'true' : 'false',
                'aria-controls': `${TAB_ID}-module-${id}`,
                onClick: onToggle,
                title: title,
              },
                h('span', { className: 'rb-chevron', 'aria-hidden': 'true' }),
                h('span', null, title)),
              action ? h('span', { className: 'rb-sec-action' }, action) : null),
            open
              ? h('div', { id: `${TAB_ID}-module-${id}`, className: 'rb-module-body' }, children)
              : null)
        }

        /** A labelled field: useId() + htmlFor/aria-describedby associate the control. */
        function Field({ label, hint, action, children }) {
          const id = React.useId()
          const control = React.isValidElement(children)
            ? React.cloneElement(children, { id, 'aria-describedby': hint ? `${id}-hint` : undefined })
            : children
          return h('div', { className: 'rb-field' },
            h('div', { className: 'rb-field-label-row' },
              h('label', { htmlFor: id }, label),
              action || null),
            control,
            hint ? h('p', { className: 'rb-hint', id: `${id}-hint` }, hint) : null)
        }

        function Button({ children, onClick, disabled, primary, mini, danger, title, ...rest }) {
          return h('button', {
            type: 'button',
            className: ['rb-btn', primary ? 'rb-btn-primary' : '', mini ? 'rb-btn-mini' : '', danger ? 'rb-btn-danger' : ''].filter(Boolean).join(' '),
            onClick, disabled, title, ...rest,
          }, children)
        }

        function TemplateCard({ template, selected, onSelect, onDelete, onRelocate, busy, deleteLabel, relocateLabel, detectedLabel }) {
          return h('div', {
            className: 'rb-tpl',
            'data-selected': selected ? 'true' : 'false',
            'aria-pressed': selected ? 'true' : 'false',
            onClick: onSelect,
            role: 'button',
            tabIndex: 0,
            onKeyDown: event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect() }
            },
            title: template.description || template.name,
          },
            h('img', { src: template.thumbnail, alt: template.name, loading: 'lazy', onError: onImageError }),
            h('div', { className: 'rb-tpl-meta' },
              h('span', { className: 'rb-tpl-name' }, template.name),
              h('span', { className: 'rb-tpl-tag' }, copy(template.builtin ? 'label.builtin' : 'label.user')),
              template.detected ? h('span', { className: 'rb-tpl-tag' }, detectedLabel) : null),
            !template.builtin
              ? h('span', { className: 'rb-tpl-actions' },
                h('button', {
                  type: 'button', className: 'rb-tpl-fix',
                  'aria-label': `${relocateLabel} ${template.name}`,
                  title: relocateLabel, disabled: !!busy,
                  onClick: event => { event.stopPropagation(); onRelocate() },
                  onKeyDown: event => event.stopPropagation(),
                }, '⟳'),
                h('button', {
                  type: 'button', className: 'rb-tpl-del',
                  'aria-label': `${deleteLabel} ${template.name}`,
                  title: deleteLabel, disabled: !!busy,
                  onClick: event => { event.stopPropagation(); onDelete() },
                  onKeyDown: event => event.stopPropagation(),
                }, '×'))
              : null)
        }

        /**
         * WYSIWYG text-box editor. A draggable/resizable frame is drawn over the
         * real background at the exact library coordinates (normalized to the
         * 1080×1440 canvas). Pointer events are tracked on `window` so a drag
         * keeps working even when the cursor leaves the small frame. `onCommit`
         * fires once on pointer-up so the panel can refresh the preview.
         */
        function BoxEditor({ src, box, onChange, onCommit, disabled, onLoadError }) {
          const stageRef = React.useRef(null)
          const dragRef = React.useRef(null)
          const boxRef = React.useRef(box)
          boxRef.current = box
          const onChangeRef = React.useRef(onChange)
          onChangeRef.current = onChange
          const onCommitRef = React.useRef(onCommit)
          onCommitRef.current = onCommit

          React.useEffect(() => {
            const clamp = (value, low, high) => Math.max(low, Math.min(high, value))
            const onMove = event => {
              const drag = dragRef.current
              if (!drag || !stageRef.current) return
              event.preventDefault()
              const rect = stageRef.current.getBoundingClientRect()
              const scaleX = rect.width / IMAGE_W
              const scaleY = rect.height / IMAGE_H
              if (!scaleX || !scaleY) return
              const dx = (event.clientX - drag.startX) / scaleX
              const dy = (event.clientY - drag.startY) / scaleY
              const start = drag.startBox
              let next
              if (drag.mode === 'move') {
                next = {
                  x: Math.round(clamp(start.x + dx, 0, IMAGE_W - start.width)),
                  y: Math.round(clamp(start.y + dy, 0, IMAGE_H - start.height)),
                  width: start.width, height: start.height,
                }
              } else {
                let left = start.x, top = start.y
                let right = start.x + start.width, bottom = start.y + start.height
                if (drag.mode.includes('w')) left = clamp(start.x + dx, 0, right - MIN_BOX)
                if (drag.mode.includes('e')) right = clamp(start.x + start.width + dx, left + MIN_BOX, IMAGE_W)
                if (drag.mode.includes('n')) top = clamp(start.y + dy, 0, bottom - MIN_BOX)
                if (drag.mode.includes('s')) bottom = clamp(start.y + start.height + dy, top + MIN_BOX, IMAGE_H)
                next = { x: Math.round(left), y: Math.round(top), width: Math.round(right - left), height: Math.round(bottom - top) }
              }
              boxRef.current = next
              if (onChangeRef.current) onChangeRef.current(next)
            }
            const onUp = () => {
              if (!dragRef.current) return
              dragRef.current = null
              if (onCommitRef.current) onCommitRef.current(boxRef.current)
            }
            window.addEventListener('pointermove', onMove)
            window.addEventListener('pointerup', onUp)
            window.addEventListener('pointercancel', onUp)
            return () => {
              window.removeEventListener('pointermove', onMove)
              window.removeEventListener('pointerup', onUp)
              window.removeEventListener('pointercancel', onUp)
            }
          }, [])

          const startDrag = (event, mode) => {
            if (disabled) return
            event.preventDefault()
            event.stopPropagation()
            dragRef.current = { mode, startX: event.clientX, startY: event.clientY, startBox: { ...boxRef.current } }
          }

          return h('div', { className: 'rb-box-wrap' },
            h('div', { className: 'rb-box-stage', ref: stageRef },
              h('img', {
                src, alt: '', draggable: false,
                onError: onLoadError ? () => onLoadError() : onImageError,
              }),
              h('div', {
                className: 'rb-box-frame',
                style: {
                  left: `${(box.x / IMAGE_W) * 100}%`,
                  top: `${(box.y / IMAGE_H) * 100}%`,
                  width: `${(box.width / IMAGE_W) * 100}%`,
                  height: `${(box.height / IMAGE_H) * 100}%`,
                },
                onPointerDown: event => startDrag(event, 'move'),
              }, ['nw', 'ne', 'sw', 'se'].map(corner =>
                h('span', {
                  key: corner, className: 'rb-box-h', 'data-corner': corner,
                  onPointerDown: event => startDrag(event, corner),
                })))),
            h('div', { className: 'rb-box-coord' },
              `${Math.round(box.x)}, ${Math.round(box.y)} · ${Math.round(box.width)}×${Math.round(box.height)}`))
        }

        function Body(props) {
          const [templates, setTemplates] = React.useState([])
          const [defaults, setDefaults] = React.useState(null)
          const [defaultOutputDir, setDefaultOutputDir] = React.useState('')
          const [selectedId, setSelectedId] = React.useState('cream-note')
          const [cover, setCover] = React.useState('')
          const [text, setText] = React.useState('')
          // Three input modes: 'text' (mode A, raw auto-paginate), 'manual'
          // (mode B, --- separators), 'raw' (raw article with Markdown stripped).
          const [inputMode, setInputMode] = React.useState('text')
          const [maxChars, setMaxChars] = React.useState('')
          // Typography controls (mode C only). Defaults mirror DEFAULT_STYLE.
          const [titleScale, setTitleScale] = React.useState(1.35)
          const [titleBold, setTitleBold] = React.useState(true)
          const [keepBlocks, setKeepBlocks] = React.useState(true)
          const [distributeLines, setDistributeLines] = React.useState(true)
          // Phase-1 style editor (single text box): font size / colour / family
          // for the selected template. Loaded from the template's own style and
          // sent as a style override so preview/export are WYSIWYG.
          const [fonts, setFonts] = React.useState([])
          const [styleFontFamily, setStyleFontFamily] = React.useState('Microsoft YaHei')
          const [styleFontSize, setStyleFontSize] = React.useState(52)
          const [styleColor, setStyleColor] = React.useState('#2B2B2B')
          const [showPageNumber, setShowPageNumber] = React.useState(true)
          const [outputDir, setOutputDir] = React.useState('')
          // Upload form lives in a modal launched from the template section.
          const [uploadOpen, setUploadOpen] = React.useState(false)
          const [doneOpen, setDoneOpen] = React.useState(false)
          const [doneStyle, setDoneStyle] = React.useState(null)
          const rootRef = React.useRef(null)
          const [preview, setPreview] = React.useState(null)
          const [previewIndex, setPreviewIndex] = React.useState(0)
          const [generated, setGenerated] = React.useState(null)
          const [busy, setBusy] = React.useState('')
          const [error, setError] = React.useState('')
          const [notice, setNotice] = React.useState(copy('status.loading'))
          const [warning, setWarning] = React.useState('')
          const [stale, setStale] = React.useState(false)
          const [toast, setToast] = React.useState('')
          const [toastLeaving, setToastLeaving] = React.useState(false)
          const toastTimer = React.useRef(null)
          const toastOutTimer = React.useRef(null)
          const fileRef = React.useRef(null)
          const docRef = React.useRef(null)

          // Small transient success toast: show, then fade out and clear on its
          // own. Timers are refs so repeated clicks restart cleanly, and they are
          // cancelled on unmount to avoid setting state after the tab is closed.
          const showToast = message => {
            if (toastTimer.current) clearTimeout(toastTimer.current)
            if (toastOutTimer.current) clearTimeout(toastOutTimer.current)
            setToastLeaving(false)
            setToast(message)
            toastTimer.current = setTimeout(() => setToastLeaving(true), 2600)
            toastOutTimer.current = setTimeout(() => { setToast(''); setToastLeaving(false) }, 3100)
          }
          React.useEffect(() => () => {
            if (toastTimer.current) clearTimeout(toastTimer.current)
            if (toastOutTimer.current) clearTimeout(toastOutTimer.current)
          }, [])

          // Import an uploaded document (.docx/.txt/.md/.html) into the body
          // textarea. Parsing runs on the Host (see POST /api/.../import); the
          // panel only reads the file as a data URL and fills the text.
          const onImportDoc = async event => {
            const file = event && event.target && event.target.files && event.target.files[0]
            if (!file) return
            setBusy('import'); setError(''); setNotice(copy('status.working'))
            try {
              const dataUrl = await readAsDataURL(file)
              const data = await api('/import', {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ name: file.name, dataUrl }),
              })
              setText(data.text || '')
              markStale()
              setNotice(copy('status.imported').replace('{name}', data.filename || file.name).replace('{n}', String((data.text || '').length)))
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err)); setNotice('')
            } finally {
              setBusy('')
              if (docRef.current) docRef.current.value = ''
            }
          }

          // Which panel modules are expanded. All open by default so the first
          // render is unchanged; each header toggles its own entry.
          const [openModules, setOpenModules] = React.useState({
            template: true, box: true, style: true, upload: true, copy: true, preview: true,
          })
          const toggleModule = id =>
            setOpenModules(current => ({ ...current, [id]: !current[id] }))
          const module = (id, title, action, ...body) =>
            h(CollapsibleSection, {
              id, title, action, open: openModules[id] !== false,
              onToggle: () => toggleModule(id),
            }, ...body)

          const loadContext = React.useCallback(async stillMounted => {
            const alive = typeof stillMounted === 'function' ? stillMounted : () => true
            try {
              const data = await api('/context')
              if (!alive()) return
              setTemplates(data.templates || [])
              setDefaults(data.defaults || null)
              setFonts(Array.isArray(data.fonts) ? data.fonts : [])
              // Do NOT seed `box` from the global default here. The selected
              // template's real textBox is loaded by the sync effect below —
              // seeding the default was the source of the frame/render desync.
              // Show the default dir as a placeholder only — do NOT prefill the
              // value, otherwise every export would silently overwrite card-01.png.
              if (data.outputDir) setDefaultOutputDir(data.outputDir)
              setSelectedId(current => (data.templates || []).some(t => t.id === current) ? current : (data.templates && data.templates[0] ? data.templates[0].id : 'cream-note'))
              setNotice('')
              setError('')
              setWarning('')
            } catch (err) {
              if (!alive()) return
              setError(err instanceof Error ? err.message : String(err))
              setNotice('')
            }
          }, [])

          // Reveal the folder holding user-uploaded template images in the OS
          // file manager. The Host owns the path; the panel just asks for it.
          const onOpenFolder = async () => {
            setError('')
            try {
              await api('/open-templates', { method: 'POST' })
              setNotice(copy('status.folderOpened'))
            } catch (err) {
              setError(copy('err.folderOpen') + '：' + (err instanceof Error ? err.message : String(err)))
            }
          }

          React.useEffect(() => {
            let alive = true
            loadContext(() => alive)
            return () => { alive = false }
          }, [loadContext])

          const markStale = () => setStale(true)
          const [box, setBox] = React.useState({ x: 120, y: 200, width: 840, height: 1040 })
          const [boxDetected, setBoxDetected] = React.useState(false)
          // The editor shows the *selected template's* real background and box.
          // `editorSrc` is either the uploaded data URL (before saving) or the
          // full-resolution background of the selected template.
          const [editorSrc, setEditorSrc] = React.useState('')
          const [editorFailed, setEditorFailed] = React.useState(false)

          // Whenever the selected template (or the library) changes, load THAT
          // template's real textBox and background into the editor. Dragging
          // later only touches `box`, so this effect will not clobber the user's
          // in-progress edits.
          React.useEffect(() => {
            const template = templates.find(item => item.id === selectedId)
            if (!template) return
            setBox({ ...(template.textBox || (defaults && defaults.textBox) || { x: 120, y: 200, width: 840, height: 1040 }) })
            setBoxDetected(!!template.detected)
            setEditorSrc(`${API}/background?id=${encodeURIComponent(template.id)}`)
            setEditorFailed(false)
            // Load THIS template's typography into the style editor controls.
            const s = template.style || {}
            setStyleFontFamily(s.fontFamily || 'Microsoft YaHei')
            setStyleFontSize(Number(s.fontSize) || 52)
            setStyleColor(/^#[0-9a-fA-F]{3,8}$/.test(String(s.color || '')) ? s.color : '#2B2B2B')
          }, [selectedId, templates])

          // Every preview/export carries the box the user currently sees. That box
          // is loaded from the selected template on selection, so the four numbers,
          // the draggable frame and the rendered PNG can never disagree again.
          const buildBody = (boxOverride, styleOverride) => {
            // Phase-1 style editor: a PARTIAL style override (only the three
            // editor-owned fields). resolveTemplate() shallow-merges this over
            // the template's stored style, so titleScale/lineHeight/etc. survive.
            // `styleOverride` lets the live-preview loop render a change in the
            // same tick as the control's onChange (before React state settles).
            const editorStyle = styleOverride || {
              fontFamily: styleFontFamily,
              color: styleColor,
              fontSize: Number(styleFontSize) || 52,
            }
            const base = { templateId: selectedId, cover, showPageNumber, maxPages: 18, textBox: boxOverride || box, style: editorStyle }
            if (inputMode === 'manual') {
              // Accept a --- marker at the very start or end of the text too.
              const pages = String(text).split(/(?:^|\n)[ \t]*---[ \t]*(?:\n|$)/).map(part => part.trim()).filter(Boolean)
              return { ...base, pages }
            }
            if (inputMode === 'raw') {
              // Raw-article mode: keep the wording byte-for-byte, render # / ##
              // headings as enlarged+bold lines, strip other Markdown syntax,
              // and let the user tune typography / char budget so a long article
              // still fits under the 18-page cap with no blank bottom bands.
              const cap = Number(maxChars)
              const scale = Number(titleScale)
              // Keep the editor's font size / colour / family, then layer the
              // raw-article typography settings on top.
              const style = {
                ...(styleOverride || {
                  fontFamily: styleFontFamily,
                  color: styleColor,
                  fontSize: Number(styleFontSize) || 52,
                }),
              }
              if (Number.isFinite(scale) && scale >= 1) style.titleScale = scale
              style.titleBold = !!titleBold
              style.distributeLines = !!distributeLines
              return {
                ...base,
                text,
                stripMarkdown: true,
                // Whole paragraphs never straddle a page. Opting out falls back
                // to the legacy character-budget pagination (balanced chunks).
                keepBlocks: !!keepBlocks,
                balancePages: !keepBlocks,
                style,
                maxCharsPerPage: Number.isFinite(cap) && cap > 0 ? cap : undefined,
              }
            }
            return { ...base, text }
          }

          const requireText = () => {
            const raw = String(text)
            if (!raw.trim()) { setError(copy('err.needText')); return false }
            const withoutTags = raw.replace(/#[^\s#，。！？、；：,.;:!?]+/g, '').trim()
            if (!withoutTags) { setError(copy('err.onlyTags')); return false }
            return true
          }

          // The live-preview loop: previewing with a specific box (the one just
          // committed by a drag) without disturbing the `busy` flag used by the
          // explicit buttons. This closes the WYSIWYG loop — release the frame
          // and the preview immediately shows the text in its new position.
          const runPreview = async (boxOverride, quiet, styleOverride) => {
            if (!requireText()) return
            // A pending upload shows its own image, but rendering still targets
            // the previously selected template — a live preview then would pair
            // the upload's box with the wrong background. Skip it until saved.
            if (quiet && editorSrc.startsWith('data:')) return
            if (!quiet) { setBusy('preview'); setNotice(copy('status.working')) }
            setError('')
            try {
              const data = await api('/preview', {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify(buildBody(boxOverride, styleOverride)),
              })
              setPreview(data)
              setPreviewIndex(0)
              setStale(false)
              // Surface an auto font shrink as a gentle notice, never as an error.
              if (data.fontSizeAdjusted) {
                setNotice(fmt('status.fontAdjusted', { from: data.originalFontSize, to: data.adjustedFontSize, n: data.pageCount }))
              } else {
                setNotice(`${quiet ? copy('status.livePreview') : copy('status.previewReady')} · ${data.pageCount} ${copy('label.page')}`)
              }
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err)); if (!quiet) setNotice('')
            } finally { if (!quiet) setBusy(null) }
          }

          const onPreview = () => runPreview(null, false)

          const onBoxCommit = finalBox => {
            setBox(finalBox)
            runPreview(finalBox, true)
          }

          const onGenerate = async () => {
            if (!requireText()) return
            setBusy('generate'); setError(''); setNotice(copy('status.working'))
            try {
              const payload = buildBody()
              if (String(outputDir).trim()) payload.outputDir = String(outputDir).trim()
              const data = await api('/generate', {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify(payload),
              })
              setGenerated(data)
              setStale(false)
              if (data.fontSizeAdjusted) {
                setNotice(fmt('status.fontAdjusted', { from: data.originalFontSize, to: data.adjustedFontSize, n: data.pageCount }))
              } else {
                setNotice(`${copy('status.generated')} · ${data.pageCount} ${copy('label.page')}`)
              }
              // Anchor the completion dialog to the panel's visible box so it is
              // always in view even when the user generated from the scrolled-bottom section.
              const rect = rootRef.current && rootRef.current.getBoundingClientRect
                ? rootRef.current.getBoundingClientRect() : null
              setDoneStyle(rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null)
              setDoneOpen(true)
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err)); setNotice('')
            } finally { setBusy(null) }
          }

          // Let the user pick an output folder with the Host-native OS dialog.
          // `uiWorkspace.pickDirectory()` returns an absolute path or null on
          // cancel; the generated images are written straight into it (a
          // genuinely custom absolute path is honoured by POST /generate).
          const onChooseFolder = async () => {
            const service = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : null
            if (!service || typeof service.pickDirectory !== 'function') {
              setError(copy('err.pickerNoService'))
              return
            }
            setError('')
            try {
              const picked = await service.pickDirectory()
              if (picked === null || picked === undefined) return // user cancelled
              const folder = String(picked)
              setOutputDir(folder)
              setNotice(fmt('status.folderPicked', { path: folder }))
              markStale()
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err))
            }
          }

          const onSaveTemplate = async () => {
            if (!uploadFile) { setError(copy('err.needFile')); return }
            // Name falls back to the file name (minus extension) when the user
            // left the field empty — never block saving just for a missing name.
            const finalName = String(uploadName).trim() || uploadFile.name.replace(/\.[^.]+$/, '')
            if (uploadFile.size > MAX_UPLOAD_BYTES) { setError(copy('err.tooLarge')); return }
            if (!/^image\/(png|jpeg|webp)$/.test(uploadFile.type || '')) { setError(copy('err.badImageType')); return }
            setBusy('upload'); setError(''); setNotice(copy('status.working'))
            try {
              const dataUrl = await readAsDataURL(uploadFile)
              // Best-effort: also stage the bytes through dsh-client-file-upload so
              // the original lands in DSH_HOME/attachments and we keep its receipt.
              let attachment = null
              try {
                const service = ctx.get ? ctx.get('fileUpload') : null
                if (service && typeof service.upload === 'function' && props.sessionId) {
                  const result = await service.upload(props.sessionId, uploadFile, uploadFile.name)
                  const value = result && result.value ? result.value : (result && result.data ? result.data : result)
                  if (value && value.file) {
                    attachment = {
                      attachmentId: String(value.file.attachmentId || ''),
                      name: String(value.file.name || uploadFile.name),
                      bytes: Number(value.file.bytes) || uploadFile.size,
                    }
                  }
                }
              } catch (attachError) {
                // Not silent: tell the user the original was not staged. The data
                // URL path still saves the template and exporting keeps working.
                console.warn('[red-card] attachment staging skipped:', attachError)
                setWarning(copy('status.attachmentSkipped'))
              }
              const data = await api('/templates', {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ name: finalName, dataUrl, textBox: box, detected: boxDetected, attachment }),
              })
              setTemplates(data.templates || [])
              setSelectedId(data.template && data.template.id ? data.template.id : selectedId)
              setUploadFile(null); setUploadName(''); setBoxDetected(false)
              if (fileRef.current) fileRef.current.value = ''
              markStale()
              setNotice(copy('status.saved'))
              setUploadOpen(false)
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err)); setNotice('')
            } finally { setBusy(null) }
          }

          const onDeleteTemplate = async id => {
            setBusy('delete'); setError('')
            try {
              const data = await api(`/templates?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
              setTemplates(data.templates || [])
              if (selectedId === id) setSelectedId('cream-note')
              markStale()
              setNotice(copy('status.deleted'))
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err))
            } finally { setBusy(null) }
          }

          const onRelocateTemplate = async id => {
            setBusy('relocate'); setError('')
            try {
              const data = await api('/relocate', {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id }),
              })
              setTemplates(data.templates || [])
              markStale()
              setNotice(data.detected ? copy('status.relocated') : copy('status.relocateFailed'))
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err))
            } finally { setBusy(null) }
          }

          // Auto-detection is now only a *suggestion*. It fills the frame with a
          // candidate position but never claims to be the final word — the user
          // must still drag to check and click Save. For an upload (not yet in
          // the library) suggest from its data URL; for a selected template,
          // suggest from its stored background by id.
          const onResuggest = async () => {
            if (uploadFile && editorSrc.startsWith('data:')) {
              setNotice(copy('status.detecting'))
              try {
                const data = await api('/detect', {
                  method: 'POST', headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ dataUrl: editorSrc }),
                })
                if (data.textBox) { setBox({ ...data.textBox }); setNotice(copy('status.resuggested')) }
                else setNotice(copy('status.resuggestFailed'))
              } catch (err) {
                setError(err instanceof Error ? err.message : String(err))
              }
              return
            }
            const template = templates.find(item => item.id === selectedId)
            if (!template || template.builtin) { setNotice(copy('status.builtinNoSave')); return }
            setBusy('resuggest'); setError('')
            try {
              const data = await api('/detect', {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id: selectedId }),
              })
              if (data.textBox) {
                setBox({ ...data.textBox })
                setNotice(copy('status.resuggested'))
                runPreview(data.textBox, true)
              } else {
                setNotice(copy('status.resuggestFailed'))
              }
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err))
            } finally { setBusy(null) }
          }

          // Persist the exact frame the user sees into the library, so future
          // exports with this template land in the same place without re-dragging.
          const onSaveBox = async () => {
            const template = templates.find(item => item.id === selectedId)
            if (!template || template.builtin) { setNotice(copy('status.builtinNoSave')); return }
            setBusy('saveBox'); setError('')
            try {
              const data = await api('/relocate', {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id: selectedId, textBox: box }),
              })
              setTemplates(data.templates || [])
              setBoxDetected(false)
              setNotice(copy('status.boxSaved'))
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err))
            } finally { setBusy(null) }
          }

          // Persist the single-slot typography (font size / colour / family)
          // into the library so future exports with this template reuse it.
          const onSaveStyle = async () => {
            const template = templates.find(item => item.id === selectedId)
            if (!template || template.builtin) { setNotice(copy('status.styleBuiltin')); return }
            setBusy('saveStyle'); setError('')
            try {
              const data = await api('/style', {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  id: selectedId,
                  style: { fontFamily: styleFontFamily, fontSize: Number(styleFontSize) || 52, color: styleColor },
                }),
              })
              setTemplates(data.templates || [])
              setNotice(copy('status.styleSaved'))
              showToast(copy('status.styleSaved'))
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err))
            } finally { setBusy(null) }
          }

          const onCopy = async value => {
            const ok = await copyText(value)
            setNotice(ok ? copy('status.copied') : value)
          }

          // On file selection, auto-detect the blank card and prefill the
          // coordinate inputs so the user sees the exact box and can adjust it.
          const onFileChange = async event => {
            const file = event.target.files && event.target.files[0] ? event.target.files[0] : null
            setUploadFile(file)
            if (!file) return
            if (!/^image\/(png|jpeg|webp)$/.test(file.type || '')) return
            // Seed the template name from the file name (minus extension) so a
            // user who just picks an image and hits Save still succeeds — an
            // empty name used to silently fail behind the modal (setError was
            // rendered before the fixed-position backdrop).
            setUploadName(current => String(current).trim() ? current : file.name.replace(/\.[^.]+$/, ''))
            setBusy('detect'); setError(''); setNotice(copy('status.detecting'))
            try {
              const dataUrl = await readAsDataURL(file)
              // Show the upload itself in the editor so the user can drag the
              // frame before saving. The suggestion below only seeds the frame.
              setEditorSrc(dataUrl)
              setEditorFailed(false)
              const data = await api('/detect', {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ dataUrl }),
              })
              if (data.textBox) {
                setBox({ ...data.textBox })
                setBoxDetected(true)
                setNotice(copy('status.resuggested'))
              } else {
                setBoxDetected(false)
                setNotice(copy('status.notDetected'))
              }
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err)); setNotice('')
            } finally { setBusy(null) }
          }

          const [uploadFile, setUploadFile] = React.useState(null)
          const [uploadName, setUploadName] = React.useState('')

          const page = preview && preview.pages && preview.pages[previewIndex] ? preview.pages[previewIndex] : null
          const hashtags = generated && generated.hashtags && generated.hashtags.length ? generated.hashtags : (preview && preview.hashtags ? preview.hashtags : [])

          return h('div', { ref: rootRef, className: (uploadOpen || doneOpen) ? 'rb-root rb-modal-open' : 'rb-root' },
            h('style', null, CSS),
            // No header row: the tab chip owns the title, the guide entry owns
            // the description. Refresh lives inline with the template section.
            module('template', copy('section.template'),
              h('span', { className: 'rb-sec-actions' },
                h(Button, { mini: true, primary: true, onClick: () => { setError(''); setUploadOpen(true) }, title: copy('label.uploadTemplate'), 'aria-label': copy('label.uploadTemplate') }, copy('label.uploadTemplate')),
                h(Button, { mini: true, onClick: () => loadContext(), disabled: !!busy, title: copy('label.refresh'), 'aria-label': copy('label.refresh') }, copy('label.refresh')),
                h(Button, { mini: true, onClick: onOpenFolder, title: copy('label.openFolder'), 'aria-label': copy('label.openFolder') }, copy('label.openFolder'))),
              templates.length
                ? h('div', { className: 'rb-tpls' }, templates.map(template =>
                h(TemplateCard, {
                  key: template.id, template, selected: template.id === selectedId,
                  busy, deleteLabel: copy('label.deleteTemplate'),
                  relocateLabel: copy('label.relocate'), detectedLabel: copy('label.detectedTag'),
                  onSelect: () => {
                    setSelectedId(template.id)
                    // Selecting a template switches the editor to that template's
                    // real box/background (the sync effect handles the details).
                    // Drop any pending upload preview so its data URL cannot leak
                    // into the resuggest/editor state.
                    setUploadFile(null)
                    if (fileRef.current) fileRef.current.value = ''
                    markStale()
                  },
                    onDelete: () => onDeleteTemplate(template.id),
                    onRelocate: () => onRelocateTemplate(template.id),
                  })))
                : h('div', { className: 'rb-empty' },
                  h('p', { className: 'rb-hint' }, error || copy('status.empty')),
                  h(Button, { mini: true, onClick: () => loadContext(), disabled: !!busy }, copy('label.retry')))),

            module('box', copy('label.boxEditor'), null,
              h('p', { className: 'rb-hint' }, copy('hint.boxEditor')),
            (editorSrc && !editorFailed)
              ? h(BoxEditor, {
                src: editorSrc, box, disabled: !!busy,
                onChange: next => setBox(next), onCommit: onBoxCommit,
                onLoadError: () => setEditorFailed(true),
              })
              : h('div', { className: 'rb-box-placeholder' }, copy('label.editorPlaceholder')),
            h('div', { className: 'rb-row', style: { marginTop: 8 } },
              h(Button, { mini: true, onClick: onResuggest, disabled: !!busy || !editorSrc }, copy('label.resuggest')),
              h(Button, { mini: true, primary: true, onClick: onSaveBox, disabled: !!busy }, copy('label.saveBox'))),
            h('div', { className: 'rb-field' },
              h('div', { className: 'rb-grid4' }, ['x', 'y', 'width', 'height'].map(key =>
                h('input', {
                  key, className: 'rb-input', type: 'number', value: box[key],
                  'aria-label': `${copy('label.textBox')} ${key}`,
                  onChange: event => {
                    const next = { ...box, [key]: Number(event.target.value) || 0 }
                    setBox(next)
                    runPreview(next, true)
                  },
                }))))),

            module('style', copy('section.style'), null,
              h('p', { className: 'rb-hint' }, copy('hint.style')),
              h('div', { className: 'rb-grid3' },
                h(Field, { label: copy('label.styleFontFamily') },
                  h('select', {
                    className: 'rb-input', value: styleFontFamily,
                    onChange: event => {
                      const next = { fontFamily: event.target.value, color: styleColor, fontSize: Number(styleFontSize) || 52 }
                      setStyleFontFamily(next.fontFamily); runPreview(null, true, next); markStale()
                    },
                  }, fonts.length
                    ? fonts.map(family => h('option', { key: family, value: family }, family))
                    : h('option', { value: styleFontFamily }, styleFontFamily))),
                h(Field, { label: copy('label.styleFontSize') },
                  h('input', {
                    className: 'rb-input', type: 'number', min: 8, max: 200, value: styleFontSize,
                    onChange: event => {
                      const size = Number(event.target.value) || 0
                      const next = { fontFamily: styleFontFamily, color: styleColor, fontSize: size }
                      setStyleFontSize(size); if (size > 0) runPreview(null, true, next); markStale()
                    },
                  })),
                h(Field, { label: copy('label.styleColor') },
                  h('div', { className: 'rb-color-row' },
                    h('input', {
                      className: 'rb-swatch', type: 'color', value: /^#[0-9a-fA-F]{6}$/.test(styleColor) ? styleColor : '#2B2B2B',
                      'aria-label': copy('label.styleColor'),
                      onChange: event => {
                        const next = { fontFamily: styleFontFamily, color: event.target.value, fontSize: Number(styleFontSize) || 52 }
                        setStyleColor(next.color); runPreview(null, true, next); markStale()
                      },
                    }),
                    h('input', {
                      className: 'rb-input', type: 'text', value: styleColor,
                      onChange: event => {
                        const color = event.target.value
                        setStyleColor(color)
                        if (/^#[0-9a-fA-F]{3,8}$/.test(color)) {
                          const next = { fontFamily: styleFontFamily, color, fontSize: Number(styleFontSize) || 52 }
                          runPreview(null, true, next)
                        }
                        markStale()
                      },
                    })))),
              h('div', { className: 'rb-font-preview' },
                h('span', { className: 'rb-font-preview-label' }, copy('label.fontPreview')),
                h('span', {
                  className: 'rb-font-preview-sample',
                  style: {
                    fontFamily: `"${styleFontFamily}", sans-serif`,
                    fontSize: Math.max(16, Math.min(Number(styleFontSize) || 52, 40)) + 'px',
                    color: /^#[0-9a-fA-F]{3,8}$/.test(styleColor) ? styleColor : '#2B2B2B',
                  },
                }, copy('preview.sample'))),
              h('div', { className: 'rb-row', style: { marginTop: 8 } },
                h(Button, { mini: true, primary: true, onClick: onSaveStyle, disabled: !!busy }, copy('label.saveStyle')))),

            module('copy', copy('section.copy'), null,
              h(Field, { label: copy('label.cover') },
              h('input', {
                className: 'rb-input', value: cover, placeholder: copy('placeholder.cover'),
                onChange: event => { setCover(event.target.value); markStale() },
              })),
            h(Field, {
              label: copy('label.body'),
              hint: copy('hint.hashtags'),
              action: h(Button, {
                mini: true, onClick: () => onCopy(text), disabled: !text.trim(),
                title: copy('label.copyBody'), 'aria-label': copy('label.copyBody'),
              }, copy('label.copy')),
            },
              h('textarea', {
                className: 'rb-textarea', value: text,
                placeholder: inputMode === 'raw' ? copy('placeholder.raw') : copy('placeholder.body'),
                onChange: event => { setText(event.target.value); markStale() },
              })),
            h('div', { className: 'rb-import' },
              h('input', {
                ref: docRef, type: 'file', style: { display: 'none' },
                accept: '.docx,.txt,.md,.markdown,.text,.log,.csv,.json,.yaml,.yml,.html,.htm,.xhtml',
                onChange: onImportDoc,
              }),
              h('button', {
                className: 'rb-btn rb-btn-mini', type: 'button',
                disabled: !!busy, onClick: () => docRef.current && docRef.current.click(),
              }, busy === 'import' ? h('span', { className: 'rb-spinner' }) : null, copy('label.importDoc')),
              h('span', { className: 'rb-hint' }, copy('hint.importDoc'))),
            h('div', { className: 'rb-field' },
              h('label', null, copy('label.inputMode')),
              h('div', { className: 'rb-modes' }, [
                ['text', 'mode.text'], ['manual', 'mode.manual'], ['raw', 'mode.raw'],
              ].map(([value, key]) =>
                h('label', { key, className: 'rb-mode' },
                  h('input', {
                    type: 'radio', name: `${TAB_ID}-input-mode`, value,
                    checked: inputMode === value,
                    onChange: () => { setInputMode(value); markStale() },
                  }),
                  h('span', null, copy(key))))),
              h('p', { className: 'rb-hint rb-mode-desc' }, copy(`desc.${inputMode}`))),
            inputMode === 'raw'
              ? h('div', null,
                h('div', { className: 'rb-grid2' },
                  h('label', { className: 'rb-field' },
                    h('span', null, copy('label.fontSize')),
                    h('input', {
                      className: 'rb-input', type: 'number', min: 8, max: 200,
                      value: styleFontSize, onChange: event => { setStyleFontSize(Number(event.target.value) || 0); markStale() },
                    })),
                  h('label', { className: 'rb-field' },
                    h('span', null, copy('label.maxChars')),
                    h('input', {
                      className: 'rb-input', type: 'number', min: 0,
                      value: maxChars, placeholder: copy('placeholder.auto'),
                      onChange: event => { setMaxChars(event.target.value); markStale() },
                    })),
                  h('label', { className: 'rb-field' },
                    h('span', null, copy('label.titleScale')),
                    h('input', {
                      className: 'rb-input', type: 'number', min: 1, max: 3, step: 0.05,
                      value: titleScale, onChange: event => { setTitleScale(Number(event.target.value) || 1); markStale() },
                    })),
                  h('div', { className: 'rb-field' },
                    h('label', { className: 'rb-check' },
                      h('input', { type: 'checkbox', checked: titleBold, onChange: event => { setTitleBold(event.target.checked); markStale() } }),
                      copy('label.titleBold')))),
                h('p', { className: 'rb-hint' }, copy('hint.typography')),
                h('label', { className: 'rb-check' },
                  h('input', { type: 'checkbox', checked: keepBlocks, onChange: event => { setKeepBlocks(event.target.checked); markStale() } }),
                  copy('label.keepBlocks')),
                h('label', { className: 'rb-check' },
                  h('input', { type: 'checkbox', checked: distributeLines, onChange: event => { setDistributeLines(event.target.checked); markStale() } }),
                  copy('label.distributeLines')))
              : null,
            h('label', { className: 'rb-check' },
              h('input', { type: 'checkbox', checked: showPageNumber, onChange: event => { setShowPageNumber(event.target.checked); markStale() } }),
              copy('label.showPageNumber'))),

            module('preview', copy('section.preview'), null,
              h(Field, {
                label: copy('label.outputDir'),
                hint: copy('hint.output'),
                action: h(Button, { mini: true, onClick: onChooseFolder, disabled: !!busy, title: copy('label.chooseFolder') },
                  copy('label.chooseFolder')),
              },
              h('input', {
                className: 'rb-input', value: outputDir,
                placeholder: defaultOutputDir || copy('placeholder.outputDir'),
                onChange: event => setOutputDir(event.target.value),
              })),
            h('div', { className: 'rb-row' },
              h(Button, { onClick: onPreview, disabled: !!busy },
                busy === 'preview' ? h('span', { className: 'rb-spinner' }) : null, copy('label.preview')),
              h(Button, { primary: true, onClick: onGenerate, disabled: !!busy },
                busy === 'generate' ? h('span', { className: 'rb-spinner' }) : null, copy('label.generate')))),

            // Results (preview / hashtags / generated files) stay outside the
            // collapsible modules so they remain visible when inputs are closed.
            stale && (preview || generated)
              ? h('p', { className: 'rb-stale', role: 'status' }, copy('status.stale'))
              : null,

            preview && page
              ? h('div', { className: 'rb-preview' },
                h('img', { src: page.thumb, alt: fmt('alt.preview', { n: page.index }), onError: onImageError }),
                h('div', { className: 'rb-pager' },
                  h(Button, { mini: true, disabled: previewIndex <= 0, onClick: () => setPreviewIndex(i => i - 1) }, '‹ ', copy('label.prev')),
                  h('span', null, `${previewIndex + 1} ${copy('label.of')} ${preview.pageCount}`),
                  h(Button, { mini: true, disabled: previewIndex >= preview.pages.length - 1, onClick: () => setPreviewIndex(i => i + 1) }, copy('label.next'), ' ›')),
                h('span', { className: 'rb-hint' }, `${copy('label.lines')}: ${page.lines} · ${preview.fontFamily}`))
              : null,

            hashtags.length
              ? h('div', null,
                h('div', { className: 'rb-sec' }, copy('label.hashtags')),
                h('p', { className: 'rb-hint' }, copy('hint.hashtagsGenerated')),
                h('div', { className: 'rb-tags' }, hashtags.map(tag =>
                  h('span', { key: tag, className: 'rb-tag' }, tag)),
                  h(Button, { mini: true, onClick: () => onCopy(hashtags.join(' ')) }, copy('label.copy'))))
              : null,

            generated
              ? h('div', null,
                h('div', { className: 'rb-sec' }, `${copy('status.generated')} · ${generated.outputDir}`),
                h('ul', { className: 'rb-files' }, (generated.files || []).map(file =>
                  h('li', { key: file.path, className: 'rb-file' },
                    h('img', { src: file.download, alt: fmt('alt.page', { n: file.index }), loading: 'lazy', onError: onImageError }),
                    h('span', null, `${file.index}. ${file.path}`)))),
                h('div', { className: 'rb-row', style: { marginTop: 8 } },
                  h(Button, { mini: true, onClick: () => onCopy((generated.files || []).map(f => f.path).join('\n')) }, copy('label.copyPaths'))))
              : null,

            warning
              ? h('div', { className: 'rb-warning', role: 'status' }, warning,
                h('button', { type: 'button', className: 'rb-warning-close', 'aria-label': copy('label.dismiss'), onClick: () => setWarning('') }, '×'))
              : null,
            notice ? h('div', { className: 'rb-notice', role: 'status', 'aria-live': 'polite' }, notice) : null,
            error ? h('div', { className: 'rb-error', role: 'alert' }, error) : null,
            defaultOutputDir ? h('div', { className: 'rb-path' }, `${copy('label.library')}: ${defaultOutputDir}`) : null,

            // Upload modal, launched from the Template section. Keeping it as a
            // child of rb-root avoids a second React root or a portal; the
            // backdrop is position:absolute relative to rb-root so it stays
            // inside the plugin panel instead of covering the whole viewport.
            uploadOpen
              ? h('div', {
                className: 'rb-modal-backdrop',
                role: 'presentation',
                onMouseDown: event => { if (event.target === event.currentTarget) setUploadOpen(false) },
              },
                h('div', {
                  className: 'rb-modal', role: 'dialog', 'aria-modal': 'true',
                  'aria-label': copy('label.uploadTitle'),
                  onKeyDown: event => { if (event.key === 'Escape') setUploadOpen(false) },
                },
                  h('div', { className: 'rb-modal-head' },
                    h('span', { className: 'rb-modal-title' }, copy('label.uploadTitle')),
                    h('button', {
                      type: 'button', className: 'rb-modal-close',
                      'aria-label': copy('label.close'), title: copy('label.close'),
                      onClick: () => setUploadOpen(false),
                    }, '×')),
                  h('p', { className: 'rb-hint' }, copy('hint.upload')),
                  // Errors must be visible inside the modal: the panel-level
                  // error lives before the backdrop and would be hidden.
                  error ? h('div', { className: 'rb-error', role: 'alert' }, error) : null,
                  h(Field, { label: copy('label.uploadFile') },
                    h('input', {
                      ref: fileRef,
                      className: 'rb-input', type: 'file', accept: 'image/png,image/jpeg,image/webp',
                      onChange: onFileChange,
                    })),
                  h(Field, { label: copy('label.templateName') },
                    h('input', {
                      className: 'rb-input', value: uploadName, placeholder: copy('placeholder.name'),
                      onChange: event => setUploadName(event.target.value),
                    })),
                  h('div', { className: 'rb-field' },
                    h('label', null, copy('label.textBox')),
                    h('div', { className: 'rb-grid4' }, ['x', 'y', 'width', 'height'].map(key =>
                      h('input', {
                        key, className: 'rb-input', type: 'number', value: box[key],
                        'aria-label': `${copy('label.textBox')} ${key}`,
                        onChange: event => setBox(current => ({ ...current, [key]: Number(event.target.value) || 0 })),
                      })))),
                  h('div', { className: 'rb-row', style: { marginTop: 8 } },
                    h(Button, { primary: true, onClick: onSaveTemplate, disabled: !!busy },
                      busy === 'upload' ? h('span', { className: 'rb-spinner' }) : null, copy('label.saveTemplate')),
                    h(Button, { onClick: () => setUploadOpen(false), disabled: !!busy }, copy('label.close')),
                    uploadFile ? h('span', { className: 'rb-hint' }, `${uploadFile.name} · ${Math.round(uploadFile.size / 1024)} KB`) : null)))
              : null,

            // Generation-complete dialog, shown as soon as /generate returns.
            doneOpen && generated
              ? h('div', {
                className: 'rb-modal-backdrop rb-modal-backdrop--fixed',
                style: doneStyle || undefined,
                role: 'presentation',
                onMouseDown: event => { if (event.target === event.currentTarget) setDoneOpen(false) },
              },
                h('div', {
                  className: 'rb-modal', role: 'dialog', 'aria-modal': 'true',
                  'aria-label': copy('done.title'),
                  onKeyDown: event => { if (event.key === 'Escape') setDoneOpen(false) },
                },
                  h('div', { className: 'rb-done-head' },
                    h('span', { className: 'rb-done-icon', 'aria-hidden': 'true' }, '✓'),
                    h('span', { className: 'rb-modal-title' }, copy('done.title'))),
                  h('p', { className: 'rb-done-body' }, fmt('done.body', { n: generated.pageCount })),
                  generated.fontSizeAdjusted
                    ? h('p', { className: 'rb-done-body' }, fmt('status.fontAdjusted', { from: generated.originalFontSize, to: generated.adjustedFontSize, n: generated.pageCount }))
                    : null,
                  generated.outputDir
                    ? h('p', { className: 'rb-done-dir' }, fmt('done.dir', { dir: generated.outputDir }))
                    : null,
                  h('div', { className: 'rb-row', style: { marginTop: 8 } },
                    h(Button, { primary: true, onClick: () => setDoneOpen(false) }, copy('label.close')))))
              : null,

            // Transient success toast (e.g. after saving a style). Small,
            // non-blocking, fades out and clears itself automatically.
            toast
              ? h('div', {
                className: 'rb-toast' + (toastLeaving ? ' rb-toast--leaving' : ''),
                role: 'status', 'aria-live': 'polite',
              },
                h('span', { className: 'rb-toast-icon', 'aria-hidden': 'true' }, '✓'),
                h('span', {}, toast))
              : null,
          )
        }

        ctx.slots.inject('sidebar.right.pane.tab', () =>
          ctx.slots.register({
            name: 'sidebar.right.pane.tab',
            key: TAB_ID,
            locale: NS,
            inject: sessionId => ({ sessionId }),
          }, Body))
      },
    }
  },
})
