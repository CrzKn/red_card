# @local/red-card

> DeepSeek Harness 插件：把文本**确定性地**排版到「设计好的背景图 + 一块空白文字区」上，生成 1080×1440 的小红书多图轮播 PNG。插件自身**不调用 LLM**。

![version](https://img.shields.io/badge/version-0.1.0-blue)
![DeepSeek Harness](https://img.shields.io/badge/DeepSeek%20Harness-plugin-orange)

把「原始文本 → red_card」这条链路做成一个可在会话里调用的工具 + 一个右侧栏可视化面板。你负责文案和设计稿，插件负责断行、避头尾、自动缩放、分页与出图——不依赖任何大模型，相同输入永远得到相同输出。

```text
原始文本 ──(Agent 在会话里改写/拆页，可选)──► pages[]
    │                                              │
    └──────────── 或 text（原样切页）             │
                  ▼                                ▼
        red_card 工具  ◄──── 同一渲染路径 ────►  右侧栏面板
                  ▼                                ▼
       card-01.png … card-NN.png ──► present / 面板内预览
```

## ✨ 功能特性

- **三种输入模式**：`text` 自动切页 / `pages` 由 Agent 编排 / `text`+`stripMarkdown` 原文出图（标题放大加粗、行距撑开）
- **整段不跨页（默认）**：按真实排版高度装页，一段放不下就整段移到下一页，绝不把一段拆成两页；单段比整页还长时只缩小该页字号
- **排版引擎**：中文断行与避头尾、autoFit 字号、自动分页、超 `maxPages` 自动缩小字号重排
- **可视化标框**：拖拽蓝框贴合图片留白卡片，所见即所得、实时刷新预览；坐标写回模板库长期生效
- **模板库**：上传自己的设计稿，持久化到 `DSH_HOME/redbook-card`，可重命名、删除、重新建议文字区
- **样式编辑器（一期）**：改字号 / 颜色 / 字体，字体来自渲染器实际可用列表（CJK 优先），带实时字体预览，样式写回模板库
- **文档导入**：把 `.docx` / `.txt` / `.md` / `.html` 解析后填入正文框（DOCX 零依赖解析，暂不支持 PDF）
- **话题标签**：`#话题` 视为发布元数据，渲染前自动剥离、不出现在图片上，通过结果里的 `hashtags` 单独返回供发布时复制
- **右侧栏面板**：5 个模块可折叠，遵守 DSH 设计系统 token，浅色/深色主题都正确

详见 [docs/DETAIL.md](docs/DETAIL.md)。

## 📦 安装

### 前置要求

- Node.js（DSH 自带运行时即可，无需另行安装）
- pnpm（仅从源码安装时需要；仓库 `.npmrc` 固定 `node-linker=hoisted`，避免 Windows 下找不到 `skia.win32-x64-msvc.node`）
- DeepSeek Harness，且已启用插件/bundle 能力

### 方式一：从 GitHub 安装（推荐）

克隆仓库到本地，然后让 DSH 的 Agent 调用 `plugin_manager`：

```bash
git clone https://github.com/CrzKn/red_card.git
```

在会话里说：

> 安装这个插件：`plugin_manager install_bundle`，target 填 `https://github.com/CrzKn/red_card`（或克隆后的本地绝对路径）。

安装后重载插件（改了源码后也需要重载）：让 Agent 对精确 entryId `include:red-card` 先 `set_plugin enabled=false` 再 `enabled=true`。

### 方式二：link 到 profile（开发调试）

把仓库克隆到一个固定路径，然后在 profile 的 `package.json` 里加入：

```json
{
  "dependencies": {
    "@local/red-card": "link:<克隆后的本地绝对路径>"
  },
  "dsh": {
    "profile": {
      "bundles": ["@local/red-card"]
    }
  }
}
```

重启 DSH 使 boot graph 重新解析。link 模式下源码改动直接生效，但仍需重载插件才能刷新运行中的模块缓存。

### 验证安装

在会话里让 Agent 调用 `red_card`，`action=list_templates`。若返回「可用模板（内置 + 用户上传）：cream-note / blank」，说明已加载 0.1.0。若只返回旧文案或报未知 action，说明运行中的进程仍是旧模块——按上面的方式重载插件。

## 🚀 快速开始

不依赖 DSH 的独立自测 / 出图：

```bash
python scripts/make_background.py   # 生成内置模板（已随仓库提供）
node scripts/demo.mjs               # 独立出图
node scripts/selftest.mjs           # 基础自测（八组）
node scripts/selftest-v02.mjs       # 模板库 / HTTP API / 工具自测（七组）
node --check client.js              # Client 半边语法检查
```

针对**运行中的 DSH Host** 的端到端回归（需先重载插件）。把 `<HOST_PORT>` 换成你当前 DSH Web 端口，即浏览器地址栏里那个数字：

```bash
node scripts/verify-web.mjs         # 真实 HTTP 端到端
node scripts/verify-maxpages.mjs    # maxPages 默认值回归
node scripts/verify-detect.mjs      # 三张示例模板的留白自动识别 + 出图回归
node scripts/verify-boxeditor.mjs   # 可视化标框端点 + 预览坐标覆盖
node scripts/verify-rawmode.mjs     # 原文出图：Markdown 清洗 + 长文压进 ≤18 页
node scripts/verify-typography.mjs  # 标题放大加粗 + 旧版段落均衡分页 + 行距撑开
node scripts/verify-keepblocks.mjs  # 整段不跨页：每段只出现在一页 + 无页溢出
node scripts/verify-oversize-block.mjs # 超长单段：只缩该页字号、不丢字
node scripts/verify-docimport.mjs   # 上传文档解析正文
node scripts/verify-styleeditor.mjs # 样式编辑器一期：字体枚举 + /style 写回
node scripts/verify-autofit.mjs     # 超 maxPages 自动降字号 + 调整说明透传

# 上面这些脚本用 DSH_WEB_URL 指定端口，例如：
DSH_WEB_URL=http://127.0.0.1:<HOST_PORT> node scripts/verify-autofit.mjs
```

安装到 DSH 后，在会话里让 Agent 调用工具：

```json
{
  "action": "generate",
  "templateId": "cream-note",
  "cover": "周末最值得做的 5 件小事",
  "text": "把手机调成飞行模式……\n\n去家附近那条一直没走过的小路……",
  "outputDir": "D:/DSH/DSH_workspace/RedBook_Card/output"
}
```

或者打开右侧栏 guide 里的「red_card」面板，可视化地完成同样的事。

## 🧩 核心能力详解

**文字区标框**：上传自己设计的模板后，用「文字区标框」把蓝框拖到图片留白卡片上——拖动/改数字即时刷新预览（所见即所得），点「保存此位置」写回模板库；「自动建议位置」只是检测给的建议初值，半透明磨砂卡这类检测会漏判的图靠肉眼标框兜底。见 `scripts/verify-detect.mjs` 三张示例与 `scripts/verify-boxeditor.mjs` 端点回归。

**上传文档解析正文**：正文框下的「上传文档解析正文」按钮可直接把 `.docx` / `.txt` / `.md` / `.html` 解析后填入正文框（仍可继续编辑）。DOCX 用 Node 内置 zlib 零依赖解析，暂不支持 PDF（会给出明确提示）。见 `scripts/verify-docimport.mjs`。

**样式编辑器（第一期，单槽位）**：「文字样式」模块可改选中模板的**字号 / 颜色 / 字体**（字体下拉来自渲染器实际可用字体、CJK 优先），下方有实时字体预览，改动即刷新预览，点「保存样式」写回模板库，之后用这个模板出图都生效；内置模板不可改写。见 `scripts/verify-styleeditor.mjs`。原文出图模式的「正文字号」与此共用同一字号状态。

**长文超出上限自动降字号**：正文按当前字号排出的页数超过 `maxPages`（默认 18）时，不再报「超过 maxPages」错误，而是自动循环缩小正文字号、按新字号重新估算每页字数并重排，直到页数落进上限（或降到 12px 安全下限），图片照常生成。同时以温和提醒替代红框警告：「已动态调整正文字号：52px → 40px，全文 17 页已适配上限。」（预览提示、生成完成弹框、工具 `summary` 三处一致）。见 `scripts/verify-autofit.mjs`。

**长文原文出图**：输入模式切到「模式 C · 原文出图」，把整篇文章原样粘进正文框——`#`/`##` 标题会自动放大加粗（倍率默认 1.35）、`**`/`>` 等 Markdown 符号会剥离、**正文一个字不改**；字号默认 40、可配合「每页字数软上限」「标题倍率」「标题加粗」调节，并默认开启「整条不跨页（推荐）」「行距自动撑开」。历史实测（`keepBlocks` 上线前）：一篇 2400 字长文模式 C 出 16 页、开启均衡+撑开后重排为 13 页且标题突出、底部铺满（同样内容模式 A 默认字号会出 29 页），均不超 18 页上限。见 `scripts/verify-rawmode.mjs`、`scripts/verify-typography.mjs` 与 `scripts/verify-keepblocks.mjs`。

**面板规范**：5 个模块（选择模板 / 文字区标框 / 文字样式 / 编辑文案 / 预览生成）的标题均可点击折叠或展开；「上传模板」已收进「选择模板」标题栏的按钮，点击弹出上传弹窗；生成结果区不受折叠影响。「预览与生成」的输出目录框下有「选择文件夹」按钮，点它调起系统原生目录选择器；省略输出目录时每次生成落进独立的时间戳子目录，连续点「生成 PNG」不会互相覆盖。面板无第二条 header、继承会话底色与字号，只使用设计系统里真实存在的 `--dsw-*` token；表单 label 全部关联、反馈区带 `role`、图片失败有占位图。

## 📂 目录结构

| 路径 | 作用 |
| --- | --- |
| `index.js` | Host 入口：注册 `red_card` 工具 + `/api/red-card` HTTP 路由 |
| `client.js` | Client 入口：右侧栏 React 面板（`__ModuleLoader__` slot 组件） |
| `cordis.patch.yml` | bundle patch（id `red-card`） |
| `package.json` | 插件清单：依赖、exports、`dsh.bundle` / `dsh.client` 声明 |
| `lib/templates.js` | 内置模板注册表与默认样式 |
| `lib/library.js` | 用户模板库持久化（`DSH_HOME/redbook-card`） |
| `lib/api.js` | 面板用 loopback HTTP API（模板 CRUD / 缩略图 / 预览 / 生成） |
| `lib/renderer.js` | 断行 / 避头尾 / autoFit / 分页 / PNG 合成 / 字体枚举 |
| `lib/detect.js` | 文字区留白自动检测（作建议初值） |
| `lib/docparse.js` | 上传文档正文解析 |
| `templates/cream-note.png` | 内置设计稿（1080×1440） |
| `locale/*.json`、`assets/icon.png` | 插件展示元数据 |
| `scripts/` | 背景生成、demo、基础/模板库自测、真实 Host HTTP 端到端验证 |
| `docs/DETAIL.md` | 详细文档（参数、模板库与 HTTP 通道设计、排版算法、限制与分期） |
| `.gitignore` | 排除 `node_modules/`、`.pnpm-store/`、`output/`、`acl-recovery/` |

图标配置：顶层 `icon`（相对包根的路径，如 `assets/icon.png`）优先于 `exports["./icon"]`。**`exports` 必须包含 `"./package.json": "./package.json"`**，否则 Host 读不到清单、`icon` 会被忽略并回退默认图标。图标须为 SVG/PNG/JPEG/WebP、不超过 256 KiB，且位于包内。

依赖：`@napi-rs/canvas@^1.2.0`（预编译 Skia 原生绑定，无 build 脚本）。字体默认使用系统的 `Microsoft YaHei`；需要跨机器一致时用 `style.fontPath` 指定随包分发的 OFL 中文字体。

## ❓ 常见问题

**工具没出现 / 报未知 action**：运行中的 Host 仍缓存旧模块。按「安装 → 验证安装」重载插件（对 `include:red-card` 先禁用再启用），必要时新建会话或重启 DSH。

**面板请求报 401**：面板的所有 `/api/red-card/*` 请求都经过 DSH 的 `connection.requestRejection` 准入校验（Host/Origin fence + 已认证 peer），因此只有在已认证的 DSH Web GUI 里打开面板才被放行。脚本类裸 HTTP 请求没有签名 cookie，会被 401「未通过 DSH 准入校验」挡下——这是预期行为。端口每次 DSH 重启可能变化，以浏览器地址栏为准。

**出图文字跑出卡片**：用「文字区标框」把蓝框拖到真实留白区并「保存此位置」。自动检测对半透明磨砂卡、深色/渐变卡会漏判，属预期——它只作建议，最终位置以肉眼标框为准。

**长文页数太多**：把输入模式切到「原文出图」，调小字号或调大每页字数上限；若仍超限，插件会自动降字号重排并给出温和提醒，无需手动处理。

## 📄 许可证

见仓库 [LICENSE](LICENSE)（MIT）。

---

完整的参数说明、HTTP 端点、排版算法与分期计划见 [docs/DETAIL.md](docs/DETAIL.md)。
