-- ============================================================================
-- SEMMA Servicio Automotriz (Servicio Mecánico Martínez)
-- Migración 001: Esquema inicial, triggers, RLS estricto y Storage privado
-- ============================================================================
-- Idempotente: puede ejecutarse de forma segura en un proyecto nuevo o repetirse.
-- Reglas de seguridad:
--   * RLS activado en todas las tablas de public.
--   * Rol anon SIN permisos SELECT/INSERT/UPDATE/DELETE directos.
--   * Acceso administrativo restringido exclusivamente a usuarios en public.admin_users.
--   * Bucket semma-private (public = false) accesible solo por administradores o
--     service_role desde Edge Functions.
-- ============================================================================

-- 1. Secuencia y generador de folio consecutivo (REG-0001, REG-0002, ...)
CREATE SEQUENCE IF NOT EXISTS public.semma_folio_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_semma_folio()
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RETURN 'REG-' || LPAD(nextval('public.semma_folio_seq')::text, 4, '0');
END;
$$;

-- Helper genérico para updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 2. Tabla de administradores y helper public.is_admin()
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- SECURITY DEFINER para consultar public.admin_users sin recursión de RLS.
-- Valida siempre auth.uid() dentro del cuerpo y se revoca a PUBLIC/anon.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.generate_semma_folio() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.generate_semma_folio() FROM anon;
GRANT EXECUTE ON FUNCTION public.generate_semma_folio() TO authenticated, service_role;

REVOKE ALL ON SEQUENCE public.semma_folio_seq FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.semma_folio_seq FROM anon;
GRANT USAGE, SELECT ON SEQUENCE public.semma_folio_seq TO authenticated, service_role;

-- 3. Tabla public.clients (Particulares y Flotillas)
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  folio text UNIQUE NOT NULL DEFAULT public.generate_semma_folio(),
  tipo text NOT NULL CHECK (tipo IN ('particular', 'flotilla')),
  nombre_o_razon_social text NOT NULL,
  contacto_responsable text,
  telefono text NOT NULL,
  correo text,
  rfc text,
  domicilio text,
  acepta_terminos boolean NOT NULL DEFAULT false,
  terminos_aceptados_at timestamptz,
  origen text NOT NULL CHECK (origen IN ('publico', 'admin')) DEFAULT 'admin',
  notas text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.normalize_client_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.nombre_o_razon_social := BTRIM(NEW.nombre_o_razon_social);
  NEW.telefono := BTRIM(NEW.telefono);
  NEW.correo := NULLIF(LOWER(BTRIM(COALESCE(NEW.correo, ''))), '');
  NEW.rfc := NULLIF(UPPER(BTRIM(COALESCE(NEW.rfc, ''))), '');
  NEW.contacto_responsable := NULLIF(BTRIM(COALESCE(NEW.contacto_responsable, '')), '');
  NEW.domicilio := NULLIF(BTRIM(COALESCE(NEW.domicilio, '')), '');
  IF NEW.acepta_terminos AND NEW.terminos_aceptados_at IS NULL THEN
    NEW.terminos_aceptados_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_clients_normalize ON public.clients;
CREATE TRIGGER trg_clients_normalize
  BEFORE INSERT OR UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.normalize_client_fields();

DROP TRIGGER IF EXISTS trg_clients_updated_at ON public.clients;
CREATE TRIGGER trg_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Tabla public.handover_persons (Personas que entregan y/o reciben)
CREATE TABLE IF NOT EXISTS public.handover_persons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  vehicle_id uuid,
  rol text NOT NULL CHECK (rol IN ('entrega', 'recibe', 'ambos')),
  es_mismo_cliente boolean NOT NULL DEFAULT false,
  nombre_completo text NOT NULL,
  id_front_path text NOT NULL,
  id_back_path text NOT NULL,
  acepta_terminos boolean NOT NULL DEFAULT false,
  terminos_aceptados_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Tabla public.vehicles (Relación 1 a muchos con clients)
CREATE TABLE IF NOT EXISTS public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  placas text NOT NULL,
  kilometraje integer CHECK (kilometraje >= 0),
  detalles_esteticos text,
  nivel_combustible text CHECK (nivel_combustible IN ('Reserva (E)', '1/4', '1/2', '3/4', 'Lleno (F)')),
  nombre_recibe_listo text,
  recibe_person_id uuid REFERENCES public.handover_persons(id) ON DELETE SET NULL,
  -- Campos complementarios para Carta Responsiva / NOM-174
  marca text,
  modelo text,
  anio integer CHECK (anio IS NULL OR (anio >= 1950 AND anio <= 2035)),
  color text,
  vin text,
  falla_reportada text,
  estatus text NOT NULL DEFAULT 'en_revision'
    CHECK (estatus IN ('en_recepcion', 'en_revision', 'autorizado', 'en_reparacion', 'listo_para_entrega', 'entregado')),
  vigencia_cotizacion_dias integer NOT NULL DEFAULT 15 CHECK (vigencia_cotizacion_dias >= 1),
  fecha_ingreso timestamptz NOT NULL DEFAULT now(),
  fecha_salida timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- FK opcional de handover_persons.vehicle_id -> vehicles.id (idempotente)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'handover_persons_vehicle_id_fkey'
      AND conrelid = 'public.handover_persons'::regclass
  ) THEN
    ALTER TABLE public.handover_persons
      ADD CONSTRAINT handover_persons_vehicle_id_fkey
      FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id) ON DELETE SET NULL;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.normalize_vehicle_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.placas := UPPER(BTRIM(NEW.placas));
  NEW.vin := NULLIF(UPPER(BTRIM(COALESCE(NEW.vin, ''))), '');
  NEW.marca := NULLIF(BTRIM(COALESCE(NEW.marca, '')), '');
  NEW.modelo := NULLIF(BTRIM(COALESCE(NEW.modelo, '')), '');
  NEW.color := NULLIF(BTRIM(COALESCE(NEW.color, '')), '');
  NEW.nombre_recibe_listo := NULLIF(BTRIM(COALESCE(NEW.nombre_recibe_listo, '')), '');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vehicles_normalize ON public.vehicles;
CREATE TRIGGER trg_vehicles_normalize
  BEFORE INSERT OR UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.normalize_vehicle_fields();

DROP TRIGGER IF EXISTS trg_vehicles_updated_at ON public.vehicles;
CREATE TRIGGER trg_vehicles_updated_at
  BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Tabla public.quote_items (Cotización multi-concepto)
CREATE TABLE IF NOT EXISTS public.quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  categoria text NOT NULL DEFAULT 'refaccion' CHECK (categoria IN ('refaccion', 'mano_obra', 'otro')),
  descripcion text NOT NULL,
  costo numeric(12,2) NOT NULL CHECK (costo >= 0),
  incluye_iva boolean NOT NULL DEFAULT false,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  iva numeric(12,2) NOT NULL DEFAULT 0,
  gran_total numeric(12,2) NOT NULL DEFAULT 0,
  orden integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Trigger de cálculo exacto de Subtotal, IVA (16%) y Gran Total a 2 decimales
CREATE OR REPLACE FUNCTION public.compute_quote_item_totals()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.descripcion := BTRIM(NEW.descripcion);
  NEW.costo := ROUND(GREATEST(COALESCE(NEW.costo, 0), 0)::numeric, 2);

  IF NEW.incluye_iva THEN
    NEW.gran_total := NEW.costo;
    NEW.subtotal := ROUND(NEW.gran_total / 1.16, 2);
    NEW.iva := ROUND(NEW.gran_total - NEW.subtotal, 2);
  ELSE
    NEW.subtotal := NEW.costo;
    NEW.iva := ROUND(NEW.subtotal * 0.16, 2);
    NEW.gran_total := ROUND(NEW.subtotal + NEW.iva, 2);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_quote_items_compute_totals ON public.quote_items;
CREATE TRIGGER trg_quote_items_compute_totals
  BEFORE INSERT OR UPDATE ON public.quote_items
  FOR EACH ROW EXECUTE FUNCTION public.compute_quote_item_totals();

-- 7. Tabla public.vehicle_attachments (Evidencias fotográficas y comprobantes/recibos)
CREATE TABLE IF NOT EXISTS public.vehicle_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  tipo_adjunto text NOT NULL CHECK (tipo_adjunto IN ('evidencia_fotografica', 'recibo_refaccion')),
  storage_path text NOT NULL,
  nombre_original text NOT NULL,
  mime_type text NOT NULL,
  tamano_bytes integer CHECK (tamano_bytes IS NULL OR tamano_bytes >= 0),
  etiqueta text,
  proveedor text,
  monto_referencia numeric(12,2) CHECK (monto_referencia IS NULL OR monto_referencia >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Índices
CREATE INDEX IF NOT EXISTS idx_clients_folio ON public.clients (folio);
CREATE INDEX IF NOT EXISTS idx_clients_tipo ON public.clients (tipo);
CREATE INDEX IF NOT EXISTS idx_clients_telefono ON public.clients (telefono);
CREATE INDEX IF NOT EXISTS idx_clients_created_at ON public.clients (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_handover_persons_client_id ON public.handover_persons (client_id);
CREATE INDEX IF NOT EXISTS idx_handover_persons_vehicle_id ON public.handover_persons (vehicle_id);

CREATE INDEX IF NOT EXISTS idx_vehicles_client_id ON public.vehicles (client_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_placas ON public.vehicles (placas);
CREATE INDEX IF NOT EXISTS idx_vehicles_recibe_person_id ON public.vehicles (recibe_person_id);

CREATE INDEX IF NOT EXISTS idx_quote_items_vehicle_id ON public.quote_items (vehicle_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_attachments_vehicle_id ON public.vehicle_attachments (vehicle_id);

-- 9. Permisos y Row Level Security (RLS)
-- Revocar acceso directo del rol anon en todas las tablas
REVOKE ALL ON TABLE public.admin_users FROM anon;
REVOKE ALL ON TABLE public.clients FROM anon;
REVOKE ALL ON TABLE public.handover_persons FROM anon;
REVOKE ALL ON TABLE public.vehicles FROM anon;
REVOKE ALL ON TABLE public.quote_items FROM anon;
REVOKE ALL ON TABLE public.vehicle_attachments FROM anon;

-- Permitir al rol authenticated pasar por evaluación RLS (solo admins autorizados)
GRANT SELECT ON TABLE public.admin_users TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clients TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.handover_persons TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vehicles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.quote_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vehicle_attachments TO authenticated;

-- Permitir a service_role (Edge Functions en servidor) operar sobre las tablas
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_users TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.clients TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.handover_persons TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vehicles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.quote_items TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vehicle_attachments TO service_role;

-- Activar RLS en todas las tablas
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handover_persons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quote_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_attachments ENABLE ROW LEVEL SECURITY;

-- Políticas de public.admin_users (solo lectura por administradores)
DROP POLICY IF EXISTS "admin_users_admin_select" ON public.admin_users;
CREATE POLICY "admin_users_admin_select"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

-- Políticas de public.clients
DROP POLICY IF EXISTS "clients_admin_all" ON public.clients;
CREATE POLICY "clients_admin_all"
  ON public.clients
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- Políticas de public.handover_persons
DROP POLICY IF EXISTS "handover_persons_admin_all" ON public.handover_persons;
CREATE POLICY "handover_persons_admin_all"
  ON public.handover_persons
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- Políticas de public.vehicles
DROP POLICY IF EXISTS "vehicles_admin_all" ON public.vehicles;
CREATE POLICY "vehicles_admin_all"
  ON public.vehicles
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- Políticas de public.quote_items
DROP POLICY IF EXISTS "quote_items_admin_all" ON public.quote_items;
CREATE POLICY "quote_items_admin_all"
  ON public.quote_items
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- Políticas de public.vehicle_attachments
DROP POLICY IF EXISTS "vehicle_attachments_admin_all" ON public.vehicle_attachments;
CREATE POLICY "vehicle_attachments_admin_all"
  ON public.vehicle_attachments
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- 10. Bucket privado de Supabase Storage y políticas de storage.objects
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'semma-private',
  'semma-private',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "semma_private_admin_select" ON storage.objects;
CREATE POLICY "semma_private_admin_select"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'semma-private' AND (SELECT public.is_admin()));

DROP POLICY IF EXISTS "semma_private_admin_insert" ON storage.objects;
CREATE POLICY "semma_private_admin_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'semma-private' AND (SELECT public.is_admin()));

DROP POLICY IF EXISTS "semma_private_admin_update" ON storage.objects;
CREATE POLICY "semma_private_admin_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'semma-private' AND (SELECT public.is_admin()))
  WITH CHECK (bucket_id = 'semma-private' AND (SELECT public.is_admin()));

DROP POLICY IF EXISTS "semma_private_admin_delete" ON storage.objects;
CREATE POLICY "semma_private_admin_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'semma-private' AND (SELECT public.is_admin()));
