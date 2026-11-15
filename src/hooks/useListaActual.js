import { useCallback, useMemo } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase.js'
import { avisar, mensajeError } from '../lib/avisos.js'
import { normalizar } from '../lib/formato.js'
import { CLAVE_CUALQUIERA, claveSupermercado, nombreSupermercado } from '../lib/supermercados.js'
import { CLAVE_PRODUCTOS, borrarFotos, useCategorias, useProductos } from './useCatalogo.js'
import { useAuth, useMiembros } from './useAuth.js'

export const CLAVE_LISTA = ['lista']
export const CLAVE_HOGAR = ['hogar']

const COLUMNAS_ITEM = 'id, product_id, cantidad, nota, anadido_por, cogido, cogido_por, cogido_at, created_at'

// Las mutaciones de la lista usan networkMode 'online': sin conexión se aplican
// en pantalla (optimistas) y quedan en pausa hasta que vuelve la señal.
// Todas comparten "scope": se ejecutan en orden,
// una tras otra. Así "gana el último cambio" y, sin conexión, se reenvían
// en el mismo orden en que se hicieron.
const SCOPE_LISTA = { id: 'lista' }

async function rpc(nombre, args) {
  const { data, error } = await supabase.rpc(nombre, args)
  if (error) throw error
  return data
}

// ---------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------

function useItems() {
  return useQuery({
    queryKey: CLAVE_LISTA,
    queryFn: async () => {
      const { data, error } = await supabase.from('list_items').select(COLUMNAS_ITEM)
      if (error) throw error
      return data
    },
  })
}

export function useHogar() {
  return useQuery({
    queryKey: CLAVE_HOGAR,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('households')
        .select('id, nombre, compra_iniciada_at, compra_iniciada_por')
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

const porNombre = (a, b) => a.producto.nombre.localeCompare(b.producto.nombre, 'es')
const porCogidoAt = (a, b) => (a.cogido_at ?? '').localeCompare(b.cogido_at ?? '')

export function calcularTotales(items) {
  const totales = { pendiente: 0, cogido: 0, sinPrecio: 0 }
  for (const i of items) {
    if (i.producto.precio == null) {
      totales.sinPrecio++
      continue
    }
    const subtotal = i.cantidad * Number(i.producto.precio)
    if (i.cogido) totales.cogido += subtotal
    else totales.pendiente += subtotal
  }
  return totales
}

// Clave de filtro para los productos sin supermercado
export const SIN_SUPERMERCADO = '__sin__'
const claveDe = (item) => claveSupermercado(item.producto.supermercado) ?? SIN_SUPERMERCADO
const posicionEspecial = (clave) => (clave === SIN_SUPERMERCADO ? 2 : clave === CLAVE_CUALQUIERA ? 1 : 0)

// Organiza la lista para pintarla según la vista elegida:
//   agrupar: 'categoria' (orden de pasillos) | 'supermercado'
//   filtro:  clave de un supermercado (o SIN_SUPERMERCADO) para ver solo eso; null = todo
// Devuelve los grupos de pendientes, los cogidos, los totales de lo visible y
// los supermercados presentes en la lista (para los botones de filtro).
export function organizarLista(datos, { agrupar = 'categoria', filtro = null } = {}) {
  // Supermercados presentes en toda la lista, con cuántos pendientes tiene cada uno
  const presentes = new Map()
  for (const i of datos.items) {
    const clave = claveDe(i)
    if (!presentes.has(clave)) presentes.set(clave, { clave, supermercado: i.producto.supermercado ?? null, pendientes: 0 })
    if (!i.cogido) presentes.get(clave).pendientes++
  }
  const especiales = new Set([SIN_SUPERMERCADO, CLAVE_CUALQUIERA])
  const tiendas = [...presentes.values()].filter((p) => !especiales.has(p.clave))
  // Botones de filtro: tiendas concretas, luego "Cualquiera" y "Sin supermercado"
  const supermercados =
    tiendas.length || presentes.has(CLAVE_CUALQUIERA)
      ? [
          ...tiendas.sort((a, b) =>
            nombreSupermercado(a.supermercado).localeCompare(nombreSupermercado(b.supermercado), 'es'),
          ),
          ...[CLAVE_CUALQUIERA, SIN_SUPERMERCADO].filter((c) => presentes.has(c)).map((c) => presentes.get(c)),
        ]
      : []

  const filtroValido = filtro && presentes.has(filtro) ? filtro : null
  // Filtrando por una tienda concreta también salen los de "Cualquiera":
  // se pueden comprar ahí
  const incluyeCualquiera = filtroValido && !especiales.has(filtroValido)
  const visibles = filtroValido
    ? datos.items.filter((i) => {
        const clave = claveDe(i)
        return clave === filtroValido || (incluyeCualquiera && clave === CLAVE_CUALQUIERA)
      })
    : datos.items
  const pendientes = visibles.filter((i) => !i.cogido)

  let grupos
  if (agrupar === 'supermercado') {
    const ordenCategoria = new Map(datos.categorias.map((c, indice) => [c.id, indice]))
    const porSuper = new Map()
    for (const i of pendientes) {
      const clave = claveDe(i)
      if (!porSuper.has(clave)) porSuper.set(clave, { clave, supermercado: i.producto.supermercado ?? null, items: [] })
      porSuper.get(clave).items.push(i)
    }
    grupos = [...porSuper.values()]
      .map((g) => ({
        ...g,
        // Dentro de cada supermercado, por orden de pasillos y luego por nombre
        items: g.items.sort(
          (a, b) =>
            (ordenCategoria.get(a.producto.category_id) ?? 999) - (ordenCategoria.get(b.producto.category_id) ?? 999) ||
            porNombre(a, b),
        ),
      }))
      // Tiendas concretas por nombre; después "Cualquiera" y al final "Sin supermercado"
      .sort(
        (a, b) =>
          posicionEspecial(a.clave) - posicionEspecial(b.clave) ||
          nombreSupermercado(a.supermercado).localeCompare(nombreSupermercado(b.supermercado), 'es'),
      )
  } else {
    grupos = datos.categorias
      .map((categoria) => ({
        clave: categoria.id,
        categoria,
        items: pendientes.filter((i) => i.producto.category_id === categoria.id).sort(porNombre),
      }))
      .filter((g) => g.items.length > 0)
  }

  return {
    grupos,
    cogidos: visibles.filter((i) => i.cogido).sort((a, b) => porCogidoAt(b, a)),
    totales: calcularTotales(visibles),
    supermercados,
    filtro: filtroValido,
  }
}

export function useListaActual() {
  const items = useItems()
  const productos = useProductos()
  const categorias = useCategorias()
  const miembros = useMiembros()
  const hogar = useHogar()

  const datos = useMemo(() => {
    if (!items.data || !productos.data || !categorias.data) return null

    const productoPorId = new Map(productos.data.map((p) => [p.id, p]))
    const miembroPorId = new Map((miembros.data ?? []).map((m) => [m.user_id, m]))

    // Un ítem cuyo producto aún no está en caché (llegó antes por Realtime) se
    // omite un instante: la caché de productos se refresca enseguida.
    const lista = items.data
      .map((i) => ({
        ...i,
        cantidad: Number(i.cantidad),
        producto: productoPorId.get(i.product_id),
        anadidoPor: miembroPorId.get(i.anadido_por) ?? null,
      }))
      .filter((i) => i.producto)

    const totales = calcularTotales(lista)
    const pendientePorProducto = new Map()
    for (const i of lista) {
      if (!i.cogido) pendientePorProducto.set(i.product_id, i)
    }

    // Pendientes agrupados por categoría (orden de pasillos)…
    const grupos = categorias.data
      .map((categoria) => ({
        categoria,
        items: lista.filter((i) => !i.cogido && i.producto.category_id === categoria.id).sort(porNombre),
      }))
      .filter((g) => g.items.length > 0)

    // …y todos los cogidos juntos al final, el último cogido arriba
    const cogidos = lista.filter((i) => i.cogido).sort((a, b) => porCogidoAt(b, a))

    const compra = hogar.data?.compra_iniciada_at
      ? {
          iniciadaAt: hogar.data.compra_iniciada_at,
          iniciadaPor: miembroPorId.get(hogar.data.compra_iniciada_por) ?? null,
        }
      : null

    return {
      items: lista,
      categorias: categorias.data,
      grupos,
      cogidos,
      totales,
      compra,
      pendientePorProducto,
      numPendientes: pendientePorProducto.size,
      numCogidos: cogidos.length,
      vacia: lista.length === 0,
    }
  }, [items.data, productos.data, categorias.data, miembros.data, hogar.data])

  const { refetch: r1 } = items
  const { refetch: r2 } = productos
  const { refetch: r3 } = categorias
  const reintentar = useCallback(() => {
    r1()
    r2()
    r3()
  }, [r1, r2, r3])

  return {
    datos,
    cargando: items.isPending || productos.isPending || categorias.isPending,
    error: items.error || productos.error || categorias.error,
    reintentar,
  }
}

// ---------------------------------------------------------------------
// Mutaciones (se registran una vez al crear el QueryClient)
// ---------------------------------------------------------------------

function itemOptimista({ itemId, productId, cantidad, nota, userId }) {
  return {
    id: itemId,
    product_id: productId,
    cantidad,
    nota: nota || null,
    anadido_por: userId,
    cogido: false,
    cogido_por: null,
    cogido_at: null,
    created_at: new Date().toISOString(),
  }
}

// Guarda el estado de varias consultas para poder deshacer si algo falla
async function instantanea(qc, claves) {
  await Promise.all(claves.map((queryKey) => qc.cancelQueries({ queryKey })))
  return claves.map((clave) => [clave, qc.getQueryData(clave)])
}

function restaurar(qc, contexto) {
  contexto?.previo?.forEach(([clave, datos]) => qc.setQueryData(clave, datos))
}

function alFallar(qc) {
  return (error, _vars, contexto) => {
    restaurar(qc, contexto)
    avisar(mensajeError(error), 'error')
  }
}

function invalidar(qc, ...claves) {
  return () => Promise.all(claves.map((queryKey) => qc.invalidateQueries({ queryKey })))
}

export function registrarMutacionesLista(qc) {
  // Añadir producto existente.
  // Siempre se envía sumar = true: si la UI no sabía que ya había un pendiente
  // (lo añadió otro hace un momento, o estábamos sin conexión) se suma y se avisa.
  qc.setMutationDefaults(['agregarItem'], {
    scope: SCOPE_LISTA,
    networkMode: 'online',
    mutationFn: (v) =>
      rpc('agregar_item', {
        p_product_id: v.productId,
        p_cantidad: v.cantidad,
        p_nota: v.nota || null,
        p_sumar: true,
        p_item_id: v.itemId,
      }),
    onMutate: async (v) => {
      const previo = await instantanea(qc, [CLAVE_LISTA])
      qc.setQueryData(CLAVE_LISTA, (lista = []) => {
        const pendiente = lista.find((i) => i.product_id === v.productId && !i.cogido)
        if (pendiente) {
          return lista.map((i) =>
            i === pendiente ? { ...i, cantidad: Number(i.cantidad) + v.cantidad, nota: i.nota ?? (v.nota || null) } : i,
          )
        }
        return [...lista, itemOptimista(v)]
      })
      return { previo }
    },
    onSuccess: (res, v) => {
      if (res?.estado === 'sumado' && !v.sumar) {
        const quien = res.item?.anadido_por_nombre ?? 'otra persona'
        avisar(`Se sumó a «${res.item?.producto_nombre}», que ya había añadido ${quien}`)
      }
    },
    onError: alFallar(qc),
    onSettled: invalidar(qc, CLAVE_LISTA),
  })

  // Crear producto provisional + su ítem
  qc.setMutationDefaults(['crearProvisional'], {
    scope: SCOPE_LISTA,
    networkMode: 'online',
    mutationFn: (v) =>
      rpc('crear_producto_provisional', {
        p_nombre: v.nombre,
        p_category_id: v.categoryId,
        p_unidad: v.unidad,
        p_supermercado: v.supermercado,
        p_precio: v.precio,
        p_cantidad: v.cantidad,
        p_nota: v.nota || null,
        p_foto_path: v.fotoPath ?? null,
        p_product_id: v.productId,
        p_item_id: v.itemId,
      }),
    onMutate: async (v) => {
      const previo = await instantanea(qc, [CLAVE_LISTA, CLAVE_PRODUCTOS])
      qc.setQueryData(CLAVE_PRODUCTOS, (productos = []) => [
        ...productos,
        {
          id: v.productId,
          nombre: v.nombre.trim(),
          nombre_normalizado: normalizar(v.nombre),
          category_id: v.categoryId,
          unidad: v.unidad,
          precio: v.precio,
          supermercado: v.supermercado || null,
          foto_path: v.fotoPath ?? null,
          estado: 'provisional',
          creado_por: v.userId,
          updated_at: new Date().toISOString(),
        },
      ])
      qc.setQueryData(CLAVE_LISTA, (lista = []) => [...lista, itemOptimista(v)])
      return { previo }
    },
    onSuccess: (res, v, contexto) => {
      if (res?.estado === 'producto_existe') {
        restaurar(qc, contexto)
        borrarFotos([v.fotoPath])
        avisar(`«${res.product?.nombre}» ya existe. Búscalo en el buscador para añadirlo.`, 'error')
      } else if (res?.estado === 'sumado') {
        avisar(`Se sumó a «${res.item?.producto_nombre}», que ya había añadido ${res.item?.anadido_por_nombre ?? 'otra persona'}`)
      }
    },
    onError: (error, v, contexto) => {
      borrarFotos([v.fotoPath])
      alFallar(qc)(error, v, contexto)
    },
    onSettled: invalidar(qc, CLAVE_LISTA, CLAVE_PRODUCTOS),
  })

  // Marcar / desmarcar cogido
  qc.setMutationDefaults(['marcarCogido'], {
    scope: SCOPE_LISTA,
    networkMode: 'online',
    mutationFn: (v) => rpc('marcar_cogido', { p_item_id: v.itemId, p_cogido: v.cogido }),
    onMutate: async (v) => {
      const previo = await instantanea(qc, [CLAVE_LISTA, CLAVE_HOGAR])
      const ahora = new Date().toISOString()

      qc.setQueryData(CLAVE_LISTA, (lista = []) => {
        const item = lista.find((i) => i.id === v.itemId)
        if (!item) return lista
        // Al desmarcar, si ya hay otro pendiente del mismo producto se fusionan
        // (igual que hace la BD, que solo admite un pendiente por producto)
        if (!v.cogido) {
          const otro = lista.find((i) => i.product_id === item.product_id && !i.cogido && i.id !== item.id)
          if (otro) {
            return lista
              .filter((i) => i.id !== item.id)
              .map((i) => (i === otro ? { ...i, cantidad: Number(i.cantidad) + Number(item.cantidad) } : i))
          }
        }
        return lista.map((i) =>
          i.id === v.itemId
            ? { ...i, cogido: v.cogido, cogido_por: v.cogido ? v.userId : null, cogido_at: v.cogido ? ahora : null }
            : i,
        )
      })

      if (v.cogido) {
        qc.setQueryData(CLAVE_HOGAR, (hogar) =>
          hogar && !hogar.compra_iniciada_at
            ? { ...hogar, compra_iniciada_at: ahora, compra_iniciada_por: v.userId }
            : hogar,
        )
      }
      return { previo }
    },
    onError: alFallar(qc),
    onSettled: invalidar(qc, CLAVE_LISTA, CLAVE_HOGAR),
  })

  // Editar cantidad / nota
  qc.setMutationDefaults(['editarItem'], {
    scope: SCOPE_LISTA,
    networkMode: 'online',
    mutationFn: async (v) => {
      const { error } = await supabase
        .from('list_items')
        .update({ cantidad: v.cantidad, nota: v.nota || null })
        .eq('id', v.itemId)
      if (error) throw error
    },
    onMutate: async (v) => {
      const previo = await instantanea(qc, [CLAVE_LISTA])
      qc.setQueryData(CLAVE_LISTA, (lista = []) =>
        lista.map((i) => (i.id === v.itemId ? { ...i, cantidad: v.cantidad, nota: v.nota || null } : i)),
      )
      return { previo }
    },
    onError: alFallar(qc),
    onSettled: invalidar(qc, CLAVE_LISTA),
  })

  // Quitar de la lista
  qc.setMutationDefaults(['quitarItem'], {
    scope: SCOPE_LISTA,
    networkMode: 'online',
    mutationFn: async (v) => {
      const { error } = await supabase.from('list_items').delete().eq('id', v.itemId)
      if (error) throw error
    },
    onMutate: async (v) => {
      const previo = await instantanea(qc, [CLAVE_LISTA])
      qc.setQueryData(CLAVE_LISTA, (lista = []) => lista.filter((i) => i.id !== v.itemId))
      return { previo }
    },
    onError: alFallar(qc),
    onSettled: invalidar(qc, CLAVE_LISTA, CLAVE_PRODUCTOS),
  })

  // Finalizar compra: fuera cogidos y provisionales que se quedan sin ítems
  qc.setMutationDefaults(['finalizarCompra'], {
    scope: SCOPE_LISTA,
    networkMode: 'online',
    mutationFn: () => rpc('finalizar_compra'),
    onMutate: async () => {
      const previo = await instantanea(qc, [CLAVE_LISTA, CLAVE_PRODUCTOS, CLAVE_HOGAR])
      const restantes = (qc.getQueryData(CLAVE_LISTA) ?? []).filter((i) => !i.cogido)
      const conItems = new Set(restantes.map((i) => i.product_id))
      qc.setQueryData(CLAVE_LISTA, restantes)
      qc.setQueryData(CLAVE_PRODUCTOS, (productos = []) =>
        productos.filter((p) => p.estado !== 'provisional' || conItems.has(p.id)),
      )
      qc.setQueryData(CLAVE_HOGAR, (hogar) =>
        hogar ? { ...hogar, compra_iniciada_at: null, compra_iniciada_por: null } : hogar,
      )
      return { previo }
    },
    onSuccess: () => avisar('Compra finalizada'),
    onError: alFallar(qc),
    onSettled: invalidar(qc, CLAVE_LISTA, CLAVE_PRODUCTOS, CLAVE_HOGAR),
  })
}

// ---------------------------------------------------------------------
// Hooks para los componentes (añaden el usuario actual a las variables)
// ---------------------------------------------------------------------

function useMutacionLista(clave) {
  const { user } = useAuth()
  const { mutate, isPending } = useMutation({ mutationKey: [clave] })
  const userId = user?.id
  const lanzar = useCallback((vars = {}) => mutate({ ...vars, userId }), [mutate, userId])
  return [lanzar, isPending]
}

export const useAgregarItem = () => useMutacionLista('agregarItem')
export const useCrearProvisional = () => useMutacionLista('crearProvisional')
export const useMarcarCogido = () => useMutacionLista('marcarCogido')
export const useEditarItem = () => useMutacionLista('editarItem')
export const useQuitarItem = () => useMutacionLista('quitarItem')
export const useFinalizarCompra = () => useMutacionLista('finalizarCompra')
