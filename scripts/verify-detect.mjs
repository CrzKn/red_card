/**
 * Regression: auto-detected text boxes for the three real user templates must
 * land inside the bright blank card (not above it / over the style label).
 * Also renders each template with a sample text and checks the PNG exists.
 */
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import { detectTextBox } from '../lib/detect.js'
import { generate } from '../lib/renderer.js'

const SAMPLES = [
  { name: '02-morandi', path: 'D:/DSH/dsh-home/attachments/v1/files/e6/e6a89f838ee65f4f5b93d6a13bd4e5f9c7716118ab955b41ba6b0e4a461d95a1/02-morandi.png', expect: { x: [120, 200], y: [280, 360], width: [720, 860], height: [780, 920] } },
  { name: '03-newsprint', path: 'D:/DSH/dsh-home/attachments/v1/files/ad/ad13fbd97549360c408457c2d8cd9dd3fcd13c2b3b907e5e46ac83d2c9900212/03-newsprint.png', expect: { x: [110, 180], y: [270, 340], width: [780, 880], height: [840, 940] } },
  { name: '04-dopamine', path: 'D:/DSH/dsh-home/attachments/v1/objects/74/740a77b0d5693173595d20be0faea728da1e3d6b5284c2b0e3826baaec29ce02', expect: { x: [120, 220], y: [320, 400], width: [720, 840], height: [720, 860] } },
]

const OUTPUT = 'D:/DSH/DSH_workspace/RedBook_Card/output/verify-detect'
await fs.mkdir(OUTPUT, { recursive: true })

for (const sample of SAMPLES) {
  const bytes = await fs.readFile(sample.path)
  const box = await detectTextBox(bytes)
  assert.ok(box, `${sample.name}: 应能检测到留白卡片`)
  for (const key of ['x', 'y', 'width', 'height']) {
    const [lo, hi] = sample.expect[key]
    assert.ok(box[key] >= lo && box[key] <= hi, `${sample.name}: ${key}=${box[key]} 期望 [${lo}, ${hi}]`)
  }
  // End-to-end: render with the detected box, verify a real PNG is produced.
  const result = await generate({
    templatePath: sample.path,
    textBox: box,
    text: `第一页：这段文字应落在 ${sample.name} 的留白卡片内。\n\n第二页：顶部不越界，底部不压住风格标签。`,
    prefix: `detect-${sample.name}`,
    outputDir: OUTPUT,
    showPageNumber: true,
  })
  assert.ok(result.files.length >= 1, `${sample.name}: 应至少生成 1 页`)
  for (const file of result.files) assert.ok((await fs.stat(file.path)).size > 1000)
  console.log(`✓ ${sample.name} box=(${box.x},${box.y},${box.width},${box.height}) -> ${result.pageCount} 页 PNG OK`)
}
console.log('DETECT REGRESSION ALL OK')
