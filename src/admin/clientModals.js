import {
  FUEL_LEVELS,
  QUOTE_CATEGORY_LABELS,
  calculateQuoteItem,
  escapeHtml,
  formatBytes,
  formatMXN,
  isValidEmail,
  isValidRfc,
  normalizePhone10,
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
    const acepta = document.getElementById('mp-terminos').checked;

    if (nombre.length < 3) {
      errBox.textContent = 'Ingresa el nombre completo de la persona.';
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

      // Borrar fotos reemplazadas en Storage para no dejar huérfanos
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

/**
 * Abre el modal para agregar un nuevo vehículo al expediente del cliente (particular o flotilla).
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
        `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.nombre_completo)}">${escapeHtml(p.nombre_completo)}</option>`
    )
    .join('');

  const bodyHtml = `
    <form id="modal-vehicle-form" class="form-grid-2" novalidate>
      <div class="field">
        <label for="mv-placas">Placas <span class="req">*</span></label>
        <input type="text" id="mv-placas" required maxlength="20" placeholder="Ej. FKP-482-A">
      </div>

      <div class="field">
        <label for="mv-km">Kilometraje (km)</label>
        <input type="number" id="mv-km" min="0" step="1" placeholder="Ej. 84500">
      </div>

      <div class="field">
        <label for="mv-combustible">Nivel de combustible</label>
        <select id="mv-combustible">
          ${FUEL_LEVELS.map((lvl) => `<option value="${escapeHtml(lvl)}" ${lvl === '1/2' ? 'selected' : ''}>${escapeHtml(lvl)}</option>`).join('')}
        </select>
      </div>

      <div class="field">
        <label for="mv-recibe-select">Persona registrada que recibe listo (opcional)</label>
        <select id="mv-recibe-select">
          <option value="">— Captura libre o seleccionar —</option>
          ${personOptions}
        </select>
      </div>

      <div class="field col-span-full">
        <label for="mv-recibe-nombre">Nombre de quien recibe el vehículo listo</label>
        <input type="text" id="mv-recibe-nombre" maxlength="160" placeholder="Nombre de quien recogerá la unidad">
      </div>

      <div class="field col-span-full">
        <label for="mv-esteticos">Detalles estéticos (rayones, golpes, testigos, inventario)</label>
        <textarea id="mv-esteticos" rows="3" placeholder="Ej. Rayón leve en fascia trasera, llanta de refacción y gato presentes."></textarea>
      </div>

      <div class="field">
        <label for="mv-marca">Marca (opcional)</label>
        <input type="text" id="mv-marca" maxlength="80" placeholder="Ej. Nissan">
      </div>

      <div class="field">
        <label for="mv-modelo">Modelo (opcional)</label>
        <input type="text" id="mv-modelo" maxlength="80" placeholder="Ej. March">
      </div>

      <div class="field">
        <label for="mv-anio">Año (opcional)</label>
        <input type="number" id="mv-anio" min="1950" max="2035" placeholder="Ej. 2021">
      </div>

      <div class="field">
        <label for="mv-color">Color (opcional)</label>
        <input type="text" id="mv-color" maxlength="60" placeholder="Ej. Plata">
      </div>

      <div id="mv-error" class="alert alert-error col-span-full" hidden></div>

      <div class="col-span-full" style="display:flex; justify-content:flex-end; gap:0.6rem;">
        <button type="button" class="btn btn-secondary" data-close-modal="form-modal">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="mv-submit">Registrar vehículo</button>
      </div>
    </form>
  `;

  openModal('form-modal', `Nuevo vehículo — ${client.folio}`, bodyHtml);

  const form = document.getElementById('modal-vehicle-form');
  const placasInput = document.getElementById('mv-placas');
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

    const kmVal = document.getElementById('mv-km').value.trim();
    const anioVal = document.getElementById('mv-anio').value.trim();

    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';

    try {
      const { data, error } = await supabase
        .from('vehicles')
        .insert({
          client_id: client.id,
          placas,
          kilometraje: kmVal !== '' ? Math.max(0, parseInt(kmVal, 10)) : null,
          nivel_combustible: document.getElementById('mv-combustible').value,
          detalles_esteticos: document.getElementById('mv-esteticos').value.trim() || null,
          recibe_person_id: recibeSelect.value || null,
          nombre_recibe_listo: recibeNombre.value.trim() || null,
          marca: document.getElementById('mv-marca').value.trim() || null,
          modelo: document.getElementById('mv-modelo').value.trim() || null,
          anio: anioVal !== '' ? parseInt(anioVal, 10) : null,
          color: document.getElementById('mv-color').value.trim() || null,
        })
        .select('id')
        .single();

      if (error) throw error;
      showToast(`Vehículo ${placas} agregado al expediente.`, 'success');
      closeModal('form-modal');
      await onSaved(data.id);
    } catch (err) {
      errBox.textContent = err.message || 'No se pudo registrar el vehículo.';
      errBox.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Registrar vehículo';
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
