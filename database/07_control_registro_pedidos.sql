-- ══════════════════════════════════════════════════════════════════
-- 07_control_registro_pedidos.sql (CORREGIDO)
-- Fuente principal: cantidad_ventas
-- Complemento: tabla_pvo (por SCOP)
-- ══════════════════════════════════════════════════════════════════

DROP VIEW IF EXISTS public.vw_control_registro_pedidos CASCADE;
DROP FUNCTION IF EXISTS public.fn_kpis_registro_pedidos(DATE, DATE, TEXT);

-- ══════════════════════════════════════════════════════════════════
-- 1. VISTA: Control de Registro de Pedidos (CORREGIDA)
-- ══════════════════════════════════════════════════════════════════
CREATE VIEW public.vw_control_registro_pedidos AS
SELECT
  -- ✅ Campos de cantidad_ventas (fuente principal)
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

  -- ✅ Campos de tabla_pvo (complemento por SCOP)
  pvo."PLACA_CISTERNA" AS placa_pvo,
  pvo."ESTADO_SCOP" AS estado_scop,
  pvo."PRODUCTO" AS producto_pvo,
  pvo."GALONAJE" AS galonaje_pvo,
  pvo."FECHA_PEDIDO" AS fecha_pedido_pvo,
  pvo."FACTURA" AS factura_pvo,
  pvo."GUIA" AS guia_pvo,
  pvo."DGH_CLIENTE" AS cliente_pvo,
  pvo."PLANTA_OPERADORA" AS planta_operadora_pvo,

  -- ✅ Indicador de match de placas
  CASE
    WHEN cv.placa_cisterna IS NOT NULL AND pvo."PLACA_CISTERNA" IS NOT NULL
      AND UPPER(cv.placa_cisterna) = UPPER(pvo."PLACA_CISTERNA") THEN 'match'
    WHEN cv.placa_cisterna IS NOT NULL AND pvo."PLACA_CISTERNA" IS NULL THEN 'sin_pvo'
    WHEN cv.placa_cisterna IS NULL AND pvo."PLACA_CISTERNA" IS NOT NULL THEN 'sin_venta'
    WHEN cv.placa_cisterna IS NOT NULL AND pvo."PLACA_CISTERNA" IS NOT NULL
      AND UPPER(cv.placa_cisterna) != UPPER(pvo."PLACA_CISTERNA") THEN 'diferente'
    ELSE 'sin_datos'
  END AS match_placas

FROM cantidad_ventas cv
LEFT JOIN tabla_pvo pvo ON cv.nro_scop = pvo."SCOP"
WHERE cv.id_tipo_doc = 'FAC';

GRANT SELECT ON public.vw_control_registro_pedidos TO authenticated;

-- ══════════════════════════════════════════════════════════════════
-- 2. FUNCIÓN: KPIs del Control de Registro de Pedidos
-- ══════════════════════════════════════════════════════════════════
CREATE FUNCTION public.fn_kpis_registro_pedidos(
  p_desde DATE DEFAULT CURRENT_DATE,
  p_hasta DATE DEFAULT CURRENT_DATE,
  p_estado_pedido TEXT DEFAULT NULL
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
    'placas_match', COUNT(*) FILTER (WHERE match_placas = 'match'),
    'placas_diferente', COUNT(*) FILTER (WHERE match_placas = 'diferente'),
    'placas_sin_pvo', COUNT(*) FILTER (WHERE match_placas = 'sin_pvo'),
    'placas_sin_venta', COUNT(*) FILTER (WHERE match_placas = 'sin_venta'),
    'placas_sin_datos', COUNT(*) FILTER (WHERE match_placas = 'sin_datos')
  ) INTO v_result
  FROM vw_control_registro_pedidos
  WHERE DATE(fecha_registro) >= p_desde
    AND DATE(fecha_registro) <= p_hasta
    AND (p_estado_pedido IS NULL OR estado_scop = p_estado_pedido);
  RETURN v_result;
END;
$func$;

GRANT EXECUTE ON FUNCTION public.fn_kpis_registro_pedidos(DATE, DATE, TEXT) TO authenticated;

-- ── 3. Verificación ───────────────────────────────────────────────
DO $$
BEGIN
  RAISE NOTICE '✅ Vista: vw_control_registro_pedidos (fuente: cantidad_ventas)';
  RAISE NOTICE '✅ Función: fn_kpis_registro_pedidos';
  RAISE NOTICE '✅ Campos de cantidad_ventas: planta, proveedor, asesor, conductor, producto, galonaje';
  RAISE NOTICE '✅ Campos de tabla_pvo: estado_scop, placa_pvo, producto_pvo, galonaje_pvo';
  RAISE NOTICE '✅ Match de placas: match, diferente, sin_pvo, sin_venta, sin_datos';
END $$;