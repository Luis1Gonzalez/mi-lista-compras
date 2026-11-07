import { formatoCantidad } from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import Puntico from './Puntico.jsx'
import { Miniatura } from './FotoModal.jsx'

// El producto ya está pendiente en la lista: ¿sumar o fue un error?
export default function AvisoDuplicado({ existente, cantidadNueva, onSumar, onCancelar }) {
  const { producto, anadidoPor } = existente
  const total = existente.cantidad + cantidadNueva

  return (
    <HojaInferior titulo="Ya está en la lista" onCerrar={onCancelar}>
      <div className="flex items-start gap-3 rounded-2xl bg-fondo p-4">
        {producto.foto_path ? (
          <Miniatura path={producto.foto_path} nombre={producto.nombre} tamano="md" />
        ) : (
          <Puntico miembro={anadidoPor} tamano="md" />
        )}
        <div className="min-w-0 text-sm">
          <p>
            <strong>«{producto.nombre}»</strong> ya está en la lista (
            {formatoCantidad(existente.cantidad, producto.unidad)}, la añadió{' '}
            {anadidoPor?.nombre ?? 'un antiguo miembro'}).
          </p>
          {producto.foto_path && (
            <p className="mt-1.5 flex items-center gap-1.5 text-texto-sec">
              <Puntico miembro={anadidoPor} /> {anadidoPor?.nombre ?? 'Antiguo miembro'}
            </p>
          )}
          {existente.nota && <p className="mt-1 text-texto-sec">Nota: {existente.nota}</p>}
        </div>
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
