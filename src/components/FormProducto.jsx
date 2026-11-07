import { useEffect, useRef, useState } from 'react'
import { Camera, LoaderCircle, RefreshCw, Trash2 } from 'lucide-react'
import { useCategorias, useFotoUrl, useGuardarProducto, useProductos } from '../hooks/useCatalogo.js'
import { useAprobarProducto } from '../hooks/useSugerencias.js'
import { comprimirImagen } from '../lib/imagenes.js'
import { avisar, mensajeError } from '../lib/avisos.js'
import { UNIDADES, leerPrecio, normalizar } from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import { Mensaje } from './PantallaAuth.jsx'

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
        datos: { nombre: nombreLimpio, category_id: categoryId, unidad, precio: valorPrecio },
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

// Elegir foto (cámara o galería). Comprime al elegirla y enseña la vista previa.
// nueva = { blob, tipo, ext, preview } | null
export function SelectorFoto({ rutaActual, nueva, onCambiar, onQuitar }) {
  const inputRef = useRef(null)
  const [procesando, setProcesando] = useState(false)
  const [error, setError] = useState('')
  const { data: urlActual } = useFotoUrl(nueva ? null : rutaActual)
  const preview = nueva?.preview ?? (rutaActual ? urlActual : null)

  // Libera la URL temporal de la vista previa
  useEffect(() => () => nueva?.preview && URL.revokeObjectURL(nueva.preview), [nueva])

  async function alElegir(e) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    setError('')
    setProcesando(true)
    try {
      const comprimida = await comprimirImagen(archivo)
      onCambiar({ ...comprimida, preview: URL.createObjectURL(comprimida.blob) })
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
          <div className="flex h-44 items-center justify-center overflow-hidden rounded-2xl bg-fondo">
            {preview ? (
              <img src={preview} crossOrigin="anonymous" alt="Foto del producto" className="size-full object-cover" />
            ) : (
              <LoaderCircle className="size-6 animate-spin text-texto-sec" aria-label="Cargando" />
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="boton-secundario min-h-11 text-sm"
              onClick={() => inputRef.current?.click()}
              disabled={procesando}
            >
              {procesando ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              Cambiar
            </button>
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
    </div>
  )
}
