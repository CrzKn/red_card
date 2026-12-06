# Red_Card插件（@local/red-card）v0.1.0

一个 DeepSeek Harness bundle：注册 Agent 工具 `red_card` + 一个右侧栏面板，把文本确定性地排版到「已经设计好的背景图 + 一块空白贴字区」上，输出 1080×1440 的多图轮播 PNG。

## 设计边界

| 项目 | 做法 |
| --- | --- |
| 是否调用 LLM | **否**。插件不做文案改写、不拆页、不加 emoji |
| 文案编排 | 由会话里的 Agent 完成，结果通过 `pages` 传入；或由用户在右侧栏面板里编辑 |
| 模板 | 一张设计好的整图 + 一个 `textBox` 空白矩形；内置 2 个 + 用户上传的模板库 |
| 输出 | 多张 PNG（轮播），同一张背景图复用于每一页 |
| `#话题` | 视为**发布元数据**，渲染前自动剥离，绝不出现在图片上；单独通过 `hashtags` 返回 |
| UI | 当前版本（0.1.0）带右侧栏面板：选模板 / 上传模板 / 编辑文字 / 实时预览 / 一键生成 |
| 渲染 | `@napi-rs/canvas`（Skia / Canvas2D），直出 PNG Buffer |

「选项 C：两种模式可切换」与「只做确定性转换」并不矛盾：工具同时接受 `text` 与 `pages`，但两种输入都只经过同一段确定性排版代码，差别只在于**切页由谁做**。

## 三种输入模式

- **模式 A — `text`（原样切页）**：传一整段原始文本。插件按空行分段，并**按真实排版高度**装页：一段放不下就整段移到下一页，**绝不把一段拆成两页**（`keepBlocks=true`，默认）；只有单段比整页还长时，才缩小该页字号把它塞进一页（仍放不下才按高度兜底切分且不丢字）。文案一字不改。适合短文案（几十到几百字）。
- **模式 B — `pages`（Agent 已编排）**：Agent 在会话里用 LLM 改写、精简、拆成每页 60~80 字，再作为字符串数组传入。插件只负责把每个字符串放进文字区。适合长文，但文案由 Agent 改写而非原文。
- **模式 C — `text` + `stripMarkdown=true`（原文出图）**：把整篇文章原文原封不动贴进 `text`，设 `stripMarkdown=true` 做语义化清洗——`#`/`##` 标题渲染成**放大加粗的标题行**（字号 = 正文 × `titleScale`，默认 1.35 倍；`titleBold` 默认 true），`**加粗**`/`>` 引用/列表/围栏代码/链接等符号剥离但保留全部文字，正文一字不改。配合较小 `fontSize`（面板默认 40）与 `distributeLines=true`（短页行距自动撑开铺满卡片），把长文**原样**排进 ≤18 页；默认 `keepBlocks=true` 保证每段都不跨页（标题行会与后一段粘连，避免标题孤行）。适合「不想改写原文、又要出图」的场景。字号越小、每页字数越多，页数越少，但可读性下降。标题字号/加粗/撑开均为排版优化，不改正文文字；模式 A/B 与 `stripMarkdown=false` 时这些标题样式不生效。

三者可加 `cover`：作为第 1 页封面，居中、字号放大 1.55 倍、自动缩放以适配。右侧栏面板「3 · 编辑文案」下的**输入模式**三选一 radio 切换：模式 A 默认、模式 B（原文用 `---` 单独成行手动分页）、模式 C（出现「正文字号(px)」「每页字数软上限」「标题倍率」「标题加粗」控件，以及「整条不跨页（推荐）」「行距自动撑开」两个复选框；取消「整条不跨页」即回退到旧的按估算字数均衡切页）。

> 实测参考（历史数据，`keepBlocks` 上线前的按字数切页）：一篇 2396 字 / 25 段的长文，模式 A 默认字号 52 会出 29 页（超 18 页上限）；模式 C 字号 40 出 16 页、文字完整可读。开启 `balancePages` + `distributeLines` 后重排为 13 页、标题放大加粗、多数页 9–13 行铺满卡片（对比原先第 15 页仅 4 行、底部留白明显）。清洗只去掉 Markdown 符号、不动一个字；`#话题` 仍照常剥离到 `hashtags`（见下）。
> 现版本默认 `keepBlocks=true`：分页不再按估算字数，而是按每段真实排版高度装页，同一篇文档的页数会明显少于上表，且不会出现「前一页还有空白却把一段拆成两页」。回归见 `scripts/verify-keepblocks.mjs`（断言每段只出现在一页、且无页溢出）与 `scripts/verify-oversize-block.mjs`（超长单段只缩该页字号、不丢字）。

## 文档导入（上传文件解析正文）

右侧栏「3 · 编辑文案」的正文框下有一个「上传文档解析正文」按钮，可直接把文档内容解析后填入正文框（填入后仍可继续编辑）。解析在 Host 侧进行，面板只把文件读成 data URL 提交给 `POST /import`：

- 支持 **`.docx` / `.txt` / `.md`（及 `.markdown/.text/.log/.csv/.json/.yaml/.yml`）/ `.html`（及 `.htm/.xhtml`）**。
- **DOCX 解析零依赖**：`lib/docparse.js` 直接把 DOCX（本质是 ZIP）按 ZIP 中央目录定位 `word/document.xml`，用 Node 内置 `zlib.inflateRawSync` 解压，再按 `</w:p>` 分行、抽取 `<w:t>` 文本 run、还原 `<w:tab/>`/`<w:br/>` 与 HTML 实体。
- **暂不支持 PDF**：pdf.js 体积过大，遇到 `.pdf` 返回明确提示（请复制粘贴或另存为 .docx/.txt/.md）。其他未知格式同样给可读错误。
- 解析结果返回 `{ok, text, filename, format}`，面板填入正文、标记结果过期、显示「已导入 …（N 字）」提示；解析失败显示服务端的可读错误。

## 话题标签（#hashtag）

`#AI资讯`、`#人工智能` 这类标签是**发布时填到小红书话题栏的元数据，不是图片上的文案**。插件在任何文本入参（`text` / `pages` / `cover`）渲染前统一处理：

- **识别**：`#` 后跟非空白、非 `#`、非标点的字符，且 `#` 位于行首、空白或标点之后。行内紧贴中文的值（如 `色值#2B2B2B`）不算话题，会原样保留。
- **剥离**：标签从文案中删除；**整行只有标签的行直接丢弃**，并合并由此产生的连续空行，不留空白页。
- **不生成空图**：`pages` 中若某项剥离后为空，该页被跳过，页数自动减少。
- **单独返回**：所有标签按出现顺序去重后放在结果 `hashtags`（`string[]`）里，工具 summary 也会打印一行，供发布时复制。面板里也会把标签列在预览下方，带「复制」按钮。

因此可以直接把带话题标签的原始简报交给工具，不必先手工删标签。

## 工具参数

`action` 必填：`list_templates` / `generate` / `save_template` / `delete_template`。

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `text` | string | 模式 A / C 原始长文本；`#话题` 自动剥离。模式 C 时是整篇文章原文 |
| `pages` | string[] | 模式 B 逐页文案；传入时忽略 `text`；`#话题` 自动剥离，纯标签页丢弃 |
| `cover` | string | 可选封面文案（第 1 页）；`#话题` 自动剥离 |
| `templateId` | string | 内置 `cream-note` / `blank`，或模板库里用户上传的 id（用 `list_templates` 查） |
| `templatePath` | string | 自定义背景图绝对路径，覆盖模板背景（显式传入优先于模板库） |
| `templateName` | string | `save_template` 用：模板名称（1–40 字） |
| `templateDescription` | string | `save_template` 用：可选说明 |
| `templateDataUrl` | string | `save_template` 用：`data:image/(png\|jpeg\|webp);base64,…`，≤20 MiB |
| `outputDir` | string | PNG 输出目录，**建议传当前工作区绝对路径** |
| `prefix` | string | 文件名前缀，默认 `card` |
| `stripMarkdown` | boolean | 模式 C 原文出图：`text`/`pages`/`cover` 渲染前语义化清洗——剥离 `**`/`>`/列表/代码/链接符号，`#`/`##` 标题转为放大加粗标题行；正文一字不改。默认 false。配合 `text` + 较小 `style.fontSize`（约 40）/ 较大 `maxCharsPerPage` 可把长文原样排进 18 页 |
| `keepBlocks` | boolean | **整段不跨页，默认 true**：按真实排版高度（逐段 `layoutLines` 实测行高）装页，一段放不下就整段移到下一页，绝不把一段拆成两页——哪怕前一页底部还留有空白。只有单段比整页还长时，才只缩小**该页**字号把它塞进一页（下限 `style.minFontSize` / 12px，仍放不下才按高度兜底切分且不丢字）。设为 false 恢复旧的「按估算字数切页」 |
| `balancePages` | boolean | 旧版段落均衡分页：按估算字数把段落平均重排、标题与后文粘连。仅在 `keepBlocks=false` 时生效，默认 false |
| `style` | object | 排版样式，可含 `fontSize`（默认 52）、`lineHeight`（默认 1.65）、`color`、`fontPath` 等；模式 C 调小 `fontSize` 减页数 |
| `maxCharsPerPage` | integer | 模式 A/C 每页字数**软上限**；`keepBlocks=true` 时绝不会把一段从中间切开（单段超限仍整段保留），省略时完全按真实排版高度装页 |
| `maxPages` | integer | 页数上限，默认 18（小红书单篇图文上限；早期为 9，现已放宽） |
| `showPageNumber` | boolean | 是否绘制 `n / N` |
| `textBox` | `{x,y,width,height}` | 覆盖空白贴字区；`save_template` 时可存为模板默认值 |
| `style` | object | `fontFamily` / `fontPath` / `fontSize` / `minFontSize` / `lineHeight` / `color` / `background` / `align` / `verticalAlign` / `letterSpacing`；模式 C 标题/铺空：`titleScale`（标题字号倍率，默认 1.35）/ `titleBold`（标题加粗，默认 true）/ `distributeLines`（短页行距撑开铺满卡片，默认 false）/ `maxLineGap`（撑开的额外行距上限像素，默认行高的 1.6 倍——6–13 行页仍铺满、2–3 行稀疏末页不会过度松散）|

`outputDir` 省略时，工具侧 `generate()` 回退到 `<进程工作目录>/redbook-output`（`ToolRunContext` 不含 cwd），**显式传绝对路径最可靠**。通过面板 `/generate` 接口时，省略 `outputDir` 或显式传插件默认目录（`DSH_HOME/redbook-card/output`）都会落进该默认目录下一个独立的时间戳子目录，连续生成互不覆盖；只有传入其它自定义绝对路径才会按原样写入。

> `maxPages` 默认值在当前版本（0.1.0）中已从 9 调整为 **18**：小红书单篇图文的图片上限已从早期的 9 张放宽到 18 张（[少数派实测](https://sspai.com/post/95712)、[2026 发布教程](https://www.qipou.com/18225.html)）。9 页是旧限制，已不适用。该上限只是保护性的硬顶，仍需以你 App 发布页的当前提示为准；若一次要发超过 18 页，得拆成多篇笔记。`scripts/verify-maxpages.mjs` 是这条默认值变更的回归测试：省略 `maxPages` 时 11 页简报可正常出图。`maxPages` 仍是硬顶——但超出时不再直接报错，而是自动缩小正文字号重排到装得下（见下一条）。

> **超 `maxPages` 自动降字号（m06988）**：正文按当前字号排出的页数超过 `maxPages` 时，`generate()` 不再抛「超过 maxPages」错误，而是循环缩小正文字号（同步下调 `minFontSize`，并按新字号重新估算每页字数上限）重排，直到页数 ≤ 上限或降到 12px 安全下限。结果里 `fontSizeAdjusted` 为 true、`originalFontSize`/`adjustedFontSize` 给出前后字号、`fontSizeNote` 给出「已动态调整正文字号：52px → 38px，将 N 页内容压缩到 18 页以内，图片已正常生成。」的中文说明。面板预览/生成据此把原红框警告改为 `.rb-notice` 温和提醒（生成完成弹框里也显示同一句）；工具侧 `summary` 同样含该提示。若降到 12px 仍超上限，才抛出明确的最后兜底错误。回归 `scripts/verify-autofit.mjs`（4200 字长文 33 页→17 页、短篇不误调、极限上限仍报错、运行中 Host 字段透传）。

典型调用（Agent 在会话里改写好文案后）：

```json
{
  "action": "generate",
  "templateId": "cream-note",
  "cover": "周末最值得做的 5 件小事",
  "pages": [
    "1｜把手机调成飞行模式，给自己留一段完全不被打扰的时间。",
    "2｜去家附近那条一直没走过的小路，随手拍下光影和一只发呆的猫。",
    "独处不是把自己关起来，而是终于有空，好好和自己待一会儿。"
  ],
  "outputDir": "D:/DSH/DSH_workspace/RedBook_Card/output",
  "prefix": "weekend",
  "showPageNumber": true
}
```

生成结果还含 `hashtags`（去重后的话题标签，未渲染到图片）。Agent 应调用 `present` 工具把返回的 `files` 路径交付给用户，并把 `hashtags` 一并告诉用户用于发布。

## v0.1.0：模板库 + 右侧栏面板

### 模板库（持久化）

- 位置：`<DSH_HOME>/redbook-card/`，即 `library.json` + `templates/<id>.png|jpg|webp`；预览与默认输出在 `preview/` 与 `output/`。这是 DSH 的 attachment/workspace 侧持久目录，重装插件不会丢。
- 上传：右侧栏「2 · 上传自己的模板」选一张设计好的 PNG/JPEG/WebP（前端先校验 ≤20 MiB 与 MIME）——选图后面板会调用 `/detect` **自动识别中央留白卡片**并把坐标填进 `x/y/width/height`，可手动微调这几个数字；填名称后点「保存到模板库」。若识别不到明显留白则保留默认值并提示手动填写。工具侧 `save_template` 未提供 `textBox` 时服务端也会自动检测。面板在有 `fileUpload` 服务时**同时**把原图通过 `dsh-client-file-upload` 暂存到 `DSH_HOME/attachments` 并记下 `FileAttachmentRef`；base64 通路始终可用。若暂存失败，面板会显示一条可关闭的提示（不再静默吞错），模板本身仍按上传图片正常保存、不影响出图。
- **文字区标框（所见即所得，C 为主 / A 降级为辅助）**：选中模板后，「文字区标框」区会把该模板的**真实坐标**（库内 `textBox`，不是默认值）画成可拖拽蓝框叠在原图上；拖动蓝框或四角手柄即可贴合图片中的留白卡片，松手后自动触发 `/preview` 当场看到文字落位——这是定位文字区的**真相来源**。拖动只改当前会话坐标，点「保存此位置」经 `/relocate` 把坐标写回模板库持久化。此前面板那四个数字是「上传新模板用的默认值」、与选中模板实际渲染坐标不同步——现已修复：选中任一模板即显示其真实坐标，手动改数字同样即时刷新预览。
- **自动检测降级为「建议初值」**（`lib/detect.js`）：针对「整张设计好、中央留一块明亮低饱和圆角卡片」的模板（莫兰迪 / 报纸拼贴 / 多巴胺三张示例），把图缩到 270px 宽，按 `亮度≥220 且 饱和度≤45` 生成掩码 + 行列投影最长连续段取边界、内缩 5%/3.5%；再经置信度守卫——面积占比须在 [0.30, 0.62] 且框内外平均亮度差 ≥18——不满足即返回 `null` 回退默认。这一检测**只作建议**：上传选图时 / 点「自动建议位置」时填入建议坐标，**最终位置以用户拖拽为准**（半透明磨砂卡这类检测会漏判的模板，靠肉眼标框兜底）。纯确定性、无 ML。已上传模板也可用模板卡上的「⟳ 校正文本框」按钮（`/relocate`）重新给建议值。回归脚本 `scripts/verify-detect.mjs`（三张示例出图）、`scripts/verify-boxeditor.mjs`（标框端点 + 预览坐标覆盖）验证。
- **样式编辑器（第一期，单槽位）**：面板「③ 文字样式」可编辑选中模板的**字号 / 颜色 / 字体**三项，`GET /fonts` 给出渲染器实际可用的字体（CJK 优先，避免选到会静默回退的字体名）。改动实时刷新预览，点「保存样式」经 `POST /style` 写回模板库。`lib/library.js` 的 `updateStyle(id, patch)` 只校验/归一化这三项编辑器自有字段，其余排版字段（`titleScale`/`lineHeight` 等）原样保留；内置模板拒绝改写。预览/导出把三项作为**部分 style 覆盖**带入，与模板库样式浅合并。回归 `scripts/verify-styleeditor.mjs`。
- 内置模板始终列出且不可删除；用户模板可删除，自动识别过的模板带「自动」标记。
- 渲染器保持共享同一条路径：`lib/library.js` 的 `resolveTemplate()` 把任意库 id 展开成已有的 `templateId` / `textBox` / `style` 参数，用户模板以 `blank` 为基底、通过 `templatePath` 挂上自己的背景图。因此工具、面板、脚本走同一条渲染路径。`lib/library.js` 的 `resolveTemplate()` 把任意库 id 展开成已有的 `templateId` / `templatePath` / `textBox` / `style` 参数，用户模板以 `blank` 为基底、通过 `templatePath` 挂上自己的背景图。因此工具、面板、脚本走同一条渲染路径。
- 工具侧同样可管理：`save_template`（`templateName` + `templateDataUrl`）、`delete_template`、`list_templates`（合并内置与用户模板）。

### 右侧栏面板

`client.js` 是注册进 Harness UI 的 React slot 组件（无 iframe、无第二个 React root、不 `require()` 任何 Harness Client 包）。它注册自有 page kind `red-card` 的 tab type + 一个 guide entry，面板 body 落在 `sidebar.right.pane.tab` 的 keyed slot，文案全部走 `ctx.locale`（`zh` / `en` 两套内联字典 + `fmt()` 插值）。

样式遵守右侧栏规范：面板不设自己的 header / 浮起卡片背景，标题交给 tab chip、说明交给 guide entry，刷新按钮放在「1 · 选择模板」section 行内；容器继承会话底色与 `--dsh-content-font-size`，内部字号用 `em` 相对单位。颜色只取 `dsh-client-ui-theme` 里真实存在的 token，并按「alias → static → 兜底字面量」顺序嵌套回退：`--dsw-alias-label-primary` / `label-secondary` / `bg-layer-1` / `bg-layer-2` / `border-l3` / `label-on-color` / `state-business-primary` / `state-error-primary` / `interactive-bg-hover-danger`，主色（按钮 / 选中态 / 焦点）用蓝色 `--dsw-alias-state-business-primary`，兜底 `--dsw-static-blue-500`（`#2563eb`）；危险色（删除 / 错误）仍用语义红 `--dsw-alias-state-error-primary`。圆角用 `--dsw-radius-sm`。alias token 在 `body[data-ds-dark-theme]` 下自动翻转，因此浅色/深色主题都正确。

表单控件用 `React.useId()` + `htmlFor` / `aria-describedby` 关联 label，模板卡有 `aria-pressed`、删除按钮有 `aria-label` 且阻止键盘事件冒泡，反馈区带 `role="status"` / `role="alert"`；图片加载失败回退到内联 SVG 占位，避免模板删除后缩略图破图。

面板 5 段（每段标题均可点击折叠 / 展开，带 ▾/▸ 指示与 `aria-expanded`；默认全部展开，折叠状态在本次面板会话内保持；预览 / 话题 / 生成文件结果区不受折叠影响，始终可见）：①模板缩略图网格（点击选中、用户模板可删、可「⟳ 校正文本框」重新给建议坐标）+ 标题栏「上传模板」（主色按钮，点击弹出「上传自己的模板」模态框）/「刷新」/「打开文件夹」三按钮（「打开文件夹」在 OS 文件管理器中打开用户上传模板所在的 `templates/` 目录）②**文字区标框**（选中模板的真实坐标叠成可拖拽蓝框，拖动/改数字即实时刷新预览，「自动建议位置」= 检测建议、「保存此位置」= 写回模板库；内置纯色模板无背景图时显示占位提示）③**文字样式**（样式编辑器第一期，单槽位）：「字体」下拉（选项来自 `GET /fonts`，渲染器实际可用、CJK 字体排前）、「字号（px）」、「文字颜色」（取色器 + 手输 hex）；改动即实时刷新预览，点「保存样式」经 `POST /style` 把 `fontFamily`/`fontSize`/`color` 写回模板库，之后用这个模板出图都生效（内置模板不可改写会给出提示）。三者作为**部分 style 覆盖**合并进模板库样式——`resolveTemplate` 浅合并，故 `titleScale`/`lineHeight` 等其它排版字段保留。模式 C 原文出图的「正文字号」与此共用同一字号状态，颜色/字体同样生效。④**封面 / 正文 / 输入模式三选一 / 显示页码开关**：输入模式单选按钮下方即时显示当前所选模式的说明（模式 A 自动切页 / 模式 B 手动分页 / 原文出图各有对应文案，随选择切换）；输入模式选「模式 C 原文出图」时出现「正文字号(px)」（默认 40）、「每页字数上限」（留空自动）、「标题倍率」（默认 1.35）、「标题加粗」四个控件，以及「段落均衡分页（消除页尾留白）」「行距自动撑开（短页铺满卡片）」两个默认开启的复选框；正文框提示改为「把整篇文章原文粘贴到这里，Markdown 符号会自动去掉、文字保持原样」；选「模式 B」时正文用 `---` 单独成行手动分页⑤预览缩略图 + 翻页 + 生成 PNG + 话题标签 + 输出路径；**点「生成 PNG」且出图成功后会弹「生成完成」对话框**（`role="dialog"` / `aria-modal`，显示 ✓ 图标 + 页数 + 保存目录 + 「关闭」；用 `position:fixed` + 读取面板可视区 rect 定位，**始终在面板可视区中央显示**、即使从滚动到底部的生成按钮触发也不会跑到视口外，遮罩只覆盖右侧栏面板、不遮挡会话区；点「关闭」/ 遮罩 / Esc 关闭）；输出目录框下有「选择文件夹」按钮——调用 DSH 原生 OS 目录选择器（`ctx.get('uiWorkspace').pickDirectory()`，与文件上传同范式），选中后把绝对路径填入输出目录（取消则不变），`/generate` 会按该绝对路径直接写入（自定义目录不套时间戳子目录，仅默认目录才套以防覆盖）。上传模板模态框（`role="dialog"` / `aria-modal`，遮罩与弹窗用 `position:absolute` 相对插件面板定位、**只覆盖右侧栏面板而非整个视口**（打开时锁定面板滚动，弹窗宽度贴合面板、高度超出时内部滚动），含背景图 / 模板名称 / 文字区坐标 4 个数字，选图即自动检测建议坐标、可微调；**模板名称留空时自动用文件名（去扩展名）填入**，因此只选图不填名也能保存成功；校验/网络错误在弹窗内直接显示（不再被遮罩盖住）；点 × /「关闭」/ 遮罩 / Esc 关闭，保存成功后自动关闭）——原独立的「2 · 上传自己的模板」段已收进此弹窗。预览与生成都携带面板当前标框坐标（`textBox` 进请求体，`resolveTemplate` 覆盖库内值）与输入模式参数（`stripMarkdown` / `balancePages` / `style.fontSize` / `style.titleScale` / `style.titleBold` / `style.distributeLines` / `maxCharsPerPage`），所见即所得。输出目录只作 placeholder 展示默认目录、不预填 value；文案或模板改动后会提示结果已过期，需重新生成。

已知限制：tab chip 标题在语言切换后不会即时刷新（`useTabInfo` / `tab.actions.bindCommands` 是框架注入 hook，第三方 bundle 无法稳定取得；为避免 `require` Harness Client 包导致 `slot entry crashed`，保留 section 内的刷新按钮）。

### Host ↔ Client 通道（重要设计决策）

`dsh-api-remotes` 的能力集是**构建期固定**的，第三方 bundle 不能注册自定义 `ctx.remote` namespace；`@linxin666/dsh-remote-bridge` 只服务手机协议。因此面板通过 `dsh-host-webserver` 的命名路由与 Host 通信：

- `index.js` 在 `apply()` 里通过 `ctx.inject(['webServer'], mount)` 在 Web Server 就绪后注册一条 `kind:'prefix'`, `path:'/api/red-card'` 路由（用 `ctx.effect` 挂 disposer）。**`webServer` 故意不写进模块级 `inject`**，这样没有 Web Server 的 Host 仍能使用工具半边；`ctx.inject` 会在服务替换时重跑。
- **DSH 准入校验（接入 connection）**：`apply()` 里用 `makeAdmit()` 惰性取 `ctx.get('connection')`，每次请求调用 `connection.requestRejection(request)`——它施加 Host/Origin fence、要求已认证的浏览器/API peer，返回 `undefined`（放行）或 `401`/`403`（拒绝），与 Host 独占的 `/api` 路由完全一致。该闭包作为 `createApiHandler({ admit })` 传入 `lib/api.js`。**`connection` 与 `webServer` 一样是可选服务**：没有 Connection 服务的 Host 自动回退到下面的 loopback 检查，工具半边照常工作。被拒时统一返回 `403`/`401` 且 body 为 `{ok:false, error:"未通过 DSH 准入校验"}`。
- `lib/api.js` 是唯一 handler：先过上面的 `admit` 闸门（无 connection 时回退校验 `req.socket.remoteAddress` 为 loopback）、JSON body ≤24 MiB；`GET /file` 只允许读插件自己的 output/preview/templates 目录，或本次进程刚生成的精确文件路径（`readableFiles` 集合），防止任意文件读取。
- 端点：`GET context`（另返回 `fonts`：渲染器实际可用字体，CJK 优先）/ `GET fonts`（字体枚举，供样式编辑器下拉）/ `POST style`（`{id, style}`，把 `fontFamily`/`fontSize`/`color` 写回用户模板库，内置模板 400）/ `POST open-templates`（在 OS 文件管理器中打开用户模板图片所在目录；路径由服务端固定为 `templates/`，不接受外部传入，`{inspect:true}` 只返回路径不弹窗，供回归测试用）/ `GET thumbnail?id=`（240×320）/ `GET background?id=`（原始全分辨率背景，供标框精确定位；无背景的纯色模板返回 404）/ `GET file?path=` / `POST detect`（`{dataUrl}` 上传图 或 `{id}` 已存模板，返回建议坐标 `textBox`，检测不到为 null）/ `POST import`（`{name, dataUrl}` 解析上传文档，返回 `{ok, text, filename, format}`，见「文档导入」）/ `POST templates` / `POST relocate`（`{id, textBox?}` 写回标框坐标，不传 textBox 则重新检测）/ `DELETE templates?id=` / `POST preview`（360×480 逐页 data URL）/ `POST generate`。`POST preview/generate` 请求体可带 `textBox` 覆盖模板库坐标——这是「标框所见即所得」的实现基础；样式编辑器第一期的 `style: {fontFamily, fontSize, color}` 同样作为部分覆盖带入（与模式 C 的 `style` 字段合并）；模式 C 原文出图另带 `stripMarkdown: true` / `keepBlocks` / `style: {fontSize, titleScale, titleBold, distributeLines}` / `maxCharsPerPage`，`renderOptions()` 把 `stripMarkdown`/`keepBlocks`（`body.keepBlocks !== false`）/`balancePages` 透传给渲染器、`style` 由 `resolveTemplate` 合并后带入（不要重复覆盖）。
- `POST preview` 与 `POST generate` 都复用 `generate()` 写真实 PNG，再缩略返回，因此预览即成品、不存在两套渲染逻辑。

### 打开面板

在右侧栏的 guide（新建页/更多工具）里选「Red_Card」。若未出现，先在 Plugins 页确认插件已启用，然后重载页面 / 新建会话让 Client 模块重新加载。

## 内置模板

### `cream-note`（默认）

![模板示意](../templates/cream-note.png)

由 `scripts/make_background.py` 用 Pillow 生成：米色渐变底、白色圆角卡片、顶部三色圆点与和纸胶带、底部分隔线。所有装饰都在 **x=150..930 / y=320..1200** 之外，这块 780×880 的矩形完全留白，交给渲染器贴字。

`textBox = {x:150, y:320, width:780, height:880}`。

### `blank`

不加载背景图，只填 `style.background` 纯色 + `textBox = {x:120, y:200, width:840, height:1040}`。适合配 `templatePath` 换成自己的设计稿，也是用户上传模板的渲染基底。

## 排版实现要点

`lib/renderer.js`：

- **断行**：用 `Intl.Segmenter('zh', {granularity:'grapheme'})` 切 grapheme，CJK 单字成单位，连续 ASCII 字母/数字/URL 片段合成一个不可拆单位；长单位再按字符硬拆。
- **避头尾**：`，。！？：；、）》」』】…` 等不能出现在行首（遇到时让它悬挂在上一行）；`（《「『【` 等不能出现在行尾（移到下一行）。
- **autoFit**：在 `[minFontSize, fontSize]` 上二分找最大字号，使 `行数 × 字号 × lineHeight ≤ textBox.height`。
- **溢出**：连 `minFontSize` 都放不下时，按 `floor(box.height / lineHeight)` 把行拆成多页。
- **中文字体**：默认 `Microsoft YaHei`（Windows 上系统字体由 Skia 自动加载）；若不可用，依次注册 `msyh.ttc` / `NotoSansSC-VF.ttf` / `Deng.ttf` / `simhei.ttf` 等。跨机器要完全可复现，请传 `style.fontPath` 指向随包分发的 OFL 字体（思源黑体 / Noto Sans SC）。
- **基线**：`textBaseline='alphabetic'` + `measureText('中').fontBoundingBoxAscent` 计算首行 y，避免 `top` 基线带来的字面上方空隙。
- **背景**：`loadImage(Buffer)` + cover-fit 缩放（居中裁切），所有页复用同一张。
- **话题标签**：`extractHashtags()` 收集、`stripHashtags()` 剥离，发生在 `fitLayout()` 之前，作用于 `cover` / `text` / `pages` 全部入参。

`lib/templates.js` 是内置模板注册表；`lib/library.js` 是用户模板库；加内置模板只需在 `templates.js` 追加一项。

## 已知限制

- 不用词典分词，长中文词可能被拆到两行（如「数据线」）。用 `pages` 传入时自行加换行即可精确控制。
- 只支持一个文字区；封面页与正文页共用同一背景。
- 面板已支持样式编辑器（单槽位）与所见即所得的拖拽标框；多文字槽位、模板 zip 导入导出尚未实现。
- `templatePath` 只接受本地文件路径，不接受 URL/Data URI；面板上传走 base64 data URL 再落盘。
- 字体文件不随包分发（体积 5~15 MB）；如需随包，把 `.ttf/.otf` 放进 `templates/`，并在 `package.json` 的 `files` 中声明。
- 话题识别是规则匹配而非语义判断：正文里以空白开头的 `#` 短语（如 `版本 #2`）也会被当作标签剥离。若确实要显示，写成紧贴前一个字符的形式（如 `版本#2`）。
- HTTP 路由只接受 loopback，且文件读取限定在插件目录/本次生成的精确路径；这是刻意的收窄，跨设备或反向代理访问不在 0.1.0 范围。

## 本地开发

```bash
# 重新生成内置背景
python scripts/make_background.py

# 独立跑通渲染器（不启动 DSH）
node scripts/demo.mjs

# 基础自测：工具定义、两种输入、模板覆盖、中断信号、话题标签剥离
node scripts/selftest.mjs

# 模板库与 API 自测：模板库 CRUD、JPEG/PNG 扩展名、HTTP API 各端点与安全策略、工具 4 个 action
node scripts/selftest-v02.mjs

# 样式编辑器一期：字体枚举 + POST /style 写回 + 预览 style 覆盖（需先重载插件，针对运行中的 Host）
DSH_WEB_URL=http://127.0.0.1:4090 node scripts/verify-styleeditor.mjs

# 超 maxPages 自动降字号：长文压缩到上限内 + 调整说明透传（库级断言 + 运行中 Host，端口用 DSH_WEB_URL 覆盖）
DSH_WEB_URL=http://127.0.0.1:4090 node scripts/verify-autofit.mjs

# Client 半边语法检查
node --check client.js
```

依赖 `@napi-rs/canvas@^1.2.0`（预编译原生二进制，无 build 脚本）。本仓库 `.npmrc` 固定 `node-linker=hoisted`，避免 pnpm isolated linker 在 Windows 下找不到 `skia.win32-x64-msvc.node`；DSH profile 本身已是 `nodeLinker: hoisted`，通过 `plugin_manager install_bundle` 安装时无需额外处理。

安装到 DSH：

```
plugin_manager action=install_bundle target=<本目录绝对路径>
```

或在 GUI 的 Plugins → Add plugin 中选择本目录。安装后**重启/重载 session**（Client 模块需重新进入 boot graph），`red_card` 工具与右侧栏面板才会同时生效。

## 后续分期（规划中，尚未实现）

- v0.2：多文字槽位、模板 zip 导入导出
- v0.3：可选 LLM 文案编排（仍由 Agent 完成，插件保持确定性）
