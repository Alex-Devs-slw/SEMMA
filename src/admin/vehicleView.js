import {
  FUEL_LEVELS,
  QUOTE_CATEGORY_LABELS,
  VEHICLE_STATUS_LABELS,
  calculateQuoteItem,
  escapeHtml,
  formatBytes,
  formatDateTime,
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
import { openEditQuoteItemModal } from './clientModals.js';

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Renderiza la ficha completa de un vehículo:
 * - Campos principales (idénticos para Particular y Flotilla) + colapsables NOM-174
 * - Botones de impresión Carta Responsiva y Cotización
 * - Cotización multi-concepto con trigger de servidor
 * - Evidencias fotográficas (compresión + URLs firmadas + lightbox + borrado Storage/BD)
 * - Recibos y comprobantes de refacciones (imagen o PDF + URLs firmadas + borrado Storage/BD)
 */
export async function renderVehicleWorkspace({
  container,
  supabase,
  client,
  vehicle,
  handoverPersons,
  openModal,
  closeModal,
  openConfirm,
  openLightbox,
  openPrintDocument,
  showToast,
  onReloadClient,
}) {
  const quoteItems = [...(vehicle.quote_items || [])].sort(
    (a, b) => (a.orden ?? 0) - (b.orden ?? 0) || (a.created_at || '').localeCompare(b.created_at || '')
  );
  const attachments = [...(vehicle.vehicle_attachments || [])].sort((a, b) =>
    (b.created_at || '').localeCompare(a.created_at || '')
  );
  const evidences = attachments.filter((a) => a.tipo_adjunto === 'evidencia_fotografica');
  const receipts = attachments.filter((a) => a.tipo_adjunto === 'recibo_refaccion');
  const totals = summarizeQuoteItems(quoteItems);

  // Generar URLs firmadas temporales para las miniaturas de evidencias fotográficas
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

  const personOptionsHtml = handoverPersons
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.nombre_completo)}" ${vehicle.recibe_person_id === p.id ? 'selected' : ''}>${escapeHtml(p.nombre_completo)} (${escapeHtml(p.rol)})</option>`
    )
    .join('');

  container.innerHTML = `
    <!-- 1. Ficha del Vehículo -->
    <div class="vehicle-section-card">
      <div class="subsection-header">
        <div>
          <h3>Vehículo placas ${escapeHtml(vehicle.placas)}</h3>
          <span class="cell-sub">
            ${escapeHtml([vehicle.marca, vehicle.modelo, vehicle.anio, vehicle.color].filter(Boolean).join(' · ') || 'Datos complementarios opcionales sin capturar')}
          </span>
        </div>
        <div class="panel-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-print-carta">Imprimir / PDF Carta Responsiva</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-print-cotizacion">Imprimir / PDF Cotización</button>
          <button type="button" class="btn btn-danger-outline btn-sm" id="btn-delete-vehicle">Eliminar vehículo</button>
        </div>
      </div>

      <form id="vehicle-edit-form" novalidate>
        <div class="form-grid-3">
          <div class="field">
            <label for="vf-placas">Placas <span class="req">*</span></label>
            <input type="text" id="vf-placas" required maxlength="20" value="${escapeHtml(vehicle.placas || '')}">
          </div>

          <div class="field">
            <label for="vf-km">Kilometraje (km)</label>
            <input type="number" id="vf-km" min="0" step="1" value="${vehicle.kilometraje ?? ''}" placeholder="Ej. 92400">
          </div>

          <div class="field">
            <label for="vf-combustible">Nivel de combustible</label>
            <select id="vf-combustible">
              <option value="">— Seleccionar —</option>
              ${FUEL_LEVELS.map(
                (lvl) =>
                  `<option value="${escapeHtml(lvl)}" ${vehicle.nivel_combustible === lvl ? 'selected' : ''}>${escapeHtml(lvl)}</option>`
              ).join('')}
            </select>
          </div>

          <div class="field">
            <label for="vf-recibe-person">Persona registrada del expediente</label>
            <select id="vf-recibe-person">
              <option value="">— Captura libre o seleccionar —</option>
              ${personOptionsHtml}
            </select>
          </div>

          <div class="field" style="grid-column: span 2;">
            <label for="vf-recibe-nombre">Nombre de quien recibe el vehículo listo</label>
            <input type="text" id="vf-recibe-nombre" maxlength="160" value="${escapeHtml(vehicle.nombre_recibe_listo || '')}" placeholder="Selecciona arriba o escribe libremente">
          </div>

          <div class="field col-span-full">
            <label for="vf-esteticos">Detalles estéticos (rayones, golpes, abolladuras, testigos, inventario)</label>
            <textarea id="vf-esteticos" rows="3" placeholder="Describe golpes previos, rayones, testigos encendidos, llanta de refacción, gato, tapetes...">${escapeHtml(vehicle.detalles_esteticos || '')}</textarea>
          </div>
        </div>

        <details class="collapsible-box" ${vehicle.marca || vehicle.modelo || vehicle.vin || vehicle.falla_reportada ? 'open' : ''}>
          <summary>Datos complementarios para Carta Responsiva / NOM-174 (opcionales)</summary>
          <div class="collapsible-content form-grid-3">
            <div class="field">
              <label for="vf-marca">Marca</label>
              <input type="text" id="vf-marca" maxlength="80" value="${escapeHtml(vehicle.marca || '')}">
            </div>
            <div class="field">
              <label for="vf-modelo">Modelo</label>
              <input type="text" id="vf-modelo" maxlength="80" value="${escapeHtml(vehicle.modelo || '')}">
            </div>
            <div class="field">
              <label for="vf-anio">Año</label>
              <input type="number" id="vf-anio" min="1950" max="2035" value="${vehicle.anio ?? ''}">
            </div>
            <div class="field">
              <label for="vf-color">Color</label>
              <input type="text" id="vf-color" maxlength="60" value="${escapeHtml(vehicle.color || '')}">
            </div>
            <div class="field">
              <label for="vf-vin">N.º de serie (VIN)</label>
              <input type="text" id="vf-vin" maxlength="17" value="${escapeHtml(vehicle.vin || '')}">
            </div>
            <div class="field">
              <label for="vf-estatus">Estatus en taller</label>
              <select id="vf-estatus">
                ${Object.entries(VEHICLE_STATUS_LABELS)
                  .map(
                    ([val, lbl]) =>
                      `<option value="${val}" ${vehicle.estatus === val ? 'selected' : ''}>${escapeHtml(lbl)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label for="vf-vigencia">Vigencia cotización (días)</label>
              <input type="number" id="vf-vigencia" min="1" max="180" value="${vehicle.vigencia_cotizacion_dias ?? 15}">
            </div>
            <div class="field">
              <label for="vf-ingreso">Fecha y hora de ingreso</label>
              <input type="datetime-local" id="vf-ingreso" value="${escapeHtml(toDateTimeLocalValue(vehicle.fecha_ingreso))}">
            </div>
            <div class="field">
              <label for="vf-salida">Fecha y hora de salida</label>
              <input type="datetime-local" id="vf-salida" value="${escapeHtml(toDateTimeLocalValue(vehicle.fecha_salida))}">
            </div>
            <div class="field col-span-full">
              <label for="vf-falla">Falla reportada / servicio solicitado</label>
              <textarea id="vf-falla" rows="2">${escapeHtml(vehicle.falla_reportada || '')}</textarea>
            </div>
          </div>
        </details>

        <div style="display:flex; justify-content:flex-end; margin-top:0.9rem;">
          <button type="submit" class="btn btn-primary" id="btn-save-vehicle">Guardar ficha del vehículo</button>
        </div>
      </form>
    </div>

    <!-- 2. Cotización Multi-Concepto -->
    <div class="vehicle-section-card">
      <div class="subsection-header">
        <div>
          <h3>Cotización multi-concepto</h3>
          <span class="cell-sub">Desglose automático por concepto con validación exacta a 2 decimales en PostgreSQL.</span>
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
          <h4>Sin conceptos en la cotización</h4>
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

    <!-- 3. Evidencias Fotográficas del Vehículo -->
    <div class="vehicle-section-card">
      <div class="subsection-header">
        <div>
          <h3>Evidencias fotográficas del vehículo</h3>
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
          <h4>Sin evidencias fotográficas</h4>
          <p>Sube fotografías del estado de ingreso o avance de reparación del vehículo.</p>
        </div>
      `
      }
    </div>

    <!-- 4. Recibos y Comprobantes de Refacciones -->
    <div class="vehicle-section-card">
      <div class="subsection-header">
        <div>
          <h3>Recibos y comprobantes de refacciones</h3>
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
          <h4>Sin recibos o comprobantes cargados</h4>
          <p>Adjunta notas de compra, tickets o facturas PDF de las refacciones utilizadas.</p>
        </div>
      `
      }
    </div>
  `;

  // ---------- Event listeners: Ficha del vehículo ----------
  const vfPlacas = container.querySelector('#vf-placas');
  const vfVin = container.querySelector('#vf-vin');
  const vfRecibeSelect = container.querySelector('#vf-recibe-person');
  const vfRecibeNombre = container.querySelector('#vf-recibe-nombre');

  vfPlacas.addEventListener('input', () => {
    vfPlacas.value = vfPlacas.value.toUpperCase();
  });
  vfVin.addEventListener('input', () => {
    vfVin.value = vfVin.value.toUpperCase();
  });
  vfRecibeSelect.addEventListener('change', () => {
    const opt = vfRecibeSelect.selectedOptions[0];
    if (opt && opt.dataset.name) {
      vfRecibeNombre.value = opt.dataset.name;
    }
  });

  container.querySelector('#vehicle-edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const placas = vfPlacas.value.trim().toUpperCase();
    if (placas.length < 3) {
      showToast('Las placas son obligatorias.', 'error');
      return;
    }
    const saveBtn = container.querySelector('#btn-save-vehicle');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Guardando...';

    try {
      const kmRaw = container.querySelector('#vf-km').value.trim();
      const anioRaw = container.querySelector('#vf-anio').value.trim();
      const vigRaw = container.querySelector('#vf-vigencia').value.trim();
      const ingRaw = container.querySelector('#vf-ingreso').value;
      const salRaw = container.querySelector('#vf-salida').value;

      const { error } = await supabase
        .from('vehicles')
        .update({
          placas,
          kilometraje: kmRaw !== '' ? Math.max(0, parseInt(kmRaw, 10)) : null,
          nivel_combustible: container.querySelector('#vf-combustible').value || null,
          recibe_person_id: vfRecibeSelect.value || null,
          nombre_recibe_listo: vfRecibeNombre.value.trim() || null,
          detalles_esteticos: container.querySelector('#vf-esteticos').value.trim() || null,
          marca: container.querySelector('#vf-marca').value.trim() || null,
          modelo: container.querySelector('#vf-modelo').value.trim() || null,
          anio: anioRaw !== '' ? parseInt(anioRaw, 10) : null,
          color: container.querySelector('#vf-color').value.trim() || null,
          vin: vfVin.value.trim().toUpperCase() || null,
          estatus: container.querySelector('#vf-estatus').value,
          vigencia_cotizacion_dias: vigRaw !== '' ? Math.max(1, parseInt(vigRaw, 10)) : 15,
          fecha_ingreso: ingRaw ? new Date(ingRaw).toISOString() : vehicle.fecha_ingreso,
          fecha_salida: salRaw ? new Date(salRaw).toISOString() : null,
          falla_reportada: container.querySelector('#vf-falla').value.trim() || null,
        })
        .eq('id', vehicle.id);

      if (error) throw error;
      showToast('Ficha del vehículo guardada.', 'success');
      await onReloadClient(vehicle.id);
    } catch (err) {
      showToast(err.message || 'No se pudo actualizar el vehículo.', 'error');
      saveBtn.disabled = false;
      saveBtn.textContent = 'Guardar ficha del vehículo';
    }
  });

  // Botones de impresión
  container.querySelector('#btn-print-carta').addEventListener('click', () => {
    openPrintDocument('carta', client, vehicle, handoverPersons, quoteItems);
  });
  container.querySelector('#btn-print-cotizacion').addEventListener('click', () => {
    openPrintDocument('cotizacion', client, vehicle, handoverPersons, quoteItems);
  });

  // Eliminar vehículo (primero Storage, luego BD)
  container.querySelector('#btn-delete-vehicle').addEventListener('click', () => {
    openConfirm(
      `Eliminar vehículo ${vehicle.placas}`,
      `Se eliminarán definitivamente ${attachments.length} archivo(s) privados en Storage, ${quoteItems.length} concepto(s) de cotización y la ficha del vehículo.`,
      async () => {
        const paths = attachments.map((a) => a.storage_path).filter(Boolean);
        await removePrivateObjects(supabase, paths);
        const { error } = await supabase.from('vehicles').delete().eq('id', vehicle.id);
        if (error) throw error;
        showToast(`Vehículo ${vehicle.placas} y sus archivos eliminados.`, 'success');
        await onReloadClient(null);
      }
    );
  });

  // ---------- Event listeners: Cotización ----------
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
        categoria: container.querySelector('#qa-cat').value,
        descripcion: desc,
        costo,
        incluye_iva: qaIva.value === 'true',
        orden: nextOrder,
      });
      if (error) throw error;
      showToast('Concepto agregado a la cotización.', 'success');
      await onReloadClient(vehicle.id);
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
        onSaved: () => onReloadClient(vehicle.id),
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
          await onReloadClient(vehicle.id);
        }
      );
    });
  });

  // ---------- Event listeners: Evidencias fotográficas ----------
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
      await onReloadClient(vehicle.id);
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

  // ---------- Event listeners: Recibos y comprobantes ----------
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
      await onReloadClient(vehicle.id);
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
      // PDF: generar URL firmada fresca (15 min) y abrir en pestaña segura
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

  // Eliminar adjunto (evidencia o comprobante): Storage primero, luego BD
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
          await onReloadClient(vehicle.id);
        }
      );
    });
  });
}
