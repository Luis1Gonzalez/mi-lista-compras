import { formatoCantidad } from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import Puntico from './Puntico.jsx'

// El producto ya está pendiente en la lista: ¿sumar o fue un error?
export default function AvisoDuplicado({ existente, cantidadNueva, onSumar, onCancelar }) {
  const { producto, anadidoPor } = existente
  const total = existente.cantidad + cantidadNueva

  return (
    <HojaInferior titulo="Ya está en la lista" onCerrar={onCancelar}>
      <div className="flex items-start gap-3 rounded-2xl bg-fondo p-4">
        <Puntico miembro={anadidoPor} tamano="md" />
        <p className="text-sm">
          <strong>«{producto.nombre}»</strong> ya está en la lista (
          {formatoCantidad(existente.cantidad, producto.unidad)}, la añadió {anadidoPor?.nombre ?? 'un antiguo miembro'}
          ).
          {existente.nota && <span className="mt-1 block text-texto-sec">Nota: {existente.nota}</span>}
        </p>
      </div>

      <div className="mt-4 space-y-3">
        <button type="button" className="boton-principal" onClick={onSumar}>
          Sumar cantidad ({formatoCantidad(total, producto.unidad)} en total)
        </button>
        <button type="button" className="boton-secundario" onClick={onCancelar}>
          Fue un error
        </button>
      </div>
    </HojaInferior>
  )
}
