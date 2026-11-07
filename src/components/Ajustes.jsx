import { useState } from 'react'
import { ChevronDown, ChevronUp, LoaderCircle, LogOut, QrCode, UserMinus, X } from 'lucide-react'
import {
  useAuth,
  useCambiarNombre,
  useExpulsarMiembro,
  useInvitaciones,
  useMiembros,
  useRevocarInvitacion,
} from '../hooks/useAuth.js'
import { useCategorias, useReordenarCategorias } from '../hooks/useCatalogo.js'
import { avisar, mensajeError } from '../lib/avisos.js'
import { formatoFecha, haceCuanto, quedan } from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import Invitar from './Invitar.jsx'
import Puntico from './Puntico.jsx'

export default function Ajustes() {
  const { esOwner, cerrarSesion } = useAuth()

  return (
    <main className="space-y-6 p-4">
      <h1 className="text-2xl font-semibold tracking-tight">Ajustes</h1>

      <MiPerfil />

      {esOwner && (
        <>
          <Invitaciones />
          <Miembros />
          <OrdenCategorias />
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
// Todos: nombre y color
// ---------------------------------------------------------------------
function MiPerfil() {
  const { miembro, user, esOwner } = useAuth()
  const cambiar = useCambiarNombre()
  const [nombre, setNombre] = useState(miembro?.nombre ?? '')
  const limpio = nombre.trim()
  const cambiado = limpio !== miembro?.nombre
  const valido = limpio.length >= 1 && limpio.length <= 40

  function guardar(e) {
    e.preventDefault()
    if (!cambiado || !valido) return
    cambiar.mutate(limpio, { onSuccess: () => avisar('Nombre cambiado') })
  }

  return (
    <Seccion titulo="Mi perfil">
      <div className="space-y-4 rounded-2xl border border-borde bg-tarjeta p-4">
        <div className="flex items-center gap-3">
          <Puntico miembro={{ ...miembro, nombre: limpio || miembro?.nombre }} tamano="lg" />
          <div className="min-w-0">
            <p className="truncate text-sm text-texto-sec">{user?.email}</p>
            <p className="text-xs text-texto-sec">
              {esOwner ? 'Administrador' : 'Miembro'} · color <span className="font-medium">{miembro?.color}</span>{' '}
              (asignado automáticamente)
            </p>
          </div>
        </div>

        <form onSubmit={guardar} className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="mi-nombre" className="etiqueta">
              Tu nombre
            </label>
            <input
              id="mi-nombre"
              className="campo"
              maxLength={40}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              autoComplete="given-name"
            />
          </div>
          {cambiado && (
            <button
              type="submit"
              disabled={!valido || cambiar.isPending}
              className="min-h-12 shrink-0 rounded-xl bg-texto px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {cambiar.isPending ? <LoaderCircle className="size-5 animate-spin" /> : 'Guardar'}
            </button>
          )}
        </form>
        {cambiar.error && <p className="text-sm text-rosa-borde">{mensajeError(cambiar.error)}</p>}
      </div>
    </Seccion>
  )
}

// ---------------------------------------------------------------------
// Owner: invitaciones
// ---------------------------------------------------------------------
function Invitaciones() {
  const { data: invitaciones = [], isPending } = useInvitaciones()
  const revocar = useRevocarInvitacion()
  const [invitando, setInvitando] = useState(false)

  return (
    <Seccion
      titulo="Invitaciones"
      descripcion="QR de un solo uso, válidos 48 h"
      accion={
        <button
          type="button"
          onClick={() => setInvitando(true)}
          className="flex min-h-11 items-center gap-1.5 rounded-xl bg-texto px-3.5 text-sm font-semibold text-white active:scale-95"
        >
          <QrCode className="size-4" /> Invitar
        </button>
      }
    >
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
                  <p className="font-medium">Creada {haceCuanto(inv.created_at)}</p>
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
      {invitando && <Invitar onCerrar={() => setInvitando(false)} />}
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
// Owner: orden de categorías (orden de pasillos en la lista)
// ---------------------------------------------------------------------
function OrdenCategorias() {
  const { data: categorias = [] } = useCategorias()
  const reordenar = useReordenarCategorias()

  function mover(indice, delta) {
    const ids = categorias.map((c) => c.id)
    const destino = indice + delta
    if (destino < 0 || destino >= ids.length) return
    ;[ids[indice], ids[destino]] = [ids[destino], ids[indice]]
    reordenar.mutate(ids, { onError: (e) => avisar(mensajeError(e), 'error') })
  }

  return (
    <Seccion titulo="Orden de categorías" descripcion="Así aparecen en la lista: ponlas en el orden de los pasillos">
      <ol className="divide-y divide-borde rounded-2xl border border-borde bg-tarjeta">
        {categorias.map((c, i) => (
          <li key={c.id} className="flex items-center gap-2 py-1 pr-1 pl-4">
            <span className="w-5 text-sm text-texto-sec tabular-nums">{i + 1}</span>
            <span className="flex-1 font-medium capitalize">{c.nombre}</span>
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
          </li>
        ))}
      </ol>
    </Seccion>
  )
}
