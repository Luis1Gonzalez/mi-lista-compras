import { cadenaDe, nombreSupermercado } from '../lib/supermercados.js'

const TAMANOS = {
  xs: 'size-4 rounded-[4px] text-[8px]',
  sm: 'size-5 rounded-md text-[9px]',
  md: 'size-7 rounded-md text-[11px]',
  lg: 'size-10 rounded-lg text-sm',
}

// Logo pequeño del supermercado. Si no es una cadena conocida, un distintivo
// con sus iniciales. `conNombre` añade el nombre al lado.
export default function LogoSupermercado({ supermercado, tamano = 'sm', conNombre = false }) {
  if (!supermercado) return null
  const cadena = cadenaDe(supermercado)
  const nombre = nombreSupermercado(supermercado)
  const iniciales = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => Array.from(p)[0])
    .join('')
    .toUpperCase()

  const icono = cadena ? (
    <img
      src={cadena.logo}
      alt={nombre}
      title={nombre}
      loading="lazy"
      className={`shrink-0 border border-borde bg-white object-contain ${TAMANOS[tamano]}`}
    />
  ) : (
    <span
      title={nombre}
      aria-label={nombre}
      className={`inline-flex shrink-0 items-center justify-center border border-borde bg-fondo leading-none font-bold text-texto-sec ${TAMANOS[tamano]}`}
    >
      {iniciales}
    </span>
  )

  if (!conNombre) return icono
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {icono}
      <span className="truncate">{nombre}</span>
    </span>
  )
}
