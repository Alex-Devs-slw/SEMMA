import {
  CLIENT_ORIGIN_LABELS,
  CLIENT_TYPE_LABELS,
  QUOTE_CATEGORY_LABELS,
  VEHICLE_STATUS_LABELS,
  summarizeQuoteItems,
} from '../lib/formatters.js';

/**
 * Construye un objeto limpio de respaldo JSON excluyendo explícitamente
 * imágenes binarias, rutas privadas de identificación y URLs firmadas temporales.
 */
export function buildSafeBackupDataset(clients = []) {
  return clients.map((client) => {
    const vehicles = (client.vehicles || []).map((v) => {
      const quoteItems = (v.quote_items || []).map((item) => ({
        id: item.id,
        categoria: item.categoria,
        categoria_label: QUOTE_CATEGORY_LABELS[item.categoria] || item.categoria,
        descripcion: item.descripcion,
        costo: Number(item.costo),
        incluye_iva: Boolean(item.incluye_iva),
        subtotal: Number(item.subtotal),
        iva: Number(item.iva),
        gran_total: Number(item.gran_total),
        orden: item.orden,
      }));
      const totals = summarizeQuoteItems(quoteItems);

      return {
        id: v.id,
        placas: v.placas,
        kilometraje: v.kilometraje,
        nivel_combustible: v.nivel_combustible,
        detalles_esteticos: v.detalles_esteticos,
        nombre_recibe_listo: v.nombre_recibe_listo,
        marca: v.marca,
        modelo: v.modelo,
        anio: v.anio,
        color: v.color,
        vin: v.vin,
        falla_reportada: v.falla_reportada,
        estatus: v.estatus,
        estatus_label: VEHICLE_STATUS_LABELS[v.estatus] || v.estatus,
        vigencia_cotizacion_dias: v.vigencia_cotizacion_dias,
        fecha_ingreso: v.fecha_ingreso,
        fecha_salida: v.fecha_salida,
        cotizacion_resumen: totals,
        cotizacion_conceptos: quoteItems,
      };
    });

    const personasAutorizadas = (client.handover_persons || []).map((p) => ({
      id: p.id,
      nombre_completo: p.nombre_completo,
      rol: p.rol,
      es_mismo_cliente: Boolean(p.es_mismo_cliente),
      acepta_terminos: Boolean(p.acepta_terminos),
      terminos_aceptados_at: p.terminos_aceptados_at,
      // Nota de privacidad: id_front_path, id_back_path y URLs firmadas se omiten deliberadamente
    }));

    return {
      id: client.id,
      folio: client.folio,
      tipo: client.tipo,
      tipo_label: CLIENT_TYPE_LABELS[client.tipo] || client.tipo,
      origen: client.origen,
      origen_label: CLIENT_ORIGIN_LABELS[client.origen] || client.origen,
      nombre_o_razon_social: client.nombre_o_razon_social,
      contacto_responsable: client.contacto_responsable,
      telefono: client.telefono,
      correo: client.correo,
      rfc: client.rfc,
      domicilio: client.domicilio,
      acepta_terminos: Boolean(client.acepta_terminos),
      terminos_aceptados_at: client.terminos_aceptados_at,
      notas: client.notas,
      created_at: client.created_at,
      personas_entrega_recibe: personasAutorizadas,
      vehiculos: vehicles,
    };
  });
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Genera CSV tabular de clientes, vehículos y resumen de cotizaciones
 * sin exponer rutas ni URLs firmadas de identificaciones o comprobantes.
 */
export function buildSafeCsvString(clients = []) {
  const headers = [
    'Folio',
    'Tipo',
    'Origen',
    'NombreORazonSocial',
    'ContactoResponsable',
    'Telefono',
    'Correo',
    'RFC',
    'AceptaTerminos',
    'FechaRegistro',
    'Placas',
    'Marca',
    'Modelo',
    'Anio',
    'Kilometraje',
    'NivelCombustible',
    'EstatusVehiculo',
    'NombreRecibeListo',
    'ConceptosCotizacion',
    'SubtotalMXN',
    'Iva16MXN',
    'GranTotalMXN',
  ];

  const rows = [headers];
  const safeClients = buildSafeBackupDataset(clients);

  for (const c of safeClients) {
    if (c.vehiculos.length === 0) {
      rows.push([
        c.folio,
        c.tipo_label,
        c.origen_label,
        c.nombre_o_razon_social,
        c.contacto_responsable || '',
        c.telefono,
        c.correo || '',
        c.rfc || '',
        c.acepta_terminos ? 'Sí' : 'No',
        c.created_at || '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        0,
        '0.00',
        '0.00',
        '0.00',
      ]);
      continue;
    }

    for (const v of c.vehiculos) {
      rows.push([
        c.folio,
        c.tipo_label,
        c.origen_label,
        c.nombre_o_razon_social,
        c.contacto_responsable || '',
        c.telefono,
        c.correo || '',
        c.rfc || '',
        c.acepta_terminos ? 'Sí' : 'No',
        c.created_at || '',
        v.placas || '',
        v.marca || '',
        v.modelo || '',
        v.anio || '',
        v.kilometraje ?? '',
        v.nivel_combustible || '',
        v.estatus_label || '',
        v.nombre_recibe_listo || '',
        v.cotizacion_conceptos.length,
        v.cotizacion_resumen.subtotal.toFixed(2),
        v.cotizacion_resumen.iva.toFixed(2),
        v.cotizacion_resumen.gran_total.toFixed(2),
      ]);
    }
  }

  return '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
