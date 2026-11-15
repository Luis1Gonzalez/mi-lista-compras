import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Beef, ImageOff, LoaderCircle, Package, X } from 'lucide-react'
import { useFotoUrl } from '../hooks/useCatalogo.js'
import { normalizar } from '../lib/formato.js'

// Foto a pantalla completa
export default function FotoModal({ path, titulo, onCerrar }) {
  const { data: url, isPending, isError } = useFotoUrl(path)

  useEffect(() => {
    const alPulsar = (e) => e.key === 'Escape' && onCerrar()
    const overflowPrevio = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', alPulsar)
    return () => {
      window.removeEventListener('keydown', alPulsar)
      document.body.style.overflow = overflowPrevio
    }
  }, [onCerrar])

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-70 flex animate-aparecer flex-col bg-black/90"
      onClick={onCerrar}
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <p className="truncate font-medium text-white">{titulo}</p>
        <button
          type="button"
          onClick={onCerrar}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-white"
          aria-label="Cerrar"
        >
          <X className="size-7" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        {isPending ? (
          <LoaderCircle className="size-8 animate-spin text-white/70" aria-label="Cargando" />
        ) : isError ? (
          <p className="flex items-center gap-2 text-white/70">
            <ImageOff className="size-5" /> No se ha podido cargar la foto
          </p>
        ) : (
          <img src={url} crossOrigin="anonymous" alt={titulo} className="max-h-full max-w-full rounded-xl object-contain" />
        )}
      </div>
    </div>,
    document.body,
  )
}

// Foto ancha (fichas y formularios). Al tocarla se abre a pantalla completa.
export function FotoGrande({ path, nombre, alto = 'h-52' }) {
  const { data: url } = useFotoUrl(path)
  const [abierta, setAbierta] = useState(false)
  if (!path) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className={`flex w-full items-center justify-center overflow-hidden rounded-2xl bg-fondo ${alto}`}
        aria-label={`Ver foto de ${nombre} en grande`}
      >
        {url ? (
          <img src={url} crossOrigin="anonymous" alt={nombre} className="size-full object-cover" />
        ) : (
          <LoaderCircle className="size-6 animate-spin text-texto-sec" aria-hidden="true" />
        )}
      </button>
      {abierta && <FotoModal path={path} titulo={nombre} onCerrar={() => setAbierta(false)} />}
    </>
  )
}

const TAMANOS = { sm: 'size-10 rounded-lg', md: 'size-14 rounded-xl', lg: 'size-24 rounded-xl' }

// Categorías de carne (y afines) usan un filete como dibujo cuando no hay foto
const esCategoriaCarne = (categoria) => /carn|pollo|aves|embutido/.test(normalizar(categoria))

// Miniatura con dibujo de relleno si no hay foto: un filete en las categorías
// de carne y una cajita en el resto (mismo tamaño, línea y gris)
export function Miniatura({ path, nombre, categoria, tamano = 'sm' }) {
  const { data: url } = useFotoUrl(path)
  const Relleno = esCategoriaCarne(categoria) ? Beef : Package
  return (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden bg-fondo ${TAMANOS[tamano]}`}>
      {url ? (
        <img src={url} crossOrigin="anonymous" alt={nombre} loading="lazy" className="size-full object-cover" />
      ) : (
        <Relleno className="size-5 text-borde" aria-hidden="true" />
      )}
    </span>
  )
}
