export const SHOP_INFO = {
  name: 'SEMMA Servicio Automotriz',
  subtitle: 'Servicio Mecánico Martínez',
  tagline: 'Más de 20 años de experiencia',
  address: 'Francisco de Quevedo 1392, Col. La Madrid, C.P. 25050, Saltillo, Coahuila',
  city: 'Saltillo, Coahuila',
  phone: '812.323.8270',
  email: 'semraemh.63@gmail.com',
  hours: 'Lunes a viernes 9:00–18:00 h | Sábados 9:00–14:00 h',
  warrantyDays: 90,
  logoPrint: '/assets/logo_editado.jpeg',
  logoTransparent: '/assets/logo_editado_sin_fondo.png',
};

export const FUEL_LEVELS = ['Reserva (E)', '1/4', '1/2', '3/4', 'Lleno (F)'];

export const VEHICLE_STATUS_LABELS = {
  en_recepcion: 'En recepción',
  en_revision: 'En revisión',
  autorizado: 'Autorizado',
  en_reparacion: 'En reparación',
  listo_para_entrega: 'Listo para entrega',
  entregado: 'Entregado',
};

export const HANDOVER_ROLE_LABELS = {
  entrega: 'Entrega vehículo',
  recibe: 'Recibe vehículo',
  ambos: 'Entrega y recibe',
};

export const QUOTE_CATEGORY_LABELS = {
  refaccion: 'Refacción',
  mano_obra: 'Mano de obra',
  otro: 'Otro',
};

export const SERVICE_TYPE_LABELS = {
  correctivo: 'Correctivo',
  preventivo: 'Preventivo',
  diagnostico: 'Diagnóstico',
  garantia: 'Garantía',
  otro: 'Otro',
};

export const CLIENT_TYPE_LABELS = {
  particular: 'Particular',
  flotilla: 'Flotilla',
};

export const CLIENT_ORIGIN_LABELS = {
  publico: 'Público',
  admin: 'Manual',
};

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const RFC_REGEX = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
export const VIN_REGEX = /^[A-Z0-9]{17}$/;
export const REPUVE_URL = 'https://www2.repuve.gob.mx:8443/ciudadania/';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function round2(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Cálculo exacto a 2 decimales espejo del trigger public.compute_quote_item_totals().
 * - incluyeIva = false ("Más IVA 16%"): subtotal = costo, iva = round(subtotal * 0.16), gran_total = subtotal + iva
 * - incluyeIva = true  ("Ya incluye IVA"): gran_total = costo, subtotal = round(gran_total / 1.16), iva = gran_total - subtotal
 */
export function calculateQuoteItem(costo, incluyeIva = false) {
  const cleanCost = round2(Math.max(0, Number(costo) || 0));
  if (Boolean(incluyeIva)) {
    const gran_total = cleanCost;
    const subtotal = round2(gran_total / 1.16);
    const iva = round2(gran_total - subtotal);
    return { costo: cleanCost, incluye_iva: true, subtotal, iva, gran_total };
  }
  const subtotal = cleanCost;
  const iva = round2(subtotal * 0.16);
  const gran_total = round2(subtotal + iva);
  return { costo: cleanCost, incluye_iva: false, subtotal, iva, gran_total };
}

export function summarizeQuoteItems(items = []) {
  let subtotal = 0;
  let iva = 0;
  let gran_total = 0;

  for (const item of items) {
    const calc =
      item.subtotal !== undefined && item.iva !== undefined && item.gran_total !== undefined
        ? {
            subtotal: Number(item.subtotal) || 0,
            iva: Number(item.iva) || 0,
            gran_total: Number(item.gran_total) || 0,
          }
        : calculateQuoteItem(item.costo, item.incluye_iva);

    subtotal += calc.subtotal;
    iva += calc.iva;
    gran_total += calc.gran_total;
  }

  return {
    subtotal: round2(subtotal),
    iva: round2(iva),
    gran_total: round2(gran_total),
  };
}

export function formatMXN(amount, withSuffix = true) {
  const formatted = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
  return withSuffix ? `${formatted} MXN` : formatted;
}

export function formatKm(km) {
  if (km === null || km === undefined || km === '' || Number.isNaN(Number(km))) {
    return 'No registrado';
  }
  return `${new Intl.NumberFormat('es-MX').format(Number(km))} km`;
}

export function formatDateTime(isoString) {
  if (!isoString) return 'Sin registro';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateOnly(isoString) {
  if (!isoString) return 'Sin definir';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function toDateTimeLocalValue(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const tzOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
}

export function normalizePhone10(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('52')) return digits.slice(2);
  return null;
}

export function formatPhoneDisplay(raw) {
  const d = normalizePhone10(raw);
  if (!d) return String(raw || '');
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
}

export function isValidEmail(email) {
  return EMAIL_REGEX.test(String(email || '').trim().toLowerCase());
}

export function isValidRfc(rfc) {
  const clean = String(rfc || '').trim().toUpperCase();
  if (!clean) return true;
  return RFC_REGEX.test(clean);
}

export function normalizeVin(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/\s+/g, '');
}

/**
 * Valida que el VIN / Número de Identificación Vehicular (NIV) tenga exactamente
 * 17 caracteres alfanuméricos si se proporciona (vacío es permitido cuando es opcional).
 */
export function isValidVin(vin) {
  const clean = normalizeVin(vin);
  if (!clean) return true;
  return VIN_REGEX.test(clean);
}

export async function copyToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  if (typeof document !== 'undefined') {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
  return false;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

const FOLIO_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; // 26 letras sin Ñ

/**
 * Formatea un número consecutivo (>= 1) con prefijo y serie alfabética sin Ñ:
 * - 1..999   -> PREFIJO-A-001 .. PREFIJO-A-999
 * - 1000..1998 -> PREFIJO-B-001 .. PREFIJO-B-999
 * - Prefijos: 'C' (Particular), 'F' (Flotilla), 'OT' (Orden de Trabajo)
 */
export function formatSemmaFolio(prefix, seqNum) {
  const n = Math.floor(Number(seqNum));
  if (!Number.isFinite(n) || n < 1) {
    throw new Error('El número de secuencia debe ser un entero >= 1.');
  }
  const zeroBased = n - 1;
  let seriesIdx = Math.floor(zeroBased / 999);
  const numInSeries = (zeroBased % 999) + 1;

  let seriesCode = '';
  while (true) {
    const rem = seriesIdx % 26;
    seriesCode = FOLIO_ALPHABET[rem] + seriesCode;
    seriesIdx = Math.floor(seriesIdx / 26) - 1;
    if (seriesIdx < 0) break;
  }

  return `${String(prefix || 'C').trim().toUpperCase()}-${seriesCode}-${String(numInSeries).padStart(3, '0')}`;
}

/**
 * Construye el nombre de archivo estándar: <Tipo_de_Documento>_<Numero_de_Registro>
 * Ejemplos:
 * - Orden_de_Trabajo_OT-A-001
 * - Carta_Responsiva_OT-A-001 (o Carta_Responsiva_C-A-001 / Carta_Responsiva_F-A-001)
 * - Cotizacion_OT-A-001
 */
export function buildDocumentFilename(docMode, folio) {
  const typeMap = {
    orden_trabajo: 'Orden_de_Trabajo',
    carta: 'Carta_Responsiva',
    cotizacion: 'Cotizacion',
    respaldo_csv: 'Respaldo_Clientes',
    respaldo_json: 'Respaldo_Clientes',
  };
  const docLabel = typeMap[docMode] || String(docMode || 'Documento').trim().replace(/\s+/g, '_');
  const cleanFolio = String(folio || 'SIN-FOLIO')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  return `${docLabel}_${cleanFolio}`;
}
