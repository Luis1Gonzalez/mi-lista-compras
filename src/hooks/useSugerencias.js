import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase.js'
import { useAuth } from './useAuth.js'
import {
  CLAVE_PRODUCTOS,
  CLAVE_SUGERENCIAS,
  borrarFotos,
  carpetaDe,
  copiarACatalogo,
  subirFoto,
  useProductos,
} from './useCatalogo.js'
import { CLAVE_LISTA } from './useListaActual.js'

async function rpc(nombre, args) {
  const { data, error } = await supabase.rpc(nombre, args)
  if (error) throw error
  return data
}

// ---------------------------------------------------------------------
// Consultas (solo tienen sentido para el owner)
// ---------------------------------------------------------------------

export function useSugerenciasPendientes() {
  const { esOwner } = useAuth()
  return useQuery({
    queryKey: CLAVE_SUGERENCIAS,
    enabled: esOwner,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sugerencias')
        .select('id, product_id, tipo, precio_sugerido, foto_path, sugerido_por, created_at')
        .eq('estado', 'pendiente')
        .order('created_at')
      if (error) throw error
      return data
    },
  })
}

export function useProvisionales() {
  const productos = useProductos()
  const provisionales = useMemo(
    () => (productos.data ?? []).filter((p) => p.estado === 'provisional'),
    [productos.data],
  )
  return { ...productos, data: provisionales }
}

// Número para el badge de la Navbar
export function usePendientesAprobacion() {
  const { esOwner } = useAuth()
  const { data: provisionales } = useProvisionales()
  const { data: sugerencias } = useSugerenciasPendientes()
  if (!esOwner) return 0
  return (provisionales?.length ?? 0) + (sugerencias?.length ?? 0)
}

// ---------------------------------------------------------------------
// Mutaciones (owner; la BD lo vuelve a comprobar)
// ---------------------------------------------------------------------

function useInvalidar(...claves) {
  const queryClient = useQueryClient()
  return () => Promise.all(claves.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
}

// Aprobar un provisional, opcionalmente con correcciones.
// La foto acaba siempre en catalogo/ (si estaba en provisional/ se copia).
export function useAprobarProducto() {
  const { miembro } = useAuth()
  const invalidar = useInvalidar(CLAVE_PRODUCTOS, CLAVE_LISTA)

  return useMutation({
    mutationFn: async ({ producto, datos = {}, foto = null, quitarFoto = false }) => {
      const householdId = miembro.household_id
      let nuevaRuta = null
      if (foto) {
        nuevaRuta = await subirFoto({ householdId, carpeta: 'catalogo', productId: producto.id, foto })
      } else if (!quitarFoto && producto.foto_path && carpetaDe(producto.foto_path) !== 'catalogo') {
        nuevaRuta = await copiarACatalogo({ path: producto.foto_path, householdId, productId: producto.id })
      }

      const cambios = { ...datos }
      if (nuevaRuta) cambios.foto_path = nuevaRuta
      else if (quitarFoto) cambios.foto_path = null

      let res
      try {
        res = await rpc('aprobar_producto', { p_product_id: producto.id, p_cambios: cambios })
      } catch (error) {
        await borrarFotos([nuevaRuta])
        throw error
      }
      await borrarFotos([res?.foto_anterior])
    },
    onSettled: invalidar,
  })
}

// Descartar un provisional: se borra del todo (y de la lista)
export function useDescartarProvisional() {
  const invalidar = useInvalidar(CLAVE_PRODUCTOS, CLAVE_LISTA)

  return useMutation({
    mutationFn: async (producto) => {
      const res = await rpc('descartar_provisional', { p_product_id: producto.id })
      await borrarFotos([res?.foto_path])
    },
    onSettled: invalidar,
  })
}

// Aprobar sugerencia. Si es de foto, se copia a catalogo/ y se borran la
// foto anterior del producto y la de sugerencias/.
export function useAprobarSugerencia() {
  const { miembro } = useAuth()
  const invalidar = useInvalidar(CLAVE_SUGERENCIAS, CLAVE_PRODUCTOS)

  return useMutation({
    mutationFn: async (sugerencia) => {
      let copia = null
      if (sugerencia.tipo === 'foto') {
        copia = await copiarACatalogo({
          path: sugerencia.foto_path,
          householdId: miembro.household_id,
          productId: sugerencia.product_id,
        })
      }

      let res
      try {
        res = await rpc('aprobar_sugerencia', { p_id: sugerencia.id, p_foto_path: copia })
      } catch (error) {
        await borrarFotos([copia])
        throw error
      }
      await borrarFotos([res?.foto_anterior, res?.foto_sugerencia])
    },
    onSettled: invalidar,
  })
}

export function useRechazarSugerencia() {
  const invalidar = useInvalidar(CLAVE_SUGERENCIAS)

  return useMutation({
    mutationFn: async (sugerencia) => {
      const res = await rpc('rechazar_sugerencia', { p_id: sugerencia.id })
      await borrarFotos([res?.foto_path])
    },
    onSettled: invalidar,
  })
}
