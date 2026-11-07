import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import { del, get, set } from 'idb-keyval'

// Caché de React Query guardada en IndexedDB: la lista y el catálogo se ven
// sin conexión, y los cambios hechos sin señal sobreviven a una recarga.

export const MAX_EDAD_CACHE = 7 * 24 * 60 * 60 * 1000 // 7 días

const persister = createAsyncStoragePersister({
  storage: {
    getItem: (clave) => get(clave),
    setItem: (clave, valor) => set(clave, valor),
    removeItem: (clave) => del(clave),
  },
  key: 'mi-lista-cache',
  throttleTime: 1000,
})

// Solo estas mutaciones saben reanudarse tras recargar (tienen sus funciones
// registradas con setMutationDefaults). Las demás necesitan conexión.
const MUTACIONES_OFFLINE = new Set([
  'agregarItem',
  'crearProvisional',
  'marcarCogido',
  'editarItem',
  'quitarItem',
  'finalizarCompra',
])

export const opcionesPersistencia = {
  persister,
  maxAge: MAX_EDAD_CACHE,
  // Cambiar este valor invalida las cachés guardadas (p. ej. si cambia la forma de los datos)
  buster: 'v1',
  dehydrateOptions: {
    shouldDehydrateMutation: (m) => m.state.isPaused && MUTACIONES_OFFLINE.has(m.options.mutationKey?.[0]),
  },
}

// Al cerrar sesión: nada del usuario anterior se queda en el dispositivo
export async function borrarCacheLocal(queryClient) {
  queryClient.clear()
  await persister.removeClient()
}
