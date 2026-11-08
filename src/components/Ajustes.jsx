import { useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  House,
  Images,
  LoaderCircle,
  LogOut,
  Plus,
  Users,
  Sparkles,
  Trash2,
  TriangleAlert,
  UserMinus,
  X,
} from 'lucide-react'
import {
  useAuth,
  useExpulsarMiembro,
  useEsAdminPlataforma,
  useInvitaciones,
  useMiembros,
  useRevocarInvitacion,
} from '../hooks/useAuth.js'
import {
  useBorrarCategoria,
  useCategorias,
  useCrearCategoria,
  useLimpiarFotos,
  useProductos,
  useRenombrarCategoria,
  useReordenarCategorias,
  useUsoFotos,
} from '../hooks/useCatalogo.js'
import { avisar, mensajeError } from '../lib/avisos.js'
import { formatoFecha, haceCuanto, quedan } from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import Invitar from './Invitar.jsx'
import Puntico from './Puntico.jsx'
import { MiPerfil } from './MiCuenta.jsx'

export default function Ajustes() {
  const { esOwner, cerrarSesion } = useAuth()

  return (
    <main className="space-y-6 p-4">
      <h1 className="text-2xl font-semibold tracking-tight">Ajustes</h1>

      <Seccion titulo="Mi perfil">
        <MiPerfil />
      </Seccion>

      {esOwner && (
        <>
          <Invitaciones />
          <Miembros />
          <Categorias />
          <Fotos />
        </>
      )}

      <button type="button" className="boton-secundario" onClick={cerrarSesion}>
        <LogOut className="size-5" aria-hidden="true" />
        Cerrar sesión
      </button>
    </main>
  )
}

function Seccion({ titulo, descripcion, accion, children }) {
  return (
    <section className="space-y-2">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-texto-sec uppercase">{titulo}</h2>
          {descripcion && <p className="mt-0.5 text-xs text-texto-sec">{descripcion}</p>}
        </div>
        {accion}
      </div>
      {children}
    </section>
  )
}

// ---------------------------------------------------------------------
// Owner: invitaciones
// ---------------------------------------------------------------------
function BotonInvitar({ icono: Icono, titulo, detalle, estilo, estiloIcono, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-start gap-2 rounded-2xl border p-3 text-left active:scale-[0.98] ${estilo}`}
    >
      <span className={`flex size-10 items-center justify-center rounded-xl ${estiloIcono}`}>
        <Icono className="size-5" aria-hidden="true" />
      </span>
      <span>
        <span className="block text-sm font-semibold">{titulo}</span>
        <span className="block text-xs text-texto-sec">{detalle}</span>
      </span>
    </button>
  )
}

function Invitaciones() {
  const { data: invitaciones = [], isPending } = useInvitaciones()
  const revocar = useRevocarInvitacion()
  const adminPlataforma = useEsAdminPlataforma()
  const [invitando, setInvitando] = useState(null) // 'miembro' | 'hogar' | null

  return (
    <Seccion titulo="Invitaciones" descripcion="De un solo uso, válidas 48 h">
      {/* Dos botones bien distintos: confundirlos mete a otra familia en tu lista */}
      <div className={`grid gap-2 ${adminPlataforma ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <BotonInvitar
          icono={Users}
          titulo="Invitar a mi casa"
          detalle="Para tu familia: compartirá tu lista"
          estilo="border-menta bg-menta/30"
          estiloIcono="bg-menta text-menta-borde"
          onClick={() => setInvitando('miembro')}
        />
        {adminPlataforma && (
          <BotonInvitar
            icono={House}
            titulo="Invitar a crear su casa"
            detalle="Para otra familia: tendrá su propia lista"
            estilo="border-celeste bg-celeste/30"
            estiloIcono="bg-celeste text-celeste-borde"
            onClick={() => setInvitando('hogar')}
          />
        )}
      </div>
      <div className="rounded-2xl border border-borde bg-tarjeta">
        {isPending ? (
          <div className="flex justify-center p-4">
            <LoaderCircle className="size-5 animate-spin text-texto-sec" />
          </div>
        ) : invitaciones.length === 0 ? (
          <p className="p-4 text-sm text-texto-sec">No hay invitaciones activas.</p>
        ) : (
          <ul className="divide-y divide-borde">
            {invitaciones.map((inv) => (
              <li key={inv.id} className="flex items-center gap-3 py-2 pr-2 pl-4">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">
                    {inv.tipo === 'hogar' ? 'Casa nueva' : 'A tu casa'}
                    <span className="font-normal text-texto-sec"> · creada {haceCuanto(inv.created_at)}</span>
                  </p>
                  <p className="text-xs text-texto-sec">
                    Caduca en {quedan(inv.expira_at)} · {formatoFecha(inv.expira_at)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={revocar.isPending && revocar.variables === inv.id}
                  onClick={() =>
                    revocar.mutate(inv.id, {
                      onSuccess: () => avisar('Invitación revocada'),
                      onError: (e) => avisar(mensajeError(e), 'error'),
                    })
                  }
                  className="flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-medium text-rosa-borde disabled:opacity-50"
                >
                  <X className="size-4" /> Revocar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {invitando && (
        <Invitar
          key={invitando}
          tipo={invitando}
          puedeCrearCasas={adminPlataforma}
          onCambiarTipo={setInvitando}
          onCerrar={() => setInvitando(null)}
        />
      )}
    </Seccion>
  )
}

// ---------------------------------------------------------------------
// Owner: miembros
// ---------------------------------------------------------------------
function Miembros() {
  const { user } = useAuth()
  const { data: miembros = [], isPending } = useMiembros()
  const [expulsando, setExpulsando] = useState(null)

  return (
    <Seccion titulo="Miembros" descripcion={`${miembros.length} de 5`}>
      <div className="rounded-2xl border border-borde bg-tarjeta">
        {isPending ? (
          <div className="flex justify-center p-4">
            <LoaderCircle className="size-5 animate-spin text-texto-sec" />
          </div>
        ) : (
          <ul className="divide-y divide-borde">
            {miembros.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 py-2 pr-2 pl-4">
                <Puntico miembro={m} tamano="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {m.nombre}
                    {m.user_id === user?.id && <span className="font-normal text-texto-sec"> (tú)</span>}
                  </p>
                  <p className="text-xs text-texto-sec">{m.rol === 'owner' ? 'Administrador' : 'Miembro'}</p>
                </div>
                {m.rol !== 'owner' && (
                  <button
                    type="button"
                    onClick={() => setExpulsando(m)}
                    className="flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-medium text-rosa-borde"
                  >
                    <UserMinus className="size-4" /> Expulsar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {expulsando && <ConfirmarExpulsar miembro={expulsando} onCerrar={() => setExpulsando(null)} />}
    </Seccion>
  )
}

function ConfirmarExpulsar({ miembro, onCerrar }) {
  const expulsar = useExpulsarMiembro()

  return (
    <HojaInferior titulo={`¿Expulsar a ${miembro.nombre}?`} onCerrar={onCerrar}>
      <div className="space-y-2 text-sm text-texto-sec">
        <p>Se borrará su cuenta y perderá el acceso al momento, en todos sus dispositivos.</p>
        <p>Lo que haya añadido a la lista se queda. Si quiere volver, tendrás que invitarle de nuevo.</p>
      </div>
      {expulsar.error && <p className="mt-3 text-sm text-rosa-borde">{mensajeError(expulsar.error)}</p>}
      <div className="mt-5 space-y-3">
        <button
          type="button"
          className="boton-principal bg-rosa-borde"
          disabled={expulsar.isPending}
          onClick={() =>
            expulsar.mutate(miembro.user_id, {
              onSuccess: () => {
                avisar(`${miembro.nombre} ya no tiene acceso`)
                onCerrar()
              },
            })
          }
        >
          {expulsar.isPending && <LoaderCircle className="size-5 animate-spin" />}
          Expulsar
        </button>
        <button type="button" className="boton-secundario" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </HojaInferior>
  )
}

// ---------------------------------------------------------------------
// Owner: categorías (crear, renombrar, borrar y ordenar como los pasillos)
// ---------------------------------------------------------------------
function Categorias() {
  const { data: categorias = [] } = useCategorias()
  const { data: productos = [] } = useProductos()
  const reordenar = useReordenarCategorias()
  // Las categorías son comunes a todas las casas: borrar solo el admin
  const adminPlataforma = useEsAdminPlataforma()
  const [editando, setEditando] = useState(null) // { categoria } | { nueva: true }
  const [borrando, setBorrando] = useState(null)

  const productosPorCategoria = useMemo(() => {
    const cuenta = new Map()
    productos.forEach((p) => cuenta.set(p.category_id, (cuenta.get(p.category_id) ?? 0) + 1))
    return cuenta
  }, [productos])

  function mover(indice, delta) {
    const ids = categorias.map((c) => c.id)
    const destino = indice + delta
    if (destino < 0 || destino >= ids.length) return
    ;[ids[indice], ids[destino]] = [ids[destino], ids[indice]]
    reordenar.mutate(ids, { onError: (e) => avisar(mensajeError(e), 'error') })
  }

  return (
    <Seccion
      titulo="Categorías"
      descripcion="Comunes a todas las casas. El orden es solo el tuyo: ponlas como los pasillos de tu súper"
      accion={
        <button
          type="button"
          onClick={() => setEditando({ nueva: true })}
          className="flex min-h-11 items-center gap-1.5 rounded-xl bg-texto px-3.5 text-sm font-semibold text-white active:scale-95"
        >
          <Plus className="size-4" /> Nueva
        </button>
      }
    >
      <ol className="divide-y divide-borde rounded-2xl border border-borde bg-tarjeta">
        {categorias.map((c, i) => {
          const num = productosPorCategoria.get(c.id) ?? 0
          return (
            <li key={c.id} className="flex items-center gap-1 py-1 pr-1 pl-3">
              <button
                type="button"
                onClick={() => setEditando({ categoria: c })}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left"
                aria-label={`Renombrar ${c.nombre}`}
              >
                <span className="w-5 shrink-0 text-sm text-texto-sec tabular-nums">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate font-medium capitalize">{c.nombre}</span>
                  <span className="block text-xs text-texto-sec">
                    {num === 0 ? 'Sin productos' : `${num} producto${num > 1 ? 's' : ''}`}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => mover(i, -1)}
                disabled={i === 0}
                aria-label={`Subir ${c.nombre}`}
                className="flex size-11 items-center justify-center rounded-xl text-texto disabled:opacity-25"
              >
                <ChevronUp className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => mover(i, 1)}
                disabled={i === categorias.length - 1}
                aria-label={`Bajar ${c.nombre}`}
                className="flex size-11 items-center justify-center rounded-xl text-texto disabled:opacity-25"
              >
                <ChevronDown className="size-5" />
              </button>
              {adminPlataforma && (
                <button
                  type="button"
                  onClick={() => setBorrando(c)}
                  disabled={categorias.length <= 1}
                  aria-label={`Borrar ${c.nombre}`}
                  className="flex size-11 items-center justify-center rounded-xl text-rosa-borde disabled:opacity-25"
                >
                  <Trash2 className="size-5" />
                </button>
              )}
            </li>
          )
        })}
      </ol>

      {editando && (
        <FormCategoria categoria={editando.categoria} categorias={categorias} onCerrar={() => setEditando(null)} />
      )}
      {borrando && (
        <ConfirmarBorrarCategoria
          categoria={borrando}
          categorias={categorias}
          numProductos={productosPorCategoria.get(borrando.id) ?? 0}
          onCerrar={() => setBorrando(null)}
        />
      )}
    </Seccion>
  )
}

// Crear (sin categoria) o renombrar
function FormCategoria({ categoria, categorias, onCerrar }) {
  const crear = useCrearCategoria()
  const renombrar = useRenombrarCategoria()
  const mutacion = categoria ? renombrar : crear
  const [nombre, setNombre] = useState(categoria?.nombre ?? '')

  const limpio = nombre.trim().toLowerCase()
  const repetida = categorias.some((c) => c.id !== categoria?.id && c.nombre === limpio)
  const valido = limpio.length >= 1 && limpio.length <= 30 && !repetida && limpio !== categoria?.nombre

  function enviar(e) {
    e.preventDefault()
    if (!valido || mutacion.isPending) return
    const vars = categoria ? { id: categoria.id, nombre: limpio } : limpio
    mutacion.mutate(vars, {
      onSuccess: () => {
        avisar(categoria ? 'Categoría renombrada' : `Categoría «${limpio}» creada`)
        onCerrar()
      },
    })
  }

  return (
    <HojaInferior titulo={categoria ? 'Renombrar categoría' : 'Nueva categoría'} onCerrar={onCerrar}>
      <form onSubmit={enviar} className="space-y-4">
        <div>
          <label htmlFor="nombre-categoria" className="etiqueta">
            Nombre
          </label>
          <input
            id="nombre-categoria"
            className="campo"
            maxLength={30}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej.: lácteos"
            autoComplete="off"
          />
          {repetida && <p className="mt-1.5 text-sm text-rosa-borde">Ya hay una categoría con ese nombre.</p>}
          {!categoria && (
            <p className="mt-1.5 text-xs text-texto-sec">
              La verán todas las casas. Se añade al final de tu orden; luego puedes subirla con las flechas.
            </p>
          )}
        </div>
        {mutacion.error && <p className="text-sm text-rosa-borde">{mensajeError(mutacion.error)}</p>}
        <button type="submit" className="boton-principal" disabled={!valido || mutacion.isPending}>
          {mutacion.isPending && <LoaderCircle className="size-5 animate-spin" />}
          {categoria ? 'Guardar' : 'Crear categoría'}
        </button>
      </form>
    </HojaInferior>
  )
}

// Si tiene productos hay que elegir a dónde pasarlos: nunca quedan huérfanos
function ConfirmarBorrarCategoria({ categoria, categorias, numProductos, onCerrar }) {
  const borrar = useBorrarCategoria()
  const otras = categorias.filter((c) => c.id !== categoria.id)
  const porDefecto = otras.find((c) => c.nombre === 'general') ?? otras[0]
  const [destino, setDestino] = useState(porDefecto?.id ?? '')
  const nombreDestino = otras.find((c) => c.id === destino)?.nombre

  function confirmar() {
    borrar.mutate(
      { id: categoria.id, destino: numProductos > 0 ? destino : null },
      {
        onSuccess: (res) => {
          const n = res?.movidos ?? 0
          avisar(
            n > 0
              ? `«${categoria.nombre}» borrada. ${n} producto${n > 1 ? 's pasan' : ' pasa'} a «${nombreDestino}»`
              : `«${categoria.nombre}» borrada`,
          )
          onCerrar()
        },
      },
    )
  }

  return (
    <HojaInferior titulo={`¿Borrar «${categoria.nombre}»?`} onCerrar={onCerrar}>
      <div className="space-y-4">
        {numProductos > 0 ? (
          <>
            <p className="flex items-start gap-2 rounded-xl bg-amarillo/50 p-3 text-sm text-amarillo-borde">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Tiene {numProductos} producto{numProductos > 1 ? 's' : ''} del catálogo común. Para que no se queden sin
              categoría, se pasarán a la que elijas, también para las demás casas.
            </p>
            <div>
              <label htmlFor="destino-categoria" className="etiqueta">
                Pasar sus productos a
              </label>
              <select
                id="destino-categoria"
                className="campo capitalize"
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
              >
                {otras.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          </>
        ) : (
          <p className="text-sm text-texto-sec">No tiene productos, así que no afecta a nada más.</p>
        )}

        {borrar.error && <p className="text-sm text-rosa-borde">{mensajeError(borrar.error)}</p>}

        <button
          type="button"
          className="boton-principal bg-rosa-borde"
          disabled={borrar.isPending || (numProductos > 0 && !destino)}
          onClick={confirmar}
        >
          {borrar.isPending && <LoaderCircle className="size-5 animate-spin" />}
          {numProductos > 0 ? 'Mover productos y borrar' : 'Borrar'}
        </button>
        <button type="button" className="boton-secundario" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </HojaInferior>
  )
}

// ---------------------------------------------------------------------
// Owner: espacio de las fotos y limpieza de las que no usa nadie
// ---------------------------------------------------------------------
function Fotos() {
  const { data: uso, isPending } = useUsoFotos()
  const limpiar = useLimpiarFotos()
  const mb = uso ? (Number(uso.bytes) / (1024 * 1024)).toLocaleString('es-ES', { maximumFractionDigits: 1 }) : null

  function lanzarLimpieza() {
    limpiar.mutate(undefined, {
      onSuccess: (n) =>
        avisar(n ? `${n} foto${n > 1 ? 's' : ''} sin usar borrada${n > 1 ? 's' : ''}` : 'No había fotos sin usar'),
      onError: (e) => avisar(mensajeError(e), 'error'),
    })
  }

  return (
    <Seccion titulo="Fotos" descripcion="Las que no usa ningún producto se borran solas una vez al día">
      <div className="flex items-center gap-3 rounded-2xl border border-borde bg-tarjeta p-4">
        <Images className="size-6 shrink-0 text-texto-sec" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm">
          {isPending ? (
            'Calculando…'
          ) : uso ? (
            <>
              <span className="font-medium">
                {uso.fotos} foto{uso.fotos === 1 ? '' : 's'}
              </span>{' '}
              <span className="text-texto-sec">· {mb} MB de 1 GB gratis</span>
            </>
          ) : (
            <span className="text-texto-sec">No disponible sin conexión</span>
          )}
        </p>
        <button
          type="button"
          disabled={limpiar.isPending}
          onClick={lanzarLimpieza}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-borde px-3 text-sm font-medium disabled:opacity-60"
        >
          {limpiar.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          Limpiar
        </button>
      </div>
    </Seccion>
  )
}
