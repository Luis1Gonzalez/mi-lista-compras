import { NavLink } from 'react-router-dom'
import { BookOpen, ClipboardCheck, ListChecks, Settings } from 'lucide-react'
import { useAuth } from '../hooks/useAuth.js'
import { usePendientesAprobacion } from '../hooks/useSugerencias.js'
import { useChecklists } from '../hooks/useChecklists.js'
import { iconoChecklist } from '../lib/checklists.js'

const SOLO_OWNER = [
  { to: '/catalogo', etiqueta: 'Catálogo', Icono: BookOpen },
  { to: '/aprobaciones', etiqueta: 'Aprobaciones', Icono: ClipboardCheck },
  { to: '/ajustes', etiqueta: 'Ajustes', Icono: Settings },
]

// Lista, las listas de comprobación de la casa (p. ej. Parrilla) y, para el
// owner, Catálogo, Aprobaciones y Ajustes. Los miembros solo la ven si su
// casa tiene alguna lista de comprobación (si no, solo usan la Lista).
export default function Navbar() {
  const { esOwner } = useAuth()
  const pendientes = usePendientesAprobacion()
  const { data: checklists = [] } = useChecklists()
  const visibles = [
    { to: '/', etiqueta: 'Lista', Icono: ListChecks, end: true },
    ...checklists.map((c) => ({ to: `/listas/${c.id}`, etiqueta: c.nombre, Icono: iconoChecklist(c.nombre) })),
    ...(esOwner ? SOLO_OWNER : []),
  ]

  return (
    <nav
      aria-label="Navegación principal"
      className="shrink-0 border-t border-borde bg-tarjeta pb-[env(safe-area-inset-bottom)]"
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
                  <span className="max-w-full truncate px-1">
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
