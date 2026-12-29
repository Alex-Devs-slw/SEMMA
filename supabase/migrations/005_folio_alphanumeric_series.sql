-- ============================================================================
-- SEMMA Servicio Automotriz
-- Migración 005: Folios alfanuméricos por serie sin Ñ
--   * Clientes particulares: C-A-001 .. C-A-999, C-B-001 .. C-Z-999, C-AA-001 ...
--   * Flotillas:             F-A-001 .. F-A-999, F-B-001 .. F-Z-999, F-AA-001 ...
--   * Órdenes de trabajo:   OT-A-001 .. OT-A-999, OT-B-001 .. OT-Z-999, OT-AA-001 ...
-- ============================================================================

-- 1. Función pura de formateo (alfabeto A-Z de 26 letras omitiendo Ñ, 999 por serie)
CREATE OR REPLACE FUNCTION public.format_semma_folio(p_prefix text, p_seq_num bigint)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_alphabet CONSTANT text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  v_zero_based bigint;
  v_series_idx bigint;
  v_num_in_series integer;
  v_series_code text := '';
  v_rem integer;
BEGIN
  IF p_seq_num IS NULL OR p_seq_num < 1 THEN
    RAISE EXCEPTION 'El número de secuencia debe ser >= 1';
  END IF;

  v_zero_based := p_seq_num - 1;
  v_series_idx := v_zero_based / 999;
  v_num_in_series := (v_zero_based % 999) + 1;

  LOOP
    v_rem := (v_series_idx % 26)::integer;
    v_series_code := substr(v_alphabet, v_rem + 1, 1) || v_series_code;
    v_series_idx := (v_series_idx / 26) - 1;
    EXIT WHEN v_series_idx < 0;
  END LOOP;

  RETURN UPPER(BTRIM(p_prefix)) || '-' || v_series_code || '-' || LPAD(v_num_in_series::text, 3, '0');
END;
$$;

-- 2. Secuencias independientes para Particulares (C) y Flotillas (F)
CREATE SEQUENCE IF NOT EXISTS public.semma_client_particular_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.semma_client_flotilla_seq START 1;

REVOKE ALL ON SEQUENCE public.semma_client_particular_seq FROM PUBLIC, anon;
GRANT USAGE, SELECT ON SEQUENCE public.semma_client_particular_seq TO authenticated, service_role;

REVOKE ALL ON SEQUENCE public.semma_client_flotilla_seq FROM PUBLIC, anon;
GRANT USAGE, SELECT ON SEQUENCE public.semma_client_flotilla_seq TO authenticated, service_role;

-- 3. Generadores de folio por tipo de cliente y orden de trabajo
CREATE OR REPLACE FUNCTION public.generate_client_folio(p_tipo text)
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF LOWER(COALESCE(p_tipo, '')) = 'flotilla' THEN
    RETURN public.format_semma_folio('F', nextval('public.semma_client_flotilla_seq'));
  END IF;
  RETURN public.format_semma_folio('C', nextval('public.semma_client_particular_seq'));
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_semma_folio()
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RETURN public.generate_client_folio('particular');
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_work_order_folio()
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RETURN public.format_semma_folio('OT', nextval('public.semma_work_order_seq'));
END;
$$;

REVOKE ALL ON FUNCTION public.format_semma_folio(text, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.format_semma_folio(text, bigint) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.generate_client_folio(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_client_folio(text) TO authenticated, service_role;

-- 4. Asignar folio por tipo (C para particular, F para flotilla) en el trigger BEFORE INSERT
ALTER TABLE public.clients ALTER COLUMN folio DROP DEFAULT;

CREATE OR REPLACE FUNCTION public.normalize_client_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND (NEW.folio IS NULL OR BTRIM(NEW.folio) = '') THEN
    NEW.folio := public.generate_client_folio(NEW.tipo);
  END IF;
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

-- 5. Migrar folios existentes de formato antiguo (REG-XXXX / OT-XXXX) al nuevo esquema
DO $$
DECLARE
  r record;
  v_idx_c bigint := 0;
  v_idx_f bigint := 0;
  v_idx_ot bigint := 0;
BEGIN
  -- Particulares existentes
  FOR r IN
    SELECT id, folio
    FROM public.clients
    WHERE tipo = 'particular'
    ORDER BY created_at ASC, id ASC
  LOOP
    v_idx_c := v_idx_c + 1;
    IF r.folio ~ '^REG-\d+$' THEN
      UPDATE public.clients
      SET folio = public.format_semma_folio('C', v_idx_c)
      WHERE id = r.id;
    END IF;
  END LOOP;

  -- Flotillas existentes
  FOR r IN
    SELECT id, folio
    FROM public.clients
    WHERE tipo = 'flotilla'
    ORDER BY created_at ASC, id ASC
  LOOP
    v_idx_f := v_idx_f + 1;
    IF r.folio ~ '^REG-\d+$' THEN
      UPDATE public.clients
      SET folio = public.format_semma_folio('F', v_idx_f)
      WHERE id = r.id;
    END IF;
  END LOOP;

  -- Órdenes de trabajo existentes
  FOR r IN
    SELECT id, folio_orden
    FROM public.service_orders
    ORDER BY created_at ASC, id ASC
  LOOP
    v_idx_ot := v_idx_ot + 1;
    IF r.folio_orden ~ '^OT-\d+$' THEN
      UPDATE public.service_orders
      SET folio_orden = public.format_semma_folio('OT', v_idx_ot)
      WHERE id = r.id;
    END IF;
  END LOOP;

  -- Sincronizar secuencias
  IF v_idx_c > 0 THEN
    PERFORM setval('public.semma_client_particular_seq', v_idx_c, true);
  ELSE
    PERFORM setval('public.semma_client_particular_seq', 1, false);
  END IF;

  IF v_idx_f > 0 THEN
    PERFORM setval('public.semma_client_flotilla_seq', v_idx_f, true);
  ELSE
    PERFORM setval('public.semma_client_flotilla_seq', 1, false);
  END IF;

  IF v_idx_ot > 0 THEN
    PERFORM setval('public.semma_work_order_seq', v_idx_ot, true);
  ELSE
    PERFORM setval('public.semma_work_order_seq', 1, false);
  END IF;
END;
$$;
