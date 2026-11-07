import { QueryClient } from '@tanstack/react-query'
import { registrarMutacionesLista } from '../hooks/useListaActual.js'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Realtime nos avisa de los cambios; no hace falta refrescar a cada rato
      staleTime: 30_000,
      gcTime: 24 * 60 * 60 * 1000,
      retry: 2,
    },
  },
})

// Las mutaciones se registran aquí (y no en los componentes) para que en la
// fase 9 las pausadas sin conexión puedan reanudarse tras recargar la app.
registrarMutacionesLista(queryClient)
