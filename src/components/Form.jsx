import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, LoaderCircle, Minus, Plus, Search } from 'lucide-react'
import { useAuth } from '../hooks/useAuth.js'
import { subirFoto, useCategorias, useProductos } from '../hooks/useCatalogo.js'
import { useAgregarItem, useCrearProvisional, useListaActual } from '../hooks/useListaActual.js'
import { mensajeError } from '../lib/avisos.js'
import {
  cantidadInicial,
  formatoCantidad,
  formatoEuros,
  leerCantidad,
  leerPrecio,
  normalizar,
  nuevoId,
  pasoCantidad,
} from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import AvisoDuplicado from './AvisoDuplicado.jsx'
import { CampoPrecio, CampoSupermercado, SelectorFoto, SelectorUnidad } from './FormProducto.jsx'
import { CUALQUIERA } from '../lib/supermercados.js'
import { Mensaje } from './PantallaAuth.jsx'
import { FotoGrande, Miniatura } from './FotoModal.jsx'
import LogoSupermercado from './LogoSupermercado.jsx'

// Hoja para añadir productos a la lista actual. Se queda abierta tras añadir,
// para poder meter varios seguidos.
export default function Form({ onCerrar }) {
  const [paso, setPaso] = useState({ tipo: 'buscar' })
  const [texto, setTexto] = useState('')
  const [ultimo, setUltimo] = useState('')

  const volverABuscar = (anadido) => {
    setPaso({ tipo: 'buscar' })
    setTexto('')
    setUltimo(anadido ?? '')
  }

  const titulo = paso.tipo === 'crear' ? 'Producto nuevo' : paso.tipo === 'cantidad' ? paso.producto.nombre : 'Añadir a la lista'

  return (
    <HojaInferior titulo={titulo} onCerrar={onCerrar} alta>
      {paso.tipo === 'buscar' && (
        <PasoBuscar
          texto={texto}
          setTexto={setTexto}
          ultimo={ultimo}
          onElegir={(producto) => setPaso({ tipo: 'cantidad', producto })}
          onCrear={(nombre) => setPaso({ tipo: 'crear', nombre })}
        />
      )}
      {paso.tipo === 'cantidad' && (
        <PasoCantidad producto={paso.producto} onListo={volverABuscar} onVolver={() => volverABuscar()} />
      )}
      {paso.tipo === 'crear' && (
        <PasoCrear
          nombreInicial={paso.nombre}
          onListo={volverABuscar}
          onVolver={() => setPaso({ tipo: 'buscar' })}
          onElegirExistente={(producto) => setPaso({ tipo: 'cantidad', producto })}
        />
      )}
    </HojaInferior>
  )
}

// ---------------------------------------------------------------------
// Paso 1: buscar en el catálogo (sin distinguir mayúsculas ni tildes)
// ---------------------------------------------------------------------
function PasoBuscar({ texto, setTexto, ultimo, onElegir, onCrear }) {
  const { data: productos = [] } = useProductos()
  const { data: categorias = [] } = useCategorias()
  const { datos } = useListaActual()
  const inputRef = useRef(null)

  // Enfoca el buscador sin desplazar la hoja (autoFocus la llevaba al final)
  // y deja los resultados empezando por arriba
  useEffect(() => {
    const input = inputRef.current
    input?.focus({ preventScroll: true })
    input?.closest('[data-hoja-cuerpo]')?.scrollTo(0, 0)
  }, [])

  const nombreCategoria = useMemo(() => new Map(categorias.map((c) => [c.id, c.nombre])), [categorias])
  const indexados = useMemo(() => productos.map((p) => ({ p, n: normalizar(p.nombre) })), [productos])

  const q = normalizar(texto)
  const hayExacto = q !== '' && indexados.some(({ n }) => n === q)

  const resultados = useMemo(() => {
    const filtrados = q ? indexados.filter(({ n }) => n.includes(q)) : [...indexados]
    // Primero los que empiezan por lo escrito
    return filtrados
      .sort(
        (a, b) =>
          (q ? Number(!a.n.startsWith(q)) - Number(!b.n.startsWith(q)) : 0) ||
          a.p.nombre.localeCompare(b.p.nombre, 'es'),
      )
      .map(({ p }) => p)
  }, [indexados, q])

  return (
    <>
      <div className="sticky top-0 z-10 -mx-4 bg-tarjeta px-4 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-texto-sec" />
          <input
            type="search"
            className="campo pl-11"
            placeholder="Buscar producto…"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Buscar producto"
            ref={inputRef}
          />
        </div>
        {ultimo && (
          <p role="status" className="mt-2 flex items-center gap-1.5 text-sm text-menta-borde">
            <Check className="size-4" strokeWidth={3} /> «{ultimo}» añadido a la lista
          </p>
        )}
      </div>

      <ul className="divide-y divide-borde">
        {q && !hayExacto && (
          <li>
            <button type="button" onClick={() => onCrear(texto.trim())} className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lavanda text-lavanda-borde">
                <Plus className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">Crear «{texto.trim()}»</span>
                <span className="block text-sm text-texto-sec">Producto nuevo, pendiente de aprobar</span>
              </span>
            </button>
          </li>
        )}

        {resultados.map((p) => {
          const pendiente = datos?.pendientePorProducto.get(p.id)
          return (
            <li key={p.id}>
              <button type="button" onClick={() => onElegir(p)} className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left">
                <Miniatura path={p.foto_path} nombre={p.nombre} categoria={nombreCategoria.get(p.category_id)} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{p.nombre}</span>
                    {p.estado === 'provisional' && (
                      <span className="shrink-0 rounded-full bg-lavanda px-1.5 py-0.5 text-[10px] font-semibold text-lavanda-borde uppercase">
                        nuevo
                      </span>
                    )}
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 text-sm text-texto-sec">
                    <LogoSupermercado supermercado={p.supermercado} tamano="xs" ocultarCualquiera />
                    <span className="truncate">
                      {nombreCategoria.get(p.category_id)} ·{' '}
                      {p.precio != null ? `${formatoEuros(p.precio)}/${p.unidad}` : p.unidad}
                    </span>
                  </span>
                </span>
                {pendiente && (
                  <span className="shrink-0 rounded-full bg-menta px-2 py-1 text-xs font-medium text-menta-borde">
                    En la lista · {formatoCantidad(pendiente.cantidad, p.unidad)}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>

      {!q && resultados.length === 0 && (
        <p className="py-8 text-center text-sm text-texto-sec">
          El catálogo está vacío. Escribe el nombre de un producto para crearlo.
        </p>
      )}
    </>
  )
}

// ---------------------------------------------------------------------
// Paso 2: cantidad y nota de un producto existente
// ---------------------------------------------------------------------
function PasoCantidad({ producto, onListo, onVolver }) {
  const { datos } = useListaActual()
  const [agregar] = useAgregarItem()
  const { data: categorias = [] } = useCategorias()
  const [cantidad, setCantidad] = useState(String(cantidadInicial(producto.unidad)))
  const [nota, setNota] = useState('')
  const [duplicado, setDuplicado] = useState(null)

  const valor = leerCantidad(cantidad)
  const categoria = categorias.find((c) => c.id === producto.category_id)?.nombre

  function lanzar(sumar) {
    agregar({ itemId: nuevoId(), productId: producto.id, cantidad: valor, nota: nota.trim(), sumar })
    onListo(producto.nombre)
  }

  function enviar(e) {
    e.preventDefault()
    if (!valor) return
    const existente = datos?.pendientePorProducto.get(producto.id)
    if (existente) setDuplicado(existente)
    else lanzar(false)
  }

  return (
    <form onSubmit={enviar} className="space-y-5">
      <BotonVolver onClick={onVolver} />

      <FotoGrande path={producto.foto_path} nombre={producto.nombre} alto="h-44" />

      <p className="text-sm text-texto-sec">
        {categoria} · {producto.precio != null ? `${formatoEuros(producto.precio)}/${producto.unidad}` : 'sin precio'}
      </p>

      <div>
        <label htmlFor="cantidad" className="etiqueta">
          Cantidad
        </label>
        <SelectorCantidad id="cantidad" valor={cantidad} onChange={setCantidad} unidad={producto.unidad} />
        {!valor && <p className="mt-1.5 text-xs text-rosa-borde">Pon una cantidad mayor que 0</p>}
      </div>

      <div>
        <label htmlFor="nota" className="etiqueta">
          Nota <span className="font-normal text-texto-sec">(opcional)</span>
        </label>
        <input
          id="nota"
          className="campo"
          maxLength={100}
          placeholder="Ej.: la sin lactosa"
          value={nota}
          onChange={(e) => setNota(e.target.value)}
        />
      </div>

      <button type="submit" className="boton-principal" disabled={!valor}>
        Añadir a la lista
      </button>

      {duplicado && (
        <AvisoDuplicado
          existente={duplicado}
          cantidadNueva={valor}
          onSumar={() => lanzar(true)}
          onCancelar={() => onVolver()}
        />
      )}
    </form>
  )
}

// ---------------------------------------------------------------------
// Paso 2 (alternativo): crear un producto provisional.
// Los miembros solo dan lo básico; precio y foto los completa el owner al
// revisarlo en Aprobaciones. El owner sí puede ponerlos ya.
// La foto se sube antes de crear el producto (en la v1 necesita conexión).
// ---------------------------------------------------------------------
function PasoCrear({ nombreInicial, onListo, onVolver, onElegirExistente }) {
  const { miembro, esOwner } = useAuth()
  const { data: productos = [] } = useProductos()
  const { data: categorias = [] } = useCategorias()
  const [crear] = useCrearProvisional()

  const general = categorias.find((c) => c.nombre === 'general') ?? categorias.at(-1)
  const [nombre, setNombre] = useState(nombreInicial)
  const [categoryId, setCategoryId] = useState(general?.id ?? '')
  const [unidad, setUnidad] = useState('ud')
  const [precio, setPrecio] = useState('')
  // Por defecto "No lo sé / Cualquiera": siempre hay un valor (la BD lo exige)
  const [supermercado, setSupermercado] = useState(CUALQUIERA)
  const [cantidad, setCantidad] = useState('1')
  const [nota, setNota] = useState('')
  const [foto, setFoto] = useState(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState('')

  const nombreLimpio = nombre.trim()
  const existente = productos.find((p) => normalizar(p.nombre) === normalizar(nombreLimpio))
  const valorPrecio = esOwner ? leerPrecio(precio) : null
  const valorCantidad = leerCantidad(cantidad)
  const valido =
    nombreLimpio.length >= 1 &&
    nombreLimpio.length <= 60 &&
    !existente &&
    categoryId &&
    valorPrecio !== undefined &&
    valorCantidad !== null &&
    // Obligatorio (también lo exige la BD)
    supermercado.trim() !== ''

  async function enviar(e) {
    e.preventDefault()
    if (!valido || subiendo) return

    let fotoPath = null
    if (esOwner && foto) {
      setError('')
      setSubiendo(true)
      try {
        fotoPath = await subirFoto({ householdId: miembro.household_id, carpeta: 'provisional', foto })
      } catch (err) {
        setError(mensajeError(err))
        setSubiendo(false)
        return
      }
    }

    crear({
      productId: nuevoId(),
      itemId: nuevoId(),
      nombre: nombreLimpio,
      categoryId,
      unidad,
      precio: valorPrecio,
      cantidad: valorCantidad,
      nota: nota.trim(),
      supermercado: supermercado.trim(),
      fotoPath,
    })
    onListo(nombreLimpio)
  }

  return (
    <form onSubmit={enviar} className="space-y-5">
      <BotonVolver onClick={onVolver} />

      <div>
        <label htmlFor="nombre-nuevo" className="etiqueta">
          Nombre
        </label>
        <input
          id="nombre-nuevo"
          className="campo"
          maxLength={60}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          required
        />
        {existente && (
          <p className="mt-2 text-sm text-rosa-borde">
            Ya existe «{existente.nombre}».{' '}
            <button type="button" className="enlace text-rosa-borde" onClick={() => onElegirExistente(existente)}>
              Añadir ese
            </button>
          </p>
        )}
      </div>

      <div>
        <label htmlFor="categoria-nueva" className="etiqueta">
          Categoría
        </label>
        <select
          id="categoria-nueva"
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

      <div>
        <label htmlFor="cantidad-nueva" className="etiqueta">
          Cantidad
        </label>
        <SelectorCantidad id="cantidad-nueva" valor={cantidad} onChange={setCantidad} unidad={unidad} />
      </div>

      <CampoSupermercado id="supermercado-nuevo" valor={supermercado} onChange={setSupermercado} requerido />

      {esOwner && <CampoPrecio id="precio-nuevo" unidad={unidad} valor={precio} onChange={setPrecio} />}

      <div>
        <label htmlFor="nota-nueva" className="etiqueta">
          Nota <span className="font-normal text-texto-sec">(opcional)</span>
        </label>
        <input id="nota-nueva" className="campo" maxLength={100} value={nota} onChange={(e) => setNota(e.target.value)} />
      </div>

      {esOwner && <SelectorFoto nueva={foto} onCambiar={setFoto} onQuitar={() => setFoto(null)} />}

      <p className="text-xs text-texto-sec">
        {esOwner
          ? 'Se añade a la lista ya. Apruébalo desde Aprobaciones para pasarlo al catálogo.'
          : 'Se añade a la lista ya. El administrador le pondrá precio y foto y lo pasará al catálogo.'}
      </p>

      <Mensaje>{error}</Mensaje>

      <button type="submit" className="boton-principal" disabled={!valido || subiendo}>
        {subiendo && <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />}
        {subiendo ? 'Subiendo foto…' : 'Crear y añadir'}
      </button>
    </form>
  )
}

// ---------------------------------------------------------------------
// Piezas
// ---------------------------------------------------------------------
function BotonVolver({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="-ml-1 flex min-h-11 items-center gap-1 text-sm font-medium text-texto-sec">
      <ChevronLeft className="size-5" /> Volver al buscador
    </button>
  )
}

export function SelectorCantidad({ id, valor, onChange, unidad }) {
  const paso = pasoCantidad(unidad)
  const actual = leerCantidad(valor) ?? 0

  const cambiar = (delta) => {
    const nuevo = Math.round((actual + delta) * 1000) / 1000
    if (nuevo > 0) onChange(String(nuevo).replace('.', ','))
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => cambiar(-paso)}
        disabled={actual - paso <= 0}
        className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-borde bg-tarjeta disabled:opacity-40"
        aria-label="Menos"
      >
        <Minus className="size-5" />
      </button>
      <div className="relative flex-1">
        <input
          id={id}
          className="campo pr-16 text-center text-lg font-semibold tabular-nums"
          inputMode="decimal"
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.target.select()}
        />
        <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-texto-sec">
          {unidad}
        </span>
      </div>
      <button
        type="button"
        onClick={() => cambiar(paso)}
        className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-borde bg-tarjeta"
        aria-label="Más"
      >
        <Plus className="size-5" />
      </button>
    </div>
  )
}
