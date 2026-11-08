import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Cropper from 'react-easy-crop'
// CSS como archivo: la CSP no permite que la librería inyecte <style> en línea
import 'react-easy-crop/react-easy-crop.css'
import { LoaderCircle, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react'
import { recortarImagen } from '../lib/imagenes.js'
import { mensajeError } from '../lib/avisos.js'

// Editor a pantalla completa: recortar (cuadrado, como las miniaturas) y girar.
// onConfirmar recibe la foto ya recortada (File JPEG, sin comprimir todavía).
export default function EditorFoto({ src, onCancelar, onConfirmar }) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [rotacion, setRotacion] = useState(0)
  const [area, setArea] = useState(null)
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const alPulsar = (e) => e.key === 'Escape' && onCancelar()
    const overflowPrevio = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', alPulsar)
    return () => {
      window.removeEventListener('keydown', alPulsar)
      document.body.style.overflow = overflowPrevio
    }
  }, [onCancelar])

  async function confirmar() {
    if (!area || trabajando) return
    setTrabajando(true)
    setError('')
    try {
      onConfirmar(await recortarImagen(src, area, rotacion))
    } catch (err) {
      setError(mensajeError(err))
      setTrabajando(false)
    }
  }

  const girar = (grados) => setRotacion((r) => (r + grados + 360) % 360)

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Editar foto" className="fixed inset-0 z-70 flex flex-col bg-black">
      <header className="flex items-center justify-between gap-2 px-2 pt-[calc(env(safe-area-inset-top)+0.25rem)] pb-1 text-white">
        <button type="button" onClick={onCancelar} className="min-h-11 px-3 text-base">
          Cancelar
        </button>
        <p className="font-medium">Editar foto</p>
        <button
          type="button"
          onClick={confirmar}
          disabled={!area || trabajando}
          className="flex min-h-11 items-center gap-1.5 px-3 text-base font-semibold text-menta disabled:opacity-50"
        >
          {trabajando && <LoaderCircle className="size-4 animate-spin" />}
          Usar foto
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <Cropper
          image={src}
          crop={crop}
          zoom={zoom}
          rotation={rotacion}
          aspect={1}
          minZoom={1}
          maxZoom={4}
          objectFit="contain"
          showGrid
          disableAutomaticStylesInjection
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={(_, pixeles) => setArea(pixeles)}
        />
      </div>

      <div className="space-y-3 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] text-white">
        {error && <p className="text-center text-sm text-rosa">{error}</p>}
        <p className="text-center text-xs text-white/60">Arrastra para encuadrar y pellizca para acercar</p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => girar(-90)}
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/10"
            aria-label="Girar a la izquierda"
          >
            <RotateCcw className="size-5" />
          </button>
          <ZoomOut className="size-4 shrink-0 text-white/60" aria-hidden="true" />
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="min-w-0 flex-1 accent-menta"
            aria-label="Zoom"
          />
          <ZoomIn className="size-4 shrink-0 text-white/60" aria-hidden="true" />
          <button
            type="button"
            onClick={() => girar(90)}
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/10"
            aria-label="Girar a la derecha"
          >
            <RotateCw className="size-5" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
