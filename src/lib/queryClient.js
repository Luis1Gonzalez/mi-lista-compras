import { QueryClient } from '@tanstack/react-query'
import { registrarMutacionesLista } from '../hooks/useListaActual.js'
import { MAX_EDAD_CACHE } from './persistencia.js'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Realtime nos avisa de los cambios; no hace falta refrescar a cada rato
      staleTime: 30_000,
      // Igual o mayor que la edad máxima de la caché persistida
      gcTime: MAX_EDAD_CACHE,
      retry: 2,
    },
    mutations: {
      // Por defecto, sin conexión fallan al momento con un aviso (catálogo,
      // ajustes...). Las de la lista se ponen en cola: ver useListaActual.
      networkMode: 'always',
    },
  },
})

// Las mutaciones de la lista se registran aquí (y no en los componentes) para
// que las pausadas sin conexión puedan reanudarse tras recargar la app.
registrarMutacionesLista(queryClient)
