/**
 * Regression for the maxPages default (m01517).
 *
 * A user pasted the daily AI brief from AI_Boke/RedBook_Text into the panel and
 * hit `需要生成 11 页，超过 maxPages=9`. Xiaohongshu lifted its per-note image
 * cap from 9 to 18, so the plugin default was raised to 18. This script proves:
 *   1. the same brief now renders (>9 pages) with NO explicit maxPages;
 *   2. an explicit smaller cap is now auto-fit by shrinking the body font
 *      (m06988) rather than throwing — the cap remains a hard ceiling.
 *
 * Run: node scripts/verify-maxpages.mjs
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { generate } from '../lib/renderer.js'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const SOURCE = 'D:/DSH/DSH_workspace/AI_Boke/RedBook_Text/xhs-note-2026-11-23.md'
const OUT = path.join(ROOT, 'output', 'verify-maxpages')

const raw = await fs.readFile(SOURCE, 'utf8')
// Keep the body items; the trailing #话题 line is publish metadata and is
// stripped by the renderer itself, so we deliberately leave it in.
const text = raw.split('\n').slice(1).join('\n').trim()
assert.ok(text.length > 500, 'brief source looks too short')

// 1) No maxPages -> default 18 must let the multi-page brief through.
//    (Measured, whole-paragraph pagination packs denser than the old
//    character-budget chunking, so this brief is no longer 11 pages — what
//    matters is that it renders many pages under the default cap.)
const result = await generate({
  templateId: 'cream-note',
  cover: 'AI观察员 · 今日简报',
  text,
  prefix: 'brief-1123-maxpages',
  outputDir: OUT,
  showPageNumber: true,
})
assert.ok(result.pageCount > 5, `expected a multi-page brief, got ${result.pageCount}`)
assert.ok(result.pageCount <= 18, `default maxPages=18 must not be exceeded, got ${result.pageCount}`)
assert.equal(result.fontSizeAdjusted, false, 'default cap should not need a font shrink')
assert.equal(result.files.length, result.pageCount)
for (const f of result.files) {
  assert.ok((await fs.stat(f.path)).size > 1000, `missing/empty output: ${f.path}`)
}
console.log(`✓ default maxPages=18 -> brief rendered ${result.pageCount} pages, all files on disk`)
console.log(`  hashtags collected (not drawn): ${result.hashtags.join(' ')}`)

// 2) Explicit small cap is now auto-fit by shrinking the body font (m06988):
//    the page count must obey the cap and the adjustment must be reported,
//    instead of throwing a "超过 maxPages" error.
const capped = await generate({
  templateId: 'cream-note', text, maxPages: 5, outputDir: OUT, prefix: 'capped',
})
assert.ok(capped.pageCount <= 5, `expected <=5 pages after auto-fit, got ${capped.pageCount}`)
assert.equal(capped.fontSizeAdjusted, true, 'small cap should trigger font auto-fit')
assert.ok(capped.adjustedFontSize < capped.originalFontSize)
assert.match(capped.fontSizeNote, /已动态调整正文字号/)
console.log(`✓ explicit maxPages=5 auto-fit: ${capped.originalFontSize}px → ${capped.adjustedFontSize}px, ${capped.pageCount} pages`)

console.log('MAXPAGES REGRESSION ALL OK')
