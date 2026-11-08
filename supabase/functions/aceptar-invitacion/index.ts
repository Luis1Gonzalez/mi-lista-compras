// Edge Function: aceptar-invitacion
// Alta de un miembro nuevo a partir del token del QR.
//
// Secrets que usa:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY → los inyecta Supabase automáticamente
//   SERVICE_ROLE_KEY (opcional)             → solo si tu proyecto no tiene la service_role "legacy"
//   ALLOWED_ORIGINS                          → orígenes permitidos para CORS, separados por comas
//
// Se despliega con --no-verify-jwt: quien se registra aún no tiene sesión.

import { createClient } from 'npm:@supabase/supabase-js@2.119.0'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

// Mensaje único para cualquier fallo de la invitación o del alta:
// no revela si el token existe, si caducó o si el email ya está registrado.
const ERROR_GENERICO = 'No se ha podido completar el registro. Pide una invitación nueva o revisa los datos.'

function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
  }
  return headers
}

function responder(status: number, body: unknown, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
  })
}

async function sha256Hex(texto: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

type Datos = { token: string; nombre: string; email: string; password: string; nombreHogar: string | null }

// Devuelve los datos limpios o un mensaje de error de validación.
function validar(body: unknown): Datos | string {
  if (!body || typeof body !== 'object') return 'Datos no válidos'
  const { token, nombre, email, password, nombre_hogar } = body as Record<string, unknown>

  // Solo se usa con invitaciones de tipo 'hogar' (crear una casa nueva)
  let nombreHogar: string | null = null
  if (nombre_hogar != null && nombre_hogar !== '') {
    if (typeof nombre_hogar !== 'string') return 'Nombre de casa no válido'
    nombreHogar = nombre_hogar.trim()
    if (nombreHogar.length > 60) return 'El nombre de la casa puede tener como mucho 60 caracteres'
  }

  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return 'Invitación no válida'

  if (typeof nombre !== 'string') return 'Escribe tu nombre'
  const nombreLimpio = nombre.trim()
  if (nombreLimpio.length < 1 || nombreLimpio.length > 40) return 'El nombre debe tener entre 1 y 40 caracteres'

  if (typeof email !== 'string') return 'Email no válido'
  const emailLimpio = email.trim().toLowerCase()
  if (emailLimpio.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpio)) return 'Email no válido'

  if (typeof password !== 'string' || password.length < 10) return 'La contraseña debe tener al menos 10 caracteres'
  // bcrypt (lo que usa Supabase Auth) ignora lo que pase de 72 bytes
  if (new TextEncoder().encode(password).length > 72) return 'La contraseña es demasiado larga (máximo 72 caracteres)'

  return { token, nombre: nombreLimpio, email: emailLimpio, password, nombreHogar }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) })
  }
  if (req.method !== 'POST') {
    return responder(405, { error: 'Método no permitido' }, origin)
  }
  // Desde el navegador solo aceptamos nuestros dominios
  if (origin && !ALLOWED_ORIGINS.includes(origin)) {
    return responder(403, { error: 'Origen no permitido' }, origin)
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return responder(400, { error: 'Datos no válidos' }, origin)
  }

  const datos = validar(body)
  if (typeof datos === 'string') {
    return responder(400, { error: datos }, origin)
  }

  // 1. Reclamar la invitación de forma atómica: un único UPDATE condicional,
  //    así dos personas con el mismo QR no pueden usarlo a la vez.
  const tokenHash = await sha256Hex(datos.token)
  const ahora = new Date().toISOString()

  const { data: invitacion, error: errReclamar } = await admin
    .from('invitaciones')
    .update({ usada_at: ahora })
    .eq('token_hash', tokenHash)
    .is('usada_at', null)
    .eq('revocada', false)
    .gt('expira_at', ahora)
    .select('id, household_id, tipo')
    .maybeSingle()

  if (errReclamar) {
    console.error('reclamar invitación:', errReclamar.message)
    return responder(500, { error: ERROR_GENERICO }, origin)
  }
  if (!invitacion) {
    return responder(400, { error: ERROR_GENERICO }, origin)
  }

  let userId: string | null = null

  try {
    // 2. Crear el usuario ya confirmado
    const { data: creado, error: errUsuario } = await admin.auth.admin.createUser({
      email: datos.email,
      password: datos.password,
      email_confirm: true,
      user_metadata: { nombre: datos.nombre },
    })
    if (errUsuario || !creado?.user) {
      throw new Error(`createUser: ${errUsuario?.message ?? 'sin usuario'}`)
    }
    userId = creado.user.id

    // 3. El tipo lo decide la invitación guardada en la BD, nunca el cliente:
    //    'hogar'   → crea una casa nueva con este usuario como owner
    //    'miembro' → alta en la casa de quien invitó, con el siguiente color libre
    const { error: errAlta } =
      invitacion.tipo === 'hogar'
        ? await admin.rpc('alta_hogar', {
            p_user_id: userId,
            p_nombre: datos.nombre,
            p_nombre_hogar: datos.nombreHogar ?? '',
          })
        : await admin.rpc('alta_miembro', {
            p_user_id: userId,
            p_household_id: invitacion.household_id,
            p_nombre: datos.nombre,
          })
    if (errAlta) {
      throw new Error(`alta (${invitacion.tipo}): ${errAlta.message}`)
    }

    // 4. Apuntar quién la usó (si esto falla no deshacemos el alta)
    const { error: errUsada } = await admin
      .from('invitaciones')
      .update({ usada_por: userId })
      .eq('id', invitacion.id)
    if (errUsada) console.error('marcar usada_por:', errUsada.message)

    return responder(200, { ok: true }, origin)
  } catch (err) {
    console.error('alta fallida:', err instanceof Error ? err.message : err)

    // 5. Deshacer: borrar el usuario si llegó a crearse y liberar la invitación
    if (userId) {
      const { error } = await admin.auth.admin.deleteUser(userId)
      if (error) console.error('borrar usuario tras fallo:', error.message)
    }
    const { error: errLiberar } = await admin
      .from('invitaciones')
      .update({ usada_at: null, usada_por: null })
      .eq('id', invitacion.id)
    if (errLiberar) console.error('liberar invitación:', errLiberar.message)

    return responder(400, { error: ERROR_GENERICO }, origin)
  }
})
