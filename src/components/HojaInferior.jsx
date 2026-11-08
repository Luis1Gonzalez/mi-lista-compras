import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

// Pila de hojas abiertas: Escape solo cierra la de arriba
const pila = []

// Hoja que sube desde abajo. Se monta abierta: el padre decide cuándo renderizarla.
export default function HojaInferior({ titulo, onCerrar, alta = false, children }) {
  const idTitulo = useId()
  const cerrarRef = useRef(onCerrar)
  cerrarRef.current = onCerrar

  useEffect(() => {
    const id = Symbol('hoja')
    pila.push(id)
    const overflowPrevio = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const alPulsar = (e) => {
      if (e.key === 'Escape' && pila.at(-1) === id) cerrarRef.current?.()
    }
    window.addEventListener('keydown', alPulsar)

    return () => {
      window.removeEventListener('keydown', alPulsar)
      pila.splice(pila.indexOf(id), 1)
      document.body.style.overflow = overflowPrevio
    }
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 animate-aparecer bg-black/30" onClick={onCerrar} aria-hidden="true" />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        className={`relative flex w-full max-w-lg animate-subir flex-col rounded-t-3xl bg-tarjeta pb-[env(safe-area-inset-bottom)] shadow-2xl ${
          alta ? 'h-[90dvh]' : 'max-h-[90dvh]'
        }`}
        // Al terminar de subir, el contenido empieza siempre arriba (un foco
        // durante la animación puede haberlo desplazado)
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.querySelector('[data-hoja-cuerpo]')?.scrollTo(0, 0)
        }}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-borde" aria-hidden="true" />
        <header className="flex shrink-0 items-center justify-between gap-2 px-4 pt-2 pb-3">
          <h2 id={idTitulo} className="truncate text-lg font-semibold">
            {titulo}
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-texto-sec"
            aria-label="Cerrar"
          >
            <X className="size-6" />
          </button>
        </header>
        <div data-hoja-cuerpo className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
          {children}
        </div>
      </section>
    </div>,
    document.body,
  )
}
