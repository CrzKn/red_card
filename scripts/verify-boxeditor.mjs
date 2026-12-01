/**
 * 可视化标框（C 为主 + A 降级 + 实时预览闭环）的回归测试。
 * 走运行中的 DSH Host HTTP 路由，验证四件事：
 *   1. GET /background 返回原始全分辨率背景（不是缩略图），供标框精确定位；
 *   2. POST /detect {id} 对已存模板给出建议坐标（A 降级为建议，非真相）；
 *   3. POST /relocate {id, textBox} 把用户拖好的坐标原样写回模板库并持久化；
 *   4. POST /preview 请求体带 textBox 时覆盖库内坐标（所见即所得的关键）。
 */
import assert from 'node:assert/strict'
import path from 'node:path'
import { createCanvas } from '@napi-rs/canvas'

const ORIGIN = process.env.DSH_WEB_URL || 'http://127.0.0.1:4024'
const API = `${ORIGIN}/api/red-card`

async function call(method, sub, body) {
  const res = await fetch(`${API}${sub}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  })
  const type = res.headers.get('content-type') || ''
  if (type.includes('application/json')) {
    const data = await res.json()
    if (!res.ok) throw new Error(`${method} ${sub} -> HTTP ${res.status} ${JSON.stringify(data)}`)
    return { status: res.status, data }
  }
  const buf = Buffer.from(await res.arrayBuffer())
  if (!res.ok) throw new Error(`${method} ${sub} -> HTTP ${res.status} ${buf.toString('utf8').slice(0, 200)}`)
  return { status: res.status, buf, type }
}

// 一张「中央白卡片」背景：亮卡片 (150,320)-(930,1160)，四周灰底。
function cardBackgroundDataUrl() {
  const c = createCanvas(1080, 1440)
  const g = c.getContext('2d')
  g.fillStyle = '#8A8A8A'
  g.fillRect(0, 0, 1080, 1440)
  g.fillStyle = '#FFFFFF'
  g.fillRect(150, 320, 780, 840)
  return `data:image/png;base64,${c.toBuffer('image/png').toString('base64')}`
}

let createdId = null
try {
  // 0. 造一个带中央卡片的模板（不传 textBox → 走自动检测落建议值）
  const created = await call('POST', '/templates', {
    name: 'BOXEDITOR 卡片测试',
    dataUrl: cardBackgroundDataUrl(),
  })
  assert.equal(created.status, 201)
  createdId = created.data.template.id
  assert.ok(createdId.startsWith('user-'))
  console.log(`✓ POST /templates -> id=${createdId}, textBox=${JSON.stringify(created.data.template.textBox)}`)

  // 1. GET /background -> 原始全分辨率 PNG（1080×1440，magic 正确）
  const bg = await call('GET', `/background?id=${encodeURIComponent(createdId)}`)
  assert.equal(bg.buf.subarray(0, 4).toString('hex'), '89504e47', 'PNG magic')
  // PNG IHDR: width@16, height@20 (big endian)
  assert.equal(bg.buf.readUInt32BE(16), 1080, '背景宽度 1080')
  assert.equal(bg.buf.readUInt32BE(20), 1440, '背景高度 1440')
  console.log(`✓ GET /background -> ${bg.buf.length} bytes, 1080×1440 全分辨率`)

  // 2. POST /detect {id} -> 对已存模板给出建议坐标
  const suggested = await call('POST', '/detect', { id: createdId })
  assert.equal(suggested.data.ok, true)
  assert.ok(suggested.data.textBox && suggested.data.textBox.width > 0, '给出建议坐标')
  console.log(`✓ POST /detect {id} -> 建议 ${JSON.stringify(suggested.data.textBox)}`)

  // 3. POST /relocate {id, textBox} -> 用户拖好的坐标原样写回并持久化
  const exact = { x: 170, y: 350, width: 700, height: 780 }
  const relocated = await call('POST', '/relocate', { id: createdId, textBox: exact })
  assert.equal(relocated.data.ok, true)
  assert.deepEqual(relocated.data.textBox, exact, '写回的坐标与请求一致')
  const ctx = await call('GET', '/context')
  const stored = ctx.data.templates.find(t => t.id === createdId)
  assert.deepEqual(stored.textBox, exact, '库内坐标已持久化')
  assert.equal(stored.detected, false, '手动写回后不再标记为自动识别')
  console.log(`✓ POST /relocate {id,textBox} -> 库内持久化 ${JSON.stringify(stored.textBox)}, detected=${stored.detected}`)

  // 4. POST /preview 带 textBox 覆盖 -> 窄框强制更多折行，行数应 >= 宽框
  const text = '可视化标框回归测试文本。' + '这是用来验证文本区坐标覆盖是否生效的一段较长正文，应当随着框宽变化产生不同的折行结果。'.repeat(3)
  const wide = await call('POST', '/preview', {
    templateId: createdId, text, textBox: { x: 100, y: 100, width: 900, height: 1200 },
  })
  const narrow = await call('POST', '/preview', {
    templateId: createdId, text, textBox: { x: 100, y: 100, width: 260, height: 1200 },
  })
  assert.equal(wide.data.ok, true)
  assert.equal(narrow.data.ok, true)
  const wideLines = wide.data.pages.reduce((n, p) => n + (Array.isArray(p.lines) ? p.lines.length : 0), 0)
  const narrowLines = narrow.data.pages.reduce((n, p) => n + (Array.isArray(p.lines) ? p.lines.length : 0), 0)
  assert.ok(narrowLines > wideLines, `窄框折行更多：narrow=${narrowLines} > wide=${wideLines}`)
  console.log(`✓ POST /preview textBox 覆盖生效 -> 宽框 ${wideLines} 行 < 窄框 ${narrowLines} 行`)

  console.log('\nBOXEDITOR REGRESSION ALL OK — /background、/detect{id}、/relocate{textBox}、预览坐标覆盖全部通过')
} finally {
  if (createdId) {
    try { await call('DELETE', `/templates?id=${encodeURIComponent(createdId)}`) } catch { /* best effort */ }
  }
}
