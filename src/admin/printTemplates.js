import {
  CLIENT_TYPE_LABELS,
  HANDOVER_ROLE_LABELS,
  QUOTE_CATEGORY_LABELS,
  SERVICE_TYPE_LABELS,
  SHOP_INFO,
  VEHICLE_STATUS_LABELS,
  escapeHtml,
  formatDateOnly,
  formatDateTime,
  formatKm,
  formatMXN,
  formatPhoneDisplay,
  summarizeQuoteItems,
} from '../lib/formatters.js';

function renderPrintHeader(docTitle, folioPrimary, dateText, folioSecondary = '') {
  return `
    <div class="print-header">
      <div class="print-brand">
        <img class="print-logo" src="${SHOP_INFO.logoPrint}" alt="${escapeHtml(SHOP_INFO.name)}">
        <div>
          <div class="print-shop-name">${escapeHtml(SHOP_INFO.name)}</div>
          <div class="print-shop-meta">${escapeHtml(SHOP_INFO.subtitle)} · ${escapeHtml(SHOP_INFO.tagline)}</div>
          <div class="print-shop-meta">${escapeHtml(SHOP_INFO.address)}</div>
          <div class="print-shop-meta">Tel./WhatsApp: <strong>${escapeHtml(SHOP_INFO.phone)}</strong> · Correo: ${escapeHtml(SHOP_INFO.email)}</div>
        </div>
      </div>
      <div class="print-doc-meta">
        <div class="print-doc-type">${escapeHtml(docTitle)}</div>
        <div class="print-folio tabular">${escapeHtml(folioPrimary)}</div>
        ${folioSecondary ? `<div class="print-date tabular"><strong>${escapeHtml(folioSecondary)}</strong></div>` : ''}
        <div class="print-date tabular">${escapeHtml(dateText)}</div>
      </div>
    </div>
  `;
}

function mergeServiceData(vehicle, serviceOrder) {
  if (!serviceOrder) {
    return {
      folioOrden: '',
      placas: vehicle.placas,
      kilometraje: vehicle.kilometraje,
      nivel_combustible: vehicle.nivel_combustible,
      detalles_esteticos: vehicle.detalles_esteticos,
      nombre_entrega: null,
      nombre_recibe_listo: vehicle.nombre_recibe_listo,
      recibe_person_id: vehicle.recibe_person_id,
      tecnico_responsable: null,
      tipo_servicio: 'correctivo',
      falla_reportada: vehicle.falla_reportada,
      diagnostico_tecnico: null,
      notas_internas: null,
      estatus: vehicle.estatus,
      vigencia_cotizacion_dias: vehicle.vigencia_cotizacion_dias || 15,
      fecha_ingreso: vehicle.fecha_ingreso,
      fecha_entrega_estimada: null,
      fecha_salida: vehicle.fecha_salida,
    };
  }

  return {
    folioOrden: serviceOrder.folio_orden || '',
    placas: serviceOrder.placas_servicio || vehicle.placas,
    kilometraje: serviceOrder.kilometraje ?? vehicle.kilometraje,
    nivel_combustible: serviceOrder.nivel_combustible || vehicle.nivel_combustible,
    detalles_esteticos: serviceOrder.detalles_esteticos ?? vehicle.detalles_esteticos,
    nombre_entrega: serviceOrder.nombre_entrega || null,
    nombre_recibe_listo: serviceOrder.nombre_recibe_listo ?? vehicle.nombre_recibe_listo,
    recibe_person_id: serviceOrder.recibe_person_id || vehicle.recibe_person_id,
    tecnico_responsable: serviceOrder.tecnico_responsable || null,
    tipo_servicio: serviceOrder.tipo_servicio || 'correctivo',
    falla_reportada: serviceOrder.falla_reportada ?? vehicle.falla_reportada,
    diagnostico_tecnico: serviceOrder.diagnostico_tecnico || null,
    notas_internas: serviceOrder.notas_internas || null,
    estatus: serviceOrder.estatus || vehicle.estatus,
    vigencia_cotizacion_dias:
      serviceOrder.vigencia_cotizacion_dias ?? vehicle.vigencia_cotizacion_dias ?? 15,
    fecha_ingreso: serviceOrder.fecha_ingreso || vehicle.fecha_ingreso,
    fecha_entrega_estimada: serviceOrder.fecha_entrega_estimada || null,
    fecha_salida: serviceOrder.fecha_salida || null,
  };
}

/**
 * Genera el HTML monocromático imprimible de la ORDEN DE TRABAJO (OT-XXXX)
 * para control interno del taller y entrega al técnico responsable.
 * - Incluye técnico responsable, identidad fija del vehículo (VIN, marca, modelo, año, color),
 *   datos variables del servicio (placas, km, combustible, detalles estéticos), falla reportada,
 *   lista de trabajos/refacciones (con opción de mostrar u ocultar precios), espacio de diagnóstico,
 *   checklist de control de calidad y firmas internas.
 */
export function buildOrdenTrabajoPrintHtml({
  client,
  vehicle,
  serviceOrder,
  handoverPersons = [],
  quoteItems = [],
  showPrices = false,
}) {
  const svc = mergeServiceData(vehicle, serviceOrder);
  const totals = summarizeQuoteItems(quoteItems);
  const vehicleDesc = [vehicle.marca, vehicle.modelo, vehicle.anio]
    .filter(Boolean)
    .join(' ');

  const deliveryPerson =
    handoverPersons.find((p) => p.id === serviceOrder?.entrega_person_id) ||
    handoverPersons.find((p) => p.rol === 'entrega' || p.rol === 'ambos') ||
    null;

  const receiverPerson =
    handoverPersons.find((p) => p.id === svc.recibe_person_id) ||
    handoverPersons.find((p) => p.rol === 'recibe' || p.rol === 'ambos') ||
    null;

  const deliveryName =
    svc.nombre_entrega || deliveryPerson?.nombre_completo || client.nombre_o_razon_social;
  const receiverName =
    svc.nombre_recibe_listo || receiverPerson?.nombre_completo || 'Por confirmar';

  const itemsTableHtml =
    quoteItems.length > 0
      ? `
        <table class="print-quote-table">
          <thead>
            <tr>
              <th style="width: 28px;">#</th>
              <th style="width: 90px;">Categoría</th>
              <th>Descripción del trabajo / refacción asignada</th>
              <th style="width: 65px; text-align:center;">Hecho</th>
              ${showPrices ? '<th class="num" style="width: 92px;">Gran Total</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${quoteItems
              .map(
                (item, idx) => `
              <tr>
                <td class="num">${idx + 1}</td>
                <td>${escapeHtml(QUOTE_CATEGORY_LABELS[item.categoria] || item.categoria)}</td>
                <td><strong>${escapeHtml(item.descripcion)}</strong></td>
                <td style="text-align:center;">[ &nbsp; ]</td>
                ${showPrices ? `<td class="num">${escapeHtml(formatMXN(item.gran_total, false))}</td>` : ''}
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
        ${
          showPrices
            ? `
          <div class="print-totals-box" style="margin-top: 0.45rem;">
            <div class="print-totals-row"><span>Subtotal</span><strong>${escapeHtml(formatMXN(totals.subtotal))}</strong></div>
            <div class="print-totals-row"><span>IVA (16%)</span><strong>${escapeHtml(formatMXN(totals.iva))}</strong></div>
            <div class="print-totals-row"><span>Gran Total</span><strong>${escapeHtml(formatMXN(totals.gran_total))}</strong></div>
          </div>
        `
            : ''
        }
      `
      : `<div class="print-box-text" style="min-height: 44px;">Sin conceptos precargados en cotización. Registrar trabajos y refacciones requeridas en el apartado de diagnóstico.</div>`;

  return `
    <div class="print-preview-sheet">
      ${renderPrintHeader(
        'Orden de Trabajo — Control Interno de Taller',
        svc.folioOrden || client.folio,
        `Ingreso: ${formatDateTime(svc.fecha_ingreso || client.created_at)}`,
        svc.folioOrden ? `Expediente: ${client.folio}` : ''
      )}

      <div class="print-section-title">1. Asignación de taller y técnico responsable</div>
      <div class="print-grid-3">
        <div class="print-field">
          <span>Técnico responsable asignado</span>
          <strong>${escapeHtml(svc.tecnico_responsable || 'POR ASIGNAR')}</strong>
        </div>
        <div class="print-field">
          <span>Tipo de servicio</span>
          <strong>${escapeHtml(SERVICE_TYPE_LABELS[svc.tipo_servicio] || svc.tipo_servicio)}</strong>
        </div>
        <div class="print-field">
          <span>Estatus actual</span>
          <strong>${escapeHtml(VEHICLE_STATUS_LABELS[svc.estatus] || svc.estatus)}</strong>
        </div>
        <div class="print-field">
          <span>Fecha / hora de ingreso</span>
          <strong class="tabular">${escapeHtml(formatDateTime(svc.fecha_ingreso))}</strong>
        </div>
        <div class="print-field">
          <span>Entrega estimada</span>
          <strong class="tabular">${svc.fecha_entrega_estimada ? escapeHtml(formatDateTime(svc.fecha_entrega_estimada)) : 'Por definir'}</strong>
        </div>
        <div class="print-field">
          <span>Fecha real de salida</span>
          <strong class="tabular">${svc.fecha_salida ? escapeHtml(formatDateTime(svc.fecha_salida)) : 'Pendiente'}</strong>
        </div>
      </div>

      <div class="print-section-title">2. Datos del vehículo y cliente (${escapeHtml(CLIENT_TYPE_LABELS[client.tipo] || client.tipo)})</div>
      <div class="print-grid-3">
        <div class="print-field">
          <span>Placas (este servicio)</span>
          <strong class="tabular">${escapeHtml(svc.placas)}</strong>
        </div>
        <div class="print-field">
          <span>Marca / Modelo / Año</span>
          <strong>${escapeHtml(vehicleDesc || 'No especificado')}</strong>
        </div>
        <div class="print-field">
          <span>Color</span>
          <strong>${escapeHtml(vehicle.color || 'No especificado')}</strong>
        </div>
        <div class="print-field">
          <span>N.º de serie (VIN)</span>
          <strong class="tabular">${escapeHtml(vehicle.vin || 'No registrado')}</strong>
        </div>
        <div class="print-field">
          <span>Kilometraje de ingreso</span>
          <strong class="tabular">${escapeHtml(formatKm(svc.kilometraje))}</strong>
        </div>
        <div class="print-field">
          <span>Nivel de combustible</span>
          <strong>${escapeHtml(svc.nivel_combustible || 'No registrado')}</strong>
        </div>
        <div class="print-field">
          <span>Cliente / Flotilla</span>
          <strong>${escapeHtml(client.nombre_o_razon_social)}${client.contacto_responsable ? ` (${escapeHtml(client.contacto_responsable)})` : ''}</strong>
        </div>
        <div class="print-field">
          <span>Entregó unidad</span>
          <strong>${escapeHtml(deliveryName)}</strong>
        </div>
        <div class="print-field">
          <span>Recibirá vehículo listo</span>
          <strong>${escapeHtml(receiverName)}</strong>
        </div>
      </div>

      <div class="print-section-title">3. Falla reportada, detalles estéticos e indicaciones internas</div>
      <div class="print-grid-2">
        <div>
          <div style="font-size: 8.5px; font-weight: 700; text-transform: uppercase; color: #333; margin-bottom: 2px;">Falla reportada / Servicio solicitado</div>
          <div class="print-box-text">${escapeHtml(svc.falla_reportada || 'Revisión general y diagnóstico.')}</div>
        </div>
        <div>
          <div style="font-size: 8.5px; font-weight: 700; text-transform: uppercase; color: #333; margin-bottom: 2px;">Detalles estéticos previos y testigos al ingreso</div>
          <div class="print-box-text">${escapeHtml(svc.detalles_esteticos || 'Sin daños previos adicionales reportados.')}</div>
        </div>
      </div>
      ${
        svc.notas_internas
          ? `
        <div style="margin-top: 0.45rem;">
          <div style="font-size: 8.5px; font-weight: 700; text-transform: uppercase; color: #333; margin-bottom: 2px;">Indicaciones internas para el técnico</div>
          <div class="print-box-text">${escapeHtml(svc.notas_internas)}</div>
        </div>
      `
          : ''
      }

      <div class="print-section-title">4. Trabajos y refacciones de esta orden</div>
      ${itemsTableHtml}

      <div class="print-section-title">5. Diagnóstico, trabajos realizados y observaciones del técnico</div>
      <div class="print-box-text print-tech-notes">${escapeHtml(svc.diagnostico_tecnico || '')}</div>

      <div class="print-section-title">6. Control de calidad previo a entrega</div>
      <div class="print-checklist">
        <span>[ &nbsp; ] Revisión de niveles (aceite, refrigerante, frenos)</span>
        <span>[ &nbsp; ] Torque de birlos / tornillería crítica</span>
        <span>[ &nbsp; ] Escaneo / testigos de tablero apagados</span>
        <span>[ &nbsp; ] Prueba en ruta verificada</span>
        <span>[ &nbsp; ] Piezas sustituidas resguardadas</span>
        <span>[ &nbsp; ] Limpieza y entrega sin herramientas sueltas</span>
      </div>

      <div class="print-signatures">
        <div class="print-sig-col">
          <div class="print-sig-line"></div>
          <strong>Firma del técnico responsable</strong><br>
          ${escapeHtml(svc.tecnico_responsable || 'Nombre y firma')} · Fecha término: ____/____/______
        </div>
        <div class="print-sig-col">
          <div class="print-sig-line"></div>
          <strong>Control y liberación — Administración SEMMA</strong><br>
          ${escapeHtml(SHOP_INFO.subtitle)} · Km salida: __________
        </div>
      </div>

      <div class="print-footer-note">
        DOCUMENTO DE USO INTERNO DE TALLER · ${escapeHtml(SHOP_INFO.name)} · ${escapeHtml(svc.folioOrden || client.folio)} · No contiene imágenes de identificación oficial (resguardadas en expediente privado).
      </div>
    </div>
  `;
}

/**
 * Genera el HTML monocromático imprimible de la Carta Responsiva de Recepción y Servicio.
 */
export function buildCartaResponsivaHtml({
  client,
  vehicle,
  serviceOrder = null,
  handoverPersons = [],
  includeIdAnnex = false,
  signedIdUrls = [],
}) {
  const svc = mergeServiceData(vehicle, serviceOrder);

  const deliveryPerson =
    handoverPersons.find((p) => p.id === serviceOrder?.entrega_person_id) ||
    handoverPersons.find((p) => p.rol === 'entrega' || p.rol === 'ambos') ||
    handoverPersons[0] ||
    null;

  const receiverPerson =
    handoverPersons.find((p) => p.id === svc.recibe_person_id) ||
    handoverPersons.find((p) => p.rol === 'recibe' || p.rol === 'ambos') ||
    null;

  const deliveryName =
    svc.nombre_entrega ||
    (deliveryPerson
      ? `${deliveryPerson.nombre_completo} (${HANDOVER_ROLE_LABELS[deliveryPerson.rol] || deliveryPerson.rol})`
      : client.nombre_o_razon_social);

  const receiverName =
    svc.nombre_recibe_listo ||
    receiverPerson?.nombre_completo ||
    'Por confirmar al momento de entrega';

  const vehicleDesc = [vehicle.marca, vehicle.modelo, vehicle.anio]
    .filter(Boolean)
    .join(' ');

  const annexHtml =
    includeIdAnnex && signedIdUrls.length > 0
      ? `
        <div class="print-page-break">
          ${renderPrintHeader(
            'Anexo de Control Interno — Identificación Oficial',
            svc.folioOrden || client.folio,
            `Generado: ${formatDateTime(new Date().toISOString())}`,
            svc.folioOrden ? `Expediente: ${client.folio}` : ''
          )}
          <p style="font-size: 9.5px; color: #222; margin-bottom: 0.5rem;">
            <strong>USO EXCLUSIVO DE CONTROL INTERNO SEMMA.</strong> Documentación resguardada conforme al Aviso de Privacidad (LFPDPPP 2025) únicamente para acreditar la identidad de la persona que entrega y/o recibe el vehículo placas <strong>${escapeHtml(svc.placas)}</strong>. No entregar copia a terceros no autorizados.
          </p>
          ${signedIdUrls
            .map(
              (entry) => `
              <div class="print-section-title">
                ${escapeHtml(entry.nombre_completo)} — ${escapeHtml(HANDOVER_ROLE_LABELS[entry.rol] || entry.rol)}
                · Fecha: <span class="tabular">${escapeHtml(formatDateTime(entry.fecha_entrega_recepcion || entry.created_at))}</span>
                ${entry.terminos_aceptados_at ? ` · Términos aceptados: ${escapeHtml(formatDateTime(entry.terminos_aceptados_at))}` : ''}
              </div>
              <div class="print-id-grid">
                <div class="print-id-frame">
                  ${entry.frontUrl ? `<img src="${escapeHtml(entry.frontUrl)}" alt="Anverso de identificación">` : '<p>Sin imagen disponible</p>'}
                  <span>Anverso de identificación oficial</span>
                </div>
                <div class="print-id-frame">
                  ${entry.backUrl ? `<img src="${escapeHtml(entry.backUrl)}" alt="Reverso de identificación">` : '<p>Sin imagen disponible</p>'}
                  <span>Reverso de identificación oficial</span>
                </div>
              </div>
            `
            )
            .join('')}
        </div>
      `
      : '';

  return `
    <div class="print-preview-sheet">
      ${renderPrintHeader(
        'Carta Responsiva de Recepción y Servicio',
        svc.folioOrden || client.folio,
        `Ingreso: ${formatDateTime(svc.fecha_ingreso || client.created_at)}`,
        svc.folioOrden ? `Expediente: ${client.folio}` : ''
      )}

      <div class="print-section-title">1. Datos del cliente (${escapeHtml(CLIENT_TYPE_LABELS[client.tipo] || client.tipo)})</div>
      <div class="print-grid-2">
        <div class="print-field">
          <span>${client.tipo === 'flotilla' ? 'Empresa / Razón social' : 'Nombre completo'}</span>
          <strong>${escapeHtml(client.nombre_o_razon_social)}</strong>
        </div>
        <div class="print-field">
          <span>Teléfono / WhatsApp</span>
          <strong class="tabular">${escapeHtml(formatPhoneDisplay(client.telefono))}</strong>
        </div>
        ${
          client.contacto_responsable
            ? `<div class="print-field"><span>Contacto responsable</span><strong>${escapeHtml(client.contacto_responsable)}</strong></div>`
            : ''
        }
        <div class="print-field">
          <span>Correo electrónico</span>
          <strong>${escapeHtml(client.correo || 'No proporcionado')}</strong>
        </div>
        <div class="print-field">
          <span>RFC</span>
          <strong>${escapeHtml(client.rfc || 'No proporcionado')}</strong>
        </div>
        <div class="print-field">
          <span>Domicilio</span>
          <strong>${escapeHtml(client.domicilio || 'No proporcionado')}</strong>
        </div>
      </div>

      <div class="print-section-title">2. Datos del vehículo e inventario de recepción</div>
      <div class="print-grid-3">
        <div class="print-field">
          <span>Placas</span>
          <strong class="tabular">${escapeHtml(svc.placas)}</strong>
        </div>
        <div class="print-field">
          <span>Kilometraje de ingreso</span>
          <strong class="tabular">${escapeHtml(formatKm(svc.kilometraje))}</strong>
        </div>
        <div class="print-field">
          <span>Nivel de combustible</span>
          <strong>${escapeHtml(svc.nivel_combustible || 'No registrado')}</strong>
        </div>
        <div class="print-field">
          <span>Vehículo (Marca / Modelo / Año)</span>
          <strong>${escapeHtml(vehicleDesc || 'No especificado')}</strong>
        </div>
        <div class="print-field">
          <span>Color</span>
          <strong>${escapeHtml(vehicle.color || 'No especificado')}</strong>
        </div>
        <div class="print-field">
          <span>N.º de serie (VIN)</span>
          <strong class="tabular">${escapeHtml(vehicle.vin || 'No registrado')}</strong>
        </div>
        <div class="print-field">
          <span>Técnico responsable</span>
          <strong>${escapeHtml(svc.tecnico_responsable || 'Por asignar')}</strong>
        </div>
        <div class="print-field">
          <span>Fecha de ingreso</span>
          <strong class="tabular">${escapeHtml(formatDateTime(svc.fecha_ingreso))}</strong>
        </div>
        <div class="print-field">
          <span>Fecha de salida</span>
          <strong class="tabular">${svc.fecha_salida ? escapeHtml(formatDateTime(svc.fecha_salida)) : 'Pendiente'}</strong>
        </div>
      </div>

      <div class="print-grid-2" style="margin-top: 0.45rem;">
        <div>
          <div style="font-size: 8.5px; font-weight: 700; text-transform: uppercase; color: #333; margin-bottom: 2px;">Detalles estéticos, golpes, rayones e inventario previo</div>
          <div class="print-box-text">${escapeHtml(svc.detalles_esteticos || 'Sin observaciones estéticas adicionales registradas al ingreso.')}</div>
        </div>
        <div>
          <div style="font-size: 8.5px; font-weight: 700; text-transform: uppercase; color: #333; margin-bottom: 2px;">Falla reportada / Servicio solicitado</div>
          <div class="print-box-text">${escapeHtml(svc.falla_reportada || 'Revisión y diagnóstico general solicitado en recepción.')}</div>
        </div>
      </div>

      <div class="print-section-title">3. Persona que entrega y persona autorizada para recibir el vehículo listo</div>
      <div class="print-grid-2">
        <div class="print-field">
          <span>Persona que entrega (y/o acredita recepción)</span>
          <strong>${escapeHtml(deliveryName)}</strong>
          ${deliveryPerson ? `<span style="margin-top:2px;">Fecha registro: <strong class="tabular" style="display:inline;font-size:9px;">${escapeHtml(formatDateTime(deliveryPerson.fecha_entrega_recepcion || deliveryPerson.created_at))}</strong></span>` : ''}
        </div>
        <div class="print-field">
          <span>Persona autorizada para recibir vehículo listo</span>
          <strong>${escapeHtml(receiverName)}</strong>
          ${receiverPerson ? `<span style="margin-top:2px;">Fecha registro: <strong class="tabular" style="display:inline;font-size:9px;">${escapeHtml(formatDateTime(receiverPerson.fecha_entrega_recepcion || receiverPerson.created_at))}</strong></span>` : ''}
        </div>
      </div>

      <div class="print-section-title">4. Declaraciones, garantía y aviso de privacidad</div>
      <ol class="print-clauses">
        <li><strong>Procedencia lícita:</strong> Declaro bajo protesta de decir verdad ser propietario legítimo o contar con autorización expresa para ingresar el vehículo descrito, liberando a SEMMA Servicio Automotriz de responsabilidades por propiedad, adeudos o derechos de terceros.</li>
        <li><strong>Diagnóstico y trabajos adicionales:</strong> Autorizo la revisión técnica y desmontaje necesario para el presupuesto. Ningún trabajo adicional se realizará sin autorización previa verificable.</li>
        <li><strong>Refacciones y objetos personales:</strong> Se utilizan refacciones nuevas y adecuadas salvo autorización expresa; piezas aportadas por el cliente cuentan únicamente con garantía sobre mano de obra. Declaro haber retirado dinero, documentos y objetos de valor no puestos a resguardo.</li>
        <li><strong>Garantía mínima del servicio:</strong> Todos los trabajos realizados por SEMMA Servicio Automotriz cuentan con <strong>garantía por escrito de 90 días naturales</strong> contados a partir de la entrega real del vehículo (o plazo mayor pactado). El tiempo en taller por garantía no se descuenta del plazo vigente. No cubre desgaste natural, accidentes, inundación, sobrecalentamiento por falta de niveles, mal uso ni intervención de terceros.</li>
        <li><strong>Garantía en servicios de mantenimiento y multa por almacenamiento:</strong> La garantía para los servicios de mantenimiento solo será aplicable en los <strong>30 días</strong> posteriores de haberse realizado el servicio, independientemente de la fecha en que haya sido recogido el vehículo. Cada <strong>24 horas</strong> en que el propietario o persona debidamente registrada en el sistema para la recolección del vehículo se demore en realizar dicha acción a partir de la fecha establecida por SEMMA al haber sido completado el servicio y enviarse la notificación al número de teléfono registrado en el sistema, será acreedora de una <strong>multa por almacenamiento del vehículo de $300.00 (trescientos pesos moneda nacional)</strong> acumulable hasta que se realice la recolección del bien o se disponga de este mismo por el medio que SEMMA considere conveniente.</li>
        <li><strong>Piezas y refacciones eléctricas:</strong> En el caso de piezas o refacciones eléctricas, SEMMA no se hará responsable de fallas una vez entregado el vehículo; el cliente deberá hacer válida la garantía de la pieza o refacción por sus propios medios.</li>
        <li><strong>Aviso de Privacidad (LFPDPPP — DOF 20-03-2025 / reforma 14-11-2025, Arts. 15, 16 y 21–40):</strong> ${escapeHtml(SHOP_INFO.name)} (${escapeHtml(SHOP_INFO.subtitle)}), con domicilio en ${escapeHtml(SHOP_INFO.address)}, trata sus datos de identificación, contacto, vehiculares, fiscales opcionales (RFC) y las fotografías de anverso y reverso de la identificación oficial de quien entrega/recibe <strong>únicamente para finalidades primarias del servicio, acreditar identidad, vincular entrega/recepción e integrar esta Carta Responsiva</strong> bajo almacenamiento privado exclusivo del administrador (no se recaban datos personales sensibles ni se realizan finalidades secundarias comerciales ni transferencias sujetas a consentimiento). Para limitar el uso/divulgación, revocar consentimiento o ejercer <strong>Derechos ARCO gratuitos</strong> (plazo de 20 días hábiles para respuesta + 15 días hábiles para ejecución, Art. 31), acuda a recepción o escriba a ${escapeHtml(SHOP_INFO.email)} / Tel. ${escapeHtml(SHOP_INFO.phone)}. Cambios al aviso disponibles en recepción y en el portal de registro. Autoridad garante: <strong>Secretaría Anticorrupción y Buen Gobierno</strong> (Art. 40, plazo de 15 días hábiles).</li>
      </ol>

      <div class="print-consent-box">
        <strong>Constancia digital de aceptación de términos y condiciones:</strong><br>
        Cliente: <strong>${client.acepta_terminos ? 'Aceptado' : 'Pendiente de firma física'}</strong>${client.terminos_aceptados_at ? ` · Fecha/hora: <span class="tabular">${escapeHtml(formatDateTime(client.terminos_aceptados_at))}</span>` : ''}
        ${
          deliveryPerson
            ? `<br>Persona que entrega/recibe (${escapeHtml(deliveryPerson.nombre_completo)}): <strong>${deliveryPerson.acepta_terminos ? 'Aceptado' : 'Pendiente'}</strong>${deliveryPerson.terminos_aceptados_at ? ` · Fecha/hora: <span class="tabular">${escapeHtml(formatDateTime(deliveryPerson.terminos_aceptados_at))}</span>` : ''}`
            : ''
        }
      </div>

      <div class="print-signatures">
        <div class="print-sig-col">
          <div class="print-sig-line"></div>
          <strong>Firma de conformidad — Cliente / Entrega</strong><br>
          ${escapeHtml(svc.nombre_entrega || deliveryPerson?.nombre_completo || client.nombre_o_razon_social)}
        </div>
        <div class="print-sig-col">
          <div class="print-sig-line"></div>
          <strong>Recepción — SEMMA Servicio Automotriz</strong><br>
          ${escapeHtml(SHOP_INFO.subtitle)}
        </div>
      </div>

      <div class="print-consent-box" style="margin-top: 0.9rem;">
        <strong>Constancia de entrega del vehículo listo:</strong> Recibo la unidad placas <strong>${escapeHtml(svc.placas)}</strong> a entera satisfacción, enterado de la garantía escrita de <strong>90 días naturales</strong>.
        Nombre quien recibe: <strong>${escapeHtml(receiverName)}</strong> · Fecha entrega: _______________ · Km salida: ___________ · Firma: ________________________
      </div>

      <div class="print-footer-note">
        ${escapeHtml(SHOP_INFO.name)} · ${escapeHtml(SHOP_INFO.address)} · Tel./WhatsApp ${escapeHtml(SHOP_INFO.phone)} · Documento interno de recepción y servicio (no sustituye CFDI).
      </div>

      ${annexHtml}
    </div>
  `;
}

/**
 * Genera el HTML monocromático imprimible de la Cotización multi-concepto.
 */
export function buildCotizacionPrintHtml({
  client,
  vehicle,
  serviceOrder = null,
  quoteItems = [],
}) {
  const svc = mergeServiceData(vehicle, serviceOrder);
  const totals = summarizeQuoteItems(quoteItems);
  const vigenciaDias = Number(svc.vigencia_cotizacion_dias) || 15;
  const issuedDate = new Date();
  const validUntil = new Date(issuedDate.getTime() + vigenciaDias * 86400000);
  const vehicleDesc = [vehicle.marca, vehicle.modelo, vehicle.anio]
    .filter(Boolean)
    .join(' ');

  const rowsHtml =
    quoteItems.length > 0
      ? quoteItems
          .map(
            (item, idx) => `
          <tr>
            <td class="num">${idx + 1}</td>
            <td>${escapeHtml(QUOTE_CATEGORY_LABELS[item.categoria] || item.categoria)}</td>
            <td>
              <strong>${escapeHtml(item.descripcion)}</strong><br>
              <small style="color:#444;">${item.incluye_iva ? 'Precio capturado con IVA incluido' : 'Precio base más IVA (16%)'}</small>
            </td>
            <td class="num">${escapeHtml(formatMXN(item.costo, false))}</td>
            <td class="num">${escapeHtml(formatMXN(item.subtotal, false))}</td>
            <td class="num">${escapeHtml(formatMXN(item.iva, false))}</td>
            <td class="num"><strong>${escapeHtml(formatMXN(item.gran_total, false))}</strong></td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="7" style="text-align:center; padding: 14px; color:#555;">Sin conceptos registrados en esta cotización.</td></tr>`;

  return `
    <div class="print-preview-sheet">
      ${renderPrintHeader(
        'Cotización de Servicio Automotriz',
        svc.folioOrden || client.folio,
        `Fecha emisión: ${formatDateOnly(issuedDate.toISOString())}`,
        svc.folioOrden ? `Expediente: ${client.folio}` : ''
      )}

      <div class="print-section-title">Datos del cliente y vehículo</div>
      <div class="print-grid-2">
        <div class="print-field">
          <span>Cliente / Razón social (${escapeHtml(CLIENT_TYPE_LABELS[client.tipo] || client.tipo)})</span>
          <strong>${escapeHtml(client.nombre_o_razon_social)}</strong>
        </div>
        <div class="print-field">
          <span>Teléfono / WhatsApp</span>
          <strong class="tabular">${escapeHtml(formatPhoneDisplay(client.telefono))}</strong>
        </div>
        <div class="print-field">
          <span>Correo / RFC</span>
          <strong>${escapeHtml([client.correo, client.rfc].filter(Boolean).join(' · ') || 'No proporcionado')}</strong>
        </div>
        <div class="print-field">
          <span>Vehículo y placas</span>
          <strong>${escapeHtml(vehicleDesc ? `${vehicleDesc} — Placas: ${svc.placas}` : `Placas: ${svc.placas}`)}</strong>
        </div>
        <div class="print-field">
          <span>Kilometraje / Combustible</span>
          <strong class="tabular">${escapeHtml(formatKm(svc.kilometraje))} · ${escapeHtml(svc.nivel_combustible || 'N/D')}</strong>
        </div>
        <div class="print-field">
          <span>Vigencia de la cotización</span>
          <strong class="tabular">${vigenciaDias} días naturales (hasta ${escapeHtml(formatDateOnly(validUntil.toISOString()))})</strong>
        </div>
      </div>

      <div class="print-section-title">Desglose de conceptos (Pesos Mexicanos MXN)</div>
      <table class="print-quote-table">
        <thead>
          <tr>
            <th style="width: 30px;">#</th>
            <th style="width: 85px;">Categoría</th>
            <th>Descripción</th>
            <th class="num" style="width: 82px;">Costo base</th>
            <th class="num" style="width: 82px;">Subtotal</th>
            <th class="num" style="width: 78px;">IVA 16%</th>
            <th class="num" style="width: 90px;">Gran Total</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="print-totals-box">
        <div class="print-totals-row">
          <span>Subtotal General</span>
          <strong>${escapeHtml(formatMXN(totals.subtotal))}</strong>
        </div>
        <div class="print-totals-row">
          <span>IVA Total (16%)</span>
          <strong>${escapeHtml(formatMXN(totals.iva))}</strong>
        </div>
        <div class="print-totals-row">
          <span>Gran Total General</span>
          <strong>${escapeHtml(formatMXN(totals.gran_total))}</strong>
        </div>
      </div>

      <div class="print-section-title">Condiciones comerciales y garantía</div>
      <ul class="print-clauses">
        <li>Precios expresados en pesos mexicanos (MXN). Presupuesto vigente durante <strong>${vigenciaDias} días naturales</strong> a partir de la fecha de emisión; precios de refacciones sujetos a disponibilidad de proveedor.</li>
        <li>Cualquier trabajo o refacción adicional detectada durante el desarmado requerirá autorización previa del cliente.</li>
        <li>Para refacciones bajo pedido o reparaciones mayores podrá solicitarse anticipo del 30% al 50%.</li>
        <li>Todos los trabajos realizados cuentan con <strong>garantía mínima por escrito de 90 días naturales</strong> desde la entrega real del vehículo (en piezas aportadas por el cliente la garantía aplica únicamente a mano de obra).</li>
        <li>La garantía para los servicios de mantenimiento solo será aplicable en los <strong>30 días</strong> posteriores de haberse realizado el servicio, independientemente de la fecha en que haya sido recogido el vehículo. Cada <strong>24 horas</strong> en que el propietario o persona debidamente registrada en el sistema para la recolección del vehículo se demore en realizar dicha acción a partir de la fecha establecida por SEMMA al haber sido completado el servicio y enviarse la notificación al número de teléfono registrado en el sistema, será acreedora de una <strong>multa por almacenamiento del vehículo de $300.00 (trescientos pesos moneda nacional)</strong> acumulable hasta que se realice la recolección del bien o se disponga de este mismo por el medio que SEMMA considere conveniente.</li>
        <li>En el caso de piezas o refacciones eléctricas, SEMMA no se hará responsable de fallas una vez entregado el vehículo; el cliente deberá hacer válida la garantía de la pieza o refacción por sus propios medios.</li>
      </ul>

      <div class="print-consent-box" style="text-align: center; font-weight: 700;">
        Esta cotización no sustituye factura fiscal (CFDI). Si requiere CFDI, solicítelo al realizar su pago presentando constancia de situación fiscal y uso de CFDI.
      </div>

      <div class="print-signatures">
        <div class="print-sig-col">
          <div class="print-sig-line"></div>
          <strong>Autorización del cliente</strong><br>
          Nombre y firma de aprobación
        </div>
        <div class="print-sig-col">
          <div class="print-sig-line"></div>
          <strong>Elaboró — SEMMA Servicio Automotriz</strong><br>
          Tel./WhatsApp: ${escapeHtml(SHOP_INFO.phone)}
        </div>
      </div>
    </div>
  `;
}
