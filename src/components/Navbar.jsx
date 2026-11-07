import { NavLink } from 'react-router-dom'
import { BookOpen, ClipboardCheck, ListChecks, Settings } from 'lucide-react'
import { useAuth } from '../hooks/useAuth.js'
import { usePendientesAprobacion } from '../hooks/useSugerencias.js'

const ENLACES = [
  { to: '/', etiqueta: 'Lista', Icono: ListChecks, end: true },
  { to: '/catalogo', etiqueta: 'Catálogo', Icono: BookOpen },
  { to: '/aprobaciones', etiqueta: 'Aprobaciones', Icono: ClipboardCheck, soloOwner: true },
  { to: '/ajustes', etiqueta: 'Ajustes', Icono: Settings },
]

export default function Navbar() {
  const { esOwner } = useAuth()
  const pendientes = usePendientesAprobacion()
  const visibles = ENLACES.filter((e) => !e.soloOwner || esOwner)

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-borde bg-tarjeta/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto flex max-w-lg">
        {visibles.map(({ to, etiqueta, Icono, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] transition-colors ${
                  isActive ? 'font-semibold text-texto' : 'text-texto-sec'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                      isActive ? 'bg-fondo' : ''
                    }`}
                  >
                    <Icono className="size-5.5" strokeWidth={isActive ? 2.4 : 1.9} aria-hidden="true" />
                    {to === '/aprobaciones' && pendientes > 0 && (
                      <span className="absolute -top-1 right-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rosa-borde px-1 text-[10px] leading-none font-bold text-white">
                        {pendientes > 99 ? '99+' : pendientes}
                      </span>
                    )}
                  </span>
                  <span>
                    {etiqueta}
                    {to === '/aprobaciones' && pendientes > 0 && <span className="sr-only"> ({pendientes} pendientes)</span>}
                  </span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
