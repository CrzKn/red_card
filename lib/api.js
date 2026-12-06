/**
 * v0.2 Host HTTP API for the right-sidebar panel.
 *
 * Third-party bundles cannot add a new `ctx.remote` namespace (the Client's
 * capability set is fixed at build time), so the panel talks to the Host over
 * a same-origin named route registered on `ctx.webServer`. The route owner
 * enforces its own policy: loopback peers only, bounded JSON bodies, and a
 * file read restricted to this plugin's own output/preview/template dirs.
 * @module
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { generate, listFonts } from './renderer.js'
import { detectTextBox } from './detect.js'
import { parseDocument } from './docparse.js'
import {
  LIBRARY_DEFAULTS,
  createTemplate,
  deleteTemplate,
  relocateTemplate,
  updateStyle,
  getBackgroundPath,
  getLibraryDir,
  getOutputDir,
  getPreviewDir,
  getTemplatesDir,
  listAllTemplates,
  resolveTemplate,
} from './library.js'

const PREFIX = '/api/red-card'
const MAX_BODY_BYTES = 24 * 1024 * 1024
const THUMB_W = 240
const THUMB_H = 320
const PREVIEW_W = 360
const PREVIEW_H = 480

/**
 * Exact paths this process generated. `POST /generate` may write to a caller-
 * supplied workspace directory, which is not under the plugin's data dir; the
 * download links must still be readable by the panel that just created them.
 * A set of exact file paths (not a directory prefix) keeps the policy tight.
 */
const readableFiles = new Set()

function isLoopback(req) {
  const address = String(req.socket?.remoteAddress || '')
  return address === '::1' || address.startsWith('127.') || address.startsWith('::ffff:127.')
}

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

function sendError(res, status, message) {
  sendJson(res, status, { ok: false, error: String(message) })
}

function sendImage(res, bytes, mediaType = 'image/png') {
  res.writeHead(200, {
    'content-type': mediaType,
    'content-length': bytes.length,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(bytes)
}

async function readJson(req) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > MAX_BODY_BYTES) throw new Error('请求体过大（上限 24 MiB）')
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw.trim()) return {}
  return JSON.parse(raw)
}

function inside(baseDir, target) {
  const base = path.resolve(baseDir)
  const resolved = path.resolve(target)
  return resolved === base || resolved.startsWith(base + path.sep)
}

function isReadableAsset(target) {
  return inside(getOutputDir(), target) || inside(getPreviewDir(), target) || inside(getTemplatesDir(), target)
}

/** Shared arguments for preview and generate: expand a library id, then apply panel overrides. */
async function renderOptions(body, outputDir, prefix) {
  const resolved = await resolveTemplate(body.templateId, body)
  return {
    ...resolved,
    text: typeof body.text === 'string' ? body.text : '',
    pages: Array.isArray(body.pages) && body.pages.length ? body.pages.map(String) : null,
    cover: typeof body.cover === 'string' ? body.cover : '',
    maxCharsPerPage: body.maxCharsPerPage == null ? undefined : Number(body.maxCharsPerPage),
    maxPages: Number(body.maxPages) || 18,
    stripMarkdown: body.stripMarkdown === true,
    // Whole paragraphs never straddle a page unless the panel opts out.
    keepBlocks: body.keepBlocks !== false,
    balancePages: body.balancePages === true,
    showPageNumber: body.showPageNumber !== false,
    outputDir,
    prefix,
  }
}

async function thumbnailFor(id) {
  const canvas = createCanvas(THUMB_W, THUMB_H)
  const ctx = canvas.getContext('2d')
  const background = await getBackgroundPath(id)
  if (background) {
    try {
      const image = await loadImage(await fs.readFile(background))
      ctx.drawImage(image, 0, 0, THUMB_W, THUMB_H)
    } catch {
      ctx.fillStyle = '#F5EFE3'
      ctx.fillRect(0, 0, THUMB_W, THUMB_H)
    }
  } else {
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, THUMB_W, THUMB_H)
    ctx.strokeStyle = '#E3D9C6'
    ctx.strokeRect(6, 6, THUMB_W - 12, THUMB_H - 12)
  }
  return canvas.toBuffer('image/png')
}

async function previewThumbs(result) {
  const pages = []
  for (const file of result.files) {
    const image = await loadImage(await fs.readFile(file.path))
    const canvas = createCanvas(PREVIEW_W, PREVIEW_H)
    canvas.getContext('2d').drawImage(image, 0, 0, PREVIEW_W, PREVIEW_H)
    pages.push({
      index: file.index,
      lines: file.lines,
      thumb: `data:image/png;base64,${canvas.toBuffer('image/png').toString('base64')}`,
    })
  }
  return pages
}

/**
 * Build the route handler. One `prefix` route owns every sub-path, so a GET,
 * POST or DELETE never falls through to the SPA fallback.
 */
/**
 * @param {object} [options]
 * @param {(request: import('node:http').IncomingMessage) => (number | undefined)} [options.admit]
 *   Optional DSH admission gate. `index.js` passes a closure over
 *   `ctx.connection.admit(request)` so every request goes through the Host's
 *   own trust + browser/API authentication before reaching this handler. It
 *   returns `undefined` when the request is admitted, or an HTTP status
 *   (403/401) when it must be refused. Absent it (a Host with no Connection
 *   service), the handler falls back to the loopback-only check below.
 */
export function createApiHandler(options = {}) {
  const admit = typeof options.admit === 'function' ? options.admit : null
  return async function redbookCardApi(req, res) {
    try {
      // Prefer the Host's admission gate: it applies the Host/Origin fence and
      // requires an authenticated browser/API peer, and returns 403/401 exactly
      // like the sole `/api` route. Fall back to loopback-only when no
      // Connection service is available so the tool half still works.
      if (admit) {
        const rejection = admit(req)
        if (rejection !== undefined && rejection !== null) {
          sendError(res, Number(rejection) || 403, '未通过 DSH 准入校验')
          return
        }
      } else if (!isLoopback(req)) {
        sendError(res, 403, '仅允许本机访问')
        return
      }
      const url = new URL(req.url || '/', 'http://localhost')
      // A prefix route normally keeps the full path; tolerate a Host that
      // strips the mounted prefix before handing the request to the owner.
      const at = url.pathname.indexOf(PREFIX)
      const sub = (at >= 0 ? url.pathname.slice(at + PREFIX.length) : url.pathname)
        .replace(/^\/+/, '') || ''
      const method = String(req.method || 'GET').toUpperCase()

      if (method === 'GET' && sub === 'context') {
        sendJson(res, 200, {
          ok: true,
          templates: await listAllTemplates(),
          defaults: LIBRARY_DEFAULTS,
          fonts: listFonts(),
          libraryDir: getLibraryDir(),
          outputDir: getOutputDir(),
        })
        return
      }

      if (method === 'GET' && sub === 'fonts') {
        // Fonts actually available to the renderer, CJK families first. The
        // style editor's font picker is populated from this list so a chosen
        // name always resolves during rendering (no silent fallback).
        sendJson(res, 200, { ok: true, fonts: listFonts() })
        return
      }

      if (method === 'POST' && sub === 'open-templates') {
        // Reveal the folder that physically holds user-uploaded template images
        // in the OS file manager. The path is server-owned (never caller input),
        // so this cannot be used to open arbitrary folders. Spawn detached so
        // the explorer/Finder window does not keep the Host process alive.
        const target = getTemplatesDir()
        await fs.mkdir(target, { recursive: true })
        // `inspect: true` returns the path without launching the OS shell —
        // used by the regression script so automated tests do not pop windows.
        const body = await readJson(req)
        if (!body.inspect) {
          const platform = process.platform
          let command, args
          if (platform === 'win32') { command = 'explorer.exe'; args = [target] }
          else if (platform === 'darwin') { command = 'open'; args = [target] }
          else { command = 'xdg-open'; args = [target] }
          const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: false })
          child.on('error', () => {}) // an OS-level launch failure is non-fatal here
          child.unref()
        }
        sendJson(res, 200, { ok: true, path: target })
        return
      }

      if (method === 'GET' && sub === 'thumbnail') {
        sendImage(res, await thumbnailFor(url.searchParams.get('id') || 'cream-note'))
        return
      }

      if (method === 'GET' && sub === 'file') {
        const target = url.searchParams.get('path') || ''
        const resolved = path.resolve(target)
        if (!readableFiles.has(resolved) && !isReadableAsset(resolved)) {
          sendError(res, 403, '只允许读取本插件输出目录下的文件')
          return
        }
        const bytes = await fs.readFile(resolved)
        const ext = path.extname(target).toLowerCase()
        const mediaType = ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp' ? 'image/webp' : 'image/png'
        sendImage(res, bytes, mediaType)
        return
      }

      if (method === 'GET' && sub === 'background') {
        // Original (full-resolution) background bytes, used by the panel's
        // draggable text-box editor. Thumbnails are downscaled and too small
        // to align a rectangle precisely.
        const background = await getBackgroundPath(url.searchParams.get('id') || '')
        if (!background) {
          sendError(res, 404, '该模板没有背景图（纯色空白模板无需标框）')
          return
        }
        const bytes = await fs.readFile(background)
        const ext = path.extname(background).toLowerCase()
        const mediaType = ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp' ? 'image/webp' : 'image/png'
        sendImage(res, bytes, mediaType)
        return
      }

      if (method === 'POST' && sub === 'detect') {
        // Suggest a blank text card. Two callers:
        //   - an uploaded image (body.dataUrl) before it is saved;
        //   - an existing template (body.id) whose box the user wants re-suggested.
        // This is only a starting hint — the panel always shows a draggable box
        // and previews the result so the final position is chosen by the user.
        const body = await readJson(req)
        let bytes = null
        if (body.id) {
          const background = await getBackgroundPath(String(body.id))
          if (background) bytes = await fs.readFile(background)
        } else {
          bytes = Buffer.from(String(body.dataUrl || '').replace(/^data:[^,]+,/, ''), 'base64')
        }
        const box = bytes && bytes.length ? await detectTextBox(bytes) : null
        sendJson(res, 200, { ok: true, textBox: box })
        return
      }

      if (method === 'POST' && sub === 'import') {
        // Import an uploaded document and return its plain text for the
        // "编辑文案" textarea. The panel reads the file as a data URL; the
        // Host decodes it and runs the dependency-free parser. Errors (bad
        // ZIP, unsupported PDF, empty file) come back as a readable message.
        const body = await readJson(req)
        const name = String(body.name || '')
        const dataUrl = String(body.dataUrl || '')
        const bytes = Buffer.from(dataUrl.replace(/^data:[^,]+,/, ''), 'base64')
        if (!bytes.length) { sendError(res, 400, '文件内容为空'); return }
        try {
          const parsed = parseDocument(name, bytes)
          if (!parsed.text || !parsed.text.trim()) { sendError(res, 400, '文档中没有可提取的文字'); return }
          sendJson(res, 200, { ok: true, text: parsed.text, filename: parsed.filename, format: parsed.format })
        } catch (err) {
          sendError(res, 400, err instanceof Error ? err.message : String(err))
        }
        return
      }

      if (method === 'POST' && sub === 'templates') {
        const body = await readJson(req)
        const created = await createTemplate(body)
        sendJson(res, 201, {
          ok: true,
          template: {
            id: created.id,
            name: created.name,
            description: created.description,
            builtin: false,
            textBox: created.textBox,
            detected: created.detected,
            thumbnail: `/api/red-card/thumbnail?id=${encodeURIComponent(created.id)}`,
          },
          templates: await listAllTemplates(),
        })
        return
      }

      if (method === 'POST' && sub === 'relocate') {
        const body = await readJson(req)
        const result = await relocateTemplate(body.id || '', body.textBox || null)
        sendJson(res, 200, { ok: true, ...result, templates: await listAllTemplates() })
        return
      }

      if (method === 'POST' && sub === 'style') {
        // Persist the phase-1 style editor's typography (font size / colour /
        // font family) onto a user template. Built-ins are rejected by library.
        const body = await readJson(req)
        const result = await updateStyle(body.id || '', body.style || {})
        sendJson(res, 200, { ok: true, ...result, templates: await listAllTemplates() })
        return
      }

      if (method === 'DELETE' && sub === 'templates') {
        const result = await deleteTemplate(url.searchParams.get('id') || '')
        sendJson(res, 200, { ok: true, ...result, templates: await listAllTemplates() })
        return
      }

      if (method === 'POST' && sub === 'preview') {
        const body = await readJson(req)
        const result = await generate(await renderOptions(body, getPreviewDir(), 'preview'))
        sendJson(res, 200, {
          ok: true,
          pageCount: result.pageCount,
          pages: await previewThumbs(result),
          width: result.width,
          height: result.height,
          templateId: result.templateId,
          fontFamily: result.fontFamily,
          hashtags: result.hashtags,
          outputDir: result.outputDir,
          fontSizeAdjusted: result.fontSizeAdjusted,
          originalFontSize: result.originalFontSize,
          adjustedFontSize: result.adjustedFontSize,
          fontSizeNote: result.fontSizeNote,
        })
        return
      }

      if (method === 'POST' && sub === 'generate') {
        const body = await readJson(req)
        const stamp = `${new Date().toISOString().replace(/[:.]/g, '-')}-${Math.random().toString(36).slice(2, 8)}`
        const requested = body.outputDir ? path.resolve(String(body.outputDir)) : ''
        // A caller that omits outputDir — or explicitly passes the plugin's
        // default directory — must still get a fresh timestamped subfolder.
        // Otherwise two consecutive exports would silently overwrite card-01.png.
        // A genuinely custom absolute path is honoured as-is.
        const defaultDir = path.resolve(getOutputDir())
        const outputDir = !requested || requested === defaultDir
          ? path.join(getOutputDir(), stamp)
          : requested
        const result = await generate(await renderOptions(body, outputDir, body.prefix || 'card'))
        for (const file of result.files) readableFiles.add(path.resolve(file.path))
        sendJson(res, 200, {
          ok: true,
          pageCount: result.pageCount,
          width: result.width,
          height: result.height,
          templateId: result.templateId,
          fontFamily: result.fontFamily,
          hashtags: result.hashtags,
          outputDir: result.outputDir,
          fontSizeAdjusted: result.fontSizeAdjusted,
          originalFontSize: result.originalFontSize,
          adjustedFontSize: result.adjustedFontSize,
          fontSizeNote: result.fontSizeNote,
          files: result.files.map(file => ({
            index: file.index,
            path: file.path,
            lines: file.lines,
            download: `/api/red-card/file?path=${encodeURIComponent(file.path)}`,
          })),
        })
        return
      }

      sendError(res, 404, `未知接口 ${method} /${sub}`)
    } catch (error) {
      sendError(res, 400, error instanceof Error ? error.message : String(error))
    }
  }
}

export const API_ROUTE = Object.freeze({
  kind: 'prefix',
  path: PREFIX,
})
