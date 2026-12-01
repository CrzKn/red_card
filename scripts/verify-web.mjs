/**
 * 通过运行中的 DSH Host 的真实 HTTP 路由做 v0.2 端到端验证。
 * 与 scripts/selftest-v02.mjs 不同：那个测试直接调用 createApiHandler()，
 * 这个走 http://127.0.0.1:2219 上由 ctx.webServer.register 挂载的路由，
 * 因此能同时证明「v0.2 模块已加载 + 前缀路由命中 + 面板同源 fetch 可用」。
 */
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createCanvas } from '@napi-rs/canvas'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ORIGIN = process.env.DSH_WEB_URL || 'http://127.0.0.1:2219'
const API = `${ORIGIN}/api/red-card`

async function call(method, sub, body) {
  const res = await fetch(`${API}${sub}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  })
  const type = res.headers.get('content-type') || ''
  if (type.includes('application/json')) {
    const data = await res.json()
    if (!res.ok) throw new Error(`${method} ${sub} -> HTTP ${res.status} ${JSON.stringify(data)}`)
    return { status: res.status, data }
  }
  const buf = Buffer.from(await res.arrayBuffer())
  if (!res.ok) throw new Error(`${method} ${sub} -> HTTP ${res.status} ${buf.toString('utf8').slice(0, 200)}`)
  return { status: res.status, buf, type }
}

// 造一张真实的用户模板背景（浅蓝渐变 + 顶部色条），验证上传链路不是碰运气。
function makeBackgroundDataUrl() {
  const c = createCanvas(1080, 1440)
  const g = c.getContext('2d')
  const grd = g.createLinearGradient(0, 0, 0, 1440)
  grd.addColorStop(0, '#EAF2FB')
  grd.addColorStop(1, '#DCE9F7')
  g.fillStyle = grd
  g.fillRect(0, 0, 1080, 1440)
  g.fillStyle = '#4A7FB5'
  g.fillRect(96, 108, 888, 12)
  g.fillStyle = '#FFFFFF'
  g.fillRect(96, 140, 888, 1160)
  return `data:image/png;base64,${c.toBuffer('image/png').toString('base64')}`
}

let createdId = null
try {
  // 1. context：模板库 + 默认配置
  const ctx = await call('GET', '/context')
  assert.equal(ctx.data.ok, true)
  assert.ok(Array.isArray(ctx.data.templates) && ctx.data.templates.length >= 2, 'context 至少返回两个内置模板')
  assert.ok(ctx.data.defaults && ctx.data.defaults.textBox, 'context 返回默认排版参数')
  console.log(`✓ GET /context -> ${ctx.data.templates.length} templates, defaults.textBox=${JSON.stringify(ctx.data.defaults.textBox)}`)

  // 2. thumbnail：内置模板缩略图必须是真 PNG
  const thumb = await call('GET', '/thumbnail?id=cream-note')
  assert.equal(thumb.buf.subarray(0, 4).toString('hex'), '89504e47', 'PNG magic')
  console.log(`✓ GET /thumbnail -> ${thumb.type}, ${thumb.buf.length} bytes`)

  // 3. POST /templates：上传用户模板
  const created = await call('POST', '/templates', {
    name: 'Web E2E 蓝调',
    description: '通过真实 HTTP 路由上传的测试模板',
    dataUrl: makeBackgroundDataUrl(),
    textBox: { x: 140, y: 240, width: 800, height: 960 },
    style: { fontSize: 50, color: '#1B3A5C' },
  })
  assert.equal(created.status, 201)
  assert.equal(created.data.ok, true)
  createdId = created.data.templates.find(t => t.name === 'Web E2E 蓝调')?.id
  assert.ok(createdId && createdId.startsWith('user-'), `拿到新模板 id：${createdId}`)
  console.log(`✓ POST /templates -> 201, id=${createdId}, 共 ${created.data.templates.length} 个模板`)

  // 4. 用户模板缩略图
  const userThumb = await call('GET', `/thumbnail?id=${encodeURIComponent(createdId)}`)
  assert.equal(userThumb.buf.subarray(0, 4).toString('hex'), '89504e47')
  console.log(`✓ GET /thumbnail(用户模板) -> ${userThumb.buf.length} bytes`)

  // 5. POST /preview：预览多页 + hashtags 剥离
  const preview = await call('POST', '/preview', {
    templateId: createdId,
    cover: '三步做出Red_Card',
    pages: [
      '第一步：把长文拆成几页，每页只留一个意思。\n#小红书排版',
      '第二步：选一张设计好的背景图，只留一块空白贴字。',
      '第三步：预览满意后生成 PNG，直接发笔记。\n#AI资讯 #效率工具',
    ],
    showPageNumber: true,
  })
  assert.equal(preview.data.ok, true)
  assert.equal(preview.data.pageCount, 4, '封面 + 3 页')
  assert.ok(preview.data.pages.every(p => typeof p.thumb === 'string' && p.thumb.startsWith('data:image/png;base64,')), '每页都有缩略图 dataURL')
  assert.deepEqual(preview.data.hashtags, ['#小红书排版', '#AI资讯', '#效率工具'], 'hashtags 去重保序')
  const previewBytes = preview.data.pages.reduce((n, p) => n + p.thumb.length, 0)
  console.log(`✓ POST /preview -> ${preview.data.pageCount} 页, ${previewBytes} bytes 缩略图, hashtags=${preview.data.hashtags.join(' ')}`)

  // 6. POST /generate：真实出图
  const outDir = path.join(ROOT, 'output', 'web-e2e')
  await fs.rm(outDir, { recursive: true, force: true })
  const gen = await call('POST', '/generate', {
    templateId: createdId,
    cover: 'Web E2E 验证',
    text: '这是通过运行中的 DSH Host HTTP 路由生成的图片。\n\n插件本身不调用大模型，只做确定性的排版渲染。\n\n#话题不会画进图片',
    outputDir: outDir,
    prefix: 'e2e',
    showPageNumber: true,
  })
  assert.equal(gen.data.ok, true)
  assert.ok(gen.data.pageCount >= 1)
  assert.equal(gen.data.files.length, gen.data.pageCount)
  assert.deepEqual(gen.data.hashtags, ['#话题不会画进图片'])
  for (const f of gen.data.files) {
    assert.ok(path.isAbsolute(f.path), '文件绝对路径')
    const stat = await fs.stat(f.path)
    assert.ok(stat.size > 1000, `PNG 非空：${f.path}`)
  }
  console.log(`✓ POST /generate -> ${gen.data.pageCount} 张 PNG 到 ${gen.data.outputDir}`)
  for (const f of gen.data.files) console.log(`    ${path.basename(f.path)}  lines=${f.lines.length}  ${(await fs.stat(f.path)).size} bytes`)

  // 7. GET /file：面板读回刚生成的图（download URL）
  const first = gen.data.files[0]
  const file = await call('GET', first.download.replace('/api/red-card', ''))
  assert.equal(file.buf.subarray(0, 4).toString('hex'), '89504e47', 'download 返回 PNG')
  console.log(`✓ GET /file -> ${file.type}, ${file.buf.length} bytes`)

  // 8. 越界读取必须被拒
  let blocked = false
  try {
    await fetch(`${API}/file?path=${encodeURIComponent('C:\\Windows\\win.ini')}`)
      .then(async r => { if (r.status === 403) blocked = true })
  } catch { /* 403 也算 */ }
  assert.ok(blocked, '越界路径返回 403')
  console.log('✓ GET /file(越界路径) -> 403')

  // 8b. B4 on the live Host: two exports without outputDir must not overwrite
  // each other, and must land in timestamped subfolders under the default dir.
  const genA = await call('POST', '/generate', {
    templateId: 'cream-note', pages: ['第一次：B4 检查。'], prefix: 'b4',
  })
  const genB = await call('POST', '/generate', {
    templateId: 'cream-note', pages: ['第二次：B4 检查。'], prefix: 'b4',
  })
  assert.equal(genA.data.ok, true)
  assert.equal(genB.data.ok, true)
  const defaultDir = path.resolve(ctx.data.outputDir)
  const dirA = path.resolve(genA.data.outputDir)
  const dirB = path.resolve(genB.data.outputDir)
  assert.notEqual(dirA, dirB, '连续两次生成必须落在不同子目录')
  assert.notEqual(dirA, defaultDir, '默认目录要带时间戳子目录')
  assert.notEqual(dirB, defaultDir, '默认目录要带时间戳子目录')
  for (const f of [...genA.data.files, ...genB.data.files]) {
    assert.ok((await fs.stat(f.path)).size > 1000, `PNG 非空：${f.path}`)
  }
  assert.ok((await fs.stat(genA.data.files[0].path)).size > 1000, '第一次产物在第二次生成后仍存在')
  console.log(`✓ POST /generate ×2 (省略 outputDir) -> 两个独立目录，未覆盖 (${path.basename(dirA)} / ${path.basename(dirB)})`)

  // 9. DELETE /templates：清理
  const deleted = await call('DELETE', `/templates?id=${encodeURIComponent(createdId)}`)
  assert.equal(deleted.data.ok, true)
  const after = await call('GET', '/context')
  assert.ok(!after.data.templates.some(t => t.id === createdId), '模板已从库中移除')
  createdId = null
  console.log(`✓ DELETE /templates -> 剩余 ${after.data.templates.length} 个模板`)

  console.log('\nWEB E2E ALL OK — 运行中的 Host 路由、模板库、预览、出图、文件读取、清理全部通过')
} finally {
  if (createdId) {
    try { await call('DELETE', `/templates?id=${encodeURIComponent(createdId)}`) } catch { /* best effort */ }
  }
}
