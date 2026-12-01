/**
 * v0.2 template library: user-uploaded background images persisted under
 * DSH_HOME (attachment/workspace side), plus the two built-in templates.
 *
 * A library entry is the same "整张图已经设计好，只留一块空白贴字" model as a
 * built-in template: one background PNG/JPEG/WebP + one textBox + one style.
 * The renderer itself is unchanged — resolveTemplate() expands a library id
 * into the existing templateId/templatePath/textBox/style arguments.
 * @module
 */
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  BUILTIN_TEMPLATES,
  DEFAULT_STYLE,
  DEFAULT_WIDTH,
  DEFAULT_HEIGHT,
  listTemplates,
} from './templates.js'
import { detectTextBox } from './detect.js'

const LIBRARY_VERSION = 1
const MAX_IMAGE_BYTES = 20 * 1024 * 1024
const DEFAULT_USER_BOX = Object.freeze({ x: 120, y: 200, width: 840, height: 1040 })

/** Root directory for all persistent v0.2 data (DSH_HOME attachment side). */
export function getLibraryDir() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'redbook-card')
}

export function getTemplatesDir() {
  return path.join(getLibraryDir(), 'templates')
}

export function getPreviewDir() {
  return path.join(getLibraryDir(), 'preview')
}

export function getOutputDir() {
  return path.join(getLibraryDir(), 'output')
}

function libraryFile() {
  return path.join(getLibraryDir(), 'library.json')
}

/** Read the durable library; a missing or corrupt file degrades to "no user templates". */
export async function readLibrary() {
  try {
    const parsed = JSON.parse(await fs.readFile(libraryFile(), 'utf8'))
    if (parsed && parsed.version === LIBRARY_VERSION && Array.isArray(parsed.templates)) return parsed
  } catch {
    // Missing file or unreadable JSON: start clean rather than breaking the panel.
  }
  return { version: LIBRARY_VERSION, templates: [] }
}

export async function writeLibrary(data) {
  const dir = getLibraryDir()
  await fs.mkdir(dir, { recursive: true })
  const body = JSON.stringify({ version: LIBRARY_VERSION, templates: data.templates || [] }, null, 2)
  const temp = path.join(dir, `library.${process.pid}.tmp`)
  await fs.writeFile(temp, body, 'utf8')
  await fs.rename(temp, libraryFile())
}

/** Serializable inventory: built-ins first, then user templates. */
export async function listAllTemplates() {
  const builtins = listTemplates().map(template => ({
    ...template,
    style: { ...template.defaultStyle },
    builtin: true,
    thumbnail: `/api/red-card/thumbnail?id=${encodeURIComponent(template.id)}`,
  }))
  const library = await readLibrary()
  const users = library.templates
    .filter(entry => entry && typeof entry.id === 'string')
    .map(entry => ({
      id: entry.id,
      name: entry.name,
      description: entry.description || '用户上传的背景模板',
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
      textBox: { ...DEFAULT_USER_BOX, ...(entry.textBox || {}) },
      defaultStyle: { ...DEFAULT_STYLE, ...(entry.style || {}) },
      style: { ...DEFAULT_STYLE, ...(entry.style || {}) },
      // resolveTemplate()/getBackgroundPath() rebuild the on-disk filename from
      // this extension; without it a .jpg/.webp upload would look for .png.
      ext: entry.ext || '.png',
      mediaType: entry.mediaType || 'image/png',
      builtin: false,
      detected: !!entry.detected,
      createdAt: entry.createdAt,
      attachment: entry.attachment || null,
      thumbnail: `/api/red-card/thumbnail?id=${encodeURIComponent(entry.id)}`,
    }))
  return [...builtins, ...users]
}

export async function getTemplateEntry(id) {
  const all = await listAllTemplates()
  return all.find(template => template.id === id) || null
}

/**
 * Expand any library id into arguments accepted by renderer.generate().
 * Built-ins keep their own id; user templates use `blank` as the base and
 * supply their background through templatePath.
 */
export async function resolveTemplate(id, overrides = {}) {
  const entry = await getTemplateEntry(id || 'cream-note')
  if (!entry) throw new Error(`未知模板 "${id}"，请调用 list_templates 查看可用模板`)
  const base = entry.builtin
    ? {
      templateId: entry.id,
      templatePath: '',
      textBox: { ...entry.textBox },
      style: { ...entry.style },
    }
    : {
      templateId: 'blank',
      templatePath: path.join(getTemplatesDir(), `${entry.id}${entry.ext || '.png'}`),
      textBox: { ...entry.textBox },
      style: { ...entry.style },
    }
  return {
    ...base,
    ...(overrides.textBox ? { textBox: overrides.textBox } : {}),
    ...(overrides.style ? { style: { ...base.style, ...overrides.style } } : {}),
  }
}

/** Absolute path of one template's background bytes, or null for `blank`. */
export async function getBackgroundPath(id) {
  const entry = await getTemplateEntry(id)
  if (!entry) throw new Error(`未知模板 "${id}"`)
  if (entry.builtin) {
    const builtin = BUILTIN_TEMPLATES.find(template => template.id === id)
    return builtin?.background || null
  }
  return path.join(getTemplatesDir(), `${entry.id}${entry.ext || '.png'}`)
}

function decodeDataUrl(dataUrl) {
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || '').trim())
  if (!match) throw new Error('图片必须是 data:image/(png|jpeg|webp);base64,… 格式')
  const bytes = Buffer.from(match[2], 'base64')
  if (!(bytes.length > 0) || bytes.length > MAX_IMAGE_BYTES) {
    throw new Error(`图片大小必须在 1 字节 ~ ${MAX_IMAGE_BYTES} 字节之间`)
  }
  const ext = `.${match[1] === 'jpeg' ? 'jpg' : match[1]}`
  // Magic-byte check: loadImage() would fail later with a much worse message.
  const isPng = match[1] === 'png' && bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
  const isJpeg = match[1] === 'jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8
  const isWebp = match[1] === 'webp' && bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  if (!isPng && !isJpeg && !isWebp) throw new Error('图片字节与声明的格式不符（PNG/JPEG/WebP magic 校验失败）')
  return { bytes, ext, mediaType: `image/${match[1]}` }
}

function cleanName(name) {
  const text = String(name || '').trim().replace(/[\\/\r\n\t]/g, '').slice(0, 40)
  if (!text) throw new Error('模板名称不能为空')
  return text
}

function cleanBox(raw) {
  const box = {
    x: Math.max(0, Math.round(Number(raw?.x) || 0)),
    y: Math.max(0, Math.round(Number(raw?.y) || 0)),
    width: Math.round(Number(raw?.width) || DEFAULT_USER_BOX.width),
    height: Math.round(Number(raw?.height) || DEFAULT_USER_BOX.height),
  }
  if (!(box.width > 0) || !(box.height > 0)) throw new Error('textBox 需要正数 width / height')
  if (box.width > DEFAULT_WIDTH || box.height > DEFAULT_HEIGHT) throw new Error('textBox 不能大于 1080×1440')
  return box
}

function cleanStyle(raw) {
  const allowed = ['fontFamily', 'fontPath', 'fontSize', 'minFontSize', 'lineHeight', 'color', 'background', 'align', 'verticalAlign', 'letterSpacing']
  const style = { ...DEFAULT_STYLE }
  for (const key of allowed) {
    if (raw && Object.prototype.hasOwnProperty.call(raw, key)) style[key] = raw[key]
  }
  return style
}

/**
 * Persist one uploaded background as a library template.
 * `attachment` optionally records the dsh-client-file-upload receipt reference
 * so the same bytes can also be found in DSH_HOME/attachments.
 */
export async function createTemplate({ name, dataUrl, textBox, style, description, attachment, detected: detectedHint }) {
  const { bytes, ext, mediaType } = decodeDataUrl(dataUrl)
  const library = await readLibrary()
  const id = `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  await fs.mkdir(getTemplatesDir(), { recursive: true })
  await fs.writeFile(path.join(getTemplatesDir(), `${id}${ext}`), bytes)
  // Auto-detect the blank card in well-designed templates so text lands in the
  // right place out of the box. An explicit textBox from the caller wins (the
  // panel sends back the detected/user-adjusted coordinates); detection runs
  // when the caller did not supply a box at all (e.g. the Agent tool path).
  let detected = !!detectedHint
  let finalBox = null
  if (textBox && (Number(textBox.x) || Number(textBox.y) || Number(textBox.width) || Number(textBox.height))) {
    finalBox = cleanBox(textBox)
  } else {
    finalBox = await detectTextBox(bytes)
    detected = !!finalBox
  }
  if (!finalBox) finalBox = { ...DEFAULT_USER_BOX }
  const entry = {
    id,
    name: cleanName(name),
    description: String(description || '').trim().slice(0, 120) || '用户上传的背景模板',
    ext,
    mediaType,
    bytes: bytes.length,
    textBox: finalBox,
    detected,
    style: cleanStyle(style),
    attachment: attachment && typeof attachment === 'object'
      ? { attachmentId: String(attachment.attachmentId || ''), name: String(attachment.name || ''), bytes: Number(attachment.bytes) || 0 }
      : null,
    createdAt: new Date().toISOString(),
  }
  library.templates.push(entry)
  await writeLibrary(library)
  return { ...entry, builtin: false }
}

/**
 * Re-detect (or explicitly set) the text box of an existing user template.
 * Used by the panel's "校正文本框" button so templates uploaded before auto
 * detection can be fixed in place. Built-ins are never modified.
 */
export async function relocateTemplate(id, explicitBox) {
  const entry = await getTemplateEntry(id)
  if (!entry) throw new Error(`未知模板 "${id}"`)
  if (entry.builtin) throw new Error('内置模板不能校正')
  const filePath = path.join(getTemplatesDir(), `${id}${entry.ext || '.png'}`)
  let box = explicitBox ? cleanBox(explicitBox) : null
  let detected = false
  if (!box) {
    try {
      box = await detectTextBox(await fs.readFile(filePath))
      detected = !!box
    } catch {
      // fall through to default
    }
  }
  if (!box) box = { ...DEFAULT_USER_BOX }
  const library = await readLibrary()
  const next = library.templates.map(item => item.id === id ? { ...item, textBox: box, detected } : item)
  await writeLibrary({ templates: next })
  return { id, textBox: box, detected }
}

/**
 * Update the typography style of an existing user template (the phase-1 style
 * editor: font size / color / font family). Only the keys the renderer uses are
 * accepted; unknown keys are preserved from the stored entry so typography-mode
 * settings such as titleScale/distributeLines are not clobbered. Built-ins are
 * never modified.
 */
export async function updateStyle(id, stylePatch) {
  const entry = await getTemplateEntry(id)
  if (!entry) throw new Error(`未知模板 "${id}"`)
  if (entry.builtin) throw new Error('内置模板样式不能改写')
  const library = await readLibrary()
  const raw = entry.style || {}
  const patch = stylePatch && typeof stylePatch === 'object' ? stylePatch : {}
  // Validate the three editor-owned fields so a malformed request cannot persist
  // a broken style (e.g. a colour the canvas would reject or a negative size).
  const owned = {}
  if (patch.fontFamily != null) owned.fontFamily = String(patch.fontFamily).slice(0, 120)
  if (patch.color != null) {
    const color = String(patch.color).trim()
    if (!/^#[0-9a-fA-F]{3,8}$/.test(color)) throw new Error('颜色必须是 #RGB / #RRGGBB 格式')
    owned.color = color
  }
  if (patch.fontSize != null) {
    const size = Number(patch.fontSize)
    if (!Number.isFinite(size) || size < 8 || size > 200) throw new Error('字号必须在 8 ~ 200 之间')
    owned.fontSize = Math.round(size)
  }
  const merged = { ...raw, ...owned }
  // cleanStyle validates/normalises the known typography keys on top of DEFAULT_STYLE;
  // spread the entry's original style first so non-editor keys survive the write.
  const nextStyle = { ...raw, ...cleanStyle(merged) }
  const next = library.templates.map(item => item.id === id ? { ...item, style: nextStyle } : item)
  await writeLibrary({ templates: next })
  return { id, style: nextStyle }
}

/** Delete one user template. Built-ins are never removable. */
export async function deleteTemplate(id) {
  const entry = await getTemplateEntry(id)
  if (!entry) throw new Error(`未知模板 "${id}"`)
  if (entry.builtin) throw new Error('内置模板不能删除')
  const library = await readLibrary()
  const next = library.templates.filter(item => item.id !== id)
  if (next.length === library.templates.length) throw new Error(`模板 "${id}" 不在模板库中`)
  await writeLibrary({ templates: next })
  const raw = library.templates.find(item => item.id === id)
  if (raw) {
    try {
      await fs.unlink(path.join(getTemplatesDir(), `${id}${raw.ext || '.png'}`))
    } catch {
      // A missing background file must not block metadata removal.
    }
  }
  return { id, deleted: true }
}

export const LIBRARY_DEFAULTS = Object.freeze({
  width: DEFAULT_WIDTH,
  height: DEFAULT_HEIGHT,
  textBox: DEFAULT_USER_BOX,
  style: DEFAULT_STYLE,
  maxImageBytes: MAX_IMAGE_BYTES,
})
