'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { markViewed, signDocument } from '@/app/portal/documents/actions'
import { CONSENT_TEXT } from '@/lib/documents'

/** Records the first time the client opens the document. */
export function ViewTracker({ id }: { id: string }) {
  useEffect(() => {
    void markViewed(id)
  }, [id])
  return null
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
/** Kept below the server's limit in signDocument. */
const MAX_DATA_URL_LENGTH = 390_000

/** PNG of the canvas; detailed photos are scaled down so they fit the server's limit. */
function exportSignature(canvas: HTMLCanvasElement) {
  const full = canvas.toDataURL('image/png')
  if (full.length <= MAX_DATA_URL_LENGTH) return full
  const small = document.createElement('canvas')
  small.width = canvas.width / 2
  small.height = canvas.height / 2
  small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height)
  return small.toDataURL('image/png')
}

export default function SignPanel({ id, hash }: { id: string; hash: string }) {
  const router = useRouter()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [mode, setMode] = useState<'draw' | 'upload'>('draw')
  const [hasInk, setHasInk] = useState(false)
  const [name, setName] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  // The canvas has a fixed internal size; pointer positions are scaled to it,
  // so resizing or rotating the screen never clears the signature.
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget
    const r = c.getBoundingClientRect()
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height] as const
  }

  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = e.currentTarget.getContext('2d')
    if (!ctx || pending || mode !== 'draw') return
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#111827'
    ctx.beginPath()
    ctx.moveTo(...point(e))
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const ctx = e.currentTarget.getContext('2d')
    if (!drawing.current || !ctx) return
    ctx.lineTo(...point(e))
    ctx.stroke()
    setHasInk(true)
  }

  function clear() {
    const c = canvasRef.current
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height)
    setHasInk(false)
  }

  function switchMode(next: 'draw' | 'upload') {
    if (next === mode) return
    clear()
    setError('')
    setMode(next)
  }

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // lets the same file be chosen again
    if (!file) return
    clear()
    setError('')
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('That image is too large. Please choose one under 10 MB.')
      return
    }
    try {
      const image = await createImageBitmap(file)
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const scale = Math.min(canvas.width / image.width, canvas.height / image.height)
      const w = image.width * scale
      const h = image.height * scale
      ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h)
      image.close()
      setHasInk(true)
    } catch {
      setError('That file could not be opened. Please choose a PNG or JPG image.')
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!hasInk) {
      setError(mode === 'draw' ? 'Please draw your signature.' : 'Please upload an image of your signature.')
      return
    }
    setError('')
    const signature = exportSignature(canvasRef.current!)
    startTransition(async () => {
      try {
        const result = await signDocument({ id, name, signature, agreed, hash })
        if (result.error) setError(result.error)
        else router.refresh()
      } catch {
        setError('Something went wrong. Check your connection and refresh the page to see if it was signed.')
      }
    })
  }

  return (
    <form id="sign" onSubmit={submit} className="no-print bg-[#1c1b1b] mt-6 p-6 sm:p-8 rounded-2xl space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Sign this document</h2>
        <p className="text-sm text-gray-400 mt-1">Read the full document above before you sign.</p>
      </div>

      <div>
        <label htmlFor="signer-name" className="block text-sm text-gray-300 mb-2">Full name</label>
        <input
          id="signer-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          className="w-full bg-[#0e0e0e] border border-white/15 rounded-md px-3 py-2.5 text-white"
        />
      </div>

      <div>
        <p className="text-sm text-gray-300 mb-2">Signature</p>
        <div role="group" aria-label="How to add your signature" className="flex gap-2 mb-4">
          {(['draw', 'upload'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              disabled={pending}
              onClick={() => switchMode(m)}
              className={`px-4 py-2 text-sm font-medium rounded-md border ${
                mode === m
                  ? 'border-[#fa5c1b] bg-[#fa5c1b]/10 text-white'
                  : 'border-white/15 text-gray-400 hover:text-white'
              }`}
            >
              {m === 'draw' ? 'Draw' : 'Upload image'}
            </button>
          ))}
        </div>
        {mode === 'upload' && (
          <div className="mb-4">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Signature image"
              disabled={pending}
              onChange={upload}
              className="block w-full text-sm text-transparent file:mr-4 file:px-4 file:py-2 file:rounded-md file:border-0 file:bg-white/10 file:text-white file:font-medium file:cursor-pointer"
            />
            <p className="text-xs text-gray-500 mt-2">PNG or JPG. A clear photo of your signature on white paper works best.</p>
          </div>
        )}
        <div className="flex justify-between items-center mb-2">
          <span id="signature-label" className="text-sm text-gray-300">
            {mode === 'draw' ? 'Draw your signature below' : 'Preview'}
          </span>
          <button type="button" onClick={clear} disabled={pending} className="text-sm text-gray-400 hover:text-white px-2 py-1">
            Clear
          </button>
        </div>
        <canvas
          ref={canvasRef}
          width={1000}
          height={300}
          role="img"
          aria-labelledby="signature-label"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
          className={`w-full aspect-[10/3] bg-white rounded-md ${mode === 'draw' ? 'touch-none cursor-crosshair' : ''}`}
        />
      </div>

      <label className="flex items-start gap-3 text-sm text-gray-300 cursor-pointer">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          required
          className="mt-1 size-4 accent-[#fa5c1b] flex-shrink-0"
        />
        {CONSENT_TEXT}
      </label>

      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full sm:w-auto bg-[#fa5c1b] hover:bg-orange-500 text-[#1a0800] font-semibold px-6 py-3 rounded-md disabled:opacity-60"
      >
        {pending ? 'Signing…' : 'Sign document'}
      </button>
      <p className="text-xs text-gray-500">
        We record your name, account email, the time, your IP address and your device with the signature.
      </p>
    </form>
  )
}
