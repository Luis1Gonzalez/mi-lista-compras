import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './hooks/useAuth.js'
import Core from './Core.jsx'

// El QueryClient persistido se añade en la fase 9.
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Core />
      </AuthProvider>
    </BrowserRouter>
  )
}
