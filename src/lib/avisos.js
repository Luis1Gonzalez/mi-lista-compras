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

// Códigos de error que lanzan nuestras funciones con mensajes ya en español
const CODIGOS_PROPIOS = new Set(['P0001', 'P0002', '22023', '40001'])

export function mensajeError(error) {
  const texto = error?.message ?? ''
  if (/failed to fetch|network|load failed/i.test(texto)) {
    return 'Sin conexión. Se intentará de nuevo al volver la señal'
  }
  if (CODIGOS_PROPIOS.has(error?.code) || (error?.code === '42501' && !/permission denied/i.test(texto))) {
    return texto
  }
  return 'Algo ha fallado. Vuelve a intentarlo'
}
