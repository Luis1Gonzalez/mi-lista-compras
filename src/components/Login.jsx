import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.js'
import PantallaAuth, { BotonEnviar, Campo, CampoPassword, Mensaje } from './PantallaAuth.jsx'

export default function Login() {
  const { session, cargando, iniciarSesion } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  // Al tener sesión volvemos a donde quería ir (lo guarda RutaProtegida)
  if (!cargando && session) {
    return <Navigate to={location.state?.desde ?? '/'} replace />
  }

  async function enviar(e) {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      await iniciarSesion(email, password)
    } catch (err) {
      setError(err.message)
      setEnviando(false)
    }
  }

  return (
    <PantallaAuth titulo="Mi lista de compras" subtitulo="Entra con tu cuenta">
      <form onSubmit={enviar} className="space-y-4" noValidate>
        <Campo
          etiqueta="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <CampoPassword
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Mensaje>{error}</Mensaje>
        <BotonEnviar cargando={enviando} disabled={enviando || !email || !password}>
          Entrar
        </BotonEnviar>
      </form>

      <div className="mt-5 text-center text-sm">
        <Link to="/restablecer" className="enlace">
          ¿Has olvidado tu contraseña?
        </Link>
      </div>

      <p className="mt-5 border-t border-borde pt-4 text-center text-xs text-texto-sec">
        ¿No tienes cuenta? Pide al administrador de tu casa que te enseñe el QR de invitación.
      </p>
    </PantallaAuth>
  )
}
