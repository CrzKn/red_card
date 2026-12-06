/**
 * DSH Host plugin: deterministic text -> Xiaohongshu carousel PNGs.
 *
 * The plugin deliberately contains NO LLM call. Copywriting / page splitting
 * is the Agent's job in the conversation; this tool only composes text onto a
 * pre-designed background image.
 *
 * v0.2 adds:
 *  - a template library under DSH_HOME (user-uploaded backgrounds)
 *  - a same-origin HTTP API consumed by the right-sidebar Client panel
 *  - tool actions to list / save / delete library templates
 *
 * See docs/DETAIL.md.
 */
import { generate } from './lib/renderer.js'
import {
  LIBRARY_DEFAULTS,
  createTemplate,
  deleteTemplate,
  listAllTemplates,
  resolveTemplate,
} from './lib/library.js'
import { API_ROUTE, createApiHandler } from './lib/api.js'

/** `webServer` is optional (Electron may not expose it): never block the tool half. */
export const inject = ['tools']

const parameters = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: ['list_templates', 'generate', 'save_template', 'delete_template'],
      description: 'list_templates：列出内置/用户模板；generate：生成 PNG 轮播图；save_template：把图片存进模板库；delete_template：删除用户模板。',
    },
    text: {
      type: 'string',
      description: '模式 A：原始长文本。插件按段落和标点确定性地切页，文案一字不改，不做任何 LLM 改写；其中的 #话题 标签会被自动剥离、不渲染。',
    },
    pages: {
      type: 'array',
      items: { type: 'string' },
      description: '模式 B：已经编排好的逐页文案数组（由你在会话里用 LLM 改写/拆页后传入）。传入时忽略 text。#话题 会被剥离，整页只有标签的项会被丢弃、不生成空图。',
    },
    cover: {
      type: 'string',
      description: '可选封面文案，作为第 1 页；居中显示、字号放大 1.55 倍。其中的 #话题 会被剥离。',
    },
    templateId: {
      type: 'string',
      description: '模板 id，默认 cream-note。内置 cream-note / blank，以及模板库里用户上传的 id（用 list_templates 查询）。',
    },
    templatePath: {
      type: 'string',
      description: '自定义背景图的绝对路径（PNG/JPEG）。提供后覆盖模板背景；所有页复用同一张背景，文字区仍取模板的 textBox。',
    },
    templateName: {
      type: 'string',
      description: 'save_template 用：模板名称（1–40 字）。',
    },
    templateDescription: {
      type: 'string',
      description: 'save_template 用：可选模板说明。',
    },
    templateDataUrl: {
      type: 'string',
      description: 'save_template 用：背景图 data URL，格式 data:image/(png|jpeg|webp);base64,…，最大 20 MiB。右侧栏面板上传时会自动生成。',
    },
    outputDir: {
      type: 'string',
      description: 'PNG 输出目录的绝对路径。强烈建议传当前工作区的绝对路径；省略时写到 DSH_HOME/redbook-card/output 下的带时间戳子目录。',
    },
    prefix: {
      type: 'string',
      description: '输出文件名前缀，默认 card，生成 card-01.png、card-02.png …',
    },
    maxCharsPerPage: {
      type: 'integer',
      description: 'text 模式的每页字数软上限；省略时完全按真实排版高度装页。keepBlocks=true 时它只是软上限——绝不会把一个段落从中间切开，单段超过上限仍整段保留。',
    },
    stripMarkdown: {
      type: 'boolean',
      description: '原文出图模式：为 true 时按语义处理 Markdown 标记——剥离 **加粗**、> 引用、`代码`、链接/图片语法等，并把 # / ## 标题转为「放大加粗的标题行」（字号 = 正文 × titleScale，默认 1.35 倍），正文文字一字不改。配合 text + 较小 fontSize 可把长篇文章原样排进 18 页内。',
    },
    keepBlocks: {
      type: 'boolean',
      description: '整段不跨页（默认 true）：按真实排版高度装页，一段文字放不下就整段移到下一页，绝不把一段拆成两页——即使前一页底部还留有空白。只有当单段比整页还长时，才缩小该页字号把它塞进一页（不低于 style.minFontSize / 12px）。设为 false 恢复旧的「按估算字数切页」行为。',
    },
    balancePages: {
      type: 'boolean',
      description: '旧版段落均衡分页：按估算字数把段落平均重新打包。仅在 keepBlocks=false 时生效；keepBlocks=true（默认）时忽略。',
    },
    maxPages: {
      type: 'integer',
      description: '最多生成几页，默认 18（小红书单篇图文的图片上限）；超出会自动缩小正文字号重排，装不下才报错。',
    },
    showPageNumber: {
      type: 'boolean',
      description: '是否在文字区右下角绘制「n / N」页码，默认 false。',
    },
    textBox: {
      type: 'object',
      properties: {
        x: { type: 'integer', description: '文字区左上角 x（像素，原点为背景图左上角）' },
        y: { type: 'integer', description: '文字区左上角 y' },
        width: { type: 'integer', description: '文字区宽度' },
        height: { type: 'integer', description: '文字区高度' },
      },
      required: ['x', 'y', 'width', 'height'],
      additionalProperties: false,
      description: '覆盖模板的空白贴字区，例如 {"x":150,"y":320,"width":780,"height":880}；save_template 时可保存为模板默认值。',
    },
    style: {
      type: 'object',
      properties: {
        fontFamily: { type: 'string', description: '字体家族名，默认 Microsoft YaHei。' },
        fontPath: { type: 'string', description: '字体文件绝对路径（如随包分发的思源黑体/Noto Sans SC，OFL 授权），用于跨机器可复现。' },
        fontSize: { type: 'integer', description: '目标字号，默认 52；放不下时二分缩小到 minFontSize。' },
        minFontSize: { type: 'integer', description: '最小字号，默认 30。' },
        lineHeight: { type: 'number', description: '行高倍数，默认 1.65。' },
        color: { type: 'string', description: '文字颜色，如 #2B2B2B。' },
        background: { type: 'string', description: 'blank 模板的纯色底色，如 #FFFFFF。' },
        align: { type: 'string', enum: ['left', 'center', 'right'], description: '水平对齐。' },
        verticalAlign: { type: 'string', enum: ['top', 'center', 'bottom'], description: '垂直对齐。' },
        letterSpacing: { type: 'number', description: '字间距（像素），默认 0。' },
        titleScale: { type: 'number', description: '标题行字号相对正文的倍数，默认 1.35；仅在 stripMarkdown=true 时生效。' },
        titleBold: { type: 'boolean', description: '标题行是否加粗，默认 true；仅在 stripMarkdown=true 时生效。' },
        distributeLines: { type: 'boolean', description: '行距自动撑开：为 true 时把短页剩余垂直空间均摊到行间距，消除底部留白；默认 false。' },
        maxLineGap: { type: 'number', description: '行距撑开的额外行间距上限（像素）；默认不限。配合 distributeLines 使用。' },
      },
      additionalProperties: false,
      description: '排版样式覆盖；不传则使用模板默认样式。save_template 时可保存为模板默认值。',
    },
  },
  required: ['action'],
  additionalProperties: false,
}

const outputSchema = {
  type: 'object',
  properties: {
    action: { type: 'string' },
    files: { type: 'array', items: { type: 'string' }, description: '生成的 PNG 绝对路径列表。' },
    pageCount: { type: 'integer' },
    width: { type: 'integer' },
    height: { type: 'integer' },
    templateId: { type: 'string' },
    fontFamily: { type: 'string' },
    outputDir: { type: 'string' },
    hashtags: {
      type: 'array',
      items: { type: 'string' },
      description: '从文案里识别出的 #话题 标签（去重、保序），不会渲染到图片上；发布时可复制到小红书话题栏。',
    },
    templates: {
      type: 'array',
      items: { type: 'object' },
      description: 'list_templates / save_template / delete_template 返回的模板清单。',
    },
    fontSizeAdjusted: { type: 'boolean', description: '正文超出 maxPages 时是否已自动缩小字号重排。' },
    originalFontSize: { type: 'number' },
    adjustedFontSize: { type: 'number' },
    fontSizeNote: { type: 'string', description: '字号自动调整的说明文案（生成成功时给出）。' },
    summary: { type: 'string' },
  },
  required: ['action', 'files', 'pageCount', 'summary'],
  additionalProperties: false,
}

function describeTemplates(templates) {
  return templates.map(template => [
    `- ${template.id}「${template.name}」${template.builtin ? '（内置）' : '（用户上传）'}`,
    `  ${template.width}x${template.height}，textBox=${JSON.stringify(template.textBox)}`,
    `  ${template.description || ''}`,
  ].join(''))
}

const redbookCardTool = {
  name: 'red_card',
  description: [
    '把文本排版到「已经设计好的背景图 + 一块空白文字区」上，生成 1080×1440 的小红书多图轮播 PNG。',
    '本工具不调用 LLM、不改写文案，只做确定性渲染。',
    '两种输入可切换：text=原始长文本（按段落/标点自动切页，文案原样保留）；pages=你在会话里改写/拆页好的逐页文案数组。原文出图：text 模式加 stripMarkdown=true，把 # / ## 标题渲染成放大加粗的标题行、** / > / ` 等符号剥离、正文一字不改；配合 distributeLines=true 行距撑开可消除部分页底部留白，把整篇文章原样排进 18 页内（配合 fontSize 40 左右）。',
    '分页规则：默认 keepBlocks=true，按真实排版高度装页，一段文字绝不跨页——当前页放不下整段就整段移到下一页，哪怕前一页底部还留有空白；只有单段比整页还长时才缩小该页字号塞进一页。需要旧的「按估算字数切页」行为时传 keepBlocks=false（可再配 balancePages=true）。',
    '可选 cover 作为封面第 1 页。模板可选内置 cream-note / blank，或模板库里用户上传的 id（list_templates 查询）；也可用 templatePath 直接指定背景图。',
    '若正文超出 maxPages（默认 18），会自动缩小正文字号重排直到装得下，不再报「超过 maxPages」错误；结果里 fontSizeAdjusted/fontSizeNote 会说明字号从多少调到多少。',
    'v0.2 起右侧栏有「red_card」面板，可上传模板、选模板、编辑文字并预览；save_template / delete_template 也能从工具侧管理模板库。',
    '注意：#号开头的话题标签（如 #AI资讯）是发布时填写的元数据、不是正文，渲染前会被自动剥离，绝不出现在图片上；工具会单独返回 hashtags 列表供发布时复制。',
    'outputDir 建议传当前工作区的绝对路径；生成后请调用 present 工具把 PNG 路径交付给用户。',
  ].join(''),
  parameters,
  output: {
    schema: outputSchema,
    render: (_args, value) => [{ type: 'text', text: value.summary }],
  },
  timeoutMs: 120000,

  async execute(args, exec) {
    const action = args?.action

    if (action === 'list_templates') {
      const templates = await listAllTemplates()
      const summary = [
        '可用模板（内置 + 用户上传）：',
        ...describeTemplates(templates),
        `默认排版样式：${JSON.stringify(LIBRARY_DEFAULTS.style)}`,
        '每页容量：默认按真实排版高度装页且整段不跨页（keepBlocks=true）；maxCharsPerPage 只是软上限，省略时完全按高度装页。',
        '话题标签：#号开头的标签会在渲染前自动剥离、不会出现在图片上；结果里单独返回 hashtags。',
        '模板库：右侧栏面板可上传自定义背景图；也可用 save_template（templateName + templateDataUrl）从工具侧保存。',
        '下一步：调用 action=generate，传 text 或 pages，并给出 outputDir。',
      ].join('\n')
      return {
        action, files: [], pageCount: 0, width: 0, height: 0,
        templateId: '', fontFamily: '', outputDir: '', hashtags: [], templates, summary,
      }
    }

    if (action === 'save_template') {
      if (!args?.templateName || !args?.templateDataUrl) {
        throw new Error('save_template 需要 templateName 与 templateDataUrl')
      }
      const created = await createTemplate({
        name: args.templateName,
        dataUrl: args.templateDataUrl,
        description: args.templateDescription,
        textBox: args.textBox,
        style: args.style,
      })
      const templates = await listAllTemplates()
      return {
        action, files: [], pageCount: 0, width: 0, height: 0,
        templateId: created.id, fontFamily: '', outputDir: '', hashtags: [], templates,
        summary: `已保存用户模板「${created.name}」(id=${created.id})，共 ${templates.length} 个模板。生成时用 templateId="${created.id}"。`,
      }
    }

    if (action === 'delete_template') {
      if (!args?.templateId) throw new Error('delete_template 需要 templateId')
      await deleteTemplate(args.templateId)
      const templates = await listAllTemplates()
      return {
        action, files: [], pageCount: 0, width: 0, height: 0,
        templateId: args.templateId, fontFamily: '', outputDir: '', hashtags: [], templates,
        summary: `已删除模板 ${args.templateId}，当前共 ${templates.length} 个模板。`,
      }
    }

    if (action !== 'generate') {
      throw new Error(`未知 action: ${String(action)}，只支持 list_templates / generate / save_template / delete_template`)
    }

    const selectedId = args?.templateId || 'cream-note'
    const resolved = await resolveTemplate(selectedId, args)
    const renderArgs = {
      ...args,
      ...resolved,
      // An explicitly supplied background path wins over the library entry.
      ...(args?.templatePath ? { templatePath: args.templatePath } : {}),
      signal: exec?.signal,
    }
    const result = await generate(renderArgs)
    const summary = [
      `已生成 ${result.pageCount} 张 ${result.width}×${result.height} PNG（模板 ${selectedId}，字体 ${result.fontFamily}）。`,
      ...(result.fontSizeAdjusted ? [`提示：${result.fontSizeNote}`] : []),
      `输出目录：${result.outputDir}`,
      ...result.files.map(file => `${file.index}. ${file.path}`),
      result.hashtags.length
        ? `话题标签（未渲染到图片，发布时可复制到小红书话题栏）：${result.hashtags.join(' ')}`
        : '话题标签：无',
      '如需交付给用户，请调用 present 工具把这些 PNG 路径传给用户。',
    ].join('\n')
    return {
      action,
      files: result.files.map(file => file.path),
      pageCount: result.pageCount,
      width: result.width,
      height: result.height,
      templateId: selectedId,
      fontFamily: result.fontFamily,
      outputDir: result.outputDir,
      hashtags: result.hashtags,
      fontSizeAdjusted: result.fontSizeAdjusted,
      originalFontSize: result.originalFontSize,
      adjustedFontSize: result.adjustedFontSize,
      fontSizeNote: result.fontSizeNote,
      templates: [],
      summary,
    }
  },

  presentCall: args => ({
    card: 'generic',
    title: args?.action === 'generate'
      ? '生成 red_card 图片'
      : args?.action === 'save_template'
        ? '保存文字图模板'
        : args?.action === 'delete_template'
          ? '删除文字图模板'
          : '查看文字图模板',
    kind: 'other',
    rawInput: args,
  }),
}

/** Register the tool always; register the panel's HTTP API once the web server is ready. */
export function apply(ctx) {
  ctx.tools.register(redbookCardTool)

  // The admission gate, when a Connection service is present. `admit` returns
  // `{ peer }` or `{ rejection }`; we surface just the rejection status so the
  // HTTP handler can 403/401 exactly like the sole `/api` route. Resolved
  // lazily via ctx.get('connection') at request time, so ordering of service
  // availability does not matter.
  const makeAdmit = () => (request) => {
    const connection = typeof ctx.get === 'function' ? ctx.get('connection') : undefined
    if (!connection || typeof connection.requestRejection !== 'function') return undefined
    try {
      return connection.requestRejection(request)
    } catch {
      // Never let an admission error turn into an open door.
      return 403
    }
  }

  const mount = (sctx) => {
    sctx.effect(() => {
      const dispose = sctx.webServer.register({
        ...API_ROUTE,
        handler: createApiHandler({ admit: makeAdmit() }),
      })
      return () => dispose()
    }, 'red-card: panel http api')
  }
  // `webServer` and `connection` are both optional: a Host without a Web
  // carrier (or without the Connection service) still gets a fully working
  // tool half. `ctx.inject` waits for the service and re-runs if it is
  // replaced, which is the pattern used by dsh-free-search / git-graph.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], mount)
  } else {
    // Defensive fallback for minimal test contexts without ctx.inject.
    try {
      if (ctx.webServer && typeof ctx.webServer.register === 'function') {
        const dispose = ctx.webServer.register({
          ...API_ROUTE,
          handler: createApiHandler({ admit: makeAdmit() }),
        })
        if (typeof ctx.effect === 'function') ctx.effect(() => dispose, 'red-card: panel http api')
      }
    } catch {
      // A Host without a web server still gets the fully working tool half.
    }
  }
}
