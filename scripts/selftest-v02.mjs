/** v0.2 self-test: template library, HTTP API, and tool actions (no DSH Host). */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCanvas } from '@napi-rs/canvas'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TEST_HOME = path.join(ROOT, 'output', 'selftest-v02-home')
process.env.DSH_HOME = TEST_HOME
await fs.rm(TEST_HOME, { recursive: true, force: true })

const plugin = await import('../index.js')
const library = await import('../lib/library.js')
const { createApiHandler, API_ROUTE } = await import('../lib/api.js')

let definition = null
plugin.apply({ tools: { register: def => { definition = def; return () => {} } } })
assert.ok(definition)

function makeReq(method, url, body, remoteAddress = '::1') {
  const chunks = body === undefined ? [] : [Buffer.from(JSON.stringify(body), 'utf8')]
  return {
    method, url, socket: { remoteAddress },
    async *[Symbol.asyncIterator]() { for (const chunk of chunks) yield chunk },
  }
}
function makeRes() {
  return {
    statusCode: 200, headers: {}, body: Buffer.alloc(0), ended: false,
    writeHead(status, headers) { this.statusCode = status; this.headers = headers },
    end(chunk) {
      if (chunk !== undefined) this.body = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      this.ended = true
    },
  }
}
async function call(method, url, body, remoteAddress) {
  const handler = createApiHandler()
  const res = makeRes()
  const reqUrl = url.startsWith(API_ROUTE.path) ? url : API_ROUTE.path + url
  await handler(makeReq(method, reqUrl, body, remoteAddress), res)
  assert.ok(res.ended, `${method} ${url} never ended`)
  const json = String(res.headers['content-type'] || '').includes('application/json')
    ? JSON.parse(res.body.toString('utf8'))
    : null
  return { status: res.statusCode, headers: res.headers, body: res.body, json }
}

const bgPng = await fs.readFile(path.join(ROOT, 'templates', 'cream-note.png'))
const pngDataUrl = `data:image/png;base64,${bgPng.toString('base64')}`
const jpegCanvas = createCanvas(1080, 1440)
const jpegCtx = jpegCanvas.getContext('2d')
jpegCtx.fillStyle = '#EFE7D6'
jpegCtx.fillRect(0, 0, 1080, 1440)
const jpegDataUrl = `data:image/jpeg;base64,${jpegCanvas.toBuffer('image/jpeg', 88).toString('base64')}`

/* 1. Library: built-ins, create (PNG + JPEG), extension propagation, delete. */
const initial = await library.listAllTemplates()
assert.equal(initial.length, 2)
assert.deepEqual(initial.map(t => t.id), ['cream-note', 'blank'])
assert.equal(initial[0].builtin, true)
assert.match(initial[0].thumbnail, /^\/api\/red-card\/thumbnail/)

const pngEntry = await library.createTemplate({ name: '我的便签', dataUrl: pngDataUrl })
const jpgEntry = await library.createTemplate({ name: '米色卡片', dataUrl: jpegDataUrl })
assert.equal(pngEntry.ext, '.png')
assert.equal(jpgEntry.ext, '.jpg')

const withUsers = await library.listAllTemplates()
assert.equal(withUsers.length, 4)
assert.equal(withUsers.find(t => t.id === pngEntry.id).ext, '.png')
assert.equal(withUsers.find(t => t.id === jpgEntry.id).ext, '.jpg')
assert.equal(withUsers.find(t => t.id === jpgEntry.id).builtin, false)

// Regression: a .jpg upload must resolve to the file that actually exists.
for (const entry of [pngEntry, jpgEntry]) {
  const resolved = await library.resolveTemplate(entry.id)
  assert.equal(resolved.templateId, 'blank')
  assert.equal(resolved.templatePath, path.join(library.getTemplatesDir(), `${entry.id}${entry.ext}`))
  assert.ok((await fs.stat(resolved.templatePath)).size > 1000, `missing background for ${entry.id}`)
  assert.equal(await library.getBackgroundPath(entry.id), resolved.templatePath)
}
assert.equal(await library.getBackgroundPath('blank'), null)
assert.ok(String(await library.getBackgroundPath('cream-note')).endsWith('cream-note.png'))

const builtin = await library.resolveTemplate('cream-note', { style: { fontSize: 44 } })
assert.equal(builtin.templateId, 'cream-note')
assert.equal(builtin.style.fontSize, 44)
assert.equal(builtin.style.fontFamily, 'Microsoft YaHei')
await assert.rejects(() => library.deleteTemplate('cream-note'), /内置模板不能删除/)
console.log('✓ library: built-ins, PNG/JPEG upload, ext propagation, built-in protection')

/* 2. HTTP API route shape + context + thumbnails + policy. */
assert.deepEqual(API_ROUTE, { kind: 'prefix', path: '/api/red-card' })
const context = await call('GET', '/api/red-card/context')
assert.equal(context.status, 200)
assert.equal(context.json.ok, true)
assert.equal(context.json.templates.length, 4)
assert.equal(context.json.defaults.width, 1080)
assert.equal(context.json.libraryDir, path.join(TEST_HOME, 'redbook-card'))

const thumb = await call('GET', '/api/red-card/thumbnail?id=cream-note')
assert.equal(thumb.status, 200)
assert.equal(thumb.body.subarray(0, 4).toString('hex'), '89504e47')
assert.equal(thumb.body.length > 1000, true)
const userThumb = await call('GET', `/api/red-card/thumbnail?id=${encodeURIComponent(jpgEntry.id)}`)
assert.equal(userThumb.status, 200)
assert.equal(userThumb.body.subarray(0, 4).toString('hex'), '89504e47')

const remote = await call('GET', '/api/red-card/context', undefined, '203.0.113.5')
assert.equal(remote.status, 403)
const unknown = await call('GET', '/api/red-card/nope')
assert.equal(unknown.status, 404)
console.log('✓ API: context, thumbnails, loopback policy, 404')

/* 3. Create/delete a template through the API, then preview and generate. */
const created = await call('POST', '/api/red-card/templates', {
  name: 'API 上传', dataUrl: pngDataUrl, textBox: { x: 150, y: 320, width: 780, height: 880 },
})
assert.equal(created.status, 201)
assert.equal(created.json.templates.length, 5)
const apiId = created.json.template.id

const preview = await call('POST', '/api/red-card/preview', {
  templateId: apiId,
  cover: '封面测试',
  pages: ['第一页正文，中文排版测试。', '第二页正文 ✨ emoji 与 #AI日报 话题。', '#AI资讯'],
  showPageNumber: true,
})
assert.equal(preview.status, 200)
assert.equal(preview.json.pageCount, 3)
assert.equal(preview.json.pages.length, 3)
assert.match(preview.json.pages[0].thumb, /^data:image\/png;base64,/)
assert.deepEqual(preview.json.hashtags, ['#AI日报', '#AI资讯'])
console.log('✓ API: preview ->', preview.json.pageCount, 'pages, hashtags', preview.json.hashtags.join(' '))

const generated = await call('POST', '/api/red-card/generate', {
  templateId: apiId,
  pages: ['第一页：生成测试。', '第二页：中文与 ABC 混排。'],
  outputDir: path.join(TEST_HOME, 'out'),
  prefix: 'api',
})
assert.equal(generated.status, 200)
assert.equal(generated.json.pageCount, 2)
assert.equal(generated.json.files.length, 2)
assert.ok(generated.json.files[0].download.startsWith('/api/red-card/file?path='))
for (const file of generated.json.files) {
  assert.ok((await fs.stat(file.path)).size > 1000)
  const fetched = await call('GET', file.download)
  assert.equal(fetched.status, 200)
  assert.equal(fetched.body.subarray(0, 4).toString('hex'), '89504e47')
}
const escape = await call('GET', '/api/red-card/file?path=C%3A%5CWindows%5Cwin.ini')
assert.equal(escape.status, 403)
console.log('✓ API: generate ->', generated.json.pageCount, 'PNGs + safe file reads')

// B4 regression: omitting outputDir — or explicitly passing the library's
// default directory — must never let a later export overwrite an earlier one.
const runA = await call('POST', '/api/red-card/generate', {
  templateId: 'cream-note', pages: ['第一次生成。'], prefix: 'b4',
})
const runB = await call('POST', '/api/red-card/generate', {
  templateId: 'cream-note', pages: ['第二次生成。'], prefix: 'b4',
})
const runC = await call('POST', '/api/red-card/generate', {
  templateId: 'cream-note', pages: ['显式默认目录。'], prefix: 'b4',
  outputDir: library.getOutputDir(),
})
for (const run of [runA, runB, runC]) assert.equal(run.status, 200)
const defaultDir = path.resolve(library.getOutputDir())
const dirs = [runA, runB, runC].map(run => path.resolve(run.json.outputDir))
assert.equal(new Set(dirs).size, 3, 'each export must get its own folder')
for (const dir of dirs) {
  assert.notEqual(dir, defaultDir, 'default dir must be a timestamped subfolder')
  assert.ok(dir.startsWith(defaultDir + path.sep), `expected ${dir} under ${defaultDir}`)
}
for (const run of [runA, runB, runC]) {
  for (const file of run.json.files) assert.ok((await fs.stat(file.path)).size > 1000)
}
assert.ok((await fs.stat(runA.json.files[0].path)).size > 1000, 'first export must still exist after later exports')
console.log('✓ API: repeated generate -> 3 distinct timestamped folders, no overwrite')

const removed = await call('DELETE', `/api/red-card/templates?id=${encodeURIComponent(apiId)}`)
assert.equal(removed.status, 200)
assert.equal(removed.json.templates.length, 4)
console.log('✓ API: delete template')

/* 4. Tool actions mirror the panel (one operation, two callers). */
const listed = await definition.execute({ action: 'list_templates' }, { signal: new AbortController().signal })
assert.equal(listed.templates.length, 4)
assert.match(listed.summary, /我的便签/)
const saved = await definition.execute({
  action: 'save_template', templateName: '工具上传', templateDataUrl: pngDataUrl,
}, { signal: new AbortController().signal })
assert.equal(saved.templates.length, 5)
assert.match(saved.summary, /user-/)
const toolGen = await definition.execute({
  action: 'generate', templateId: saved.templateId, pages: ['工具侧复用用户模板。'],
  outputDir: path.join(TEST_HOME, 'tool-out'), prefix: 'tool',
}, { signal: new AbortController().signal })
assert.equal(toolGen.pageCount, 1)
assert.equal(toolGen.templateId, saved.templateId)
assert.ok((await fs.stat(toolGen.files[0])).size > 1000)
const deleted = await definition.execute({ action: 'delete_template', templateId: saved.templateId }, { signal: new AbortController().signal })
assert.equal(deleted.templates.length, 4)
console.log('✓ tool: list/save/generate(user template)/delete')

console.log('V0.2 ALL OK')
