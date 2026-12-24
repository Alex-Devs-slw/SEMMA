# Objetivo
Modifica y evoluciona el prototipo web del taller **SEMMA Servicio Automotriz (Servicio Mecánico Martínez)**, ubicado en Francisco de Quevedo 1392 Col. La Madrid Saltillo, Coahuila (Tel./WhatsApp: `812.323.8270`), migrando toda la persistencia, autenticación y manejo de archivos a **Supabase** (PostgreSQL, Auth, Storage privado, Row Level Security y Edge Functions).

Primero inspecciona todos los archivos existentes en el proyecto (`index.html`, `app.js`, hojas CSS, imágenes como `logo_editado.jpeg`, y plantillas o documentos legales si existen) para conservar la identidad visual y reutilizar lo útil antes de realizar cambios. Si conviene estructurar el frontend con Vite + JS/TS (o mantener HTML/ESM limpio sin framework pesado), elige la opción más simple, mantenible y compatible con el proyecto actual usando `@supabase/supabase-js` v2.

El sistema consta de **dos partes estrictamente separadas**:
1. **Parte Pública** (sin contraseña, móvil primero, para registro en mostrador o desde el celular del cliente).
2. **Panel Administrativo** (protegido con **Supabase Auth** para uso exclusivo del administrador de SEMMA).

---

# Arquitectura y Seguridad en Supabase (Obligatorio)

### Reglas de seguridad no negociables
- **Nunca** incluyas la llave `service_role` en el frontend. El cliente web solo usará `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (o su equivalente en config de entorno) mediante `.env` y documentando `.env.example`.
- **Nunca** uses `localStorage` ni buckets públicos para guardar datos de clientes, fotos de identificaciones (INE/licencia/pasaporte), evidencias o comprobantes.
- **Row Level Security (RLS) activado en todas las tablas** y acceso denegado por defecto para usuarios `anon`.
- Los usuarios anónimos (`anon`) **nunca** deben poder leer (`SELECT`), listar, editar (`UPDATE`) ni borrar (`DELETE`) clientes, vehículos, cotizaciones ni archivos en Storage.
- **Solo administradores verificados** (registrados en una tabla `public.admin_users` vinculada a `auth.users`) pueden consultar, crear, editar y eliminar datos o generar URLs firmadas para ver archivos privados.

### 1. Esquema de base de datos (`supabase/migrations/001_initial_schema.sql`)
Genera un archivo SQL completo, idempotente y comentado que cree:

1. **Secuencia para folio consecutivo**:
   - `CREATE SEQUENCE IF NOT EXISTS public.semma_folio_seq START 1;`
   - Función `public.generate_semma_folio()` que devuelva formato `REG-0001`, `REG-0002`, etc.

2. **Tabla `public.admin_users`** y helper `public.is_admin()`:
   - `user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
   - `email text`
   - `created_at timestamptz DEFAULT now()`
   - Función `public.is_admin()` (`SECURITY DEFINER`, `SET search_path = public`) que devuelva `true` únicamente si `auth.uid()` existe en `public.admin_users`.

3. **Tabla `public.clients`** (particulares y flotillas):
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `folio text UNIQUE NOT NULL DEFAULT public.generate_semma_folio()`
   - `tipo text NOT NULL CHECK (tipo IN ('particular', 'flotilla'))`
   - `nombre_o_razon_social text NOT NULL`
   - `contacto_responsable text` (opcional; útil para flotillas)
   - `telefono text NOT NULL`
   - `correo text` (obligatorio en formulario público; opcional si el admin da de alta flotilla sin correo)
   - `rfc text` (opcional, normalizado en mayúsculas)
   - `acepta_terminos boolean NOT NULL DEFAULT false`
   - `terminos_aceptados_at timestamptz`
   - `origen text NOT NULL CHECK (origen IN ('publico', 'admin')) DEFAULT 'admin'`
   - `notas text`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - `updated_at timestamptz NOT NULL DEFAULT now()` (con trigger automático)

4. **Tabla `public.handover_persons`** (personas que entregan y/o reciben):
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE`
   - `vehicle_id uuid` (FK opcional hacia `public.vehicles(id) ON DELETE SET NULL`, si aplica a una unidad específica)
   - `rol text NOT NULL CHECK (rol IN ('entrega', 'recibe', 'ambos'))`
   - `es_mismo_cliente boolean NOT NULL DEFAULT false`
   - `nombre_completo text NOT NULL`
   - `id_front_path text NOT NULL` (ruta privada en Storage)
   - `id_back_path text NOT NULL` (ruta privada en Storage)
   - `acepta_terminos boolean NOT NULL DEFAULT false`
   - `terminos_aceptados_at timestamptz`
   - `created_at timestamptz NOT NULL DEFAULT now()`

5. **Tabla `public.vehicles`** (relación 1 a muchos con `clients`, mismos campos para particulares y flotillas):
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE`
   - `placas text NOT NULL` (normalizado en mayúsculas)
   - `kilometraje integer CHECK (kilometraje >= 0)`
   - `detalles_esteticos text`
   - `nivel_combustible text CHECK (nivel_combustible IN ('Reserva (E)', '1/4', '1/2', '3/4', 'Lleno (F)'))`
   - `nombre_recibe_listo text` (nombre capturado o seleccionado de `handover_persons`)
   - `recibe_person_id uuid REFERENCES public.handover_persons(id) ON DELETE SET NULL`
   - *(Campos opcionales para Carta Responsiva / NOM-174)*: `marca text`, `modelo text`, `anio integer`, `color text`, `vin text`, `falla_reportada text`, `estatus text DEFAULT 'en_revision'`, `vigencia_cotizacion_dias integer DEFAULT 15`, `fecha_ingreso timestamptz DEFAULT now()`, `fecha_salida timestamptz`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - `updated_at timestamptz NOT NULL DEFAULT now()` (con trigger)

6. **Tabla `public.quote_items`** (cotización multi-concepto):
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE`
   - `categoria text NOT NULL DEFAULT 'refaccion' CHECK (categoria IN ('refaccion', 'mano_obra', 'otro'))`
   - `descripcion text NOT NULL`
   - `costo numeric(12,2) NOT NULL CHECK (costo >= 0)`
   - `incluye_iva boolean NOT NULL DEFAULT false` (por defecto `false` = "Más IVA 16%")
   - `subtotal numeric(12,2) NOT NULL`
   - `iva numeric(12,2) NOT NULL`
   - `gran_total numeric(12,2) NOT NULL`
   - `orden integer NOT NULL DEFAULT 0`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - **Trigger BEFORE INSERT OR UPDATE** en `quote_items` que calcule y garantice consistencia exacta a 2 decimales en servidor:
     - Si `incluye_iva = false`: `subtotal = round(costo, 2)`, `iva = round(subtotal * 0.16, 2)`, `gran_total = subtotal + iva`.
     - Si `incluye_iva = true`: `gran_total = round(costo, 2)`, `subtotal = round(gran_total / 1.16, 2)`, `iva = gran_total - subtotal`.

7. **Tabla `public.vehicle_attachments`** (evidencias fotográficas y comprobantes/recibos de refacciones):
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE`
   - `tipo_adjunto text NOT NULL CHECK (tipo_adjunto IN ('evidencia_fotografica', 'recibo_refaccion'))`
   - `storage_path text NOT NULL`
   - `nombre_original text NOT NULL`
   - `mime_type text NOT NULL`
   - `tamano_bytes integer`
   - `etiqueta text` (pie de foto o descripción del comprobante)
   - `proveedor text` (opcional, útil para recibos de refacciones)
   - `monto_referencia numeric(12,2)` (opcional, para recibos)
   - `created_at timestamptz NOT NULL DEFAULT now()`

8. **Índices y políticas RLS**:
   - Índices en `clients(folio)`, `clients(tipo)`, `clients(telefono)`, `vehicles(client_id)`, `vehicles(placas)`, `handover_persons(client_id)`, `quote_items(vehicle_id)`, `vehicle_attachments(vehicle_id)`.
   - En todas las tablas anteriores: `ENABLE ROW LEVEL SECURITY`.
   - Políticas `FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())`.
   - Ninguna política `SELECT/UPDATE/DELETE` para `anon`.

### 2. Supabase Storage Privado
Crea un único bucket privado llamado `semma-private` (`public = false`) en la migración SQL (o documenta su creación exacta con políticas sobre `storage.objects`), con prefijos ordenados por UUID:
- `identificaciones/<client_id>/<person_id>/anverso-<uuid>.(jpg|jpeg|png|webp)`
- `identificaciones/<client_id>/<person_id>/reverso-<uuid>.(jpg|jpeg|png|webp)`
- `evidencias/<vehicle_id>/<uuid>.(jpg|jpeg|png|webp)`
- `comprobantes/<vehicle_id>/<uuid>.(jpg|jpeg|png|webp|pdf)`

Políticas en `storage.objects` para `bucket_id = 'semma-private'`:
- `authenticated`: permitir `SELECT`, `INSERT`, `UPDATE`, `DELETE` únicamente cuando `public.is_admin()` sea `true`.
- `anon`: sin permisos de lectura, listado, actualización ni borrado (la carga pública pasa por la Edge Function).
- En el panel administrativo, muestra imágenes y PDFs siempre mediante **URLs firmadas temporales** (`createSignedUrl(path, 900)` / 15 min) con renovación bajo demanda al abrir/ampliar o imprimir.

### 3. Supabase Edge Function para el Registro Público (`supabase/functions/submit-public-registration/index.ts`)
Implementa una Edge Function (Deno / TypeScript) con CORS configurado (usando `ALLOWED_ORIGIN` por variable de entorno o `*` solo durante pruebas locales documentadas) que procese `multipart/form-data`:
- Valida campos obligatorios del cliente: nombre, teléfono (10 dígitos México), correo válido, RFC opcional (formato básico persona física/moral en mayúsculas), `acepta_terminos === true`.
- Valida campos de la persona que entrega y/o recibe: nombre, rol (`entrega | recibe | ambos`), `acepta_terminos === true`, e **imagen obligatoria de anverso y reverso** (`image/jpeg`, `image/png`, `image/webp`; límite p. ej. 5 MB por archivo tras compresión en cliente).
- Usa `SUPABASE_SERVICE_ROLE_KEY` (inyectada automáticamente en el entorno de la Edge Function, nunca en el cliente) para:
  1. Insertar en `clients` (`origen = 'publico'`, generando el folio con `semma_folio_seq` y guardando `terminos_aceptados_at` con la hora del servidor).
  2. Subir anverso y reverso al bucket privado `semma-private` bajo `identificaciones/<client_id>/<person_id>/...`.
  3. Insertar en `handover_persons` con las rutas privadas de Storage y marca de tiempo del servidor.
  4. **Rollback/limpieza**: si falla cualquier paso posterior, eliminar archivos subidos y el registro `clients` para no dejar datos huérfanos.
- Devuelve únicamente JSON mínimo: `{ "folio": "REG-0001", "created_at": "..." }` (HTTP 201). Nunca devuelve rutas privadas de Storage ni datos de otros registros.
- Añade un `honeypot` anti-spam opcional en el formulario y validaciones de tasa/tamaño básicas.

*(Incluye una nota en `README_SUPABASE.md` con instrucciones exactas para desplegar la Edge Function con `supabase functions deploy submit-public-registration`.)*

---

# Parte 1: Portal Público (Sin Contraseña)

Diseña una pantalla pública clara, profesional y responsiva (optimizada para celular y tablet en mostrador), con enlace discreto hacia `/admin` (login).

### 1.1 Datos del Cliente Particular
- **Nombre completo** (obligatorio)
- **Teléfono / WhatsApp** (obligatorio, validar 10 dígitos)
- **Correo electrónico** (obligatorio, validar formato)
- **RFC** (opcional; mayúsculas, validar formato básico 12–13 caracteres si se llena)
- **Aceptación de términos y condiciones de SEMMA** (checkbox obligatorio con enlace/modal legible que muestre la Carta Responsiva, Política de Servicio y Aviso de Privacidad actualizado).

### 1.2 Persona que Entrega y/o Recibe el Vehículo
- Casilla rápida: *"¿Es la misma persona que el cliente titular?"* (al marcarla, precarga su nombre y permite editar si hace falta).
- **Nombre completo** de quien entrega y/o recibe (obligatorio)
- **Rol**: `Entrega vehículo` / `Recibe vehículo` / `Entrega y recibe`
- **Fotografía del anverso de identificación oficial vigente** (INE / Licencia / Pasaporte) — obligatoria; permitir **cámara (`capture="environment"`) o archivo**, vista previa, reemplazo y **compresión automática en cliente** (máx. ~1600 px, JPEG/WebP calidad ~0.82) antes de enviar.
- **Fotografía del reverso de la misma identificación oficial vigente** — obligatoria, con la misma UX y compresión.
- **Aceptación de términos y condiciones de SEMMA** (checkbox obligatorio independiente).

### 1.3 Actualización importante de Términos y Aviso de Privacidad
Actualiza el texto del modal de Términos y Aviso de Privacidad (referencia: LFPDPPP vigente 2025, plazos ARCO 20+15 días hábiles, autoridad supervisora Secretaría Anticorrupción y Buen Gobierno) para que **indique de forma explícita y transparente** que SEMMA recaba y resguarda fotografías de anverso y reverso de la identificación oficial únicamente para acreditar identidad, vincular la entrega/recepción del vehículo e integrar la Carta Responsiva bajo acceso restringido exclusivo del administrador (en lugar de textos previos que indicaban que no se almacenaban imágenes de identificación).

### 1.4 Confirmación tras envío
- Mostrar pantalla de éxito con el **folio único** devuelto por la Edge Function (`REG-XXXX`), fecha/hora y botón para iniciar un nuevo registro.
- Limpiar el estado local del formulario y liberar `URL.createObjectURL` de las vistas previas para que el siguiente cliente en mostrador no vea datos ni fotos anteriores.

---

# Parte 2: Panel Administrativo (Protegido con Supabase Auth)

### 2.1 Inicio de sesión y protección de ruta
- Pantalla de login con **Correo y Contraseña** conectada a `supabase.auth.signInWithPassword`.
- Sin botón de registro público ("Sign Up") en la UI; el administrador se crea manualmente en Supabase Dashboard y se registra en `public.admin_users`.
- Verificar sesión + `public.is_admin()` al cargar; si no es admin, cerrar sesión y mostrar mensaje de acceso denegado.
- Incluir botón de **Cerrar sesión**.

### 2.2 Gestión de Clientes Particulares y Flotillas
- Listado con búsqueda y filtros por: nombre/razón social, folio, teléfono, placas, tipo (`Particular` / `Flotilla`) y origen (`Público` / `Manual`).
- Alta manual y edición para:
  - **Cliente Particular**: Nombre, Teléfono, Correo, RFC (opcional), estatus de términos/condiciones y notas.
  - **Flotilla**: Nombre de la empresa / razón social, contacto responsable, Teléfono, Correo, RFC (opcional) y notas.
- Gestión de **personas que entregan y/o reciben** dentro del expediente (ver las enviadas desde la parte pública mediante URLs firmadas, o agregar/editar/reemplazar manualmente con carga de fotos anverso y reverso al bucket privado).
- **Eliminación completa (derechos ARCO / Cancelación)**: al borrar un cliente, vehículo, persona o adjunto, **eliminar primero los objetos asociados en Storage** (`semma-private`) y luego el registro en PostgreSQL para no dejar fotos de INE ni documentos huérfanos.

### 2.3 Expediente Multi-Vehículo (1 a muchos)
- Cada **cliente particular** o **flotilla** puede registrar, consultar, editar y eliminar **múltiples vehículos** en su expediente.

### 2.4 Ficha del Vehículo (Mismos campos para Particular y Flotilla)
Tanto para vehículos de **clientes particulares** como para vehículos de **flotillas**:
- **Placas** (mayúsculas)
- **Kilometraje** (numérico, km)
- **Detalles estéticos** (textarea amplio para rayones, golpes, abolladuras, testigos, inventario)
- **Nivel de combustible** (`Reserva (E)`, `1/4`, `1/2`, `3/4`, `Lleno (F)`)
- **Nombre de quien recibe el vehículo listo** (selector con sugerencias de las personas registradas en ese expediente + opción de captura libre)
- *(Opcionales colapsables para compatibilidad con la Carta Responsiva/NOM-174)*: Marca, Modelo, Año, Color, VIN, Falla reportada, Estatus, Fecha ingreso/salida, Vigencia de cotización (15 días por defecto).

#### Cotización multi-concepto
- Tabla dinámica para agregar, editar y eliminar múltiples conceptos por vehículo:
  - `Categoría` (`Refacción`, `Mano de obra`, `Otro`)
  - `Descripción`
  - `Costo` (numérico en MXN)
  - Selector `"Más IVA (16%)"` (default) / `"Ya incluye IVA"`
  - Columnas automáticas **por cada concepto**: **Subtotal**, **IVA (16%)** y **Gran Total** (formato `$0.00 MXN`, `tabular-nums`; al guardar, el trigger de PostgreSQL persiste los valores exactos).
- **Resumen global** al pie de la cotización: `Subtotal General`, `IVA Total (16%)` y `Gran Total General`.

#### Evidencias fotográficas del vehículo
- Subida múltiple desde cámara o galería (`JPG/PNG/WebP`), compresión automática en cliente antes de subir a `semma-private/evidencias/...`.
- Cuadrícula de miniaturas cargadas mediante **URLs firmadas**, pie de foto editable, visor ampliado (lightbox) y botón eliminar (borra en Storage y BD).

#### Recibos y comprobantes de refacciones utilizadas
- Subida múltiple de **imágenes (`JPG/PNG/WebP`) y archivos `PDF`** hacia `semma-private/comprobantes/...`.
- Campos opcionales: etiqueta/concepto, proveedor y monto de referencia.
- Lista/tarjetas con botón para abrir/previsualizar o descargar vía **URL firmada** y botón para eliminar (borra en Storage y BD).

### 2.5 Respaldo tabular
- Exportación a **CSV/JSON** de clientes, vehículos y cotizaciones desde el panel administrativo (excluyendo imágenes binarias y URLs firmadas temporales para evitar exponer identificaciones en texto plano).

---

# Parte 3: Carta Responsiva y Cotización Imprimibles (PDF)

Incluye en cada vehículo del panel administrativo los botones **"Imprimir / PDF Carta Responsiva"** y **"Imprimir / PDF Cotización"**:
- Autocompletados en tiempo real desde Supabase con datos de **SEMMA Servicio Automotriz (Servicio Mecánico Martínez)**, teléfono `812.323.8270` y logotipo `logo_editado.jpeg` (si existe en el proyecto).
- **Estilo de impresión `@media print` en fondo blanco y paleta monocromática (negro y grises)** tamaño Carta, optimizado para ahorro de tóner.
- La **Carta Responsiva** incluye:
  - Folio (`REG-XXXX`), fechas/horas, datos del cliente o flotilla, vehículo (placas, km, nivel de combustible, detalles estéticos y complementarios).
  - Nombre/rol de quien entrega y de quien recibe el vehículo listo, marcas de tiempo de aceptación de términos y condiciones, y espacios de firma.
  - Garantía mínima corregida a **90 días naturales** (eliminar cualquier texto de ejemplo antiguo que diga 30 días).
  - Opción (toggle) para incluir una **hoja anexa imprimible de control interno** con el anverso y reverso de la identificación oficial cargados mediante URL firmada temporal (desmarcar si el cliente se lleva copia).
- La **Cotización** incluye:
  - Desglose línea por línea (`Descripción`, `Costo`, `Subtotal`, `IVA 16%`, `Gran Total`), resumen global, vigencia del presupuesto y la leyenda: *"Esta cotización no sustituye factura fiscal (CFDI)"*.

---

# UI/UX y Entregables

- Tipografías limpias (ej. `Space Grotesk` / `Oswald` para títulos e `Inter` para formularios y tablas con `tabular-nums` en importes).
- Estética sobria, responsiva y legible con alto contraste, indicadores de carga (al comprimir/subir fotos y firmar URLs), estados vacíos claros y confirmaciones antes de eliminar.
- Entregar además en el repositorio:
  1. `supabase/migrations/001_initial_schema.sql` (tablas, secuencia, trigger de IVA/totales, helper `is_admin()`, RLS y configuración del bucket privado `semma-private` + políticas de `storage.objects`).
  2. `supabase/functions/submit-public-registration/index.ts` (Edge Function segura para el registro público y subida privada de identificaciones).
  3. `.env.example` con las variables requeridas (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, etc.).
  4. `README_SUPABASE.md` con guía paso a paso para:
     - Crear el proyecto en Supabase y ejecutar `001_initial_schema.sql`.
     - Crear el usuario administrador en Supabase Auth, **deshabilitar registros públicos (Sign-ups)** e insertar su `user_id` en `public.admin_users`.
     - Desplegar la Edge Function `submit-public-registration` y configurar `ALLOWED_ORIGIN`.
     - Configurar variables de entorno locales y para despliegue (Vercel/Netlify/Cloudflare Pages).

---

# Verificación antes de finalizar

1. Confirma que no exista ninguna referencia a `service_role` en el código cliente ni contraseñas hardcodeadas.
2. Verifica sintaxis y compilación/build limpio sin errores de consola.
3. Confirma con pruebas (unitarias o de flujo simulado + checklist manual para Supabase real) que:
   - El formulario público envía cliente particular + persona que entrega/recibe (anverso y reverso comprimidos) a la Edge Function y solo recibe `{ folio, created_at }`.
   - Un usuario `anon` no puede consultar tablas ni descargar objetos de `semma-private`.
   - El administrador autenticado (y en `admin_users`) puede dar de alta particulares y flotillas con múltiples vehículos, usar la cotización con desglose de Subtotal, IVA 16% y Gran Total por cada concepto (tanto `Más IVA` como `Ya incluye IVA`), subir evidencias y comprobantes PDF/imagen, visualizarlos por URL firmada y borrarlos sin dejar archivos huérfanos en Storage.
   - Las vistas imprimibles de **Carta Responsiva** y **Cotización** salen en fondo blanco monocromático, con el logotipo, 90 días naturales de garantía y la nota CFDI.

Al terminar, entrégame un resumen de los archivos creados/modificados y los pasos exactos que debo ejecutar en mi consola de Supabase para ponerlo en marcha.