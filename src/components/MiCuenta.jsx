import { useState } from 'react'
import { LoaderCircle, LogOut } from 'lucide-react'
import { useAuth, useCambiarNombre } from '../hooks/useAuth.js'
import { avisar, mensajeError } from '../lib/avisos.js'
import HojaInferior from './HojaInferior.jsx'
import Puntico from './Puntico.jsx'

// Tarjeta con tu puntico, email, rol, color y nombre editable
export function MiPerfil() {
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
  )
}

// Hoja "Mi cuenta" para los miembros (no tienen pestaña de Ajustes)
export default function HojaMiCuenta({ onCerrar }) {
  const { cerrarSesion } = useAuth()

  return (
    <HojaInferior titulo="Mi cuenta" onCerrar={onCerrar}>
      <div className="space-y-4">
        <MiPerfil />
        <button type="button" className="boton-secundario" onClick={cerrarSesion}>
          <LogOut className="size-5" aria-hidden="true" />
          Cerrar sesión
        </button>
      </div>
    </HojaInferior>
  )
}
