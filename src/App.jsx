import { BrowserRouter } from 'react-router-dom'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { queryClient } from './lib/queryClient.js'
import { opcionesPersistencia } from './lib/persistencia.js'
import { AuthProvider } from './hooks/useAuth.js'
import Core from './Core.jsx'

// Al recuperar la caché de IndexedDB: reenvía los cambios hechos sin conexión
// (si ya hay señal) y después refresca todo desde el servidor.
async function alRestaurar() {
  await queryClient.resumePausedMutations()
  await queryClient.invalidateQueries()
}

export default function App() {
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={opcionesPersistencia} onSuccess={alRestaurar}>
      <BrowserRouter>
        <AuthProvider>
          <Core />
        </AuthProvider>
      </BrowserRouter>
    </PersistQueryClientProvider>
  )
}
