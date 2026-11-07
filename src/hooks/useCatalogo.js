import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase.js'

export const CLAVE_PRODUCTOS = ['productos']
export const CLAVE_CATEGORIAS = ['categorias']

// Incluye aprobados y provisionales (RLS ya limita al hogar)
export function useProductos() {
  return useQuery({
    queryKey: CLAVE_PRODUCTOS,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('products')
        .select('id, nombre, nombre_normalizado, category_id, unidad, precio, foto_path, estado, creado_por, updated_at')
        .order('nombre')
      if (error) throw error
      return data
    },
  })
}

export function useCategorias() {
  return useQuery({
    queryKey: CLAVE_CATEGORIAS,
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('id, nombre, orden').order('orden')
      if (error) throw error
      return data
    },
  })
}

// La administración del catálogo (crear/editar/borrar, fotos) llega en la fase 6.
