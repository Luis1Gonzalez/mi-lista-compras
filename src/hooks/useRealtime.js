import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase.js'
import { CLAVE_HOGAR, CLAVE_LISTA } from './useListaActual.js'
import { CLAVE_PRODUCTOS, CLAVE_SUGERENCIAS } from './useCatalogo.js'
import { CLAVE_CHECKLISTS } from './useChecklists.js'

// Escucha los cambios del hogar y refresca las consultas afectadas.
// RLS filtra los eventos: solo llegan los del propio hogar.
export function useRealtime(householdId) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!householdId) return

    // Agrupa ráfagas de eventos (p. ej. al finalizar una compra) en un solo refresco
    const temporizadores = new Map()
    const refrescar = (...claves) => {
      for (const clave of claves) {
        const id = clave.join('|')
        clearTimeout(temporizadores.get(id))
        temporizadores.set(
          id,
          setTimeout(() => {
            // Si hay mutaciones nuestras en curso, ellas ya refrescan al terminar;
            // refrescar ahora pisaría el estado optimista.
            if (queryClient.isMutating() === 0) queryClient.invalidateQueries({ queryKey: clave })
          }, 250),
        )
      }
    }

    // Lo que hay que releer al (re)conectar, por si nos perdimos eventos
    const TODAS = [CLAVE_LISTA, CLAVE_PRODUCTOS, CLAVE_HOGAR, CLAVE_SUGERENCIAS, CLAVE_CHECKLISTS, ['checklist']]

    const filtro = `household_id=eq.${householdId}`
    const canal = supabase
      .channel(`hogar-${householdId}`)
      // Un ítem nuevo puede ser de un producto provisional que aún no tenemos
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'list_items', filter: filtro }, () =>
        refrescar(CLAVE_LISTA, CLAVE_PRODUCTOS),
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'list_items', filter: filtro }, () =>
        refrescar(CLAVE_LISTA),
      )
      // Los DELETE no admiten filtro en Supabase Realtime; solo traen el id
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'list_items' }, () => refrescar(CLAVE_LISTA))
      // Catálogo común: lo puede cambiar cualquier casa, así que sin filtro por
      // hogar (RLS solo deja llegar los comunes y los provisionales propios)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'products' }, () =>
        refrescar(CLAVE_PRODUCTOS),
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'products' }, () =>
        refrescar(CLAVE_PRODUCTOS),
      )
      // Precios de mi casa (van dentro de los productos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'precios', filter: filtro }, () =>
        refrescar(CLAVE_PRODUCTOS),
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'products' }, () =>
        refrescar(CLAVE_PRODUCTOS, CLAVE_LISTA),
      )
      // Sugerencias: RLS solo deja ver las propias, o todas si eres owner
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sugerencias', filter: filtro }, () =>
        refrescar(CLAVE_SUGERENCIAS),
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sugerencias', filter: filtro }, () =>
        refrescar(CLAVE_SUGERENCIAS),
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'sugerencias' }, () =>
        refrescar(CLAVE_SUGERENCIAS),
      )
      // Listas de comprobación (Parrilla...): cualquier cambio refresca sus elementos
      .on('postgres_changes', { event: '*', schema: 'public', table: 'checklist_items', filter: filtro }, () =>
        refrescar(['checklist']),
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'checklist_items' }, () =>
        refrescar(['checklist']),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'checklists', filter: filtro }, () =>
        refrescar(CLAVE_CHECKLISTS),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'households', filter: `id=eq.${householdId}` },
        () => refrescar(CLAVE_HOGAR),
      )
      .subscribe((estado) => {
        // Al (re)conectar puede que nos hayamos perdido eventos
        if (estado === 'SUBSCRIBED') refrescar(...TODAS)
      })

    // Al volver la señal: refrescar todo (Realtime se reconecta solo y,
    // al hacerlo, el callback de subscribe vuelve a refrescar)
    const alVolver = () => refrescar(...TODAS)
    window.addEventListener('online', alVolver)

    return () => {
      window.removeEventListener('online', alVolver)
      temporizadores.forEach(clearTimeout)
      supabase.removeChannel(canal)
    }
  }, [householdId, queryClient])
}
