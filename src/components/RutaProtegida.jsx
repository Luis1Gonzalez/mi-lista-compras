import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { useAuth } from '../hooks/useAuth.js'
import PantallaAuth from './PantallaAuth.jsx'

// Solo controla la experiencia de uso. La seguridad real está en RLS/RPC.
export default function RutaProtegida({ soloOwner = false, children }) {
  const { session, miembro, esOwner, cargando, errorPerfil, cerrarSesion, recargarPerfil } = useAuth()
  const location = useLocation()

  if (cargando) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <LoaderCircle className="size-8 animate-spin text-texto-sec" aria-label="Cargando" />
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ desde: location.pathname + location.search }} />
  }

  if (errorPerfil) {
    return (
      <PantallaAuth titulo="No se ha podido cargar tu perfil">
        <p className="text-center text-sm text-texto-sec">{errorPerfil}</p>
        <button type="button" className="boton-principal mt-5" onClick={recargarPerfil}>
          Reintentar
        </button>
      </PantallaAuth>
    )
  }

  // Cuenta sin hogar: p. ej. alguien expulsado con la sesión aún abierta
  if (!miembro) {
    return (
      <PantallaAuth titulo="Sin acceso">
        <p className="text-center text-sm text-texto-sec">
          Tu cuenta no pertenece a ningún hogar. Si crees que es un error, habla con el administrador de tu casa.
        </p>
        <button type="button" className="boton-secundario mt-5" onClick={cerrarSesion}>
          Cerrar sesión
        </button>
      </PantallaAuth>
    )
  }

  if (soloOwner && !esOwner) {
    return <Navigate to="/" replace />
  }

  return children ?? <Outlet />
}
