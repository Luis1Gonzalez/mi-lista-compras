import { Flame, ListChecks } from 'lucide-react'
import { normalizar } from './formato.js'

// Icono según el nombre de la lista (llama para la parrilla).
// Vive aquí y no en Checklist.jsx para que la Navbar no arrastre ese
// componente al paquete principal (se carga bajo demanda).
export function iconoChecklist(nombre) {
  return /parrill|barbacoa|asado/.test(normalizar(nombre)) ? Flame : ListChecks
}
