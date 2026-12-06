// Oversize block: one paragraph longer than a whole page must stay whole on
// ONE page by shrinking that page's font, never split, and never lose text.
import { generate } from '../lib/renderer.js'

const long = '这是一段刻意写得非常长的正文，用来验证当单个段落比整页还长时，插件只会缩小这一页的字号把它完整放进一页，而不会把它拆成两页，也不会丢字。'.repeat(6)
const text = `01 ｜ 短条目\n短正文一行。\n\n02 ｜ 超长条目\n${long}\n\n03 ｜ 尾巴\n尾巴正文。`

const res = await generate({
  text,
  stripMarkdown: true,
  outputDir: 'D:/DSH/DSH_workspace/RedBook_Card/output/_verify-oversize',
  prefix: 'oversize',
})
console.log(`pages=${res.pageCount}`)
for (const f of res.files) {
  console.log(`p${f.index}: ${f.lines.length} lines @${f.fontSize}px`)
  console.log(f.lines.map(l => '  |' + l).join('\n'))
}
const all = res.files.flatMap(f => f.lines).join('')
const expected = text.replace(/\s+/g, '')
const got = all.replace(/\s+/g, '')
console.log(`\ntext preserved: ${got === expected} (expected ${expected.length} chars, got ${got.length})`)
console.log(`oversize page font < 52: ${res.files.some(f => f.fontSize < 52)}`)
console.log(`pages holding the long block: ${res.files.filter(f => f.lines.join('').includes('刻意写得非常长')).length}`)
