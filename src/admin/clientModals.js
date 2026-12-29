import {
  FUEL_LEVELS,
  QUOTE_CATEGORY_LABELS,
  REPUVE_URL,
  SERVICE_TYPE_LABELS,
  calculateQuoteItem,
  copyToClipboard,
  escapeHtml,
  formatBytes,
  formatKm,
  formatMXN,
  isValidEmail,
  isValidRfc,
  isValidVin,
  normalizePhone10,
  normalizeVin,
  toDateTimeLocalValue,
} from '../lib/formatters.js';
import { compressImageFile } from '../lib/imageCompressor.js';
import {
  buildIdStoragePath,
  removePrivateObjects,
  uploadPrivateObject,
} from '../lib/storageHelpers.js';

/**
 * Abre el modal para crear o editar un Cliente Particular o Flotilla.
 */
export function openClientFormModal({
  supabase,
  openModal,
  closeModal,
  showToast,
  tipo = 'particular',
  existingClient = null,
  onSaved,
}) {
  const isEdit = Boolean(existingClient);
  const currentTipo = existingClient?.tipo || tipo;
  const isFlotilla = currentTipo === 'flotilla';

  const title = isEdit
    ? `Editar ${isFlotilla ? 'flotilla' : 'cliente particular'} (${existingClient.folio})`
    : isFlotilla
      ? 'Nueva flotilla / empresa'
      : 'Nuevo cliente particular';

  const bodyHtml = `
    <form id="modal-client-form" class="form-grid-2" novalidate>
      <div class="field">
        <label for="mc-tipo">Tipo de cliente <span class="req">*</span></label>
        <select id="mc-tipo" name="tipo">
          <option value="particular" ${currentTipo === 'particular' ? 'selected' : ''}>Particular</option>
          <option value="flotilla" ${currentTipo === 'flotilla' ? 'selected' : ''}>Flotilla / Empresa</option>
        </select>
      </div>

      <div class="field">
        <label for="mc-nombre" id="mc-nombre-label">
          ${isFlotilla ? 'Nombre de la empresa / razón social' : 'Nombre completo'} <span class="req">*</span>
        </label>
        <input type="text" id="mc-nombre" required maxlength="160" value="${escapeHtml(existingClient?.nombre_o_razon_social || '')}">
      </div>

      <div class="field" id="mc-contacto-wrap" ${isFlotilla ? '' : 'hidden'}>
        <label for="mc-contacto">Contacto responsable (flotilla)</label>
        <input type="text" id="mc-contacto" maxlength="160" value="${escapeHtml(existingClient?.contacto_responsable || '')}" placeholder="Ej. Ing. Laura Gómez">
      </div>

      <div class="field">
        <label for="mc-telefono">Teléfono / WhatsApp <span class="req">*</span></label>
        <input type="tel" id="mc-telefono" required maxlength="20" value="${escapeHtml(existingClient?.telefono || '')}" placeholder="10 dígitos">
      </div>

      <div class="field">
        <label for="mc-correo">Correo electrónico <span class="field-hint">(opcional en flotillas/alta manual)</span></label>
        <input type="email" id="mc-correo" maxlength="160" value="${escapeHtml(existingClient?.correo || '')}" placeholder="correo@ejemplo.com">
      </div>

      <div class="field">
        <label for="mc-rfc">RFC (opcional)</label>
        <input type="text" id="mc-rfc" maxlength="13" value="${escapeHtml(existingClient?.rfc || '')}" placeholder="12 o 13 caracteres">
      </div>

      <div class="field col-span-full">
        <label for="mc-domicilio">Domicilio / Colonia (opcional)</label>
        <input type="text" id="mc-domicilio" maxlength="240" value="${escapeHtml(existingClient?.domicilio || '')}">
      </div>

      <div class="field col-span-full">
        <label class="checkbox-row" for="mc-terminos">
          <input type="checkbox" id="mc-terminos" ${existingClient?.acepta_terminos ? 'checked' : ''}>
          <span>Cliente aceptó los términos, condiciones y Aviso de Privacidad de SEMMA.</span>
        </label>
      </div>

      <div class="field col-span-full">
        <label for="mc-notas">Notas internas</label>
        <textarea id="mc-notas" rows="3" placeholder="Acuerdos de pago, facturación, horarios de entrega...">${escapeHtml(existingClient?.notas || '')}</textarea>
      </div>

      <div id="mc-error" class="alert alert-error col-span-full" hidden></div>

      <div class="col-span-full" style="display:flex; justify-content:flex-end; gap:0.6rem; margin-top:0.25rem;">
        <button type="button" class="btn btn-secondary" data-close-modal="form-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="mc-submit">
          ${isEdit ? 'Guardar cambios' : 'Crear cliente'}
        </button>
      </div>
    </form>
  `;

  openModal('form-modal', title, bodyHtml);

  const form = document.getElementById('modal-client-form');
  const tipoSelect = document.getElementById('mc-tipo');
  const nombreLabel = document.getElementById('mc-nombre-label');
  const contactoWrap = document.getElementById('mc-contacto-wrap');
  const rfcInput = document.getElementById('mc-rfc');
  const errBox = document.getElementById('mc-error');
  const submitBtn = document.getElementById('mc-submit');

  tipoSelect.addEventListener('change', () => {
    const flot = tipoSelect.value === 'flotilla';
    nombreLabel.innerHTML = `${flot ? 'Nombre de la empresa / razón social' : 'Nombre completo'} <span class="req">*</span>`;
    contactoWrap.hidden = !flot;
  });

  rfcInput.addEventListener('input', () => {
    rfcInput.value = rfcInput.value.toUpperCase();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.hidden = true;

    const selectedTipo = tipoSelect.value;
    const nombre = document.getElementById('mc-nombre').value.trim();
    const contacto = document.getElementById('mc-contacto').value.trim();
    const telRaw = document.getElementById('mc-telefono').value.trim();
    const correo = document.getElementById('mc-correo').value.trim().toLowerCase();
    const rfc = rfcInput.value.trim().toUpperCase();
    const domicilio = document.getElementById('mc-domicilio').value.trim();
    const aceptaTerminos = document.getElementById('mc-terminos').checked;
    const notas = document.getElementById('mc-notas').value.trim();

    if (nombre.length < 2) {
      errBox.textContent = 'Ingresa el nombre o razón social.';
      errBox.hidden = false;
      return;
    }
    const phone10 = normalizePhone10(telRaw);
    if (!phone10) {
      errBox.textContent = 'Ingresa un número telefónico válido de 10 dígitos.';
      errBox.hidden = false;
      return;
    }
    if (correo && !isValidEmail(correo)) {
      errBox.textContent = 'Verifica el formato del correo electrónico.';
      errBox.hidden = false;
      return;
    }
    if (rfc && !isValidRfc(rfc)) {
      errBox.textContent = 'El RFC debe tener 12 o 13 caracteres válidos.';
      errBox.hidden = false;
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';

    try {
      const payload = {
        tipo: selectedTipo,
        nombre_o_razon_social: nombre,
        contacto_responsable: selectedTipo === 'flotilla' ? contacto || null : null,
        telefono: phone10,
        correo: correo || null,
        rfc: rfc || null,
        domicilio: domicilio || null,
        acepta_terminos: aceptaTerminos,
        terminos_aceptados_at: aceptaTerminos
          ? existingClient?.terminos_aceptados_at || new Date().toISOString()
          : null,
        notas: notas || null,
      };

      let savedId = existingClient?.id;
      if (isEdit) {
        const { error } = await supabase
          .from('clients')
          .update(payload)
          .eq('id', existingClient.id);
        if (error) throw error;
        showToast('Cliente actualizado correctamente.', 'success');
      } else {
        const { data, error } = await supabase
          .from('clients')
          .insert({ ...payload, origen: 'admin' })
          .select('id, folio')
          .single();
        if (error) throw error;
        savedId = data.id;
        showToast(`Cliente registrado con folio ${data.folio}.`, 'success');
      }

      closeModal('form-modal');
      await onSaved(savedId);
    } catch (err) {
      errBox.textContent = err.message || 'No se pudo guardar el cliente.';
      errBox.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = isEdit ? 'Guardar cambios' : 'Crear cliente';
    }
  });
}

/**
 * Abre el modal para agregar o editar una persona que entrega y/o recibe
 * con carga privada de fotos de identificación oficial (anverso y reverso).
 */
export function openHandoverPersonModal({
  supabase,
  client,
  existingPerson = null,
  openModal,
  closeModal,
  showToast,
  onSaved,
}) {
  const isEdit = Boolean(existingPerson);
  const title = isEdit
    ? `Editar persona autorizada (${existingPerson.nombre_completo})`
    : 'Agregar persona que entrega y/o recibe';

  const bodyHtml = `
    <form id="modal-person-form" class="form-grid-2" novalidate>
      <div class="field col-span-full">
        <label class="checkbox-row" for="mp-mismo">
          <input type="checkbox" id="mp-mismo" ${existingPerson?.es_mismo_cliente ? 'checked' : ''}>
          <span>Es la misma persona que el cliente titular (${escapeHtml(client.nombre_o_razon_social)})</span>
        </label>
      </div>

      <div class="field">
        <label for="mp-nombre">Nombre completo <span class="req">*</span></label>
        <input type="text" id="mp-nombre" required maxlength="160" value="${escapeHtml(existingPerson?.nombre_completo || '')}">
      </div>

      <div class="field">
        <label for="mp-rol">Rol <span class="req">*</span></label>
        <select id="mp-rol">
          <option value="ambos" ${(existingPerson?.rol || 'ambos') === 'ambos' ? 'selected' : ''}>Entrega y recibe</option>
          <option value="entrega" ${existingPerson?.rol === 'entrega' ? 'selected' : ''}>Entrega vehículo</option>
          <option value="recibe" ${existingPerson?.rol === 'recibe' ? 'selected' : ''}>Recibe vehículo</option>
        </select>
      </div>

      <div class="field col-span-full">
        <label for="mp-fecha">Fecha y hora de entrega / recepción <span class="req">*</span></label>
        <input type="datetime-local" id="mp-fecha" required value="${escapeHtml(toDateTimeLocalValue(existingPerson?.fecha_entrega_recepcion || existingPerson?.created_at || new Date().toISOString()))}">
      </div>

      <div class="field">
        <label for="mp-front">Anverso de identificación oficial ${isEdit ? '(opcional para reemplazar)' : '<span class="req">*</span>'}</label>
        <input type="file" id="mp-front" accept="image/jpeg,image/png,image/webp" capture="environment">
        <span class="field-hint" id="mp-front-hint">${isEdit ? 'Deja vacío para conservar el anverso actual.' : 'JPG, PNG o WebP (se comprime automáticamente).'}</span>
      </div>

      <div class="field">
        <label for="mp-back">Reverso de identificación oficial ${isEdit ? '(opcional para reemplazar)' : '<span class="req">*</span>'}</label>
        <input type="file" id="mp-back" accept="image/jpeg,image/png,image/webp" capture="environment">
        <span class="field-hint" id="mp-back-hint">${isEdit ? 'Deja vacío para conservar el reverso actual.' : 'JPG, PNG o WebP (se comprime automáticamente).'}</span>
      </div>

      <div class="field col-span-full">
        <label class="checkbox-row" for="mp-terminos">
          <input type="checkbox" id="mp-terminos" ${existingPerson ? (existingPerson.acepta_terminos ? 'checked' : '') : 'checked'}>
          <span>Acepta los términos, condiciones y Aviso de Privacidad de SEMMA.</span>
        </label>
      </div>

      <div id="mp-error" class="alert alert-error col-span-full" hidden></div>

      <div class="col-span-full" style="display:flex; justify-content:flex-end; gap:0.6rem;">
        <button type="button" class="btn btn-secondary" data-close-modal="form-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="mp-submit">${isEdit ? 'Guardar cambios' : 'Guardar persona'}</button>
      </div>
    </form>
  `;

  openModal('form-modal', title, bodyHtml);

  const form = document.getElementById('modal-person-form');
  const mismoCheck = document.getElementById('mp-mismo');
  const nombreInput = document.getElementById('mp-nombre');
  const frontInput = document.getElementById('mp-front');
  const backInput = document.getElementById('mp-back');
  const frontHint = document.getElementById('mp-front-hint');
  const backHint = document.getElementById('mp-back-hint');
  const errBox = document.getElementById('mp-error');
  const submitBtn = document.getElementById('mp-submit');

  let compressedFront = null;
  let compressedBack = null;

  mismoCheck.addEventListener('change', () => {
    if (mismoCheck.checked && !nombreInput.value.trim()) {
      nombreInput.value = client.nombre_o_razon_social;
    }
  });

  frontInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      compressedFront = null;
      return;
    }
    frontHint.textContent = 'Comprimiendo imagen...';
    try {
      const res = await compressImageFile(file);
      compressedFront = res.file;
      frontHint.textContent = `Listo: ${res.width}×${res.height} px (${formatBytes(res.compressedSize)})`;
    } catch (err) {
      compressedFront = null;
      frontHint.textContent = err.message;
    }
  });

  backInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      compressedBack = null;
      return;
    }
    backHint.textContent = 'Comprimiendo imagen...';
    try {
      const res = await compressImageFile(file);
      compressedBack = res.file;
      backHint.textContent = `Listo: ${res.width}×${res.height} px (${formatBytes(res.compressedSize)})`;
    } catch (err) {
      compressedBack = null;
      backHint.textContent = err.message;
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.hidden = true;

    const nombre = nombreInput.value.trim();
    const rol = document.getElementById('mp-rol').value;
    const fechaRaw = document.getElementById('mp-fecha').value;
    const acepta = document.getElementById('mp-terminos').checked;

    if (nombre.length < 3) {
      errBox.textContent = 'Ingresa el nombre completo de la persona.';
      errBox.hidden = false;
      return;
    }
    if (!fechaRaw || Number.isNaN(new Date(fechaRaw).getTime())) {
      errBox.textContent = 'Selecciona una fecha y hora válida de entrega o recepción.';
      errBox.hidden = false;
      return;
    }
    if (!isEdit && (!compressedFront || !compressedBack)) {
      errBox.textContent = 'Debes adjuntar anverso y reverso de la identificación oficial.';
      errBox.hidden = false;
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Subiendo archivos...';

    const newlyUploaded = [];
    const oldPathsToCleanup = [];

    try {
      const personId = existingPerson?.id || crypto.randomUUID();
      let frontPath = existingPerson?.id_front_path || '';
      let backPath = existingPerson?.id_back_path || '';

      if (compressedFront) {
        const nextFrontPath = buildIdStoragePath(
          client.id,
          personId,
          'anverso',
          compressedFront.type,
          compressedFront.name
        );
        await uploadPrivateObject(supabase, nextFrontPath, compressedFront);
        newlyUploaded.push(nextFrontPath);
        if (existingPerson?.id_front_path) oldPathsToCleanup.push(existingPerson.id_front_path);
        frontPath = nextFrontPath;
      }

      if (compressedBack) {
        const nextBackPath = buildIdStoragePath(
          client.id,
          personId,
          'reverso',
          compressedBack.type,
          compressedBack.name
        );
        await uploadPrivateObject(supabase, nextBackPath, compressedBack);
        newlyUploaded.push(nextBackPath);
        if (existingPerson?.id_back_path) oldPathsToCleanup.push(existingPerson.id_back_path);
        backPath = nextBackPath;
      }

      const payload = {
        client_id: client.id,
        rol,
        es_mismo_cliente: mismoCheck.checked,
        nombre_completo: nombre,
        id_front_path: frontPath,
        id_back_path: backPath,
        acepta_terminos: acepta,
        terminos_aceptados_at: acepta
          ? existingPerson?.terminos_aceptados_at || new Date().toISOString()
          : null,
        fecha_entrega_recepcion: new Date(fechaRaw).toISOString(),
      };

      if (isEdit) {
        const { error } = await supabase
          .from('handover_persons')
          .update(payload)
          .eq('id', existingPerson.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('handover_persons')
          .insert({ id: personId, ...payload });
        if (error) throw error;
      }

      if (oldPathsToCleanup.length > 0) {
        await removePrivateObjects(supabase, oldPathsToCleanup).catch((cleanupErr) =>
          console.warn('No se pudieron limpiar fotos anteriores:', cleanupErr)
        );
      }

      showToast(
        isEdit ? 'Persona autorizada actualizada.' : 'Persona agregada con identificación privada.',
        'success'
      );
      closeModal('form-modal');
      await onSaved();
    } catch (err) {
      if (newlyUploaded.length > 0) {
        await removePrivateObjects(supabase, newlyUploaded).catch(() => {});
      }
      errBox.textContent = err.message || 'No se pudo guardar la persona.';
      errBox.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = isEdit ? 'Guardar cambios' : 'Guardar persona';
    }
  });
}

function renderVinFieldBlock(prefix, initialVin = '') {
  return `
    <div class="field col-span-full">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
        <label for="${prefix}-vin">Número de Identificación Vehicular (VIN / NIV — 17 caracteres)</label>
        <span class="vin-counter tabular" id="${prefix}-vin-counter">${normalizeVin(initialVin).length}/17</span>
      </div>
      <input type="text" id="${prefix}-vin" maxlength="17" minlength="17" value="${escapeHtml(normalizeVin(initialVin))}" placeholder="Ej. 3N1CK3CD5KL000101 (17 caracteres alfanuméricos)" autocomplete="off">
      <div class="repuve-box">
        <div class="repuve-box-text">
          <strong>Consulta de reporte de robo (REPUVE):</strong> copia el VIN de 17 caracteres y abre
          <a href="${REPUVE_URL}" target="_blank" rel="noopener noreferrer">${REPUVE_URL}</a>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="${prefix}-btn-repuve">
          Copiar VIN y abrir REPUVE
        </button>
      </div>
    </div>
  `;
}

function wireVinFieldBlock(prefix, showToast) {
  const vinInput = document.getElementById(`${prefix}-vin`);
  const counterEl = document.getElementById(`${prefix}-vin-counter`);
  const repuveBtn = document.getElementById(`${prefix}-btn-repuve`);

  const syncState = () => {
    const clean = normalizeVin(vinInput.value).replace(/[^A-Z0-9]/g, '').slice(0, 17);
    if (vinInput.value !== clean) vinInput.value = clean;
    const len = clean.length;
    counterEl.classList.remove('ok', 'warn');
    vinInput.classList.remove('is-invalid');

    if (len === 0) {
      counterEl.textContent = '0/17 (opcional)';
    } else if (len === 17 && isValidVin(clean)) {
      counterEl.textContent = '17/17 ✓ Válido';
      counterEl.classList.add('ok');
    } else {
      counterEl.textContent = `${len}/17 (debe tener 17 caracteres)`;
      counterEl.classList.add('warn');
      vinInput.classList.add('is-invalid');
    }
  };

  vinInput.addEventListener('input', syncState);
  syncState();

  repuveBtn.addEventListener('click', async () => {
    const clean = normalizeVin(vinInput.value);
    if (!clean || !isValidVin(clean)) {
      showToast('Ingresa un VIN válido de 17 caracteres para copiarlo antes de abrir REPUVE.', 'error');
      vinInput.focus();
      return;
    }
    try {
      await copyToClipboard(clean);
      showToast(`VIN ${clean} copiado. Abriendo consulta ciudadana REPUVE...`, 'success');
    } catch {
      showToast('Abriendo consulta ciudadana REPUVE...', 'info');
    }
    window.open(REPUVE_URL, '_blank', 'noopener,noreferrer');
  });

  return vinInput;
}

/**
 * Registra un vehículo nuevo (datos fijos + primer servicio con Orden de Trabajo OT-XXXX).
 */
export function openAddVehicleModal({
  supabase,
  client,
  handoverPersons = [],
  openModal,
  closeModal,
  showToast,
  onSaved,
}) {
  const personOptions = handoverPersons
    .map(
      (p) =>
        `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.nombre_completo)}">${escapeHtml(p.nombre_completo)} (${escapeHtml(p.rol)})</option>`
    )
    .join('');

  const bodyHtml = `
    <form id="modal-vehicle-form" class="form-grid-2" novalidate>
      <div class="col-span-full alert alert-info" style="padding:0.65rem 0.85rem;">
        Registra los datos fijos del vehículo una sola vez (Marca, Modelo, Año, Color, VIN). Se abrirá automáticamente su primera <strong>Orden de Trabajo (OT-A-001)</strong> y en visitas futuras solo actualizarás kilometraje, placas si cambiaron, detalles estéticos, receptor y técnico responsable.
      </div>

      <div class="field">
        <label for="mv-placas">Placas actuales <span class="req">*</span></label>
        <input type="text" id="mv-placas" required maxlength="20" placeholder="Ej. FKP-482-A">
      </div>

      <div class="field">
        <label for="mv-color">Color</label>
        <input type="text" id="mv-color" maxlength="60" placeholder="Ej. Plata">
      </div>

      ${renderVinFieldBlock('mv', '')}

      <div class="field">
        <label for="mv-marca">Marca</label>
        <input type="text" id="mv-marca" maxlength="80" placeholder="Ej. Nissan">
      </div>

      <div class="field">
        <label for="mv-modelo">Modelo</label>
        <input type="text" id="mv-modelo" maxlength="80" placeholder="Ej. March">
      </div>

      <div class="field">
        <label for="mv-anio">Año</label>
        <input type="number" id="mv-anio" min="1950" max="2035" placeholder="Ej. 2021">
      </div>

      <div class="field">
        <label for="mv-km">Kilometraje de ingreso (km)</label>
        <input type="number" id="mv-km" min="0" step="1" placeholder="Ej. 84500">
      </div>

      <div class="field">
        <label for="mv-combustible">Nivel de combustible</label>
        <select id="mv-combustible">
          ${FUEL_LEVELS.map((lvl) => `<option value="${escapeHtml(lvl)}" ${lvl === '1/2' ? 'selected' : ''}>${escapeHtml(lvl)}</option>`).join('')}
        </select>
      </div>

      <div class="field">
        <label for="mv-tecnico">Técnico responsable (Orden de Trabajo)</label>
        <input type="text" id="mv-tecnico" maxlength="120" placeholder="Ej. Ing. Roberto Martínez">
      </div>

      <div class="field">
        <label for="mv-tipo-servicio">Tipo de servicio inicial</label>
        <select id="mv-tipo-servicio">
          ${Object.entries(SERVICE_TYPE_LABELS)
            .map(([val, lbl]) => `<option value="${val}" ${val === 'correctivo' ? 'selected' : ''}>${escapeHtml(lbl)}</option>`)
            .join('')}
        </select>
      </div>

      <div class="field">
        <label for="mv-recibe-select">Persona registrada que recibe el vehículo</label>
        <select id="mv-recibe-select">
          <option value="">— Captura libre o seleccionar —</option>
          ${personOptions}
        </select>
      </div>

      <div class="field">
        <label for="mv-recibe-nombre">Nombre de quien recibe el vehículo listo</label>
        <input type="text" id="mv-recibe-nombre" maxlength="160" placeholder="Nombre de quien recogerá la unidad">
      </div>

      <div class="field col-span-full">
        <label for="mv-falla">Falla reportada / servicio solicitado</label>
        <textarea id="mv-falla" rows="2" placeholder="Ej. Afinación mayor, revisión de frenos delanteros y alineación."></textarea>
      </div>

      <div class="field col-span-full">
        <label for="mv-esteticos">Detalles estéticos al ingreso (rayones, golpes, testigos, inventario)</label>
        <textarea id="mv-esteticos" rows="2" placeholder="Ej. Rayón leve en fascia trasera, llanta de refacción y gato presentes."></textarea>
      </div>

      <div id="mv-error" class="alert alert-error col-span-full" hidden></div>

      <div class="col-span-full" style="display:flex; justify-content:flex-end; gap:0.6rem;">
        <button type="button" class="btn btn-secondary" data-close-modal="form-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="mv-submit">Registrar vehículo y abrir OT</button>
      </div>
    </form>
  `;

  openModal('form-modal', `Nuevo vehículo — ${client.folio}`, bodyHtml);

  const form = document.getElementById('modal-vehicle-form');
  const placasInput = document.getElementById('mv-placas');
  const vinInput = wireVinFieldBlock('mv', showToast);
  const recibeSelect = document.getElementById('mv-recibe-select');
  const recibeNombre = document.getElementById('mv-recibe-nombre');
  const errBox = document.getElementById('mv-error');
  const submitBtn = document.getElementById('mv-submit');

  placasInput.addEventListener('input', () => {
    placasInput.value = placasInput.value.toUpperCase();
  });
  recibeSelect.addEventListener('change', () => {
    const opt = recibeSelect.selectedOptions[0];
    if (opt && opt.dataset.name) {
      recibeNombre.value = opt.dataset.name;
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.hidden = true;

    const placas = placasInput.value.trim().toUpperCase();
    if (placas.length < 3) {
      errBox.textContent = 'Ingresa las placas del vehículo.';
      errBox.hidden = false;
      return;
    }

    const vinClean = normalizeVin(vinInput.value);
    if (vinClean && !isValidVin(vinClean)) {
      errBox.textContent = 'El VIN / Número de Identificación Vehicular debe tener exactamente 17 caracteres alfanuméricos.';
      errBox.hidden = false;
      vinInput.focus();
      return;
    }

    const kmVal = document.getElementById('mv-km').value.trim();
    const anioVal = document.getElementById('mv-anio').value.trim();
    const kilometraje = kmVal !== '' ? Math.max(0, parseInt(kmVal, 10)) : null;
    const combustible = document.getElementById('mv-combustible').value;
    const esteticos = document.getElementById('mv-esteticos').value.trim() || null;
    const falla = document.getElementById('mv-falla').value.trim() || null;
    const tecnico = document.getElementById('mv-tecnico').value.trim() || null;
    const tipoServicio = document.getElementById('mv-tipo-servicio').value;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';

    try {
      const { data: vehicle, error: vehErr } = await supabase
        .from('vehicles')
        .insert({
          client_id: client.id,
          placas,
          kilometraje,
          nivel_combustible: combustible,
          detalles_esteticos: esteticos,
          recibe_person_id: recibeSelect.value || null,
          nombre_recibe_listo: recibeNombre.value.trim() || null,
          marca: document.getElementById('mv-marca').value.trim() || null,
          modelo: document.getElementById('mv-modelo').value.trim() || null,
          anio: anioVal !== '' ? parseInt(anioVal, 10) : null,
          color: document.getElementById('mv-color').value.trim() || null,
          vin: vinInput.value.trim().toUpperCase() || null,
          falla_reportada: falla,
        })
        .select('id')
        .single();

      if (vehErr) throw vehErr;

      const { data: order, error: orderErr } = await supabase
        .from('service_orders')
        .insert({
          vehicle_id: vehicle.id,
          client_id: client.id,
          placas_servicio: placas,
          kilometraje,
          nivel_combustible: combustible,
          detalles_esteticos: esteticos,
          recibe_person_id: recibeSelect.value || null,
          nombre_recibe_listo: recibeNombre.value.trim() || null,
          tecnico_responsable: tecnico,
          tipo_servicio: tipoServicio,
          falla_reportada: falla,
          estatus: 'en_revision',
        })
        .select('id, folio_orden')
        .single();

      if (orderErr) throw orderErr;

      showToast(`Vehículo ${placas} registrado con Orden de Trabajo ${order.folio_orden}.`, 'success');
      closeModal('form-modal');
      await onSaved(vehicle.id, order.id);
    } catch (err) {
      errBox.textContent = err.message || 'No se pudo registrar el vehículo.';
      errBox.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Registrar vehículo y abrir OT';
    }
  });
}

/**
 * Edita los datos fijos (identidad permanente) de un vehículo registrado:
 * Marca, Modelo, Año, Color, VIN y placas actuales de referencia.
 */
export function openEditVehicleIdentityModal({
  supabase,
  vehicle,
  openModal,
  closeModal,
  showToast,
  onSaved,
}) {
  const bodyHtml = `
    <form id="modal-veh-id-form" class="form-grid-2" novalidate>
      <div class="field">
        <label for="mvi-marca">Marca</label>
        <input type="text" id="mvi-marca" maxlength="80" value="${escapeHtml(vehicle.marca || '')}">
      </div>
      <div class="field">
        <label for="mvi-modelo">Modelo</label>
        <input type="text" id="mvi-modelo" maxlength="80" value="${escapeHtml(vehicle.modelo || '')}">
      </div>
      <div class="field">
        <label for="mvi-anio">Año</label>
        <input type="number" id="mvi-anio" min="1950" max="2035" value="${vehicle.anio ?? ''}">
      </div>
      <div class="field">
        <label for="mvi-color">Color</label>
        <input type="text" id="mvi-color" maxlength="60" value="${escapeHtml(vehicle.color || '')}">
      </div>
      <div class="field">
        <label for="mvi-placas">Placas actuales <span class="req">*</span></label>
        <input type="text" id="mvi-placas" required maxlength="20" value="${escapeHtml(vehicle.placas || '')}">
      </div>
      ${renderVinFieldBlock('mvi', vehicle.vin || '')}

      <div id="mvi-error" class="alert alert-error col-span-full" hidden></div>

      <div class="col-span-full" style="display:flex; justify-content:flex-end; gap:0.6rem;">
        <button type="button" class="btn btn-secondary" data-close-modal="form-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="mvi-submit">Guardar datos fijos</button>
      </div>
    </form>
  `;

  openModal('form-modal', `Datos fijos del vehículo (${vehicle.placas})`, bodyHtml);

  const form = document.getElementById('modal-veh-id-form');
  const placasInput = document.getElementById('mvi-placas');
  const vinInput = wireVinFieldBlock('mvi', showToast);
  const errBox = document.getElementById('mvi-error');
  const submitBtn = document.getElementById('mvi-submit');

  placasInput.addEventListener('input', () => {
    placasInput.value = placasInput.value.toUpperCase();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.hidden = true;
    const placas = placasInput.value.trim().toUpperCase();
    if (placas.length < 3) {
      errBox.textContent = 'Las placas son obligatorias.';
      errBox.hidden = false;
      return;
    }

    const vinClean = normalizeVin(vinInput.value);
    if (vinClean && !isValidVin(vinClean)) {
      errBox.textContent = 'El VIN / Número de Identificación Vehicular debe tener exactamente 17 caracteres alfanuméricos.';
      errBox.hidden = false;
      vinInput.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';
    try {
      const anioRaw = document.getElementById('mvi-anio').value.trim();
      const { error } = await supabase
        .from('vehicles')
        .update({
          marca: document.getElementById('mvi-marca').value.trim() || null,
          modelo: document.getElementById('mvi-modelo').value.trim() || null,
          anio: anioRaw !== '' ? parseInt(anioRaw, 10) : null,
          color: document.getElementById('mvi-color').value.trim() || null,
          vin: vinInput.value.trim().toUpperCase() || null,
          placas,
        })
        .eq('id', vehicle.id);

      if (error) throw error;
      showToast('Datos fijos del vehículo actualizados.', 'success');
      closeModal('form-modal');
      await onSaved();
    } catch (err) {
      errBox.textContent = err.message || 'No se pudieron actualizar los datos fijos.';
      errBox.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Guardar datos fijos';
    }
  });
}

/**
 * Agrega un NUEVO servicio / Orden de Trabajo (OT-XXXX) a un vehículo YA REGISTRADO.
 * Reutiliza automáticamente Marca, Modelo, Año, Color y VIN sin recapturarlos, y permite
 * actualizar solo los datos que pudieron cambiar (placas, kilometraje, combustible, detalles
 * estéticos, persona que entrega/recibe) + técnico responsable.
 */
export function openAddServiceOrderModal({
  supabase,
  client,
  vehicle,
  latestOrder = null,
  handoverPersons = [],
  openModal,
  closeModal,
  showToast,
  onSaved,
}) {
  const lastPlacas = latestOrder?.placas_servicio || vehicle.placas || '';
  const lastKm = latestOrder?.kilometraje ?? vehicle.kilometraje;
  const lastFuel = latestOrder?.nivel_combustible || vehicle.nivel_combustible || '1/2';
  const lastEsteticos = latestOrder?.detalles_esteticos ?? vehicle.detalles_esteticos ?? '';
  const lastRecibeId = latestOrder?.recibe_person_id || vehicle.recibe_person_id || '';
  const lastRecibeNombre = latestOrder?.nombre_recibe_listo || vehicle.nombre_recibe_listo || '';
  const lastEntregaId = latestOrder?.entrega_person_id || '';
  const lastEntregaNombre = latestOrder?.nombre_entrega || '';

  const fixedSpecs = [vehicle.marca, vehicle.modelo, vehicle.anio, vehicle.color]
    .filter(Boolean)
    .join(' · ');

  const personOptions = (selectedId) =>
    handoverPersons
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.nombre_completo)}" ${selectedId === p.id ? 'selected' : ''}>${escapeHtml(p.nombre_completo)} (${escapeHtml(p.rol)})</option>`
      )
      .join('');

  const bodyHtml = `
    <form id="modal-service-order-form" class="form-grid-2" novalidate>
      <div class="col-span-full alert alert-info" style="padding:0.75rem 0.9rem;">
        <strong>Vehículo registrado (sin volver a capturar):</strong><br>
        ${escapeHtml(fixedSpecs || 'Unidad registrada')} ${vehicle.vin ? `· VIN: <span class="tabular"><strong>${escapeHtml(vehicle.vin)}</strong></span>` : ''}
        <br><span style="font-size:0.8rem;">Actualiza únicamente lo que haya cambiado desde el último servicio y asigna el técnico responsable para generar una nueva <strong>Orden de Trabajo (OT-A-001)</strong>.</span>
      </div>

      <div class="field">
        <label for="mso-placas">Placas actuales <span class="req">*</span></label>
        <input type="text" id="mso-placas" required maxlength="20" value="${escapeHtml(lastPlacas)}">
        <span class="field-hint">Prellenado del último servicio (edita solo si cambiaron).</span>
      </div>

      <div class="field">
        <label for="mso-km">Nuevo kilometraje (km)</label>
        <input type="number" id="mso-km" min="0" step="1" value="${lastKm ?? ''}" placeholder="Kilometraje actual">
        <span class="field-hint">Último registrado: ${escapeHtml(formatKm(lastKm))}</span>
      </div>

      <div class="field">
        <label for="mso-combustible">Nivel de combustible</label>
        <select id="mso-combustible">
          ${FUEL_LEVELS.map((lvl) => `<option value="${escapeHtml(lvl)}" ${lvl === lastFuel ? 'selected' : ''}>${escapeHtml(lvl)}</option>`).join('')}
        </select>
      </div>

      <div class="field">
        <label for="mso-tipo">Tipo de servicio <span class="req">*</span></label>
        <select id="mso-tipo">
          ${Object.entries(SERVICE_TYPE_LABELS)
            .map(([val, lbl]) => `<option value="${val}" ${val === 'correctivo' ? 'selected' : ''}>${escapeHtml(lbl)}</option>`)
            .join('')}
        </select>
      </div>

      <div class="field">
        <label for="mso-tecnico">Técnico responsable <span class="req">*</span></label>
        <input type="text" id="mso-tecnico" required maxlength="120" placeholder="Nombre del técnico asignado">
      </div>

      <div class="field">
        <label for="mso-entrega-est">Entrega estimada (opcional)</label>
        <input type="datetime-local" id="mso-entrega-est">
      </div>

      <div class="field">
        <label for="mso-entrega-sel">Persona registrada que entrega</label>
        <select id="mso-entrega-sel">
          <option value="">— Captura libre o seleccionar —</option>
          ${personOptions(lastEntregaId)}
        </select>
      </div>

      <div class="field">
        <label for="mso-entrega-nom">Nombre de quien entrega en este servicio</label>
        <input type="text" id="mso-entrega-nom" maxlength="160" value="${escapeHtml(lastEntregaNombre)}" placeholder="Opcional si es el mismo titular">
      </div>

      <div class="field">
        <label for="mso-recibe-sel">Persona registrada que recibe el vehículo</label>
        <select id="mso-recibe-sel">
          <option value="">— Captura libre o seleccionar —</option>
          ${personOptions(lastRecibeId)}
        </select>
      </div>

      <div class="field">
        <label for="mso-recibe-nom">Nombre de quien recibe el vehículo en este servicio</label>
        <input type="text" id="mso-recibe-nom" maxlength="160" value="${escapeHtml(lastRecibeNombre)}" placeholder="Persona autorizada para recoger la unidad">
      </div>

      <div class="field col-span-full">
        <label for="mso-falla">Falla reportada / servicio solicitado <span class="req">*</span></label>
        <textarea id="mso-falla" rows="2" required placeholder="Describe el trabajo solicitado para esta nueva orden..."></textarea>
      </div>

      <div class="field col-span-full">
        <label for="mso-esteticos">Detalles estéticos actuales (rayones, golpes nuevos, testigos, inventario)</label>
        <textarea id="mso-esteticos" rows="2">${escapeHtml(lastEsteticos)}</textarea>
      </div>

      <div class="field col-span-full">
        <label for="mso-notas">Indicaciones internas para el técnico (opcional)</label>
        <textarea id="mso-notas" rows="2" placeholder="Ej. Revisar ruido en suspensión delantera derecha al frenar, conservar piezas usadas."></textarea>
      </div>

      <div id="mso-error" class="alert alert-error col-span-full" hidden></div>

      <div class="col-span-full" style="display:flex; justify-content:flex-end; gap:0.6rem;">
        <button type="button" class="btn btn-secondary" data-close-modal="form-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="mso-submit">Crear servicio y generar OT</button>
      </div>
    </form>
  `;

  openModal('form-modal', `Nuevo servicio — ${lastPlacas}`, bodyHtml);

  const form = document.getElementById('modal-service-order-form');
  const placasInput = document.getElementById('mso-placas');
  const entregaSel = document.getElementById('mso-entrega-sel');
  const entregaNom = document.getElementById('mso-entrega-nom');
  const recibeSel = document.getElementById('mso-recibe-sel');
  const recibeNom = document.getElementById('mso-recibe-nom');
  const errBox = document.getElementById('mso-error');
  const submitBtn = document.getElementById('mso-submit');

  placasInput.addEventListener('input', () => {
    placasInput.value = placasInput.value.toUpperCase();
  });

  entregaSel.addEventListener('change', () => {
    const opt = entregaSel.selectedOptions[0];
    if (opt && opt.dataset.name) entregaNom.value = opt.dataset.name;
  });
  recibeSel.addEventListener('change', () => {
    const opt = recibeSel.selectedOptions[0];
    if (opt && opt.dataset.name) recibeNom.value = opt.dataset.name;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.hidden = true;

    const placas = placasInput.value.trim().toUpperCase();
    const tecnico = document.getElementById('mso-tecnico').value.trim();
    const falla = document.getElementById('mso-falla').value.trim();

    if (placas.length < 3) {
      errBox.textContent = 'Indica las placas actuales del vehículo.';
      errBox.hidden = false;
      return;
    }
    if (tecnico.length < 2) {
      errBox.textContent = 'Ingresa el nombre del técnico responsable asignado.';
      errBox.hidden = false;
      return;
    }
    if (falla.length < 3) {
      errBox.textContent = 'Describe la falla reportada o el servicio solicitado.';
      errBox.hidden = false;
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Generando Orden de Trabajo...';

    try {
      const kmRaw = document.getElementById('mso-km').value.trim();
      const km = kmRaw !== '' ? Math.max(0, parseInt(kmRaw, 10)) : null;
      const fuel = document.getElementById('mso-combustible').value;
      const esteticos = document.getElementById('mso-esteticos').value.trim() || null;
      const estRaw = document.getElementById('mso-entrega-est').value;
      const nowIso = new Date().toISOString();

      const { data: order, error: orderErr } = await supabase
        .from('service_orders')
        .insert({
          vehicle_id: vehicle.id,
          client_id: client.id,
          placas_servicio: placas,
          kilometraje: km,
          nivel_combustible: fuel,
          detalles_esteticos: esteticos,
          entrega_person_id: entregaSel.value || null,
          nombre_entrega: entregaNom.value.trim() || null,
          recibe_person_id: recibeSel.value || null,
          nombre_recibe_listo: recibeNom.value.trim() || null,
          tecnico_responsable: tecnico,
          tipo_servicio: document.getElementById('mso-tipo').value,
          falla_reportada: falla,
          notas_internas: document.getElementById('mso-notas').value.trim() || null,
          estatus: 'en_recepcion',
          fecha_ingreso: nowIso,
          fecha_entrega_estimada: estRaw ? new Date(estRaw).toISOString() : null,
        })
        .select('id, folio_orden')
        .single();

      if (orderErr) throw orderErr;

      // Sincronizar snapshot vigente en vehicles (sin alterar marca, modelo, año, color ni VIN)
      await supabase
        .from('vehicles')
        .update({
          placas,
          kilometraje: km,
          nivel_combustible: fuel,
          detalles_esteticos: esteticos,
          recibe_person_id: recibeSel.value || null,
          nombre_recibe_listo: recibeNom.value.trim() || null,
          falla_reportada: falla,
          estatus: 'en_recepcion',
          fecha_ingreso: nowIso,
          fecha_salida: null,
        })
        .eq('id', vehicle.id);

      showToast(`Servicio creado — Orden de Trabajo ${order.folio_orden} lista.`, 'success');
      closeModal('form-modal');
      await onSaved(order.id);
    } catch (err) {
      errBox.textContent = err.message || 'No se pudo crear la orden de trabajo.';
      errBox.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Crear servicio y generar OT';
    }
  });
}

/**
 * Modal para editar un concepto existente de cotización.
 */
export function openEditQuoteItemModal({
  supabase,
  item,
  openModal,
  closeModal,
  showToast,
  onSaved,
}) {
  const bodyHtml = `
    <form id="modal-quote-edit-form" class="form-grid-2" novalidate>
      <div class="field">
        <label for="mq-cat">Categoría</label>
        <select id="mq-cat">
          ${Object.entries(QUOTE_CATEGORY_LABELS)
            .map(
              ([val, lbl]) =>
                `<option value="${val}" ${item.categoria === val ? 'selected' : ''}>${escapeHtml(lbl)}</option>`
            )
            .join('')}
        </select>
      </div>

      <div class="field">
        <label for="mq-iva">Modalidad de IVA</label>
        <select id="mq-iva">
          <option value="false" ${!item.incluye_iva ? 'selected' : ''}>Más IVA (16%)</option>
          <option value="true" ${item.incluye_iva ? 'selected' : ''}>Ya incluye IVA</option>
        </select>
      </div>

      <div class="field col-span-full">
        <label for="mq-desc">Descripción <span class="req">*</span></label>
        <input type="text" id="mq-desc" required value="${escapeHtml(item.descripcion)}">
      </div>

      <div class="field col-span-full">
        <label for="mq-costo">Costo (MXN) <span class="req">*</span></label>
        <input type="number" id="mq-costo" min="0" step="0.01" required value="${Number(item.costo).toFixed(2)}">
      </div>

      <div class="col-span-full alert alert-info tabular" id="mq-preview"></div>
      <div id="mq-error" class="alert alert-error col-span-full" hidden></div>

      <div class="col-span-full" style="display:flex; justify-content:flex-end; gap:0.6rem;">
        <button type="button" class="btn btn-secondary" data-close-modal="form-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="mq-submit">Guardar concepto</button>
      </div>
    </form>
  `;

  openModal('form-modal', 'Editar concepto de cotización', bodyHtml);

  const form = document.getElementById('modal-quote-edit-form');
  const costoInput = document.getElementById('mq-costo');
  const ivaSelect = document.getElementById('mq-iva');
  const preview = document.getElementById('mq-preview');
  const errBox = document.getElementById('mq-error');
  const submitBtn = document.getElementById('mq-submit');

  const updatePreview = () => {
    const calc = calculateQuoteItem(costoInput.value, ivaSelect.value === 'true');
    preview.innerHTML = `Subtotal: <strong>${formatMXN(calc.subtotal)}</strong> · IVA (16%): <strong>${formatMXN(calc.iva)}</strong> · Gran Total: <strong>${formatMXN(calc.gran_total)}</strong>`;
  };

  costoInput.addEventListener('input', updatePreview);
  ivaSelect.addEventListener('change', updatePreview);
  updatePreview();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.hidden = true;
    const desc = document.getElementById('mq-desc').value.trim();
    const costo = Number(costoInput.value);
    if (!desc || Number.isNaN(costo) || costo < 0) {
      errBox.textContent = 'Captura una descripción y un costo válido.';
      errBox.hidden = false;
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';

    try {
      const { error } = await supabase
        .from('quote_items')
        .update({
          categoria: document.getElementById('mq-cat').value,
          descripcion: desc,
          costo,
          incluye_iva: ivaSelect.value === 'true',
        })
        .eq('id', item.id);
      if (error) throw error;
      showToast('Concepto actualizado con cálculo exacto en servidor.', 'success');
      closeModal('form-modal');
      await onSaved();
    } catch (err) {
      errBox.textContent = err.message || 'No se pudo actualizar el concepto.';
      errBox.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Guardar concepto';
    }
  });
}
