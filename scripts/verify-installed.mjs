/**
 * Verify the installed bundle end-to-end from the DSH profile's linked path.
 *
 * Run with cwd = DSH profile dir (or any cwd; the linked entry is absolute):
 *   node D:/DSH/DSH_workspace/RedBook_Card/scripts/verify-installed.mjs
 *
 * This imports the plugin through the profile's node_modules link (i.e. the
 * exact path the Host resolves), registers the tool into a mock ctx, and
 * drives `execute({ action: 'generate' })` to produce real PNG files.
 */
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

const profileDir = process.env.DSH_PROFILE_DIR || 'D:/DSH/dsh-home/profiles/desktop'
const entry = path.join(profileDir, 'node_modules', '@local', 'red-card', 'index.js')
if (!fs.existsSync(entry)) throw new Error(`linked bundle entry not found: ${entry}`)

const plugin = await import(pathToFileURL(entry).href)
if (typeof plugin.apply !== 'function') throw new Error('apply() is not exported')
if (!Array.isArray(plugin.inject) || !plugin.inject.includes('tools')) {
  throw new Error('inject must contain "tools"')
}

let definition = null
plugin.apply({ tools: { register: d => { definition = d; return () => {} } } })
if (!definition || definition.name !== 'red_card') {
  throw new Error('red_card was not registered')
}

const outDir = 'D:/DSH/DSH_workspace/RedBook_Card/output/installed'
const result = await definition.execute({
  action: 'generate',
  templateId: 'cream-note',
  cover: '安装验证',
  pages: [
    '插件已在 DSH profile 中成功加载。',
    '中文排版与 emoji ✨ 全部正常。',
  ],
  outputDir: outDir,
  prefix: 'installed',
  showPageNumber: true,
}, { signal: new AbortController().signal })

const blocks = definition.output.render({}, result)
if (!Array.isArray(blocks) || blocks[0]?.type !== 'text') {
  throw new Error('output.render did not return text blocks')
}
for (const f of result.files) {
  if (typeof f !== 'string' || !path.isAbsolute(f) || !fs.existsSync(f) || fs.statSync(f).size < 1000) {
    throw new Error(`bad PNG: ${f}`)
  }
}
if (result.files.length !== result.pageCount) {
  throw new Error(`pageCount ${result.pageCount} != files ${result.files.length}`)
}

console.log('entry     :', entry)
console.log('tool      :', definition.name, '| inject:', plugin.inject.join(','))
console.log('pageCount :', result.pageCount, '| size:', `${result.width}x${result.height}`)
console.log('fontFamily:', result.fontFamily)
console.log('files     :', result.files.map(f => `${path.basename(f)} (${fs.statSync(f).size} bytes)`).join(', '))
console.log('render    :', blocks.length, 'block(s), first type =', blocks[0].type)
console.log(result.summary)
console.log('VERIFIED OK')
