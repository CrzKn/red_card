/** Self-test: tool definition shape + every renderer mode, without the DSH Host. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as plugin from '../index.js'
import { chunkText, generate, stripHashtags, extractHashtags } from '../lib/renderer.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'output', 'selftest')

/* 1. The plugin must export apply() and register one well-formed tool. */
assert.equal(typeof plugin.apply, 'function', 'apply() must be exported')
assert.deepEqual(plugin.inject, ['tools'])
let definition = null
plugin.apply({ tools: { register: def => { definition = def; return () => {} } } })
assert.ok(definition, 'ctx.tools.register must be called')
assert.equal(definition.name, 'red_card')
assert.equal(definition.parameters.type, 'object')
assert.equal(definition.parameters.required[0], 'action')
assert.equal(definition.output.schema.type, 'object')
assert.equal(definition.output.schema.properties.hashtags.type, 'array')
assert.equal(typeof definition.output.render, 'function')
assert.ok(definition.timeoutMs > 0)

const listed = await definition.execute({ action: 'list_templates' }, { signal: new AbortController().signal })
assert.match(listed.summary, /cream-note/)
assert.match(listed.summary, /blank/)
assert.equal(listed.files.length, 0)
assert.deepEqual(listed.hashtags, [])
assert.equal(definition.output.render({ action: 'list_templates' }, listed)[0].type, 'text')
console.log('✓ tool definition + list_templates')

/* 2. Raw pagination keeps whole paragraphs together and never starts a line
       with forbidden Chinese punctuation. */
const chunks = chunkText('中文断行测试，标点不能跑到行首。第二句！还有第三句？以及一段比较长的补充内容。', 24)
assert.ok(chunks.length >= 2, `expected several chunks, got ${chunks.length}`)
assert.ok(chunks.every(chunk => chunk.length > 0))
console.log('✓ chunkText ->', chunks.length, 'chunks')

/* 3. Mode B (pre-composed pages) + cover + page numbers. */
const forbiddenStart = '，。！？：；、）》」』】〉〕〗〙〟’”…'
const pagesResult = await generate({
  templateId: 'cream-note',
  cover: '封面标题',
  pages: [
    '第一页：这是 Agent 已经改写好的文案，标点要正确处理，不能跑到行首。',
    '第二页：中文排版 ✨ 与 emoji 都要正常，不能出现豆腐块。',
  ],
  outputDir: path.join(OUT, 'pages'),
  prefix: 'p',
  showPageNumber: true,
})
assert.equal(pagesResult.pageCount, 3)
for (const file of pagesResult.files) {
  assert.ok(fs.statSync(file.path).size > 1000, `${file.path} too small`)
  for (const line of file.lines) {
    if (line && forbiddenStart.includes(line[0])) assert.fail(`避头失败: "${line}"`)
  }
}
console.log('✓ pages mode ->', pagesResult.pageCount, 'pages (避头 checked)')

/* 4. Mode A (raw text) + blank template + textBox/style overrides. */
const blankResult = await generate({
  templateId: 'blank',
  text: '纯色底测试：这是一个没有背景图的模板，用 style.background 指定底色，并覆写 textBox 与字号。中英混排 ABC 123 也要正确断行。',
  textBox: { x: 100, y: 160, width: 880, height: 1000 },
  style: { background: '#F3F7F2', color: '#1E3A2B', fontSize: 60, align: 'center', verticalAlign: 'center' },
  outputDir: path.join(OUT, 'blank'),
  prefix: 'b',
})
assert.ok(blankResult.pageCount >= 1)
assert.ok(blankResult.files.every(file => fs.statSync(file.path).size > 1000))
console.log('✓ blank template + textBox/style overrides ->', blankResult.pageCount, 'pages')

/* 5. Custom background via templatePath. */
const customResult = await generate({
  templateId: 'blank',
  templatePath: path.join(ROOT, 'templates', 'cream-note.png'),
  pages: ['自定义背景图生效。'],
  outputDir: path.join(OUT, 'custombg'),
  prefix: 'c',
})
assert.equal(customResult.pageCount, 1)
assert.ok(fs.statSync(customResult.files[0].path).size > 1000)
console.log('✓ templatePath override')

/* 6. Cooperative cancellation. */
await assert.rejects(
  () => generate({
    templateId: 'blank',
    pages: ['x'],
    outputDir: path.join(OUT, 'abort'),
    signal: AbortSignal.abort(),
  }),
  /取消/,
)
console.log('✓ abort signal')

/* 7. #话题 are publish metadata: collected, never drawn, tag-only page dropped. */
const tagText = '第一条正文内容。\n\n第二条正文内容。\n\n#AI资讯 #人工智能 #AI日报 #科技前沿'
assert.equal(stripHashtags(tagText), '第一条正文内容。\n\n第二条正文内容。')
assert.equal(stripHashtags('正文 #AI日报 继续'), '正文 继续')
assert.equal(stripHashtags('色值#2B2B2B 保留'), '色值#2B2B2B 保留')
assert.deepEqual(extractHashtags(tagText), ['#AI资讯', '#人工智能', '#AI日报', '#科技前沿'])

const tagResult = await generate({
  templateId: 'blank',
  cover: '封面',
  pages: [
    '第一页正文，含行内话题 #AI日报 但不渲染。',
    '第二页正文。',
    '#AI资讯 #人工智能',
  ],
  outputDir: path.join(OUT, 'hashtags'),
  prefix: 'h',
})
assert.equal(tagResult.pageCount, 3, 'a tag-only page must not become an empty card')
assert.deepEqual(tagResult.hashtags, ['#AI日报', '#AI资讯', '#人工智能'])
for (const file of tagResult.files) {
  assert.ok(fs.statSync(file.path).size > 1000)
  for (const line of file.lines) {
    assert.ok(!line.includes('#'), `话题被渲染进图片: "${line}"`)
  }
}
console.log('✓ hashtags stripped from PNG ->', tagResult.pageCount, 'pages,', tagResult.hashtags.length, 'tags')

/* 8. The tool-level result exposes hashtags for the publishing step. */
const toolTagged = await definition.execute({
  action: 'generate',
  templateId: 'blank',
  pages: ['正文一行。', '#发布话题'],
  outputDir: path.join(OUT, 'hashtags-tool'),
  prefix: 'ht',
}, { signal: new AbortController().signal })
assert.equal(toolTagged.pageCount, 1)
assert.deepEqual(toolTagged.hashtags, ['#发布话题'])
assert.match(toolTagged.summary, /话题标签/)
console.log('✓ tool result exposes hashtags')

console.log('ALL OK')
