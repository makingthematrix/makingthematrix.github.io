import { crc32 } from 'node:zlib'

function pngChunks(bytes) {
  if (bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a') return false
  let data = false
  for (let i = 8; i + 12 <= bytes.length;) {
    const size = bytes.readUInt32BE(i), end = i + 8 + size, kind = bytes.toString('latin1', i + 4, i + 8)
    if (end + 4 > bytes.length || crc32(bytes.subarray(i + 4, end)) !== bytes.readUInt32BE(end)) return false
    if (i === 8 && (size !== 13 || kind !== 'IHDR')) return false
    if (kind === 'IDAT' && size) data = true
    if (kind === 'IEND') return data && size === 0 && end + 4 === bytes.length
    i = end + 4
  }
  return false
}

async function readablePdf(bytes) {
  if (!/^%PDF-\d\.\d/.test(bytes.toString('latin1', 0, 8))) return false
  const end = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(bytes.subarray(-1024).toString('latin1'))
  if (!end || !/^(?:xref\b|\d+\s+\d+\s+obj\b)/.test(bytes.toString('latin1', +end[1], +end[1] + 40))) return false
  const { PDFDocument } = await import('pdf-lib')
  const doc = await PDFDocument.load(bytes, { throwOnInvalidObject: true, updateMetadata: false })
  return doc.getPageCount() > 0
}

export async function checkMedia({ path }, { bytes, type }) {
  const ext = path.split('.').pop().replace('jpg', 'jpeg')
  try {
    if (type && !['application/octet-stream', ext === 'pdf' ? 'application/pdf' : `image/${ext}`].includes(type)) throw new Error('Incorrect content type')
    if (ext === 'pdf') {
      if (!await readablePdf(bytes)) throw new Error('Missing PDF document records')
    } else {
      if ((ext === 'png' && !pngChunks(bytes)) || (ext === 'jpeg' && !bytes.subarray(-2).equals(Buffer.from([255,217]))) || (ext === 'gif' && bytes.at(-1) !== 0x3b) || (ext === 'webp' && (bytes.length < 12 || bytes.readUInt32LE(4) !== bytes.length - 8))) throw new Error('Invalid container or checksum')
      const { default: sharp } = await import('sharp')
      const image = sharp(bytes, { animated: true, failOn: 'warning', limitInputPixels: 32 * 1024 * 1024 })
      if ((await image.metadata()).format !== ext) throw new Error('Incorrect image format')
      await image.stats()
    }
  } catch (cause) { throw new Error(`Download is not the expected complete ${ext} file: ${path}`, { cause }) }
}
