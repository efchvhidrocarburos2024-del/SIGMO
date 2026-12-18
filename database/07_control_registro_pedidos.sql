-- ══════════════════════════════════════════════════════════════════
-- 07_control_registro_pedidos.sql
-- Fuente principal: cantidad_ventas (NO cambiar orígenes)
-- JOIN con tabla_pvo por SCOP para estado_scop y placa_pvo
-- ══════════════════════════════════════════════════════════════════

DROP VIEW IF EXISTS public.vw_control_registro_pedidos CASCADE;
DROP FUNCTION IF EXISTS public.fn_kpis_registro_pedidos(DATE, DATE);

-- ══════════════════════════════════════════════════════════════════
-- VISTA: Control de Registro de Pedidos
-- ══════════════════════════════════════════════════════════════════
CREATE VIEW public.vw_control_registro_pedidos AS
SELECT
  cv._pk AS id,
  cv.planta_descripcion AS planta,
  cv.almacen_descripcion AS proveedor,
  cv.asesor,
  cv.articulo_descripcion AS producto,
  cv.cantidad_facturada AS galonaje,
  cv.total_det AS monto,
  cv.cliente_descripcion AS cliente,
  cv.chofer AS conductor,
  cv.placa_cisterna AS placa_ventas,
  cv.nro_scop,
  cv.clasifica_tipo_negocio_desc AS tipo_negocio,
  cv.usuario_registro AS facturador,
  cv.fecha_registro,
  cv.id_tipo_doc,
  pvo."PLACA_CISTERNA" AS placa_pvo,
  pvo."ESTADO_SCOP" AS estado_scop,
  CASE
    WHEN cv.placa_cisterna IS NOT NULL AND pvo."PLACA_CISTERNA" IS NOT NULL
      AND UPPER(TRIM(cv.placa_cisterna)) = UPPER(TRIM(pvo."PLACA_CISTERNA")) THEN 'match'
    WHEN cv.placa_cisterna IS NOT NULL AND pvo."PLACA_CISTERNA" IS NULL THEN 'sin_pvo'
    WHEN cv.placa_cisterna IS NULL AND pvo."PLACA_CISTERNA" IS NOT NULL THEN 'sin_venta'
    WHEN cv.placa_cisterna IS NOT NULL AND pvo."PLACA_CISTERNA" IS NOT NULL
      AND UPPER(TRIM(cv.placa_cisterna)) != UPPER(TRIM(pvo."PLACA_CISTERNA")) THEN 'diferente'
    ELSE 'sin_datos'
  END AS match_placas
FROM cantidad_ventas cv
LEFT JOIN tabla_pvo pvo ON cv.nro_scop = pvo."SCOP"
WHERE cv.id_tipo_doc = 'FAC';

GRANT SELECT ON public.vw_control_registro_pedidos TO authenticated;

-- ══════════════════════════════════════════════════════════════════
-- FUNCIÓN: KPIs del Control de Registro de Pedidos
-- ══════════════════════════════════════════════════════════════════
CREATE FUNCTION public.fn_kpis_registro_pedidos(
  p_desde DATE DEFAULT CURRENT_DATE,
  p_hasta DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'galonaje_total', COALESCE(SUM(galonaje), 0),
    'monto_total', COALESCE(SUM(monto), 0),
    'n_pedidos', COUNT(*),
    'n_cisternas', COUNT(DISTINCT placa_ventas),
    'n_clientes', COUNT(DISTINCT cliente),
    'n_asesores', COUNT(DISTINCT asesor),
    'ticket_promedio', CASE WHEN COUNT(*) = 0 THEN 0 ELSE ROUND(SUM(monto) / COUNT(*), 2) END,
    'placas_match', COUNT(*) FILTER (WHERE match_placas = 'match'),
    'placas_diferente', COUNT(*) FILTER (WHERE match_placas = 'diferente'),
    'placas_sin_pvo', COUNT(*) FILTER (WHERE match_placas = 'sin_pvo'),
    'placas_sin_venta', COUNT(*) FILTER (WHERE match_placas = 'sin_venta'),
    'placas_sin_datos', COUNT(*) FILTER (WHERE match_placas = 'sin_datos'),
    'estado_vendida', COUNT(*) FILTER (WHERE estado_scop = 'VENDIDA'),
    'estado_solicitada', COUNT(*) FILTER (WHERE estado_scop = 'SOLICITADA'),
    'estado_por_despachar', COUNT(*) FILTER (WHERE estado_scop = 'POR DESPACHAR'),
    'estado_despachada', COUNT(*) FILTER (WHERE estado_scop = 'DESPACHADA'),
    'estado_cerrada', COUNT(*) FILTER (WHERE estado_scop = 'CERRADA'),
    'estado_rechazada', COUNT(*) FILTER (WHERE estado_scop = 'RECHAZADA'),
    'estado_anulada', COUNT(*) FILTER (WHERE estado_scop = 'ANULADA'),
    'estado_sin', COUNT(*) FILTER (WHERE estado_scop IS NULL OR estado_scop = '')
  ) INTO v_result
  FROM vw_control_registro_pedidos
  WHERE DATE(fecha_registro) >= p_desde
    AND DATE(fecha_registro) <= p_hasta;
  RETURN v_result;
END;
$func$;

GRANT EXECUTE ON FUNCTION public.fn_kpis_registro_pedidos(DATE, DATE) TO authenticated;

-- ── Índices ───────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_cv_nro_scop ON cantidad_ventas(nro_scop);
CREATE INDEX IF NOT EXISTS idx_cv_fecha_reg ON cantidad_ventas(fecha_registro);
CREATE INDEX IF NOT EXISTS idx_pvo_scop ON tabla_pvo("SCOP");

-- ── Verificación ──────────────────────────────────────────────────
DO $$
BEGIN
  RAISE NOTICE '✅ Vista: vw_control_registro_pedidos (fuente: cantidad_ventas)';
  RAISE NOTICE '✅ Función: fn_kpis_registro_pedidos';
  RAISE NOTICE '✅ JOIN: cv.nro_scop = pvo."SCOP"';
END $$;