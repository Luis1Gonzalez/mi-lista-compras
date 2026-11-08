import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase.js'
import { errorUsuario } from '../lib/avisos.js'
import { nuevoId } from '../lib/formato.js'
import { useAuth } from './useAuth.js'

export const CLAVE_PRODUCTOS = ['productos']
export const CLAVE_CATEGORIAS = ['categorias']
export const CLAVE_SUGERENCIAS = ['sugerencias']

const BUCKET = 'productos'
const VIGENCIA_URL = 60 * 60 // 1 h

// ---------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------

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

// URL firmada (el bucket es privado). Se renueva antes de que caduque.
export function useFotoUrl(path) {
  return useQuery({
    queryKey: ['foto', path],
    enabled: Boolean(path),
    staleTime: (VIGENCIA_URL - 10 * 60) * 1000,
    gcTime: VIGENCIA_URL * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, VIGENCIA_URL)
      if (error) throw error
      return data.signedUrl
    },
  })
}

// ---------------------------------------------------------------------
// Storage (en la v1 subir fotos necesita conexión)
// ---------------------------------------------------------------------

// foto = resultado de comprimirImagen(). Devuelve la ruta en el bucket.
export async function subirFoto({ householdId, carpeta, productId, foto }) {
  if (!navigator.onLine) throw errorUsuario('Necesitas conexión para subir fotos')
  const archivo = `${nuevoId()}.${foto.ext}`
  const path =
    carpeta === 'catalogo' ? `${householdId}/catalogo/${productId}/${archivo}` : `${householdId}/${carpeta}/${archivo}`

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, foto.blob, { contentType: foto.tipo, cacheControl: '3600', upsert: false })
  if (error) {
    console.error('Subir foto:', error.message)
    throw errorUsuario('No se ha podido subir la foto')
  }
  return path
}

// Copia una foto (de provisional/ o sugerencias/) a catalogo/{productId}/.
// En esas carpetas el miembro que la subió puede borrarla; en catalogo/ solo el owner.
export async function copiarACatalogo({ path, householdId, productId }) {
  const ext = path.split('.').pop()
  const destino = `${householdId}/catalogo/${productId}/${nuevoId()}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).copy(path, destino)
  if (error) {
    console.error('Copiar foto:', error.message)
    throw errorUsuario('No se ha podido copiar la foto al catálogo')
  }
  return destino
}

export const carpetaDe = (path) => path?.split('/')[1] ?? null

// No bloquea si falla: como mucho queda una foto huérfana
export async function borrarFotos(paths) {
  const lista = paths.filter(Boolean)
  if (lista.length === 0) return
  const { error } = await supabase.storage.from(BUCKET).remove(lista)
  if (error) console.error('Borrar fotos:', error.message)
}

// ---------------------------------------------------------------------
// Mutaciones del catálogo (requieren conexión; no son optimistas)
// ---------------------------------------------------------------------

// Crear o editar producto (owner; RLS lo exige)
// datos: { nombre, category_id, unidad, precio } · foto: nueva comprimida · quitarFoto: bool
export function useGuardarProducto() {
  const queryClient = useQueryClient()
  const { miembro } = useAuth()

  return useMutation({
    mutationFn: async ({ producto, datos, foto, quitarFoto }) => {
      const id = producto?.id ?? nuevoId()
      const nuevaRuta = foto
        ? await subirFoto({ householdId: miembro.household_id, carpeta: 'catalogo', productId: id, foto })
        : null

      const fila = { ...datos }
      if (nuevaRuta) fila.foto_path = nuevaRuta
      else if (quitarFoto) fila.foto_path = null

      const { error } = producto
        ? await supabase.from('products').update(fila).eq('id', id)
        : await supabase.from('products').insert({ id, ...fila, estado: 'aprobado' })

      if (error) {
        await borrarFotos([nuevaRuta])
        throw error
      }
      if ((nuevaRuta || quitarFoto) && producto?.foto_path) {
        await borrarFotos([producto.foto_path])
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_PRODUCTOS }),
  })
}

// Borrar producto: también se va de la lista (cascada) y se limpian sus fotos
export function useBorrarProducto() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (producto) => {
      const { data: sugerencias } = await supabase
        .from('sugerencias')
        .select('foto_path')
        .eq('product_id', producto.id)
        .not('foto_path', 'is', null)

      const { error } = await supabase.from('products').delete().eq('id', producto.id)
      if (error) throw error

      await borrarFotos([producto.foto_path, ...(sugerencias ?? []).map((s) => s.foto_path)])
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: CLAVE_PRODUCTOS }),
        queryClient.invalidateQueries({ queryKey: ['lista'] }),
      ]),
  })
}

// Reordenar categorías (owner). Optimista y en serie, para que varios toques
// seguidos lleguen en orden.
export function useReordenarCategorias() {
  const queryClient = useQueryClient()

  return useMutation({
    scope: { id: 'categorias' },
    mutationFn: async (ids) => {
      const { error } = await supabase.rpc('reordenar_categorias', { p_ids: ids })
      if (error) throw error
    },
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: CLAVE_CATEGORIAS })
      const previo = queryClient.getQueryData(CLAVE_CATEGORIAS)
      const porId = new Map((previo ?? []).map((c) => [c.id, c]))
      queryClient.setQueryData(
        CLAVE_CATEGORIAS,
        ids.map((id, i) => ({ ...porId.get(id), orden: i + 1 })),
      )
      return { previo }
    },
    onError: (_e, _ids, contexto) => queryClient.setQueryData(CLAVE_CATEGORIAS, contexto?.previo),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_CATEGORIAS }),
  })
}

// ---------------------------------------------------------------------
// Categorías (owner; RLS y RPC lo exigen)
// ---------------------------------------------------------------------

// Se guardan en minúsculas, como las iniciales (en pantalla se capitalizan)
const nombreCategoria = (nombre) => nombre.trim().toLowerCase()

export function useCrearCategoria() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (nombre) => {
      const categorias = queryClient.getQueryData(CLAVE_CATEGORIAS) ?? []
      const orden = Math.max(0, ...categorias.map((c) => c.orden)) + 1
      const { error } = await supabase.from('categories').insert({ nombre: nombreCategoria(nombre), orden })
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_CATEGORIAS }),
  })
}

export function useRenombrarCategoria() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, nombre }) => {
      const { error } = await supabase.from('categories').update({ nombre: nombreCategoria(nombre) }).eq('id', id)
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_CATEGORIAS }),
  })
}

// Si tiene productos, se mueven a `destino` antes de borrarla (todo en la BD)
export function useBorrarCategoria() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, destino }) => {
      const { data, error } = await supabase.rpc('borrar_categoria', { p_id: id, p_destino: destino ?? null })
      if (error) throw error
      return data
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: CLAVE_CATEGORIAS }),
        queryClient.invalidateQueries({ queryKey: CLAVE_PRODUCTOS }),
      ]),
  })
}

// ---------------------------------------------------------------------
// Limpieza de fotos huérfanas (owner)
// La BD dice qué fotos no usa nadie (fotos_huerfanas) y aquí se borran con la
// API de Storage: Supabase no permite borrar archivos desde SQL.
// ---------------------------------------------------------------------

export const CLAVE_USO_FOTOS = ['usoFotos']

export function useUsoFotos() {
  const { esOwner } = useAuth()
  return useQuery({
    queryKey: CLAVE_USO_FOTOS,
    enabled: esOwner,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('uso_fotos')
      if (error) throw error
      return data
    },
  })
}

// Devuelve cuántas fotos ha borrado
export async function limpiarFotosHuerfanas() {
  const { data, error } = await supabase.rpc('fotos_huerfanas')
  if (error) throw error
  const rutas = (data ?? []).map((fila) => (typeof fila === 'string' ? fila : Object.values(fila)[0]))
  // La API de Storage admite lotes; de 100 en 100 para no pasarnos
  for (let i = 0; i < rutas.length; i += 100) {
    const { error: errorBorrar } = await supabase.storage.from(BUCKET).remove(rutas.slice(i, i + 100))
    if (errorBorrar) throw errorBorrar
  }
  return rutas.length
}

export function useLimpiarFotos() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: limpiarFotosHuerfanas,
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_USO_FOTOS }),
  })
}

// Barrido automático, como mucho una vez al día, cuando el owner abre la app
const CLAVE_ULTIMA_LIMPIEZA = 'mi-lista:ultima-limpieza-fotos'

export function useLimpiezaAutomatica() {
  const { esOwner } = useAuth()
  useEffect(() => {
    if (!esOwner || !navigator.onLine) return
    let ultima = 0
    try {
      ultima = Number(localStorage.getItem(CLAVE_ULTIMA_LIMPIEZA)) || 0
    } catch {
      // sin acceso a localStorage: se limpia igualmente
    }
    if (Date.now() - ultima < 24 * 60 * 60 * 1000) return

    limpiarFotosHuerfanas()
      .then((borradas) => {
        if (borradas) console.info(`Limpieza: ${borradas} fotos sin usar borradas`)
        try {
          localStorage.setItem(CLAVE_ULTIMA_LIMPIEZA, String(Date.now()))
        } catch {
          // no pasa nada: mañana lo intentará otra vez
        }
      })
      .catch((error) => console.error('Limpieza de fotos:', error.message))
  }, [esOwner])
}

// Sugerir foto o precio (cualquier miembro)
export function useSugerir() {
  const queryClient = useQueryClient()
  const { miembro } = useAuth()

  return useMutation({
    mutationFn: async ({ productId, tipo, precio, foto }) => {
      const ruta =
        tipo === 'foto' ? await subirFoto({ householdId: miembro.household_id, carpeta: 'sugerencias', foto }) : null

      const { error } = await supabase.from('sugerencias').insert({
        product_id: productId,
        tipo,
        precio_sugerido: tipo === 'precio' ? precio : null,
        foto_path: ruta,
      })
      if (error) {
        await borrarFotos([ruta])
        throw error
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVE_SUGERENCIAS }),
  })
}
