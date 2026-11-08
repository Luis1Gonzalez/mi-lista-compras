// Indicador de usuario: puntico con su color e inicial (legible también a pleno sol).
// Clases escritas completas para que Tailwind las detecte.
const ESTILOS = {
  rosa: 'bg-rosa border-rosa-borde text-rosa-borde',
  menta: 'bg-menta border-menta-borde text-menta-borde',
  lavanda: 'bg-lavanda border-lavanda-borde text-lavanda-borde',
  amarillo: 'bg-amarillo border-amarillo-borde text-amarillo-borde',
  celeste: 'bg-celeste border-celeste-borde text-celeste-borde',
  melocoton: 'bg-melocoton border-melocoton-borde text-melocoton-borde',
  lima: 'bg-lima border-lima-borde text-lima-borde',
  pizarra: 'bg-pizarra border-pizarra-borde text-pizarra-borde',
}

const TAMANOS = {
  sm: 'size-6 text-[11px]',
  md: 'size-8 text-sm',
  lg: 'size-12 text-lg',
}

export default function Puntico({ miembro, tamano = 'sm' }) {
  const estilo = ESTILOS[miembro?.color] ?? 'bg-fondo border-borde text-texto-sec'
  const inicial = Array.from(miembro?.nombre?.trim() ?? '')[0]?.toUpperCase() ?? '?'
  const nombre = miembro?.nombre ?? 'Antiguo miembro'

  return (
    <span
      title={nombre}
      aria-label={nombre}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-[1.5px] leading-none font-bold ${TAMANOS[tamano]} ${estilo}`}
    >
      {inicial}
    </span>
  )
}
