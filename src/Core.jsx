import { Routes, Route, Navigate, Outlet } from 'react-router-dom'
import Login from './components/Login.jsx'
import Registro from './components/Registro.jsx'
import Restablecer from './components/Restablecer.jsx'
import RutaProtegida from './components/RutaProtegida.jsx'
import Navbar from './components/Navbar.jsx'
import ListaActual from './components/ListaActual.jsx'
import Catalogo from './components/Catalogo.jsx'
import Aprobaciones from './components/Aprobaciones.jsx'
import Ajustes from './components/Ajustes.jsx'
import Avisos from './components/Avisos.jsx'
import { useAuth } from './hooks/useAuth.js'
import { useRealtime } from './hooks/useRealtime.js'

// Layout de la zona privada: contenido + Navbar inferior fija.
// Aquí vive la suscripción a Realtime mientras haya sesión.
function LayoutPrivado() {
  const { miembro } = useAuth()
  useRealtime(miembro?.household_id)

  return (
    <>
      <div className="pb-[calc(5rem+env(safe-area-inset-bottom))]">
        <Outlet />
      </div>
      <Navbar />
    </>
  )
}

export default function Core() {
  return (
    <div className="mx-auto min-h-dvh max-w-lg">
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
      <Avisos />
    </div>
  )
}
