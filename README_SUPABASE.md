# SEMMA Servicio Automotriz — Guía de Configuración y Despliegue con Supabase

Sistema web en producción/desarrollo para **SEMMA Servicio Automotriz (Servicio Mecánico Martínez)** — *Francisco de Quevedo 1392, Col. La Madrid, C.P. 25050, Saltillo, Coahuila* (Tel./WhatsApp: `812.323.8270`).

## Arquitectura

- **Parte Pública (`/`)**: Portal móvil-primero sin contraseña para registro de clientes particulares y persona que entrega/recibe el vehículo con captura y compresión automática de anverso y reverso de identificación oficial. Envía `multipart/form-data` exclusivamente a la Edge Function `submit-public-registration`, recibiendo únicamente `{ folio, created_at }`.
- **Panel Administrativo (`/admin/`)**: Protegido con **Supabase Auth** (`signInWithPassword`) y verificación de pertenencia a `public.admin_users` vía `public.is_admin()`. Gestiona clientes particulares y flotillas, expedientes multi-vehículo, cotizaciones multi-concepto con trigger de IVA 16% en servidor, evidencias fotográficas y comprobantes (imagen/PDF) en bucket privado con URLs firmadas temporales (15 min), respaldo CSV/JSON seguro y vistas imprimibles monocromáticas de **Carta Responsiva** y **Cotización**.

---

## 1. Proyecto en Supabase y Migración Inicial

> Si ya aplicaste la migración en el proyecto **SEMMA** (`ofjopvpfegwqlnyvsgqb`), puedes saltar al paso 2.

Para replicar o crear desde cero en otro proyecto de Supabase:

1. Crea un nuevo proyecto en [Supabase Dashboard](https://supabase.com/dashboard).
2. Ve a **SQL Editor** → **New query**.
3. Copia y ejecuta el contenido completo de [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql).
   - Crea la secuencia `semma_folio_seq` y la función `generate_semma_folio()` (`REG-0001`, `REG-0002`, ...).
   - Crea las tablas `admin_users`, `clients`, `handover_persons`, `vehicles`, `quote_items` (con trigger exacto de Subtotal/IVA/Gran Total) y `vehicle_attachments`.
   - Activa **Row Level Security (RLS)** en todas las tablas y revoca permisos del rol `anon`.
   - Crea el bucket privado `semma-private` (`public = false`) y políticas `storage.objects` exclusivas para administradores.

---

## 2. Crear el Usuario Administrador y Deshabilitar Registros Públicos (OBLIGATORIO)

Para impedir que terceros creen cuentas en Supabase Auth:

1. En Supabase Dashboard ve a **Authentication** → **Providers** → **Email** (o **Authentication** → **Sign In / Up**).
2. **Deshabilita** la opción **Allow new users to sign up** ("Confirmar desactivación de registros públicos").
3. Ve a **Authentication** → **Users** → **Add user** → **Create new user**:
   - Captura el correo y contraseña segura del administrador de SEMMA.
   - Marca **Auto Confirm User** para poder iniciar sesión de inmediato.
4. Copia el **User UID** (`uuid`) generado para el administrador.
5. En **SQL Editor**, inserta ese usuario en `public.admin_users`:

```sql
INSERT INTO public.admin_users (user_id, email)
VALUES ('REEMPLAZA-CON-EL-UUID-DEL-ADMIN', 'admin@semma.mx')
ON CONFLICT (user_id) DO NOTHING;
```

6. Verifica que el usuario quedó registrado:

```sql
SELECT * FROM public.admin_users;
```

---

## 3. Desplegar la Edge Function `submit-public-registration` y Configurar CORS

La Edge Function procesa el formulario público usando `SUPABASE_SERVICE_ROLE_KEY` únicamente en el servidor (inyectada automáticamente por Supabase), aplica validaciones de campos/archivos y rollback automático si falla cualquier paso.

> En el proyecto **SEMMA** (`ofjopvpfegwqlnyvsgqb`) la función ya fue desplegada como `submit-public-registration` con `--no-verify-jwt`.

Si necesitas volver a desplegarla desde tu máquina con Supabase CLI:

```bash
# 1. Iniciar sesión y enlazar proyecto
supabase login
supabase link --project-ref ofjopvpfegwqlnyvsgqb

# 2. Desplegar la Edge Function (permite envío desde el portal público sin JWT de usuario)
supabase functions deploy submit-public-registration --no-verify-jwt

# 3. Restringir CORS al dominio real de producción (recomendado al salir a producción)
#    Para múltiples orígenes sepáralos con coma:
supabase secrets set ALLOWED_ORIGIN="https://tu-dominio-semma.vercel.app,http://localhost:5173"
```

> **Nota sobre `ALLOWED_ORIGIN`**: Si no defines el secreto `ALLOWED_ORIGIN`, la función responde con `Access-Control-Allow-Origin: *` para facilitar pruebas locales. **Antes de operar en producción**, configura `ALLOWED_ORIGIN` con el dominio exacto donde alojes el frontend.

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

3. Instala dependencias y ejecuta en local:

```bash
npm install
npm run dev
```

- Portal Público: `http://localhost:5173/`
- Panel Administrativo: `http://localhost:5173/admin/`

4. Ejecutar pruebas y compilación de producción:

```bash
npm test
npm run build
```

---

## 5. Despliegue Manual en Netlify (subiendo archivos sin Git)

El proyecto ya incluye `public/_redirects`, `public/_headers` y `netlify.toml`, y Vite compila la versión lista para subir dentro de la carpeta **`dist/`**.

### Pasos para desplegar manualmente en Netlify:

1. Asegúrate de tener tu archivo `.env` local con las llaves **públicas** de Supabase (`VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`, nunca `service_role`).
2. Genera la carpeta lista para producción:

```bash
npm run build
```

3. Entra a [app.netlify.com](https://app.netlify.com) e inicia sesión.
4. Ve a **Sites** → **Add new site** → **Deploy manually** (o arrastra la carpeta directamente en la zona de carga).
5. **Arrastra y suelta únicamente la carpeta `dist/`** (NO subas `node_modules/`, `.env` ni `supabase/`).
6. Netlify publicará tu sitio (por ejemplo `https://semma-taller.netlify.app`):
   - **Portal público:** `https://tu-sitio.netlify.app/`
   - **Panel administrativo:** `https://tu-sitio.netlify.app/admin/`
7. *(Recomendado al salir a producción)* Restringe CORS en Supabase:
   - En **Supabase Dashboard → Edge Functions → Secrets**, crea o edita `ALLOWED_ORIGIN` con tu dominio de Netlify (ej. `https://tu-sitio.netlify.app`).
   - En **Authentication → URL Configuration**, establece **Site URL** con `https://tu-sitio.netlify.app`.

### Cómo actualizar después de hacer cambios
Cada vez que modifiques algo en el proyecto, ejecuta nuevamente `npm run build` y arrastra la carpeta `dist/` actualizada en la pestaña **Deploys** de tu sitio en Netlify.

> Si en el futuro conectas el repositorio por Git (Vercel/Netlify/Cloudflare Pages), configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en las variables de entorno de la plataforma con build command `npm run build` y publish directory `dist`.

---

## 6. Checklist Manual de Verificación de Seguridad

- [ ] Probar el Portal Público (`/`): enviar cliente particular + persona que entrega/recibe con anverso y reverso comprimidos → confirmar recepción únicamente de `{ folio, created_at }` y limpieza inmediata del formulario.
- [ ] Verificar acceso `anon`: intentar `GET /rest/v1/clients` con la llave pública sin sesión → debe ser rechazado (401/403). Intentar descargar una ruta de `semma-private` sin URL firmada → debe ser rechazado.
- [ ] Verificar cuenta no-admin en `/admin/`: si existe un usuario en `auth.users` que NO esté en `public.admin_users`, el panel cierra sesión automáticamente y muestra "Acceso denegado".
- [ ] Verificar flujo admin: alta de Particular y Flotilla, múltiples vehículos, cotización con conceptos `Más IVA (16%)` y `Ya incluye IVA`, subida de evidencias y comprobantes PDF/imagen, visualización con URL firmada y eliminación verificando que desaparezcan tanto de `storage.objects` como de la BD.
- [ ] Probar impresión PDF de **Carta Responsiva** (con y sin hoja anexa de identificación oficial, garantía 90 días naturales) y **Cotización** (leyenda CFDI) en fondo blanco monocromático.
