import { app, BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const RESOURCES = path.join(ROOT, 'resources')
const SVG_MAIN = path.join(RESOURCES, 'icon.svg')
const SVG_SMALL = path.join(RESOURCES, 'icon-small.svg')
const OUT_FILE = path.join(RESOURCES, 'icon.ico')

const TARGET_SIZES = [16, 24, 32, 48, 64, 128, 256]
const STAGE_SIZE = 256
const BASE_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
html, body { margin: 0; padding: 0; width: ${STAGE_SIZE}px; height: ${STAGE_SIZE}px; background: transparent; overflow: hidden; }
#stage { position: absolute; left: 0; top: 0; overflow: hidden; background: transparent; }
#stage svg { display: block; width: 100%; height: 100%; }
</style></head><body><div id="stage"></div></body></html>`

function cleanSvg(text) {
  return text.replace(/^\uFEFF?<\?xml[^>]*\?>\s*/i, '')
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function captureSize(win, svgText, size) {
  await win.webContents.executeJavaScript(`(() => {
    const stage = document.getElementById('stage')
    stage.style.width = '${size}px'
    stage.style.height = '${size}px'
    stage.innerHTML = ${JSON.stringify(svgText)}
    return true
  })()`)
  await wait(80)
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: size, height: size })
  let png = image.toPNG()
  if (!png || png.length === 0) throw new Error(`capturePage 返回空图（${size}px）`)
  const actual = image.getSize()
  if (actual.width !== size || actual.height !== size) {
    png = image.resize({ width: size, height: size, quality: 'best' }).toPNG()
  }
  return png
}

async function renderAll(svgs, offscreen) {
  const win = new BrowserWindow({
    width: STAGE_SIZE,
    height: STAGE_SIZE,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: {
      offscreen,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(BASE_HTML))
    const images = []
    for (const size of TARGET_SIZES) {
      const svgText = size <= 32 ? svgs.small : svgs.main
      const png = await captureSize(win, svgText, size)
      images.push({ size, png })
      console.log(`[build-icon] ${size}x${size}: ${png.length} bytes (${size <= 32 ? 'icon-small.svg' : 'icon.svg'})`)
    }
    return images
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}

function buildIco(images) {
  const count = images.length
  const headerSize = 6 + 16 * count
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(count, 4)

  const entries = Buffer.alloc(16 * count)
  const payloads = []
  let offset = headerSize
  images.forEach((item, index) => {
    const base = index * 16
    const dimension = item.size >= 256 ? 0 : item.size
    entries.writeUInt8(dimension, base)
    entries.writeUInt8(dimension, base + 1)
    entries.writeUInt8(0, base + 2)
    entries.writeUInt8(0, base + 3)
    entries.writeUInt16LE(1, base + 4)
    entries.writeUInt16LE(32, base + 6)
    entries.writeUInt32LE(item.png.length, base + 8)
    entries.writeUInt32LE(offset, base + 12)
    offset += item.png.length
    payloads.push(item.png)
  })

  return Buffer.concat([header, entries, ...payloads])
}

function verifyIco(buffer) {
  if (buffer.length < 6) throw new Error('ICO 文件过短')
  const reserved = buffer.readUInt16LE(0)
  const type = buffer.readUInt16LE(2)
  const count = buffer.readUInt16LE(4)
  if (reserved !== 0 || type !== 1) throw new Error('ICO 头非法')
  const sizes = []
  for (let i = 0; i < count; i += 1) {
    const base = 6 + i * 16
    const w = buffer.readUInt8(base)
    sizes.push(w === 0 ? 256 : w)
  }
  return sizes
}

async function main() {
  const svgs = {
    main: cleanSvg(fs.readFileSync(SVG_MAIN, 'utf8')),
    small: cleanSvg(fs.readFileSync(SVG_SMALL, 'utf8'))
  }

  let images
  try {
    images = await renderAll(svgs, true)
  } catch (offscreenError) {
    console.warn(
      `[build-icon] 离屏渲染失败，回退隐藏窗口 capturePage：${offscreenError?.message ?? offscreenError}`
    )
    images = await renderAll(svgs, false)
  }

  const ico = buildIco(images)
  fs.writeFileSync(OUT_FILE, ico)
  const verified = verifyIco(fs.readFileSync(OUT_FILE))
  console.log(`[build-icon] wrote ${path.relative(ROOT, OUT_FILE)} (${ico.length} bytes), sizes=${verified.join('/')}`)
  if (verified.length !== TARGET_SIZES.length) {
    throw new Error(`ICO 尺寸数量不符：期望 ${TARGET_SIZES.length}，实际 ${verified.length}`)
  }
}

app
  .whenReady()
  .then(main)
  .then(() => {
    app.exit(0)
  })
  .catch((error) => {
    console.error('[build-icon] failed:', error)
    app.exit(1)
  })
