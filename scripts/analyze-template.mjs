/**
 * Analyze a template image to find the empty text-box region.
 * Prints row/column "uniformity" profiles and a coarse grid of average colours.
 * Usage: node scripts/analyze-template.mjs <image-path>
 */
import fs from 'node:fs/promises'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const file = process.argv[2]
if (!file) { console.error('need image path'); process.exit(1) }

const img = await loadImage(await fs.readFile(file))
const W = img.width, H = img.height
const canvas = createCanvas(W, H)
const ctx = canvas.getContext('2d')
ctx.drawImage(img, 0, 0)
const data = ctx.getImageData(0, 0, W, H).data

const at = (x, y) => {
  const i = (y * W + x) * 4
  return [data[i], data[i + 1], data[i + 2]]
}
const lum = (x, y) => { const [r,g,b] = at(x,y); return 0.299*r + 0.587*g + 0.114*b }
const sat = (x, y) => {
  const [r,g,b] = at(x,y)
  return Math.max(r,g,b) - Math.min(r,g,b)
}

console.log(`image ${W}x${H}`)

// Downsample grid: for each cell print avg luminance + avg saturation.
const GX = 12, GY = 16
const cellW = Math.floor(W / GX), cellH = Math.floor(H / GY)
console.log(`\nGrid ${GX}x${GY}: each cell = avgLum/avgSat (bright+lowSat => likely blank card)`)
for (let gy = 0; gy < GY; gy++) {
  let row = ''
  for (let gx = 0; gx < GX; gx++) {
    let l = 0, s = 0, n = 0
    for (let y = gy*cellH; y < (gy+1)*cellH; y += 4)
      for (let x = gx*cellW; x < (gx+1)*cellW; x += 4) {
        l += lum(x,y); s += sat(x,y); n++
      }
    l = Math.round(l/n); s = Math.round(s/n)
    // encode: brightness char + saturation flag
    const bch = l > 235 ? '#' : l > 215 ? '+' : l > 180 ? '.' : l > 140 ? ':' : ' '
    row += `${bch}${String(s).padStart(2,'0')} `
  }
  console.log(`r${String(gy).padStart(2,'0')} ${row}`)
}

// Column/row uniformity: fraction of samples that are "bright & low-sat"
function brightFracRow(y) {
  let c = 0, n = 0
  for (let x = 0; x < W; x += 3) { const l = lum(x,y), s = sat(x,y); if (l > 225 && s < 30) c++; n++ }
  return c/n
}
function brightFracCol(x) {
  let c = 0, n = 0
  for (let y = 0; y < H; y += 3) { const l = lum(x,y), s = sat(x,y); if (l > 225 && s < 30) c++; n++ }
  return c/n
}
console.log('\nRow bright&lowsat fraction (y:frac) every 40px:')
let rs = []
for (let y = 0; y < H; y += 40) rs.push(`${y}:${brightFracRow(y).toFixed(2)}`)
console.log(rs.join('  '))
console.log('\nCol bright&lowsat fraction (x:frac) every 40px:')
let cs = []
for (let x = 0; x < W; x += 40) cs.push(`${x}:${brightFracCol(x).toFixed(2)}`)
console.log(cs.join('  '))
