/**
 * Auto-detect the empty text card in a user-uploaded template image.
 *
 * The plugin's model is "a fully designed background with one blank area for
 * text". Well-designed templates (like the Morandi / Newsprint / Dopamine
 * samples) put that blank area in a large, bright, low-saturation rounded
 * rectangle in the middle, surrounded by a decorated, more colourful border.
 *
 * Algorithm (no ML, deterministic, fast):
 *   1. downsample to <=270px wide for speed;
 *   2. mark each pixel as "card" when it is bright enough and desaturated;
 *   3. row/column projections of that mask give a clean plateau over the card;
 *   4. take the longest contiguous plateau as the card bounds;
 *   5. inset a small padding to keep text clear of rounded corners/ornaments.
 *
 * If the image has no such plateau (e.g. a plain colour, or text covering the
 * whole page), return null and the caller falls back to the default box.
 * @module
 */
import { createCanvas, loadImage } from '@napi-rs/canvas'

const SAMPLE_W = 270
const BRIGHT_MIN = 220
const SAT_MAX = 45
const ROW_COVERAGE = 0.45
const COL_COVERAGE = 0.35
const MIN_SPAN = 0.18
const PAD_X = 0.05
const PAD_Y = 0.035

/** Longest contiguous run of indices whose value >= threshold. Returns [start,endInclusive] or null. */
function longestRun(values, threshold) {
  let best = null
  let start = -1
  for (let i = 0; i <= values.length; i++) {
    const ok = i < values.length && values[i] >= threshold
    if (ok && start < 0) start = i
    if (!ok && start >= 0) {
      const end = i - 1
      if (!best || end - start > best[1] - best[0]) best = [start, end]
      start = -1
    }
  }
  return best
}

/**
 * Detect the blank text region of a template.
 * @param {Uint8Array|Buffer} bytes PNG/JPEG/WebP bytes
 * @param {{width?:number,height?:number}} [imageSize] known dimensions (unused, kept for API symmetry)
 * @returns {Promise<{x:number,y:number,width:number,height:number}|null>} box in original pixels, or null
 */
export async function detectTextBox(bytes, imageSize = {}) {
  let img
  try {
    img = await loadImage(bytes)
  } catch {
    return null
  }
  const scale = Math.min(1, SAMPLE_W / img.width)
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))
  const canvas = createCanvas(w, h)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0, w, h)
  const data = ctx.getImageData(0, 0, w, h).data

  const mask = new Uint8Array(w * h)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const lum = 0.299 * r + 0.587 * g + 0.114 * b
    const sat = Math.max(r, g, b) - Math.min(r, g, b)
    mask[p] = lum >= BRIGHT_MIN && sat <= SAT_MAX ? 1 : 0
  }

  const rowFrac = new Float32Array(h)
  for (let y = 0; y < h; y++) {
    let count = 0
    for (let x = 0; x < w; x++) count += mask[y * w + x]
    rowFrac[y] = count / w
  }
  const colFrac = new Float32Array(w)
  for (let x = 0; x < w; x++) {
    let count = 0
    for (let y = 0; y < h; y++) count += mask[y * w + x]
    colFrac[x] = count / h
  }

  const rowRun = longestRun(rowFrac, ROW_COVERAGE)
  const colRun = longestRun(colFrac, COL_COVERAGE)
  if (!rowRun || !colRun) return null
  if ((rowRun[1] - rowRun[0]) < h * MIN_SPAN || (colRun[1] - colRun[0]) < w * MIN_SPAN) return null

  // Confidence guards — only accept a genuine "brighter card on a decorated
  // background". Two templates that must fall back to the default box:
  //   * a uniformly light page (gradient / textured paper, no real card): the
  //     detected area is huge and there is no brightness contrast;
  //   * a tiny bright ornament on a uniform page: the area is tiny.
  const sx0 = colRun[0], sy0 = rowRun[0], sx1 = colRun[1], sy1 = rowRun[1]
  const area = ((sx1 - sx0 + 1) * (sy1 - sy0 + 1)) / (w * h)
  if (area < 0.30 || area > 0.62) return null

  let innerLum = 0, innerN = 0, outerLum = 0, outerN = 0
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const p = (yy * w + xx) * 4
      const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
      if (xx >= sx0 && xx <= sx1 && yy >= sy0 && yy <= sy1) { innerLum += lum; innerN++ }
      else { outerLum += lum; outerN++ }
    }
  }
  const innerAvg = innerN ? innerLum / innerN : 0
  const outerAvg = outerN ? outerLum / outerN : 0
  if (innerAvg - outerAvg < 18) return null

  // Scale back to original resolution, then inset so text clears the card's
  // rounded corners and any small corner ornaments.
  const kx = img.width / w
  const ky = img.height / h
  let x = Math.round(rowRun[0] === -1 ? 0 : colRun[0] * kx)
  let y = Math.round(rowRun[0] * ky)
  let width = Math.round((colRun[1] - colRun[0] + 1) * kx)
  let height = Math.round((rowRun[1] - rowRun[0] + 1) * ky)

  const padX = Math.round(width * PAD_X)
  const padY = Math.round(height * PAD_Y)
  x += padX; y += padY
  width -= padX * 2; height -= padY * 2
  if (width < 80 || height < 80) return null

  // Clamp inside the canvas.
  x = Math.max(0, x); y = Math.max(0, y)
  width = Math.min(width, img.width - x)
  height = Math.min(height, img.height - y)
  return { x, y, width, height }
}

export const DETECT_DEFAULTS = Object.freeze({
  sampleWidth: SAMPLE_W, brightMin: BRIGHT_MIN, satMax: SAT_MAX,
  rowCoverage: ROW_COVERAGE, colCoverage: COL_COVERAGE, minSpan: MIN_SPAN,
  padX: PAD_X, padY: PAD_Y,
})
