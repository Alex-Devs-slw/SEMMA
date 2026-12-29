import {
  CLIENT_ORIGIN_LABELS,
  CLIENT_TYPE_LABELS,
  QUOTE_CATEGORY_LABELS,
  SERVICE_TYPE_LABELS,
  VEHICLE_STATUS_LABELS,
  summarizeQuoteItems,
} from '../lib/formatters.js';

/**
 * Construye un objeto limpio de respaldo JSON excluyendo explícitamente
 * imágenes binarias, rutas privadas de identificación y URLs firmadas temporales.
 * Incluye historial de órdenes de trabajo (servicios) por vehículo.
 */
export function buildSafeBackupDataset(clients = []) {
  return clients.map((client) => {
    const vehicles = (client.vehicles || []).map((v) => {
      const allQuoteItems = v.quote_items || [];
      const orders = (v.service_orders || []).map((so) => {
        const orderQuotes = allQuoteItems
          .filter((qi) => qi.service_order_id === so.id)
          .map((item) => ({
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
        return {
          id: so.id,
          folio_orden: so.folio_orden,
          tipo_servicio: so.tipo_servicio,
          tipo_servicio_label: SERVICE_TYPE_LABELS[so.tipo_servicio] || so.tipo_servicio,
          estatus: so.estatus,
          estatus_label: VEHICLE_STATUS_LABELS[so.estatus] || so.estatus,
          tecnico_responsable: so.tecnico_responsable || null,
          placas_servicio: so.placas_servicio,
          kilometraje: so.kilometraje,
          nivel_combustible: so.nivel_combustible,
          detalles_esteticos: so.detalles_esteticos,
          nombre_entrega: so.nombre_entrega,
          nombre_recibe_listo: so.nombre_recibe_listo,
          falla_reportada: so.falla_reportada,
          diagnostico_tecnico: so.diagnostico_tecnico,
          fecha_ingreso: so.fecha_ingreso,
          fecha_entrega_estimada: so.fecha_entrega_estimada,
          fecha_salida: so.fecha_salida,
          vigencia_cotizacion_dias: so.vigencia_cotizacion_dias,
          cotizacion_resumen: summarizeQuoteItems(orderQuotes),
          cotizacion_conceptos: orderQuotes,
        };
      });

      const unlinkedQuotes = allQuoteItems
        .filter((qi) => !qi.service_order_id)
        .map((item) => ({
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

      return {
        id: v.id,
        placas: v.placas,
        marca: v.marca,
        modelo: v.modelo,
        anio: v.anio,
        color: v.color,
        vin: v.vin,
        kilometraje: v.kilometraje,
        nivel_combustible: v.nivel_combustible,
        detalles_esteticos: v.detalles_esteticos,
        nombre_recibe_listo: v.nombre_recibe_listo,
        estatus: v.estatus,
        estatus_label: VEHICLE_STATUS_LABELS[v.estatus] || v.estatus,
        cotizacion_resumen: summarizeQuoteItems(allQuoteItems),
        cotizacion_conceptos: unlinkedQuotes.length > 0 ? unlinkedQuotes : undefined,
        ordenes_trabajo: orders,
      };
    });

    const personasAutorizadas = (client.handover_persons || []).map((p) => ({
      id: p.id,
      nombre_completo: p.nombre_completo,
      rol: p.rol,
      es_mismo_cliente: Boolean(p.es_mismo_cliente),
      fecha_entrega_recepcion: p.fecha_entrega_recepcion || p.created_at || null,
      acepta_terminos: Boolean(p.acepta_terminos),
      terminos_aceptados_at: p.terminos_aceptados_at,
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
 * Genera CSV tabular de clientes, vehículos, órdenes de trabajo y cotizaciones
 * sin exponer rutas ni URLs firmadas de identificaciones o comprobantes.
 */
export function buildSafeCsvString(clients = []) {
  const headers = [
    'FolioCliente',
    'Tipo',
    'Origen',
    'NombreORazonSocial',
    'ContactoResponsable',
    'Telefono',
    'Correo',
    'RFC',
    'Placas',
    'Marca',
    'Modelo',
    'Anio',
    'VIN',
    'FolioOrdenTrabajo',
    'TipoServicio',
    'TecnicoResponsable',
    'Kilometraje',
    'NivelCombustible',
    'EstatusOrden',
    'NombreRecibeListo',
    'FechaIngreso',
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
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        c.created_at || '',
        0,
        '0.00',
        '0.00',
        '0.00',
      ]);
      continue;
    }

    for (const v of c.vehiculos) {
      if (v.ordenes_trabajo && v.ordenes_trabajo.length > 0) {
        for (const so of v.ordenes_trabajo) {
          rows.push([
            c.folio,
            c.tipo_label,
            c.origen_label,
            c.nombre_o_razon_social,
            c.contacto_responsable || '',
            c.telefono,
            c.correo || '',
            c.rfc || '',
            so.placas_servicio || v.placas || '',
            v.marca || '',
            v.modelo || '',
            v.anio || '',
            v.vin || '',
            so.folio_orden || '',
            so.tipo_servicio_label || '',
            so.tecnico_responsable || '',
            so.kilometraje ?? '',
            so.nivel_combustible || '',
            so.estatus_label || '',
            so.nombre_recibe_listo || '',
            so.fecha_ingreso || '',
            so.cotizacion_conceptos.length,
            so.cotizacion_resumen.subtotal.toFixed(2),
            so.cotizacion_resumen.iva.toFixed(2),
            so.cotizacion_resumen.gran_total.toFixed(2),
          ]);
        }
      } else {
        rows.push([
          c.folio,
          c.tipo_label,
          c.origen_label,
          c.nombre_o_razon_social,
          c.contacto_responsable || '',
          c.telefono,
          c.correo || '',
          c.rfc || '',
          v.placas || '',
          v.marca || '',
          v.modelo || '',
          v.anio || '',
          v.vin || '',
          '',
          '',
          '',
          v.kilometraje ?? '',
          v.nivel_combustible || '',
          v.estatus_label || '',
          v.nombre_recibe_listo || '',
          c.created_at || '',
          (v.cotizacion_conceptos || []).length,
          v.cotizacion_resumen.subtotal.toFixed(2),
          v.cotizacion_resumen.iva.toFixed(2),
          v.cotizacion_resumen.gran_total.toFixed(2),
        ]);
      }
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
