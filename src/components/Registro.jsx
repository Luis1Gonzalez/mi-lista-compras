import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.js'
import PantallaAuth, { BotonEnviar, Campo, CampoPassword, Mensaje } from './PantallaAuth.jsx'

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Registro() {
  const { session, miembro, cargando, registrar, cerrarSesion } = useAuth()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const tokenValido = /^[0-9a-f]{64}$/.test(token)
  // Invitación para crear una casa nueva. Es solo para la pantalla: el tipo real
  // lo decide la invitación guardada en la BD.
  const casaNueva = params.get('nueva') === '1'

  const [nombre, setNombre] = useState('')
  const [nombreHogar, setNombreHogar] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [completado, setCompletado] = useState(false)

  if (completado && session) return <Navigate to="/" replace />

  if (!tokenValido) {
    return (
      <PantallaAuth titulo="Unirse al hogar">
        <p className="text-center text-sm text-texto-sec">
          Para crear una cuenta necesitas escanear el QR de invitación que genera el administrador de tu casa.
        </p>
        <Link to="/login" className="boton-secundario mt-5">
          Ya tengo cuenta
        </Link>
      </PantallaAuth>
    )
  }

  // Alguien con sesión abierta escanea un QR (p. ej. para registrar a otra persona en este móvil)
  if (!cargando && session && !enviando) {
    return (
      <PantallaAuth titulo="Ya has iniciado sesión">
        <p className="text-center text-sm text-texto-sec">
          Estás dentro como <strong className="text-texto">{miembro?.nombre ?? session.user.email}</strong>. Para usar
          esta invitación con otra cuenta, cierra sesión primero.
        </p>
        <div className="mt-5 space-y-3">
          <Link to="/" className="boton-principal">
            Ir a la lista
          </Link>
          <button type="button" className="boton-secundario" onClick={cerrarSesion}>
            Cerrar sesión
          </button>
        </div>
      </PantallaAuth>
    )
  }

  const nombreLimpio = nombre.trim()
  const formularioValido =
    nombreLimpio.length >= 1 && nombreLimpio.length <= 40 && EMAIL_VALIDO.test(email.trim()) && password.length >= 10

  async function enviar(e) {
    e.preventDefault()
    if (!formularioValido) return
    setError('')
    setEnviando(true)
    try {
      await registrar({ token, nombre, email, password, nombreHogar: casaNueva ? nombreHogar : null })
      setCompletado(true)
    } catch (err) {
      setError(err.message)
      setEnviando(false)
    }
  }

  return (
    <PantallaAuth
      titulo={casaNueva ? 'Crea tu casa' : 'Unirse al hogar'}
      subtitulo={
        casaNueva
          ? 'Crea tu cuenta y tu lista. Luego podrás invitar a tu familia desde Ajustes'
          : 'Crea tu cuenta para usar la lista de la casa'
      }
    >
      <form onSubmit={enviar} className="space-y-4" noValidate>
        <Campo
          etiqueta="Tu nombre"
          autoComplete="given-name"
          maxLength={40}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          ayuda="Así te verán los demás en la lista."
          required
        />
        {casaNueva && (
          <Campo
            etiqueta="Nombre de tu casa"
            maxLength={60}
            value={nombreHogar}
            onChange={(e) => setNombreHogar(e.target.value)}
            placeholder={nombre.trim() ? `Casa de ${nombre.trim()}` : 'Ej.: Casa de los García'}
            ayuda="Opcional. Si lo dejas vacío se llamará «Casa de» y tu nombre."
          />
        )}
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
        <BotonEnviar cargando={enviando} disabled={enviando || !formularioValido}>
          {casaNueva ? 'Crear cuenta y casa' : 'Crear cuenta'}
        </BotonEnviar>
      </form>
      <div className="mt-5 text-center text-sm">
        <Link to="/login" className="enlace">
          Ya tengo cuenta
        </Link>
      </div>
    </PantallaAuth>
  )
}
