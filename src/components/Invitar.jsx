import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy, LoaderCircle, QrCode, Share2, TriangleAlert } from 'lucide-react'
import { useCrearInvitacion } from '../hooks/useAuth.js'
import { mensajeError } from '../lib/avisos.js'
import { formatoFecha } from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import { Mensaje } from './PantallaAuth.jsx'

// Genera un QR de invitación. El token solo se ve aquí: en la BD se guarda su hash.
export default function Invitar({ onCerrar }) {
  const crear = useCrearInvitacion()
  const [copiado, setCopiado] = useState(false)
  const invitacion = crear.data
  const enlace = invitacion ? `${window.location.origin}/unirse?token=${invitacion.token}` : ''

  // clipboard y share solo existen con HTTPS (o localhost)
  const puedeCopiar = Boolean(navigator.clipboard?.writeText)
  const puedeCompartir = typeof navigator.share === 'function'

  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlace)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      // sin permiso: queda el campo de texto para copiarlo a mano
    }
  }

  async function compartir() {
    try {
      await navigator.share({ title: 'Mi lista de compras', text: 'Únete a la lista de la compra de casa', url: enlace })
    } catch {
      // el usuario canceló
    }
  }

  return (
    <HojaInferior titulo="Invitar a alguien" onCerrar={onCerrar}>
      {!invitacion ? (
        <div className="space-y-4">
          <p className="text-sm text-texto-sec">
            Se genera un QR que sirve <strong className="text-texto">una sola vez</strong> y caduca en{' '}
            <strong className="text-texto">48 horas</strong>. Quien lo escanee podrá crear su cuenta y entrar en la lista
            de casa.
          </p>
          <Mensaje>{crear.error && mensajeError(crear.error)}</Mensaje>
          <button type="button" className="boton-principal" onClick={() => crear.mutate()} disabled={crear.isPending}>
            {crear.isPending ? <LoaderCircle className="size-5 animate-spin" /> : <QrCode className="size-5" />}
            Generar QR
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="mx-auto w-fit rounded-2xl border border-borde bg-white p-4">
            <QRCodeSVG value={enlace} size={232} marginSize={1} level="M" title="QR de invitación" />
          </div>

          <p className="text-center text-sm text-texto-sec">
            Válido hasta el <strong className="text-texto">{formatoFecha(invitacion.expira_at)}</strong> · un solo uso
          </p>

          <p className="flex items-start gap-2 rounded-xl bg-amarillo/50 p-3 text-xs text-amarillo-borde">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Este QR solo se muestra ahora. Si cierras sin usarlo, revócalo y genera otro.
          </p>

          <input
            readOnly
            value={enlace}
            onFocus={(e) => e.target.select()}
            className="campo text-xs text-texto-sec"
            aria-label="Enlace de invitación"
          />

          <div className={`grid gap-2 ${puedeCopiar && puedeCompartir ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {puedeCopiar && (
              <button type="button" className="boton-secundario" onClick={copiar}>
                {copiado ? <Check className="size-5 text-menta-borde" /> : <Copy className="size-5" />}
                {copiado ? 'Copiado' : 'Copiar enlace'}
              </button>
            )}
            {puedeCompartir && (
              <button type="button" className="boton-secundario" onClick={compartir}>
                <Share2 className="size-5" /> Compartir
              </button>
            )}
          </div>

          <button type="button" className="boton-principal" onClick={onCerrar}>
            Hecho
          </button>
        </div>
      )}
    </HojaInferior>
  )
}
