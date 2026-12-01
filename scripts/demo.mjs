/** Standalone smoke test: render a real carousel without loading the DSH Host. */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generate, listTemplates } from '../lib/renderer.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUTPUT = path.join(ROOT, 'output', 'demo')

const SAMPLE_TEXT = `1｜把手机调成飞行模式，给自己留一段完全不被打扰的时间。你会发现，原来一个下午可以这么长。

2｜去家附近那条一直没走过的小路。不带目的地散步，随手拍下光影、门牌和一只发呆的猫。

3｜认真做一顿只有一个人的饭。切菜的时候别听播客，就听油锅的声音，闻葱花爆开的味道。

4｜整理一个抽屉就好，别贪心。把过期的票据、断掉的数据线、再也用不上的会员卡全部请出去。

5｜睡前写下三句今天还不错的事。不用深刻，「外卖刚好没洒」也完全算数。

独处不是把自己关起来，而是终于有空，好好和自己待一会儿。愿你的周末慢一点、软一点 🌿`

const result = await generate({
  templateId: 'cream-note',
  text: SAMPLE_TEXT,
  cover: '周末最值得做的 5 件小事',
  outputDir: OUTPUT,
  prefix: 'demo',
  showPageNumber: true,
})

console.log('templates:', listTemplates().map(t => `${t.id} (${t.width}x${t.height})`).join(', '))
console.log('fontFamily:', result.fontFamily)
console.log('pageCount:', result.pageCount, 'size:', `${result.width}x${result.height}`)
for (const file of result.files) {
  console.log(`  #${file.index} fontSize=${file.fontSize} lines=${file.lines.length} -> ${file.path}`)
  console.log('     ', file.lines.slice(0, 2).join(' / '))
}
