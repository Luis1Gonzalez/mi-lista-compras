import { useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { Check, CheckCheck, Flame, ListChecks, LoaderCircle, Plus, RotateCcw, X } from 'lucide-react'
import {
  nuevoId,
  useAgregarAChecklist,
  useChecklistItems,
  useChecklists,
  useMarcarEnChecklist,
  useQuitarDeChecklist,
  useReiniciarChecklist,
} from '../hooks/useChecklists.js'
import { avisar } from '../lib/avisos.js'
import { useAuth } from '../hooks/useAuth.js'
import HojaInferior from './HojaInferior.jsx'
import { normalizar } from '../lib/formato.js'

// Icono según el nombre de la lista (llama para la parrilla)
export function iconoChecklist(nombre) {
  return /parrill|barbacoa|asado/.test(normalizar(nombre)) ? Flame : ListChecks
}

// Lista de comprobación de la casa: lo pendiente arriba, lo ya preparado
// abajo en gris; "Empezar de nuevo" lo desmarca todo para la próxima vez
export default function Checklist() {
  const { id } = useParams()
  const { data: listas, isPending: cargandoListas } = useChecklists()
  const { data: items = [], isPending, error, refetch } = useChecklistItems(id)
  const agregar = useAgregarAChecklist(id)
  const marcar = useMarcarEnChecklist(id)
  const quitar = useQuitarDeChecklist(id)
  const reiniciar = useReiniciarChecklist(id)
  const [texto, setTexto] = useState('')
  const [quitando, setQuitando] = useState(null)
  const { esOwner } = useAuth()

  const lista = listas?.find((l) => l.id === id)
  if (!cargandoListas && listas && !lista) return <Navigate to="/" replace />

  const Icono = iconoChecklist(lista?.nombre ?? '')
  const pendientes = items.filter((i) => !i.marcado)
  const listos = items.filter((i) => i.marcado)
  const limpio = texto.trim()
  const repetido = limpio && items.some((i) => normalizar(i.texto) === normalizar(limpio))

  function anadir(e) {
    e.preventDefault()
    if (!limpio || repetido || limpio.length > 60) return
    agregar.mutate({ id: nuevoId(), texto: limpio })
    setTexto('')
  }

  return (
    <main className="space-y-4 p-4">
      <header className="flex items-center gap-2">
        <Icono className="size-7 text-texto" aria-hidden="true" />
        <h1 className="text-2xl font-semibold tracking-tight">{lista?.nombre ?? 'Lista'}</h1>
      </header>

      {isPending ? (
        <div className="flex justify-center py-16">
          <LoaderCircle className="size-8 animate-spin text-texto-sec" aria-label="Cargando" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-borde bg-tarjeta p-5 text-center">
          <p className="text-sm text-texto-sec">No se ha podido cargar la lista.</p>
          <button type="button" className="boton-secundario mt-4" onClick={() => refetch()}>
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <form onSubmit={anadir} className="flex gap-2">
            <div className="min-w-0 flex-1">
              <input
                className="campo"
                placeholder="Añadir algo que llevar…"
                maxLength={60}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                enterKeyHint="done"
                aria-label="Añadir a la lista"
              />
              {repetido && <p className="mt-1 px-1 text-xs text-rosa-borde">Ya está en la lista.</p>}
            </div>
            <button
              type="submit"
              disabled={!limpio || repetido}
              className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-texto text-white disabled:opacity-40"
              aria-label="Añadir"
            >
              <Plus className="size-6" />
            </button>
          </form>

          {items.length > 0 && (
            pendientes.length === 0 ? (
              // Todo marcado: "Todo listo" desmarca la lista para la próxima vez
              // (no borra nada; los elementos se quedan siempre)
              <button
                type="button"
                onClick={() =>
                  reiniciar.mutate(undefined, {
                    onSuccess: () => avisar('¡A disfrutar! La lista queda preparada para la próxima vez'),
                  })
                }
                disabled={reiniciar.isPending}
                className="boton-principal bg-menta-borde"
              >
                <CheckCheck className="size-5" aria-hidden="true" /> Todo listo
              </button>
            ) : (
              <div className="flex items-center justify-between gap-3 px-1">
                <p className="text-sm text-texto-sec">
                  <span className="font-medium text-texto">{listos.length}</span> de {items.length} preparados
                </p>
                {listos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => reiniciar.mutate(undefined, { onSuccess: () => avisar('Todo desmarcado') })}
                    className="flex min-h-10 items-center gap-1.5 rounded-xl border border-borde bg-tarjeta px-3 text-sm font-medium"
                  >
                    <RotateCcw className="size-4" /> Desmarcar todo
                  </button>
                )}
              </div>
            )
          )}

          {items.length === 0 ? (
            <p className="py-12 text-center text-sm text-texto-sec">Aún no hay nada. Añade lo que hay que llevar.</p>
          ) : (
            <ul className="divide-y divide-borde overflow-hidden rounded-2xl border border-borde bg-tarjeta">
              {[...pendientes, ...listos].map((item) => (
                <li key={item.id} className={`flex items-center gap-1 pr-1 ${item.marcado ? 'bg-fondo text-texto-sec' : ''}`}>
                  <button
                    type="button"
                    onClick={() => marcar.mutate({ id: item.id, marcado: !item.marcado })}
                    aria-pressed={item.marcado}
                    aria-label={item.marcado ? `Desmarcar ${item.texto}` : `Marcar ${item.texto}`}
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 pl-3 text-left"
                  >
                    <span
                      className={`flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                        item.marcado ? 'border-texto-sec bg-texto-sec text-white' : 'border-borde bg-tarjeta'
                      }`}
                    >
                      {item.marcado && <Check className="size-4" strokeWidth={3} aria-hidden="true" />}
                    </span>
                    <span className={`truncate font-medium ${item.marcado ? 'line-through' : ''}`}>{item.texto}</span>
                  </button>
                  {/* Quitar: solo el owner de la casa (también lo exige la BD) y con confirmación */}
                  {esOwner && (
                    <button
                      type="button"
                      onClick={() => setQuitando(item)}
                      aria-label={`Quitar ${item.texto} de la lista`}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full text-texto-sec"
                    >
                      <X className="size-5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {quitando && (
        <HojaInferior titulo="¿Quitar de la lista?" onCerrar={() => setQuitando(null)}>
          <p className="text-sm text-texto-sec">
            «{quitando.texto}» dejará de aparecer en la lista {lista?.nombre ?? ''}, también para el resto de la casa.
          </p>
          <div className="mt-5 space-y-3">
            <button
              type="button"
              className="boton-principal bg-rosa-borde"
              onClick={() => {
                quitar.mutate({ id: quitando.id }, { onSuccess: () => avisar(`«${quitando.texto}» quitado`) })
                setQuitando(null)
              }}
            >
              Quitar
            </button>
            <button type="button" className="boton-secundario" onClick={() => setQuitando(null)}>
              Cancelar
            </button>
          </div>
        </HojaInferior>
      )}
    </main>
  )
}
