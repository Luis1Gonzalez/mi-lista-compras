import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate, Outlet } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import Login from './components/Login.jsx'
import RutaProtegida from './components/RutaProtegida.jsx'
import Navbar from './components/Navbar.jsx'
import ListaActual from './components/ListaActual.jsx'
import Catalogo from './components/Catalogo.jsx'
import Avisos from './components/Avisos.jsx'
import EstadoConexion from './components/EstadoConexion.jsx'
import { useAuth } from './hooks/useAuth.js'
import { useRealtime } from './hooks/useRealtime.js'

// Pantallas de uso ocasional: se cargan al entrar en ellas (el service worker
// las tiene igualmente precacheadas, así que también abren sin conexión)
const Registro = lazy(() => import('./components/Registro.jsx'))
const Restablecer = lazy(() => import('./components/Restablecer.jsx'))
const Aprobaciones = lazy(() => import('./components/Aprobaciones.jsx'))
const Ajustes = lazy(() => import('./components/Ajustes.jsx'))

function Cargando() {
  return (
    <div className="flex justify-center py-24">
      <LoaderCircle className="size-8 animate-spin text-texto-sec" aria-label="Cargando" />
    </div>
  )
}

// Layout de la zona privada: contenido + Navbar inferior fija.
// Aquí vive la suscripción a Realtime mientras haya sesión.
function LayoutPrivado() {
  const { miembro } = useAuth()
  useRealtime(miembro?.household_id)

  return (
    <>
      <EstadoConexion />
      <div className="pb-[calc(5rem+env(safe-area-inset-bottom))]">
        <Suspense fallback={<Cargando />}>
          <Outlet />
        </Suspense>
      </div>
      <Navbar />
    </>
  )
}

export default function Core() {
  return (
    <div className="mx-auto min-h-dvh max-w-lg">
      <Suspense fallback={<Cargando />}>
        <Routes>
          {/* Públicas */}
          <Route path="/login" element={<Login />} />
          <Route path="/unirse" element={<Registro />} />
          <Route path="/restablecer" element={<Restablecer />} />

          {/* Privadas */}
          <Route element={<RutaProtegida />}>
            <Route element={<LayoutPrivado />}>
              <Route path="/" element={<ListaActual />} />
              <Route path="/catalogo" element={<Catalogo />} />
              <Route
                path="/aprobaciones"
                element={
                  <RutaProtegida soloOwner>
                    <Aprobaciones />
                  </RutaProtegida>
                }
              />
              <Route path="/ajustes" element={<Ajustes />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Avisos />
    </div>
  )
}
