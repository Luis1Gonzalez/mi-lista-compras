import { lazy, Suspense, useEffect, useRef } from 'react'
import { Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import Login from './components/Login.jsx'
import RutaProtegida from './components/RutaProtegida.jsx'
import Navbar from './components/Navbar.jsx'
import ListaActual from './components/ListaActual.jsx'
import Avisos from './components/Avisos.jsx'
import EstadoConexion from './components/EstadoConexion.jsx'
import { useAuth } from './hooks/useAuth.js'
import { useRealtime } from './hooks/useRealtime.js'
import { useLimpiezaAutomatica } from './hooks/useCatalogo.js'

// Pantallas de uso ocasional: se cargan al entrar en ellas (el service worker
// las tiene igualmente precacheadas, así que también abren sin conexión)
const Registro = lazy(() => import('./components/Registro.jsx'))
const Restablecer = lazy(() => import('./components/Restablecer.jsx'))
const Catalogo = lazy(() => import('./components/Catalogo.jsx'))
const Aprobaciones = lazy(() => import('./components/Aprobaciones.jsx'))
const Ajustes = lazy(() => import('./components/Ajustes.jsx'))

function Cargando() {
  return (
    <div className="flex justify-center py-24">
      <LoaderCircle className="size-8 animate-spin text-texto-sec" aria-label="Cargando" />
    </div>
  )
}

// Layout de la zona privada: una columna del alto exacto de la pantalla, con
// el contenido desplazable en medio y la Navbar como parte del diseño (no
// `position: fixed`, que en iPhone se descoloca al cerrar el teclado o al
// cambiar la altura de la pantalla). La Navbar solo la ve el owner.
// Aquí viven, mientras haya sesión, Realtime y el barrido diario de fotos.
function LayoutPrivado() {
  const { miembro, esOwner } = useAuth()
  const { pathname } = useLocation()
  const contenidoRef = useRef(null)
  useRealtime(miembro?.household_id)
  useLimpiezaAutomatica()

  // Cada pestaña empieza arriba (el contenedor desplazable es compartido)
  useEffect(() => {
    contenidoRef.current?.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="flex h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <EstadoConexion />
      <div
        ref={contenidoRef}
        className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${esOwner ? '' : 'pb-[env(safe-area-inset-bottom)]'}`}
      >
        <Suspense fallback={<Cargando />}>
          <Outlet />
        </Suspense>
      </div>
      {esOwner && <Navbar />}
    </div>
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
              {/* Solo owner (un miembro que entre por URL vuelve a la Lista) */}
              <Route element={<RutaProtegida soloOwner />}>
                <Route path="/catalogo" element={<Catalogo />} />
                <Route path="/aprobaciones" element={<Aprobaciones />} />
                <Route path="/ajustes" element={<Ajustes />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Avisos />
    </div>
  )
}
