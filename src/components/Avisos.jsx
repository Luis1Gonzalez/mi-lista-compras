import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { suscribirAvisos } from '../lib/avisos.js'

const DURACION = 4500

// Pinta arriba los avisos lanzados con avisar() (abajo taparían el botón +)
export default function Avisos() {
  const [avisos, setAvisos] = useState([])

  useEffect(
    () =>
      suscribirAvisos((aviso) => {
        setAvisos((actuales) => [...actuales.slice(-2), aviso])
        setTimeout(() => setAvisos((actuales) => actuales.filter((a) => a.id !== aviso.id)), DURACION)
      }),
    [],
  )

  if (avisos.length === 0) return null

  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 z-60 flex flex-col items-center gap-2 px-4"
      style={{ top: 'calc(env(safe-area-inset-top) + 0.75rem)' }}
      aria-live="polite"
    >
      {avisos.map((a) => (
        <p
          key={a.id}
          role={a.tipo === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto w-full max-w-md animate-aparecer rounded-xl px-4 py-3 text-sm shadow-lg ${
            a.tipo === 'error' ? 'bg-rosa-borde text-white' : 'bg-texto text-white'
          }`}
        >
          {a.texto}
        </p>
      ))}
    </div>,
    document.body,
  )
}
