// The longest side of a logo that is sent, in pixels.
const MOST = 256

export function fitInside(width: number, height: number, most = MOST) {
  const scale = Math.min(1, most / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// Made small here, so a photo of 8 MB doesn't travel. It throws when the browser can't read the file as a picture.
export async function shrink(file: Blob): Promise<Blob> {
  const address = URL.createObjectURL(file)
  try {
    const picture = new Image()
    picture.src = address
    await picture.decode()
    const { width, height } = fitInside(picture.naturalWidth, picture.naturalHeight)
    const canvas = Object.assign(document.createElement('canvas'), { width, height })
    const pen = canvas.getContext('2d')!
    pen.imageSmoothingQuality = 'high'
    pen.drawImage(picture, 0, 0, width, height)
    // Safari can't write WebP and makes a PNG instead, which is fine too.
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.9))
    if (!small) throw new Error('No picture came out')
    return small
  } finally {
    URL.revokeObjectURL(address)
  }
}
