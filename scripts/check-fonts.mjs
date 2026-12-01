// Diagnostic: check which CJK fonts this machine can actually register in @napi-rs/canvas.
// Run: node scripts/check-fonts.mjs
import fs from 'node:fs'
import path from 'node:path'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'

const candidates = process.platform === 'win32'
  ? [
      'C:\\Windows\\Fonts\\msyh.ttc',
      'C:\\Windows\\Fonts\\msyhbd.ttc',
      'C:\\Windows\\Fonts\\NotoSansSC-VF.ttf',
      'C:\\Windows\\Fonts\\Deng.ttf',
      'C:\\Windows\\Fonts\\simhei.ttf',
      'C:\\Windows\\Fonts\\simsun.ttc',
    ]
  : [
      '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
      '/System/Library/Fonts/PingFang.ttc',
    ]

console.log('platform:', process.platform, 'arch:', process.arch)
console.log('families before:', GlobalFonts.families.length)

for (const file of candidates) {
  if (!fs.existsSync(file)) { console.log('MISSING ', file); continue }
  const alias = `RbProbe-${path.basename(file).replace(/\.[^.]+$/, '')}`
  try {
    const key = GlobalFonts.registerFromPath(file, alias)
    console.log(key ? 'OK      ' : 'NULL    ', file, '->', alias)
  } catch (error) {
    console.log('THROW   ', file, String(error))
  }
}

console.log('families after:', GlobalFonts.families.length)
console.log('sample families:', GlobalFonts.families.slice(0, 12).map(f => f.family).join(' | '))

// Prove Chinese glyphs are real, not tofu, by measuring a CJK string.
for (const family of ['RbProbe-msyh', 'RbProbe-NotoSansSC-VF', 'RbProbe-Deng', 'RbProbe-simhei', 'Microsoft YaHei', 'sans-serif']) {
  const canvas = createCanvas(600, 160)
  const ctx = canvas.getContext('2d')
  ctx.font = `48px "${family}"`
  const width = ctx.measureText('小红书文字图：中文排版测试 ABC 123').width
  console.log(`measure ${family.padEnd(24)} = ${width.toFixed(1)}px`)
}

const out = path.join(process.cwd(), 'output', 'font-probe.png')
fs.mkdirSync(path.dirname(out), { recursive: true })
const canvas = createCanvas(900, 420)
const ctx = canvas.getContext('2d')
ctx.fillStyle = '#FBF7EF'
ctx.fillRect(0, 0, 900, 420)
ctx.fillStyle = '#2B2B2B'
const rows = ['RbProbe-msyh', 'RbProbe-NotoSansSC-VF', 'RbProbe-Deng', 'RbProbe-simhei']
rows.forEach((family, i) => {
  ctx.font = `40px "${family}"`
  ctx.fillText('小红书文字图 中文排版测试 ✨ ABC', 40, 80 + i * 90)
})
fs.writeFileSync(out, canvas.toBuffer('image/png'))
console.log('wrote', out)
