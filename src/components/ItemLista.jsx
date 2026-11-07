import { memo } from 'react'
import { Check } from 'lucide-react'
import { formatoCantidad } from '../lib/formato.js'
import Puntico from './Puntico.jsx'

// La miniatura de la foto (y FotoModal) llega en la fase 6.
function ItemLista({ item, onMarcar, onEditar }) {
  const { producto, cogido } = item

  return (
    <li className={`flex items-center gap-1 pr-3 transition-opacity ${cogido ? 'opacity-50' : ''}`}>
      <button
        type="button"
        onClick={() => onMarcar(item)}
        aria-pressed={cogido}
        aria-label={cogido ? `Desmarcar ${producto.nombre}` : `Marcar ${producto.nombre} como cogido`}
        className="flex size-14 shrink-0 items-center justify-center"
      >
        <span
          className={`flex size-7 items-center justify-center rounded-full border-2 transition-colors ${
            cogido ? 'border-cogido-borde bg-cogido text-cogido-borde' : 'border-borde bg-tarjeta'
          }`}
        >
          {cogido && <Check className="size-4" strokeWidth={3} aria-hidden="true" />}
        </span>
      </button>

      <button type="button" onClick={() => onEditar(item)} className="min-w-0 flex-1 py-3 text-left">
        <span className="flex items-center gap-2">
          <span className={`truncate font-medium ${cogido ? 'line-through' : ''}`}>{producto.nombre}</span>
          {producto.estado === 'provisional' && (
            <span className="shrink-0 rounded-full bg-lavanda px-1.5 py-0.5 text-[10px] font-semibold text-lavanda-borde uppercase">
              nuevo
            </span>
          )}
        </span>
        <span className="block truncate text-sm text-texto-sec">
          {formatoCantidad(item.cantidad, producto.unidad)}
          {item.nota && <> · {item.nota}</>}
        </span>
      </button>

      <Puntico miembro={item.anadidoPor} />
    </li>
  )
}

export default memo(ItemLista)
