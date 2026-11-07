import { LogOut } from 'lucide-react'
import { useAuth } from '../hooks/useAuth.js'

// Versión mínima para poder cerrar sesión. El resto de Ajustes llega en la fase 8.
export default function Ajustes() {
  const { miembro, user, esOwner, cerrarSesion } = useAuth()

  return (
    <main className="space-y-4 p-4">
      <h1 className="text-xl font-semibold">Ajustes</h1>

      <section className="rounded-2xl border border-borde bg-tarjeta p-4">
        <p className="font-medium">{miembro?.nombre}</p>
        <p className="text-sm text-texto-sec">{user?.email}</p>
        <p className="mt-1 text-xs text-texto-sec">{esOwner ? 'Administrador' : 'Miembro'}</p>
      </section>

      <button type="button" className="boton-secundario" onClick={cerrarSesion}>
        <LogOut className="size-5" aria-hidden="true" />
        Cerrar sesión
      </button>
    </main>
  )
}
