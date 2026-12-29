-- ============================================================================
-- SEMMA Servicio Automotriz (Servicio Mecánico Martínez)
-- Migración 002: Servicios recurrentes y Órdenes de Trabajo (OT-XXXX) por vehículo
-- ============================================================================
-- Permite registrar múltiples servicios sobre un vehículo ya dado de alta
-- (conservando marca, modelo, año, color y VIN sin recaptura), guardando por cada
-- servicio los datos variables (placas, kilometraje, nivel de combustible, detalles
-- estéticos, persona que entrega/recibe, técnico responsable, cotización y adjuntos).
-- ============================================================================

-- 1. Secuencia y generador de folio consecutivo de Orden de Trabajo (OT-0001, OT-0002, ...)
CREATE SEQUENCE IF NOT EXISTS public.semma_work_order_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_work_order_folio()
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RETURN 'OT-' || LPAD(nextval('public.semma_work_order_seq')::text, 4, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.generate_work_order_folio() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.generate_work_order_folio() FROM anon;
GRANT EXECUTE ON FUNCTION public.generate_work_order_folio() TO authenticated, service_role;

REVOKE ALL ON SEQUENCE public.semma_work_order_seq FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.semma_work_order_seq FROM anon;
GRANT USAGE, SELECT ON SEQUENCE public.semma_work_order_seq TO authenticated, service_role;

-- 2. Tabla public.service_orders (1 vehículo -> muchos servicios / órdenes de trabajo)
CREATE TABLE IF NOT EXISTS public.service_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  folio_orden text UNIQUE NOT NULL DEFAULT public.generate_work_order_folio(),
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  -- Datos variables en cada ingreso/servicio
  placas_servicio text NOT NULL,
  kilometraje integer CHECK (kilometraje >= 0),
  nivel_combustible text CHECK (nivel_combustible IN ('Reserva (E)', '1/4', '1/2', '3/4', 'Lleno (F)')),
  detalles_esteticos text,
  entrega_person_id uuid REFERENCES public.handover_persons(id) ON DELETE SET NULL,
  nombre_entrega text,
  recibe_person_id uuid REFERENCES public.handover_persons(id) ON DELETE SET NULL,
  nombre_recibe_listo text,
  -- Control de taller y técnico responsable
  tecnico_responsable text,
  tipo_servicio text NOT NULL DEFAULT 'correctivo'
    CHECK (tipo_servicio IN ('preventivo', 'correctivo', 'diagnostico', 'garantia', 'otro')),
  falla_reportada text,
  diagnostico_tecnico text,
  notas_internas text,
  estatus text NOT NULL DEFAULT 'en_revision'
    CHECK (estatus IN ('en_recepcion', 'en_revision', 'autorizado', 'en_reparacion', 'listo_para_entrega', 'entregado')),
  vigencia_cotizacion_dias integer NOT NULL DEFAULT 15 CHECK (vigencia_cotizacion_dias >= 1),
  fecha_ingreso timestamptz NOT NULL DEFAULT now(),
  fecha_entrega_estimada timestamptz,
  fecha_salida timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.normalize_service_order_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.placas_servicio := UPPER(BTRIM(NEW.placas_servicio));
  NEW.nombre_entrega := NULLIF(BTRIM(COALESCE(NEW.nombre_entrega, '')), '');
  NEW.nombre_recibe_listo := NULLIF(BTRIM(COALESCE(NEW.nombre_recibe_listo, '')), '');
  NEW.tecnico_responsable := NULLIF(BTRIM(COALESCE(NEW.tecnico_responsable, '')), '');
  NEW.detalles_esteticos := NULLIF(BTRIM(COALESCE(NEW.detalles_esteticos, '')), '');
  NEW.falla_reportada := NULLIF(BTRIM(COALESCE(NEW.falla_reportada, '')), '');
  NEW.diagnostico_tecnico := NULLIF(BTRIM(COALESCE(NEW.diagnostico_tecnico, '')), '');
  NEW.notas_internas := NULLIF(BTRIM(COALESCE(NEW.notas_internas, '')), '');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_service_orders_normalize ON public.service_orders;
CREATE TRIGGER trg_service_orders_normalize
  BEFORE INSERT OR UPDATE ON public.service_orders
  FOR EACH ROW EXECUTE FUNCTION public.normalize_service_order_fields();

DROP TRIGGER IF EXISTS trg_service_orders_updated_at ON public.service_orders;
CREATE TRIGGER trg_service_orders_updated_at
  BEFORE UPDATE ON public.service_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Vincular quote_items y vehicle_attachments opcionalmente a una orden de trabajo
ALTER TABLE public.quote_items
  ADD COLUMN IF NOT EXISTS service_order_id uuid REFERENCES public.service_orders(id) ON DELETE CASCADE;

ALTER TABLE public.vehicle_attachments
  ADD COLUMN IF NOT EXISTS service_order_id uuid REFERENCES public.service_orders(id) ON DELETE CASCADE;

-- 4. Backfill idempotente: crear orden inicial para vehículos existentes sin servicios
DO $$
DECLARE
  v_row record;
  v_order_id uuid;
BEGIN
  FOR v_row IN
    SELECT v.*
    FROM public.vehicles v
    WHERE NOT EXISTS (
      SELECT 1 FROM public.service_orders so WHERE so.vehicle_id = v.id
    )
  LOOP
    INSERT INTO public.service_orders (
      vehicle_id,
      client_id,
      placas_servicio,
      kilometraje,
      nivel_combustible,
      detalles_esteticos,
      recibe_person_id,
      nombre_recibe_listo,
      falla_reportada,
      estatus,
      vigencia_cotizacion_dias,
      fecha_ingreso,
      fecha_salida
    )
    VALUES (
      v_row.id,
      v_row.client_id,
      v_row.placas,
      v_row.kilometraje,
      v_row.nivel_combustible,
      v_row.detalles_esteticos,
      v_row.recibe_person_id,
      v_row.nombre_recibe_listo,
      v_row.falla_reportada,
      v_row.estatus,
      COALESCE(v_row.vigencia_cotizacion_dias, 15),
      COALESCE(v_row.fecha_ingreso, v_row.created_at, now()),
      v_row.fecha_salida
    )
    RETURNING id INTO v_order_id;

    UPDATE public.quote_items
      SET service_order_id = v_order_id
      WHERE vehicle_id = v_row.id AND service_order_id IS NULL;

    UPDATE public.vehicle_attachments
      SET service_order_id = v_order_id
      WHERE vehicle_id = v_row.id AND service_order_id IS NULL;
  END LOOP;
END;
$$;

-- 5. Índices
CREATE INDEX IF NOT EXISTS idx_service_orders_vehicle_id ON public.service_orders (vehicle_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_client_id ON public.service_orders (client_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_folio_orden ON public.service_orders (folio_orden);
CREATE INDEX IF NOT EXISTS idx_service_orders_placas ON public.service_orders (placas_servicio);
CREATE INDEX IF NOT EXISTS idx_service_orders_entrega_person_id ON public.service_orders (entrega_person_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_recibe_person_id ON public.service_orders (recibe_person_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_fecha_ingreso ON public.service_orders (fecha_ingreso DESC);

CREATE INDEX IF NOT EXISTS idx_quote_items_service_order_id ON public.quote_items (service_order_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_attachments_service_order_id ON public.vehicle_attachments (service_order_id);

-- 6. Permisos y RLS estricto
REVOKE ALL ON TABLE public.service_orders FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.service_orders TO authenticated, service_role;

ALTER TABLE public.service_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_orders_admin_all" ON public.service_orders;
CREATE POLICY "service_orders_admin_all"
  ON public.service_orders
  FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));
