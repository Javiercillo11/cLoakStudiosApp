import { useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { LogoSymbol } from './brand/LogoSymbol'

/** Duración de la carga "ficticia" (la app arranca en milisegundos; es para dar sensación de carga) */
const DURATION = 1400
const REDUCED = 300

/**
 * Pantalla de arranque: el logo tal cual (símbolo y nombre) y una línea de progreso debajo, como la portada de la web,
 * sobre el fondo oscuro de la app.
 * El progreso avanza en tramos irregulares (como una carga real) y solo llega al final cuando la sesión está lista.
 */
export function Splash() {
  const { loading } = useAuth()
  const [progress, setProgress] = useState(0)
  const [phase, setPhase] = useState<'loading' | 'leaving' | 'gone'>('loading')

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const total = reduced ? REDUCED : DURATION
    const start = performance.now()
    // Tramos: avanza rápido, se detiene un poco en ~45 % y ~80 % y termina
    const stops = [0, 0.18, 0.45, 0.47, 0.72, 0.8, 0.82, 1]
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / total)
      const i = Math.min(stops.length - 2, Math.floor(t * (stops.length - 1)))
      const local = t * (stops.length - 1) - i
      const eased = 1 - Math.pow(1 - local, 3)
      setProgress(stops[i] + (stops[i + 1] - stops[i]) * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // Se va cuando la barra está completa y la sesión resuelta
  useEffect(() => {
    if (phase !== 'loading' || progress < 1 || loading) return
    const t = setTimeout(() => setPhase('leaving'), 180)
    return () => clearTimeout(t)
  }, [progress, loading, phase])

  useEffect(() => {
    if (phase !== 'leaving') return
    const t = setTimeout(() => setPhase('gone'), 450)
    return () => clearTimeout(t)
  }, [phase])

  if (phase === 'gone') return null
  // Mientras la sesión no esté lista, la barra no pasa del 92 %
  const shown = loading ? Math.min(progress, 0.92) : progress

  return (
    <div className={`splash ${phase === 'leaving' ? 'splash-leave' : ''}`} role="status" aria-live="polite">
      {/* Igual que la portada de la web: símbolo y nombre en una línea, y debajo la barra fina */}
      <div className="splash-brand" aria-hidden="true">
        <LogoSymbol size={56} className="splash-logo" />
        <p className="splash-name">cLoak <span>Studios</span></p>
      </div>
      <div className="splash-bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${Math.max(0.04, shown)})` }} />
      </div>
      <span className="sr-only">Cargando la aplicación, {Math.round(shown * 100)} %</span>
    </div>
  )
}
