import {
  getPublicRegistrationEndpoint,
  isSupabaseConfigured,
  supabaseAnonKey,
} from '../lib/supabase.js';
import {
  formatBytes,
  formatDateTime,
  isValidEmail,
  isValidRfc,
  normalizePhone10,
  toDateTimeLocalValue,
} from '../lib/formatters.js';
import { compressImageFile } from '../lib/imageCompressor.js';
import { getLegalModalHtml, SIMPLIFIED_PRIVACY_NOTICE } from '../lib/legalText.js';
import { initThemeSwitcher } from '../lib/themeSwitcher.js';

const form = document.getElementById('public-registration-form');
const introEl = document.getElementById('public-intro');
const successSection = document.getElementById('public-success');
const successFolio = document.getElementById('success-folio');
const successDatetime = document.getElementById('success-datetime');
const configWarning = document.getElementById('config-warning');
const submitErrorBanner = document.getElementById('submit-error-banner');
const privacyFootnoteText = document.getElementById('privacy-footnote-text');

const cliNombre = document.getElementById('cli-nombre');
const cliTelefono = document.getElementById('cli-telefono');
const cliCorreo = document.getElementById('cli-correo');
const cliRfc = document.getElementById('cli-rfc');
const cliDomicilio = document.getElementById('cli-domicilio');
const cliTerminos = document.getElementById('cli-terminos');

const esMismoCliente = document.getElementById('es-mismo-cliente');
const perNombre = document.getElementById('per-nombre');
const perRol = document.getElementById('per-rol');
const perFecha = document.getElementById('per-fecha');
const perTerminos = document.getElementById('per-terminos');
const honeypotInput = document.getElementById('website');

const btnSubmit = document.getElementById('btn-submit-public');
const btnSubmitSpinner = document.getElementById('btn-submit-spinner');
const btnSubmitLabel = document.getElementById('btn-submit-label');
const btnNewRegistration = document.getElementById('btn-new-registration');

const legalModal = document.getElementById('legal-modal');
const legalModalBody = document.getElementById('legal-modal-body');
const btnCloseLegal = document.getElementById('btn-close-legal');
const btnCloseLegalFooter = document.getElementById('btn-close-legal-footer');
const toastContainer = document.getElementById('toast-container');

// Estado estrictamente en memoria de la sesión actual
const idFiles = {
  front: { file: null, previewUrl: null },
  back: { file: null, previewUrl: null },
};

const idUi = {
  front: {
    box: document.getElementById('box-id-front'),
    cameraInput: document.getElementById('input-front-camera'),
    fileInput: document.getElementById('input-front-file'),
    btnCamera: document.getElementById('btn-front-camera'),
    btnFile: document.getElementById('btn-front-file'),
    previewWrap: document.getElementById('preview-wrap-front'),
    previewImg: document.getElementById('preview-img-front'),
    meta: document.getElementById('meta-front'),
    metaText: document.getElementById('meta-front-text'),
    btnClear: document.getElementById('btn-clear-front'),
    status: document.getElementById('status-front'),
    errorKey: 'id-front',
  },
  back: {
    box: document.getElementById('box-id-back'),
    cameraInput: document.getElementById('input-back-camera'),
    fileInput: document.getElementById('input-back-file'),
    btnCamera: document.getElementById('btn-back-camera'),
    btnFile: document.getElementById('btn-back-file'),
    previewWrap: document.getElementById('preview-wrap-back'),
    previewImg: document.getElementById('preview-img-back'),
    meta: document.getElementById('meta-back'),
    metaText: document.getElementById('meta-back-text'),
    btnClear: document.getElementById('btn-clear-back'),
    status: document.getElementById('status-back'),
    errorKey: 'id-back',
  },
};

let isSubmitting = false;

function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.classList.add('toast-hide');
    setTimeout(() => el.remove(), 260);
  }, 3500);
}

function setFieldError(key, msg, inputEl = null) {
  const errEl = form.querySelector(`.field-error[data-for="${key}"]`);
  if (errEl) errEl.textContent = msg || '';
  if (inputEl) {
    inputEl.classList.toggle('is-invalid', Boolean(msg));
  }
}

function clearAllErrors() {
  form.querySelectorAll('.field-error').forEach((el) => {
    el.textContent = '';
  });
  form.querySelectorAll('.is-invalid').forEach((el) => {
    el.classList.remove('is-invalid');
  });
  submitErrorBanner.hidden = true;
  submitErrorBanner.textContent = '';
}

function revokePreview(side) {
  if (idFiles[side].previewUrl) {
    URL.revokeObjectURL(idFiles[side].previewUrl);
    idFiles[side].previewUrl = null;
  }
}

function clearIdSide(side) {
  revokePreview(side);
  idFiles[side].file = null;
  const ui = idUi[side];
  ui.previewImg.removeAttribute('src');
  ui.previewWrap.hidden = true;
  ui.meta.hidden = true;
  ui.metaText.textContent = '';
  ui.box.classList.remove('has-file', 'is-invalid');
  ui.cameraInput.value = '';
  ui.fileInput.value = '';
}

async function handleIdFileSelected(side, rawFile) {
  if (!rawFile) return;
  const ui = idUi[side];
  setFieldError(ui.errorKey, '');
  ui.box.classList.remove('is-invalid');
  ui.status.hidden = false;

  try {
    const compressed = await compressImageFile(rawFile, {
      maxDimension: 1600,
      quality: 0.82,
      outputMime: 'image/jpeg',
    });

    revokePreview(side);
    const previewUrl = URL.createObjectURL(compressed.file);
    idFiles[side].file = compressed.file;
    idFiles[side].previewUrl = previewUrl;

    ui.previewImg.src = previewUrl;
    ui.previewWrap.hidden = false;
    ui.metaText.textContent = `${compressed.width}×${compressed.height} px · ${formatBytes(compressed.compressedSize)}`;
    ui.meta.hidden = false;
    ui.box.classList.add('has-file');
  } catch (err) {
    clearIdSide(side);
    setFieldError(ui.errorKey, err.message || 'No se pudo procesar la imagen.');
    ui.box.classList.add('is-invalid');
  } finally {
    ui.status.hidden = true;
    ui.cameraInput.value = '';
    ui.fileInput.value = '';
  }
}

function resetPublicFormCompletely() {
  form.reset();
  clearAllErrors();
  clearIdSide('front');
  clearIdSide('back');
  perRol.value = 'ambos';
  perFecha.value = toDateTimeLocalValue(new Date().toISOString());
}

function validatePublicForm() {
  clearAllErrors();
  let valid = true;

  if (cliNombre.value.trim().length < 3) {
    setFieldError('cli-nombre', 'Ingresa tu nombre completo (mínimo 3 caracteres).', cliNombre);
    valid = false;
  }

  if (!normalizePhone10(cliTelefono.value)) {
    setFieldError('cli-telefono', 'Ingresa un número válido de 10 dígitos.', cliTelefono);
    valid = false;
  }

  if (!isValidEmail(cliCorreo.value)) {
    setFieldError('cli-correo', 'Ingresa un correo electrónico válido.', cliCorreo);
    valid = false;
  }

  if (cliRfc.value.trim() && !isValidRfc(cliRfc.value)) {
    setFieldError('cli-rfc', 'RFC inválido (debe tener 12 o 13 caracteres).', cliRfc);
    valid = false;
  }

  if (!cliTerminos.checked) {
    setFieldError('cli-terminos', 'Debes aceptar los términos y el Aviso de Privacidad de SEMMA.');
    valid = false;
  }

  if (perNombre.value.trim().length < 3) {
    setFieldError(
      'per-nombre',
      'Ingresa el nombre completo de la persona que entrega y/o recibe.',
      perNombre
    );
    valid = false;
  }

  if (!['entrega', 'recibe', 'ambos'].includes(perRol.value)) {
    setFieldError('per-rol', 'Selecciona un rol válido.', perRol);
    valid = false;
  }

  if (!perFecha.value || Number.isNaN(new Date(perFecha.value).getTime())) {
    setFieldError('per-fecha', 'Selecciona una fecha y hora válida de entrega o recepción.', perFecha);
    valid = false;
  }

  if (!idFiles.front.file) {
    setFieldError('id-front', 'La fotografía del anverso de la identificación es obligatoria.');
    idUi.front.box.classList.add('is-invalid');
    valid = false;
  }

  if (!idFiles.back.file) {
    setFieldError('id-back', 'La fotografía del reverso de la identificación es obligatoria.');
    idUi.back.box.classList.add('is-invalid');
    valid = false;
  }

  if (!perTerminos.checked) {
    setFieldError(
      'per-terminos',
      'La persona que entrega y/o recibe debe aceptar los términos y condiciones.'
    );
    valid = false;
  }

  if (!valid) {
    const firstError = form.querySelector('.is-invalid, .field-error:not(:empty)');
    if (firstError) {
      firstError.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  return valid;
}

function setSubmittingState(active) {
  isSubmitting = active;
  btnSubmit.disabled = active;
  btnSubmitSpinner.hidden = !active;
  btnSubmitLabel.textContent = active ? 'Enviando registro seguro...' : 'Enviar registro';
}

async function handlePublicSubmit(event) {
  event.preventDefault();
  if (isSubmitting) return;

  if (!isSupabaseConfigured) {
    submitErrorBanner.textContent =
      'El sistema aún no tiene configuradas las variables de entorno de Supabase.';
    submitErrorBanner.hidden = false;
    return;
  }

  if (!validatePublicForm()) {
    showToast('Revisa los campos obligatorios marcados en rojo.', 'error');
    return;
  }

  setSubmittingState(true);
  submitErrorBanner.hidden = true;

  try {
    const phone10 = normalizePhone10(cliTelefono.value);
    const payload = new FormData();
    payload.append('nombre_o_razon_social', cliNombre.value.trim());
    payload.append('telefono', phone10);
    payload.append('correo', cliCorreo.value.trim().toLowerCase());
    if (cliRfc.value.trim()) {
      payload.append('rfc', cliRfc.value.trim().toUpperCase());
    }
    if (cliDomicilio.value.trim()) {
      payload.append('domicilio', cliDomicilio.value.trim());
    }
    payload.append('acepta_terminos', 'true');
    payload.append('es_mismo_cliente', esMismoCliente.checked ? 'true' : 'false');
    payload.append('persona_nombre', perNombre.value.trim());
    payload.append('persona_rol', perRol.value);
    payload.append('fecha_entrega_recepcion', new Date(perFecha.value).toISOString());
    payload.append('persona_acepta_terminos', 'true');
    payload.append('website', honeypotInput.value || '');
    payload.append('id_front', idFiles.front.file, 'anverso.jpg');
    payload.append('id_back', idFiles.back.file, 'reverso.jpg');

    const response = await fetch(getPublicRegistrationEndpoint(), {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
      },
      body: payload,
    });

    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(body.error || 'No se pudo completar el registro. Intenta nuevamente.');
    }

    // Limpiar inmediatamente estado local y liberar ObjectURLs de las identificaciones
    resetPublicFormCompletely();

    successFolio.textContent = body.folio || 'C-A-001';
    successDatetime.textContent = formatDateTime(body.created_at || new Date().toISOString());

    form.hidden = true;
    introEl.hidden = true;
    successSection.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    submitErrorBanner.textContent = err.message || 'Ocurrió un error al enviar tu registro.';
    submitErrorBanner.hidden = false;
    showToast(err.message || 'Error al enviar el registro.', 'error');
  } finally {
    setSubmittingState(false);
  }
}

function openLegalModal() {
  legalModal.hidden = false;
  document.body.classList.add('modal-open');
  btnCloseLegal.focus();
}

function closeLegalModal() {
  legalModal.hidden = true;
  document.body.classList.remove('modal-open');
}

function init() {
  initThemeSwitcher({
    selectEl: document.getElementById('theme-select'),
    logoEl: document.querySelector('.brand-logo'),
  });
  legalModalBody.innerHTML = getLegalModalHtml();
  privacyFootnoteText.textContent = `${SIMPLIFIED_PRIVACY_NOTICE} `;
  perFecha.value = toDateTimeLocalValue(new Date().toISOString());

  if (!isSupabaseConfigured) {
    configWarning.textContent =
      'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el archivo .env.';
    configWarning.hidden = false;
  }

  // Sincronización de casilla "¿Es la misma persona que el cliente titular?"
  esMismoCliente.addEventListener('change', () => {
    if (esMismoCliente.checked && cliNombre.value.trim()) {
      perNombre.value = cliNombre.value.trim();
      setFieldError('per-nombre', '', perNombre);
    }
  });

  cliNombre.addEventListener('input', () => {
    if (esMismoCliente.checked) {
      perNombre.value = cliNombre.value;
    }
  });

  cliRfc.addEventListener('input', () => {
    cliRfc.value = cliRfc.value.toUpperCase();
  });

  // Captura de identificaciones (anverso y reverso)
  for (const side of ['front', 'back']) {
    const ui = idUi[side];
    ui.btnCamera.addEventListener('click', () => ui.cameraInput.click());
    ui.btnFile.addEventListener('click', () => ui.fileInput.click());
    ui.cameraInput.addEventListener('change', (e) => handleIdFileSelected(side, e.target.files?.[0]));
    ui.fileInput.addEventListener('change', (e) => handleIdFileSelected(side, e.target.files?.[0]));
    ui.btnClear.addEventListener('click', () => clearIdSide(side));
  }

  // Modal legal
  document.querySelectorAll('.open-legal-modal').forEach((btn) => {
    btn.addEventListener('click', openLegalModal);
  });
  btnCloseLegal.addEventListener('click', closeLegalModal);
  btnCloseLegalFooter.addEventListener('click', closeLegalModal);
  legalModal.addEventListener('click', (e) => {
    if (e.target === legalModal) closeLegalModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !legalModal.hidden) closeLegalModal();
  });

  // Envío y nuevo registro
  form.addEventListener('submit', handlePublicSubmit);
  btnNewRegistration.addEventListener('click', () => {
    resetPublicFormCompletely();
    successSection.hidden = true;
    introEl.hidden = false;
    form.hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    cliNombre.focus();
  });

  // Limpiar vistas previas al salir de la página
  window.addEventListener('beforeunload', () => {
    revokePreview('front');
    revokePreview('back');
  });
}

init();
