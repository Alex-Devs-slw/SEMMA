import {
  CLIENT_TYPE_LABELS,
  HANDOVER_ROLE_LABELS,
  QUOTE_CATEGORY_LABELS,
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

function renderPrintHeader(docTitle, folio, dateText) {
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
        <div class="print-folio tabular">${escapeHtml(folio)}</div>
        <div class="print-date tabular">${escapeHtml(dateText)}</div>
      </div>
    </div>
  `;
}

/**
 * Genera el HTML monocromático imprimible de la Carta Responsiva de Recepción y Servicio.
 * - Garantía mínima de 90 días naturales.
 * - Opcionalmente incluye hoja anexa de control interno con anverso y reverso de INE
 *   cargados mediante URLs firmadas temporales.
 */
export function buildCartaResponsivaHtml({
  client,
  vehicle,
  handoverPersons = [],
  includeIdAnnex = false,
  signedIdUrls = [],
}) {
  const deliveryPerson =
    handoverPersons.find((p) => p.rol === 'entrega' || p.rol === 'ambos') ||
    handoverPersons[0] ||
    null;

  const receiverPerson =
    handoverPersons.find((p) => p.id === vehicle.recibe_person_id) ||
    handoverPersons.find((p) => p.rol === 'recibe' || p.rol === 'ambos') ||
    null;

  const receiverName =
    vehicle.nombre_recibe_listo ||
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
            client.folio,
            `Generado: ${formatDateTime(new Date().toISOString())}`
          )}
          <p style="font-size: 9.5px; color: #222; margin-bottom: 0.5rem;">
            <strong>USO EXCLUSIVO DE CONTROL INTERNO SEMMA.</strong> Documentación resguardada conforme al Aviso de Privacidad (LFPDPPP 2025) únicamente para acreditar la identidad de la persona que entrega y/o recibe el vehículo placas <strong>${escapeHtml(vehicle.placas)}</strong>. No entregar copia a terceros no autorizados.
          </p>
          ${signedIdUrls
            .map(
              (entry) => `
              <div class="print-section-title">
                ${escapeHtml(entry.nombre_completo)} — ${escapeHtml(HANDOVER_ROLE_LABELS[entry.rol] || entry.rol)}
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
        client.folio,
        `Ingreso: ${formatDateTime(vehicle.fecha_ingreso || client.created_at)}`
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
          <strong class="tabular">${escapeHtml(vehicle.placas)}</strong>
        </div>
        <div class="print-field">
          <span>Kilometraje de ingreso</span>
          <strong class="tabular">${escapeHtml(formatKm(vehicle.kilometraje))}</strong>
        </div>
        <div class="print-field">
          <span>Nivel de combustible</span>
          <strong>${escapeHtml(vehicle.nivel_combustible || 'No registrado')}</strong>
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
          <span>Estatus actual</span>
          <strong>${escapeHtml(VEHICLE_STATUS_LABELS[vehicle.estatus] || vehicle.estatus)}</strong>
        </div>
        <div class="print-field">
          <span>Fecha de ingreso</span>
          <strong class="tabular">${escapeHtml(formatDateTime(vehicle.fecha_ingreso))}</strong>
        </div>
        <div class="print-field">
          <span>Fecha de salida</span>
          <strong class="tabular">${vehicle.fecha_salida ? escapeHtml(formatDateTime(vehicle.fecha_salida)) : 'Pendiente'}</strong>
        </div>
      </div>

      <div class="print-grid-2" style="margin-top: 0.45rem;">
        <div>
          <div style="font-size: 8.5px; font-weight: 700; text-transform: uppercase; color: #333; margin-bottom: 2px;">Detalles estéticos, golpes, rayones e inventario previo</div>
          <div class="print-box-text">${escapeHtml(vehicle.detalles_esteticos || 'Sin observaciones estéticas adicionales registradas al ingreso.')}</div>
        </div>
        <div>
          <div style="font-size: 8.5px; font-weight: 700; text-transform: uppercase; color: #333; margin-bottom: 2px;">Falla reportada / Servicio solicitado</div>
          <div class="print-box-text">${escapeHtml(vehicle.falla_reportada || 'Revisión y diagnóstico general solicitado en recepción.')}</div>
        </div>
      </div>

      <div class="print-section-title">3. Persona que entrega y persona autorizada para recibir el vehículo listo</div>
      <div class="print-grid-2">
        <div class="print-field">
          <span>Persona que entrega (y/o acredita recepción)</span>
          <strong>${escapeHtml(deliveryPerson ? `${deliveryPerson.nombre_completo} (${HANDOVER_ROLE_LABELS[deliveryPerson.rol] || deliveryPerson.rol})` : client.nombre_o_razon_social)}</strong>
        </div>
        <div class="print-field">
          <span>Persona autorizada para recibir vehículo listo</span>
          <strong>${escapeHtml(receiverName)}</strong>
        </div>
      </div>

      <div class="print-section-title">4. Declaraciones, garantía y aviso de privacidad</div>
      <ol class="print-clauses">
        <li><strong>Procedencia lícita:</strong> Declaro bajo protesta de decir verdad ser propietario legítimo o contar con autorización expresa para ingresar el vehículo descrito, liberando a SEMMA Servicio Automotriz de responsabilidades por propiedad, adeudos o derechos de terceros.</li>
        <li><strong>Diagnóstico y trabajos adicionales:</strong> Autorizo la revisión técnica y desmontaje necesario para el presupuesto. Ningún trabajo adicional se realizará sin autorización previa verificable.</li>
        <li><strong>Refacciones y objetos personales:</strong> Se utilizan refacciones nuevas y adecuadas salvo autorización expresa; piezas aportadas por el cliente cuentan únicamente con garantía sobre mano de obra. Declaro haber retirado dinero, documentos y objetos de valor no puestos a resguardo.</li>
        <li><strong>Garantía mínima del servicio:</strong> Todos los trabajos realizados por SEMMA Servicio Automotriz cuentan con <strong>garantía por escrito de 90 días naturales</strong> contados a partir de la entrega real del vehículo (o plazo mayor pactado). El tiempo en taller por garantía no se descuenta del plazo vigente. No cubre desgaste natural, accidentes, inundación, sobrecalentamiento por falta de niveles, mal uso ni intervención de terceros.</li>
        <li><strong>Privacidad e identificación oficial (LFPDPPP 2025):</strong> Los datos personales y las fotografías de anverso y reverso de la identificación oficial recabadas se resguardan bajo acceso privado exclusivo del administrador para acreditar identidad, vincular entrega/recepción e integrar esta Carta Responsiva. Derechos ARCO (plazos 20+15 días hábiles) en ${escapeHtml(SHOP_INFO.email)} o ${escapeHtml(SHOP_INFO.phone)}. Autoridad supervisora: Secretaría Anticorrupción y Buen Gobierno.</li>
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
          ${escapeHtml(deliveryPerson?.nombre_completo || client.nombre_o_razon_social)}
        </div>
        <div class="print-sig-col">
          <div class="print-sig-line"></div>
          <strong>Recepción — SEMMA Servicio Automotriz</strong><br>
          ${escapeHtml(SHOP_INFO.subtitle)}
        </div>
      </div>

      <div class="print-consent-box" style="margin-top: 0.9rem;">
        <strong>Constancia de entrega del vehículo listo:</strong> Recibo la unidad placas <strong>${escapeHtml(vehicle.placas)}</strong> a entera satisfacción, enterado de la garantía escrita de <strong>90 días naturales</strong>.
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
export function buildCotizacionPrintHtml({ client, vehicle, quoteItems = [] }) {
  const totals = summarizeQuoteItems(quoteItems);
  const vigenciaDias = Number(vehicle.vigencia_cotizacion_dias) || 15;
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
        client.folio,
        `Fecha emisión: ${formatDateOnly(issuedDate.toISOString())}`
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
          <strong>${escapeHtml(vehicleDesc ? `${vehicleDesc} — Placas: ${vehicle.placas}` : `Placas: ${vehicle.placas}`)}</strong>
        </div>
        <div class="print-field">
          <span>Kilometraje / Combustible</span>
          <strong class="tabular">${escapeHtml(formatKm(vehicle.kilometraje))} · ${escapeHtml(vehicle.nivel_combustible || 'N/D')}</strong>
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
