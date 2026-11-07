import { memo } from 'react'
import { Check } from 'lucide-react'
import { formatoCantidad } from '../lib/formato.js'
import Puntico from './Puntico.jsx'
import { Miniatura } from './FotoModal.jsx'

function ItemLista({ item, onMarcar, onEditar, onFoto }) {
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

      {producto.foto_path && (
        <button
          type="button"
          onClick={() => onFoto(item)}
          aria-label={`Ver foto de ${producto.nombre}`}
          className="mr-2 shrink-0"
        >
          <Miniatura path={producto.foto_path} nombre={producto.nombre} />
        </button>
      )}

      <Puntico miembro={item.anadidoPor} />
    </li>
  )
}

export default memo(ItemLista)
