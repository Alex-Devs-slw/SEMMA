-- ============================================================================
-- SEMMA Servicio Automotriz
-- Migración 004: Fecha de entrega / recepción en public.handover_persons
-- ============================================================================

ALTER TABLE public.handover_persons
  ADD COLUMN IF NOT EXISTS fecha_entrega_recepcion timestamptz NOT NULL DEFAULT now();

-- Para registros históricos previos, igualar a su fecha original de creación/aceptación
UPDATE public.handover_persons
SET fecha_entrega_recepcion = COALESCE(terminos_aceptados_at, created_at, now())
WHERE fecha_entrega_recepcion > created_at + interval '1 minute';

CREATE INDEX IF NOT EXISTS idx_handover_persons_fecha
  ON public.handover_persons (fecha_entrega_recepcion DESC);
