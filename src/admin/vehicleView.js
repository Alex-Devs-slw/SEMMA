import {
  FUEL_LEVELS,
  QUOTE_CATEGORY_LABELS,
  REPUVE_URL,
  SERVICE_TYPE_LABELS,
  VEHICLE_STATUS_LABELS,
  calculateQuoteItem,
  copyToClipboard,
  escapeHtml,
  formatBytes,
  formatDateOnly,
  formatDateTime,
  formatKm,
  formatMXN,
  summarizeQuoteItems,
  toDateTimeLocalValue,
} from '../lib/formatters.js';
import { compressImageFile } from '../lib/imageCompressor.js';
import {
  buildEvidenceStoragePath,
  buildReceiptStoragePath,
  createSignedObjectUrl,
  createSignedUrlsMap,
  removePrivateObjects,
  uploadPrivateObject,
} from '../lib/storageHelpers.js';
import {
  openAddServiceOrderModal,
  openEditQuoteItemModal,
  openEditVehicleIdentityModal,
} from './clientModals.js';

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Renderiza el espacio de trabajo de un vehículo registrado:
 * 1. Barra de identidad fija del vehículo (Marca, Modelo, Año, Color, VIN) + botón "+ Nuevo servicio (OT)"
 * 2. Historial de servicios / Órdenes de Trabajo (OT-XXXX) del vehículo
 * 3. Ficha editable de la Orden de Trabajo activa (datos variables + técnico responsable + impresión OT / Carta / Cotización)
 * 4. Cotización multi-concepto de la orden activa
 * 5. Evidencias fotográficas de la orden activa
 * 6. Recibos y comprobantes de refacciones de la orden activa
 */
export async function renderVehicleWorkspace({
  container,
  supabase,
  client,
  vehicle,
  activeServiceOrderId,
  handoverPersons,
  openModal,
  closeModal,
  openConfirm,
  openLightbox,
  openPrintDocument,
  showToast,
  onSelectServiceOrder,
  onReloadClient,
}) {
  const serviceOrders = [...(vehicle.service_orders || [])].sort((a, b) =>
    (b.fecha_ingreso || b.created_at || '').localeCompare(a.fecha_ingreso || a.created_at || '')
  );

  const selectedOrder =
    serviceOrders.find((o) => o.id === activeServiceOrderId) || serviceOrders[0] || null;
  const isLatestOrder = Boolean(selectedOrder && serviceOrders[0]?.id === selectedOrder.id);

  // Filtrar conceptos y adjuntos por la orden activa (compatibilidad con registros previos sin service_order_id)
  const allQuoteItems = [...(vehicle.quote_items || [])].sort(
    (a, b) => (a.orden ?? 0) - (b.orden ?? 0) || (a.created_at || '').localeCompare(b.created_at || '')
  );
  const allAttachments = [...(vehicle.vehicle_attachments || [])].sort((a, b) =>
    (b.created_at || '').localeCompare(a.created_at || '')
  );

  const quoteItems = selectedOrder
    ? allQuoteItems.filter(
        (qi) => qi.service_order_id === selectedOrder.id || (!qi.service_order_id && isLatestOrder)
      )
    : allQuoteItems;

  const orderAttachments = selectedOrder
    ? allAttachments.filter(
        (att) =>
          att.service_order_id === selectedOrder.id || (!att.service_order_id && isLatestOrder)
      )
    : allAttachments;

  const evidences = orderAttachments.filter((a) => a.tipo_adjunto === 'evidencia_fotografica');
  const receipts = orderAttachments.filter((a) => a.tipo_adjunto === 'recibo_refaccion');
  const totals = summarizeQuoteItems(quoteItems);

  let evidenceUrlMap = new Map();
  if (evidences.length > 0) {
    try {
      evidenceUrlMap = await createSignedUrlsMap(
        supabase,
        evidences.map((e) => e.storage_path)
      );
    } catch (err) {
      console.warn('Error firmando evidencias:', err);
    }
  }

  const fixedDesc = [vehicle.marca, vehicle.modelo, vehicle.anio]
    .filter(Boolean)
    .join(' ');

  const personOptionsHtml = (selectedId) =>
    handoverPersons
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.nombre_completo)}" ${selectedId === p.id ? 'selected' : ''}>${escapeHtml(p.nombre_completo)} (${escapeHtml(p.rol)})</option>`
      )
      .join('');

  container.innerHTML = `
    <!-- 1. Identidad fija del vehículo registrado -->
    <div class="vehicle-identity-bar">
      <div>
        <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
          <strong style="font-family:var(--font-display); font-size:1.08rem;">
            ${escapeHtml(fixedDesc || `Vehículo ${vehicle.placas}`)}
          </strong>
          <span class="badge badge-dark tabular">Placas: ${escapeHtml(vehicle.placas)}</span>
          <span class="badge tabular">${serviceOrders.length} servicio${serviceOrders.length === 1 ? '' : 's'}</span>
        </div>
        <div class="vehicle-identity-meta">
          <span><strong>VIN:</strong> <span class="tabular">${escapeHtml(vehicle.vin || 'No registrado')}</span></span>
          ${
            vehicle.vin
              ? `<button type="button" class="btn-link" id="btn-quick-repuve" style="font-size:0.8rem;">Copiar VIN y consultar REPUVE</button>`
              : ''
          }
          <span><strong>Color:</strong> ${escapeHtml(vehicle.color || 'No especificado')}</span>
          <span><strong>Último km:</strong> <span class="tabular">${escapeHtml(formatKm(vehicle.kilometraje))}</span></span>
        </div>
      </div>

      <div class="panel-actions">
        <button type="button" class="btn btn-primary btn-sm" id="btn-add-service-order">+ Nuevo servicio (Orden de Trabajo)</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-edit-vehicle-identity">Editar datos fijos</button>
        <button type="button" class="btn btn-danger-outline btn-sm" id="btn-delete-vehicle">Eliminar vehículo</button>
      </div>
    </div>

    <!-- 2. Historial de servicios / Órdenes de Trabajo -->
    ${
      serviceOrders.length > 0
        ? `
      <div class="service-history-strip" role="tablist" aria-label="Historial de servicios del vehículo">
        ${serviceOrders
          .map(
            (so) => `
          <button type="button" class="service-pill ${so.id === selectedOrder?.id ? 'active' : ''}" data-order-id="${escapeHtml(so.id)}" role="tab" aria-selected="${so.id === selectedOrder?.id}">
            <span class="tabular">${escapeHtml(so.folio_orden)}</span>
            <span class="pill-sub tabular">· ${escapeHtml(formatDateOnly(so.fecha_ingreso))}</span>
            <span class="pill-sub">· ${escapeHtml(VEHICLE_STATUS_LABELS[so.estatus] || so.estatus)}</span>
          </button>
        `
          )
          .join('')}
      </div>
    `
        : ''
    }

    ${
      selectedOrder
        ? `
      <!-- 3. Ficha del Servicio y Orden de Trabajo -->
      <div class="vehicle-section-card">
        <div class="subsection-header">
          <div>
            <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
              <h3 class="tabular">Orden de Trabajo ${escapeHtml(selectedOrder.folio_orden)}</h3>
              <span class="badge">${escapeHtml(SERVICE_TYPE_LABELS[selectedOrder.tipo_servicio] || selectedOrder.tipo_servicio)}</span>
              <span class="badge badge-info">${escapeHtml(VEHICLE_STATUS_LABELS[selectedOrder.estatus] || selectedOrder.estatus)}</span>
              ${selectedOrder.tecnico_responsable ? `<span class="badge badge-dark">Técnico: ${escapeHtml(selectedOrder.tecnico_responsable)}</span>` : '<span class="badge badge-warn">Sin técnico asignado</span>'}
            </div>
            <span class="cell-sub">
              Servicio registrado el ${escapeHtml(formatDateTime(selectedOrder.fecha_ingreso))} · Los datos fijos (Marca, Modelo, Año, Color, VIN) se toman automáticamente del vehículo.
            </span>
          </div>
          <div class="panel-actions">
            <button type="button" class="btn btn-primary btn-sm" id="btn-print-ot">Imprimir / PDF Orden de Trabajo</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-print-carta">Carta Responsiva</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-print-cotizacion">Cotización</button>
            <button type="button" class="btn btn-danger-outline btn-sm" id="btn-delete-order">Eliminar orden</button>
          </div>
        </div>

        <form id="service-order-edit-form" novalidate>
          <div class="form-grid-3">
            <div class="field">
              <label for="so-placas">Placas en este servicio <span class="req">*</span></label>
              <input type="text" id="so-placas" required maxlength="20" value="${escapeHtml(selectedOrder.placas_servicio || vehicle.placas)}">
            </div>

            <div class="field">
              <label for="so-km">Kilometraje (km)</label>
              <input type="number" id="so-km" min="0" step="1" value="${selectedOrder.kilometraje ?? ''}" placeholder="Ej. 92400">
            </div>

            <div class="field">
              <label for="so-combustible">Nivel de combustible</label>
              <select id="so-combustible">
                <option value="">— Seleccionar —</option>
                ${FUEL_LEVELS.map(
                  (lvl) =>
                    `<option value="${escapeHtml(lvl)}" ${selectedOrder.nivel_combustible === lvl ? 'selected' : ''}>${escapeHtml(lvl)}</option>`
                ).join('')}
              </select>
            </div>

            <div class="field">
              <label for="so-tecnico">Técnico responsable <span class="req">*</span></label>
              <input type="text" id="so-tecnico" maxlength="120" value="${escapeHtml(selectedOrder.tecnico_responsable || '')}" placeholder="Nombre del mecánico / técnico asignado">
            </div>

            <div class="field">
              <label for="so-tipo">Tipo de servicio</label>
              <select id="so-tipo">
                ${Object.entries(SERVICE_TYPE_LABELS)
                  .map(
                    ([val, lbl]) =>
                      `<option value="${val}" ${selectedOrder.tipo_servicio === val ? 'selected' : ''}>${escapeHtml(lbl)}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="field">
              <label for="so-estatus">Estatus de la orden</label>
              <select id="so-estatus">
                ${Object.entries(VEHICLE_STATUS_LABELS)
                  .map(
                    ([val, lbl]) =>
                      `<option value="${val}" ${selectedOrder.estatus === val ? 'selected' : ''}>${escapeHtml(lbl)}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="field">
              <label for="so-entrega-person">Persona registrada que entrega</label>
              <select id="so-entrega-person">
                <option value="">— Captura libre o seleccionar —</option>
                ${personOptionsHtml(selectedOrder.entrega_person_id)}
              </select>
            </div>

            <div class="field" style="grid-column: span 2;">
              <label for="so-entrega-nombre">Nombre de quien entregó el vehículo en este servicio</label>
              <input type="text" id="so-entrega-nombre" maxlength="160" value="${escapeHtml(selectedOrder.nombre_entrega || '')}" placeholder="Selecciona o captura libremente">
            </div>

            <div class="field">
              <label for="so-recibe-person">Persona registrada que recibe listo</label>
              <select id="so-recibe-person">
                <option value="">— Captura libre o seleccionar —</option>
                ${personOptionsHtml(selectedOrder.recibe_person_id)}
              </select>
            </div>

            <div class="field" style="grid-column: span 2;">
              <label for="so-recibe-nombre">Nombre de quien recibe el vehículo listo</label>
              <input type="text" id="so-recibe-nombre" maxlength="160" value="${escapeHtml(selectedOrder.nombre_recibe_listo || '')}" placeholder="Selecciona o captura libremente">
            </div>

            <div class="field col-span-full">
              <label for="so-falla">Falla reportada / servicio solicitado</label>
              <textarea id="so-falla" rows="2" placeholder="Describe los síntomas reportados o el servicio solicitado...">${escapeHtml(selectedOrder.falla_reportada || '')}</textarea>
            </div>

            <div class="field col-span-full">
              <label for="so-esteticos">Detalles estéticos en este ingreso (rayones, golpes, testigos, inventario)</label>
              <textarea id="so-esteticos" rows="2" placeholder="Describe golpes previos, rayones nuevos, testigos encendidos...">${escapeHtml(selectedOrder.detalles_esteticos || '')}</textarea>
            </div>

            <div class="field col-span-full">
              <label for="so-diagnostico">Diagnóstico técnico y trabajos realizados (para Orden de Trabajo)</label>
              <textarea id="so-diagnostico" rows="2" placeholder="Hallazgos del técnico, pruebas realizadas, piezas reemplazadas...">${escapeHtml(selectedOrder.diagnostico_tecnico || '')}</textarea>
            </div>

            <div class="field col-span-full">
              <label for="so-notas">Indicaciones internas de taller / técnico</label>
              <textarea id="so-notas" rows="2" placeholder="Instrucciones internas que aparecerán en la Orden de Trabajo...">${escapeHtml(selectedOrder.notas_internas || '')}</textarea>
            </div>
          </div>

          <details class="collapsible-box">
            <summary>Fechas de control y vigencia de cotización</summary>
            <div class="collapsible-content form-grid-3">
              <div class="field">
                <label for="so-ingreso">Fecha y hora de ingreso</label>
                <input type="datetime-local" id="so-ingreso" value="${escapeHtml(toDateTimeLocalValue(selectedOrder.fecha_ingreso))}">
              </div>
              <div class="field">
                <label for="so-estimada">Entrega estimada</label>
                <input type="datetime-local" id="so-estimada" value="${escapeHtml(toDateTimeLocalValue(selectedOrder.fecha_entrega_estimada))}">
              </div>
              <div class="field">
                <label for="so-salida">Fecha y hora real de salida</label>
                <input type="datetime-local" id="so-salida" value="${escapeHtml(toDateTimeLocalValue(selectedOrder.fecha_salida))}">
              </div>
              <div class="field">
                <label for="so-vigencia">Vigencia cotización (días)</label>
                <input type="number" id="so-vigencia" min="1" max="180" value="${selectedOrder.vigencia_cotizacion_dias ?? 15}">
              </div>
            </div>
          </details>

          <div style="display:flex; justify-content:flex-end; margin-top:0.9rem;">
            <button type="submit" class="btn btn-primary" id="btn-save-order">Guardar orden de trabajo</button>
          </div>
        </form>
      </div>

      <!-- 4. Cotización Multi-Concepto de esta Orden -->
      <div class="vehicle-section-card">
        <div class="subsection-header">
          <div>
            <h3>Cotización de ${escapeHtml(selectedOrder.folio_orden)}</h3>
            <span class="cell-sub">Desglose por concepto con cálculo exacto a 2 decimales en PostgreSQL.</span>
          </div>
          <span class="badge badge-dark tabular">${quoteItems.length} concepto${quoteItems.length === 1 ? '' : 's'}</span>
        </div>

        ${
          quoteItems.length > 0
            ? `
          <div class="table-scroll">
            <table class="quote-table">
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th>Descripción</th>
                  <th class="col-right">Costo</th>
                  <th>Modalidad</th>
                  <th class="col-right">Subtotal</th>
                  <th class="col-right">IVA (16%)</th>
                  <th class="col-right">Gran Total</th>
                  <th class="col-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                ${quoteItems
                  .map(
                    (item) => `
                  <tr>
                    <td><span class="badge">${escapeHtml(QUOTE_CATEGORY_LABELS[item.categoria] || item.categoria)}</span></td>
                    <td><strong>${escapeHtml(item.descripcion)}</strong></td>
                    <td class="col-right tabular">${escapeHtml(formatMXN(item.costo))}</td>
                    <td><span class="cell-sub">${item.incluye_iva ? 'Ya incluye IVA' : 'Más IVA (16%)'}</span></td>
                    <td class="col-right tabular">${escapeHtml(formatMXN(item.subtotal))}</td>
                    <td class="col-right tabular">${escapeHtml(formatMXN(item.iva))}</td>
                    <td class="col-right tabular"><strong>${escapeHtml(formatMXN(item.gran_total))}</strong></td>
                    <td class="col-right">
                      <div class="row-actions">
                        <button type="button" class="btn btn-secondary btn-sm btn-edit-quote" data-id="${escapeHtml(item.id)}">Editar</button>
                        <button type="button" class="btn btn-danger-outline btn-sm btn-del-quote" data-id="${escapeHtml(item.id)}">Eliminar</button>
                      </div>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
            : `
          <div class="empty-state">
            <h4>Sin conceptos en esta orden</h4>
            <p>Agrega refacciones, mano de obra u otros conceptos con el formulario inferior.</p>
          </div>
        `
        }

        <div class="quote-summary-bar">
          <div class="quote-total-tile">
            <span>Subtotal General</span>
            <strong class="tabular">${escapeHtml(formatMXN(totals.subtotal))}</strong>
          </div>
          <div class="quote-total-tile">
            <span>IVA Total (16%)</span>
            <strong class="tabular">${escapeHtml(formatMXN(totals.iva))}</strong>
          </div>
          <div class="quote-total-tile grand">
            <span>Gran Total General</span>
            <strong class="tabular">${escapeHtml(formatMXN(totals.gran_total))}</strong>
          </div>
        </div>

        <form id="quote-add-form" class="quote-add-form" novalidate>
          <div class="field">
            <label for="qa-cat">Categoría</label>
            <select id="qa-cat">
              <option value="refaccion">Refacción</option>
              <option value="mano_obra">Mano de obra</option>
              <option value="otro">Otro</option>
            </select>
          </div>

          <div class="field">
            <label for="qa-desc">Descripción del concepto</label>
            <input type="text" id="qa-desc" placeholder="Ej. Juego de balatas delanteras cerámica" required>
          </div>

          <div class="field">
            <label for="qa-costo">Costo (MXN)</label>
            <input type="number" id="qa-costo" min="0" step="0.01" placeholder="0.00" required>
          </div>

          <div class="field">
            <label for="qa-iva">IVA</label>
            <select id="qa-iva">
              <option value="false" selected>Más IVA (16%)</option>
              <option value="true">Ya incluye IVA</option>
            </select>
          </div>

          <button type="submit" class="btn btn-primary" id="btn-add-quote">+ Agregar</button>

          <div class="live-quote-preview tabular" id="qa-live-preview">
            Vista previa: Subtotal <strong>$0.00 MXN</strong> · IVA (16%) <strong>$0.00 MXN</strong> · Gran Total <strong>$0.00 MXN</strong>
          </div>
        </form>
      </div>

      <!-- 5. Evidencias Fotográficas de esta Orden -->
      <div class="vehicle-section-card">
        <div class="subsection-header">
          <div>
            <h3>Evidencias fotográficas (${escapeHtml(selectedOrder.folio_orden)})</h3>
            <span class="cell-sub">Se comprimen automáticamente antes de subirse al bucket privado semma-private.</span>
          </div>
          <span class="badge tabular">${evidences.length} foto${evidences.length === 1 ? '' : 's'}</span>
        </div>

        <div class="upload-bar">
          <div class="field" style="flex: 1 1 220px;">
            <label for="ev-etiqueta">Pie de foto / etiqueta inicial (opcional)</label>
            <input type="text" id="ev-etiqueta" placeholder="Ej. Estado de discos delanteros al desarmar">
          </div>
          <input type="file" id="ev-camera-input" accept="image/jpeg,image/png,image/webp" capture="environment" multiple hidden>
          <input type="file" id="ev-file-input" accept="image/jpeg,image/png,image/webp" multiple hidden>
          <button type="button" class="btn btn-primary btn-sm" id="btn-ev-camera">Tomar foto</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-ev-gallery">Subir fotos</button>
          <span id="ev-uploading" hidden style="font-size:0.82rem;"><span class="spinner"></span> Subiendo evidencias...</span>
        </div>

        ${
          evidences.length > 0
            ? `
          <div class="evidence-grid">
            ${evidences
              .map((ev) => {
                const thumbUrl = evidenceUrlMap.get(ev.storage_path) || '';
                return `
                <article class="evidence-card">
                  <button type="button" class="evidence-img-btn btn-view-evidence" data-path="${escapeHtml(ev.storage_path)}" data-title="${escapeHtml(ev.etiqueta || ev.nombre_original)}">
                    ${thumbUrl ? `<img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(ev.etiqueta || ev.nombre_original)}" loading="lazy">` : '<span style="color:#fff;font-size:0.8rem;">Clic para cargar</span>'}
                  </button>
                  <div class="evidence-body">
                    <input type="text" class="evidence-caption-input" data-id="${escapeHtml(ev.id)}" value="${escapeHtml(ev.etiqueta || '')}" placeholder="Agregar pie de foto...">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem;">
                      <span class="cell-sub tabular">${escapeHtml(formatBytes(ev.tamano_bytes))}</span>
                      <div class="row-actions">
                        <button type="button" class="btn btn-secondary btn-sm btn-save-ev-caption" data-id="${escapeHtml(ev.id)}">Guardar</button>
                        <button type="button" class="btn btn-danger-outline btn-sm btn-del-attachment" data-id="${escapeHtml(ev.id)}" data-path="${escapeHtml(ev.storage_path)}" data-name="${escapeHtml(ev.etiqueta || ev.nombre_original)}">Borrar</button>
                      </div>
                    </div>
                  </div>
                </article>
              `;
              })
              .join('')}
          </div>
        `
            : `
          <div class="empty-state" style="margin-top:0.85rem;">
            <h4>Sin evidencias fotográficas en esta orden</h4>
            <p>Sube fotografías del estado de ingreso o avance de reparación.</p>
          </div>
        `
        }
      </div>

      <!-- 6. Recibos y Comprobantes de Refacciones de esta Orden -->
      <div class="vehicle-section-card">
        <div class="subsection-header">
          <div>
            <h3>Recibos y comprobantes de refacciones (${escapeHtml(selectedOrder.folio_orden)})</h3>
            <span class="cell-sub">Soporta imágenes (JPG/PNG/WebP) y archivos PDF en almacenamiento privado.</span>
          </div>
          <span class="badge tabular">${receipts.length} comprobante${receipts.length === 1 ? '' : 's'}</span>
        </div>

        <form id="receipt-upload-form" class="upload-bar" novalidate>
          <div class="field" style="flex: 1 1 180px;">
            <label for="rec-etiqueta">Concepto / etiqueta</label>
            <input type="text" id="rec-etiqueta" placeholder="Ej. Nota balatas y filtro">
          </div>
          <div class="field" style="flex: 1 1 150px;">
            <label for="rec-proveedor">Proveedor (opcional)</label>
            <input type="text" id="rec-proveedor" placeholder="Ej. AutoZone / Refaccionaria">
          </div>
          <div class="field" style="flex: 0 1 130px;">
            <label for="rec-monto">Monto ref. (MXN)</label>
            <input type="number" id="rec-monto" min="0" step="0.01" placeholder="0.00">
          </div>
          <div class="field" style="flex: 1 1 200px;">
            <label for="rec-files">Archivo(s) JPG/PNG/WebP o PDF</label>
            <input type="file" id="rec-files" accept="image/jpeg,image/png,image/webp,application/pdf" multiple required>
          </div>
          <button type="submit" class="btn btn-primary btn-sm" id="btn-upload-receipt">Subir comprobante</button>
        </form>

        ${
          receipts.length > 0
            ? `
          <div class="receipt-list">
            ${receipts
              .map(
                (rec) => `
              <div class="receipt-item">
                <div class="receipt-info">
                  <strong>${escapeHtml(rec.etiqueta || rec.nombre_original)}</strong>
                  <span class="cell-sub">
                    ${rec.mime_type === 'application/pdf' ? 'PDF' : 'Imagen'} · ${escapeHtml(formatBytes(rec.tamano_bytes))}
                    ${rec.proveedor ? ` · Proveedor: ${escapeHtml(rec.proveedor)}` : ''}
                    ${rec.monto_referencia !== null && rec.monto_referencia !== undefined ? ` · Monto ref.: <span class="tabular">${escapeHtml(formatMXN(rec.monto_referencia))}</span>` : ''}
                    · ${escapeHtml(formatDateTime(rec.created_at))}
                  </span>
                </div>
                <div class="row-actions">
                  <button type="button" class="btn btn-secondary btn-sm btn-open-receipt" data-path="${escapeHtml(rec.storage_path)}" data-mime="${escapeHtml(rec.mime_type)}" data-title="${escapeHtml(rec.etiqueta || rec.nombre_original)}">Abrir / Descargar</button>
                  <button type="button" class="btn btn-danger-outline btn-sm btn-del-attachment" data-id="${escapeHtml(rec.id)}" data-path="${escapeHtml(rec.storage_path)}" data-name="${escapeHtml(rec.etiqueta || rec.nombre_original)}">Eliminar</button>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : `
          <div class="empty-state" style="margin-top:0.85rem;">
            <h4>Sin recibos o comprobantes en esta orden</h4>
            <p>Adjunta notas de compra, tickets o facturas PDF de las refacciones utilizadas.</p>
          </div>
        `
        }
      </div>
    `
        : `
      <div class="empty-state">
        <h4>Este vehículo aún no tiene órdenes de trabajo</h4>
        <p>Haz clic en <strong>"+ Nuevo servicio (Orden de Trabajo)"</strong> para abrir su primer servicio sin volver a capturar VIN, marca, modelo ni año.</p>
      </div>
    `
    }
  `;

  // ---------- Listeners de identidad fija del vehículo ----------
  const quickRepuveBtn = container.querySelector('#btn-quick-repuve');
  if (quickRepuveBtn && vehicle.vin) {
    quickRepuveBtn.addEventListener('click', async () => {
      try {
        await copyToClipboard(vehicle.vin);
        showToast(`VIN ${vehicle.vin} copiado. Abriendo consulta ciudadana REPUVE...`, 'success');
      } catch {
        showToast('Abriendo consulta ciudadana REPUVE...', 'info');
      }
      window.open(REPUVE_URL, '_blank', 'noopener,noreferrer');
    });
  }

  container.querySelector('#btn-add-service-order').addEventListener('click', () => {
    openAddServiceOrderModal({
      supabase,
      client,
      vehicle,
      latestOrder: serviceOrders[0] || null,
      handoverPersons,
      openModal,
      closeModal,
      showToast,
      onSaved: (newOrderId) => onReloadClient(vehicle.id, newOrderId),
    });
  });

  container.querySelector('#btn-edit-vehicle-identity').addEventListener('click', () => {
    openEditVehicleIdentityModal({
      supabase,
      vehicle,
      openModal,
      closeModal,
      showToast,
      onSaved: () => onReloadClient(vehicle.id, selectedOrder?.id || null),
    });
  });

  container.querySelector('#btn-delete-vehicle').addEventListener('click', () => {
    openConfirm(
      `Eliminar vehículo ${vehicle.placas}`,
      `Se eliminarán definitivamente ${allAttachments.length} archivo(s) privados en Storage, ${serviceOrders.length} orden(es) de trabajo, ${allQuoteItems.length} concepto(s) de cotización y la ficha del vehículo.`,
      async () => {
        const paths = allAttachments.map((a) => a.storage_path).filter(Boolean);
        await removePrivateObjects(supabase, paths);
        const { error } = await supabase.from('vehicles').delete().eq('id', vehicle.id);
        if (error) throw error;
        showToast(`Vehículo ${vehicle.placas} y sus archivos eliminados.`, 'success');
        await onReloadClient(null, null);
      }
    );
  });

  // Cambio entre órdenes de trabajo históricas
  container.querySelectorAll('.service-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      onSelectServiceOrder(pill.dataset.orderId);
    });
  });

  if (!selectedOrder) return;

  // ---------- Listeners de la Orden de Trabajo activa ----------
  const soPlacas = container.querySelector('#so-placas');
  const soEntregaSel = container.querySelector('#so-entrega-person');
  const soEntregaNom = container.querySelector('#so-entrega-nombre');
  const soRecibeSel = container.querySelector('#so-recibe-person');
  const soRecibeNom = container.querySelector('#so-recibe-nombre');

  soPlacas.addEventListener('input', () => {
    soPlacas.value = soPlacas.value.toUpperCase();
  });
  soEntregaSel.addEventListener('change', () => {
    const opt = soEntregaSel.selectedOptions[0];
    if (opt && opt.dataset.name) soEntregaNom.value = opt.dataset.name;
  });
  soRecibeSel.addEventListener('change', () => {
    const opt = soRecibeSel.selectedOptions[0];
    if (opt && opt.dataset.name) soRecibeNom.value = opt.dataset.name;
  });

  container.querySelector('#service-order-edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const placas = soPlacas.value.trim().toUpperCase();
    if (placas.length < 3) {
      showToast('Las placas son obligatorias.', 'error');
      return;
    }

    const saveBtn = container.querySelector('#btn-save-order');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Guardando...';

    try {
      const kmRaw = container.querySelector('#so-km').value.trim();
      const km = kmRaw !== '' ? Math.max(0, parseInt(kmRaw, 10)) : null;
      const fuel = container.querySelector('#so-combustible').value || null;
      const tecnico = container.querySelector('#so-tecnico').value.trim() || null;
      const tipoServicio = container.querySelector('#so-tipo').value;
      const estatus = container.querySelector('#so-estatus').value;
      const falla = container.querySelector('#so-falla').value.trim() || null;
      const esteticos = container.querySelector('#so-esteticos').value.trim() || null;
      const diagnostico = container.querySelector('#so-diagnostico').value.trim() || null;
      const notas = container.querySelector('#so-notas').value.trim() || null;
      const vigRaw = container.querySelector('#so-vigencia').value.trim();
      const vigencia = vigRaw !== '' ? Math.max(1, parseInt(vigRaw, 10)) : 15;
      const ingRaw = container.querySelector('#so-ingreso').value;
      const estRaw = container.querySelector('#so-estimada').value;
      const salRaw = container.querySelector('#so-salida').value;

      const fechaIngreso = ingRaw ? new Date(ingRaw).toISOString() : selectedOrder.fecha_ingreso;
      const fechaEstimada = estRaw ? new Date(estRaw).toISOString() : null;
      const fechaSalida = salRaw ? new Date(salRaw).toISOString() : null;

      const { error } = await supabase
        .from('service_orders')
        .update({
          placas_servicio: placas,
          kilometraje: km,
          nivel_combustible: fuel,
          entrega_person_id: soEntregaSel.value || null,
          nombre_entrega: soEntregaNom.value.trim() || null,
          recibe_person_id: soRecibeSel.value || null,
          nombre_recibe_listo: soRecibeNom.value.trim() || null,
          tecnico_responsable: tecnico,
          tipo_servicio: tipoServicio,
          estatus,
          falla_reportada: falla,
          detalles_esteticos: esteticos,
          diagnostico_tecnico: diagnostico,
          notas_internas: notas,
          vigencia_cotizacion_dias: vigencia,
          fecha_ingreso: fechaIngreso,
          fecha_entrega_estimada: fechaEstimada,
          fecha_salida: fechaSalida,
        })
        .eq('id', selectedOrder.id);

      if (error) throw error;

      // Si es el servicio más reciente del vehículo, mantener sincronizado el snapshot actual
      if (isLatestOrder) {
        await supabase
          .from('vehicles')
          .update({
            placas,
            kilometraje: km,
            nivel_combustible: fuel,
            detalles_esteticos: esteticos,
            recibe_person_id: soRecibeSel.value || null,
            nombre_recibe_listo: soRecibeNom.value.trim() || null,
            falla_reportada: falla,
            estatus,
            vigencia_cotizacion_dias: vigencia,
            fecha_ingreso: fechaIngreso,
            fecha_salida: fechaSalida,
          })
          .eq('id', vehicle.id);
      }

      showToast(`Orden de Trabajo ${selectedOrder.folio_orden} actualizada.`, 'success');
      await onReloadClient(vehicle.id, selectedOrder.id);
    } catch (err) {
      showToast(err.message || 'No se pudo actualizar la orden de trabajo.', 'error');
      saveBtn.disabled = false;
      saveBtn.textContent = 'Guardar orden de trabajo';
    }
  });

  // Botones de impresión (OT, Carta Responsiva, Cotización)
  container.querySelector('#btn-print-ot').addEventListener('click', () => {
    openPrintDocument('orden_trabajo', client, vehicle, selectedOrder, handoverPersons, quoteItems);
  });
  container.querySelector('#btn-print-carta').addEventListener('click', () => {
    openPrintDocument('carta', client, vehicle, selectedOrder, handoverPersons, quoteItems);
  });
  container.querySelector('#btn-print-cotizacion').addEventListener('click', () => {
    openPrintDocument('cotizacion', client, vehicle, selectedOrder, handoverPersons, quoteItems);
  });

  // Eliminar orden de trabajo (Storage primero -> BD)
  container.querySelector('#btn-delete-order').addEventListener('click', () => {
    openConfirm(
      `Eliminar Orden de Trabajo ${selectedOrder.folio_orden}`,
      `Se eliminarán ${orderAttachments.length} archivo(s) privados de esta orden en Storage, ${quoteItems.length} concepto(s) de cotización y la orden ${selectedOrder.folio_orden}. El vehículo registrado (${vehicle.placas}) se conservará.`,
      async () => {
        const paths = orderAttachments
          .filter((a) => a.service_order_id === selectedOrder.id)
          .map((a) => a.storage_path)
          .filter(Boolean);
        await removePrivateObjects(supabase, paths);
        const { error } = await supabase
          .from('service_orders')
          .delete()
          .eq('id', selectedOrder.id);
        if (error) throw error;
        showToast(`Orden ${selectedOrder.folio_orden} eliminada.`, 'success');
        await onReloadClient(vehicle.id, null);
      }
    );
  });

  // ---------- Listeners de Cotización ----------
  const qaCosto = container.querySelector('#qa-costo');
  const qaIva = container.querySelector('#qa-iva');
  const qaLivePreview = container.querySelector('#qa-live-preview');

  const updateQuoteLivePreview = () => {
    const calc = calculateQuoteItem(qaCosto.value, qaIva.value === 'true');
    qaLivePreview.innerHTML = `Vista previa: Subtotal <strong>${formatMXN(calc.subtotal)}</strong> · IVA (16%) <strong>${formatMXN(calc.iva)}</strong> · Gran Total <strong>${formatMXN(calc.gran_total)}</strong>`;
  };
  qaCosto.addEventListener('input', updateQuoteLivePreview);
  qaIva.addEventListener('change', updateQuoteLivePreview);

  container.querySelector('#quote-add-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const desc = container.querySelector('#qa-desc').value.trim();
    const costo = Number(qaCosto.value);
    if (!desc || Number.isNaN(costo) || costo < 0) {
      showToast('Captura una descripción y costo válido.', 'error');
      return;
    }
    const btn = container.querySelector('#btn-add-quote');
    btn.disabled = true;
    try {
      const nextOrder = quoteItems.length;
      const { error } = await supabase.from('quote_items').insert({
        vehicle_id: vehicle.id,
        service_order_id: selectedOrder.id,
        categoria: container.querySelector('#qa-cat').value,
        descripcion: desc,
        costo,
        incluye_iva: qaIva.value === 'true',
        orden: nextOrder,
      });
      if (error) throw error;
      showToast('Concepto agregado a la cotización.', 'success');
      await onReloadClient(vehicle.id, selectedOrder.id);
    } catch (err) {
      showToast(err.message || 'No se pudo agregar el concepto.', 'error');
      btn.disabled = false;
    }
  });

  container.querySelectorAll('.btn-edit-quote').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = quoteItems.find((i) => i.id === btn.dataset.id);
      if (!item) return;
      openEditQuoteItemModal({
        supabase,
        item,
        openModal,
        closeModal,
        showToast,
        onSaved: () => onReloadClient(vehicle.id, selectedOrder.id),
      });
    });
  });

  container.querySelectorAll('.btn-del-quote').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = quoteItems.find((i) => i.id === btn.dataset.id);
      if (!item) return;
      openConfirm(
        'Eliminar concepto de cotización',
        `¿Eliminar "${item.descripcion}" (${formatMXN(item.gran_total)})?`,
        async () => {
          const { error } = await supabase.from('quote_items').delete().eq('id', item.id);
          if (error) throw error;
          showToast('Concepto eliminado.', 'success');
          await onReloadClient(vehicle.id, selectedOrder.id);
        }
      );
    });
  });

  // ---------- Listeners de Evidencias Fotográficas ----------
  const evCam = container.querySelector('#ev-camera-input');
  const evFile = container.querySelector('#ev-file-input');
  const evUploading = container.querySelector('#ev-uploading');

  const handleEvidenceUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    evUploading.hidden = false;
    const baseLabel = container.querySelector('#ev-etiqueta').value.trim();
    let uploadedCount = 0;

    try {
      for (const rawFile of files) {
        const compressed = await compressImageFile(rawFile);
        const path = buildEvidenceStoragePath(
          vehicle.id,
          compressed.file.type,
          compressed.file.name
        );
        await uploadPrivateObject(supabase, path, compressed.file);
        const { error } = await supabase.from('vehicle_attachments').insert({
          vehicle_id: vehicle.id,
          service_order_id: selectedOrder.id,
          tipo_adjunto: 'evidencia_fotografica',
          storage_path: path,
          nombre_original: rawFile.name || compressed.file.name,
          mime_type: compressed.file.type,
          tamano_bytes: compressed.file.size,
          etiqueta: baseLabel || null,
        });
        if (error) {
          await removePrivateObjects(supabase, [path]).catch(() => {});
          throw error;
        }
        uploadedCount += 1;
      }
      showToast(`${uploadedCount} evidencia(s) subida(s) al almacenamiento privado.`, 'success');
      await onReloadClient(vehicle.id, selectedOrder.id);
    } catch (err) {
      showToast(err.message || 'Error al subir evidencias fotográficas.', 'error');
    } finally {
      evUploading.hidden = true;
      evCam.value = '';
      evFile.value = '';
    }
  };

  container.querySelector('#btn-ev-camera').addEventListener('click', () => evCam.click());
  container.querySelector('#btn-ev-gallery').addEventListener('click', () => evFile.click());
  evCam.addEventListener('change', (e) => handleEvidenceUpload(e.target.files));
  evFile.addEventListener('change', (e) => handleEvidenceUpload(e.target.files));

  container.querySelectorAll('.btn-view-evidence').forEach((btn) => {
    btn.addEventListener('click', () => {
      openLightbox(btn.dataset.path, btn.dataset.title || 'Evidencia fotográfica');
    });
  });

  container.querySelectorAll('.btn-save-ev-caption').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const input = container.querySelector(`.evidence-caption-input[data-id="${id}"]`);
      const etiqueta = input ? input.value.trim() : '';
      btn.disabled = true;
      try {
        const { error } = await supabase
          .from('vehicle_attachments')
          .update({ etiqueta: etiqueta || null })
          .eq('id', id);
        if (error) throw error;
        showToast('Pie de foto actualizado.', 'success');
      } catch (err) {
        showToast(err.message || 'No se pudo guardar el pie de foto.', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });

  // ---------- Listeners de Recibos y Comprobantes ----------
  container.querySelector('#receipt-upload-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const filesInput = container.querySelector('#rec-files');
    const files = Array.from(filesInput.files || []);
    if (files.length === 0) {
      showToast('Selecciona al menos un archivo de comprobante (imagen o PDF).', 'error');
      return;
    }

    const submitBtn = container.querySelector('#btn-upload-receipt');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Subiendo...';

    const etiqueta = container.querySelector('#rec-etiqueta').value.trim();
    const proveedor = container.querySelector('#rec-proveedor').value.trim();
    const montoRaw = container.querySelector('#rec-monto').value.trim();
    const montoRef = montoRaw !== '' ? Number(montoRaw) : null;

    try {
      let count = 0;
      for (const rawFile of files) {
        const mime = (rawFile.type || '').toLowerCase();
        let fileToUpload = rawFile;

        if (mime === 'application/pdf') {
          if (rawFile.size > MAX_PDF_BYTES) {
            throw new Error(`El PDF "${rawFile.name}" excede el límite de 10 MB.`);
          }
        } else if (['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
          const compressed = await compressImageFile(rawFile);
          fileToUpload = compressed.file;
        } else {
          throw new Error(`Formato no permitido en "${rawFile.name}". Usa JPG, PNG, WebP o PDF.`);
        }

        const path = buildReceiptStoragePath(
          vehicle.id,
          fileToUpload.type,
          rawFile.name || fileToUpload.name
        );
        await uploadPrivateObject(supabase, path, fileToUpload);

        const { error } = await supabase.from('vehicle_attachments').insert({
          vehicle_id: vehicle.id,
          service_order_id: selectedOrder.id,
          tipo_adjunto: 'recibo_refaccion',
          storage_path: path,
          nombre_original: rawFile.name,
          mime_type: fileToUpload.type,
          tamano_bytes: fileToUpload.size,
          etiqueta: etiqueta || null,
          proveedor: proveedor || null,
          monto_referencia: montoRef !== null && !Number.isNaN(montoRef) ? montoRef : null,
        });

        if (error) {
          await removePrivateObjects(supabase, [path]).catch(() => {});
          throw error;
        }
        count += 1;
      }

      showToast(`${count} comprobante(s) guardado(s) de forma privada.`, 'success');
      await onReloadClient(vehicle.id, selectedOrder.id);
    } catch (err) {
      showToast(err.message || 'No se pudo subir el comprobante.', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Subir comprobante';
    }
  });

  container.querySelectorAll('.btn-open-receipt').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const path = btn.dataset.path;
      const mime = btn.dataset.mime;
      const title = btn.dataset.title || 'Comprobante';

      if (mime && mime.startsWith('image/')) {
        openLightbox(path, title);
        return;
      }
      btn.disabled = true;
      try {
        const signedUrl = await createSignedObjectUrl(supabase, path);
        if (!signedUrl) throw new Error('No se obtuvo URL firmada.');
        window.open(signedUrl, '_blank', 'noopener,noreferrer');
      } catch (err) {
        showToast(err.message || 'No se pudo abrir el comprobante PDF.', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  });

  container.querySelectorAll('.btn-del-attachment').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const path = btn.dataset.path;
      const name = btn.dataset.name || 'este archivo';
      openConfirm(
        'Eliminar archivo privado',
        `¿Eliminar definitivamente "${name}" de Storage privado y de la base de datos?`,
        async () => {
          await removePrivateObjects(supabase, [path]);
          const { error } = await supabase.from('vehicle_attachments').delete().eq('id', id);
          if (error) throw error;
          showToast('Archivo eliminado de Storage y BD.', 'success');
          await onReloadClient(vehicle.id, selectedOrder.id);
        }
      );
    });
  });
}
