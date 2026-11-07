import { BrowserRouter } from 'react-router-dom'
import Core from './Core.jsx'

// Aquí se irán añadiendo los proveedores: QueryClient persistido (fase 9) y sesión (fase 4).
export default function App() {
  return (
    <BrowserRouter>
      <Core />
    </BrowserRouter>
  )
}
