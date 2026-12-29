# SEMMA Servicio Automotriz — Guía de Configuración y Despliegue con Supabase

Sistema web en producción/desarrollo para **SEMMA Servicio Automotriz (Servicio Mecánico Martínez)** — *Francisco de Quevedo 1392, Col. La Madrid, C.P. 25050, Saltillo, Coahuila* (Tel./WhatsApp: `812.323.8270`).

## Arquitectura

- **Parte Pública (`/`)**: Portal móvil-primero sin contraseña para registro de clientes particulares y persona que entrega/recibe el vehículo (con fecha de entrega/recepción y captura/compresión automática de anverso y reverso de identificación oficial). Envía `multipart/form-data` exclusivamente a la Edge Function `submit-public-registration`, recibiendo únicamente `{ folio, created_at }`.
- **Panel Administrativo (`/admin/`)**: Protegido con **Supabase Auth** (`signInWithPassword`) y verificación de pertenencia a `public.admin_users` vía `public.is_admin()`. Gestiona clientes particulares (`C-A-001`) y flotillas (`F-A-001`), expedientes multi-vehículo con validación de VIN de 17 caracteres + consulta REPUVE, historial de servicios / Órdenes de Trabajo (`OT-A-001`) con técnico responsable, cotizaciones multi-concepto con trigger de IVA 16% en servidor, evidencias fotográficas y comprobantes (imagen/PDF) en bucket privado con URLs firmadas temporales (15 min), respaldo CSV/JSON seguro y vistas imprimibles monocromáticas de **Orden de Trabajo**, **Carta Responsiva** y **Cotización**.

---

## 1. Proyecto en Supabase y Migraciones SQL

> Si ya aplicaste las migraciones en el proyecto **SEMMA** (`ofjopvpfegwqlnyvsgqb`), puedes saltar al paso 2.

Para replicar o crear desde cero en otro proyecto de Supabase, ejecuta en orden los scripts en `supabase/migrations/` desde **SQL Editor**:

1. `001_initial_schema.sql` — tablas base, RLS estricto, trigger de IVA 16%, permisos y bucket privado `semma-private`.
2. `002_service_orders.sql` — servicios recurrentes y Órdenes de Trabajo por vehículo con técnico responsable.
3. `003_vin_17_chars.sql` — restricción de VIN de 17 caracteres alfanuméricos.
4. `004_handover_date.sql` — fecha de entrega/recepción en `handover_persons`.
5. `005_folio_alphanumeric_series.sql` — folios alfanuméricos por serie A–Z sin `Ñ` (`C-A-001`, `F-A-001`, `OT-A-001`, cambiando de serie cada 999 registros).

---

## 2. Crear el Usuario Administrador y Deshabilitar Registros Públicos (OBLIGATORIO)

Para impedir que terceros creen cuentas en Supabase Auth:

1. En Supabase Dashboard ve a **Authentication** → **Providers** → **Email** (o **Authentication** → **Sign In / Up**).
2. **Deshabilita** la opción **Allow new users to sign up**.
3. Ve a **Authentication** → **Users** → **Add user** → **Create new user**:
   - Captura el correo y contraseña segura del administrador de SEMMA.
   - Marca **Auto Confirm User**.
4. Copia el **User UID** (`uuid`) generado para el administrador.
5. En **SQL Editor**, inserta ese usuario en `public.admin_users`:

```sql
INSERT INTO public.admin_users (user_id, email)
VALUES ('REEMPLAZA-CON-EL-UUID-DEL-ADMIN', 'admin@semma.mx')
ON CONFLICT (user_id) DO NOTHING;
```

---

## 3. Edge Function `submit-public-registration` y CORS

La Edge Function procesa el formulario público usando `SUPABASE_SERVICE_ROLE_KEY` únicamente en servidor (inyectada automáticamente por Supabase), aplica validaciones de campos/archivos y rollback automático si falla cualquier paso.

> En el proyecto **SEMMA** (`ofjopvpfegwqlnyvsgqb`) la función ya fue desplegada como `submit-public-registration` con `--no-verify-jwt`.

```bash
supabase login
supabase link --project-ref ofjopvpfegwqlnyvsgqb
supabase functions deploy submit-public-registration --no-verify-jwt
supabase secrets set ALLOWED_ORIGIN="https://tu-sitio.netlify.app,http://localhost:5173"
```

---

## 4. Variables de Entorno y Ejecución Local

1. Copia `.env.example` a `.env` (nunca subas `.env` a Git):

```bash
cp .env.example .env
```

2. Completa `.env` con las credenciales públicas de tu proyecto (**Project Settings → API**):

```env
VITE_SUPABASE_URL=https://ofjopvpfegwqlnyvsgqb.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

> **Regla de seguridad**: NUNCA coloques `service_role` ni `sb_secret_...` en `.env` del frontend ni en el código cliente.

3. Ejecución, pruebas y compilación local:

```bash
npm install
npm run dev
npm test
npm run build
```

---

## 5. Despliegue Automático desde GitHub a Netlify

El repositorio (`Alex-Devs-slw/SEMMA`) ya está listo para despliegue continuo en Netlify mediante [`netlify.toml`](netlify.toml) (`NODE_VERSION = "22"`, `npm run build` → `dist`), [`public/_redirects`](public/_redirects) y [`public/_headers`](public/_headers).

> **Seguridad:** `.env`, `node_modules/` y `dist/` están ignorados en `.gitignore` y **no se suben a GitHub**. Las 2 variables públicas se configuran directamente en Netlify.

### Pasos para conectar GitHub con Netlify:

1. Haz commit y push de tus cambios a la rama `main` de GitHub.
2. Entra a [app.netlify.com](https://app.netlify.com) → **Add new site** → **Import an existing project** → **Deploy with GitHub**.
3. Selecciona el repositorio **`Alex-Devs-slw/SEMMA`** (rama **`main`**).
   - Netlify detectará automáticamente desde `netlify.toml`:
     - **Build command:** `npm run build`
     - **Publish directory:** `dist`
     - **Node version:** `22`
4. Antes de pulsar **Deploy site** (o en **Site configuration → Environment variables**), agrega estas **2 variables de entorno**:
   - `VITE_SUPABASE_URL` = `https://ofjopvpfegwqlnyvsgqb.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `sb_publishable_...` *(tu llave pública de Supabase; **nunca** `service_role`)*
5. Pulsa **Deploy site**. A partir de ahí, cada `git push` a `main` recompilará y publicará automáticamente:
   - **Portal público:** `https://tu-sitio.netlify.app/`
   - **Panel administrativo:** `https://tu-sitio.netlify.app/admin/`
6. *(Recomendado tras el primer deploy)* Configura tu dominio de Netlify en Supabase:
   - En **Supabase Dashboard → Edge Functions → Secrets**, crea o actualiza **`ALLOWED_ORIGIN`** con `https://tu-sitio.netlify.app`.
   - En **Authentication → URL Configuration**, establece **Site URL** en `https://tu-sitio.netlify.app`.

---

## 6. Checklist Manual de Verificación de Seguridad

- [ ] Probar el Portal Público (`/`): enviar cliente particular + persona que entrega/recibe con anverso y reverso comprimidos → confirmar recepción únicamente de `{ folio, created_at }` (`C-A-XXX`) y limpieza inmediata del formulario.
- [ ] Verificar acceso `anon`: intentar `GET /rest/v1/clients` con la llave pública sin sesión → debe ser rechazado (401/403). Intentar descargar una ruta de `semma-private` sin URL firmada → debe ser rechazado.
- [ ] Verificar cuenta no-admin en `/admin/`: si existe un usuario en `auth.users` que NO esté en `public.admin_users`, el panel cierra sesión automáticamente y muestra "Acceso denegado".
- [ ] Verificar flujo admin: alta de Particular (`C-A-XXX`) y Flotilla (`F-A-XXX`), múltiples vehículos con VIN de 17 caracteres + consulta REPUVE, múltiples servicios / Órdenes de Trabajo (`OT-A-XXX`) con técnico responsable, cotización con `Más IVA (16%)` y `Ya incluye IVA`, subida y borrado sin huérfanos en Storage.
- [ ] Probar impresión PDF de **Orden de Trabajo**, **Carta Responsiva** y **Cotización** verificando nombres de archivo (`Orden_de_Trabajo_OT-A-001.pdf`, etc.), garantía de 90 días naturales y leyenda CFDI.
