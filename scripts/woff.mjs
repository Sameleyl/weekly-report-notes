import { deflateSync, inflateSync } from 'node:zlib'

const align4 = n => (n + 3) & ~3
const WOFF = 0x774f4646
const TRUE_TYPE = 0x00010000
const HEAD = 0x68656164
const WOFF_HEADER = 44
const WOFF_ENTRY = 20

function sumWords(bytes, start, length, skip = -1) {
  let sum = 0
  for (let i = start; i < start + length; i += 4) {
    if (i !== skip) sum = (sum + bytes.readUInt32BE(i)) >>> 0
  }
  return sum
}

// Require well-formed sfnt so WOFF only changes the container and compression
// (including preservation of table order, font names, and every glyph).
function readFont(ttf) {
  if (ttf.length < 12 || ttf.readUInt32BE(0) !== TRUE_TYPE) throw new Error('Expected a TrueType font')
  const count = ttf.readUInt16BE(4)
  const end = 12 + 16 * count
  const selector = Math.floor(Math.log2(count))
  const range = 16 * 2 ** selector
  if (!count || end > ttf.length || ttf.readUInt16BE(6) !== range ||
      ttf.readUInt16BE(8) !== selector || ttf.readUInt16BE(10) !== 16 * count - range) {
    throw new Error('Invalid TrueType directory')
  }
  const tables = []
  for (let i = 0; i < count; i++) {
    const at = 12 + 16 * i
    const tag = ttf.readUInt32BE(at)
    const checksum = ttf.readUInt32BE(at + 4)
    const offset = ttf.readUInt32BE(at + 8)
    const length = ttf.readUInt32BE(at + 12)
    if ((i > 0 && tag <= tables[i - 1].tag) || offset < end || offset % 4 ||
        offset + length > ttf.length || offset + align4(length) > ttf.length) {
      throw new Error('Invalid TrueType table')
    }
    tables.push({ i, tag, checksum, offset, length })
  }
  const inFileOrder = tables.slice().sort((a, b) => a.offset - b.offset)
  let offset = end
  for (const table of inFileOrder) {
    if (table.offset !== offset ||
        ttf.subarray(offset + table.length, offset + align4(table.length)).some(byte => byte !== 0) ||
        sumWords(ttf, offset, align4(table.length), table.tag === HEAD ? offset + 8 : -1) !== table.checksum) {
      throw new Error('TrueType data cannot be packed without changes')
    }
    offset += align4(table.length)
  }
  const head = tables.find(table => table.tag === HEAD)
  if (!head || head.length < 12 || offset !== ttf.length || sumWords(ttf, 0, ttf.length) !== 0xb1b0afba) {
    throw new Error('Invalid TrueType checksum')
  }
  return { inFileOrder, revision: ttf.readUInt32BE(head.offset + 4) }
}

/** W3C WOFF 1.0; preserve every original table byte and omit optional metadata. */
export function encodeWoff(ttf) {
  const { inFileOrder, revision } = readFont(ttf)
  const directory = Buffer.alloc(WOFF_HEADER + WOFF_ENTRY * inFileOrder.length)
  const data = []
  let offset = directory.length
  for (const table of inFileOrder) {
    const raw = ttf.subarray(table.offset, table.offset + table.length)
    const compressed = deflateSync(raw, { level: 9 })
    const bytes = compressed.length < raw.length ? compressed : raw
    const at = WOFF_HEADER + WOFF_ENTRY * table.i
    directory.writeUInt32BE(table.tag, at)
    directory.writeUInt32BE(offset, at + 4)
    directory.writeUInt32BE(bytes.length, at + 8)
    directory.writeUInt32BE(table.length, at + 12)
    directory.writeUInt32BE(table.checksum, at + 16)
    data.push(bytes, Buffer.alloc(align4(bytes.length) - bytes.length))
    offset += align4(bytes.length)
  }
  directory.writeUInt32BE(WOFF, 0)
  directory.writeUInt32BE(TRUE_TYPE, 4)
  directory.writeUInt32BE(offset, 8)
  directory.writeUInt16BE(inFileOrder.length, 12)
  directory.writeUInt32BE(ttf.length, 16)
  directory.writeUInt32BE(revision, 20)
  return Buffer.concat([directory, ...data], offset)
}

/** Validate cached or newly packed WOFF against the SHA-256-pinned source. */
export function matchesWoff(ttf, woff) {
  try {
    const { inFileOrder, revision } = readFont(ttf)
    const end = WOFF_HEADER + WOFF_ENTRY * inFileOrder.length
    if (woff.length < end || woff.readUInt32BE(0) !== WOFF || woff.readUInt32BE(4) !== TRUE_TYPE ||
        woff.readUInt32BE(8) !== woff.length || woff.readUInt16BE(12) !== inFileOrder.length ||
        woff.readUInt16BE(14) !== 0 || woff.readUInt32BE(16) !== ttf.length ||
        woff.readUInt32BE(20) !== revision || woff.subarray(24, WOFF_HEADER).some(byte => byte !== 0)) return false
    let offset = end
    for (const table of inFileOrder) {
      const at = WOFF_HEADER + WOFF_ENTRY * table.i
      const length = woff.readUInt32BE(at + 8)
      const next = offset + align4(length)
      if (woff.readUInt32BE(at) !== table.tag || woff.readUInt32BE(at + 4) !== offset ||
          length > table.length || (table.length > 0 && length === 0) || next > woff.length ||
          woff.readUInt32BE(at + 12) !== table.length || woff.readUInt32BE(at + 16) !== table.checksum ||
          woff.subarray(offset + length, next).some(byte => byte !== 0)) return false
      const bytes = woff.subarray(offset, offset + length)
      const raw = length === table.length ? bytes : inflateSync(bytes, { maxOutputLength: table.length })
      if (!raw.equals(ttf.subarray(table.offset, table.offset + table.length))) return false
      offset = next
    }
    return offset === woff.length
  } catch {
    return false
  }
}
