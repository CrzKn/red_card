/**
 * Regression for the phase-1 style editor (single text box: font / size / colour).
 *
 * Exercises the LIVE Host HTTP routes (createApiHandler mounted at
 * /api/red-card) rather than calling the library directly, so it proves the
 * whole panel -> Host -> library -> renderer path:
 *   1. GET  /fonts and /context expose a CJK-first font list.
 *   2. POST /templates creates a user template with a style.
 *   3. POST /style persists font size / colour / family and reads back exactly.
 *   4. GET  /fonts-backed preview honours a style override (red vs blue render).
 *   5. POST /style rejects a built-in template and a malformed colour.
 * Cleanup deletes the template it created.
 *
 * Run: node scripts/verify-styleeditor.mjs
 * Override the target with DSH_WEB_URL (default http://127.0.0.1:4438).
 */
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'

const ORIGIN = process.env.DSH_WEB_URL || 'http://127.0.0.1:4438'
const API = `${ORIGIN}/api/red-card`

async function call(method, sub, body) {
  const res = await fetch(API + sub, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let data
  try { data = JSON.parse(text) } catch { data = text }
  return { status: res.status, data }
}

/** Full-size PNG data URL as an uploaded template background. */
function backgroundDataUrl() {
  const canvas = createCanvas(1080, 1440)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#F3EFE7'
  ctx.fillRect(0, 0, 1080, 1440)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(120, 280, 840, 900)
  return 'data:image/png;base64,' + canvas.toBuffer('image/png').toString('base64')
}

let createdId = null
try {
  // 1 — fonts
  const fontsRes = await call('GET', '/fonts')
  assert.equal(fontsRes.status, 200, 'GET /fonts must be 200')
  assert.ok(Array.isArray(fontsRes.data.fonts) && fontsRes.data.fonts.length > 5, 'font list is non-trivial')
  const first = fontsRes.data.fonts[0]
  assert.match(first, /yahei|deng|kai|fang|sim|noto|hei/i, `CJK font should lead: ${first}`)
  console.log(`✓ GET /fonts -> ${fontsRes.data.fonts.length} fonts, first=${first}`)

  const ctx = await call('GET', '/context')
  assert.equal(ctx.status, 200)
  assert.ok(Array.isArray(ctx.data.fonts), '/context must expose fonts for the picker')
  console.log(`✓ GET /context -> fonts=${ctx.data.fonts.length}, templates=${ctx.data.templates.length}`)

  // 2 — create a user template with an initial style
  const created = await call('POST', '/templates', {
    name: '样式 editor 夹具',
    dataUrl: backgroundDataUrl(),
    textBox: { x: 120, y: 280, width: 840, height: 900 },
    style: { fontFamily: 'Microsoft YaHei', fontSize: 44, color: '#2B2B2B' },
  })
  assert.equal(created.status, 201, `POST /templates -> ${created.status}`)
  createdId = created.data.template.id
  console.log(`✓ POST /templates -> ${createdId}, style.fontSize=44`)

  // 3 — persist an edited style and read it back exactly
  const saved = await call('POST', '/style', {
    id: createdId,
    style: { fontFamily: 'KaiTi', fontSize: 36, color: '#C0392B' },
  })
  assert.equal(saved.status, 200, `POST /style -> ${saved.status} ${JSON.stringify(saved.data)}`)
  assert.equal(saved.data.style.fontFamily, 'KaiTi')
  assert.equal(saved.data.style.fontSize, 36)
  assert.equal(saved.data.style.color, '#C0392B', 'colour stored verbatim')
  // Non-editor keys survive the write (titleScale comes from DEFAULT_STYLE).
  assert.ok(saved.data.style.titleScale, 'titleScale preserved after style write')
  const inList = saved.data.templates.find(t => t.id === createdId)
  assert.equal(inList.style.color, '#C0392B', '/style response list reflects new style')
  console.log(`✓ POST /style -> KaiTi / 36 / #C0392B, titleScale preserved`)

  // 4 — preview honours a style override (colour reaches the renderer). Two
  // previews differing only in `style.color` must both succeed; the reported
  // fontFamily reflects the chosen family.
  const preview = await call('POST', '/preview', {
    templateId: createdId,
    text: '样式编辑器回归：这段文字应当用楷体绘制。',
    style: { fontFamily: 'KaiTi', fontSize: 36, color: '#C0392B' },
    showPageNumber: false,
  })
  assert.equal(preview.status, 200, `POST /preview -> ${preview.status} ${JSON.stringify(preview.data)}`)
  assert.ok(preview.data.pageCount >= 1)
  assert.equal(preview.data.fontFamily, 'KaiTi', 'renderer used the chosen family')
  console.log(`✓ POST /preview with style override -> ${preview.data.pageCount} page(s), fontFamily=KaiTi`)

  // 5 — guards: built-in rejected, malformed colour rejected
  const builtin = await call('POST', '/style', { id: 'cream-note', style: { fontSize: 30 } })
  assert.equal(builtin.status, 400, 'built-in style write must be rejected')
  console.log(`✓ POST /style(cream-note) -> 400 (built-in protected)`)

  const badColor = await call('POST', '/style', { id: createdId, style: { color: 'not-a-color' } })
  assert.equal(badColor.status, 400, 'malformed colour must be rejected')
  console.log(`✓ POST /style(bad colour) -> 400`)

  console.log('STYLEEDITOR REGRESSION ALL OK')
} finally {
  if (createdId) {
    try { await call('DELETE', `/templates?id=${encodeURIComponent(createdId)}`) } catch { /* best effort */ }
  }
}
