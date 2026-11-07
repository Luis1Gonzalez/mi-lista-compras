import { Routes, Route, Navigate } from 'react-router-dom'
import Login from './components/Login.jsx'
import Registro from './components/Registro.jsx'
import Restablecer from './components/Restablecer.jsx'
import ListaActual from './components/ListaActual.jsx'
import Catalogo from './components/Catalogo.jsx'
import Aprobaciones from './components/Aprobaciones.jsx'
import Ajustes from './components/Ajustes.jsx'

// Layout y protección de rutas (RutaProtegida + Navbar) llegan en la fase 4.
export default function Core() {
  return (
    <div className="mx-auto min-h-dvh max-w-lg">
      <Routes>
        {/* Públicas */}
        <Route path="/login" element={<Login />} />
        <Route path="/unirse" element={<Registro />} />
        <Route path="/restablecer" element={<Restablecer />} />

        {/* Privadas */}
        <Route path="/" element={<ListaActual />} />
        <Route path="/catalogo" element={<Catalogo />} />
        <Route path="/aprobaciones" element={<Aprobaciones />} />
        <Route path="/ajustes" element={<Ajustes />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}
