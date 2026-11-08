import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy, House, LoaderCircle, Mail, QrCode, Share2, TriangleAlert } from 'lucide-react'
import { useCrearInvitacion } from '../hooks/useAuth.js'
import { mensajeError } from '../lib/avisos.js'
import { formatoFecha } from '../lib/formato.js'
import HojaInferior from './HojaInferior.jsx'
import { Mensaje } from './PantallaAuth.jsx'

const TEXTOS = {
  miembro: {
    titulo: 'Invitar a TU casa',
    explicacion:
      'Para alguien de tu familia: entrará en TU casa, verá tu lista y podrá añadir y marcar productos. Si es para otra familia, usa «Invitar a crear su propia casa».',
    asunto: 'Te invito a la lista de la compra de casa',
    cuerpo: (enlace, fecha) =>
      `¡Hola!\n\nTe invito a nuestra lista de la compra compartida. Abre este enlace y crea tu cuenta:\n\n${enlace}\n\nEl enlace sirve una sola vez y caduca el ${fecha}.\n\nCuando entres, desde el navegador del móvil puedes añadirla a la pantalla de inicio para usarla como una app.`,
  },
  hogar: {
    titulo: 'Invitar a crear su casa',
    explicacion:
      'Quien lo use creará su cuenta y SU PROPIA casa, con su lista, sus precios y su familia (hasta 5 personas). Compartiréis el catálogo de productos, pero no verá tu lista ni la de tu familia.',
    asunto: 'Te invito a usar Mi lista de compras en tu casa',
    cuerpo: (enlace, fecha) =>
      `¡Hola!\n\nTe invito a usar Mi lista de compras, una app para hacer la lista de la compra con tu familia. Abre este enlace, crea tu cuenta y ponle nombre a tu casa:\n\n${enlace}\n\nEl enlace sirve una sola vez y caduca el ${fecha}.\n\nDespués, en Ajustes → Invitar, podrás invitar a tu familia (hasta 5 personas en total, contándote a ti). Desde el navegador del móvil puedes añadirla a la pantalla de inicio para usarla como una app.`,
  },
}

// Genera una invitación. El token solo se ve aquí: en la BD se guarda su hash.
export default function Invitar({ tipo = 'miembro', puedeCrearCasas = false, onCambiarTipo, onCerrar }) {
  const crear = useCrearInvitacion()
  const [copiado, setCopiado] = useState(false)
  const textos = TEXTOS[tipo]
  const invitacion = crear.data
  const enlace = invitacion
    ? `${window.location.origin}/unirse?token=${invitacion.token}${tipo === 'hogar' ? '&nueva=1' : ''}`
    : ''

  // clipboard y share solo existen con HTTPS (o localhost)
  const puedeCopiar = Boolean(navigator.clipboard?.writeText)
  const puedeCompartir = typeof navigator.share === 'function'

  const correo = invitacion
    ? `mailto:?subject=${encodeURIComponent(textos.asunto)}&body=${encodeURIComponent(
        textos.cuerpo(enlace, formatoFecha(invitacion.expira_at)),
      )}`
    : ''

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
      await navigator.share({ title: 'Mi lista de compras', text: textos.asunto, url: enlace })
    } catch {
      // el usuario canceló
    }
  }

  return (
    <HojaInferior titulo={textos.titulo} onCerrar={onCerrar}>
      {!invitacion ? (
        <div className="space-y-4">
          {tipo === 'hogar' && (
            <div className="flex justify-center">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-celeste text-celeste-borde">
                <House className="size-7" aria-hidden="true" />
              </span>
            </div>
          )}
          <p className="text-sm text-texto-sec">{textos.explicacion}</p>
          {tipo === 'miembro' && puedeCrearCasas && onCambiarTipo && (
            <button
              type="button"
              onClick={() => onCambiarTipo('hogar')}
              className="flex w-full items-center gap-3 rounded-2xl border border-celeste bg-celeste/30 p-3 text-left"
            >
              <House className="size-5 shrink-0 text-celeste-borde" aria-hidden="true" />
              <span className="text-sm">
                <span className="font-semibold">¿Es para otra familia?</span>{' '}
                <span className="text-texto-sec">Invítale a crear su propia casa.</span>
              </span>
            </button>
          )}
          <p className="text-sm text-texto-sec">
            La invitación sirve <strong className="text-texto">una sola vez</strong> y caduca en{' '}
            <strong className="text-texto">48 horas</strong>. Podrás enviarla por correo, compartirla o enseñar el QR.
          </p>
          <Mensaje>{crear.error && mensajeError(crear.error)}</Mensaje>
          <button
            type="button"
            className="boton-principal"
            onClick={() => crear.mutate(tipo)}
            disabled={crear.isPending}
          >
            {crear.isPending ? <LoaderCircle className="size-5 animate-spin" /> : <QrCode className="size-5" />}
            Generar invitación
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <a href={correo} className="boton-principal">
            <Mail className="size-5" /> Enviar por correo
          </a>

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

          <div className="mx-auto w-fit rounded-2xl border border-borde bg-white p-4">
            <QRCodeSVG value={enlace} size={208} marginSize={1} level="M" title="QR de invitación" />
          </div>

          <p className="text-center text-sm text-texto-sec">
            Válida hasta el <strong className="text-texto">{formatoFecha(invitacion.expira_at)}</strong> · un solo uso
          </p>

          <p className="flex items-start gap-2 rounded-xl bg-amarillo/50 p-3 text-xs text-amarillo-borde">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Esta invitación solo se muestra ahora. Si cierras sin enviarla, revócala y genera otra.
          </p>

          <input
            readOnly
            value={enlace}
            onFocus={(e) => e.target.select()}
            className="campo text-xs text-texto-sec"
            aria-label="Enlace de invitación"
          />

          <button type="button" className="boton-secundario" onClick={onCerrar}>
            Hecho
          </button>
        </div>
      )}
    </HojaInferior>
  )
}
