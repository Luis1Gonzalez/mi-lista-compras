import { errorUsuario } from './avisos.js'

const OPCIONES = {
  maxWidthOrHeight: 1200,
  maxSizeMB: 0.2,
  initialQuality: 0.8,
  // El worker de la librería se descarga de un CDN externo: lo evitamos (CSP)
  useWebWorker: false,
}

const LIMITE_BUCKET = 2 * 1024 * 1024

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
