import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Camera, Crop, LoaderCircle, RefreshCw, Trash2, X } from 'lucide-react'
import { useCategorias, useFotoUrl, useGuardarProducto, useProductos } from '../hooks/useCatalogo.js'
import { useAprobarProducto } from '../hooks/useSugerencias.js'
import { comprimirImagen } from '../lib/imagenes.js'
import { avisar, mensajeError } from '../lib/avisos.js'
import { UNIDADES, leerPrecio, normalizar } from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import { Mensaje } from './PantallaAuth.jsx'
import LogoSupermercado from './LogoSupermercado.jsx'
import { CUALQUIERA, ETIQUETA_CUALQUIERA, NOMBRES_CADENAS, claveSupermercado, esCualquiera, nombreSupermercado } from '../lib/supermercados.js'

// El editor (y su librería) solo se descarga cuando se elige una foto
const EditorFoto = lazy(() => import('./EditorFoto.jsx'))

// Solo owner. Tres usos:
//  · crear (producto = null) · editar · revisar y aprobar un provisional (aprobar = true)
export default function FormProducto({ producto, onCerrar, aprobar = false }) {
  const { data: productos = [] } = useProductos()
  const { data: categorias = [] } = useCategorias()
  const guardarProducto = useGuardarProducto()
  const aprobarProducto = useAprobarProducto()
  const guardar = aprobar ? aprobarProducto : guardarProducto

  const general = categorias.find((c) => c.nombre === 'general') ?? categorias.at(-1)
  const [nombre, setNombre] = useState(producto?.nombre ?? '')
  const [categoryId, setCategoryId] = useState(producto?.category_id ?? general?.id ?? '')
  const [unidad, setUnidad] = useState(producto?.unidad ?? 'ud')
  const [precio, setPrecio] = useState(producto?.precio != null ? String(producto.precio).replace('.', ',') : '')
  const [supermercado, setSupermercado] = useState(producto?.supermercado ?? '')
  const [foto, setFoto] = useState(null)
  const [quitarFoto, setQuitarFoto] = useState(false)

  const nombreLimpio = nombre.trim()
  const existente = productos.find((p) => p.id !== producto?.id && normalizar(p.nombre) === normalizar(nombreLimpio))
  const valorPrecio = leerPrecio(precio)
  const valido =
    nombreLimpio.length >= 1 && nombreLimpio.length <= 60 && !existente && categoryId && valorPrecio !== undefined

  function enviar(e) {
    e.preventDefault()
    if (!valido || guardar.isPending) return
    guardar.mutate(
      {
        producto,
        datos: {
          nombre: nombreLimpio,
          category_id: categoryId,
          unidad,
          precio: valorPrecio,
          supermercado: supermercado.trim() || null,
        },
        foto,
        quitarFoto,
      },
      {
        onSuccess: () => {
          avisar(
            aprobar
              ? `«${nombreLimpio}» aprobado y añadido al catálogo`
              : producto
                ? 'Producto guardado'
                : `«${nombreLimpio}» añadido al catálogo`,
          )
          onCerrar()
        },
      },
    )
  }

  const titulo = aprobar ? 'Revisar producto nuevo' : producto ? 'Editar producto' : 'Nuevo producto'
  const textoBoton = aprobar ? 'Aprobar y pasar al catálogo' : producto ? 'Guardar cambios' : 'Crear producto'

  return (
    <HojaInferior titulo={titulo} onCerrar={onCerrar}>
      <form onSubmit={enviar} className="space-y-5">
        <SelectorFoto
          rutaActual={quitarFoto ? null : producto?.foto_path}
          nueva={foto}
          onCambiar={(f) => {
            setFoto(f)
            setQuitarFoto(false)
          }}
          onQuitar={() => {
            setFoto(null)
            setQuitarFoto(Boolean(producto?.foto_path))
          }}
        />

        <div>
          <label htmlFor="producto-nombre" className="etiqueta">
            Nombre
          </label>
          <input
            id="producto-nombre"
            className="campo"
            maxLength={60}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
          />
          {existente && <p className="mt-1.5 text-sm text-rosa-borde">Ya existe «{existente.nombre}».</p>}
        </div>

        <div>
          <label htmlFor="producto-categoria" className="etiqueta">
            Categoría
          </label>
          <select
            id="producto-categoria"
            className="campo capitalize"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>

        <SelectorUnidad valor={unidad} onChange={setUnidad} />

        <CampoPrecio id="producto-precio" unidad={unidad} valor={precio} onChange={setPrecio} />

        <CampoSupermercado
          id="producto-supermercado"
          valor={supermercado}
          onChange={setSupermercado}
          ayuda="Precio y supermercado son solo de tu casa. Nombre, foto, categoría y unidad son del catálogo común: los cambios los verán todas las casas."
        />

        <Mensaje>{guardar.error && mensajeError(guardar.error)}</Mensaje>

        <button type="submit" className="boton-principal" disabled={!valido || guardar.isPending}>
          {guardar.isPending && <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />}
          {textoBoton}
        </button>
      </form>
    </HojaInferior>
  )
}

// ---------------------------------------------------------------------
// Piezas compartidas con otros formularios
// ---------------------------------------------------------------------

// Campo de supermercado: logo de la cadena dentro del campo, botón para
// borrarlo y, debajo, botones con logo para elegir sin escribir (primero los
// que ya usa la casa y después las cadenas conocidas).
export function CampoSupermercado({ id, valor, onChange, requerido = false, ayuda }) {
  const { data: productos = [] } = useProductos()
  const usados = productos
    .map((p) => p.supermercado)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'es'))
  const lista = [
    ...new Map([CUALQUIERA, ...usados, ...NOMBRES_CADENAS].map((s) => [claveSupermercado(s), s])).values(),
  ]
  const hay = valor.trim() !== ''

  return (
    <div>
      <label htmlFor={id} className="etiqueta">
        Supermercado{' '}
        {requerido ? (
          <span className="font-normal text-rosa-borde">(obligatorio)</span>
        ) : (
          <span className="font-normal text-texto-sec">(opcional)</span>
        )}
      </label>
      <div className="relative">
        {hay && (
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2">
            <LogoSupermercado supermercado={valor} tamano="md" />
          </span>
        )}
        <input
          id={id}
          className={`campo ${hay ? 'pl-13' : ''} pr-11`}
          maxLength={40}
          placeholder="Elige abajo o escribe otro"
          autoComplete="off"
          aria-required={requerido}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
        />
        {valor && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Quitar supermercado"
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-texto-sec"
          >
            <X className="size-5" />
          </button>
        )}
      </div>
      <SugerenciasSupermercado lista={lista} texto={valor} onElegir={onChange} />
      {ayuda && <p className="mt-1.5 text-xs text-texto-sec">{ayuda}</p>}
    </div>
  )
}

// Supermercados como botones con su logo, en una fila que se desliza (el
// <datalist> nativo apenas se ve en iPhone). Se filtran según lo escrito.
function SugerenciasSupermercado({ lista, texto, onElegir }) {
  const q = normalizar(texto)
  const actual = claveSupermercado(texto)
  const visibles = lista.filter(
    (s) =>
      claveSupermercado(s) !== actual &&
      (!q ||
        normalizar(s).includes(q) ||
        normalizar(nombreSupermercado(s)).includes(q) ||
        (esCualquiera(s) && normalizar(ETIQUETA_CUALQUIERA).includes(q))),
  )
  if (visibles.length === 0) return null

  return (
    <div
      className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none"
      aria-label="Elegir supermercado"
    >
      {visibles.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onElegir(nombreSupermercado(s))}
          className="flex min-h-10 shrink-0 items-center rounded-full border border-borde bg-fondo py-1 pr-3 pl-1.5 text-sm text-texto active:scale-95"
        >
          <LogoSupermercado supermercado={s} tamano="md" conNombre />
        </button>
      ))}
    </div>
  )
}

export function SelectorUnidad({ valor, onChange }) {
  return (
    <fieldset>
      <legend className="etiqueta">Unidad</legend>
      <div className="flex flex-wrap gap-2">
        {UNIDADES.map((u) => (
          <button
            key={u}
            type="button"
            onClick={() => onChange(u)}
            aria-pressed={valor === u}
            className={`min-h-11 rounded-xl border px-3.5 text-sm font-medium transition-colors ${
              valor === u ? 'border-texto bg-texto text-white' : 'border-borde bg-tarjeta text-texto'
            }`}
          >
            {u}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function CampoPrecio({ id, unidad, valor, onChange, opcional = true }) {
  const invalido = leerPrecio(valor) === undefined
  return (
    <div>
      <label htmlFor={id} className="etiqueta">
        Precio por {unidad} {opcional && <span className="font-normal text-texto-sec">(opcional)</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          className="campo pr-10"
          inputMode="decimal"
          placeholder="0,00"
          value={valor}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-texto-sec">€</span>
      </div>
      {invalido && <p className="mt-1.5 text-xs text-rosa-borde">Precio no válido</p>}
    </div>
  )
}

// Elegir foto (cámara o galería). Al elegirla se abre el editor (recortar y
// girar); al confirmar se comprime y se enseña la vista previa.
// nueva = { blob, tipo, ext, preview, original } | null
export function SelectorFoto({ rutaActual, nueva, onCambiar, onQuitar }) {
  const inputRef = useRef(null)
  const originalesRef = useRef(new Set())
  const [editando, setEditando] = useState(null) // URL de la foto original a editar
  const [procesando, setProcesando] = useState(false)
  const [error, setError] = useState('')
  const { data: urlActual } = useFotoUrl(nueva ? null : rutaActual)
  const preview = nueva?.preview ?? (rutaActual ? urlActual : null)

  // Libera las URLs temporales: la vista previa al cambiarla, los originales al salir
  useEffect(() => () => nueva?.preview && URL.revokeObjectURL(nueva.preview), [nueva])
  useEffect(() => {
    const originales = originalesRef.current
    return () => originales.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  function alElegir(e) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    if (!archivo.type.startsWith('image/')) {
      setError('El archivo no es una imagen')
      return
    }
    setError('')
    const url = URL.createObjectURL(archivo)
    originalesRef.current.add(url)
    setEditando(url)
  }

  async function alConfirmar(recortada) {
    const original = editando
    setEditando(null)
    setProcesando(true)
    try {
      const comprimida = await comprimirImagen(recortada)
      onCambiar({ ...comprimida, preview: URL.createObjectURL(comprimida.blob), original })
    } catch (err) {
      setError(mensajeError(err))
    } finally {
      setProcesando(false)
    }
  }

  return (
    <div>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={alElegir} />

      {preview || (rutaActual && !nueva) ? (
        <div className="space-y-2">
          <div className="mx-auto flex aspect-square w-full max-w-56 items-center justify-center overflow-hidden rounded-2xl bg-fondo">
            {procesando ? (
              <LoaderCircle className="size-6 animate-spin text-texto-sec" aria-label="Preparando foto" />
            ) : preview ? (
              <img src={preview} crossOrigin="anonymous" alt="Foto del producto" className="size-full object-cover" />
            ) : (
              <LoaderCircle className="size-6 animate-spin text-texto-sec" aria-label="Cargando" />
            )}
          </div>
          <div className={`grid gap-2 ${nueva?.original ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <button
              type="button"
              className="boton-secundario min-h-11 text-sm"
              onClick={() => inputRef.current?.click()}
              disabled={procesando}
            >
              <RefreshCw className="size-4" /> Cambiar
            </button>
            {nueva?.original && (
              <button
                type="button"
                className="boton-secundario min-h-11 text-sm"
                onClick={() => setEditando(nueva.original)}
                disabled={procesando}
              >
                <Crop className="size-4" /> Editar
              </button>
            )}
            <button type="button" className="boton-secundario min-h-11 text-sm text-rosa-borde" onClick={onQuitar}>
              <Trash2 className="size-4" /> Quitar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={procesando}
          className="flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-borde text-sm text-texto-sec"
        >
          {procesando ? (
            <>
              <LoaderCircle className="size-6 animate-spin" /> Preparando foto…
            </>
          ) : (
            <>
              <Camera className="size-6" /> Añadir foto <span className="text-xs">(opcional)</span>
            </>
          )}
        </button>
      )}

      {error && <p className="mt-1.5 text-xs text-rosa-borde">{error}</p>}

      {editando && (
        <Suspense fallback={null}>
          <EditorFoto src={editando} onCancelar={() => setEditando(null)} onConfirmar={alConfirmar} />
        </Suspense>
      )}
    </div>
  )
}
