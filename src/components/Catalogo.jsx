import { useMemo, useState } from 'react'
import { Check, ImagePlus, LoaderCircle, Pencil, Plus, Search, Tag, Trash2 } from 'lucide-react'
import { useAuth, useEsAdminPlataforma } from '../hooks/useAuth.js'
import { useBorrarProducto, useCategorias, useFotoUrl, useProductos, useSugerir } from '../hooks/useCatalogo.js'
import { useAgregarItem, useListaActual } from '../hooks/useListaActual.js'
import { avisar, mensajeError } from '../lib/avisos.js'
import { cantidadInicial, formatoCantidad, formatoEuros, leerPrecio, normalizar, nuevoId } from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import AvisoDuplicado from './AvisoDuplicado.jsx'
import FotoModal, { Miniatura } from './FotoModal.jsx'
import LogoSupermercado from './LogoSupermercado.jsx'
import FormProducto, { CampoPrecio, SelectorFoto } from './FormProducto.jsx'
import { Mensaje } from './PantallaAuth.jsx'

export default function Catalogo() {
  const { esOwner } = useAuth()
  const adminPlataforma = useEsAdminPlataforma()
  const { data: productos, isPending, error, refetch } = useProductos()
  const { data: categorias = [] } = useCategorias()
  const { datos } = useListaActual()
  const [agregar] = useAgregarItem()

  const [texto, setTexto] = useState('')
  const [fichaId, setFichaId] = useState(null)
  const [formulario, setFormulario] = useState(null) // { producto } | null
  const [duplicado, setDuplicado] = useState(null)
  const [foto, setFoto] = useState(null)

  const q = normalizar(texto)
  const grupos = useMemo(() => {
    const aprobados = (productos ?? []).filter(
      (p) => p.estado === 'aprobado' && (!q || normalizar(p.nombre).includes(q)),
    )
    return categorias
      .map((categoria) => ({ categoria, productos: aprobados.filter((p) => p.category_id === categoria.id) }))
      .filter((g) => g.productos.length > 0)
  }, [productos, categorias, q])

  const ficha = fichaId ? productos?.find((p) => p.id === fichaId) : null
  const pendiente = (p) => datos?.pendientePorProducto.get(p.id)

  // Botón +: añade la cantidad por defecto (o avisa si ya está pendiente)
  function agregarRapido(producto) {
    const cantidad = cantidadInicial(producto.unidad)
    const existente = pendiente(producto)
    if (existente) {
      setDuplicado({ existente, producto, cantidad })
      return
    }
    agregar({ itemId: nuevoId(), productId: producto.id, cantidad, nota: '', sumar: false })
    avisar(`«${producto.nombre}» añadido a la lista`)
  }

  function sumarDuplicado() {
    const { producto, cantidad } = duplicado
    agregar({ itemId: nuevoId(), productId: producto.id, cantidad, nota: '', sumar: true })
    avisar(`Sumado a «${producto.nombre}»`)
    setDuplicado(null)
  }

  return (
    <main className="space-y-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Catálogo</h1>
        {esOwner && (
          <button
            type="button"
            onClick={() => setFormulario({ producto: null })}
            className="flex min-h-11 items-center gap-1.5 rounded-xl bg-texto px-3.5 text-sm font-semibold text-white active:scale-95"
          >
            <Plus className="size-5" /> Nuevo
          </button>
        )}
      </header>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-texto-sec" />
        <input
          type="search"
          className="campo pl-11"
          placeholder="Buscar en el catálogo…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label="Buscar en el catálogo"
        />
      </div>

      {isPending ? (
        <div className="flex justify-center py-16">
          <LoaderCircle className="size-8 animate-spin text-texto-sec" aria-label="Cargando" />
        </div>
      ) : error && !productos ? (
        <div className="rounded-2xl border border-borde bg-tarjeta p-5 text-center">
          <p className="text-sm text-texto-sec">No se ha podido cargar el catálogo.</p>
          <button type="button" className="boton-secundario mt-4" onClick={() => refetch()}>
            Reintentar
          </button>
        </div>
      ) : grupos.length === 0 ? (
        <p className="py-16 text-center text-sm text-texto-sec">
          {q
            ? 'No hay productos con ese nombre.'
            : esOwner
              ? 'Aún no hay productos. Crea el primero con «Nuevo».'
              : 'El catálogo está vacío.'}
        </p>
      ) : (
        grupos.map(({ categoria, productos: deCategoria }) => (
          <section key={categoria.id} aria-labelledby={`catalogo-${categoria.id}`}>
            <h2
              id={`catalogo-${categoria.id}`}
              className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-texto-sec uppercase"
            >
              {categoria.nombre}
            </h2>
            <ul className="divide-y divide-borde overflow-hidden rounded-2xl border border-borde bg-tarjeta">
              {deCategoria.map((p) => {
                const enLista = pendiente(p)
                return (
                  <li key={p.id} className="flex items-center gap-1 pr-2">
                    <button
                      type="button"
                      onClick={() => setFichaId(p.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 text-left"
                    >
                      <Miniatura path={p.foto_path} nombre={p.nombre} categoria={categoria.nombre} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{p.nombre}</span>
                        <span className="flex items-center gap-1.5 truncate text-sm text-texto-sec">
                          <LogoSupermercado supermercado={p.supermercado} tamano="xs" ocultarCualquiera />
                          {p.precio != null ? `${formatoEuros(p.precio)}/${p.unidad}` : `Sin precio · ${p.unidad}`}
                          {enLista && (
                            <span className="inline-flex items-center gap-0.5 text-menta-borde">
                              · <Check className="size-3.5" strokeWidth={3} /> en la lista
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => agregarRapido(p)}
                      aria-label={`Añadir ${p.nombre} a la lista`}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-fondo text-texto active:scale-95"
                    >
                      <Plus className="size-5" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      )}

      {ficha && (
        <FichaProducto
          producto={ficha}
          categoria={categorias.find((c) => c.id === ficha.category_id)?.nombre}
          enLista={pendiente(ficha)}
          esOwner={esOwner}
          puedeBorrar={adminPlataforma}
          onCerrar={() => setFichaId(null)}
          onEditar={() => setFormulario({ producto: ficha })}
          onFoto={() => setFoto({ path: ficha.foto_path, titulo: ficha.nombre })}
          onAgregar={() => agregarRapido(ficha)}
        />
      )}
      {formulario && <FormProducto producto={formulario.producto} onCerrar={() => setFormulario(null)} />}
      {duplicado && (
        <AvisoDuplicado
          existente={duplicado.existente}
          cantidadNueva={duplicado.cantidad}
          onSumar={sumarDuplicado}
          onCancelar={() => setDuplicado(null)}
        />
      )}
      {foto && <FotoModal path={foto.path} titulo={foto.titulo} onCerrar={() => setFoto(null)} />}
    </main>
  )
}

// ---------------------------------------------------------------------
// Ficha de producto. El catálogo es común: los owners editan; borrar (afecta
// a todas las casas) solo el admin de plataforma. Miembros: sugerir foto/precio.
// ---------------------------------------------------------------------
function FichaProducto({ producto, categoria, enLista, esOwner, puedeBorrar, onCerrar, onEditar, onFoto, onAgregar }) {
  const [modo, setModo] = useState(null) // 'foto' | 'precio' | 'borrar'
  const { data: url } = useFotoUrl(producto.foto_path)

  return (
    <HojaInferior titulo={producto.nombre} onCerrar={onCerrar}>
      <div className="space-y-4">
        {producto.foto_path ? (
          <button
            type="button"
            onClick={onFoto}
            className="flex h-52 w-full items-center justify-center overflow-hidden rounded-2xl bg-fondo"
            aria-label="Ver foto en grande"
          >
            {url ? (
              <img src={url} crossOrigin="anonymous" alt={producto.nombre} className="size-full object-cover" />
            ) : (
              <LoaderCircle className="size-6 animate-spin text-texto-sec" />
            )}
          </button>
        ) : (
          <div className="flex h-28 items-center justify-center rounded-2xl bg-fondo text-sm text-texto-sec">
            Sin foto
          </div>
        )}

        <dl className="grid grid-cols-3 gap-2 text-sm">
          <div className="rounded-xl bg-fondo p-3">
            <dt className="text-xs text-texto-sec">Categoría</dt>
            <dd className="truncate font-medium capitalize">{categoria}</dd>
          </div>
          <div className="rounded-xl bg-fondo p-3">
            <dt className="text-xs text-texto-sec">Unidad</dt>
            <dd className="font-medium">{producto.unidad}</dd>
          </div>
          <div className="rounded-xl bg-fondo p-3">
            <dt className="text-xs text-texto-sec">Precio</dt>
            <dd className="font-medium">{producto.precio != null ? formatoEuros(producto.precio) : '—'}</dd>
          </div>
          <div className="col-span-3 rounded-xl bg-fondo p-3">
            <dt className="text-xs text-texto-sec">Supermercado</dt>
            <dd className="mt-0.5 font-medium">
              {producto.supermercado ? <LogoSupermercado supermercado={producto.supermercado} tamano="md" conNombre /> : '—'}
            </dd>
          </div>
        </dl>

        {enLista && (
          <p className="flex items-center gap-1.5 text-sm text-menta-borde">
            <Check className="size-4" strokeWidth={3} /> En la lista ({formatoCantidad(enLista.cantidad, producto.unidad)})
          </p>
        )}

        <button type="button" className="boton-principal" onClick={onAgregar}>
          <Plus className="size-5" /> Añadir a la lista
        </button>

        {esOwner ? (
          <div className={`grid gap-2 ${puedeBorrar ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button type="button" className="boton-secundario" onClick={onEditar}>
              <Pencil className="size-4" /> Editar
            </button>
            {puedeBorrar && (
              <button type="button" className="boton-secundario text-rosa-borde" onClick={() => setModo('borrar')}>
                <Trash2 className="size-4" /> Borrar
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="boton-secundario" onClick={() => setModo('foto')}>
              <ImagePlus className="size-4" /> Sugerir foto
            </button>
            <button type="button" className="boton-secundario" onClick={() => setModo('precio')}>
              <Tag className="size-4" /> Sugerir precio
            </button>
          </div>
        )}
      </div>

      {modo === 'precio' && <SugerirPrecio producto={producto} onCerrar={() => setModo(null)} />}
      {modo === 'foto' && <SugerirFoto producto={producto} onCerrar={() => setModo(null)} />}
      {modo === 'borrar' && (
        <ConfirmarBorrar
          producto={producto}
          enLista={Boolean(enLista)}
          onCerrar={() => setModo(null)}
          onBorrado={onCerrar}
        />
      )}
    </HojaInferior>
  )
}

function SugerirPrecio({ producto, onCerrar }) {
  const sugerir = useSugerir()
  const [precio, setPrecio] = useState('')
  const valor = leerPrecio(precio)

  function enviar(e) {
    e.preventDefault()
    if (valor == null || sugerir.isPending) return
    sugerir.mutate(
      { productId: producto.id, tipo: 'precio', precio: valor },
      {
        onSuccess: () => {
          avisar('Sugerencia enviada. El administrador la revisará')
          onCerrar()
        },
      },
    )
  }

  return (
    <HojaInferior titulo="Sugerir precio" onCerrar={onCerrar}>
      <form onSubmit={enviar} className="space-y-4">
        <p className="text-sm text-texto-sec">
          Precio actual de «{producto.nombre}»:{' '}
          {producto.precio != null ? `${formatoEuros(producto.precio)}/${producto.unidad}` : 'sin precio'}
        </p>
        <CampoPrecio id="sugerir-precio" unidad={producto.unidad} valor={precio} onChange={setPrecio} opcional={false} />
        <Mensaje>{sugerir.error && mensajeError(sugerir.error)}</Mensaje>
        <button type="submit" className="boton-principal" disabled={valor == null || sugerir.isPending}>
          {sugerir.isPending && <LoaderCircle className="size-5 animate-spin" />}
          Enviar sugerencia
        </button>
      </form>
    </HojaInferior>
  )
}

function SugerirFoto({ producto, onCerrar }) {
  const sugerir = useSugerir()
  const [foto, setFoto] = useState(null)

  function enviar(e) {
    e.preventDefault()
    if (!foto || sugerir.isPending) return
    sugerir.mutate(
      { productId: producto.id, tipo: 'foto', foto },
      {
        onSuccess: () => {
          avisar('Foto enviada. El administrador la revisará')
          onCerrar()
        },
      },
    )
  }

  return (
    <HojaInferior titulo="Sugerir foto" onCerrar={onCerrar}>
      <form onSubmit={enviar} className="space-y-4">
        <p className="text-sm text-texto-sec">Haz o elige una foto de «{producto.nombre}».</p>
        <SelectorFoto nueva={foto} onCambiar={setFoto} onQuitar={() => setFoto(null)} />
        <Mensaje>{sugerir.error && mensajeError(sugerir.error)}</Mensaje>
        <button type="submit" className="boton-principal" disabled={!foto || sugerir.isPending}>
          {sugerir.isPending && <LoaderCircle className="size-5 animate-spin" />}
          Enviar foto
        </button>
      </form>
    </HojaInferior>
  )
}

function ConfirmarBorrar({ producto, enLista, onCerrar, onBorrado }) {
  const borrar = useBorrarProducto()

  return (
    <HojaInferior titulo="¿Borrar producto?" onCerrar={onCerrar}>
      <div className="space-y-2 text-sm text-texto-sec">
        <p>
          Se borra «{producto.nombre}» del catálogo común, junto con su foto y sus sugerencias.
          <strong className="mt-1 block text-texto">Desaparece para todas las casas y de todas sus listas.</strong>
        </p>
        {enLista && <p className="font-medium text-rosa-borde">Ahora mismo está en tu lista.</p>}
      </div>
      <Mensaje>{borrar.error && mensajeError(borrar.error)}</Mensaje>
      <div className="mt-5 space-y-3">
        <button
          type="button"
          className="boton-principal bg-rosa-borde"
          disabled={borrar.isPending}
          onClick={() =>
            borrar.mutate(producto, {
              onSuccess: () => {
                avisar(`«${producto.nombre}» borrado`)
                onCerrar()
                onBorrado()
              },
            })
          }
        >
          {borrar.isPending && <LoaderCircle className="size-5 animate-spin" />}
          Borrar
        </button>
        <button type="button" className="boton-secundario" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </HojaInferior>
  )
}
