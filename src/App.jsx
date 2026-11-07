import { BrowserRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './lib/queryClient.js'
import { AuthProvider } from './hooks/useAuth.js'
import Core from './Core.jsx'

// En la fase 9 QueryClientProvider pasa a ser el persistido en IndexedDB.
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Core />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
