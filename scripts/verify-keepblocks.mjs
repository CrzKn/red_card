// Regression test for keepBlocks pagination (default behaviour).
//
// 1. No paragraph may straddle two pages: each source paragraph must appear
//    completely inside exactly one rendered page.
// 2. No page may overflow its text box.
// 3. keepBlocks:false must keep the legacy character-budget pagination.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { generate } from '../lib/renderer.js'
import { getTemplate } from '../lib/templates.js'

const SRC = 'D:/DSH/DSH_workspace/AI_Boke/RedBook_Text/xhs-note-2026-12-06.md'
const md = fs.readFileSync(SRC, 'utf8')
const OUT = 'D:/DSH/DSH_workspace/RedBook_Card/output/_verify-keepblocks'

const squash = s => s.replace(/\s+/g, '')
const sourceParagraphs = md
  .replace(/\r\n/g, '\n')
  .split(/\n{2,}/)
  .map(p => squash(p.replace(/#[^\s#，。！？、；：,.;:!?]+/g, '')))
  .filter(Boolean)

async function run(label, opts, { expectWholeBlocks = true } = {}) {
  const res = await generate({ ...opts, outputDir: OUT, prefix: label.replace(/\W+/g, '-') })
  const template = getTemplate(opts.templateId || 'cream-note')
  const box = opts.textBox || template.textBox
  const lineHeight = Number(opts.style?.lineHeight ?? template.style.lineHeight)
  const pageTexts = res.files.map(f => squash(f.lines.join('')))

  const overflow = res.files.filter(f => f.lines.length * f.fontSize * lineHeight > box.height + 0.5)
  assert.equal(overflow.length, 0, `${label}: page overflows text box (${overflow.map(f => `p${f.index}`).join(',')})`)

  if (expectWholeBlocks) {
    const split = []
    for (const para of sourceParagraphs) {
      const hits = pageTexts.filter(page => page.includes(para)).length
      if (hits !== 1) split.push(`${para.slice(0, 18)}… (found on ${hits} pages)`)
    }
    assert.equal(split.length, 0, `${label}: paragraph split across pages -> ${split.join(' | ')}`)
  }

  console.log(`ok  ${label}: ${res.pageCount} pages, fonts ${[...new Set(res.files.map(f => f.fontSize))].join(',')}${res.fontSizeAdjusted ? ` (${res.fontSizeNote})` : ''}`)
  return res
}

await run('default-text', { text: md })
await run('strip-markdown', { text: md, stripMarkdown: true })
await run('strip-cover', { text: md, stripMarkdown: true, cover: 'AI 观察员 · 12月6日' })
await run('font-40', { text: md, stripMarkdown: true, style: { fontSize: 40 } })
await run('font-44', { text: md, stripMarkdown: true, style: { fontSize: 44 } })
await run('font-48', { text: md, stripMarkdown: true, style: { fontSize: 48 } })
await run('blank-template', { text: md, stripMarkdown: true, templateId: 'blank' })
await run('soft-cap-80', { text: md, stripMarkdown: true, maxCharsPerPage: 80 })
await run('max-pages-5', { text: md, stripMarkdown: true, maxPages: 5 })

// Legacy path: character-budget pagination is still available and still
// splits paragraphs (that is exactly the old behaviour we are replacing).
const legacy = await run('legacy-off', { text: md, stripMarkdown: true, keepBlocks: false }, { expectWholeBlocks: false })
assert.ok(legacy.pageCount > 10, 'legacy path should still produce the old, longer pagination')

console.log('\nall keepBlocks checks passed')
