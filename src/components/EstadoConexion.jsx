import { useEffect, useState } from 'react'
import { useMutationState } from '@tanstack/react-query'
import { CloudOff, RefreshCw } from 'lucide-react'

function useEnLinea() {
  const [enLinea, setEnLinea] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setEnLinea(true)
    const off = () => setEnLinea(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return enLinea
}

// Franja discreta arriba: sin señal, o enviando los cambios hechos sin señal
export default function EstadoConexion() {
  const enLinea = useEnLinea()
  const enCola = useMutationState({
    filters: { status: 'pending' },
    select: (m) => m.state.isPaused,
  }).filter(Boolean).length

  if (enLinea && enCola === 0) return null

  const texto = !enLinea
    ? enCola > 0
      ? `Sin conexión · ${enCola} ${enCola === 1 ? 'cambio' : 'cambios'} se enviarán al volver la señal`
      : 'Sin conexión · puedes seguir usando la lista'
    : `Enviando ${enCola} ${enCola === 1 ? 'cambio' : 'cambios'}…`

  return (
    <div
      role="status"
      className="sticky top-0 z-20 flex items-center justify-center gap-2 bg-amarillo px-4 py-1.5 pt-[calc(env(safe-area-inset-top)+0.375rem)] text-xs font-medium text-amarillo-borde"
    >
      {enLinea ? <RefreshCw className="size-3.5 animate-spin" /> : <CloudOff className="size-3.5" />}
      {texto}
    </div>
  )
}
