import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase.js'

export const CLAVE_MIEMBROS = ['miembros']

const AuthContext = createContext(null)

// Mensajes de Supabase Auth → español
const MENSAJES = [
  [/invalid login credentials/i, 'Email o contraseña incorrectos'],
  [/email not confirmed/i, 'Tu email no está confirmado'],
  [/rate limit|too many|security purposes/i, 'Demasiados intentos. Espera unos minutos y vuelve a probar'],
  [/password should be|weak password|at least/i, 'La contraseña debe tener al menos 10 caracteres'],
  [/same password|different from the old/i, 'La nueva contraseña tiene que ser distinta de la anterior'],
  [/session.*missing|expired|invalid.*token/i, 'El enlace ha caducado. Pide uno nuevo'],
  [/failed to fetch|network|load failed/i, 'Sin conexión. Revisa la señal y vuelve a intentarlo'],
]

export function traducirError(error) {
  const texto = error?.message ?? String(error ?? '')
  const encontrado = MENSAJES.find(([patron]) => patron.test(texto))
  return encontrado ? encontrado[1] : 'Algo ha fallado. Vuelve a intentarlo'
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState(null)
  const [cargandoSesion, setCargandoSesion] = useState(true)
  // Guardamos para qué usuario se cargó el perfil, así sabemos si está pendiente
  const [perfil, setPerfil] = useState({ userId: null, miembro: null, error: null })

  useEffect(() => {
    // onAuthStateChange emite INITIAL_SESSION al suscribirse, no hace falta getSession().
    // No se llama a Supabase dentro del callback: puede bloquear el cliente.
    const { data } = supabase.auth.onAuthStateChange((_evento, nueva) => {
      setSession(nueva)
      setCargandoSesion(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id ?? null

  const cargarPerfil = useCallback(async (uid) => {
    const { data, error } = await supabase
      .from('members')
      .select('user_id, household_id, nombre, color, rol')
      .eq('user_id', uid)
      .maybeSingle()
    if (error) console.error('Cargar perfil:', error.message)
    setPerfil({ userId: uid, miembro: data ?? null, error: error ? traducirError(error) : null })
  }, [])

  useEffect(() => {
    if (userId) cargarPerfil(userId)
  }, [userId, cargarPerfil])

  const iniciarSesion = useCallback(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    if (error) throw new Error(traducirError(error))
  }, [])

  const cerrarSesion = useCallback(async () => {
    // scope local: solo cierra este dispositivo
    await supabase.auth.signOut({ scope: 'local' })
    setPerfil({ userId: null, miembro: null, error: null })
    queryClient.clear()
    // Fase 9: borrar también la persistencia de IndexedDB
  }, [queryClient])

  const registrar = useCallback(
    async ({ token, nombre, email, password }) => {
      const { error } = await supabase.functions.invoke('aceptar-invitacion', {
        body: { token, nombre: nombre.trim(), email: email.trim().toLowerCase(), password },
      })
      if (error) {
        if (error.name === 'FunctionsFetchError') {
          throw new Error('Sin conexión. Revisa la señal y vuelve a intentarlo')
        }
        let mensaje = 'No se ha podido completar el registro'
        try {
          const cuerpo = await error.context?.json()
          if (cuerpo?.error) mensaje = cuerpo.error
        } catch {
          // respuesta sin JSON: dejamos el mensaje genérico
        }
        throw new Error(mensaje)
      }
      await iniciarSesion(email, password)
    },
    [iniciarSesion],
  )

  const pedirRestablecer = useCallback(async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/restablecer`,
    })
    if (error) throw new Error(traducirError(error))
  }, [])

  const cambiarPassword = useCallback(async (password) => {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw new Error(traducirError(error))
  }, [])

  const recargarPerfil = useCallback(() => {
    if (userId) return cargarPerfil(userId)
  }, [userId, cargarPerfil])

  const perfilAlDia = perfil.userId === userId
  const miembro = perfilAlDia ? perfil.miembro : null

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      miembro,
      esOwner: miembro?.rol === 'owner',
      errorPerfil: perfilAlDia ? perfil.error : null,
      cargando: cargandoSesion || (userId !== null && !perfilAlDia),
      iniciarSesion,
      cerrarSesion,
      registrar,
      pedirRestablecer,
      cambiarPassword,
      recargarPerfil,
    }),
    [session, miembro, perfilAlDia, perfil.error, cargandoSesion, userId, iniciarSesion, cerrarSesion, registrar, pedirRestablecer, cambiarPassword, recargarPerfil],
  )

  return createElement(AuthContext.Provider, { value }, children)
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}

// Miembros del hogar (para el puntico de color y los nombres)
export function useMiembros() {
  return useQuery({
    queryKey: CLAVE_MIEMBROS,
    queryFn: async () => {
      const { data, error } = await supabase.from('members').select('user_id, nombre, color, rol')
      if (error) throw error
      return data
    },
  })
}
