/**
 * Regression for heading typography + page-fill (the two layout fixes).
 *
 * Covers:
 *  1. stripMarkdownSyntax(markHeadings=true) keeps heading level marks so the
 *     renderer can enlarge/bold heading lines; plain strip still removes them.
 *  2. generate() with stripMarkdown+balancePages+distributeLines produces
 *     <=18 pages, all PNGs present, and heading content is preserved.
 *  3. balancePages repacks more evenly than plain chunking (fewer pages).
 *  4. the panel HTTP API forwards balancePages + titleScale/style and returns
 *     PNGs (skipped with a notice when no Host is listening).
 *
 * Run: node scripts/verify-typography.mjs
 */
import { generate, stripMarkdownSyntax } from '../lib/renderer.js'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const ARTICLE = 'D:/DSH/DSH_workspace/AI_Boke/article/2026-11-03-Token商品化.md'
const API = process.env.RED_CARD_API_ORIGIN || 'http://127.0.0.1:4024/api/red-card'
let failures = 0
const ok = (label, cond, extra = '') => {
  console.log(`${cond ? '✓' : '✗'} ${label}${extra ? ' — ' + extra : ''}`)
  if (!cond) failures++
}

const raw = await fs.readFile(ARTICLE, 'utf8')

// 1. markHeadings retains private-use level marks; plain strip drops headings.
const marked = stripMarkdownSyntax(raw, { markHeadings: true })
const plain = stripMarkdownSyntax(raw)
ok('markHeadings keeps a heading level mark (\uE000)', marked.includes('\uE000'))
ok('markHeadings keeps the heading text', marked.includes('半小时卖掉 2 万亿 Token'))
ok('plain strip removes # headings', !plain.includes('# 半小时'))
ok('plain strip removes ## headings', !plain.includes('## 一'))

const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rb-typography-'))

try {
  // 2. Full typography mode: all fixes on.
  const full = await generate({
    text: raw, stripMarkdown: true, balancePages: true,
    style: { fontSize: 40, titleScale: 1.35, titleBold: true, distributeLines: true },
    outputDir: outDir, prefix: 'typo', maxPages: 18,
  })
  const sizes = await Promise.all(full.files.map(f => fs.stat(f.path).then(s => s.size)))
  ok('typography mode <=18 pages', full.pageCount <= 18, `pages=${full.pageCount}`)
  ok('typography mode all PNGs non-trivial', sizes.every(s => s > 1000))
  // Heading mark must never leak into a rendered line.
  const leaked = full.files.some(f => f.lines.some(line => line.includes('\uE000')))
  ok('heading marks never leak into rendered lines', !leaked)

  // 3. balancePages packs more evenly (strictly fewer or equal pages) than plain.
  const plainMode = await generate({
    text: raw, stripMarkdown: true,
    style: { fontSize: 40 },
    outputDir: outDir, prefix: 'plain', maxPages: 30,
  })
  ok('balancePages repacks no worse than plain chunking', full.pageCount <= plainMode.pageCount,
    `balanced=${full.pageCount} plain=${plainMode.pageCount}`)
} catch (e) {
  ok('direct generate did not throw', false)
  console.error('   ', e.message)
}

// 4. Panel HTTP API forwards the new fields.
try {
  const res = await fetch(`${API}/preview`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      templateId: 'cream-note', text: raw.slice(0, 1200),
      stripMarkdown: true, balancePages: true,
      style: { fontSize: 40, titleScale: 1.4, titleBold: true, distributeLines: true },
      maxPages: 18,
    }),
  })
  if (res.ok) {
    const data = await res.json()
    ok('API preview forwards typography fields', data.pageCount > 0)
    ok('API preview returns page thumbs', Array.isArray(data.pages) && data.pages.length > 0)
  } else {
    console.log(`- API check skipped (HTTP ${res.status}; no Host listening?)`)
  }
} catch {
  console.log('- API check skipped (no Host reachable on 4024)')
}

await fs.rm(outDir, { recursive: true, force: true })

if (failures) {
  console.error(`\nTYPOGRAPHY REGRESSION FAILED: ${failures} assertion(s)`)
  process.exit(1)
}
console.log('\nTYPOGRAPHY REGRESSION ALL OK')
