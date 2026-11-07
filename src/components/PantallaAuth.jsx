import { useId, useState } from 'react'
import { Eye, EyeOff, LoaderCircle, ShoppingBag } from 'lucide-react'

// Piezas compartidas por Login, Registro y Restablecer.

export default function PantallaAuth({ titulo, subtitulo, children }) {
  return (
    <main className="flex min-h-dvh flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex size-16 items-center justify-center rounded-2xl border border-borde bg-tarjeta shadow-sm">
            <ShoppingBag className="size-8 text-texto" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
          {subtitulo && <p className="mt-1.5 text-sm text-texto-sec">{subtitulo}</p>}
        </div>
        <div className="rounded-2xl border border-borde bg-tarjeta p-5 shadow-sm">{children}</div>
      </div>
    </main>
  )
}

export function Campo({ etiqueta, ayuda, ...props }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="etiqueta">
        {etiqueta}
      </label>
      <input id={id} className="campo" {...props} />
      {ayuda && <p className="mt-1.5 text-xs text-texto-sec">{ayuda}</p>}
    </div>
  )
}

export function CampoPassword({ etiqueta = 'Contraseña', ayuda, ...props }) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  return (
    <div>
      <label htmlFor={id} className="etiqueta">
        {etiqueta}
      </label>
      <div className="relative">
        <input id={id} type={visible ? 'text' : 'password'} className="campo pr-12" {...props} />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-texto-sec"
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        >
          {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
        </button>
      </div>
      {ayuda && <p className="mt-1.5 text-xs text-texto-sec">{ayuda}</p>}
    </div>
  )
}

export function BotonEnviar({ cargando, children, ...props }) {
  return (
    <button type="submit" className="boton-principal" disabled={cargando} {...props}>
      {cargando && <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

export function Mensaje({ tipo = 'error', children }) {
  if (!children) return null
  const estilos =
    tipo === 'error'
      ? 'border-rosa bg-rosa/40 text-rosa-borde'
      : 'border-menta bg-menta/40 text-menta-borde'
  return (
    <p role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${estilos}`}>
      {children}
    </p>
  )
}
