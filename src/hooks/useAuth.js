import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase.js'
import { borrarCacheLocal } from '../lib/persistencia.js'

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

  // Perfil en React Query: se persiste y la app abre también sin conexión
  const perfil = useQuery({
    queryKey: ['perfil', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('members')
        .select('user_id, household_id, nombre, color, rol')
        .eq('user_id', userId)
        .maybeSingle()
      if (error) throw error
      return data ?? null
    },
  })

  const iniciarSesion = useCallback(async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    if (error) throw new Error(traducirError(error))
  }, [])

  const cerrarSesion = useCallback(async () => {
    // scope local: solo cierra este dispositivo
    await supabase.auth.signOut({ scope: 'local' })
    await borrarCacheLocal(queryClient)
  }, [queryClient])

  const registrar = useCallback(
    async ({ token, nombre, email, password, nombreHogar }) => {
      const { error } = await supabase.functions.invoke('aceptar-invitacion', {
        // nombre_hogar solo cuenta con invitaciones para crear una casa nueva
        body: { token, nombre: nombre.trim(), email: email.trim().toLowerCase(), password, nombre_hogar: nombreHogar?.trim() || null },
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

  const { refetch } = perfil
  const recargarPerfil = useCallback(() => refetch(), [refetch])

  const miembro = userId ? (perfil.data ?? null) : null
  // Primera vez en este dispositivo y sin conexión: no hay perfil guardado
  const sinConexionSinCache = perfil.isPending && perfil.fetchStatus === 'paused'
  const errorPerfil =
    userId && perfil.data === undefined
      ? perfil.isError
        ? traducirError(perfil.error)
        : sinConexionSinCache
          ? 'Sin conexión. Conéctate para entrar la primera vez'
          : null
      : null
  const cargando = cargandoSesion || (userId !== null && perfil.isPending && !sinConexionSinCache)

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      miembro,
      esOwner: miembro?.rol === 'owner',
      errorPerfil,
      cargando,
      iniciarSesion,
      cerrarSesion,
      registrar,
      pedirRestablecer,
      cambiarPassword,
      recargarPerfil,
    }),
    [session, miembro, errorPerfil, cargando, iniciarSesion, cerrarSesion, registrar, pedirRestablecer, cambiarPassword, recargarPerfil],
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
      const { data, error } = await supabase
        .from('members')
        .select('user_id, nombre, color, rol, created_at')
        .order('created_at')
      if (error) throw error
      return data
    },
  })
}

// Cambiar el propio nombre (RLS + permiso de columna: solo `nombre` y solo el tuyo)
export function useCambiarNombre() {
  const queryClient = useQueryClient()
  const { user, recargarPerfil } = useAuth()

  return useMutation({
    mutationFn: async (nombre) => {
      const { error } = await supabase.from('members').update({ nombre: nombre.trim() }).eq('user_id', user.id)
      if (error) throw error
    },
    onSuccess: () => recargarPerfil(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_MIEMBROS }),
  })
}

// ---------------------------------------------------------------------
// Solo owner (la BD lo comprueba en cada RPC)
// ---------------------------------------------------------------------

export const CLAVE_INVITACIONES = ['invitaciones']

// ¿Puede invitar a crear casas nuevas? (lo decide la BD: tabla plataforma_admins)
export function useEsAdminPlataforma() {
  const { esOwner } = useAuth()
  const { data } = useQuery({
    queryKey: ['adminPlataforma'],
    enabled: esOwner,
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('es_admin_plataforma')
      if (error) throw error
      return data === true
    },
  })
  return data === true
}

// Activas: sin usar, sin revocar y sin caducar. Nunca se pide el hash.
export function useInvitaciones() {
  const { esOwner } = useAuth()
  return useQuery({
    queryKey: CLAVE_INVITACIONES,
    enabled: esOwner,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('invitaciones')
        .select('id, created_at, expira_at, tipo')
        .is('usada_at', null)
        .eq('revocada', false)
        .gt('expira_at', new Date().toISOString())
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

// Devuelve { id, token, expira_at, tipo }. El token en claro solo existe en esta respuesta.
// tipo: 'miembro' (entra en tu casa) o 'hogar' (crea su propia casa; solo admin de plataforma)
export function useCrearInvitacion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (tipo = 'miembro') => {
      const { data, error } = await supabase.rpc('crear_invitacion', { p_tipo: tipo })
      if (error) throw error
      return data
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_INVITACIONES }),
  })
}

export function useRevocarInvitacion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.rpc('revocar_invitacion', { p_id: id })
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_INVITACIONES }),
  })
}

// Borra su cuenta: se cierran todas sus sesiones y pierde el acceso al instante
export function useExpulsarMiembro() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (userId) => {
      const { error } = await supabase.rpc('expulsar_miembro', { p_user_id: userId })
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_MIEMBROS }),
  })
}
