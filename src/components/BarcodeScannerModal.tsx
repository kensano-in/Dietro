import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { parseFood } from '../lib/ai.ts'
import { compressImage } from '../lib/image.ts'
import { lookupBarcode } from '../lib/barcode.ts'
import { db, type BarcodeFood } from '../lib/db.ts'
import { zeroMacros } from '../lib/nutrition.ts'
import { NumberInput, useBodyScrollLock, useEscapeKey, useFocusRestore } from './ui.tsx'

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type DetectorCtor = new (o: { formats: string[] }) => Detector
const FIELDS = [['calories', 'kcal'], ['proteinG', 'Protein g'], ['carbsG', 'Carbs g'], ['fatG', 'Fat g']] as const

export function BarcodeScannerModal({ onFound, onClose }: { onFound: (f: BarcodeFood) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const track = useRef<MediaStreamTrack | null>(null)
  const [code, setCode] = useState('')
  useBodyScrollLock()
  useEscapeKey(onClose)
  useFocusRestore()
  const [missing, setMissing] = useState('')
  const [status, setStatus] = useState('Point the camera at the barcode')
  const [torch, setTorch] = useState(false)
  const [name, setName] = useState('')
  const [per100, setPer100] = useState(zeroMacros())
  const alive = useRef(true)
  const busy = useRef(false)

  async function find(value: string) {
    if (busy.current || !/^\d{8,14}$/.test(value)) return
    busy.current = true
    setStatus(`Looking up ${value}…`)
    const food = await lookupBarcode(value)
    busy.current = false
    if (!alive.current) return
    if (food) return onFound(food)
    setMissing(value)
    setStatus(`${value} not found (or you’re offline). Enter the label’s per-100 g values once and it’s saved.`)
  }

  useEffect(() => {
    alive.current = true
    if (missing) return () => { alive.current = false }
    let stream: MediaStream | undefined
    let timer = 0
    let stopReader: (() => void) | undefined
    void (async () => {
      const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!alive.current || !video.current) return stream.getTracks().forEach((t) => t.stop())
        track.current = stream.getVideoTracks()[0] ?? null
        if (!Ctor) {
          const { BrowserMultiFormatOneDReader } = await import('@zxing/browser')
          const controls = await new BrowserMultiFormatOneDReader().decodeFromStream(stream, video.current, (r) => { if (r) void find(r.getText()) })
          stopReader = () => controls.stop()
          if (!alive.current) stopReader()
          return
        }
        video.current.srcObject = stream
        await video.current.play()
        const detector = new Ctor({ formats: ['ean_13', 'ean_8', 'upc_a'] })
        const tick = async () => {
          const hit = video.current && (await detector.detect(video.current).catch(() => []))[0]
          if (hit) await find(hit.rawValue)
          if (alive.current) timer = window.setTimeout(() => void tick(), 300)
        }
        void tick()
      } catch {
        setStatus('Camera unavailable. Type the number below.')
      }
    })()
    return () => {
      alive.current = false
      window.clearTimeout(timer)
      stopReader?.()
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [missing]) // eslint-disable-line react-hooks/exhaustive-deps

  async function readLabel(file: File | undefined) {
    if (!file) return
    setStatus('Reading label…')
    try {
      const ai = (await db.settings.get('main'))!.ai
      const item = (await parseFood({ mode: 'label_ocr', input: await compressImage(file), mealType: 'snacks', ai })).items[0]
      if (!item || !(item.gramsEstimate > 0)) throw new Error('unreadable')
      const k = 100 / item.gramsEstimate
      if (!alive.current) return
      setName((n) => n || item.name)
      setPer100({ calories: item.calories * k, proteinG: item.proteinG * k, carbsG: item.carbsG * k, fatG: item.fatG * k, fiberG: item.fiberG * k })
      setStatus('Check these per-100 g values against the packet, then save.')
    } catch {
      if (alive.current) setStatus('Couldn’t read the label. Try a sharper photo or type the values.')
    }
  }

  function saveManual() {
    const food = { code: missing, name: name.trim(), per100 }
    void db.barcodes.put(food).then(() => onFound(food))
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Scan barcode" className="fixed inset-0 z-[60] overflow-y-auto bg-black p-4">
      <div className="mx-auto max-w-md space-y-3">
        <div className="flex items-center">
          <h2 className="flex-1 text-lg font-bold">Scan barcode</h2>
          <button type="button" className="icon-btn" aria-label="Close scanner" onClick={() => { alive.current = false; onClose() }}><X /></button>
        </div>
        <p role="status" className="text-sm text-zinc-400">{status}</p>
        {!missing ? (
          <>
            <video ref={video} muted playsInline className="aspect-[4/3] w-full rounded-2xl border-2 border-[var(--color-cta-bg)] bg-card object-cover" />
            <button type="button" className="btn btn-ghost w-full" onClick={() => {
              void track.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch)).catch(() => setStatus('Torch isn’t available.'))
            }}>Torch {torch ? 'off' : 'on'}</button>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void find(code) }}>
              <input className="field" inputMode="numeric" aria-label="Barcode number" placeholder="Or type the number" value={code} onChange={(e) => setCode(e.target.value.trim())} />
              <button type="submit" className="btn btn-primary">Find</button>
            </form>
          </>
        ) : (
          <>
            <label className="btn btn-ghost w-full cursor-pointer">Scan nutrition label
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void readLabel(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            <input className="field" maxLength={120} aria-label="Product name" placeholder="Product name" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              {FIELDS.map(([k, label]) => (
                <label key={k} className="text-xs text-zinc-400">{label}
                  <NumberInput label={label} value={per100[k]} onChange={(n) => setPer100((m) => ({ ...m, [k]: Math.min(900, Math.max(0, n)) }))} />
                </label>
              ))}
            </div>
            <button type="button" className="btn btn-primary w-full" disabled={!name.trim()} onClick={saveManual}>Save packet</button>
          </>
        )}
      </div>
    </div>
  )
}
