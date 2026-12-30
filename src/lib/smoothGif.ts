/**
 * Browser GIF decoder powered by the WebCodecs ImageDecoder API.
 * Detects 2-pose baked-crossfade GIFs (where intermediate frames are linear opacity fades
 * between start & peak photos, causing muddy double-image ghosting) and extracts ONLY the
 * two razor-sharp keyframe poses so ExerciseDemoStage can animate them smoothly at 60 fps.
 * Genuine multi-frame GIFs keep their full crisp sequence without double-blending.
 */

export type DecodedGif =
  | {
      mode: 'keyframes'
      frames: [ImageBitmap, ImageBitmap]
    }
  | {
      mode: 'sequence'
      frames: ImageBitmap[]
      durationsMs: number[]
    }

interface ImageDecoderTrack {
  readonly ready: Promise<void>
  readonly frameCount: number
}

interface ImageDecoderResult {
  image: CanvasImageSource & { close?: () => void }
}

interface ImageDecoderLike {
  readonly tracks: { readonly selectedTrack: ImageDecoderTrack | null }
  readonly completed: Promise<void>
  decode(options?: { frameIndex?: number }): Promise<ImageDecoderResult>
  close(): void
}

type ImageDecoderCtor = new (init: { data: ArrayBuffer | Uint8Array; type: string }) => ImageDecoderLike

const cache = new Map<string, DecodedGif>()
const inflight = new Map<string, Promise<DecodedGif | null>>()
const MAX_CACHED_GIFS = 12

export function supportsImageDecoder(): boolean {
  return (
    typeof globalThis !== 'undefined' &&
    typeof (globalThis as Record<string, unknown>).ImageDecoder === 'function'
  )
}

export function getCachedDecodedGif(url: string): DecodedGif | null {
  return cache.get(url) ?? null
}

function closeBitmaps(entry: DecodedGif) {
  for (const bmp of entry.frames) {
    try { bmp.close() } catch { /* already closed */ }
  }
}

function evictOldestIfNeeded() {
  while (cache.size >= MAX_CACHED_GIFS) {
    const oldestKey = cache.keys().next().value
    if (!oldestKey) break
    const entry = cache.get(oldestKey)
    cache.delete(oldestKey)
    if (entry) closeBitmaps(entry)
  }
}

function sample32(bmp: ImageBitmap): Uint8ClampedArray | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(32, 32)
    const ctx = c.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 32, 32)
    ctx.drawImage(bmp, 0, 0, 32, 32)
    return ctx.getImageData(0, 0, 32, 32).data
  }
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas')
    c.width = 32
    c.height = 32
    const ctx = c.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 32, 32)
    ctx.drawImage(bmp, 0, 0, 32, 32)
    return ctx.getImageData(0, 0, 32, 32).data
  }
  return null
}

/**
 * Returns true if the GIF is a 2-photo ping-pong cross-fade (e.g. 12 frames where
 * frame 0 = Start, frame 6 = Peak, and frame 3 is a baked ~50/50 blend of 0 & 6).
 */
function isBakedTwoPoseCrossfade(bitmaps: ImageBitmap[]): boolean {
  const n = bitmaps.length
  if (n < 8 || n % 2 !== 0) return false
  const half = n >> 1
  const qtr = half >> 1
  const p0 = sample32(bitmaps[0]!)
  const pMid = sample32(bitmaps[qtr]!)
  const pHalf = sample32(bitmaps[half]!)
  if (!p0 || !pMid || !pHalf) return false

  let blendErr = 0
  let diff0Half = 0
  const pixels = 32 * 32
  for (let i = 0; i < p0.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const a = p0[i + c]!
      const b = pHalf[i + c]!
      const m = pMid[i + c]!
      // Fit m against linear blend of a and b (best alpha check at mid ~ 0.5)
      const est = (a + b) * 0.5
      blendErr += Math.abs(m - est)
      diff0Half += Math.abs(a - b)
    }
  }
  const avgBlendErr = blendErr / (pixels * 3)
  const avgDiff = diff0Half / (pixels * 3)
  // Real movement frames deviate substantially from a 50/50 ghost fade
  return avgDiff > 3.5 && avgBlendErr < Math.max(5.5, avgDiff * 0.36)
}

export async function loadDecodedGif(url: string): Promise<DecodedGif | null> {
  if (!supportsImageDecoder()) return null
  const hit = cache.get(url)
  if (hit) {
    cache.delete(url)
    cache.set(url, hit)
    return hit
  }
  const pending = inflight.get(url)
  if (pending) return pending

  const job = (async (): Promise<DecodedGif | null> => {
    let decoder: ImageDecoderLike | null = null
    try {
      const res = await fetch(url, { mode: 'cors' })
      if (!res.ok) return null
      const buf = await res.arrayBuffer()
      const Ctor = (globalThis as unknown as { ImageDecoder: ImageDecoderCtor }).ImageDecoder
      decoder = new Ctor({ data: buf, type: 'image/gif' })
      await decoder.completed
      const track = decoder.tracks.selectedTrack
      const count = track?.frameCount ?? 0
      if (count < 2) return null

      const bytes = new Uint8Array(buf)
      const rawDurations: number[] = []
      for (let i = 0; i < bytes.length - 8; i++) {
        if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) {
          const delayCs = bytes[i + 4]! | (bytes[i + 5]! << 8)
          rawDurations.push(Math.max(20, delayCs * 10))
        }
      }

      const bitmaps: ImageBitmap[] = []
      for (let i = 0; i < count; i++) {
        const result = await decoder.decode({ frameIndex: i })
        const bmp = await createImageBitmap(result.image)
        result.image.close?.()
        bitmaps.push(bmp)
      }

      let decoded: DecodedGif
      if (isBakedTwoPoseCrossfade(bitmaps)) {
        const half = bitmaps.length >> 1
        const startBmp = bitmaps[0]!
        const peakBmp = bitmaps[half]!
        for (let i = 0; i < bitmaps.length; i++) {
          if (i !== 0 && i !== half) {
            try { bitmaps[i]!.close() } catch { /* ignore */ }
          }
        }
        decoded = { mode: 'keyframes', frames: [startBmp, peakBmp] }
      } else {
        const durationsMs = bitmaps.map((_, idx) => {
          const raw = rawDurations[idx] ?? 80
          // Smooth out harsh 1s dead freezes on multi-frame loops
          return raw >= 450 ? 220 : Math.min(180, Math.max(40, raw))
        })
        decoded = { mode: 'sequence', frames: bitmaps, durationsMs }
      }

      evictOldestIfNeeded()
      cache.set(url, decoded)
      return decoded
    } catch {
      return null
    } finally {
      try { decoder?.close() } catch { /* ignore */ }
      inflight.delete(url)
    }
  })()

  inflight.set(url, job)
  return job
}
