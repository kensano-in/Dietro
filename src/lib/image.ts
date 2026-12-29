import { MAX_IMAGE_CHARS } from '../../shared/schema.ts'

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(new Error('Could not read the file.'))
    r.readAsDataURL(blob)
  })

const encode = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob | null>((resolve) => c.toBlob(resolve, type, q))

/** Downscale and re-encode (also strips EXIF/location). WebP, or JPEG where WebP can't be encoded. */
export async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That image format isn’t supported. Try a JPEG or PNG.')
  })
  try {
    for (const [edge, quality] of [[1280, 0.8], [1024, 0.7], [768, 0.65]] as const) {
      const k = Math.min(1, edge / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(bitmap.width * k)
      canvas.height = Math.round(bitmap.height * k)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      let blob = await encode(canvas, 'image/webp', quality)
      if (blob?.type !== 'image/webp') blob = await encode(canvas, 'image/jpeg', quality)
      if (!blob) break
      const url = await toDataUrl(blob)
      if (url.length <= MAX_IMAGE_CHARS) return url
    }
    throw new Error('Could not compress that image enough.')
  } finally {
    bitmap.close()
  }
}

export { toDataUrl }
