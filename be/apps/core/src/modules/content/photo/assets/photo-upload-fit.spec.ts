import { randomBytes } from 'node:crypto'

import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

import { fitUploadsToLimit } from './photo-upload-fit'

const KB = 1024

/** Noise barely compresses, so the encoded size is predictable enough to sit above the limit. */
async function noise(width: number, height: number) {
  return sharp(randomBytes(width * height * 3), { raw: { channels: 3, height, width } })
}

describe('fitUploadsToLimit', () => {
  it('recompresses an oversized photo under the limit and keeps its EXIF and orientation', async () => {
    const original = await (
      await noise(1200, 800)
    )
      .withExif({ IFD0: { Make: 'FUJIFILM' }, IFD3: { GPSLatitudeRef: 'N' } })
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 100 })
      .toBuffer()
    expect(original.length).toBeGreaterThan(300 * KB)

    const { compressed, inputs } = await fitUploadsToLimit([{ buffer: original, filename: 'DSC_1.JPG' }], 300 * KB)

    expect(inputs).toHaveLength(1)
    expect(inputs[0].filename).toBe('DSC_1.JPG')
    expect(inputs[0].buffer.length).toBeLessThanOrEqual(300 * KB)
    const metadata = await sharp(inputs[0].buffer).metadata()
    expect(metadata.orientation).toBe(6)
    expect(metadata.width! / metadata.height!).toBeCloseTo(1.5, 1)
    expect(metadata.exif?.includes('FUJIFILM')).toBe(true)
    expect(compressed).toEqual([
      { filename: 'DSC_1.JPG', originalBytes: original.length, storedBytes: inputs[0].buffer.length },
    ])
  })

  it('stores other formats as JPEG under a matching name', async () => {
    const png = await (await noise(600, 400)).png().toBuffer()

    const { inputs } = await fitUploadsToLimit(
      [{ buffer: png, contentType: 'image/png', directory: 'trip', filename: 'scan.png' }],
      200 * KB,
    )

    expect(inputs[0]).toMatchObject({ contentType: 'image/jpeg', directory: 'trip', filename: 'scan.jpg' })
    expect((await sharp(inputs[0].buffer).metadata()).format).toBe('jpeg')
  })

  it('leaves files within the limit untouched, and everything when the plan has no limit', async () => {
    const small = { buffer: await (await noise(50, 50)).jpeg().toBuffer(), filename: 'small.jpg' }
    const large = { buffer: await (await noise(600, 400)).jpeg({ quality: 100 }).toBuffer(), filename: 'large.jpg' }

    expect((await fitUploadsToLimit([small], 200 * KB)).inputs[0]).toBe(small)
    expect((await fitUploadsToLimit([large], null)).inputs[0]).toBe(large)
  })

  it('drops metadata that points at a video or gain map the new file no longer contains', async () => {
    const motionXmp
      = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:GCamera="http://ns.google.com/photos/1.0/camera/" GCamera:MotionPhoto="1"/></rdf:RDF></x:xmpmeta>'
    const ratingXmp
      = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:Rating="5"/></rdf:RDF></x:xmpmeta>'
    const withXmp = async (xmp: string, filename: string) => ({
      buffer: await (await noise(600, 400)).withXmp(xmp).jpeg({ quality: 100 }).toBuffer(),
      filename,
    })

    const { inputs } = await fitUploadsToLimit(
      [await withXmp(motionXmp, 'motion.jpg'), await withXmp(ratingXmp, 'rated.jpg')],
      200 * KB,
    )

    expect((await sharp(inputs[0].buffer).metadata()).xmp).toBeUndefined()
    expect((await sharp(inputs[1].buffer).metadata()).xmpAsString).toContain('xmp:Rating="5"')
  })

  it('keeps a Live Photo as a still when its video is over the limit, and leaves a lone video for the size check', async () => {
    const photo = { buffer: await (await noise(50, 50)).jpeg().toBuffer(), filename: 'IMG_1.jpg' }
    const paired = { buffer: randomBytes(300 * KB), filename: 'IMG_1.MOV' }
    const lone = { buffer: randomBytes(300 * KB), filename: 'IMG_2.MOV' }

    const { droppedVideos, inputs } = await fitUploadsToLimit([photo, paired, lone], 200 * KB)

    expect(inputs).toEqual([photo, lone])
    expect(droppedVideos).toEqual(['IMG_1.MOV'])
  })

  it('hands back a file it cannot decode so the size check can reject it', async () => {
    const broken = { buffer: randomBytes(300 * KB), filename: 'broken.jpg' }

    const { compressed, inputs } = await fitUploadsToLimit([broken], 200 * KB)

    expect(inputs).toEqual([broken])
    expect(compressed).toEqual([])
  })
})
