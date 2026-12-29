import { describe, expect, it } from 'vitest'
import { inflateSync } from 'node:zlib'
import { encodeWoff, matchesWoff } from '../../scripts/woff.mjs'

function sumWords(bytes) {
  let sum = 0
  for (let i = 0; i < bytes.length; i += 4) sum = (sum + bytes.readUInt32BE(i)) >>> 0
  return sum
}

function fixture() {
  const head = Buffer.alloc(12)
  head.writeUInt32BE(0x00010000, 0)
  head.writeUInt32BE(0x00018000, 4)
  const name = Buffer.alloc(256, 0x61)
  const offset = 12 + 16 * 2
  const ttf = Buffer.alloc(offset + head.length + name.length)
  ttf.writeUInt32BE(0x00010000, 0)
  ttf.writeUInt16BE(2, 4)
  ttf.writeUInt16BE(32, 6)
  ttf.writeUInt16BE(1, 8)
  const insert = (entry, tag, dataOffset, bytes) => {
    ttf.write(tag, entry, 4, 'ascii')
    ttf.writeUInt32BE(sumWords(bytes), entry + 4)
    ttf.writeUInt32BE(dataOffset, entry + 8)
    ttf.writeUInt32BE(bytes.length, entry + 12)
    bytes.copy(ttf, dataOffset)
  }
  // Directory order differs from data order.
  insert(12, 'head', offset + name.length, head)
  insert(28, 'name', offset, name)
  ttf.writeUInt32BE((0xb1b0afba - sumWords(ttf)) >>> 0, offset + name.length + 8)
  return { ttf, name, headOffset: offset + name.length }
}

describe('lossless WOFF packing', () => {
  it('preserves all table bytes and order without optional metadata', () => {
    const { ttf, name, headOffset } = fixture()
    const woff = encodeWoff(ttf)
    const nameOffset = woff.readUInt32BE(68)
    const nameLength = woff.readUInt32BE(72)
    const headWoffOffset = woff.readUInt32BE(48)
    expect(woff.toString('ascii', 0, 4)).toBe('wOFF')
    expect(woff.subarray(24, 44)).toEqual(Buffer.alloc(20))
    expect(nameOffset).toBe(84)
    expect(nameLength).toBeLessThan(name.length)
    expect(inflateSync(woff.subarray(nameOffset, nameOffset + nameLength))).toEqual(name)
    expect(woff.subarray(headWoffOffset, headWoffOffset + 12)).toEqual(ttf.subarray(headOffset, headOffset + 12))
    expect(matchesWoff(ttf, woff)).toBe(true)
  })

  it('rejects corrupt input, stale cache, and changed font data', () => {
    const { ttf, headOffset } = fixture()
    const woff = encodeWoff(ttf)
    const corrupt = Buffer.from(ttf)
    corrupt[headOffset + 5] ^= 1
    expect(() => encodeWoff(corrupt)).toThrow()
    expect(matchesWoff(corrupt, woff)).toBe(false)
    expect(matchesWoff(ttf, woff.subarray(0, woff.length - 1))).toBe(false)
    const altered = Buffer.from(woff)
    altered[altered.readUInt32BE(68)] ^= 1
    expect(matchesWoff(ttf, altered)).toBe(false)
  })
})
