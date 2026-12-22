import { Buffer } from 'node:buffer'
import path from 'node:path'

import heicConvert from 'heic-convert'
import sharp from 'sharp'

import type { UploadAssetInput } from './photo-asset.types'

const HEIC_EXTENSIONS = new Set(['.heic', '.heif', '.hif'])
const JPEG_EXTENSIONS = new Set(['.jpg', '.jpeg', '.jfif', '.pjpeg', '.pjp'])
const COMPRESSIBLE_EXTENSIONS = new Set([
  ...HEIC_EXTENSIONS,
  ...JPEG_EXTENSIONS,
  '.avif',
  '.png',
  '.tif',
  '.tiff',
  '.webp',
])
const VIDEO_EXTENSIONS = new Set(['.mov', '.mp4', '.qt'])

const FULL_SIZE_QUALITIES = [88, 80]
const RESIZED_QUALITY = 82
const MAX_RESIZE_ATTEMPTS = 6

// XMP that locates a video or gain map by byte offset, which re-encoding removes from the file.
const EMBEDDED_MEDIA_XMP_PATTERN = /GCamera|GContainer|Container:Directory|hdrgm/

const JPEG_SOI_LENGTH = 2
const JPEG_SEGMENT_MAX_PAYLOAD = 0xFFFF - 2
const EXIF_HEADER = Buffer.from('Exif\0\0', 'latin1')
const ICC_HEADER = Buffer.from('ICC_PROFILE\0', 'latin1')
const ORIENTATION_TAG = 0x0112

export interface CompressedUpload {
  filename: string
  originalBytes: number
  storedBytes: number
}

export interface FittedUploads {
  inputs: UploadAssetInput[]
  compressed: CompressedUpload[]
  droppedVideos: string[]
}

/**
 * Brings photos over the plan's per-file limit under it by re-encoding them. A Live Photo video that
 * is too large is left out so the photo still arrives as a still. Anything else is passed through for
 * the size check to reject.
 */
export async function fitUploadsToLimit(
  inputs: readonly UploadAssetInput[],
  limitBytes: number | null,
): Promise<FittedUploads> {
  const result: FittedUploads = { inputs: [], compressed: [], droppedVideos: [] }
  const photoStems = new Set(inputs.filter(input => COMPRESSIBLE_EXTENSIONS.has(extensionOf(input))).map(stemOf))

  for (const input of inputs) {
    if (limitBytes === null || input.buffer.length <= limitBytes) {
      result.inputs.push(input)
      continue
    }

    const extension = extensionOf(input)
    if (VIDEO_EXTENSIONS.has(extension) && photoStems.has(stemOf(input))) {
      result.droppedVideos.push(input.filename)
      continue
    }

    const buffer = COMPRESSIBLE_EXTENSIONS.has(extension)
      ? await compressToLimit(input.buffer, extension, limitBytes).catch(() => null)
      : null
    if (!buffer) {
      result.inputs.push(input)
      continue
    }

    const filename = JPEG_EXTENSIONS.has(extension)
      ? input.filename
      : `${input.filename.slice(0, -extension.length)}.jpg`
    result.inputs.push({ ...input, buffer, contentType: 'image/jpeg', filename })
    result.compressed.push({ filename, originalBytes: input.buffer.length, storedBytes: buffer.length })
  }

  return result
}

function extensionOf(input: UploadAssetInput): string {
  return path.extname(input.filename).toLowerCase()
}

function stemOf(input: UploadAssetInput): string {
  return `${input.directory ?? ''}/${path.parse(input.filename).name.toLowerCase()}`
}

async function compressToLimit(original: Buffer, extension: string, limitBytes: number): Promise<Buffer | null> {
  const source = HEIC_EXTENSIONS.has(extension) ? await decodeHeic(original) : original
  const { hasAlpha, width, xmpAsString } = await sharp(source).metadata()
  const keepXmp = xmpAsString !== undefined && !EMBEDDED_MEDIA_XMP_PATTERN.test(xmpAsString)

  const encode = async (quality: number, scale: number) => {
    let pipeline = sharp(source).keepExif().keepIccProfile()
    if (keepXmp) {
      pipeline = pipeline.keepXmp()
    }
    if (hasAlpha) {
      pipeline = pipeline.flatten({ background: '#ffffff' })
    }
    if (scale < 1) {
      pipeline = pipeline.resize({ width: Math.max(1, Math.round(width * scale)) })
    }
    return await pipeline.jpeg({ quality }).toBuffer()
  }

  let output = original
  for (const quality of FULL_SIZE_QUALITIES) {
    output = await encode(quality, 1)
    if (output.length <= limitBytes) {
      return output
    }
  }

  let scale = 1
  for (let attempt = 0; attempt < MAX_RESIZE_ATTEMPTS; attempt += 1) {
    scale *= Math.min(0.9, Math.sqrt(limitBytes / output.length) * 0.95)
    output = await encode(RESIZED_QUALITY, scale)
    if (output.length <= limitBytes) {
      return output
    }
  }
  return null
}

/** sharp's prebuilt binary reads HEIC metadata but not its pixels, so the two are read separately and rejoined. */
async function decodeHeic(original: Buffer): Promise<Buffer> {
  const [metadata, pixels] = await Promise.all([
    sharp(original)
      .metadata()
      .catch(() => null),
    heicConvert({ buffer: original, format: 'JPEG', quality: 0.95 }),
  ])
  const jpeg = Buffer.from(pixels)
  const segments = [
    metadata?.exif ? jpegSegment(0xE1, withUprightOrientation(metadata.exif)) : null,
    metadata?.icc ? jpegSegment(0xE2, Buffer.concat([ICC_HEADER, Buffer.from([1, 1]), metadata.icc])) : null,
  ].filter(segment => segment !== null)

  return Buffer.concat([jpeg.subarray(0, JPEG_SOI_LENGTH), ...segments, jpeg.subarray(JPEG_SOI_LENGTH)])
}

function jpegSegment(marker: number, payload: Buffer): Buffer | null {
  if (payload.length > JPEG_SEGMENT_MAX_PAYLOAD) {
    return null
  }
  const header = Buffer.from([0xFF, marker, 0, 0])
  header.writeUInt16BE(payload.length + 2, 2)
  return Buffer.concat([header, payload])
}

/** The HEIC decoder already rotates the pixels, so the EXIF tag must not ask for it a second time. */
function withUprightOrientation(exif: Buffer): Buffer {
  const copy = exif.subarray(0, EXIF_HEADER.length).equals(EXIF_HEADER)
    ? Buffer.from(exif)
    : Buffer.concat([EXIF_HEADER, exif])
  const tiff = EXIF_HEADER.length
  const littleEndian = copy.toString('latin1', tiff, tiff + 2) === 'II'
  const readUInt16 = (offset: number) => (littleEndian ? copy.readUInt16LE(offset) : copy.readUInt16BE(offset))
  const directory = tiff + (littleEndian ? copy.readUInt32LE(tiff + 4) : copy.readUInt32BE(tiff + 4))

  for (let index = 0; index < readUInt16(directory); index += 1) {
    const entry = directory + 2 + index * 12
    if (readUInt16(entry) === ORIENTATION_TAG) {
      if (littleEndian) {
        copy.writeUInt16LE(1, entry + 8)
      }
      else {
        copy.writeUInt16BE(1, entry + 8)
      }
    }
  }
  return copy
}
