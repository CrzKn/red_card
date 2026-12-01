/**
 * One-shot: re-detect (or restore default) the text box for every user
 * template in the library. Fixes templates uploaded before auto-detection,
 * and repairs any earlier mis-detection now that confidence guards exist.
 * - Central-card templates  -> detected box
 * - Full-page / no-contrast -> default box (120/200/840/1040)
 */
import fs from 'node:fs/promises'
import path from 'node:path'

const ORIGIN = process.env.DSH_WEB_URL || 'http://127.0.0.1:4024'
const API = `${ORIGIN}/api/red-card`
const LIB = path.join(process.env.DSH_HOME || 'D:/DSH/dsh-home', 'redbook-card', 'library.json')

const library = JSON.parse(await fs.readFile(LIB, 'utf8'))
const users = library.templates.filter(t => !t.id.startsWith('cream-note') && !t.id.startsWith('blank'))
console.log(`user templates: ${users.length}`)

async function call(p, options) {
  const res = await fetch(API + p, options)
  return res.json()
}

let detected = 0
let defaulted = 0
for (const t of users) {
  // Force a fresh detection: pass an empty textBox so the server runs detect.
  const data = await call('/relocate', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: t.id }),
  })
  if (data.ok && data.detected) {
    console.log(`✓ ${t.name.padEnd(10)} (${t.attachment?.name || t.id}) -> 卡片 (${data.textBox.x},${data.textBox.y},${data.textBox.width},${data.textBox.height})`)
    detected++
  } else {
    console.log(`↺ ${t.name.padEnd(10)} (${t.attachment?.name || t.id}) -> 默认 (${data.textBox.x},${data.textBox.y},${data.textBox.width},${data.textBox.height})`)
    defaulted++
  }
}
console.log(`done: detected=${detected}, defaulted=${defaulted}`)
