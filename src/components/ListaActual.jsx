import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoaderCircle, Plus, ShoppingBasket, ShoppingCart, Trash2 } from 'lucide-react'
import {
  SIN_SUPERMERCADO,
  organizarLista,
  useEditarItem,
  useFinalizarCompra,
  useHogar,
  useListaActual,
  useMarcarCogido,
  useQuitarItem,
} from '../hooks/useListaActual.js'
import { CLAVE_CUALQUIERA, CUALQUIERA, nombreSupermercado } from '../lib/supermercados.js'
import LogoSupermercado from './LogoSupermercado.jsx'
import { formatoEuros, haceCuanto, leerCantidad } from '../lib/formato.js'
import ItemLista from './ItemLista.jsx'
import Form, { SelectorCantidad } from './Form.jsx'
import HojaInferior from './HojaInferior.jsx'
import Puntico from './Puntico.jsx'
import FotoModal from './FotoModal.jsx'
import HojaMiCuenta from './MiCuenta.jsx'
import { useAuth } from '../hooks/useAuth.js'

export default function ListaActual() {
  const { miembro, esOwner } = useAuth()
  const { datos, cargando, error, reintentar } = useListaActual()
  const { data: hogar } = useHogar()
  const [marcar] = useMarcarCogido()
  const [formAbierto, setFormAbierto] = useState(false)
  const [editando, setEditando] = useState(null)
  const [confirmarFin, setConfirmarFin] = useState(false)
  const [foto, setFoto] = useState(null)
  const [cuentaAbierta, setCuentaAbierta] = useState(false)

  const [preferencias, cambiarPreferencias] = usePreferenciasVista()
  const vista = useMemo(
    () => (datos ? organizarLista(datos, preferencias) : null),
    [datos, preferencias],
  )
  const supermercadoFiltrado = vista?.supermercados.find((s) => s.clave === vista.filtro)
  const nombreFiltro = vista?.filtro
    ? vista.filtro === SIN_SUPERMERCADO
      ? 'sin supermercado'
      : vista.filtro === CLAVE_CUALQUIERA
        ? 'cualquier supermercado'
        : nombreSupermercado(supermercadoFiltrado?.supermercado)
    : null

  const onMarcar = useCallback((item) => marcar({ itemId: item.id, cogido: !item.cogido }), [marcar])
  const onEditar = useCallback((item) => setEditando(item), [])
  const onFoto = useCallback(
    (item) => setFoto({ path: item.producto.foto_path, titulo: item.producto.nombre }),
    [],
  )

  return (
    <main className="flex min-h-full flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Lista</h1>
        {esOwner ? (
          hogar?.nombre && <span className="truncate text-sm text-texto-sec">{hogar.nombre}</span>
        ) : (
          // Los miembros no tienen Ajustes: su cuenta se abre desde aquí
          <button
            type="button"
            onClick={() => setCuentaAbierta(true)}
            className="-mr-1.5 flex size-11 items-center justify-center rounded-full"
            aria-label="Mi cuenta"
          >
            <Puntico miembro={miembro} tamano="md" />
          </button>
        )}
      </header>

      {cargando ? (
        <div className="flex justify-center py-16">
          <LoaderCircle className="size-8 animate-spin text-texto-sec" aria-label="Cargando" />
        </div>
      ) : error && !datos ? (
        <div className="rounded-2xl border border-borde bg-tarjeta p-5 text-center">
          <p className="text-sm text-texto-sec">No se ha podido cargar la lista.</p>
          <button type="button" className="boton-secundario mt-4" onClick={reintentar}>
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <Totales totales={vista.totales} filtro={nombreFiltro} />

          {datos.compra && <FranjaCompra compra={datos.compra} onFinalizar={() => setConfirmarFin(true)} />}

          {datos.vacia ? (
            <div className="flex flex-col items-center py-16 text-center">
              <ShoppingBasket className="size-12 text-borde" strokeWidth={1.5} aria-hidden="true" />
              <p className="mt-3 font-medium">La lista está vacía</p>
              <p className="mt-1 text-sm text-texto-sec">Pulsa + para añadir lo que haga falta.</p>
            </div>
          ) : (
            <>
              <ControlesVista
                agrupar={preferencias.agrupar}
                filtro={vista.filtro}
                supermercados={vista.supermercados}
                onAgrupar={(agrupar) => cambiarPreferencias({ agrupar })}
                onFiltrar={(filtro) => cambiarPreferencias({ filtro })}
              />

              {vista.grupos.length === 0 && (
                <p className="py-6 text-center text-sm text-texto-sec">
                  {vista.filtro ? `No queda nada pendiente de ${nombreFiltro}.` : 'Todo cogido. ¡Buen trabajo!'}
                </p>
              )}

              {vista.grupos.map((grupo) => (
                <section key={grupo.clave} aria-labelledby={`grupo-${grupo.clave}`}>
                  <h2
                    id={`grupo-${grupo.clave}`}
                    className="mb-1.5 flex items-center gap-1.5 px-1 text-xs font-semibold tracking-wide text-texto-sec uppercase"
                  >
                    {grupo.categoria ? (
                      grupo.categoria.nombre
                    ) : grupo.clave === CLAVE_CUALQUIERA ? (
                      <span className="flex items-center gap-1.5 normal-case">
                        <LogoSupermercado supermercado={CUALQUIERA} tamano="sm" /> En cualquier supermercado
                      </span>
                    ) : grupo.supermercado ? (
                      <span className="normal-case">
                        <LogoSupermercado supermercado={grupo.supermercado} tamano="sm" conNombre />
                      </span>
                    ) : (
                      'Sin supermercado'
                    )}
                    <span className="font-normal normal-case">· {grupo.items.length}</span>
                  </h2>
                  <ul className="divide-y divide-borde overflow-hidden rounded-2xl border border-borde bg-tarjeta">
                    {grupo.items.map((item) => (
                      <ItemLista key={item.id} item={item} onMarcar={onMarcar} onEditar={onEditar} onFoto={onFoto} />
                    ))}
                  </ul>
                </section>
              ))}

              {vista.cogidos.length > 0 && (
                <section aria-labelledby="cat-cogidos" className="pt-2">
                  <h2 id="cat-cogidos" className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-texto-sec uppercase">
                    Cogidos<span className="font-normal normal-case"> · {vista.cogidos.length}</span>
                  </h2>
                  <ul className="divide-y divide-borde overflow-hidden rounded-2xl border border-borde bg-fondo">
                    {vista.cogidos.map((item) => (
                      <ItemLista key={item.id} item={item} onMarcar={onMarcar} onEditar={onEditar} onFoto={onFoto} />
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </>
      )}

      {/* Empuja el botón al fondo cuando la lista es corta */}
      <div className="flex-1" aria-hidden="true" />

      {/* Botón "+": pegado al fondo de la zona desplazable (sticky, no fixed,
          para que no se descoloque en iPhone) */}
      <div className="pointer-events-none sticky bottom-4 z-20 flex justify-end">
        <button
          type="button"
          onClick={() => setFormAbierto(true)}
          aria-label="Añadir producto"
          className="pointer-events-auto flex size-14 items-center justify-center rounded-full bg-texto text-white shadow-lg transition active:scale-95"
        >
          <Plus className="size-7" />
        </button>
      </div>

      {formAbierto && <Form onCerrar={() => setFormAbierto(false)} />}
      {editando && <EditarItem item={editando} onCerrar={() => setEditando(null)} />}
      {foto && <FotoModal path={foto.path} titulo={foto.titulo} onCerrar={() => setFoto(null)} />}
      {cuentaAbierta && <HojaMiCuenta onCerrar={() => setCuentaAbierta(false)} />}
      {confirmarFin && datos && (
        <ConfirmarFinalizar
          numCogidos={datos.numCogidos}
          numPendientes={datos.numPendientes}
          onCerrar={() => setConfirmarFin(false)}
        />
      )}
    </main>
  )
}

// Vista elegida (agrupar y filtro): se recuerda en este móvil. Es una
// comodidad local; si el almacenamiento no está disponible, se usa la de serie.
const CLAVE_VISTA = 'mi-lista:vista-lista'
const VISTA_INICIAL = { agrupar: 'categoria', filtro: null }

function usePreferenciasVista() {
  const [preferencias, setPreferencias] = useState(() => {
    try {
      return { ...VISTA_INICIAL, ...JSON.parse(localStorage.getItem(CLAVE_VISTA) ?? '{}') }
    } catch {
      return VISTA_INICIAL
    }
  })
  const cambiar = useCallback((cambios) => {
    setPreferencias((actual) => {
      const nuevas = { ...actual, ...cambios }
      try {
        localStorage.setItem(CLAVE_VISTA, JSON.stringify(nuevas))
      } catch {
        // sin almacenamiento: la preferencia dura hasta cerrar la app
      }
      return nuevas
    })
  }, [])
  return [preferencias, cambiar]
}

function ControlesVista({ agrupar, filtro, supermercados, onAgrupar, onFiltrar }) {
  const opciones = [
    { valor: 'categoria', etiqueta: 'Categoría' },
    { valor: 'supermercado', etiqueta: 'Supermercado' },
  ]

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-texto-sec">Agrupar por</span>
        <div className="inline-flex rounded-xl border border-borde bg-tarjeta p-0.5" role="group" aria-label="Agrupar por">
          {opciones.map((o) => (
            <button
              key={o.valor}
              type="button"
              onClick={() => onAgrupar(o.valor)}
              aria-pressed={agrupar === o.valor}
              className={`min-h-9 rounded-lg px-3 font-medium transition-colors ${
                agrupar === o.valor ? 'bg-texto text-white' : 'text-texto-sec'
              }`}
            >
              {o.etiqueta}
            </button>
          ))}
        </div>
      </div>

      {/* Filtro por supermercado (solo si algún producto de la lista lo tiene) */}
      {supermercados.length > 0 && (
        <div
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none"
          role="group"
          aria-label="Ver solo un supermercado"
        >
          <ChipFiltro activo={!filtro} onClick={() => onFiltrar(null)}>
            Todos
          </ChipFiltro>
          {supermercados.map((s) => (
            <ChipFiltro
              key={s.clave}
              activo={filtro === s.clave}
              onClick={() => onFiltrar(filtro === s.clave ? null : s.clave)}
            >
              {s.clave === SIN_SUPERMERCADO ? (
                'Sin supermercado'
              ) : s.clave === CLAVE_CUALQUIERA ? (
                <span className="inline-flex items-center gap-1.5">
                  <LogoSupermercado supermercado={CUALQUIERA} tamano="sm" /> Cualquiera
                </span>
              ) : (
                <LogoSupermercado supermercado={s.supermercado} tamano="sm" conNombre />
              )}
              {s.pendientes > 0 && <span className="text-xs opacity-70">{s.pendientes}</span>}
            </ChipFiltro>
          ))}
        </div>
      )}
    </div>
  )
}

function ChipFiltro({ activo, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors ${
        activo ? 'border-texto bg-texto text-white' : 'border-borde bg-tarjeta text-texto'
      }`}
    >
      {children}
    </button>
  )
}

function Totales({ totales, filtro }) {
  const { pendiente, cogido, sinPrecio } = totales
  return (
    <section aria-label="Totales" className="grid grid-cols-2 gap-3">
      {filtro && (
        <p className="col-span-2 -mb-1 px-1 text-xs text-texto-sec">
          Totales de <span className="font-medium text-texto">{filtro}</span>
        </p>
      )}
      <div className="rounded-2xl border border-borde bg-tarjeta p-3">
        <p className="text-xs text-texto-sec">Pendiente</p>
        <p className="text-xl font-semibold tabular-nums">{formatoEuros(pendiente)}</p>
      </div>
      <div className="rounded-2xl border border-cogido bg-cogido/40 p-3">
        <p className="text-xs text-cogido-borde">Cogido</p>
        <p className="text-xl font-semibold text-cogido-borde tabular-nums">{formatoEuros(cogido)}</p>
      </div>
      {sinPrecio > 0 && (
        <p className="col-span-2 px-1 text-xs text-texto-sec">
          Faltan precios en {sinPrecio === 1 ? '1 producto' : `${sinPrecio} productos`} (no suman al total).
        </p>
      )}
    </section>
  )
}

function useAhora(intervalo = 30_000) {
  const [ahora, setAhora] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), intervalo)
    return () => clearInterval(t)
  }, [intervalo])
  return ahora
}

function FranjaCompra({ compra, onFinalizar }) {
  const ahora = useAhora()
  return (
    <section className="flex items-center gap-3 rounded-2xl border border-menta bg-menta/40 p-3">
      <ShoppingCart className="size-5 shrink-0 text-menta-borde" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold">Compra en curso</p>
        <p className="flex items-center gap-1.5 text-texto-sec">
          <span className="truncate">iniciada por {compra.iniciadaPor?.nombre ?? 'alguien'}</span>
          <Puntico miembro={compra.iniciadaPor} />
          <span className="shrink-0">{haceCuanto(compra.iniciadaAt, ahora)}</span>
        </p>
      </div>
      <button
        type="button"
        onClick={onFinalizar}
        className="min-h-11 shrink-0 rounded-xl bg-menta-borde px-3 text-sm font-semibold text-white active:scale-95"
      >
        Finalizar compra
      </button>
    </section>
  )
}

function ConfirmarFinalizar({ numCogidos, numPendientes, onCerrar }) {
  const [finalizar] = useFinalizarCompra()
  return (
    <HojaInferior titulo="¿Finalizar la compra?" onCerrar={onCerrar}>
      <div className="space-y-2 text-sm text-texto-sec">
        <p>
          Se quitan de la lista {numCogidos === 1 ? 'el producto cogido' : `los ${numCogidos} productos cogidos`}.
        </p>
        {numPendientes > 0 && (
          <p>
            {numPendientes === 1 ? 'El pendiente se queda' : `Los ${numPendientes} pendientes se quedan`} para la
            próxima.
          </p>
        )}
        <p>Los productos nuevos que ya no estén en la lista se descartan.</p>
      </div>
      <div className="mt-5 space-y-3">
        <button
          type="button"
          className="boton-principal"
          onClick={() => {
            finalizar()
            onCerrar()
          }}
        >
          Finalizar compra
        </button>
        <button type="button" className="boton-secundario" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </HojaInferior>
  )
}

function EditarItem({ item, onCerrar }) {
  const [editar] = useEditarItem()
  const [quitar] = useQuitarItem()
  const { producto } = item
  const [cantidad, setCantidad] = useState(String(item.cantidad).replace('.', ','))
  const [nota, setNota] = useState(item.nota ?? '')
  const valor = leerCantidad(cantidad)

  function guardar(e) {
    e.preventDefault()
    if (!valor) return
    editar({ itemId: item.id, cantidad: valor, nota: nota.trim() })
    onCerrar()
  }

  return (
    <HojaInferior titulo={producto.nombre} onCerrar={onCerrar}>
      <form onSubmit={guardar} className="space-y-5">
        <p className="flex items-center gap-2 text-sm text-texto-sec">
          <Puntico miembro={item.anadidoPor} />
          Lo añadió {item.anadidoPor?.nombre ?? 'un antiguo miembro'}
        </p>

        <div>
          <label htmlFor="editar-cantidad" className="etiqueta">
            Cantidad
          </label>
          <SelectorCantidad id="editar-cantidad" valor={cantidad} onChange={setCantidad} unidad={producto.unidad} />
        </div>

        <div>
          <label htmlFor="editar-nota" className="etiqueta">
            Nota <span className="font-normal text-texto-sec">(opcional)</span>
          </label>
          <input
            id="editar-nota"
            className="campo"
            maxLength={100}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
        </div>

        <button type="submit" className="boton-principal" disabled={!valor}>
          Guardar
        </button>
        <button
          type="button"
          className="boton-secundario text-rosa-borde"
          onClick={() => {
            quitar({ itemId: item.id })
            onCerrar()
          }}
        >
          <Trash2 className="size-5" aria-hidden="true" />
          Quitar de la lista
        </button>
      </form>
    </HojaInferior>
  )
}
