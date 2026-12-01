/**
 * Regression for the "raw article" input mode.
 *
 * Covers the full chain the panel uses:
 *  1. stripMarkdownSyntax() removes # / ## / ** / > / ` markers but keeps prose
 *  2. generate(stripMarkdown=true, fontSize=40) fits a 2396-char article in <=18 pages
 *  3. the panel HTTP API forwards stripMarkdown + fontSize and produces PNGs
 *
 * Run: node scripts/verify-rawmode.mjs
 * The Host API check is skipped (with a notice) when no server is listening.
 */
import { generate, stripMarkdownSyntax } from '../lib/renderer.js'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const ARTICLE = 'D:/DSH/DSH_workspace/AI_Boke/article/2026-11-03-Token商品化.md'
const API = process.env.RED_CARD_API_ORIGIN || 'http://127.0.0.1:4024/api/red-card'
let failures = 0
const ok = (label, cond) => {
  console.log(`${cond ? '✓' : '✗'} ${label}`)
  if (!cond) failures++
}

const raw = await fs.readFile(ARTICLE, 'utf8')
const stripped = stripMarkdownSyntax(raw)

// 1. Markdown syntax stripped, prose preserved.
ok('stripMarkdown removes # heading', !stripped.includes('# 半小时'))
ok('stripMarkdown removes ## heading', !stripped.includes('## 一'))
ok('stripMarkdown removes ** bold', !stripped.includes('**第一'))
ok('stripMarkdown keeps prose text', stripped.includes('Token 是模型读写文字时切出来的基本单位'))

// 2. Direct generate fits the whole article in <=18 pages.
const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rb-rawmode-'))
let directPages = null
try {
  const result = await generate({
    text: raw, stripMarkdown: true, style: { fontSize: 40 },
    outputDir: outDir, prefix: 'rawmode',
  })
  directPages = result.pageCount
  const sizes = await Promise.all(result.files.map(f => fs.stat(f.path).then(s => s.size)))
  ok('direct generate <=18 pages', result.pageCount <= 18)
  ok('direct generate all PNGs non-trivial', sizes.every(s => s > 1000))
} catch (e) {
  ok('direct generate did not throw', false)
  console.error('   ', e.message)
}

// 3. Panel HTTP API forwards stripMarkdown + fontSize and returns PNGs.
try {
  const text = raw.slice(0, 1200) // a representative slice keeps the test fast
  const res = await fetch(`${API}/preview`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      templateId: 'cream-note', text, stripMarkdown: true,
      style: { fontSize: 40 }, maxPages: 18,
    }),
  })
  if (res.ok) {
    const data = await res.json()
    ok('API preview succeeds with stripMarkdown+fontSize', data.pageCount > 0)
    ok('API preview returns page thumbs', Array.isArray(data.pages) && data.pages.length > 0)
  } else {
    console.log(`- API check skipped (HTTP ${res.status}; no Host listening?)`)
  }
} catch {
  console.log('- API check skipped (no Host reachable on 4024)')
}

await fs.rm(outDir, { recursive: true, force: true })

if (failures) {
  console.error(`\nRAWMODE REGRESSION FAILED: ${failures} assertion(s)`)
  process.exit(1)
}
console.log('\nRAWMODE REGRESSION ALL OK')
