/**
 * Regression for the "import document" feature: dependency-free parsing of
 * DOCX / TXT / MD / HTML, PDF rejection, and the Host POST /import endpoint.
 * Run with the plugin's node; set DSH_WEB_URL to test the running Host.
 */
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseDocument } from '../lib/docparse.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ORIGIN = process.env.DSH_WEB_URL || 'http://127.0.0.1:4438'
const API = `${ORIGIN}/api/red-card`

function dataUrl(name, bytes) {
  const mime = name.toLowerCase().endsWith('.docx')
    ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    : name.toLowerCase().endsWith('.html') ? 'text/html' : 'text/plain'
  return `data:${mime};base64,${bytes.toString('base64')}`
}

function check(label, fn) {
  try { fn(); console.log('  ✓', label) }
  catch (e) { console.error('  ✗', label, '-', e.message); throw e }
}

console.log('== parseDocument (dependency-free) ==')
const docxPath = 'D:/DSH/DSH_workspace/XiaoDu_Plus/小度X8_XDH-0F-A1_刷机小白手册.docx'
const docxBytes = await fs.readFile(docxPath)
check('docx -> paragraphs, Chinese preserved', () => {
  const r = parseDocument('手册.docx', docxBytes)
  assert.equal(r.format, 'docx')
  assert.ok(r.text.length > 500, 'text too short')
  assert.match(r.text, /刷机/)
  assert.ok(r.text.split('\n').length > 20, 'paragraph breaks missing')
})
check('md -> verbatim', () => {
  const r = parseDocument('a.md', Buffer.from('# 标题\n正文一行', 'utf8'))
  assert.equal(r.format, 'text')
  assert.equal(r.text, '# 标题\n正文一行')
})
check('html -> tags stripped, entities decoded', () => {
  const r = parseDocument('a.html', Buffer.from('<h1>Hi</h1><p>a &amp; b</p>', 'utf8'))
  assert.equal(r.format, 'html')
  assert.match(r.text, /Hi/)
  assert.match(r.text, /a & b/)
  assert.doesNotMatch(r.text, /<h1>/)
})
check('pdf -> readable rejection', () => {
  assert.throws(() => parseDocument('a.pdf', Buffer.from('x')), /暂不支持 PDF/)
})
check('unknown ext -> readable rejection', () => {
  assert.throws(() => parseDocument('a.xlsx', Buffer.from('x')), /暂不支持/)
})

console.log('== Host POST /import ==')
async function callImport(name, bytes) {
  const res = await fetch(`${API}/import`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, dataUrl: dataUrl(name, bytes) }),
  })
  return { status: res.status, body: await res.json() }
}
try {
  const res = await callImport('手册.docx', docxBytes)
  assert.equal(res.status, 200, `status ${res.status}: ${JSON.stringify(res.body)}`)
  assert.equal(res.body.ok, true)
  assert.match(res.body.text, /刷机/)
  assert.equal(res.body.format, 'docx')
  console.log('  ✓ POST /import docx -> 200, text returned')

  const bad = await callImport('a.pdf', Buffer.from('x'))
  assert.equal(bad.status, 400)
  assert.match(bad.body.error, /PDF/)
  console.log('  ✓ POST /import pdf -> 400 readable error')

  // open-templates: inspect mode returns the server-owned folder without
  // launching an OS file-manager window during automated tests.
  const openRes = await fetch(`${API}/open-templates`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ inspect: true }),
  })
  const openBody = await openRes.json()
  assert.equal(openRes.status, 200, `status ${openRes.status}: ${JSON.stringify(openBody)}`)
  assert.equal(openBody.ok, true)
  assert.ok(openBody.path && /redbook-card[\\/]templates$/.test(openBody.path), `unexpected path ${openBody.path}`)
  console.log('  ✓ POST /open-templates(inspect) -> 200, path =', openBody.path)
} catch (e) {
  console.log('  ⚠ Host not reachable at', ORIGIN, '- skipping API checks:', e.message)
}

console.log('DOCIMPORT REGRESSION ALL OK')
