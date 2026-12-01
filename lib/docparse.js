/**
 * Dependency-free document → plain-text extraction for the panel's "import
 * document" button. Only three families are supported:
 *
 *   - plain text  (.txt .md .markdown .text .log .csv .json .yaml ...)
 *   - HTML        (.html .htm .xhtml) — tags stripped, entities decoded
 *   - DOCX        (.docx) — the OOXML ZIP container is read with Node's zlib
 *                 (no external library); paragraph/runs become lines.
 *
 * PDF is deliberately NOT supported: reliable text extraction needs a large
 * parser (pdf.js). We return a clear error so the user knows to paste text or
 * convert it first. Everything here is deterministic and runs on the Host.
 * @module
 */
import zlib from 'node:zlib'

export const SUPPORTED_EXTENSIONS = Object.freeze([
  '.txt', '.md', '.markdown', '.text', '.log', '.csv', '.json',
  '.yaml', '.yml', '.ini', '.html', '.htm', '.xhtml', '.docx',
])

function decodeEntities(input) {
  return String(input)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

function decodeUtf8(bytes) {
  const buf = Buffer.from(bytes)
  // Strip UTF-8 BOM if present.
  return buf.toString('utf8').replace(/^\uFEFF/, '')
}

/** Plain text / Markdown: decode UTF-8 verbatim (content is the article itself). */
export function parseText(bytes) {
  return decodeUtf8(bytes).replace(/\r\n?/g, '\n')
}

/** HTML: drop scripts/styles, keep block breaks, decode entities. */
export function parseHtml(bytes) {
  return decodeEntities(decodeUtf8(bytes)
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<\/(?:p|div|li|ul|ol|h[1-6]|tr|section|article|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim())
}

/**
 * Read one entry out of a ZIP container without any library.
 * DOCX is a ZIP; we only need `word/document.xml`, which is deflate-compressed
 * (method 8) in normal Word output (method 0 stored is handled too).
 */
function readZipEntry(buf, wanted) {
  if (buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) {
    throw new Error('不是有效的 DOCX（ZIP）文件')
  }
  // End of Central Directory record sits at the tail; find its signature.
  let eocd = -1
  for (let i = buf.length - 22; i >= 0; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('DOCX 结构损坏：找不到中央目录')
  const count = buf.readUInt16LE(eocd + 10)
  const cdOff = buf.readUInt32LE(eocd + 16)
  let off = cdOff
  for (let i = 0; i < count; i += 1) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) break
    const method = buf.readUInt16LE(off + 10)
    const compSize = buf.readUInt32LE(off + 20)
    const nameLen = buf.readUInt16LE(off + 28)
    const extraLen = buf.readUInt16LE(off + 30)
    const commentLen = buf.readUInt16LE(off + 32)
    const localOff = buf.readUInt32LE(off + 42)
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen)
    if (name === wanted) {
      if (localOff + 30 > buf.length) throw new Error('DOCX 结构损坏：局部头越界')
      const localNameLen = buf.readUInt16LE(localOff + 26)
      const localExtraLen = buf.readUInt16LE(localOff + 28)
      const dataStart = localOff + 30 + localNameLen + localExtraLen
      const raw = buf.subarray(dataStart, dataStart + compSize)
      if (method === 8) return zlib.inflateRawSync(raw)
      if (method === 0) return Buffer.from(raw)
      throw new Error(`DOCX 使用了不支持的压缩方式（${method}）`)
    }
    off += 46 + nameLen + extraLen + commentLen
  }
  throw new Error(`DOCX 内找不到 ${wanted}`)
}

/** DOCX: extract paragraph text from word/document.xml. */
export function parseDocx(bytes) {
  const xml = readZipEntry(Buffer.from(bytes), 'word/document.xml').toString('utf8')
  const paragraphs = []
  // Split on paragraph boundaries first so we can keep one line per paragraph.
  for (const chunk of xml.split(/<\/w:p\s*>/)) {
    // A paragraph is made of <w:t> runs; tabs and explicit breaks become
    // whitespace, all other markup is ignored.
    const withBreaks = chunk
      .replace(/<w:tab\s*\/?\s*>/g, '\t')
      .replace(/<w:br\s*\/?\s*>/g, '\n')
    const runs = [...withBreaks.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
      .map(m => decodeEntities(m[1]))
    const text = runs.join('').replace(/\r\n?/g, '\n').trim()
    if (text) paragraphs.push(text)
  }
  const result = paragraphs.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  if (!result) throw new Error('DOCX 中没有可提取的文字（可能是纯图片文档）')
  return result
}

/**
 * Unified entry point. `name` decides the parser; `bytes` is the raw file.
 * Returns { text, filename, format }. Throws a human-readable Error for
 * unsupported or broken files so the panel can show it directly.
 */
export function parseDocument(name, bytes) {
  const filename = String(name || '').split(/[\\/]/).pop() || 'document'
  const lower = filename.toLowerCase()
  const ext = lower.includes('.') ? lower.slice(lower.lastIndexOf('.')) : ''

  if (ext === '.pdf') {
    throw new Error('暂不支持 PDF：请先把内容复制粘贴进来，或另存为 .docx / .txt / .md 再上传')
  }
  if (ext === '.docx') {
    return { text: parseDocx(bytes), filename, format: 'docx' }
  }
  if (ext === '.html' || ext === '.htm' || ext === '.xhtml') {
    return { text: parseHtml(bytes), filename, format: 'html' }
  }
  if (SUPPORTED_EXTENSIONS.includes(ext) || ext === '') {
    return { text: parseText(bytes), filename, format: 'text' }
  }
  throw new Error(`暂不支持 ${ext || '该'} 格式：请用 .docx / .txt / .md / .html，或直接粘贴正文`)
}
