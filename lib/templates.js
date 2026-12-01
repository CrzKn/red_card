/** Built-in template registry for the RedBook card renderer. @module */
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Absolute directory of this package, so a linked local install still finds its assets. */
export const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export const DEFAULT_WIDTH = 1080
export const DEFAULT_HEIGHT = 1440

/** Baseline typography shared by every built-in template. */
export const DEFAULT_STYLE = Object.freeze({
  fontFamily: 'Microsoft YaHei',
  fontPath: '',
  fontSize: 52,
  minFontSize: 30,
  lineHeight: 1.65,
  color: '#2B2B2B',
  background: '#FFFFFF',
  align: 'left',
  verticalAlign: 'top',
  letterSpacing: 0,
  // Heading emphasis (mode C raw-article): ATX headings are drawn larger / bold.
  titleScale: 1.35,
  titleBold: true,
  // Visually fill sparse pages by distributing the leftover vertical space
  // between lines instead of leaving a blank band at the card bottom.
  distributeLines: false,
})

/**
 * A template is a fully designed background image plus ONE blank text box.
 * The renderer never draws decoration of its own: it only composites text
 * into `textBox`. This is the "整张图已经设计好，只留一块空白贴字" model.
 */
export const BUILTIN_TEMPLATES = Object.freeze([
  {
    id: 'cream-note',
    name: '奶油便签',
    description: '米色渐变底 + 白色卡片，顶部彩色圆点与底部分隔线，中间 780×880 的整块空白贴字区。',
    background: path.join(PACKAGE_DIR, 'templates', 'cream-note.png'),
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    textBox: { x: 150, y: 320, width: 780, height: 880 },
    style: { ...DEFAULT_STYLE },
  },
  {
    id: 'blank',
    name: '纯色空白',
    description: '不加载背景图，只填纯色底 + 一个文字区。适合先用 templatePath 换成自己的设计稿。',
    background: null,
    width: DEFAULT_WIDTH,
    height: DEFAULT_HEIGHT,
    textBox: { x: 120, y: 200, width: 840, height: 1040 },
    style: { ...DEFAULT_STYLE },
  },
])

/** Look up a built-in template by id, throwing with the known ids. */
export function getTemplate(id) {
  const found = BUILTIN_TEMPLATES.find(template => template.id === id)
  if (!found) {
    throw new Error(`未知模板 "${id}"，可用模板: ${BUILTIN_TEMPLATES.map(t => t.id).join(', ')}`)
  }
  return found
}

/** Serializable template inventory for the list_templates tool action. */
export function listTemplates() {
  return BUILTIN_TEMPLATES.map(({ id, name, description, width, height, textBox, style }) => ({
    id, name, description, width, height, textBox,
    defaultStyle: { ...style },
  }))
}
