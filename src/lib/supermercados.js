import { normalizar } from './formato.js'

// Cadenas con logo en public/supermercados/{slug}.png. El nombre del
// supermercado es texto libre: se reconoce por palabras sueltas, sin
// distinguir mayúsculas ni tildes ("mercadona", "Mercadona Centro"...).
const CADENAS = [
  { slug: 'mercadona', nombre: 'Mercadona', alias: ['mercadona'] },
  { slug: 'lidl', nombre: 'Lidl', alias: ['lidl'] },
  { slug: 'carrefour', nombre: 'Carrefour', alias: ['carrefour'] },
  { slug: 'dia', nombre: 'Dia', alias: ['dia'] },
  { slug: 'alcampo', nombre: 'Alcampo', alias: ['alcampo', 'auchan'] },
  { slug: 'aldi', nombre: 'Aldi', alias: ['aldi'] },
  { slug: 'eroski', nombre: 'Eroski', alias: ['eroski'] },
  { slug: 'consum', nombre: 'Consum', alias: ['consum'] },
  { slug: 'elcorteingles', nombre: 'El Corte Inglés', alias: ['corte ingles', 'eci'] },
  { slug: 'bm', nombre: 'BM', alias: ['bm'] },
  { slug: 'ahorramas', nombre: 'Ahorramás', alias: ['ahorramas', 'ahorra mas'] },
  { slug: 'bonpreu', nombre: 'Bonpreu', alias: ['bonpreu', 'bon preu', 'esclat'] },
  { slug: 'gadis', nombre: 'Gadis', alias: ['gadis'] },
  { slug: 'froiz', nombre: 'Froiz', alias: ['froiz'] },
  { slug: 'spar', nombre: 'Spar', alias: ['spar'] },
  { slug: 'coviran', nombre: 'Covirán', alias: ['coviran'] },
  { slug: 'masymas', nombre: 'Masymas', alias: ['masymas', 'mas y mas'] },
  { slug: 'makro', nombre: 'Makro', alias: ['makro'] },
  { slug: 'costco', nombre: 'Costco', alias: ['costco'] },
  { slug: 'hiperdino', nombre: 'HiperDino', alias: ['hiperdino', 'hiper dino'] },
  { slug: 'ametller', nombre: 'Ametller Origen', alias: ['ametller'] },
  { slug: 'condis', nombre: 'Condis', alias: ['condis'] },
]

// Nombres oficiales, para ofrecerlos como botones al elegir supermercado
export const NOMBRES_CADENAS = CADENAS.map((c) => c.nombre)

const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Palabra completa: "dia" reconoce "Dia Market" pero no "Mediana"
const PATRONES = CADENAS.map((c) => ({
  cadena: c,
  patrones: c.alias.map((a) => new RegExp(`(^|[^a-z0-9])${escapar(a)}([^a-z0-9]|$)`)),
}))

const cache = new Map()

// "No lo sé / Cualquiera": se puede comprar en cualquier sitio (o no se sabe).
// Se guarda como el texto CUALQUIERA; se reconocen también variantes escritas a mano.
export const CUALQUIERA = 'Cualquiera'
export const CLAVE_CUALQUIERA = 'cualquiera'
export const ETIQUETA_CUALQUIERA = 'No lo sé / Cualquiera'
const VARIANTES_CUALQUIERA = new Set(['cualquiera', 'no lo se', 'no lo se / cualquiera', 'no se', 'cualquier supermercado', 'da igual'])

export function esCualquiera(supermercado) {
  return Boolean(supermercado) && VARIANTES_CUALQUIERA.has(normalizar(supermercado).replace(/\s+/g, ' '))
}

// Devuelve { slug, nombre, logo } o null si no es una cadena conocida
export function cadenaDe(supermercado) {
  if (!supermercado) return null
  const n = normalizar(supermercado)
  if (!cache.has(n)) {
    const encontrada = PATRONES.find(({ patrones }) => patrones.some((p) => p.test(n)))?.cadena
    cache.set(n, encontrada ? { ...encontrada, logo: `/supermercados/${encontrada.slug}.png` } : null)
  }
  return cache.get(n)
}

// Clave para agrupar y filtrar: misma cadena = mismo grupo aunque se haya
// escrito distinto ("Mercadona" y "mercadona centro" van juntos)
export function claveSupermercado(supermercado) {
  if (!supermercado) return null
  if (esCualquiera(supermercado)) return CLAVE_CUALQUIERA
  return cadenaDe(supermercado)?.slug ?? normalizar(supermercado)
}

// Nombre a mostrar: el oficial si es una cadena conocida
export function nombreSupermercado(supermercado) {
  if (esCualquiera(supermercado)) return CUALQUIERA
  return cadenaDe(supermercado)?.nombre ?? supermercado?.trim() ?? ''
}
