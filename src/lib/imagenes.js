import { errorUsuario } from './avisos.js'

const OPCIONES = {
  maxWidthOrHeight: 1200,
  maxSizeMB: 0.2,
  initialQuality: 0.8,
  // El worker de la librería se descarga de un CDN externo: lo evitamos (CSP)
  useWebWorker: false,
}

const LIMITE_BUCKET = 2 * 1024 * 1024

function cargarImagen(src) {
  return new Promise((resolver, rechazar) => {
    const img = new Image()
    img.onload = () => resolver(img)
    img.onerror = () => rechazar(errorUsuario('No se ha podido leer la imagen. Prueba con otra foto'))
    img.src = src
  })
}

// Recorta y gira la imagen según lo elegido en el editor.
// `area` viene de react-easy-crop (píxeles, relativa a la imagen ya girada).
// Las fotos del móvil son enormes: se trabaja como mucho a 2400 px para no
// agotar la memoria del lienzo (luego comprimirImagen la deja en 1200 px).
export async function recortarImagen(src, area, rotacion = 0) {
  const img = await cargarImagen(src)
  const rad = (rotacion * Math.PI) / 180
  const seno = Math.abs(Math.sin(rad))
  const coseno = Math.abs(Math.cos(rad))
  const anchoGirado = img.naturalWidth * coseno + img.naturalHeight * seno
  const altoGirado = img.naturalWidth * seno + img.naturalHeight * coseno
  const escala = Math.min(1, 2400 / Math.max(anchoGirado, altoGirado))

  const girada = document.createElement('canvas')
  girada.width = Math.round(anchoGirado * escala)
  girada.height = Math.round(altoGirado * escala)
  const ctx = girada.getContext('2d')
  ctx.scale(escala, escala)
  ctx.translate(anchoGirado / 2, altoGirado / 2)
  ctx.rotate(rad)
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)

  const salida = document.createElement('canvas')
  salida.width = Math.max(1, Math.round(area.width * escala))
  salida.height = Math.max(1, Math.round(area.height * escala))
  salida
    .getContext('2d')
    .drawImage(girada, area.x * escala, area.y * escala, area.width * escala, area.height * escala, 0, 0, salida.width, salida.height)

  const blob = await new Promise((resolver) => salida.toBlob(resolver, 'image/jpeg', 0.92))
  if (!blob) throw errorUsuario('No se ha podido preparar la foto')
  return new File([blob], 'foto.jpg', { type: 'image/jpeg' })
}

// Comprime a WebP (máx. 1200 px, ~200 KB). Algunos Safari no saben codificar
// WebP y devuelven PNG; en ese caso se repite en JPEG.
export async function comprimirImagen(archivo) {
  if (!archivo?.type?.startsWith('image/')) {
    throw errorUsuario('El archivo no es una imagen')
  }

  let blob
  try {
    // La librería solo se descarga cuando hace falta
    const { default: imageCompression } = await import('browser-image-compression')
    blob = await imageCompression(archivo, { ...OPCIONES, fileType: 'image/webp' })
    if (blob.type !== 'image/webp') {
      blob = await imageCompression(archivo, { ...OPCIONES, fileType: 'image/jpeg' })
    }
  } catch {
    throw errorUsuario('No se ha podido leer la imagen. Prueba con otra foto')
  }

  if (blob.type !== 'image/webp' && blob.type !== 'image/jpeg') {
    throw errorUsuario('Formato de imagen no compatible')
  }
  if (blob.size > LIMITE_BUCKET) {
    throw errorUsuario('La foto es demasiado grande')
  }

  return { blob, tipo: blob.type, ext: blob.type === 'image/webp' ? 'webp' : 'jpg' }
}
