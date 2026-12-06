/**
 * Deterministic text -> Xiaohongshu carousel PNG renderer.
 *
 * No LLM, no network, no UI: the same input always produces the same bytes.
 * The only non-determinism is the platform font fallback, which is reported
 * back in the result so a caller can pin `style.fontPath` for reproducibility.
 * @module
 */
import fsSync from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'
import { BUILTIN_TEMPLATES, DEFAULT_STYLE, getTemplate, listTemplates, PACKAGE_DIR } from './templates.js'

export { listTemplates, BUILTIN_TEMPLATES, DEFAULT_STYLE, PACKAGE_DIR, listFonts }

/* --------------------------------------------------------------- hashtags */

/**
 * Xiaohongshu `#话题` are publish-time metadata, NOT on-image copy.
 * A tag is `#` followed by non-whitespace / non-# / non-punctuation chars, and
 * only counts at a word boundary (line start, whitespace or punctuation), so a
 * mid-word value like `色值#2B2B2B` is left untouched.
 */
const HASHTAG_RE = /#[^\s#，。！？、；：,.;:!?]+/g
const TAG_BOUNDARY_RE = /[\s，。！？、；：,.;:!?]/

function isTagBoundary(ch) {
  return ch === undefined || TAG_BOUNDARY_RE.test(ch)
}

/** Collect every `#话题` in order, de-duplicated, for the publishing step. */
export function extractHashtags(...sources) {
  const tags = []
  const seen = new Set()
  for (const source of sources) {
    for (const raw of (Array.isArray(source) ? source : [source])) {
      const text = String(raw ?? '')
      for (const match of text.matchAll(HASHTAG_RE)) {
        if (!isTagBoundary(text[match.index - 1])) continue
        const tag = match[0]
        if (!seen.has(tag)) { seen.add(tag); tags.push(tag) }
      }
    }
  }
  return tags
}

/** Strip `#话题` before drawing; drop whole tag-only lines and collapse gaps. */
export function stripHashtags(input) {
  const kept = []
  for (const line of String(input ?? '').split('\n')) {
    const cleaned = line.replace(HASHTAG_RE, (match, offset, full) =>
      isTagBoundary(full[offset - 1]) ? '' : match)
    const wasBlank = line.trim() === ''
    const onlyTags = !wasBlank && cleaned.replace(/[\s，。！？、；：,.;:!?]/g, '') === ''
    if (onlyTags) continue
    kept.push(cleaned)
  }
  return kept.join('\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Internal (private-use-area) marker prepended to heading lines when
 * `stripMarkdownSyntax` is called with `markHeadings`. It is consumed by the
 * layout/draw stages and NEVER reaches the canvas or the returned `lines`.
 * `\uE000` + one level digit ('1'-'6'), e.g. `\uE0002Heading text` is an h2.
 */
const HEADING_MARK = '\uE000'
const HEADING_MARK_AT_START = /^\uE000([1-6])/

/**
 * Split a (possibly heading-marked) raw line into its level and visible text.
 * Level 0 means a normal body line and `text` is returned unchanged.
 */
function parseHeadingLine(raw) {
  const match = HEADING_MARK_AT_START.exec(raw)
  return match
    ? { level: Number(match[1]), text: raw.slice(match[0].length) }
    : { level: 0, text: raw }
}

/**
 * Strip Markdown syntax while keeping the visible text and paragraph breaks.
 * Used by the panel's "raw article" mode so a copied .md article renders as
 * clean prose instead of showing literal `#`, `##`, `**`, `>` and backticks.
 * Deliberately conservative: only well-known inline/block markers are removed,
 * and every marker's inner text is preserved. `#话题` tags are NOT handled here
 * (they are publishing metadata handled by stripHashtags/extractHashtags) — the
 * `^\s*#{1,6}\s+` rule requires a space after the hashes, so a tag like
 * `#AI资讯` is left untouched for the hashtag pass.
 *
 * When `markHeadings` is true, ATX heading lines are prefixed with an internal
 * `HEADING_MARK` so the renderer can give them a distinct size/weight. The mark
 * is removed before drawing and before `files[].lines` is returned.
 */
export function stripMarkdownSyntax(input, { markHeadings = false } = {}) {
  return String(input ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(line => {
      // Fenced code / horizontal rules carry no prose — drop those lines.
      if (/^\s*(```|~~~)/.test(line)) return ''
      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) return ''
      let s = line
      const heading = /^\s{0,3}(#{1,6})\s+(.*)$/.exec(line)
      if (heading && markHeadings) {
        // Keep the heading level for the layout stage instead of discarding it.
        s = `${HEADING_MARK}${heading[1].length}${heading[2]}`
      } else {
        s = s.replace(/^\s{0,3}#{1,6}\s+/, '')       // ATX headings
      }
      s = s.replace(/^\s{0,3}>+\s?/, '')            // blockquotes
      s = s.replace(/^(\s*)[-*+]\s+/, '$1')         // unordered list markers
      s = s.replace(/^(\s*)\d+[.)]\s+/, '$1')       // ordered list markers
      s = s.replace(/(\*\*|__)(.+?)\1/g, '$2')      // bold
      s = s.replace(/(~~)(.+?)\1/g, '$2')           // strikethrough
      s = s.replace(/(\*|_)([^\s*][^*]*?)\1/g, '$2')// italic
      s = s.replace(/`([^`]+)`/g, '$1')             // inline code
      s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')// images -> alt text
      s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links -> label
      return s
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/* ------------------------------------------------------------------ fonts */

const SYSTEM_FONT_CANDIDATES = process.platform === 'win32'
  ? [
      'C:\\Windows\\Fonts\\msyh.ttc',
      'C:\\Windows\\Fonts\\NotoSansSC-VF.ttf',
      'C:\\Windows\\Fonts\\Deng.ttf',
      'C:\\Windows\\Fonts\\simhei.ttf',
    ]
  : process.platform === 'darwin'
    ? ['/System/Library/Fonts/PingFang.ttc', '/Library/Fonts/NotoSansCJK-Regular.ttc']
    : [
        '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
        '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
        '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
      ]

const CJK_FAMILY_FALLBACKS = [
  'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC', 'Noto Sans CJK SC',
  'DengXian', 'SimHei', 'WenQuanYi Micro Hei', 'sans-serif',
]

const registeredFontPaths = new Map()

/**
 * Pick a font family that actually has CJK glyphs.
 * `style.fontPath` wins (a bundled OFL font makes output reproducible across
 * machines); otherwise use an installed family, then register a system CJK
 * font file, then fall back to a generic family.
 */
export function ensureCjkFont(style) {
  if (style.fontPath) {
    const absolute = path.resolve(style.fontPath)
    if (!registeredFontPaths.has(absolute)) {
      const alias = `RB-Custom-${registeredFontPaths.size + 1}`
      registeredFontPaths.set(absolute, GlobalFonts.registerFromPath(absolute, alias) ? alias : null)
    }
    const alias = registeredFontPaths.get(absolute)
    if (!alias) throw new Error(`字体文件无法加载: ${absolute}`)
    return alias
  }
  if (style.fontFamily && GlobalFonts.has(style.fontFamily)) return style.fontFamily
  for (const file of SYSTEM_FONT_CANDIDATES) {
    if (!fsSync.existsSync(file)) continue
    if (!registeredFontPaths.has(file)) {
      registeredFontPaths.set(file, GlobalFonts.registerFromPath(file, 'RB-System-CJK') ? 'RB-System-CJK' : null)
    }
    const alias = registeredFontPaths.get(file)
    if (alias) return alias
  }
  for (const family of CJK_FAMILY_FALLBACKS) {
    if (GlobalFonts.has(family)) return family
  }
  return 'sans-serif'
}

/**
 * Enumerate the font families actually available to the renderer. The panel
 * must offer only names that `ensureCjkFont()` can resolve, otherwise a chosen
 * font would silently fall back during rendering. Sorted with CJK-capable
 * families first so the common Chinese choices are at the top of the picker.
 * @returns {string[]} unique, sorted family names
 */
function listFonts() {
  const known = new Set()
  for (const entry of GlobalFonts.families || []) {
    const family = String(entry?.family || entry || '').trim()
    if (family) known.add(family)
  }
  for (const family of CJK_FAMILY_FALLBACKS) {
    if (GlobalFonts.has(family)) known.add(family)
  }
  const isCjk = name => /yahei|pingfang|noto|deng|simsun|simhei|kaiti|fangsong|songti|jhenghei|wenquanyi|microsoft yahei|cjk|黑体|宋体|楷体|仿宋|微软|华文/i.test(name)
  return Array.from(known).sort((a, b) => {
    const cjkA = isCjk(a) ? 0 : 1
    const cjkB = isCjk(b) ? 0 : 1
    if (cjkA !== cjkB) return cjkA - cjkB
    return a.localeCompare(b)
  })
}

/* ------------------------------------------------------------ line breaking */

/** Characters that must not begin a line (Chinese 避头 rule). */
const NO_LINE_START = new Set(Array.from('，。！？：；、）》」』】〉〕〗〙〟’”…～·%,.?!:;)]}'))
/** Characters that must not end a line (opening brackets/quotes). */
const NO_LINE_END = new Set(Array.from('（《「『【〈〔〖〘‘“([{'))
/** Characters that glue a Latin word into one unbreakable unit. */
const ASCII_WORD_CHAR = /^[A-Za-z0-9@#&_+=.$%/\-]$/

const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' })
const graphemes = text => Array.from(segmenter.segment(text), part => part.segment)

/**
 * Split text into layout units: one CJK character / punctuation / emoji per
 * unit, but a whole Latin word or number run as one unit so "Xiaohongshu"
 * never breaks in the middle.
 */
function tokenize(text) {
  const units = []
  let word = ''
  for (const ch of graphemes(text)) {
    if (ASCII_WORD_CHAR.test(ch)) {
      word += ch
      continue
    }
    if (word) { units.push(word); word = '' }
    units.push(ch)
  }
  if (word) units.push(word)
  return units
}

/**
 * Greedy wrap with Chinese hanging punctuation: a forbidden line-start
 * character is allowed to hang on the previous line, and a forbidden
 * line-end character is carried to the next line.
 */
function wrapParagraph(paragraph, measure, maxWidth) {
  const units = tokenize(paragraph)
  const lines = []
  let current = ''

  const flush = () => {
    if (!current) return
    let carry = ''
    while (current && NO_LINE_END.has(current[current.length - 1])) {
      carry = current[current.length - 1] + carry
      current = current.slice(0, -1)
    }
    const clean = current.replace(/\s+$/g, '')
    if (clean) lines.push(clean)
    current = carry.replace(/^\s+/g, '')
  }

  for (const unit of units) {
    // A single unit wider than the box (long URL / unbroken word): hard split.
    if (unit.length > 1 && measure(unit) > maxWidth) {
      for (const ch of graphemes(unit)) {
        if (current && measure(current + ch) > maxWidth) flush()
        current += ch
      }
      continue
    }
    if (current && measure(current + unit) > maxWidth) {
      if (NO_LINE_START.has(unit)) {
        current += unit // 标点悬挂: keep it with the previous line
        continue
      }
      flush()
    }
    current += unit
  }
  if (current.replace(/\s+/g, '')) lines.push(current.replace(/\s+$/g, ''))
  return lines
}

/** Wrap text honouring explicit newlines; blank lines become spacing lines. */
function wrapText(text, measure, maxWidth) {
  const lines = []
  for (const paragraph of String(text).replace(/\r\n/g, '\n').split('\n')) {
    if (paragraph.trim() === '') { lines.push(''); continue }
    lines.push(...wrapParagraph(paragraph, measure, maxWidth))
  }
  return lines
}

/* --------------------------------------------------------------- pagination */

/**
 * Paragraph-aware chunking for raw `text` input. Whole paragraphs are kept
 * together whenever possible; only a paragraph longer than the whole budget
 * is split, and then at sentence/clause punctuation rather than mid-word.
 */
function splitParagraphAtPunctuation(paragraph, limit, initialUsed = 0) {
  /** Split one oversized paragraph into pieces of at most `limit` chars. */
  const pieces = []
  let rest = paragraph
  let used = initialUsed
  while (rest.length > 0) {
    const room = limit - used
    if (room <= 6) { pieces.push(null); used = 0; continue } // null = page break marker
    if (rest.length <= room) { pieces.push(rest); break }
    let cut = -1
    let clauseCut = -1
    for (let i = Math.min(room, rest.length) - 1; i >= Math.floor(room * 0.45); i--) {
      if ('。！？!?…；;'.includes(rest[i])) { cut = i + 1; break }
      if (clauseCut < 0 && '，,、'.includes(rest[i])) clauseCut = i + 1
    }
    if (cut < 0) cut = clauseCut > 0 ? clauseCut : room
    pieces.push(rest.slice(0, cut))
    rest = rest.slice(cut).trimStart()
    used = 0
  }
  return pieces
}

export function chunkText(text, budget) {
  const limit = Math.max(10, Math.floor(budget))
  const paragraphs = String(text)
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map(part => part.trim())
    .filter(Boolean)
  const chunks = []
  let current = ''
  let used = 0
  const flush = () => {
    if (current.trim()) chunks.push(current.trim())
    current = ''
    used = 0
  }
  const append = (piece, separator) => {
    if (current) { current += separator; used += separator.length }
    current += piece
    used += piece.length
  }

  for (const paragraph of paragraphs) {
    if (current && used + paragraph.length + 2 > limit) flush()
    if (paragraph.length <= limit - used) { append(paragraph, '\n\n'); continue }

    // One paragraph is bigger than a page: cut at the best punctuation.
    let rest = paragraph
    let atPageStart = true
    while (rest.length > 0) {
      const room = limit - used
      if (room <= 6) { flush(); atPageStart = true; continue }
      if (rest.length <= room) {
        append(rest, atPageStart && !current ? '' : '\n')
        break
      }
      let cut = -1
      let clauseCut = -1
      for (let i = Math.min(room, rest.length) - 1; i >= Math.floor(room * 0.45); i--) {
        if ('。！？!?…；;'.includes(rest[i])) { cut = i + 1; break }
        if (clauseCut < 0 && '，,、'.includes(rest[i])) clauseCut = i + 1
      }
      if (cut < 0) cut = clauseCut > 0 ? clauseCut : room
      append(rest.slice(0, cut), atPageStart && !current ? '' : '\n')
      rest = rest.slice(cut).trimStart()
      if (rest.length > 0) { flush(); atPageStart = true }
    }
  }
  flush()
  return chunks
}

/**
 * Balanced pagination (option A for the "under-filled page" fix).
 *
 * The greedy `chunkText` keeps whole paragraphs together, so a short paragraph
 * at a page boundary leaves most of that card blank.  This variant first turns
 * the article into atomic pieces (paragraphs, long ones cut at punctuation,
 * headings glued to the paragraph that follows so a heading never orphaned at
 * a page bottom), then repacks them toward an even per-page character target.
 * Result: pages fill to a similar degree instead of alternating full / sparse.
 */
export function chunkTextBalanced(text, budget) {
  // estimateBudget is deliberately conservative (0.78 factor) so the greedy
  // chunker never overflows; for balanced packing we can use that headroom to
  // fill each card closer to its true line capacity, which removes the big
  // blank band at the bottom of sparse pages.
  const limit = Math.max(10, Math.floor(budget * 1.28))
  const paragraphs = String(text)
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map(part => part.trim())
    .filter(Boolean)

  // Glue a heading mark to the paragraph right after it (no orphan headings),
  // and split oversized paragraphs into <=limit atoms.
  const atoms = []
  for (let i = 0; i < paragraphs.length; i++) {
    let paragraph = paragraphs[i]
    if (HEADING_MARK_AT_START.test(paragraph) && i + 1 < paragraphs.length) {
      paragraph = `${paragraph}\n\n${paragraphs[i + 1]}`
      i++
    }
    if (paragraph.length <= limit) { atoms.push(paragraph); continue }
    for (const piece of splitParagraphAtPunctuation(paragraph, limit)) {
      if (piece !== null) atoms.push(piece)
    }
  }
  if (atoms.length === 0) return []

  const total = atoms.reduce((sum, atom) => sum + atom.length, 0)
  const targetPages = Math.max(1, Math.ceil(total / limit))
  const target = total / targetPages

  // Split any atom larger than the per-page target into <=target pieces so a
  // single long paragraph cannot produce a 15-line page next to a 5-line one.
  const sized = []
  for (const atom of atoms) {
    if (atom.length <= target) { sized.push(atom); continue }
    for (const piece of splitParagraphAtPunctuation(atom, Math.ceil(target))) {
      if (piece !== null) sized.push(piece)
    }
  }

  // Greedy pack toward `target`, allowing a small overshoot rather than leaving
  // a page half empty. Every page lands close to the same character count and
  // therefore the same line count.
  const chunks = []
  let current = ''
  let used = 0
  const tolerance = target * 1.08
  for (const atom of sized) {
    const extra = current ? 2 : 0
    if (current && used + extra + atom.length > tolerance) {
      chunks.push(current)
      current = ''
      used = 0
    }
    if (current) { current += '\n\n'; used += 2 }
    current += atom
    used += atom.length
  }
  if (current) chunks.push(current)
  return chunks
}

/**
 * Split raw text into atomic blocks for measurement-based pagination: one
 * paragraph (text between blank lines) per block, with a Markdown heading
 * glued to the paragraph that follows it so a heading is never orphaned at the
 * bottom of a card. Blocks are the unit that must NOT straddle a page.
 */
function splitBlocks(text) {
  const paragraphs = String(text)
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map(part => part.trim())
    .filter(Boolean)
  const blocks = []
  for (let i = 0; i < paragraphs.length; i++) {
    let block = paragraphs[i]
    if (HEADING_MARK_AT_START.test(block) && i + 1 < paragraphs.length) {
      block = `${block}\n\n${paragraphs[i + 1]}`
      i++
    }
    blocks.push(block)
  }
  return blocks
}

/**
 * Estimate how many characters actually fit in the text box, so raw `text`
 * pagination does not under-fill pages when the caller changes textBox or
 * fontSize. 0.78 discounts punctuation, emoji, Latin words and blank lines.
 *
 * Only used by the legacy character-budget chunkers (`chunkText` /
 * `chunkTextBalanced`), i.e. when `keepBlocks` is turned off.
 */
function estimateBudget(box, style) {
  const charsPerLine = Math.max(6, box.width / (style.fontSize * 1.02))
  const linesPerPage = Math.max(1, box.height / (style.fontSize * style.lineHeight))
  return Math.max(20, Math.round(charsPerLine * linesPerPage * 0.78))
}

/**
 * Wrap text into structured lines. Each line carries its own effective size
 * and heading level so headings can be drawn larger / bold. Heading marks are
 * consumed here — the returned `text` is always clean prose.
 * `baseSize` is the body font size; a heading uses baseSize * titleScale.
 */
function layoutLines(ctx, text, baseSize, style, fontFamily, boxWidth) {
  const measureAt = size => {
    ctx.font = `${size}px "${fontFamily}"`
    ctx.letterSpacing = `${Number(style.letterSpacing) || 0}px`
    return candidate => ctx.measureText(candidate).width
  }
  const lines = []
  const meta = []
  for (const rawLine of String(text).replace(/\r\n/g, '\n').split('\n')) {
    if (rawLine.trim() === '') { lines.push(''); meta.push({ size: baseSize, heading: 0 }); continue }
    const { level, text: visible } = parseHeadingLine(rawLine)
    const size = level ? Math.max(baseSize, Math.round(baseSize * style.titleScale)) : baseSize
    const measure = measureAt(size)
    for (const wrapped of wrapParagraph(visible, measure, boxWidth)) {
      lines.push(wrapped)
      meta.push({ size, heading: level })
    }
  }
  return { lines, meta }
}

/** Sum of per-line heights for a laid-out page. */
function totalHeight(meta, lineHeightFactor) {
  return meta.reduce((sum, line) => sum + line.size * lineHeightFactor, 0)
}

/**
 * Largest body font size at which the text fits the box; falls back to
 * minFontSize. Heading lines are taller and are accounted for in the height.
 */
function fitLayout(ctx, text, box, style, fontFamily) {
  const build = size => {
    const { lines, meta } = layoutLines(ctx, text, size, style, fontFamily, box.width)
    return { size, lines, meta, lineHeight: size * style.lineHeight, fontFamily,
      blockHeight: totalHeight(meta, style.lineHeight) }
  }
  let low = Math.max(8, Math.floor(style.minFontSize))
  let high = Math.max(low, Math.floor(style.fontSize))
  let best = null
  while (low <= high) {
    const size = Math.floor((low + high) / 2)
    const candidate = build(size)
    if (candidate.blockHeight <= box.height) { best = candidate; low = size + 1 }
    else high = size - 1
  }
  if (best) return best
  const overflow = build(Math.max(8, Math.floor(style.minFontSize)))
  overflow.overflow = true
  return overflow
}

/**
 * When even minFontSize overflows, split the laid-out lines across pages,
 * cutting by accumulated per-line height (heading lines take more room).
 */
function splitByHeight(layout, box) {
  const groups = []
  let lines = []
  let meta = []
  let height = 0
  const flush = () => {
    if (lines.length) groups.push({ ...layout, lines, meta, blockHeight: height })
    lines = []; meta = []; height = 0
  }
  // per-line height uses the page's lineHeight factor (size * factor)
  const factor = layout.lineHeight / layout.size
  for (let i = 0; i < layout.lines.length; i++) {
    const h = layout.meta[i].size * factor
    if (lines.length && height + h > box.height) flush()
    lines.push(layout.lines[i]); meta.push(layout.meta[i]); height += h
  }
  flush()
  return groups
}

/* -------------------------------------------- measurement-based pagination */

/** Lay one block out at `size` and return its lines plus the real pixel height. */
function measureBlock(ctx, text, size, style, fontFamily, boxWidth) {
  const { lines, meta } = layoutLines(ctx, text, size, style, fontFamily, boxWidth)
  return { lines, meta, height: totalHeight(meta, style.lineHeight) }
}

/**
 * Largest font size in [floor, size] at which `text` fits `box.height`, or null
 * when even the floor overflows. Used only for a block that cannot fit a whole
 * page: the page shrinks instead of the block being cut in half.
 */
function fitBlockSize(ctx, text, box, style, fontFamily, size, floor) {
  let low = Math.max(8, Math.floor(floor))
  let high = Math.max(low, Math.floor(size))
  let best = null
  while (low <= high) {
    const mid = Math.floor((low + high) / 2)
    if (measureBlock(ctx, text, mid, style, fontFamily, box.width).height <= box.height) {
      best = mid
      low = mid + 1
    } else high = mid - 1
  }
  return best
}

/**
 * Pack whole blocks into pages using the REAL laid-out height of each block.
 *
 * A block is never split: when it does not fit in the space left on the
 * current page it starts the next page, even if that leaves the current page
 * short. Because the decision uses measured line heights instead of an
 * estimated character budget, a page is only closed when the text genuinely
 * no longer fits — which is what removes the "前一页明明还有地方却把一条拆成
 * 两页" behaviour of the character-budget chunkers.
 *
 * @param {object} ctx measuring 2d context
 * @param {string} text cleaned article text
 * @param {{x:number,y:number,width:number,height:number}} box text box
 * @param {object} style sanitized style
 * @param {string} fontFamily resolved font family
 * @param {number} baseSize body font size used for packing
 * @param {number} charCap optional soft per-page character cap (0 = off);
 *   a single block longer than the cap is still kept whole
 * @returns {string[]} page texts (blocks joined by a blank line)
 */
function paginateBlocks(ctx, text, box, style, fontFamily, baseSize, charCap = 0) {
  const blocks = splitBlocks(text)
  if (blocks.length === 0) return []
  const blankLine = baseSize * style.lineHeight
  const pages = []
  let current = []
  let usedHeight = 0
  let usedChars = 0

  const close = () => {
    if (current.length) pages.push(current.join('\n\n'))
    current = []
    usedHeight = 0
    usedChars = 0
  }

  for (const block of blocks) {
    const blockHeight = measureBlock(ctx, block, baseSize, style, fontFamily, box.width).height
    const gap = current.length ? blankLine : 0
    const chars = current.length ? usedChars + 2 + block.length : block.length
    const overHeight = current.length > 0 && usedHeight + gap + blockHeight > box.height
    const overChars = charCap > 0 && current.length > 0 && chars > charCap
    if (overHeight || overChars) close()
    const gapNow = current.length ? blankLine : 0
    usedHeight += gapNow + blockHeight
    usedChars = current.length ? usedChars + 2 + block.length : block.length
    current.push(block)
  }
  close()
  return pages
}

/**
 * Turn one page text into drawable plans. A page whose text overflows the box
 * (only possible for a single block longer than a whole page) gets a smaller
 * font; if even the floor font overflows, the lines are split by height as a
 * last resort so no text is ever dropped.
 */
function planPage(ctx, pageText, box, style, fontFamily, baseSize, floorSize) {
  let size = baseSize
  let measured = measureBlock(ctx, pageText, size, style, fontFamily, box.width)
  if (measured.height > box.height) {
    const fitted = fitBlockSize(ctx, pageText, box, style, fontFamily, baseSize, floorSize)
    if (fitted !== null) {
      size = fitted
      measured = measureBlock(ctx, pageText, size, style, fontFamily, box.width)
    }
  }
  const layout = {
    size,
    lines: measured.lines,
    meta: measured.meta,
    lineHeight: size * style.lineHeight,
    fontFamily,
    blockHeight: measured.height,
  }
  return layout.blockHeight > box.height ? splitByHeight(layout, box) : [layout]
}

/* ------------------------------------------------------------------ drawing */

function drawCover(ctx, image, width, height) {
  const scale = Math.max(width / image.width, height / image.height)
  const w = image.width * scale
  const h = image.height * scale
  ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
}

function drawPage({ background, width, height, box, style, plan, index, count, showPageNumber }) {
  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')
  if (background) drawCover(ctx, background, width, height)
  else {
    ctx.fillStyle = style.background
    ctx.fillRect(0, 0, width, height)
  }

  const meta = plan.meta || plan.lines.map(() => ({ size: plan.size, heading: 0 }))
  const factor = plan.lineHeight / plan.size
  // Option B: spread a short page's leftover vertical space into the gaps
  // between lines so the card bottom isn't a blank band. The gap is capped at
  // 1.6x the natural line height by default: a 6-13 line page still fills the
  // card, but a sparse 2-3 line final page never gets absurdly loose leading.
  // Override the cap with style.maxLineGap (pixels of extra inter-line space).
  let gap = 0
  const natural = meta.reduce((sum, line) => sum + line.size * factor, 0)
  if (style.distributeLines && plan.lines.length > 1 && natural < box.height) {
    const defaultCap = plan.lineHeight * 1.6
    const cap = Number(style.maxLineGap) > 0 ? Number(style.maxLineGap) : defaultCap
    gap = Math.min(cap, (box.height - natural) / (plan.lines.length - 1))
  }
  let cursor = 0
  const rowY = []
  for (let i = 0; i < plan.lines.length; i++) {
    rowY.push(cursor)
    cursor += meta[i].size * factor + (i < plan.lines.length - 1 ? gap : 0)
  }
  const blockHeight = cursor

  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = style.align === 'center' ? 'center' : style.align === 'right' ? 'right' : 'left'
  const x = style.align === 'center'
    ? box.x + box.width / 2
    : style.align === 'right' ? box.x + box.width : box.x
  const top = style.verticalAlign === 'center'
    ? box.y + Math.max(0, (box.height - blockHeight) / 2)
    : style.verticalAlign === 'bottom'
      ? box.y + Math.max(0, box.height - blockHeight)
      : box.y

  plan.lines.forEach((line, row) => {
    if (!line) return
    const lineMeta = meta[row] || { size: plan.size, heading: 0 }
    ctx.fillStyle = style.color
    const bold = lineMeta.heading > 0 && style.titleBold
    ctx.font = `${bold ? 'bold ' : ''}${lineMeta.size}px "${plan.fontFamily}"`
    ctx.letterSpacing = `${Number(style.letterSpacing) || 0}px`
    const metrics = ctx.measureText('中')
    const ascent = metrics.fontBoundingBoxAscent || metrics.actualBoundingBoxAscent || lineMeta.size
    ctx.fillText(line, x, top + rowY[row] + ascent)
  })

  if (showPageNumber) {
    ctx.globalAlpha = 0.42
    ctx.textAlign = 'right'
    ctx.font = `${Math.max(14, Math.round(plan.size * 0.4))}px "${plan.fontFamily}"`
    ctx.fillText(`${index} / ${count}`, box.x + box.width, box.y + box.height + plan.size * 0.55)
    ctx.globalAlpha = 1
  }
  return canvas.toBuffer('image/png')
}

/* ---------------------------------------------------------------- generation */

function sanitizeBox(raw) {
  const box = {
    x: Number(raw?.x) || 0,
    y: Number(raw?.y) || 0,
    width: Number(raw?.width),
    height: Number(raw?.height),
  }
  if (!(box.width > 0) || !(box.height > 0)) {
    throw new Error('textBox 需要正数 width 和 height，例如 {"x":150,"y":320,"width":780,"height":880}')
  }
  return box
}

function sanitizeStyle(raw) {
  const style = { ...DEFAULT_STYLE, ...(raw || {}) }
  for (const key of ['fontSize', 'minFontSize', 'lineHeight', 'letterSpacing', 'titleScale']) {
    style[key] = Number(style[key])
    if (!Number.isFinite(style[key])) throw new Error(`style.${key} 必须是数字`)
  }
  if (!['left', 'center', 'right'].includes(style.align)) throw new Error('style.align 只能是 left/center/right')
  if (!['top', 'center', 'bottom'].includes(style.verticalAlign)) throw new Error('style.verticalAlign 只能是 top/center/bottom')
  style.titleBold = style.titleBold !== false
  style.distributeLines = Boolean(style.distributeLines)
  if (style.titleScale < 1) style.titleScale = 1
  return style
}

/**
 * Render a carousel and write PNG files.
 *
 * @param {object} options
 * @param {string} [options.templateId='cream-note'] built-in template id
 * @param {string} [options.templatePath] absolute path to a user-designed background PNG
 * @param {object} [options.textBox] override {x,y,width,height}
 * @param {object} [options.style] typography overrides
 * @param {string} [options.text] raw text -> auto paginated (mode A)
 * @param {string[]} [options.pages] pre-composed page texts (mode B, LLM rewrite done by the Agent)
 * @param {string} [options.cover] optional first cover page, centered and larger
 * @param {number} [options.maxCharsPerPage] soft character cap per page for `text`; with `keepBlocks` it never cuts a paragraph in half, and when omitted the pages are packed purely by measured height
 * @param {number} [options.maxPages=18] hard cap on generated pages (Xiaohongshu's per-note image limit); if exceeded, the body font is auto-shrunk to fit instead of failing
 * @param {boolean} [options.stripMarkdown=false] strip Markdown syntax (headings/bold/quotes/links) from text, keeping the prose
 * @param {boolean} [options.keepBlocks=true] keep every paragraph whole: paginate by the REAL laid-out height and move a paragraph that does not fit to the next page instead of splitting it. A paragraph longer than a whole page only shrinks that page's font (never below style.minFontSize / 12px)
 * @param {boolean} [options.balancePages=false] legacy: repack paragraphs evenly by estimated character budget; ignored when `keepBlocks` is on
 * @param {boolean} [options.showPageNumber=false] draw "n / N" under the text box
 * @param {string} options.outputDir directory to write PNGs into
 * @param {string} [options.prefix='card'] output filename prefix
 * @param {AbortSignal} [options.signal] cooperative cancellation
 * @returns {Promise<{files: object[], pageCount: number, width: number, height: number, templateId: string, outputDir: string, fontFamily: string, hashtags: string[], fontSizeAdjusted: boolean, originalFontSize: number, adjustedFontSize: number|null, fontSizeNote: string}>}
 */
export async function generate(options = {}) {
  const {
    templateId = 'cream-note',
    templatePath = '',
    textBox = null,
    style: styleOverride = {},
    text = '',
    pages = null,
    cover = '',
    maxCharsPerPage,
    maxPages = 18,
    stripMarkdown = false,
    balancePages = false,
    keepBlocks = true,
    showPageNumber = false,
    outputDir,
    prefix = 'card',
    signal,
  } = options

  const template = getTemplate(templateId)
  const style = sanitizeStyle({ ...template.style, ...styleOverride })
  const box = sanitizeBox(textBox || template.textBox)
  const width = template.width
  const height = template.height
  const fontFamily = ensureCjkFont(style)

  // One background image is reused for every page in v0.1.
  let background = null
  const backgroundPath = templatePath ? path.resolve(templatePath) : template.background
  if (backgroundPath) {
    const bytes = await fs.readFile(backgroundPath)
    background = await loadImage(bytes)
  }

  // `#话题` are publish-time metadata: collect them for the caller, but never
  // draw them onto a card. Applies to cover, raw text and every page equally.
  const hashtags = extractHashtags([cover, pages, text])
  // Markdown stripping is opt-in (raw-article mode). Apply it BEFORE hashtag
  // stripping so a heading like `## #话题` still contributes the tag, and the
  // heading marker itself never reaches the canvas.
  const clean = value => stripHashtags(stripMarkdown ? stripMarkdownSyntax(value, { markHeadings: true }) : value)
  // Cover is a single centered page: no per-heading emphasis or line spread.
  const cleanCover = stripHashtags(stripMarkdown ? stripMarkdownSyntax(cover) : cover)
  const cleanText = clean(text)

  // Two interchangeable inputs: raw text (deterministic pagination) or
  // pre-composed pages (the Agent did any LLM rewriting before calling us).
  // `buildPlansFor` is re-run with a smaller font during auto-fit; `autoBudget`
  // ignores an explicit maxCharsPerPage so the page count genuinely drops.
  const buildPlansFor = (fontSize, autoBudget) => {
    const trialStyle = {
      ...style,
      fontSize,
      // fitLayout's lower bound is minFontSize — it must follow the shrink,
      // otherwise the binary search cannot go below the original floor.
      minFontSize: Math.min(style.minFontSize, fontSize),
    }
    const pagesMode = Array.isArray(pages) && pages.length > 0
    const measuredPaging = keepBlocks && !pagesMode
    // Lower bound for the per-page shrink that rescues a block longer than a
    // whole page. Never below the style's own minFontSize (or 12px).
    const pageFontFloor = Math.max(12, Math.min(style.minFontSize, fontSize))
    const budget = (autoBudget || maxCharsPerPage == null)
      ? estimateBudget(box, trialStyle)
      : Number(maxCharsPerPage) || estimateBudget(box, trialStyle)
    let trialBodyPages
    if (pagesMode) {
      // A page consisting only of hashtags must not become an empty card.
      trialBodyPages = pages.map(String).map(clean).filter(page => page.length > 0)
    } else if (cleanText) {
      if (measuredPaging) {
        // Whole paragraphs, packed by their real laid-out height. An explicit
        // maxCharsPerPage stays a soft cap so a caller-supplied budget still
        // has an effect, but it never cuts a paragraph in half.
        const charCap = (autoBudget || maxCharsPerPage == null) ? 0 : Number(maxCharsPerPage) || 0
        trialBodyPages = paginateBlocks(measureCtx, cleanText, box, trialStyle, fontFamily, fontSize, charCap)
      } else {
        trialBodyPages = balancePages
          ? chunkTextBalanced(cleanText, budget)
          : chunkText(cleanText, budget)
      }
    } else {
      throw new Error('必须提供 text（原始文本）或 pages（已编排好的每页文案）之一；#话题不算正文')
    }
    if (trialBodyPages.length === 0) throw new Error('文本为空，没有可渲染的内容')

    const trialEntries = []
    if (cleanCover) trialEntries.push({ text: cleanCover, isCover: true })
    for (const pageText of trialBodyPages) trialEntries.push({ text: pageText, isCover: false })

    const trialPlans = []
    for (const entry of trialEntries) {
      if (signal?.aborted) throw new Error('生成已取消')
      if (entry.isCover) {
        const pageStyle = { ...trialStyle, fontSize: Math.round(trialStyle.fontSize * 1.55), align: 'center', verticalAlign: 'center', distributeLines: false }
        const layout = fitLayout(measureCtx, entry.text, box, pageStyle, fontFamily)
        const groups = layout.overflow ? splitByHeight(layout, box) : [layout]
        for (const group of groups) trialPlans.push({ ...group, style: pageStyle })
        continue
      }
      if (measuredPaging) {
        // Pages are already whole blocks, so nothing may be re-split here
        // except the last-resort height split inside planPage.
        const groups = planPage(measureCtx, entry.text, box, trialStyle, fontFamily, fontSize, pageFontFloor)
        for (const group of groups) {
          trialPlans.push({
            ...group,
            style: { ...trialStyle, fontSize: group.size, minFontSize: Math.min(trialStyle.minFontSize, group.size) },
          })
        }
        continue
      }
      const layout = fitLayout(measureCtx, entry.text, box, trialStyle, fontFamily)
      const groups = layout.overflow ? splitByHeight(layout, box) : [layout]
      for (const group of groups) trialPlans.push({ ...group, style: trialStyle })
    }
    return trialPlans
  }

  const measureCtx = createCanvas(8, 8).getContext('2d')
  const limit = Math.max(1, Math.floor(Number(maxPages) || 18))
  const AUTO_FIT_MIN_FONT = 12
  const originalFontSize = style.fontSize

  // First attempt honours the caller's font size / char budget exactly.
  let plans = buildPlansFor(originalFontSize, false)
  const originalPageCount = plans.length

  let fontSizeAdjusted = false
  let adjustedFontSize = null
  let fontSizeNote = ''

  // When the article exceeds maxPages, shrink the body font (and widen the
  // per-page budget) until it fits — instead of failing. The panel turns the
  // returned fontSizeNote into a gentle notice rather than a red error.
  if (plans.length > limit && originalFontSize > AUTO_FIT_MIN_FONT) {
    let candidate = originalFontSize
    while (plans.length > limit && candidate > AUTO_FIT_MIN_FONT) {
      // Scale toward sqrt(limit/pages) for fast convergence, but always step
      // down at least 1px so the loop terminates.
      const ratio = Math.sqrt(limit / plans.length)
      candidate = Math.max(AUTO_FIT_MIN_FONT, Math.min(candidate - 1, Math.floor(candidate * ratio)))
      plans = buildPlansFor(candidate, true)
    }
    if (plans.length <= limit && candidate < originalFontSize) {
      fontSizeAdjusted = true
      adjustedFontSize = candidate
      fontSizeNote = `已动态调整正文字号：${originalFontSize}px → ${candidate}px，将 ${originalPageCount} 页内容压缩到 ${limit} 页以内，图片已正常生成。`
    }
  }

  // Even the smallest readable font cannot fit — keep a real error as the
  // last resort so the caller is never silently handed an over-cap carousel.
  if (plans.length > limit) {
    throw new Error(`即使将正文字号缩小到 ${AUTO_FIT_MIN_FONT}px，仍需生成 ${plans.length} 页，超过 maxPages=${limit}；请增大 maxPages 或缩短文本`)
  }

  const dir = path.resolve(outputDir || path.join(process.cwd(), 'redbook-output'))
  await fs.mkdir(dir, { recursive: true })
  const files = []
  for (let index = 0; index < plans.length; index++) {
    if (signal?.aborted) throw new Error('生成已取消')
    const plan = plans[index]
    const filename = `${String(prefix).replace(/[^A-Za-z0-9_-]/g, '-')}-${String(index + 1).padStart(2, '0')}.png`
    const filePath = path.join(dir, filename)
    const buffer = drawPage({
      background, width, height, box,
      style: plan.style, plan,
      index: index + 1, count: plans.length, showPageNumber: Boolean(showPageNumber),
    })
    await fs.writeFile(filePath, buffer)
    files.push({ path: filePath, index: index + 1, lines: plan.lines, fontSize: plan.size })
  }

  return {
    files,
    pageCount: plans.length,
    width,
    height,
    templateId: template.id,
    outputDir: dir,
    fontFamily,
    hashtags,
    fontSizeAdjusted,
    originalFontSize,
    adjustedFontSize,
    fontSizeNote,
  }
}
