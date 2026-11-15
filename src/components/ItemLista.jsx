import { memo } from 'react'
import { Check } from 'lucide-react'
import { formatoCantidad } from '../lib/formato.js'
import Puntico from './Puntico.jsx'
import { Miniatura } from './FotoModal.jsx'
import LogoSupermercado from './LogoSupermercado.jsx'

function ItemLista({ item, onMarcar, onEditar, onFoto }) {
  const { producto, cogido } = item

  return (
    <li className={`flex items-center gap-1 pr-3 ${cogido ? 'text-texto-sec' : ''}`}>
      <button
        type="button"
        onClick={() => onMarcar(item)}
        aria-pressed={cogido}
        aria-label={cogido ? `Desmarcar ${producto.nombre}` : `Marcar ${producto.nombre} como cogido`}
        className="flex size-14 shrink-0 items-center justify-center"
      >
        <span
          className={`flex size-7 items-center justify-center rounded-full border-2 transition-colors ${
            cogido ? 'border-texto-sec bg-texto-sec text-white' : 'border-borde bg-tarjeta'
          }`}
        >
          {cogido && <Check className="size-4" strokeWidth={3} aria-hidden="true" />}
        </span>
      </button>

      <button type="button" onClick={() => onEditar(item)} className="min-w-0 flex-1 py-3 text-left">
        <span className="flex items-center gap-2">
          <span className={`truncate font-medium ${cogido ? 'line-through' : ''}`}>{producto.nombre}</span>
          {producto.estado === 'provisional' && (
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                cogido ? 'bg-borde text-texto-sec' : 'bg-lavanda text-lavanda-borde'
              }`}
            >
              nuevo
            </span>
          )}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-sm text-texto-sec">
          <LogoSupermercado supermercado={producto.supermercado} tamano="xs" ocultarCualquiera />
          <span className="truncate">
            {formatoCantidad(item.cantidad, producto.unidad)}
            {item.nota && <> · {item.nota}</>}
          </span>
        </span>
      </button>

      {producto.foto_path && (
        <button
          type="button"
          onClick={() => onFoto(item)}
          aria-label={`Ver foto de ${producto.nombre}`}
          className="mr-2 shrink-0"
        >
          <span className={cogido ? 'opacity-50 grayscale' : ''}>
            <Miniatura path={producto.foto_path} nombre={producto.nombre} />
          </span>
        </button>
      )}

      <span className={cogido ? 'opacity-50' : ''}>
        <Puntico miembro={item.anadidoPor} />
      </span>
    </li>
  )
}

export default memo(ItemLista)
