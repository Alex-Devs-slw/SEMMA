export const PRIVATE_BUCKET = 'semma-private';
export const SIGNED_URL_TTL_SECONDS = 900; // 15 minutos

function randomUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function getExtensionFromMime(mimeType, fallbackName = '') {
  const map = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'application/pdf': 'pdf',
  };
  const key = String(mimeType || '').toLowerCase();
  if (map[key]) return map[key];
  const match = /\.([a-z0-9]+)$/i.exec(fallbackName || '');
  return match ? match[1].toLowerCase() : 'bin';
}

export function buildIdStoragePath(clientId, personId, side, mimeType, fileName = '') {
  const ext = getExtensionFromMime(mimeType, fileName);
  const cleanSide = side === 'reverso' ? 'reverso' : 'anverso';
  return `identificaciones/${clientId}/${personId}/${cleanSide}-${randomUuid()}.${ext}`;
}

export function buildEvidenceStoragePath(vehicleId, mimeType, fileName = '') {
  const ext = getExtensionFromMime(mimeType, fileName);
  return `evidencias/${vehicleId}/${randomUuid()}.${ext}`;
}

export function buildReceiptStoragePath(vehicleId, mimeType, fileName = '') {
  const ext = getExtensionFromMime(mimeType, fileName);
  return `comprobantes/${vehicleId}/${randomUuid()}.${ext}`;
}

export async function uploadPrivateObject(supabase, path, file) {
  const { error } = await supabase.storage.from(PRIVATE_BUCKET).upload(path, file, {
    contentType: file.type || 'application/octet-stream',
    upsert: false,
  });
  if (error) {
    throw new Error(`No se pudo subir el archivo privado: ${error.message}`);
  }
  return path;
}

export async function createSignedObjectUrl(
  supabase,
  path,
  expiresIn = SIGNED_URL_TTL_SECONDS
) {
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from(PRIVATE_BUCKET)
    .createSignedUrl(path, expiresIn);
  if (error) {
    throw new Error(`No se pudo generar el enlace temporal: ${error.message}`);
  }
  return data?.signedUrl || null;
}

/**
 * Genera URLs firmadas temporales en lote para múltiples rutas privadas.
 * Devuelve un Map<storagePath, signedUrl>.
 */
export async function createSignedUrlsMap(
  supabase,
  paths,
  expiresIn = SIGNED_URL_TTL_SECONDS
) {
  const cleanPaths = [...new Set((paths || []).filter(Boolean))];
  const map = new Map();
  if (cleanPaths.length === 0) return map;

  const { data, error } = await supabase.storage
    .from(PRIVATE_BUCKET)
    .createSignedUrls(cleanPaths, expiresIn);

  if (error) {
    throw new Error(`No se pudieron firmar los archivos privados: ${error.message}`);
  }

  for (const item of data || []) {
    if (item.path && item.signedUrl) {
      map.set(item.path, item.signedUrl);
    }
  }
  return map;
}

/**
 * Elimina objetos del bucket privado semma-private antes de eliminar registros en BD
 * para garantizar cumplimiento de derechos ARCO (Cancelación) sin archivos huérfanos.
 */
export async function removePrivateObjects(supabase, paths) {
  const cleanPaths = [...new Set((paths || []).filter(Boolean))];
  if (cleanPaths.length === 0) return;

  // Supabase Storage recomienda bloques de hasta 100 rutas por llamada
  const chunkSize = 100;
  for (let i = 0; i < cleanPaths.length; i += chunkSize) {
    const chunk = cleanPaths.slice(i, i + chunkSize);
    const { error } = await supabase.storage.from(PRIVATE_BUCKET).remove(chunk);
    if (error) {
      throw new Error(`No se pudieron eliminar archivos de Storage: ${error.message}`);
    }
  }
}
