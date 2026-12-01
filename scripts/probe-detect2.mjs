import fs from 'node:fs'
import { detectTextBox } from '../lib/detect.js'

const samples = [
  ['morandi(示例-应识别)', 'D:/DSH/dsh-home/attachments/v1/files/e6/e6a89f838ee65f4f5b93d6a13bd4e5f9c7716118ab955b41ba6b0e4a461d95a1/02-morandi.png'],
  ['newsprint(示例-应识别)', 'D:/DSH/dsh-home/attachments/v1/files/ad/ad13fbd97549360c408457c2d8cd9dd3fcd13c2b3b907e5e46ac83d2c9900212/03-newsprint.png'],
  ['dopamine(示例-应识别)', 'D:/DSH/dsh-home/attachments/v1/objects/74/740a77b0d5693173595d20be0faea728da1e3d6b5284c2b0e3826baaec29ce02'],
  ['monochrome(整页-应回退)', 'D:/DSH/dsh-home/attachments/v1/files/2b/2bf1690db8635ce646e5dfb96f96d80b57aee0603b72a7d353f63f6256f378b4/02-monochrome.png'],
  ['film-note(整页-应回退)', 'D:/DSH/dsh-home/attachments/v1/files/c5/c578a4796289d53518eff7538a75b34cdf88c039b4a167a50a090a2876bae6b7/04-film-note.png'],
  ['frosted(整页-应回退)', 'D:/DSH/dsh-home/attachments/v1/files/d1/d1d72c72173cf31233a994aa889a086169834ff0fd0b9193555ad74d5eb68a48/06-frosted.png'],
  ['botanical(? )', 'D:/DSH/dsh-home/attachments/v1/files/00/001b09a772539bbdbe5c51f195588505ca76ea0aae4f4630cdbbade5261e66b6/10-botanical.png'],
]
for (const [name, p] of samples) {
  const box = await detectTextBox(fs.readFileSync(p))
  console.log(name, box ? `(${box.x},${box.y},${box.width},${box.height})` : 'null → 回退默认')
}
