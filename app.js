/* ============================================================================
 * SEMMA Servicio Automotriz — Prototipo de Registro de Clientes
 * Lógica cliente en JavaScript puro (ES6) con persistencia en localStorage.
 * Selector de tema integrado entre css1.css, css2.css y css3.css.
 * ============================================================================ */

(() => {
  'use strict';

  const STORAGE_KEY = 'semma_clientes_taller_v1';
  const THEME_STORAGE_KEY = 'semma_tema_visual_v1';
  const THEMES = {
    1: { stylesheet: 'css1.css', logo: 'recursos/logo_editado_sin_fondo.png' },
    2: { stylesheet: 'css2.css', logo: 'recursos/logo_editado_sin_fondo.png' },
    3: { stylesheet: 'css3.css', logo: 'recursos/logo_vintage_sin_fondo.png' }
  };
  const IVA_RATE = 0.16;

  // Registros ficticios de demostración (contexto Saltillo, Coahuila)
  const DEMO_RECORDS = [
    {
      id: 'demo-1',
      folio: 'REG-0001',
      clienteNombre: 'Ana Sofía Martínez Vega (Borrar)',
      clienteTelefono: '844 555 0142',
      clienteCorreo: 'ana.martinez@ejemplo.mx',
      clienteRfc: 'MAVA900415XY1',
      clienteDireccion: 'Col. República Oriente, Saltillo',
      vehiculoMarca: 'Nissan',
      vehiculoModelo: 'March',
      vehiculoAnio: 2019,
      vehiculoColor: 'Plata',
      vehiculoPlacas: 'FKP-412-A',
      vehiculoVin: '3N1CK3CD5KL000101',
      vehiculoKm: 68400,
      vehiculoCombustible: '1/2',
      servicioFecha: '2026-11-25',
      servicioEntrega: '2026-11-27',
      servicioTipo: 'Preventivo',
      servicioEstatus: 'Listo para entrega',
      servicioMotivo: 'Afinación mayor, alineación y balanceo, revisión general de frenos y suspensión.',
      costoRefacciones: 2450,
      costoManoObra: 1650,
      aplicarIva: true,
      servicioNotas: 'Presupuesto base ilustrativo. Vigencia 15 días. Trabajos adicionales requieren autorización previa.'
    },
    {
      id: 'demo-2',
      folio: 'REG-0002',
      clienteNombre: 'Roberto Delgado Morales (Borrar)',
      clienteTelefono: '844 555 0289',
      clienteCorreo: 'r.delgado@ejemplo.mx',
      clienteRfc: '',
      clienteDireccion: 'Fracc. Guanajuato, Saltillo',
      vehiculoMarca: 'Ford',
      vehiculoModelo: 'F-150 XLT',
      vehiculoAnio: 2017,
      vehiculoColor: 'Rojo óxido',
      vehiculoPlacas: 'EV-3819-C',
      vehiculoVin: '1FTEW1EP7HF000202',
      vehiculoKm: 132800,
      vehiculoCombustible: '3/4',
      servicioFecha: '2026-12-19',
      servicioEntrega: '2026-12-23',
      servicioTipo: 'Correctivo',
      servicioEstatus: 'En reparación',
      servicioMotivo: 'Cambio de balatas y rectificado de discos delanteros; revisión de amortiguadores traseros.',
      costoRefacciones: 3800,
      costoManoObra: 2100,
      aplicarIva: true,
      servicioNotas: 'Incluye purga de líquido de frenos. Garantía de 90 días en mano de obra.'
    },
    {
      id: 'demo-3',
      folio: 'REG-0003',
      clienteNombre: 'Lucía Ramírez Tovar (Borrar)',
      clienteTelefono: '844 555 0365',
      clienteCorreo: 'lucia.rt@ejemplo.mx',
      clienteRfc: 'RATL881103AB2',
      clienteDireccion: 'Col. Valle Real, Saltillo',
      vehiculoMarca: 'Chevrolet',
      vehiculoModelo: 'Silverado 1500',
      vehiculoAnio: 2021,
      vehiculoColor: 'Negro',
      vehiculoPlacas: 'EW-9024-A',
      vehiculoVin: '1GCRYDED9MZ000303',
      vehiculoKm: 54200,
      vehiculoCombustible: '1/4',
      servicioFecha: '2026-12-21',
      servicioEntrega: '2026-12-24',
      servicioTipo: 'Diagnóstico',
      servicioEstatus: 'En revisión',
      servicioMotivo: 'Testigo Check Engine encendido y pérdida leve de potencia en subidas.',
      costoRefacciones: 0,
      costoManoObra: 650,
      aplicarIva: true,
      servicioNotas: 'El costo inicial corresponde únicamente a escaneo electrónico y diagnóstico. No incluye refacciones.'
    },
    {
      id: 'demo-4',
      folio: 'REG-0004',
      clienteNombre: 'Héctor Garza Fuentes (Borrar)',
      clienteTelefono: '844 555 0418',
      clienteCorreo: '',
      clienteRfc: '',
      clienteDireccion: 'Col. Doctores, Saltillo',
      vehiculoMarca: 'Toyota',
      vehiculoModelo: 'Hilux SR',
      vehiculoAnio: 2018,
      vehiculoColor: 'Blanco',
      vehiculoPlacas: 'EX-5120-B',
      vehiculoVin: 'MROEX8CD2J0000404',
      vehiculoKm: 118500,
      vehiculoCombustible: 'Lleno',
      servicioFecha: '2026-12-22',
      servicioEntrega: '2026-12-24',
      servicioTipo: 'Preventivo',
      servicioEstatus: 'En recepción',
      servicioMotivo: 'Servicio de cambio de aceite sintético, filtro de aire, filtro de cabina y rotación de llantas.',
      costoRefacciones: 1750,
      costoManoObra: 850,
      aplicarIva: false,
      servicioNotas: 'Cliente solicita conservar envases de refacciones reemplazadas.'
    }
  ];

  // Referencias al DOM
  const els = {
    themeStylesheet: document.getElementById('theme-stylesheet'),
    themeSelect: document.getElementById('theme-select'),
    logo: document.querySelector('.logo'),
    form: document.getElementById('client-form'),
    formHeading: document.getElementById('form-heading'),
    recordId: document.getElementById('record-id'),
    folioPreview: document.getElementById('folio-preview'),

    clienteNombre: document.getElementById('cliente-nombre'),
    clienteTelefono: document.getElementById('cliente-telefono'),
    clienteCorreo: document.getElementById('cliente-correo'),
    clienteRfc: document.getElementById('cliente-rfc'),
    clienteDireccion: document.getElementById('cliente-direccion'),

    vehiculoMarca: document.getElementById('vehiculo-marca'),
    vehiculoModelo: document.getElementById('vehiculo-modelo'),
    vehiculoAnio: document.getElementById('vehiculo-anio'),
    vehiculoColor: document.getElementById('vehiculo-color'),
    vehiculoPlacas: document.getElementById('vehiculo-placas'),
    vehiculoVin: document.getElementById('vehiculo-vin'),
    vehiculoKm: document.getElementById('vehiculo-km'),
    vehiculoCombustible: document.getElementById('vehiculo-combustible'),

    servicioFecha: document.getElementById('servicio-fecha'),
    servicioEntrega: document.getElementById('servicio-entrega'),
    servicioTipo: document.getElementById('servicio-tipo'),
    servicioEstatus: document.getElementById('servicio-estatus'),
    servicioMotivo: document.getElementById('servicio-motivo'),
    costoRefacciones: document.getElementById('costo-refacciones'),
    costoManoObra: document.getElementById('costo-mano-obra'),
    aplicarIva: document.getElementById('aplicar-iva'),
    servicioNotas: document.getElementById('servicio-notas'),

    calcSubtotal: document.getElementById('calc-subtotal'),
    calcIva: document.getElementById('calc-iva'),
    calcTotal: document.getElementById('calc-total'),

    btnSubmit: document.getElementById('btn-submit'),
    btnReset: document.getElementById('btn-reset'),
    btnCancelEdit: document.getElementById('btn-cancel-edit'),

    kpiTotal: document.getElementById('kpi-total'),
    kpiActivos: document.getElementById('kpi-activos'),
    kpiRevision: document.getElementById('kpi-revision'),
    kpiListos: document.getElementById('kpi-listos'),

    searchInput: document.getElementById('search-input'),
    filterStatus: document.getElementById('filter-status'),
    filterTipo: document.getElementById('filter-tipo'),
    sortBy: document.getElementById('sort-by'),
    resultsCount: document.getElementById('results-count'),

    tbody: document.getElementById('records-tbody'),
    table: document.getElementById('records-table'),
    emptyState: document.getElementById('empty-state'),

    btnExportCsv: document.getElementById('btn-export-csv'),
    btnPrintList: document.getElementById('btn-print-list'),
    btnSeedDemo: document.getElementById('btn-seed-demo'),
    btnClearAll: document.getElementById('btn-clear-all'),

    detailModal: document.getElementById('detail-modal'),
    detailModalTitle: document.getElementById('detail-modal-title'),
    detailSheetContent: document.getElementById('detail-sheet-content'),
    btnCloseDetail: document.getElementById('btn-close-detail'),
    btnCloseDetailFooter: document.getElementById('btn-close-detail-footer'),
    btnPrintDetail: document.getElementById('btn-print-detail'),
    btnEditFromDetail: document.getElementById('btn-edit-from-detail'),

    confirmModal: document.getElementById('confirm-modal'),
    confirmTitle: document.getElementById('confirm-title'),
    confirmMessage: document.getElementById('confirm-message'),
    btnConfirmOk: document.getElementById('btn-confirm-ok'),
    btnConfirmCancel: document.getElementById('btn-confirm-cancel'),
    btnCloseConfirm: document.getElementById('btn-close-confirm'),

    toastContainer: document.getElementById('toast-container')
  };

  let records = [];
  let activeDetailId = null;
  let pendingConfirmAction = null;

  const applyTheme = (themeId) => {
    const normalizedThemeId = THEMES[themeId] ? String(themeId) : '1';
    const selectedTheme = THEMES[normalizedThemeId];

    els.themeStylesheet.href = selectedTheme.stylesheet;
    els.logo.src = selectedTheme.logo;
    els.themeSelect.value = normalizedThemeId;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, normalizedThemeId);
    } catch (err) {
      console.warn('No se pudo guardar el tema en localStorage:', err);
    }
  };

  // ------------------------ Utilidades ------------------------

  const escapeHtml = (value) => {
    const str = String(value ?? '');
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  const formatCurrency = (amount) => {
    const n = Number(amount) || 0;
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2
    }).format(n);
  };

  const formatKm = (km) => {
    if (km === '' || km === null || km === undefined || Number.isNaN(Number(km))) {
      return 'No registrado';
    }
    return `${new Intl.NumberFormat('es-MX').format(Number(km))} km`;
  };

  const formatDate = (isoDate) => {
    if (!isoDate) return 'Sin definir';
    const [y, m, d] = isoDate.split('-');
    if (!y || !m || !d) return isoDate;
    return `${d}/${m}/${y}`;
  };

  const todayISO = () => {
    const d = new Date();
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d - tzOffset).toISOString().slice(0, 10);
  };

  const computeTotals = (refacciones, manoObra, aplicarIva) => {
    const ref = Math.max(0, Number(refacciones) || 0);
    const mo = Math.max(0, Number(manoObra) || 0);
    const subtotal = ref + mo;
    const iva = aplicarIva ? subtotal * IVA_RATE : 0;
    return { ref, mo, subtotal, iva, total: subtotal + iva };
  };

  const statusClass = (estatus) => {
    const map = {
      'En recepción': 'badge-recepcion',
      'En revisión': 'badge-revision',
      'Autorizado': 'badge-autorizado',
      'En reparación': 'badge-reparacion',
      'Listo para entrega': 'badge-listo',
      'Entregado': 'badge-entregado'
    };
    return map[estatus] || 'badge-recepcion';
  };

  const tipoClass = (tipo) => {
    const map = {
      'Preventivo': 'prio-preventivo',
      'Correctivo': 'prio-correctivo',
      'Diagnóstico': 'prio-diagnostico'
    };
    return map[tipo] || 'prio-correctivo';
  };

  const nextFolio = () => {
    let maxNum = 0;
    for (const r of records) {
      const m = /^REG-(\d+)$/i.exec(r.folio || '');
      if (m) {
        maxNum = Math.max(maxNum, parseInt(m[1], 10));
      }
    }
    return `REG-${String(maxNum + 1).padStart(4, '0')}`;
  };

  const generateId = () => {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `rec-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  };

  const showToast = (message, type = 'info') => {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('toast-hide');
      setTimeout(() => toast.remove(), 300);
    }, 3200);
  };

  // ------------------------ Persistencia ------------------------

  const loadRecords = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          records = parsed;
          return;
        }
      }
    } catch (err) {
      console.warn('No se pudo leer localStorage:', err);
    }
    records = DEMO_RECORDS.map((item) => ({ ...item }));
    saveRecords();
  };

  const saveRecords = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch (err) {
      showToast('No fue posible guardar en almacenamiento local.', 'error');
    }
  };

  // ------------------------ Cálculo en vivo ------------------------

  const updateEstimatePreview = () => {
    const { subtotal, iva, total } = computeTotals(
      els.costoRefacciones.value,
      els.costoManoObra.value,
      els.aplicarIva.checked
    );
    els.calcSubtotal.textContent = formatCurrency(subtotal);
    els.calcIva.textContent = formatCurrency(iva);
    els.calcTotal.textContent = formatCurrency(total);
  };

  // ------------------------ Validación ------------------------

  const clearErrors = () => {
    els.form.querySelectorAll('.field-error').forEach((el) => {
      el.textContent = '';
    });
    els.form.querySelectorAll('.is-invalid').forEach((el) => {
      el.classList.remove('is-invalid');
    });
  };

  const setFieldError = (inputEl, msg) => {
    inputEl.classList.add('is-invalid');
    const errEl = els.form.querySelector(`.field-error[data-for="${inputEl.id}"]`);
    if (errEl) errEl.textContent = msg;
  };

  const validateForm = () => {
    clearErrors();
    let valid = true;

    if (els.clienteNombre.value.trim().length < 3) {
      setFieldError(els.clienteNombre, 'Ingresa el nombre completo del cliente.');
      valid = false;
    }

    const phoneDigits = els.clienteTelefono.value.replace(/\D/g, '');
    if (phoneDigits.length < 7) {
      setFieldError(els.clienteTelefono, 'Ingresa un teléfono válido (mínimo 7 dígitos).');
      valid = false;
    }

    const email = els.clienteCorreo.value.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError(els.clienteCorreo, 'Verifica el formato del correo electrónico.');
      valid = false;
    }

    const rfc = els.clienteRfc.value.trim().toUpperCase();
    if (rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc)) {
      setFieldError(els.clienteRfc, 'El RFC debe tener 12 o 13 caracteres válidos.');
      valid = false;
    }

    if (!els.vehiculoMarca.value.trim()) {
      setFieldError(els.vehiculoMarca, 'Indica la marca del vehículo.');
      valid = false;
    }

    if (!els.vehiculoModelo.value.trim()) {
      setFieldError(els.vehiculoModelo, 'Indica el modelo del vehículo.');
      valid = false;
    }

    const anio = Number(els.vehiculoAnio.value);
    if (!anio || anio < 1950 || anio > 2028) {
      setFieldError(els.vehiculoAnio, 'Ingresa un año válido (1950–2028).');
      valid = false;
    }

    if (els.vehiculoPlacas.value.trim().length < 4) {
      setFieldError(els.vehiculoPlacas, 'Indica las placas del vehículo.');
      valid = false;
    }

    if (!els.servicioFecha.value) {
      setFieldError(els.servicioFecha, 'Selecciona la fecha de ingreso.');
      valid = false;
    }

    if (els.servicioMotivo.value.trim().length < 5) {
      setFieldError(els.servicioMotivo, 'Describe brevemente la falla o servicio solicitado.');
      valid = false;
    }

    if (!valid) {
      const firstInvalid = els.form.querySelector('.is-invalid');
      if (firstInvalid) firstInvalid.focus();
    }
    return valid;
  };

  // ------------------------ CRUD y Formulario ------------------------

  const resetFormState = () => {
    els.form.reset();
    clearErrors();
    els.recordId.value = '';
    els.servicioFecha.value = todayISO();
    els.aplicarIva.checked = true;
    els.costoRefacciones.value = '0';
    els.costoManoObra.value = '0';
    els.formHeading.textContent = 'Nuevo registro de cliente';
    els.btnSubmit.textContent = 'Registrar cliente';
    els.btnCancelEdit.hidden = true;
    els.folioPreview.textContent = nextFolio();
    updateEstimatePreview();
  };

  const populateFormForEdit = (record) => {
    clearErrors();
    els.recordId.value = record.id;
    els.folioPreview.textContent = record.folio;

    els.clienteNombre.value = record.clienteNombre || '';
    els.clienteTelefono.value = record.clienteTelefono || '';
    els.clienteCorreo.value = record.clienteCorreo || '';
    els.clienteRfc.value = record.clienteRfc || '';
    els.clienteDireccion.value = record.clienteDireccion || '';

    els.vehiculoMarca.value = record.vehiculoMarca || '';
    els.vehiculoModelo.value = record.vehiculoModelo || '';
    els.vehiculoAnio.value = record.vehiculoAnio || '';
    els.vehiculoColor.value = record.vehiculoColor || '';
    els.vehiculoPlacas.value = record.vehiculoPlacas || '';
    els.vehiculoVin.value = record.vehiculoVin || '';
    els.vehiculoKm.value = record.vehiculoKm ?? '';
    els.vehiculoCombustible.value = record.vehiculoCombustible || '1/2';

    els.servicioFecha.value = record.servicioFecha || todayISO();
    els.servicioEntrega.value = record.servicioEntrega || '';
    els.servicioTipo.value = record.servicioTipo || 'Correctivo';
    els.servicioEstatus.value = record.servicioEstatus || 'En recepción';
    els.servicioMotivo.value = record.servicioMotivo || '';
    els.costoRefacciones.value = record.costoRefacciones ?? 0;
    els.costoManoObra.value = record.costoManoObra ?? 0;
    els.aplicarIva.checked = Boolean(record.aplicarIva);
    els.servicioNotas.value = record.servicioNotas || '';

    els.formHeading.textContent = `Editando ${record.folio}`;
    els.btnSubmit.textContent = 'Guardar cambios';
    els.btnCancelEdit.hidden = false;

    updateEstimatePreview();
    document.getElementById('seccion-formulario').scrollIntoView({ behavior: 'smooth', block: 'start' });
    els.clienteNombre.focus({ preventScroll: true });
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!validateForm()) {
      showToast('Revisa los campos marcados en el formulario.', 'error');
      return;
    }

    const existingId = els.recordId.value.trim();
    const existing = existingId ? records.find((r) => r.id === existingId) : null;

    const data = {
      id: existing ? existing.id : generateId(),
      folio: existing ? existing.folio : nextFolio(),
      clienteNombre: els.clienteNombre.value.trim(),
      clienteTelefono: els.clienteTelefono.value.trim(),
      clienteCorreo: els.clienteCorreo.value.trim(),
      clienteRfc: els.clienteRfc.value.trim().toUpperCase(),
      clienteDireccion: els.clienteDireccion.value.trim(),
      vehiculoMarca: els.vehiculoMarca.value.trim(),
      vehiculoModelo: els.vehiculoModelo.value.trim(),
      vehiculoAnio: Number(els.vehiculoAnio.value),
      vehiculoColor: els.vehiculoColor.value.trim(),
      vehiculoPlacas: els.vehiculoPlacas.value.trim().toUpperCase(),
      vehiculoVin: els.vehiculoVin.value.trim().toUpperCase(),
      vehiculoKm: els.vehiculoKm.value === '' ? '' : Number(els.vehiculoKm.value),
      vehiculoCombustible: els.vehiculoCombustible.value,
      servicioFecha: els.servicioFecha.value,
      servicioEntrega: els.servicioEntrega.value,
      servicioTipo: els.servicioTipo.value,
      servicioEstatus: els.servicioEstatus.value,
      servicioMotivo: els.servicioMotivo.value.trim(),
      costoRefacciones: Math.max(0, Number(els.costoRefacciones.value) || 0),
      costoManoObra: Math.max(0, Number(els.costoManoObra.value) || 0),
      aplicarIva: els.aplicarIva.checked,
      servicioNotas: els.servicioNotas.value.trim()
    };

    if (existing) {
      records = records.map((r) => (r.id === existing.id ? data : r));
      showToast(`Registro ${data.folio} actualizado correctamente.`, 'success');
    } else {
      records.unshift(data);
      showToast(`Cliente registrado con folio ${data.folio}.`, 'success');
    }

    saveRecords();
    resetFormState();
    renderAll();
  };

  // ------------------------ Renderizado y Filtros ------------------------

  const getFilteredRecords = () => {
    const query = els.searchInput.value.trim().toLowerCase();
    const statusFilter = els.filterStatus.value;
    const tipoFilter = els.filterTipo.value;
    const sortBy = els.sortBy.value;

    const filtered = records.filter((r) => {
      if (statusFilter !== 'TODOS' && r.servicioEstatus !== statusFilter) return false;
      if (tipoFilter !== 'TODOS' && r.servicioTipo !== tipoFilter) return false;
      if (!query) return true;

      const haystack = [
        r.folio,
        r.clienteNombre,
        r.clienteTelefono,
        r.clienteCorreo,
        r.clienteRfc,
        r.vehiculoMarca,
        r.vehiculoModelo,
        r.vehiculoAnio,
        r.vehiculoPlacas,
        r.vehiculoVin,
        r.servicioMotivo
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });

    filtered.sort((a, b) => {
      if (sortBy === 'fecha-asc') {
        return (a.servicioFecha || '').localeCompare(b.servicioFecha || '');
      }
      if (sortBy === 'nombre-asc') {
        return (a.clienteNombre || '').localeCompare(b.clienteNombre || '', 'es');
      }
      if (sortBy === 'total-desc') {
        const ta = computeTotals(a.costoRefacciones, a.costoManoObra, a.aplicarIva).total;
        const tb = computeTotals(b.costoRefacciones, b.costoManoObra, b.aplicarIva).total;
        return tb - ta;
      }
      // fecha-desc por defecto
      const dateCmp = (b.servicioFecha || '').localeCompare(a.servicioFecha || '');
      return dateCmp !== 0 ? dateCmp : (b.folio || '').localeCompare(a.folio || '');
    });

    return filtered;
  };

  const renderKpis = () => {
    const total = records.length;
    const activos = records.filter((r) => r.servicioEstatus !== 'Entregado').length;
    const revision = records.filter((r) => r.servicioEstatus === 'En revisión').length;
    const listos = records.filter((r) => r.servicioEstatus === 'Listo para entrega').length;

    els.kpiTotal.textContent = total;
    els.kpiActivos.textContent = activos;
    els.kpiRevision.textContent = revision;
    els.kpiListos.textContent = listos;
  };

  const renderTable = () => {
    const filtered = getFilteredRecords();
    els.resultsCount.textContent = `Mostrando ${filtered.length} de ${records.length} registro${records.length === 1 ? '' : 's'}`;

    if (filtered.length === 0) {
      els.tbody.innerHTML = '';
      els.table.hidden = true;
      els.emptyState.hidden = false;
      return;
    }

    els.table.hidden = false;
    els.emptyState.hidden = true;

    const rowsHtml = filtered
      .map((r) => {
        const totals = computeTotals(r.costoRefacciones, r.costoManoObra, r.aplicarIva);
        return `
          <tr data-id="${escapeHtml(r.id)}">
            <td data-label="Folio / Ingreso">
              <strong class="cell-folio">${escapeHtml(r.folio)}</strong>
              <span class="cell-sub">${escapeHtml(formatDate(r.servicioFecha))}</span>
            </td>
            <td data-label="Cliente">
              <strong class="cell-primary">${escapeHtml(r.clienteNombre)}</strong>
              <span class="cell-sub">${escapeHtml(r.clienteTelefono)}</span>
            </td>
            <td data-label="Vehículo">
              <strong class="cell-primary">${escapeHtml(r.vehiculoMarca)} ${escapeHtml(r.vehiculoModelo)} ${escapeHtml(r.vehiculoAnio)}</strong>
              <span class="cell-sub">Placas: ${escapeHtml(r.vehiculoPlacas)}${r.vehiculoKm !== '' ? ` · ${escapeHtml(formatKm(r.vehiculoKm))}` : ''}</span>
            </td>
            <td data-label="Tipo y estatus">
              <div class="badge-stack">
                <span class="badge ${statusClass(r.servicioEstatus)}">${escapeHtml(r.servicioEstatus)}</span>
                <span class="prio-tag ${tipoClass(r.servicioTipo)}">${escapeHtml(r.servicioTipo)}</span>
              </div>
            </td>
            <td class="col-num" data-label="Total est.">
              <strong class="cell-amount">${escapeHtml(formatCurrency(totals.total))}</strong>
              <span class="cell-sub">${r.aplicarIva ? 'Incluye IVA 16 %' : 'Sin IVA'}</span>
            </td>
            <td class="col-actions" data-label="Acciones">
              <div class="table-actions">
                <button type="button" class="btn-action" data-action="view" data-id="${escapeHtml(r.id)}">Ficha</button>
                <button type="button" class="btn-action" data-action="edit" data-id="${escapeHtml(r.id)}">Editar</button>
                <button type="button" class="btn-action btn-action-danger" data-action="delete" data-id="${escapeHtml(r.id)}">Eliminar</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    els.tbody.innerHTML = rowsHtml;
  };

  const renderAll = () => {
    renderKpis();
    renderTable();
    if (!els.recordId.value) {
      els.folioPreview.textContent = nextFolio();
    }
  };

  // ------------------------ Modales ------------------------

  const openDetailModal = (id) => {
    const r = records.find((item) => item.id === id);
    if (!r) return;
    activeDetailId = id;

    const totals = computeTotals(r.costoRefacciones, r.costoManoObra, r.aplicarIva);
    els.detailModalTitle.textContent = `${r.folio} — ${r.clienteNombre}`;

    els.detailSheetContent.innerHTML = `
      <div class="sheet-banner">
        <div>
          <strong class="sheet-shop">SEMMA Servicio Automotriz</strong>
          <p class="sheet-shop-sub">Servicio Mecánico Martínez · Saltillo, Coahuila · Tel. 812.323.8270</p>
        </div>
        <div class="sheet-folio-box">
          <span>Folio de recepción</span>
          <strong>${escapeHtml(r.folio)}</strong>
          <small>Ingreso: ${escapeHtml(formatDate(r.servicioFecha))}</small>
        </div>
      </div>

      <div class="sheet-grid">
        <div class="sheet-block">
          <h4>Datos del cliente</h4>
          <dl class="detail-dl">
            <div><dt>Nombre</dt><dd>${escapeHtml(r.clienteNombre)}</dd></div>
            <div><dt>Teléfono</dt><dd>${escapeHtml(r.clienteTelefono)}</dd></div>
            <div><dt>Correo</dt><dd>${escapeHtml(r.clienteCorreo || 'No proporcionado')}</dd></div>
            <div><dt>RFC</dt><dd>${escapeHtml(r.clienteRfc || 'Público en general / sin capturar')}</dd></div>
            <div><dt>Dirección</dt><dd>${escapeHtml(r.clienteDireccion || 'No proporcionada')}</dd></div>
          </dl>
        </div>

        <div class="sheet-block">
          <h4>Datos del vehículo</h4>
          <dl class="detail-dl">
            <div><dt>Vehículo</dt><dd>${escapeHtml(r.vehiculoMarca)} ${escapeHtml(r.vehiculoModelo)} (${escapeHtml(r.vehiculoAnio)})</dd></div>
            <div><dt>Color</dt><dd>${escapeHtml(r.vehiculoColor || 'No especificado')}</dd></div>
            <div><dt>Placas</dt><dd>${escapeHtml(r.vehiculoPlacas)}</dd></div>
            <div><dt>N.º de serie (VIN)</dt><dd>${escapeHtml(r.vehiculoVin || 'No registrado')}</dd></div>
            <div><dt>Kilometraje</dt><dd>${escapeHtml(formatKm(r.vehiculoKm))}</dd></div>
            <div><dt>Combustible</dt><dd>${escapeHtml(r.vehiculoCombustible || 'No especificado')}</dd></div>
          </dl>
        </div>
      </div>

      <div class="sheet-block sheet-full">
        <h4>Recepción, servicio y estatus</h4>
        <div class="sheet-pills">
          <span class="badge ${statusClass(r.servicioEstatus)}">${escapeHtml(r.servicioEstatus)}</span>
          <span class="prio-tag ${tipoClass(r.servicioTipo)}">${escapeHtml(r.servicioTipo)}</span>
          <span class="sheet-delivery">Entrega estimada: <strong>${escapeHtml(formatDate(r.servicioEntrega))}</strong></span>
        </div>
        <p class="sheet-text"><strong>Falla reportada / servicio solicitado:</strong><br>${escapeHtml(r.servicioMotivo)}</p>
        ${r.servicioNotas ? `<p class="sheet-text"><strong>Observaciones y condiciones:</strong><br>${escapeHtml(r.servicioNotas)}</p>` : ''}
      </div>

      <div class="sheet-block sheet-full">
        <h4>Estimado inicial (MXN)</h4>
        <div class="sheet-totals">
          <div><span>Refacciones estimadas</span><strong>${escapeHtml(formatCurrency(totals.ref))}</strong></div>
          <div><span>Mano de obra estimada</span><strong>${escapeHtml(formatCurrency(totals.mo))}</strong></div>
          <div><span>Subtotal</span><strong>${escapeHtml(formatCurrency(totals.subtotal))}</strong></div>
          <div><span>IVA (${r.aplicarIva ? '16 %' : 'No aplicado'})</span><strong>${escapeHtml(formatCurrency(totals.iva))}</strong></div>
          <div class="sheet-total-final"><span>Total estimado</span><strong>${escapeHtml(formatCurrency(totals.total))}</strong></div>
        </div>
      </div>

      <div class="sheet-signatures">
        <div class="sig-box">
          <div class="sig-line"></div>
          <span>Firma de conformidad del cliente</span>
        </div>
        <div class="sig-box">
          <div class="sig-line"></div>
          <span>Recepción — SEMMA Servicio Automotriz</span>
        </div>
      </div>

      <p class="sheet-disclaimer">Documento de control interno. Los trabajos adicionales requieren autorización previa del cliente. No sustituye comprobante fiscal (CFDI).</p>
    `;

    els.detailModal.hidden = false;
    document.body.classList.add('modal-open');
    els.btnCloseDetail.focus();
  };

  const closeDetailModal = () => {
    els.detailModal.hidden = true;
    document.body.classList.remove('modal-open', 'printing-detail');
    activeDetailId = null;
  };

  const openConfirmModal = (title, message, onConfirm) => {
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;
    pendingConfirmAction = onConfirm;
    els.confirmModal.hidden = false;
    document.body.classList.add('modal-open');
    els.btnConfirmCancel.focus();
  };

  const closeConfirmModal = () => {
    els.confirmModal.hidden = true;
    document.body.classList.remove('modal-open');
    pendingConfirmAction = null;
  };

  // ------------------------ Exportar CSV ------------------------

  const exportCsv = () => {
    if (records.length === 0) {
      showToast('No hay registros para exportar.', 'info');
      return;
    }

    const headers = [
      'Folio', 'FechaIngreso', 'EntregaEstimada', 'Cliente', 'Telefono',
      'Correo', 'RFC', 'Direccion', 'Marca', 'Modelo', 'Anio', 'Color',
      'Placas', 'VIN', 'Kilometraje', 'Combustible', 'TipoServicio',
      'Estatus', 'Motivo', 'RefaccionesMXN', 'ManoObraMXN', 'AplicaIVA',
      'SubtotalMXN', 'IVAMXN', 'TotalMXN', 'Notas'
    ];

    const csvCell = (val) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };

    const lines = [headers.map(csvCell).join(',')];
    for (const r of records) {
      const totals = computeTotals(r.costoRefacciones, r.costoManoObra, r.aplicarIva);
      lines.push([
        r.folio, r.servicioFecha, r.servicioEntrega, r.clienteNombre, r.clienteTelefono,
        r.clienteCorreo, r.clienteRfc, r.clienteDireccion, r.vehiculoMarca, r.vehiculoModelo,
        r.vehiculoAnio, r.vehiculoColor, r.vehiculoPlacas, r.vehiculoVin, r.vehiculoKm,
        r.vehiculoCombustible, r.servicioTipo, r.servicioEstatus, r.servicioMotivo,
        totals.ref.toFixed(2), totals.mo.toFixed(2), r.aplicarIva ? 'SI' : 'NO',
        totals.subtotal.toFixed(2), totals.iva.toFixed(2), totals.total.toFixed(2), r.servicioNotas
      ].map(csvCell).join(','));
    }

    // BOM UTF-8 para compatibilidad de acentos con Excel
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `semma_clientes_${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Archivo CSV descargado correctamente.', 'success');
  };

  // ------------------------ Eventos ------------------------

  const bindEvents = () => {
    els.themeSelect.addEventListener('change', (event) => applyTheme(event.target.value));
    els.form.addEventListener('submit', handleFormSubmit);

    els.btnReset.addEventListener('click', () => {
      resetFormState();
      showToast('Formulario limpiado.', 'info');
    });

    els.btnCancelEdit.addEventListener('click', () => {
      resetFormState();
      showToast('Edición cancelada.', 'info');
    });

    [els.costoRefacciones, els.costoManoObra, els.aplicarIva].forEach((input) => {
      input.addEventListener('input', updateEstimatePreview);
      input.addEventListener('change', updateEstimatePreview);
    });

    [els.searchInput, els.filterStatus, els.filterTipo, els.sortBy].forEach((ctrl) => {
      ctrl.addEventListener('input', renderTable);
      ctrl.addEventListener('change', renderTable);
    });

    els.tbody.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const { action, id } = btn.dataset;
      const record = records.find((r) => r.id === id);
      if (!record) return;

      if (action === 'view') {
        openDetailModal(id);
      } else if (action === 'edit') {
        populateFormForEdit(record);
      } else if (action === 'delete') {
        openConfirmModal(
          'Eliminar registro',
          `¿Deseas eliminar definitivamente el registro ${record.folio} (${record.clienteNombre})?`,
          () => {
            records = records.filter((r) => r.id !== id);
            if (els.recordId.value === id) resetFormState();
            saveRecords();
            renderAll();
            showToast(`Registro ${record.folio} eliminado.`, 'info');
          }
        );
      }
    });

    els.btnExportCsv.addEventListener('click', exportCsv);

    els.btnPrintList.addEventListener('click', () => {
      document.body.classList.remove('printing-detail');
      window.print();
    });

    els.btnSeedDemo.addEventListener('click', () => {
      openConfirmModal(
        'Cargar datos de ejemplo',
        'Se agregarán los 4 registros de ejemplo faltantes sin borrar tus registros actuales.',
        () => {
          const existingIds = new Set(records.map((r) => r.id));
          let added = 0;
          for (const demo of DEMO_RECORDS) {
            if (!existingIds.has(demo.id)) {
              records.push({ ...demo });
              added++;
            }
          }
          saveRecords();
          renderAll();
          showToast(added > 0 ? `Se cargaron ${added} registro(s) de ejemplo.` : 'Los datos de ejemplo ya estaban cargados.', 'info');
        }
      );
    });

    els.btnClearAll.addEventListener('click', () => {
      if (records.length === 0) {
        showToast('No hay registros que vaciar.', 'info');
        return;
      }
      openConfirmModal(
        'Vaciar todos los registros',
        'Esta acción eliminará todos los clientes guardados en este navegador.',
        () => {
          records = [];
          saveRecords();
          resetFormState();
          renderAll();
          showToast('Todos los registros fueron eliminados.', 'info');
        }
      );
    });

    // Modal detalle
    els.btnCloseDetail.addEventListener('click', closeDetailModal);
    els.btnCloseDetailFooter.addEventListener('click', closeDetailModal);
    els.detailModal.addEventListener('click', (e) => {
      if (e.target === els.detailModal) closeDetailModal();
    });

    els.btnEditFromDetail.addEventListener('click', () => {
      const record = records.find((r) => r.id === activeDetailId);
      closeDetailModal();
      if (record) populateFormForEdit(record);
    });

    els.btnPrintDetail.addEventListener('click', () => {
      document.body.classList.add('printing-detail');
      window.print();
      setTimeout(() => document.body.classList.remove('printing-detail'), 600);
    });

    window.addEventListener('afterprint', () => {
      document.body.classList.remove('printing-detail');
    });

    // Modal confirmación
    els.btnCloseConfirm.addEventListener('click', closeConfirmModal);
    els.btnConfirmCancel.addEventListener('click', closeConfirmModal);
    els.confirmModal.addEventListener('click', (e) => {
      if (e.target === els.confirmModal) closeConfirmModal();
    });
    els.btnConfirmOk.addEventListener('click', () => {
      if (typeof pendingConfirmAction === 'function') pendingConfirmAction();
      closeConfirmModal();
    });

    // Tecla Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!els.confirmModal.hidden) closeConfirmModal();
        else if (!els.detailModal.hidden) closeDetailModal();
      }
    });
  };

  // ------------------------ Inicialización ------------------------

  const init = () => {
    applyTheme(localStorage.getItem(THEME_STORAGE_KEY) || '1');
    loadRecords();
    resetFormState();
    renderAll();
    bindEvents();
  };

  document.addEventListener('DOMContentLoaded', init);
})();
