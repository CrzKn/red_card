/**
 * Regenerate the 2026-11-23 AI brief using the plugin's new hashtag handling:
 * the source file keeps its trailing #话题 line, and the renderer strips it.
 * Run standalone (no DSH Host) so it always picks up the current source files.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generate } from '../lib/renderer.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = 'D:/DSH/DSH_workspace/AI_Boke/RedBook_Text/xhs-note-2026-11-23.md'
const OUT = path.join(ROOT, 'output', 'brief-2026-11-23')

const raw = fs.readFileSync(SRC, 'utf8')
const blocks = raw.split(/\n\s*\n/).map(block => block.trim()).filter(Boolean)
const items = blocks.slice(1, -1)
const hashtagLine = blocks.at(-1)
console.log(`items: ${items.length} | trailing line: ${hashtagLine}`)

// Two numbered items per card; keep the hashtag line on the last page on
// purpose, so the plugin itself must remove it (and report it separately).
const pages = []
for (let i = 0; i < items.length; i += 2) {
  let chunk = items.slice(i, i + 2).join('\n\n')
  if (i + 2 >= items.length) chunk += '\n\n' + hashtagLine
  pages.push(chunk)
}

const result = await generate({
  templateId: 'cream-note',
  cover: 'AI观察员\n2026-11-23\n今日 AI 简报',
  pages,
  style: { fontSize: 48, lineHeight: 1.68 },
  prefix: 'brief-1123',
  showPageNumber: true,
  maxPages: 18,
  outputDir: OUT,
})

console.log(`pageCount: ${result.pageCount} | size: ${result.width}x${result.height} | font: ${result.fontFamily}`)
console.log(`hashtags (publish metadata, NOT drawn): ${result.hashtags.join(' ')}`)
for (const file of result.files) {
  console.log(`#${file.index} ${file.path} (${file.lines.length} lines)`)
  for (const line of file.lines) {
    if (line.includes('#')) throw new Error(`话题标签仍出现在图片上: "${line}"`)
  }
}
console.log('OK: no hashtag rendered on any page')
