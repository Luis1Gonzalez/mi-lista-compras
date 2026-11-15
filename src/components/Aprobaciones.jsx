import { useMemo, useState } from 'react'
import { ArrowRight, Check, CheckCheck, LoaderCircle, Pencil, X } from 'lucide-react'
import { useMiembros } from '../hooks/useAuth.js'
import { useCategorias, useProductos } from '../hooks/useCatalogo.js'
import { useListaActual } from '../hooks/useListaActual.js'
import {
  useAprobarProducto,
  useAprobarSugerencia,
  useDescartarProvisional,
  useProvisionales,
  useRechazarSugerencia,
  useSugerenciasPendientes,
} from '../hooks/useSugerencias.js'
import { avisar, mensajeError } from '../lib/avisos.js'
import { formatoCantidad, formatoEuros, haceCuanto } from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import FormProducto from './FormProducto.jsx'
import FotoModal, { Miniatura } from './FotoModal.jsx'
import Puntico from './Puntico.jsx'

export default function Aprobaciones() {
  const { data: provisionales, isPending: cargandoProv } = useProvisionales()
  const { data: sugerencias, isPending: cargandoSug, error, refetch } = useSugerenciasPendientes()
  const { data: productos = [] } = useProductos()
  const { data: categorias = [] } = useCategorias()
  const { data: miembros = [] } = useMiembros()
  const { datos } = useListaActual()

  const [revisando, setRevisando] = useState(null)
  const [descartando, setDescartando] = useState(null)
  const [foto, setFoto] = useState(null)

  const productoPorId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos])
  const miembroPorId = useMemo(() => new Map(miembros.map((m) => [m.user_id, m])), [miembros])
  const nombreCategoria = useMemo(() => new Map(categorias.map((c) => [c.id, c.nombre])), [categorias])

  // Sugerencias de productos que ya no están en caché se omiten (se refrescan solas)
  const sugerenciasVisibles = (sugerencias ?? []).filter((s) => productoPorId.has(s.product_id))
  const verFoto = (path, titulo) => setFoto({ path, titulo })

  if (cargandoProv || cargandoSug) {
    return (
      <main className="flex justify-center p-4 py-24">
        <LoaderCircle className="size-8 animate-spin text-texto-sec" aria-label="Cargando" />
      </main>
    )
  }

  const nada = provisionales.length === 0 && sugerenciasVisibles.length === 0

  return (
    <main className="space-y-6 p-4">
      <h1 className="text-2xl font-semibold tracking-tight">Aprobaciones</h1>

      {error && (
        <div className="rounded-2xl border border-borde bg-tarjeta p-4 text-center text-sm text-texto-sec">
          No se han podido cargar las sugerencias.
          <button type="button" className="boton-secundario mt-3" onClick={() => refetch()}>
            Reintentar
          </button>
        </div>
      )}

      {nada && !error && (
        <div className="flex flex-col items-center py-16 text-center">
          <CheckCheck className="size-12 text-menta-borde" strokeWidth={1.5} aria-hidden="true" />
          <p className="mt-3 font-medium">Todo al día</p>
          <p className="mt-1 text-sm text-texto-sec">No hay productos nuevos ni sugerencias pendientes.</p>
        </div>
      )}

      {provisionales.length > 0 && (
        <section aria-labelledby="titulo-provisionales" className="space-y-2">
          <h2 id="titulo-provisionales" className="px-1 text-xs font-semibold tracking-wide text-texto-sec uppercase">
            Productos nuevos · {provisionales.length}
          </h2>
          <ul className="space-y-2">
            {provisionales.map((p) => (
              <TarjetaProvisional
                key={p.id}
                producto={p}
                categoria={nombreCategoria.get(p.category_id)}
                autor={miembroPorId.get(p.creado_por)}
                enLista={datos?.pendientePorProducto.get(p.id)}
                onRevisar={() => setRevisando(p)}
                onDescartar={() => setDescartando(p)}
                onFoto={() => verFoto(p.foto_path, p.nombre)}
              />
            ))}
          </ul>
        </section>
      )}

      {sugerenciasVisibles.length > 0 && (
        <section aria-labelledby="titulo-sugerencias" className="space-y-2">
          <h2 id="titulo-sugerencias" className="px-1 text-xs font-semibold tracking-wide text-texto-sec uppercase">
            Sugerencias · {sugerenciasVisibles.length}
          </h2>
          <ul className="space-y-2">
            {sugerenciasVisibles.map((s) => (
              <TarjetaSugerencia
                key={s.id}
                sugerencia={s}
                producto={productoPorId.get(s.product_id)}
                autor={miembroPorId.get(s.sugerido_por)}
                onFoto={verFoto}
              />
            ))}
          </ul>
        </section>
      )}

      {revisando && <FormProducto producto={revisando} aprobar onCerrar={() => setRevisando(null)} />}
      {descartando && <ConfirmarDescartar producto={descartando} onCerrar={() => setDescartando(null)} />}
      {foto && <FotoModal path={foto.path} titulo={foto.titulo} onCerrar={() => setFoto(null)} />}
    </main>
  )
}

// ---------------------------------------------------------------------
// Provisionales
// ---------------------------------------------------------------------
function TarjetaProvisional({ producto, categoria, autor, enLista, onRevisar, onDescartar, onFoto }) {
  const aprobar = useAprobarProducto()

  return (
    <li className="rounded-2xl border border-borde bg-tarjeta p-3">
      <div className="flex items-start gap-3">
        {producto.foto_path ? (
          <button type="button" onClick={onFoto} aria-label={`Ver foto de ${producto.nombre}`}>
            <Miniatura path={producto.foto_path} nombre={producto.nombre} categoria={categoria} tamano="md" />
          </button>
        ) : (
          <Miniatura nombre={producto.nombre} categoria={categoria} tamano="md" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{producto.nombre}</p>
          <p className="truncate text-sm text-texto-sec">
            <span className="capitalize">{categoria}</span> ·{' '}
            {producto.precio != null ? `${formatoEuros(producto.precio)}/${producto.unidad}` : `sin precio · ${producto.unidad}`}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-texto-sec">
            <Puntico miembro={autor} />
            <span className="truncate">
              {autor?.nombre ?? 'Antiguo miembro'} · {haceCuanto(producto.updated_at)}
              {enLista && ` · en la lista: ${formatoCantidad(enLista.cantidad, producto.unidad)}`}
            </span>
          </p>
        </div>
      </div>

      {aprobar.error && <p className="mt-2 text-sm text-rosa-borde">{mensajeError(aprobar.error)}</p>}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <button type="button" onClick={onDescartar} className="boton-secundario min-h-11 text-sm text-rosa-borde">
          <X className="size-4" /> Descartar
        </button>
        <button type="button" onClick={onRevisar} className="boton-secundario min-h-11 text-sm">
          <Pencil className="size-4" /> Revisar
        </button>
        <button
          type="button"
          disabled={aprobar.isPending}
          onClick={() =>
            aprobar.mutate({ producto }, { onSuccess: () => avisar(`«${producto.nombre}» aprobado`) })
          }
          className="boton-principal min-h-11 bg-menta-borde text-sm"
        >
          {aprobar.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
          Aprobar
        </button>
      </div>
    </li>
  )
}

function ConfirmarDescartar({ producto, onCerrar }) {
  const descartar = useDescartarProvisional()

  return (
    <HojaInferior titulo="¿Descartar producto?" onCerrar={onCerrar}>
      <p className="text-sm text-texto-sec">
        «{producto.nombre}» no pasará al catálogo y se quitará también de la lista.
      </p>
      {descartar.error && <p className="mt-3 text-sm text-rosa-borde">{mensajeError(descartar.error)}</p>}
      <div className="mt-5 space-y-3">
        <button
          type="button"
          className="boton-principal bg-rosa-borde"
          disabled={descartar.isPending}
          onClick={() =>
            descartar.mutate(producto, {
              onSuccess: () => {
                avisar(`«${producto.nombre}» descartado`)
                onCerrar()
              },
            })
          }
        >
          {descartar.isPending && <LoaderCircle className="size-5 animate-spin" />}
          Descartar
        </button>
        <button type="button" className="boton-secundario" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </HojaInferior>
  )
}

// ---------------------------------------------------------------------
// Sugerencias de foto / precio
// ---------------------------------------------------------------------
function TarjetaSugerencia({ sugerencia, producto, autor, onFoto }) {
  const aprobar = useAprobarSugerencia()
  const rechazar = useRechazarSugerencia()
  const ocupado = aprobar.isPending || rechazar.isPending
  const error = aprobar.error || rechazar.error
  const esFoto = sugerencia.tipo === 'foto'

  return (
    <li className="rounded-2xl border border-borde bg-tarjeta p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate font-medium">{producto.nombre}</p>
        <span className="shrink-0 rounded-full bg-amarillo px-2 py-0.5 text-xs font-medium text-amarillo-borde">
          {esFoto ? 'Foto' : 'Precio'}
        </span>
      </div>

      {esFoto ? (
        <div className="mt-3 flex items-center justify-center gap-3">
          <FotoComparada path={producto.foto_path} etiqueta="Actual" titulo={producto.nombre} onFoto={onFoto} />
          <ArrowRight className="size-5 shrink-0 text-texto-sec" aria-hidden="true" />
          <FotoComparada
            path={sugerencia.foto_path}
            etiqueta="Sugerida"
            titulo={`${producto.nombre} (sugerida)`}
            onFoto={onFoto}
          />
        </div>
      ) : (
        <p className="mt-2 flex items-center gap-2 text-lg font-semibold tabular-nums">
          <span className="text-texto-sec line-through decoration-1">
            {producto.precio != null ? formatoEuros(producto.precio) : 'sin precio'}
          </span>
          <ArrowRight className="size-4 text-texto-sec" aria-hidden="true" />
          <span>{formatoEuros(sugerencia.precio_sugerido)}</span>
          <span className="text-sm font-normal text-texto-sec">/{producto.unidad}</span>
        </p>
      )}

      <p className="mt-2 flex items-center gap-1.5 text-xs text-texto-sec">
        <Puntico miembro={autor} />
        {autor?.nombre ?? 'Antiguo miembro'} · {haceCuanto(sugerencia.created_at)}
      </p>

      {error && <p className="mt-2 text-sm text-rosa-borde">{mensajeError(error)}</p>}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={ocupado}
          onClick={() => rechazar.mutate(sugerencia, { onSuccess: () => avisar('Sugerencia rechazada') })}
          className="boton-secundario min-h-11 text-sm text-rosa-borde"
        >
          {rechazar.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <X className="size-4" />}
          Rechazar
        </button>
        <button
          type="button"
          disabled={ocupado}
          onClick={() =>
            aprobar.mutate(sugerencia, {
              onSuccess: () => avisar(esFoto ? 'Foto actualizada' : 'Precio actualizado'),
            })
          }
          className="boton-principal min-h-11 bg-menta-borde text-sm"
        >
          {aprobar.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
          Aprobar
        </button>
      </div>
    </li>
  )
}

function FotoComparada({ path, etiqueta, titulo, onFoto }) {
  return (
    <figure className="flex flex-col items-center gap-1">
      {path ? (
        <button type="button" onClick={() => onFoto(path, titulo)} aria-label={`Ver foto ${etiqueta.toLowerCase()}`}>
          <Miniatura path={path} nombre={titulo} tamano="lg" />
        </button>
      ) : (
        <Miniatura nombre={titulo} tamano="lg" />
      )}
      <figcaption className="text-xs text-texto-sec">{path ? etiqueta : 'Sin foto'}</figcaption>
    </figure>
  )
}
