import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase.js'
import { avisar, mensajeError } from '../lib/avisos.js'
import { nuevoId } from '../lib/formato.js'

// Listas de comprobación de la casa (p. ej. "Parrilla"): cosas que llevar,
// que se marcan al prepararlo todo y se desmarcan para la próxima vez.
// RLS solo deja ver y tocar las de tu casa.

export const CLAVE_CHECKLISTS = ['checklists']
export const claveChecklist = (id) => ['checklist', id]

export function useChecklists() {
  return useQuery({
    queryKey: CLAVE_CHECKLISTS,
    queryFn: async () => {
      const { data, error } = await supabase.from('checklists').select('id, nombre').order('created_at')
      if (error) throw error
      return data
    },
  })
}

export function useChecklistItems(checklistId) {
  return useQuery({
    queryKey: claveChecklist(checklistId),
    enabled: Boolean(checklistId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('checklist_items')
        .select('id, texto, marcado, created_at')
        .eq('checklist_id', checklistId)
        .order('created_at')
      if (error) throw error
      return data
    },
  })
}

// Mutación optimista sobre los elementos de una lista: se ve al momento y,
// si falla, se deshace y se avisa
function useMutacionChecklist(checklistId, { enviar, aplicar }) {
  const queryClient = useQueryClient()
  const clave = claveChecklist(checklistId)

  return useMutation({
    mutationFn: enviar,
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: clave })
      const previo = queryClient.getQueryData(clave)
      queryClient.setQueryData(clave, (items = []) => aplicar(items, vars))
      return { previo }
    },
    onError: (error, _vars, contexto) => {
      queryClient.setQueryData(clave, contexto?.previo)
      avisar(mensajeError(error), 'error')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: clave }),
  })
}

export function useAgregarAChecklist(checklistId) {
  return useMutacionChecklist(checklistId, {
    enviar: async ({ id, texto }) => {
      const { error } = await supabase.from('checklist_items').insert({ id, checklist_id: checklistId, texto })
      if (error) throw error
    },
    aplicar: (items, { id, texto }) => [...items, { id, texto, marcado: false, created_at: new Date().toISOString() }],
  })
}

export function useMarcarEnChecklist(checklistId) {
  return useMutacionChecklist(checklistId, {
    enviar: async ({ id, marcado }) => {
      const { error } = await supabase.from('checklist_items').update({ marcado }).eq('id', id)
      if (error) throw error
    },
    aplicar: (items, { id, marcado }) => items.map((i) => (i.id === id ? { ...i, marcado } : i)),
  })
}

export function useQuitarDeChecklist(checklistId) {
  return useMutacionChecklist(checklistId, {
    enviar: async ({ id }) => {
      const { error } = await supabase.from('checklist_items').delete().eq('id', id)
      if (error) throw error
    },
    aplicar: (items, { id }) => items.filter((i) => i.id !== id),
  })
}

// "Empezar de nuevo": desmarca todo para la próxima vez
export function useReiniciarChecklist(checklistId) {
  return useMutacionChecklist(checklistId, {
    enviar: async () => {
      const { error } = await supabase
        .from('checklist_items')
        .update({ marcado: false })
        .eq('checklist_id', checklistId)
        .eq('marcado', true)
      if (error) throw error
    },
    aplicar: (items) => items.map((i) => ({ ...i, marcado: false })),
  })
}

export { nuevoId }
