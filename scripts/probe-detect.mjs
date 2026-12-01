import fs from 'node:fs'
import { detectTextBox } from '../lib/detect.js'

const samples = [
  ['02-morandi', 'D:/DSH/dsh-home/attachments/v1/files/e6/e6a89f838ee65f4f5b93d6a13bd4e5f9c7716118ab955b41ba6b0e4a461d95a1/02-morandi.png'],
  ['03-newsprint', 'D:/DSH/dsh-home/attachments/v1/files/ad/ad13fbd97549360c408457c2d8cd9dd3fcd13c2b3b907e5e46ac83d2c9900212/03-newsprint.png'],
  ['04-dopamine', 'D:/DSH/dsh-home/attachments/v1/objects/74/740a77b0d5693173595d20be0faea728da1e3d6b5284c2b0e3826baaec29ce02'],
]

for (const [name, p] of samples) {
  const box = await detectTextBox(fs.readFileSync(p))
  console.log(name, box)
}
