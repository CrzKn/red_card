import fs from 'node:fs'
import assert from 'node:assert/strict'

const ORIGIN = process.env.DSH_WEB_URL || 'http://127.0.0.1:4024'
const API = `${ORIGIN}/api/red-card`
const sample = 'D:/DSH/dsh-home/attachments/v1/files/e6/e6a89f838ee65f4f5b93d6a13bd4e5f9c7716118ab955b41ba6b0e4a461d95a1/02-morandi.png'
const b64 = fs.readFileSync(sample).toString('base64')
const dataUrl = `data:image/png;base64,${b64}`

async function call(path, options) {
  const res = await fetch(API + path, options)
  const json = await res.json()
  return { status: res.status, json }
}

const ctx = await call('/context')
assert.equal(ctx.status, 200, 'context should be 200 on the live Host')
console.log(`context: ${ctx.status}, ${ctx.json.templates.length} templates`)

const det = await call('/detect', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ dataUrl }),
})
assert.equal(det.status, 200, 'detect should be 200')
assert.ok(det.json.textBox, 'detect should return a textBox')
const box = det.json.textBox
assert.ok(box.y >= 280 && box.y <= 360, `detected y=${box.y} should be inside the card`)
console.log(`detect: ${det.status}, textBox=(${box.x},${box.y},${box.width},${box.height})`)
console.log('LIVE HOST DETECT OK')
