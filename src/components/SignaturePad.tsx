import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

export interface SignaturePadHandle {
  clear: () => void
  /** PNG con fondo transparente recortado a la firma; null si está vacío */
  toBlob: () => Promise<Blob | null>
}

const INK = '#18181B'

/**
 * Recuadro para firmar con el dedo, el ratón o un lápiz (Pointer Events).
 * Se dibuja en tinta oscura sobre fondo claro, como un papel; se exporta en PNG transparente.
 */
export const SignaturePad = forwardRef<SignaturePadHandle, { onChange?: (empty: boolean) => void; label: string }>(
  function SignaturePad({ onChange, label }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const drawing = useRef(false)
    const last = useRef<{ x: number; y: number } | null>(null)
    const empty = useRef(true)
    const onChangeRef = useRef(onChange)
    onChangeRef.current = onChange

    // Ajusta la resolución del lienzo a la pantalla (nítido en móviles con densidad alta)
    useEffect(() => {
      const c = canvasRef.current!
      const fit = () => {
        const r = c.getBoundingClientRect()
        const dpr = Math.max(1, window.devicePixelRatio || 1)
        const prev = empty.current ? null : c.toDataURL()
        c.width = Math.round(r.width * dpr)
        c.height = Math.round(r.height * dpr)
        const ctx = c.getContext('2d')!
        ctx.scale(dpr, dpr)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.strokeStyle = INK
        ctx.fillStyle = INK
        if (prev) {
          const img = new Image()
          img.onload = () => ctx.drawImage(img, 0, 0, r.width, r.height)
          img.src = prev
        }
      }
      fit()
      const ro = new ResizeObserver(fit)
      ro.observe(c)
      return () => ro.disconnect()
    }, [])

    const point = (e: React.PointerEvent) => {
      const r = canvasRef.current!.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    // El grosor varía un poco con la presión (lápiz) para que parezca tinta
    const width = (e: React.PointerEvent) => (e.pointerType === 'pen' && e.pressure > 0 ? 1.2 + e.pressure * 2.4 : 2.4)

    const down = (e: React.PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return
      e.preventDefault()
      canvasRef.current!.setPointerCapture(e.pointerId)
      drawing.current = true
      const p = point(e)
      last.current = p
      const ctx = canvasRef.current!.getContext('2d')!
      ctx.beginPath()
      ctx.arc(p.x, p.y, width(e) / 2, 0, Math.PI * 2)
      ctx.fill()
      if (empty.current) { empty.current = false; onChangeRef.current?.(false) }
    }
    const move = (e: React.PointerEvent) => {
      if (!drawing.current || !last.current) return
      const ctx = canvasRef.current!.getContext('2d')!
      // Eventos agrupados: trazo más suave cuando el dedo va rápido
      const events = 'getCoalescedEvents' in e.nativeEvent ? e.nativeEvent.getCoalescedEvents() : []
      const pts = events.length ? events.map((ev) => {
        const r = canvasRef.current!.getBoundingClientRect()
        return { x: ev.clientX - r.left, y: ev.clientY - r.top }
      }) : [point(e)]
      ctx.lineWidth = width(e)
      for (const p of pts) {
        const prev = last.current!
        const mid = { x: (prev.x + p.x) / 2, y: (prev.y + p.y) / 2 }
        ctx.beginPath()
        ctx.moveTo(prev.x, prev.y)
        ctx.quadraticCurveTo(prev.x, prev.y, mid.x, mid.y)
        ctx.lineTo(p.x, p.y)
        ctx.stroke()
        last.current = p
      }
    }
    const up = () => { drawing.current = false; last.current = null }

    useImperativeHandle(ref, () => ({
      clear() {
        const c = canvasRef.current!
        c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
        if (!empty.current) { empty.current = true; onChangeRef.current?.(true) }
      },
      async toBlob() {
        if (empty.current) return null
        const c = canvasRef.current!
        // Recorta a la zona firmada con un pequeño margen
        const ctx = c.getContext('2d')!
        const { data, width: w, height: h } = ctx.getImageData(0, 0, c.width, c.height)
        let minX = w, minY = h, maxX = -1, maxY = -1
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > 0) {
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
          }
        }
        if (maxX < 0) return null
        const pad = Math.round(8 * (window.devicePixelRatio || 1))
        minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad)
        maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad)
        const out = document.createElement('canvas')
        out.width = maxX - minX + 1
        out.height = maxY - minY + 1
        out.getContext('2d')!.drawImage(c, minX, minY, out.width, out.height, 0, 0, out.width, out.height)
        return new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'))
      },
    }))

    return (
      <div className="relative overflow-hidden rounded-control border border-white/10 bg-[#F4F4F5]">
        <canvas ref={canvasRef} role="img" aria-label={label}
          className="block h-44 w-full cursor-crosshair touch-none select-none sm:h-48"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
        {/* Línea de firma */}
        <div className="pointer-events-none absolute inset-x-6 bottom-9 border-b border-dashed border-[#A1A1AA]" aria-hidden />
        <span className="pointer-events-none absolute bottom-3 left-6 font-mono text-[10px] uppercase tracking-[0.18em] text-[#71717A]" aria-hidden>
          Firma aquí
        </span>
      </div>
    )
  },
)
