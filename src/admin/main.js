import { getAdminSupabase, isSupabaseConfigured } from '../lib/supabase.js';
import {
  CLIENT_ORIGIN_LABELS,
  CLIENT_TYPE_LABELS,
  HANDOVER_ROLE_LABELS,
  buildDocumentFilename,
  escapeHtml,
  formatDateTime,
  formatMXN,
  formatPhoneDisplay,
  summarizeQuoteItems,
} from '../lib/formatters.js';
import {
  createSignedObjectUrl,
  createSignedUrlsMap,
  removePrivateObjects,
} from '../lib/storageHelpers.js';
import {
  openAddVehicleModal,
  openClientFormModal,
  openHandoverPersonModal,
} from './clientModals.js';
import { renderVehicleWorkspace } from './vehicleView.js';
import {
  buildCartaResponsivaHtml,
  buildCotizacionPrintHtml,
  buildOrdenTrabajoPrintHtml,
} from './printTemplates.js';
import {
  buildSafeBackupDataset,
  buildSafeCsvString,
  triggerFileDownload,
} from './exportUtils.js';
import { initThemeSwitcher } from '../lib/themeSwitcher.js';

// Referencias DOM principales
const loginView = document.getElementById('admin-login-view');
const dashboardView = document.getElementById('admin-dashboard-view');
const loginForm = document.getElementById('admin-login-form');
const loginEmail = document.getElementById('login-email');
const loginPassword = document.getElementById('login-password');
const loginAlert = document.getElementById('login-alert');
const btnLoginSubmit = document.getElementById('btn-login-submit');
const loginSpinner = document.getElementById('login-spinner');
const loginBtnLabel = document.getElementById('login-btn-label');

const adminUserPill = document.getElementById('admin-user-pill');
const btnLogout = document.getElementById('btn-logout');

const kpiClients = document.getElementById('kpi-clients');
const kpiClientsBreakdown = document.getElementById('kpi-clients-breakdown');
const kpiVehicles = document.getElementById('kpi-vehicles');
const kpiVehiclesActive = document.getElementById('kpi-vehicles-active');
const kpiPublic = document.getElementById('kpi-public');
const kpiQuoted = document.getElementById('kpi-quoted');

const directoryView = document.getElementById('directory-view');
const dossierView = document.getElementById('dossier-view');
const dossierContent = document.getElementById('dossier-content');

const adminSearch = document.getElementById('admin-search');
const filterTipo = document.getElementById('filter-tipo');
const filterOrigen = document.getElementById('filter-origen');
const directoryCount = document.getElementById('directory-count');
const directoryLoading = document.getElementById('directory-loading');
const directoryTableWrap = document.getElementById('directory-table-wrap');
const directoryTbody = document.getElementById('directory-tbody');
const directoryEmpty = document.getElementById('directory-empty');

const formModalTitle = document.getElementById('form-modal-title');
const formModalBody = document.getElementById('form-modal-body');
const lightboxTitle = document.getElementById('lightbox-title');
const lightboxBody = document.getElementById('lightbox-body');
const lightboxOpenTab = document.getElementById('lightbox-open-tab');
const printModalTitle = document.getElementById('print-modal-title');
const printModalBody = document.getElementById('print-modal-body');
const printAnnexToggleWrap = document.getElementById('print-id-annex-toggle-wrap');
const printAnnexToggle = document.getElementById('print-id-annex-toggle');
const printPricesToggleWrap = document.getElementById('print-prices-toggle-wrap');
const printPricesToggle = document.getElementById('print-prices-toggle');
const btnExecutePrint = document.getElementById('btn-execute-print');
const printStage = document.getElementById('print-stage');

const confirmTitle = document.getElementById('confirm-modal-title');
const confirmMessage = document.getElementById('confirm-modal-message');
const btnConfirmAction = document.getElementById('btn-confirm-action');
const toastContainer = document.getElementById('toast-container');

let supabase = null;
let allClients = [];
let activeClientId = null;
let activeVehicleId = null;
let activeServiceOrderId = null;
let pendingConfirmFn = null;
let activePrintContext = null;

// ==================== Utilidades UI ====================

function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.classList.add('toast-hide');
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

function openModal(modalId, title = null, html = null) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  if (modalId === 'form-modal') {
    if (title !== null) formModalTitle.textContent = title;
    if (html !== null) formModalBody.innerHTML = html;
  }
  modal.hidden = false;
  document.body.classList.add('modal-open');
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.hidden = true;
  if (modalId === 'confirm-modal') pendingConfirmFn = null;
  const anyOpen = Array.from(document.querySelectorAll('.modal-backdrop')).some(
    (m) => !m.hidden
  );
  if (!anyOpen) document.body.classList.remove('modal-open');
}

function openConfirm(title, message, onConfirm) {
  confirmTitle.textContent = title;
  confirmMessage.textContent = message;
  pendingConfirmFn = onConfirm;
  btnConfirmAction.disabled = false;
  btnConfirmAction.textContent = 'Confirmar';
  openModal('confirm-modal');
}

async function openLightbox(storagePath, title = 'Documento privado') {
  lightboxTitle.textContent = title;
  lightboxOpenTab.hidden = true;
  lightboxBody.innerHTML = `<p><span class="spinner"></span> Generando enlace temporal firmado...</p>`;
  openModal('lightbox-modal');

  try {
    const signedUrl = await createSignedObjectUrl(supabase, storagePath);
    if (!signedUrl) throw new Error('No se pudo obtener la URL firmada.');
    lightboxBody.innerHTML = `<img class="lightbox-img" src="${escapeHtml(signedUrl)}" alt="${escapeHtml(title)}">`;
    lightboxOpenTab.href = signedUrl;
    lightboxOpenTab.hidden = false;
  } catch (err) {
    lightboxBody.innerHTML = `<div class="alert alert-error">${escapeHtml(err.message || 'Error al cargar la imagen.')}</div>`;
  }
}

// ==================== Impresión Orden de Trabajo, Carta Responsiva & Cotización ====================

async function renderActivePrintPreview() {
  if (!activePrintContext) return;
  const { mode, client, vehicle, serviceOrder, handoverPersons, quoteItems } = activePrintContext;

  if (mode === 'orden_trabajo') {
    const html = buildOrdenTrabajoPrintHtml({
      client,
      vehicle,
      serviceOrder,
      handoverPersons,
      quoteItems,
      showPrices: printPricesToggle.checked,
    });
    printModalBody.innerHTML = html;
    printStage.innerHTML = html;
    return;
  }

  if (mode === 'cotizacion') {
    const html = buildCotizacionPrintHtml({ client, vehicle, serviceOrder, quoteItems });
    printModalBody.innerHTML = html;
    printStage.innerHTML = html;
    return;
  }

  const includeAnnex = printAnnexToggle.checked;
  let signedIdUrls = [];

  if (includeAnnex && handoverPersons.length > 0) {
    printModalBody.innerHTML = `<div class="alert alert-info"><span class="spinner"></span> Firmando identificaciones temporales para el anexo de control interno...</div>`;
    const paths = [];
    for (const p of handoverPersons) {
      if (p.id_front_path) paths.push(p.id_front_path);
      if (p.id_back_path) paths.push(p.id_back_path);
    }
    const urlMap = await createSignedUrlsMap(supabase, paths);
    signedIdUrls = handoverPersons.map((p) => ({
      ...p,
      frontUrl: urlMap.get(p.id_front_path) || null,
      backUrl: urlMap.get(p.id_back_path) || null,
    }));
  }

  const html = buildCartaResponsivaHtml({
    client,
    vehicle,
    serviceOrder,
    handoverPersons,
    includeIdAnnex: includeAnnex,
    signedIdUrls,
  });
  printModalBody.innerHTML = html;
  printStage.innerHTML = html;
}

async function openPrintDocument(
  mode,
  client,
  vehicle,
  serviceOrder,
  handoverPersons,
  quoteItems
) {
  const folioLabel = serviceOrder?.folio_orden || client.folio;
  const placasLabel = serviceOrder?.placas_servicio || vehicle.placas;
  const suggestedFilename = buildDocumentFilename(mode, folioLabel);

  activePrintContext = {
    mode,
    client,
    vehicle,
    serviceOrder,
    handoverPersons,
    quoteItems,
    suggestedFilename,
  };

  const titles = {
    orden_trabajo: `Orden de Trabajo ${folioLabel} — ${placasLabel} (${suggestedFilename}.pdf)`,
    carta: `Carta Responsiva ${folioLabel} — ${placasLabel} (${suggestedFilename}.pdf)`,
    cotizacion: `Cotización ${folioLabel} — ${placasLabel} (${suggestedFilename}.pdf)`,
  };
  printModalTitle.textContent = titles[mode] || 'Vista previa de impresión';

  printAnnexToggle.checked = false;
  printAnnexToggleWrap.hidden = mode !== 'carta' || handoverPersons.length === 0;

  printPricesToggle.checked = false;
  printPricesToggleWrap.hidden = mode !== 'orden_trabajo';

  openModal('print-modal');
  await renderActivePrintPreview();
}

// ==================== Autenticación y verificación public.is_admin() ====================

function showLoginScreen(errorMsg = '') {
  loginView.hidden = false;
  dashboardView.hidden = true;
  adminUserPill.hidden = true;
  btnLogout.hidden = true;
  allClients = [];
  activeClientId = null;
  activeVehicleId = null;
  activeServiceOrderId = null;
  if (errorMsg) {
    loginAlert.textContent = errorMsg;
    loginAlert.hidden = false;
  } else {
    loginAlert.hidden = true;
  }
}

async function verifyAdminAndEnter(session) {
  if (!session?.user) {
    showLoginScreen();
    return false;
  }

  const { data: isAdmin, error } = await supabase.rpc('is_admin');
  if (error || isAdmin !== true) {
    await supabase.auth.signOut();
    showLoginScreen(
      'Acceso denegado: tu cuenta no está registrada como administrador autorizado en public.admin_users.'
    );
    return false;
  }

  loginAlert.hidden = true;
  loginView.hidden = true;
  dashboardView.hidden = false;
  adminUserPill.textContent = session.user.email || 'Administrador';
  adminUserPill.hidden = false;
  btnLogout.hidden = false;

  await loadAllClients();
  return true;
}

// ==================== Carga de datos desde Supabase ====================

async function loadAllClients() {
  directoryLoading.hidden = false;
  try {
    const { data, error } = await supabase
      .from('clients')
      .select(`
        *,
        handover_persons (*),
        vehicles (
          *,
          service_orders (*),
          quote_items (*),
          vehicle_attachments (*)
        )
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;
    allClients = data || [];
    renderKpis();
    renderDirectory();

    if (activeClientId) {
      const stillExists = allClients.find((c) => c.id === activeClientId);
      if (stillExists) {
        await renderClientDossier(stillExists, activeVehicleId, activeServiceOrderId);
      } else {
        closeClientDossier();
      }
    }
  } catch (err) {
    showToast(err.message || 'Error al cargar expedientes desde Supabase.', 'error');
  } finally {
    directoryLoading.hidden = true;
  }
}

function getClientQuotedTotal(client) {
  let total = 0;
  for (const v of client.vehicles || []) {
    total += summarizeQuoteItems(v.quote_items || []).gran_total;
  }
  return total;
}

function renderKpis() {
  const totalClients = allClients.length;
  const particulares = allClients.filter((c) => c.tipo === 'particular').length;
  const flotillas = allClients.filter((c) => c.tipo === 'flotilla').length;
  const publicCount = allClients.filter((c) => c.origen === 'publico').length;

  let vehiclesCount = 0;
  let activeOrders = 0;
  let totalOrders = 0;
  let grandQuoted = 0;

  for (const c of allClients) {
    for (const v of c.vehicles || []) {
      vehiclesCount += 1;
      const orders = v.service_orders || [];
      totalOrders += orders.length;
      if (orders.length > 0) {
        activeOrders += orders.filter((o) => o.estatus !== 'entregado').length;
      } else if (v.estatus !== 'entregado') {
        activeOrders += 1;
      }
      grandQuoted += summarizeQuoteItems(v.quote_items || []).gran_total;
    }
  }

  kpiClients.textContent = String(totalClients);
  kpiClientsBreakdown.textContent = `${particulares} particulares · ${flotillas} flotillas`;
  kpiVehicles.textContent = String(vehiclesCount);
  kpiVehiclesActive.textContent = `${totalOrders} órdenes (${activeOrders} activas)`;
  kpiPublic.textContent = String(publicCount);
  kpiQuoted.textContent = formatMXN(grandQuoted, false);
}

function getFilteredClients() {
  const q = adminSearch.value.trim().toLowerCase();
  const tipo = filterTipo.value;
  const origen = filterOrigen.value;

  return allClients.filter((c) => {
    if (tipo !== 'todos' && c.tipo !== tipo) return false;
    if (origen !== 'todos' && c.origen !== origen) return false;
    if (!q) return true;

    const vehicleText = (c.vehicles || [])
      .map((v) => {
        const orderText = (v.service_orders || [])
          .map(
            (o) =>
              `${o.folio_orden || ''} ${o.placas_servicio || ''} ${o.tecnico_responsable || ''}`
          )
          .join(' ');
        return `${v.placas || ''} ${v.vin || ''} ${v.marca || ''} ${v.modelo || ''} ${orderText}`;
      })
      .join(' ');

    const haystack = [
      c.folio,
      c.nombre_o_razon_social,
      c.contacto_responsable,
      c.telefono,
      c.correo,
      c.rfc,
      vehicleText,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

function renderDirectory() {
  const list = getFilteredClients();
  directoryCount.textContent = `Mostrando ${list.length} de ${allClients.length} expediente${allClients.length === 1 ? '' : 's'}`;

  if (list.length === 0) {
    directoryTbody.innerHTML = '';
    directoryTableWrap.hidden = true;
    directoryEmpty.hidden = false;
    return;
  }

  directoryTableWrap.hidden = false;
  directoryEmpty.hidden = true;

  directoryTbody.innerHTML = list
    .map((c) => {
      const vehicles = c.vehicles || [];
      const orderCount = vehicles.reduce(
        (acc, v) => acc + (v.service_orders ? v.service_orders.length : 0),
        0
      );
      const platesPreview = vehicles
        .slice(0, 3)
        .map((v) => v.placas)
        .join(', ');
      const extraCount = vehicles.length > 3 ? ` +${vehicles.length - 3}` : '';
      const totalQuoted = getClientQuotedTotal(c);

      return `
        <tr>
          <td>
            <strong class="cell-main tabular">${escapeHtml(c.folio)}</strong>
            <span class="cell-sub tabular">${escapeHtml(formatDateTime(c.created_at))}</span>
          </td>
          <td>
            <strong class="cell-main">${escapeHtml(c.nombre_o_razon_social)}</strong>
            ${c.contacto_responsable ? `<span class="cell-sub">Resp.: ${escapeHtml(c.contacto_responsable)}</span>` : ''}
          </td>
          <td>
            <div style="display:flex; gap:0.35rem; flex-wrap:wrap;">
              <span class="badge ${c.tipo === 'flotilla' ? 'badge-dark' : ''}">${escapeHtml(CLIENT_TYPE_LABELS[c.tipo] || c.tipo)}</span>
              <span class="badge ${c.origen === 'publico' ? 'badge-info' : ''}">${escapeHtml(CLIENT_ORIGIN_LABELS[c.origen] || c.origen)}</span>
            </div>
          </td>
          <td>
            <span class="cell-main tabular">${escapeHtml(formatPhoneDisplay(c.telefono))}</span>
            <span class="cell-sub">${escapeHtml(c.correo || 'Sin correo')}</span>
          </td>
          <td>
            <strong class="cell-main tabular">${vehicles.length} unidad${vehicles.length === 1 ? '' : 'es'} · ${orderCount} OT</strong>
            <span class="cell-sub">${escapeHtml(platesPreview ? `${platesPreview}${extraCount}` : 'Sin vehículos aún')}</span>
          </td>
          <td class="col-right tabular">
            <strong>${escapeHtml(formatMXN(totalQuoted, false))}</strong>
          </td>
          <td class="col-right">
            <div class="row-actions">
              <button type="button" class="btn btn-primary btn-sm btn-open-dossier" data-id="${escapeHtml(c.id)}">Expediente</button>
              <button type="button" class="btn btn-secondary btn-sm btn-edit-client" data-id="${escapeHtml(c.id)}">Editar</button>
              <button type="button" class="btn btn-danger-outline btn-sm btn-delete-client" data-id="${escapeHtml(c.id)}">Eliminar</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  directoryTbody.querySelectorAll('.btn-open-dossier').forEach((btn) => {
    btn.addEventListener('click', () => openClientDossier(btn.dataset.id));
  });

  directoryTbody.querySelectorAll('.btn-edit-client').forEach((btn) => {
    btn.addEventListener('click', () => {
      const client = allClients.find((c) => c.id === btn.dataset.id);
      if (!client) return;
      openClientFormModal({
        supabase,
        existingClient: client,
        openModal,
        closeModal,
        showToast,
        onSaved: () => loadAllClients(),
      });
    });
  });

  directoryTbody.querySelectorAll('.btn-delete-client').forEach((btn) => {
    btn.addEventListener('click', () => {
      const client = allClients.find((c) => c.id === btn.dataset.id);
      if (client) promptDeleteClientCompletely(client);
    });
  });
}

// ==================== Borrado completo ARCO (Storage primero -> BD) ====================

function collectClientStoragePaths(client) {
  const paths = [];
  for (const p of client.handover_persons || []) {
    if (p.id_front_path) paths.push(p.id_front_path);
    if (p.id_back_path) paths.push(p.id_back_path);
  }
  for (const v of client.vehicles || []) {
    for (const att of v.vehicle_attachments || []) {
      if (att.storage_path) paths.push(att.storage_path);
    }
  }
  return [...new Set(paths)];
}

function promptDeleteClientCompletely(client) {
  const paths = collectClientStoragePaths(client);
  const vCount = (client.vehicles || []).length;
  openConfirm(
    `Eliminar expediente ${client.folio} (Cancelación ARCO)`,
    `Se eliminarán primero ${paths.length} archivo(s) privados en Storage (identificaciones, evidencias y comprobantes) y después el cliente "${client.nombre_o_razon_social}" junto con ${vCount} vehículo(s), sus órdenes de trabajo y cotizaciones. Esta acción es irreversible.`,
    async () => {
      await removePrivateObjects(supabase, paths);
      const { error } = await supabase.from('clients').delete().eq('id', client.id);
      if (error) throw error;
      showToast(`Expediente ${client.folio} y sus archivos privados eliminados.`, 'success');
      if (activeClientId === client.id) closeClientDossier();
      await loadAllClients();
    }
  );
}

// ==================== Vista Expediente Multi-Vehículo ====================

async function openClientDossier(clientId, preferredVehicleId = null, preferredOrderId = null) {
  const client = allClients.find((c) => c.id === clientId);
  if (!client) return;
  activeClientId = client.id;
  directoryView.hidden = true;
  dossierView.hidden = false;
  await renderClientDossier(client, preferredVehicleId, preferredOrderId);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closeClientDossier() {
  activeClientId = null;
  activeVehicleId = null;
  activeServiceOrderId = null;
  dossierView.hidden = true;
  directoryView.hidden = false;
  dossierContent.innerHTML = '';
}

async function renderClientDossier(client, preferredVehicleId = null, preferredOrderId = null) {
  const persons = [...(client.handover_persons || [])].sort((a, b) =>
    (b.fecha_entrega_recepcion || b.created_at || '').localeCompare(
      a.fecha_entrega_recepcion || a.created_at || ''
    )
  );
  const vehicles = [...(client.vehicles || [])].sort((a, b) =>
    (b.created_at || '').localeCompare(a.created_at || '')
  );

  if (preferredVehicleId && vehicles.some((v) => v.id === preferredVehicleId)) {
    activeVehicleId = preferredVehicleId;
  } else if (!vehicles.some((v) => v.id === activeVehicleId)) {
    activeVehicleId = vehicles[0]?.id || null;
  }

  const activeVehicle = vehicles.find((v) => v.id === activeVehicleId) || null;
  const activeOrders = activeVehicle ? activeVehicle.service_orders || [] : [];

  if (preferredOrderId && activeOrders.some((o) => o.id === preferredOrderId)) {
    activeServiceOrderId = preferredOrderId;
  } else if (!activeOrders.some((o) => o.id === activeServiceOrderId)) {
    const sorted = [...activeOrders].sort((a, b) =>
      (b.fecha_ingreso || b.created_at || '').localeCompare(a.fecha_ingreso || a.created_at || '')
    );
    activeServiceOrderId = sorted[0]?.id || null;
  }

  let idUrlsMap = new Map();
  const idPaths = persons.flatMap((p) => [p.id_front_path, p.id_back_path]).filter(Boolean);
  if (idPaths.length > 0) {
    try {
      idUrlsMap = await createSignedUrlsMap(supabase, idPaths);
    } catch (err) {
      console.warn('Error firmando identificaciones:', err);
    }
  }

  dossierContent.innerHTML = `
    <div class="dossier-header">
      <div class="dossier-title-group">
        <div>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-back-directory" style="padding-left:0;">← Volver al directorio</button>
        </div>
        <div class="dossier-title-row">
          <span class="badge badge-dark tabular">${escapeHtml(client.folio)}</span>
          <h2>${escapeHtml(client.nombre_o_razon_social)}</h2>
          <span class="badge">${escapeHtml(CLIENT_TYPE_LABELS[client.tipo] || client.tipo)}</span>
          <span class="badge ${client.origen === 'publico' ? 'badge-info' : ''}">${escapeHtml(CLIENT_ORIGIN_LABELS[client.origen] || client.origen)}</span>
          <span class="badge ${client.acepta_terminos ? 'badge-success' : 'badge-warn'}">
            ${client.acepta_terminos ? 'Términos aceptados' : 'Términos pendientes'}
          </span>
        </div>
      </div>

      <div class="panel-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-dossier-edit-client">Editar cliente</button>
        <button type="button" class="btn btn-danger-outline btn-sm" id="btn-dossier-delete-client">Eliminar expediente</button>
      </div>
    </div>

    <div class="info-grid" style="margin-bottom: 1.25rem;">
      <div class="info-tile">
        <span>Teléfono / WhatsApp</span>
        <strong class="tabular">${escapeHtml(formatPhoneDisplay(client.telefono))}</strong>
      </div>
      <div class="info-tile">
        <span>Correo electrónico</span>
        <strong>${escapeHtml(client.correo || 'No proporcionado')}</strong>
      </div>
      <div class="info-tile">
        <span>RFC</span>
        <strong class="tabular">${escapeHtml(client.rfc || 'No proporcionado')}</strong>
      </div>
      ${
        client.contacto_responsable
          ? `<div class="info-tile"><span>Contacto responsable</span><strong>${escapeHtml(client.contacto_responsable)}</strong></div>`
          : ''
      }
      <div class="info-tile">
        <span>Domicilio</span>
        <strong>${escapeHtml(client.domicilio || 'No proporcionado')}</strong>
      </div>
      <div class="info-tile">
        <span>Aceptación de términos</span>
        <strong class="tabular">${client.terminos_aceptados_at ? escapeHtml(formatDateTime(client.terminos_aceptados_at)) : 'Sin fecha'}</strong>
      </div>
      ${
        client.notas
          ? `<div class="info-tile" style="grid-column: 1 / -1;"><span>Notas internas</span><strong>${escapeHtml(client.notas)}</strong></div>`
          : ''
      }
    </div>

    <!-- Sección Personas que entregan y/o reciben -->
    <div class="vehicle-section-card">
      <div class="subsection-header">
        <div>
          <h3>Personas que entregan y/o reciben (Identificación privada)</h3>
          <span class="cell-sub">Imágenes resguardadas en semma-private visibles únicamente con URL firmada temporal (15 min).</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-add-person">+ Agregar persona</button>
      </div>

      ${
        persons.length > 0
          ? `
        <div class="cards-grid">
          ${persons
            .map((p) => {
              const frontUrl = idUrlsMap.get(p.id_front_path) || '';
              const backUrl = idUrlsMap.get(p.id_back_path) || '';
              return `
              <article class="person-card">
                <div class="person-card-top">
                  <div>
                    <strong>${escapeHtml(p.nombre_completo)}</strong>
                    <div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-top:0.25rem;">
                      <span class="badge badge-dark">${escapeHtml(HANDOVER_ROLE_LABELS[p.rol] || p.rol)}</span>
                      ${p.es_mismo_cliente ? '<span class="badge">Mismo titular</span>' : ''}
                    </div>
                  </div>
                  <div class="row-actions">
                    <button type="button" class="btn btn-secondary btn-sm btn-edit-person" data-id="${escapeHtml(p.id)}">Editar</button>
                    <button type="button" class="btn btn-danger-outline btn-sm btn-del-person" data-id="${escapeHtml(p.id)}">Borrar</button>
                  </div>
                </div>
                <span class="cell-sub tabular">
                  <strong>Fecha entrega/recepción:</strong> ${escapeHtml(formatDateTime(p.fecha_entrega_recepcion || p.created_at))}
                </span>
                <span class="cell-sub">
                  Términos: ${p.acepta_terminos ? `Aceptados (${escapeHtml(formatDateTime(p.terminos_aceptados_at))})` : 'Pendiente'}
                </span>
                <div class="person-thumbs">
                  <button type="button" class="thumb-btn btn-view-id" data-path="${escapeHtml(p.id_front_path)}" data-title="Anverso ID — ${escapeHtml(p.nombre_completo)}">
                    ${frontUrl ? `<img src="${escapeHtml(frontUrl)}" alt="Anverso identificación" loading="lazy">` : '<span style="color:#fff;padding:1rem;font-size:0.75rem;">Ver anverso</span>'}
                    <span class="thumb-caption">Anverso (ampliar)</span>
                  </button>
                  <button type="button" class="thumb-btn btn-view-id" data-path="${escapeHtml(p.id_back_path)}" data-title="Reverso ID — ${escapeHtml(p.nombre_completo)}">
                    ${backUrl ? `<img src="${escapeHtml(backUrl)}" alt="Reverso identificación" loading="lazy">` : '<span style="color:#fff;padding:1rem;font-size:0.75rem;">Ver reverso</span>'}
                    <span class="thumb-caption">Reverso (ampliar)</span>
                  </button>
                </div>
              </article>
            `;
            })
            .join('')}
        </div>
      `
          : `
        <div class="empty-state">
          <h4>Sin personas de entrega/recepción registradas</h4>
          <p>Agrega una persona con fotografía de identificación oficial (anverso y reverso).</p>
        </div>
      `
      }
    </div>

    <!-- Sección Multi-Vehículo y Órdenes de Trabajo -->
    <div style="margin-top: 1.25rem;">
      <div class="subsection-header">
        <div>
          <h3>Vehículos registrados (${vehicles.length})</h3>
          <span class="cell-sub">Selecciona un vehículo para ver su historial o agregar un nuevo servicio sin volver a capturar VIN, marca, modelo ni año.</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-add-vehicle">+ Registrar nuevo vehículo</button>
      </div>

      ${
        vehicles.length > 0
          ? `
        <div class="vehicle-tabs" role="tablist">
          ${vehicles
            .map((v) => {
              const otCount = (v.service_orders || []).length;
              return `
              <button type="button" class="vehicle-tab ${v.id === activeVehicleId ? 'active' : ''}" data-vehicle-id="${escapeHtml(v.id)}" role="tab" aria-selected="${v.id === activeVehicleId}">
                <span class="tabular">${escapeHtml(v.placas)}</span>
                ${v.marca || v.modelo ? `<span style="opacity:0.8; font-weight:500;">· ${escapeHtml([v.marca, v.modelo].filter(Boolean).join(' '))}</span>` : ''}
                <span class="badge ${v.id === activeVehicleId ? '' : 'badge-dark'}" style="padding:0.1rem 0.4rem;">${otCount} OT</span>
              </button>
            `;
            })
            .join('')}
        </div>
        <div id="active-vehicle-workspace"></div>
      `
          : `
        <div class="empty-state">
          <h4>Este expediente aún no tiene vehículos</h4>
          <p>Haz clic en "+ Registrar nuevo vehículo" para dar de alta la unidad y abrir su primera Orden de Trabajo.</p>
        </div>
      `
      }
    </div>
  `;

  // Listeners del encabezado del expediente
  dossierContent.querySelector('#btn-back-directory').addEventListener('click', closeClientDossier);

  dossierContent.querySelector('#btn-dossier-edit-client').addEventListener('click', () => {
    openClientFormModal({
      supabase,
      existingClient: client,
      openModal,
      closeModal,
      showToast,
      onSaved: () => loadAllClients(),
    });
  });

  dossierContent.querySelector('#btn-dossier-delete-client').addEventListener('click', () => {
    promptDeleteClientCompletely(client);
  });

  // Listeners de personas
  dossierContent.querySelector('#btn-add-person').addEventListener('click', () => {
    openHandoverPersonModal({
      supabase,
      client,
      openModal,
      closeModal,
      showToast,
      onSaved: () => loadAllClients(),
    });
  });

  dossierContent.querySelectorAll('.btn-edit-person').forEach((btn) => {
    btn.addEventListener('click', () => {
      const person = persons.find((p) => p.id === btn.dataset.id);
      if (!person) return;
      openHandoverPersonModal({
        supabase,
        client,
        existingPerson: person,
        openModal,
        closeModal,
        showToast,
        onSaved: () => loadAllClients(),
      });
    });
  });

  dossierContent.querySelectorAll('.btn-del-person').forEach((btn) => {
    btn.addEventListener('click', () => {
      const person = persons.find((p) => p.id === btn.dataset.id);
      if (!person) return;
      openConfirm(
        'Eliminar persona e identificación oficial',
        `Se eliminarán de Storage privado las fotos de anverso y reverso de "${person.nombre_completo}" y su registro en la base de datos.`,
        async () => {
          await removePrivateObjects(supabase, [person.id_front_path, person.id_back_path]);
          const { error } = await supabase.from('handover_persons').delete().eq('id', person.id);
          if (error) throw error;
          showToast('Persona e imágenes de identificación eliminadas.', 'success');
          await loadAllClients();
        }
      );
    });
  });

  dossierContent.querySelectorAll('.btn-view-id').forEach((btn) => {
    btn.addEventListener('click', () => {
      openLightbox(btn.dataset.path, btn.dataset.title || 'Identificación oficial');
    });
  });

  // Listeners de vehículos
  dossierContent.querySelector('#btn-add-vehicle').addEventListener('click', () => {
    openAddVehicleModal({
      supabase,
      client,
      handoverPersons: persons,
      openModal,
      closeModal,
      showToast,
      onSaved: async (newVehicleId, newOrderId) => {
        activeVehicleId = newVehicleId;
        activeServiceOrderId = newOrderId;
        await loadAllClients();
      },
    });
  });

  dossierContent.querySelectorAll('.vehicle-tab').forEach((tab) => {
    tab.addEventListener('click', async () => {
      activeVehicleId = tab.dataset.vehicleId;
      activeServiceOrderId = null;
      await renderClientDossier(client, activeVehicleId, null);
    });
  });

  const workspaceEl = dossierContent.querySelector('#active-vehicle-workspace');
  if (activeVehicle && workspaceEl) {
    await renderVehicleWorkspace({
      container: workspaceEl,
      supabase,
      client,
      vehicle: activeVehicle,
      activeServiceOrderId,
      handoverPersons: persons,
      openModal,
      closeModal,
      openConfirm,
      openLightbox,
      openPrintDocument,
      showToast,
      onSelectServiceOrder: async (orderId) => {
        activeServiceOrderId = orderId;
        await renderClientDossier(client, activeVehicle.id, orderId);
      },
      onReloadClient: async (nextVehId, nextOrderId = null) => {
        activeVehicleId = nextVehId;
        activeServiceOrderId = nextOrderId;
        await loadAllClients();
      },
    });
  }
}

// ==================== Inicialización ====================

async function initAdmin() {
  initThemeSwitcher({
    selectEl: document.getElementById('theme-select'),
    logoEl: document.querySelector('.brand-logo'),
  });

  if (!isSupabaseConfigured) {
    showLoginScreen(
      'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en el archivo .env.'
    );
    return;
  }

  supabase = getAdminSupabase();

  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      closeModal(closeBtn.dataset.closeModal);
      return;
    }
    if (e.target.classList.contains('modal-backdrop') && e.target.id) {
      closeModal(e.target.id);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop:not([hidden])').forEach((m) => closeModal(m.id));
    }
  });

  btnConfirmAction.addEventListener('click', async () => {
    if (!pendingConfirmFn) return;
    btnConfirmAction.disabled = true;
    btnConfirmAction.textContent = 'Procesando...';
    try {
      await pendingConfirmFn();
      closeModal('confirm-modal');
    } catch (err) {
      showToast(err.message || 'No se pudo completar la acción.', 'error');
      btnConfirmAction.disabled = false;
      btnConfirmAction.textContent = 'Confirmar';
    }
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginAlert.hidden = true;
    const email = loginEmail.value.trim();
    const password = loginPassword.value;
    if (!email || !password) {
      loginAlert.textContent = 'Ingresa tu correo y contraseña de administrador.';
      loginAlert.hidden = false;
      return;
    }

    btnLoginSubmit.disabled = true;
    loginSpinner.hidden = false;
    loginBtnLabel.textContent = 'Verificando acceso...';

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        throw new Error('Credenciales incorrectas o cuenta no autorizada.');
      }
      loginPassword.value = '';
      await verifyAdminAndEnter(data.session);
    } catch (err) {
      loginAlert.textContent = err.message || 'No se pudo iniciar sesión.';
      loginAlert.hidden = false;
    } finally {
      btnLoginSubmit.disabled = false;
      loginSpinner.hidden = true;
      loginBtnLabel.textContent = 'Iniciar sesión';
    }
  });

  btnLogout.addEventListener('click', async () => {
    await supabase.auth.signOut();
    showLoginScreen();
    showToast('Sesión cerrada correctamente.', 'info');
  });

  adminSearch.addEventListener('input', renderDirectory);
  filterTipo.addEventListener('change', renderDirectory);
  filterOrigen.addEventListener('change', renderDirectory);

  document.getElementById('btn-new-particular').addEventListener('click', () => {
    openClientFormModal({
      supabase,
      tipo: 'particular',
      openModal,
      closeModal,
      showToast,
      onSaved: async (newId) => {
        await loadAllClients();
        if (newId) openClientDossier(newId);
      },
    });
  });

  document.getElementById('btn-new-flotilla').addEventListener('click', () => {
    openClientFormModal({
      supabase,
      tipo: 'flotilla',
      openModal,
      closeModal,
      showToast,
      onSaved: async (newId) => {
        await loadAllClients();
        if (newId) openClientDossier(newId);
      },
    });
  });

  document.getElementById('btn-refresh-all').addEventListener('click', loadAllClients);

  document.getElementById('btn-export-csv').addEventListener('click', () => {
    if (allClients.length === 0) {
      showToast('No hay expedientes para exportar.', 'info');
      return;
    }
    const csv = buildSafeCsvString(allClients);
    const stamp = new Date().toISOString().slice(0, 10);
    const activeClient = activeClientId
      ? allClients.find((c) => c.id === activeClientId)
      : null;
    const filename = activeClient
      ? `${buildDocumentFilename('respaldo_csv', activeClient.folio)}.csv`
      : `Respaldo_Clientes_${stamp}.csv`;
    triggerFileDownload(csv, filename, 'text/csv;charset=utf-8');
    showToast(`CSV exportado (${filename}).`, 'success');
  });

  document.getElementById('btn-export-json').addEventListener('click', () => {
    if (allClients.length === 0) {
      showToast('No hay expedientes para exportar.', 'info');
      return;
    }
    const payload = {
      exported_at: new Date().toISOString(),
      taller: 'SEMMA Servicio Automotriz',
      nota_privacidad:
        'Respaldo tabular seguro: excluye imágenes binarias, rutas de identificaciones y URLs firmadas.',
      clientes: buildSafeBackupDataset(allClients),
    };
    const stamp = new Date().toISOString().slice(0, 10);
    const activeClient = activeClientId
      ? allClients.find((c) => c.id === activeClientId)
      : null;
    const filename = activeClient
      ? `${buildDocumentFilename('respaldo_json', activeClient.folio)}.json`
      : `Respaldo_Clientes_${stamp}.json`;
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      filename,
      'application/json;charset=utf-8'
    );
    showToast(`JSON exportado (${filename}).`, 'success');
  });

  printAnnexToggle.addEventListener('change', renderActivePrintPreview);
  printPricesToggle.addEventListener('change', renderActivePrintPreview);
  btnExecutePrint.addEventListener('click', () => {
    const previousTitle = document.title;
    if (activePrintContext?.suggestedFilename) {
      document.title = activePrintContext.suggestedFilename;
    }
    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
    setTimeout(restoreTitle, 1500);
  });

  const { data } = await supabase.auth.getSession();
  if (data?.session) {
    await verifyAdminAndEnter(data.session);
  } else {
    showLoginScreen();
  }
}

initAdmin();
