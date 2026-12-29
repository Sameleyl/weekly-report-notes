import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { inflateRawSync } from 'node:zlib'
import { encodeWoff, matchesWoff } from './woff.mjs'

const directory = fileURLToPath(new URL('../src/renderer/assets/fonts/', import.meta.url))
const upstream = [
  {
    name: 'LXGWWenKai-Regular.ttf',
    url: 'https://github.com/lxgw/LxgwWenKai/releases/download/v1.530/LXGWWenKai-Regular.ttf',
    sha: '2d73eea94ad808999d90c0000c239a84a33b09d4bc6ab6c5b8bbf1eda8a7fc8b'
  },
  {
    name: 'LXGWWenKai-Medium.ttf',
    url: 'https://github.com/lxgw/LxgwWenKai/releases/download/v1.530/LXGWWenKai-Medium.ttf',
    sha: 'f4b8a34d1f838fe411540cb7c97b1c384ac9738a876c4104500bc42508b2312a'
  },
  {
    name: 'ZhuqueFangsong-Regular.ttf',
    url: 'https://github.com/TrionesType/zhuque/releases/download/v0.212/ZhuqueFangsong-v0.212.zip',
    archiveSha: 'bb8b661a7643d2296a72d9d10530a00949419c4e527fb61783f73c2ba1a8c062',
    sha: '558c62730844fe54ba220146ed62f859d4e2880188d92d985f8921c6e3743bc4'
  }
]
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

// The pinned upstream ZIP contains one TTF. Read precisely that entry after
// authenticating the archive checksum, without extracting arbitrary paths.
function readSingleFontZip(bytes, name) {
  if (bytes.readUInt32LE(0) !== 0x04034b50) throw new Error('Invalid font ZIP')
  const flags = bytes.readUInt16LE(6)
  const method = bytes.readUInt16LE(8)
  const compressedSize = bytes.readUInt32LE(18)
  const uncompressedSize = bytes.readUInt32LE(22)
  const filenameSize = bytes.readUInt16LE(26)
  const extraSize = bytes.readUInt16LE(28)
  const filename = bytes.subarray(30, 30 + filenameSize).toString('utf8')
  const start = 30 + filenameSize + extraSize
  if (flags & 9 || filename !== name || !compressedSize || uncompressedSize > 32 * 1024 * 1024 ||
      start + compressedSize > bytes.length) throw new Error('Unexpected font ZIP entry')
  const payload = bytes.subarray(start, start + compressedSize)
  const output = method === 0 ? payload : method === 8 ? inflateRawSync(payload, { maxOutputLength: 32 * 1024 * 1024 }) : null
  if (!output || output.length !== uncompressedSize) throw new Error('Unexpected font ZIP data')
  return output
}

mkdirSync(directory, { recursive: true })
const tmp = mkdtempSync(join(tmpdir(), 'weekly-report-fonts-'))
try {
  for (const font of upstream) {
    const destination = join(directory, font.name)
    let bytes = existsSync(destination) ? readFileSync(destination) : null
    if (bytes && sha256(bytes) === font.sha) {
      console.log('Verified cached font:', font.name)
    } else {
      const download = join(tmp, 'font-download')
      console.log('Downloading pinned font:', font.name)
      execFileSync(process.platform === 'win32' ? 'curl.exe' : 'curl',
        ['--fail', '--location', '--retry', '2', '--max-time', '180', '--output', download, font.url],
        { stdio: 'inherit' })
      bytes = readFileSync(download)
      if (font.archiveSha) {
        if (sha256(bytes) !== font.archiveSha) throw new Error('Unexpected font archive checksum: ' + font.name)
        bytes = readSingleFontZip(bytes, font.name)
      }
      if (sha256(bytes) !== font.sha) throw new Error('Unexpected font checksum: ' + font.name)
      writeFileSync(destination, bytes)
      console.log('Verified downloaded font:', font.name)
    }
    const webName = font.name.replace(/\.ttf$/, '.woff')
    const webPath = join(directory, webName)
    if (existsSync(webPath) && matchesWoff(bytes, readFileSync(webPath))) continue

    // CSS-only web font. Do not register as a system font or ship the TTF cache.
    const woff = encodeWoff(bytes)
    if (!matchesWoff(bytes, woff)) throw new Error('Packing changed the original font: ' + font.name)
    writeFileSync(webPath, woff)
    console.log('Packed lossless web font:', webName, `(${bytes.length} → ${woff.length} bytes)`)
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
