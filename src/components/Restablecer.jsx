import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { useAuth } from '../hooks/useAuth.js'
import PantallaAuth, { BotonEnviar, Campo, CampoPassword, Mensaje } from './PantallaAuth.jsx'

// Error que deja Supabase en la URL cuando el enlace del email ha caducado o ya se usó
function errorDelEnlace() {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const query = new URLSearchParams(window.location.search)
  return hash.get('error_code') || query.get('error_code') || hash.get('error') || query.get('error')
}

// Dos modos en la misma pantalla:
//  · sin sesión → pedir el email de recuperación
//  · con sesión (al llegar desde el enlace del email) → poner la contraseña nueva
export default function Restablecer() {
  const { session, cargando } = useAuth()

  if (cargando) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <LoaderCircle className="size-8 animate-spin text-texto-sec" aria-label="Cargando" />
      </div>
    )
  }

  return session ? <NuevaPassword /> : <PedirEnlace />
}

function PedirEnlace() {
  const { pedirRestablecer } = useAuth()
  const [enlaceFallido] = useState(errorDelEnlace)
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [enviando, setEnviando] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      await pedirRestablecer(email)
      setEnviado(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <PantallaAuth titulo="Recuperar contraseña" subtitulo="Te enviaremos un enlace para crear una nueva">
      {enviado ? (
        // Mismo mensaje exista o no la cuenta: no revelamos qué emails están registrados
        <Mensaje tipo="ok">
          Si hay una cuenta con ese email, te llegará un enlace en unos minutos. Mira también en la carpeta de spam.
        </Mensaje>
      ) : (
        <form onSubmit={enviar} className="space-y-4" noValidate>
          {enlaceFallido && <Mensaje>El enlace ha caducado o ya se usó. Pide uno nuevo.</Mensaje>}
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
          <Mensaje>{error}</Mensaje>
          <BotonEnviar cargando={enviando} disabled={enviando || !email.trim()}>
            Enviar enlace
          </BotonEnviar>
        </form>
      )}
      <div className="mt-5 text-center text-sm">
        <Link to="/login" className="enlace">
          Volver a entrar
        </Link>
      </div>
    </PantallaAuth>
  )
}

function NuevaPassword() {
  const { cambiarPassword } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [listo, setListo] = useState(false)
  const [enviando, setEnviando] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    if (password.length < 10) return
    setError('')
    setEnviando(true)
    try {
      await cambiarPassword(password)
      setListo(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <PantallaAuth titulo="Nueva contraseña">
      {listo ? (
        <div className="space-y-4">
          <Mensaje tipo="ok">Contraseña cambiada.</Mensaje>
          <button type="button" className="boton-principal" onClick={() => navigate('/', { replace: true })}>
            Ir a la lista
          </button>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4" noValidate>
          <CampoPassword
            etiqueta="Contraseña nueva"
            autoComplete="new-password"
            minLength={10}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            ayuda={
              password.length > 0 && password.length < 10
                ? `Faltan ${10 - password.length} caracteres`
                : 'Mínimo 10 caracteres.'
            }
            required
          />
          <Mensaje>{error}</Mensaje>
          <BotonEnviar cargando={enviando} disabled={enviando || password.length < 10}>
            Guardar contraseña
          </BotonEnviar>
        </form>
      )}
    </PantallaAuth>
  )
}
