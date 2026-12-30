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

export default function SignPanel({ id, hash }: { id: string; hash: string }) {
  const router = useRouter()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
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
    if (!ctx || pending) return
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

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!hasInk) {
      setError('Please draw your signature.')
      return
    }
    setError('')
    const signature = canvasRef.current!.toDataURL('image/png')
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
        <div className="flex justify-between items-center mb-2">
          <span id="signature-label" className="text-sm text-gray-300">Draw your signature</span>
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
          className="w-full aspect-[10/3] bg-white rounded-md touch-none cursor-crosshair"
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
