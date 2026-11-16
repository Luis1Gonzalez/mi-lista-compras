// Avisos breves (toasts). Se pueden lanzar desde fuera de React,
// p. ej. desde las mutaciones de React Query.

const oyentes = new Set()
let siguienteId = 1

export function avisar(texto, tipo = 'info') {
  const aviso = { id: siguienteId++, texto, tipo }
  oyentes.forEach((fn) => fn(aviso))
}

export function suscribirAvisos(fn) {
  oyentes.add(fn)
  return () => oyentes.delete(fn)
}

// Error con un mensaje ya pensado para mostrarlo tal cual
export function errorUsuario(mensaje) {
  const error = new Error(mensaje)
  error.name = 'ErrorUsuario'
  return error
}

// Códigos de error que lanzan nuestras funciones con mensajes ya en español
const CODIGOS_PROPIOS = new Set(['P0001', 'P0002', '22023', '40001'])

export function mensajeError(error) {
  const texto = error?.message ?? ''
  if (error?.name === 'ErrorUsuario') return texto
  if (/failed to fetch|network|load failed/i.test(texto)) {
    return 'Sin conexión. Se intentará de nuevo al volver la señal'
  }
  // Choques de unicidad que puede provocar el usuario: nombres repetidos
  if (error?.code === '23505') {
    if (/checklist/i.test(texto)) return 'Eso ya está en la lista'
    return /categor/i.test(texto) ? 'Ya existe una categoría con ese nombre' : 'Ya existe un producto con ese nombre'
  }
  if (error?.code === '23514' && /categor/i.test(texto)) return 'El nombre debe tener entre 1 y 30 caracteres'
  if (CODIGOS_PROPIOS.has(error?.code) || (error?.code === '42501' && !/permission denied/i.test(texto))) {
    return texto
  }
  return 'Algo ha fallado. Vuelve a intentarlo'
}
