const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const numero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 })

export const UNIDADES = ['ud', 'kg', 'g', 'l', 'ml', 'caja', 'paquete', 'docena']

export function formatoEuros(valor) {
  return euros.format(Number(valor) || 0)
}

export function formatoNumero(valor) {
  return numero.format(Number(valor) || 0)
}

// "1,5 kg", "2 ud"
export function formatoCantidad(cantidad, unidad) {
  return `${formatoNumero(cantidad)} ${unidad}`
}

// Igual que public.normalizar() en la BD: sin tildes y en minúsculas
export function normalizar(texto) {
  return (texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

// Paso de los botones − / + según la unidad
export function pasoCantidad(unidad) {
  if (unidad === 'kg' || unidad === 'l') return 0.5
  if (unidad === 'g' || unidad === 'ml') return 100
  return 1
}

// Cantidad propuesta al añadir un producto
export function cantidadInicial(unidad) {
  return unidad === 'g' || unidad === 'ml' ? 100 : 1
}

// Acepta "1,5" o "1.5". Devuelve null si no es una cantidad válida (> 0, máx. 3 decimales)
export function leerCantidad(texto) {
  const n = Number(String(texto).trim().replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0 || n >= 10_000_000) return null
  return Math.round(n * 1000) / 1000
}

// Precio opcional: '' → null; inválido → undefined
export function leerPrecio(texto) {
  const limpio = String(texto ?? '').trim().replace(',', '.').replace('€', '').trim()
  if (limpio === '') return null
  const n = Number(limpio)
  if (!Number.isFinite(n) || n < 0 || n >= 100_000_000) return undefined
  return Math.round(n * 100) / 100
}

// UUID v4. crypto.randomUUID() solo existe con HTTPS o en localhost (no al
// probar desde el móvil por la IP local); getRandomValues sí está siempre.
export function nuevoId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

const fechaCorta = new Intl.DateTimeFormat('es-ES', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

// "sáb, 8 nov, 21:30"
export function formatoFecha(fecha) {
  return fechaCorta.format(new Date(fecha))
}

// "caduca en 47 h" / "caduca en 20 min"
export function quedan(fecha, ahora = Date.now()) {
  const minutos = Math.max(0, Math.round((new Date(fecha).getTime() - ahora) / 60_000))
  return minutos >= 60 ? `${Math.floor(minutos / 60)} h` : `${minutos} min`
}

export function haceCuanto(fecha, ahora = Date.now()) {
  const minutos = Math.floor((ahora - new Date(fecha).getTime()) / 60_000)
  if (minutos < 1) return 'ahora mismo'
  if (minutos < 60) return `hace ${minutos} min`
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  return resto ? `hace ${horas} h ${resto} min` : `hace ${horas} h`
}
