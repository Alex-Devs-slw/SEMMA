-- ============================================================================
-- SEMMA Servicio Automotriz
-- Migración 003: Validación estricta de VIN / NIV (17 caracteres alfanuméricos)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.normalize_vehicle_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.placas := UPPER(BTRIM(NEW.placas));
  NEW.vin := NULLIF(REGEXP_REPLACE(UPPER(COALESCE(NEW.vin, '')), '\s+', '', 'g'), '');
  NEW.marca := NULLIF(BTRIM(COALESCE(NEW.marca, '')), '');
  NEW.modelo := NULLIF(BTRIM(COALESCE(NEW.modelo, '')), '');
  NEW.color := NULLIF(BTRIM(COALESCE(NEW.color, '')), '');
  NEW.nombre_recibe_listo := NULLIF(BTRIM(COALESCE(NEW.nombre_recibe_listo, '')), '');
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'vehicles_vin_length_17_check'
      AND conrelid = 'public.vehicles'::regclass
  ) THEN
    ALTER TABLE public.vehicles
      ADD CONSTRAINT vehicles_vin_length_17_check
      CHECK (vin IS NULL OR vin ~ '^[A-Z0-9]{17}$');
  END IF;
END;
$$;
