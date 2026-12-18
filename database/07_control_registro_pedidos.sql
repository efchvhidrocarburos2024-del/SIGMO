-- ══════════════════════════════════════════════════════════════════
-- 07_control_registro_pedidos.sql (versión limpia)
-- Vista: Control de Registro de Pedidos
-- Función: KPIs del Control de Registro de Pedidos
-- ══════════════════════════════════════════════════════════════════

DROP VIEW IF EXISTS public.vw_control_registro_pedidos CASCADE;
DROP FUNCTION IF EXISTS public.fn_kpis_registro_pedidos(DATE, DATE, TEXT);

-- ══════════════════════════════════════════════════════════════════
-- 1. VISTA: Control de Registro de Pedidos (versión limpia)
-- ══════════════════════════════════════════════════════════════════
CREATE VIEW public.vw_control_registro_pedidos AS
WITH pvo_base AS (
  -- Tomamos un registro único por SCOP (evita duplicados si hay múltiples facturas)
  SELECT DISTINCT ON (tp."SCOP")
    tp."ID" AS id_pvo,
    tp."SCOP" AS scop,
    tp."PRODUCTO" AS producto_pvo,
    tp."GALONAJE" AS galonaje,
    tp."PLACA_CISTERNA" AS placa_pvo,
    tp."ESTADO_SCOP" AS estado_scop,
    tp."FECHA_PEDIDO" AS fecha_pedido,
    tp."PLANTA_OPERADORA" AS planta_operadora,
    tp."DGH_CLIENTE" AS cliente_pvo,
    DATE(tp."FECHA_PEDIDO") AS fecha_pedido_date,
    EXTRACT(MONTH FROM tp."FECHA_PEDIDO") AS mes_pedido,
    EXTRACT(YEAR FROM tp."FECHA_PEDIDO") AS anio_pedido
  FROM tabla_pvo tp
  ORDER BY tp."SCOP", tp."FECHA_PEDIDO" DESC
),
ventas_agg AS (
  -- Agregamos ventas por SCOP (puede haber varias facturas por SCOP)
  SELECT
    cv.nro_scop,
    MAX(cv.almacen_descripcion) AS proveedor,
    MAX(cv.asesor) AS asesor,
    MAX(cv.chofer) AS conductor,
    MAX(cv.placa_cisterna) AS placa_ventas,
    MAX(cv.planta_descripcion) AS planta_venta,
    MAX(cv.articulo_descripcion) AS producto_venta,
    MAX(cv.cliente_descripcion) AS cliente_venta,
    MAX(cv.clasifica_tipo_negocio_desc) AS tipo_negocio,
    MAX(cv.usuario_registro) AS facturador,
    MAX(cv.fecha_registro) AS fecha_registro,
    SUM(cv.cantidad_facturada) AS galonaje_venta,
    SUM(cv.total_det) AS monto_venta,
    COUNT(*) AS n_facturas
  FROM cantidad_ventas cv
  WHERE cv.id_tipo_doc = 'FAC'
    AND cv.nro_scop IS NOT NULL
    AND cv.nro_scop != ''
  GROUP BY cv.nro_scop
)
SELECT
  pb.id_pvo AS id,
  pb.scop,
  pb.producto_pvo AS producto,
  pb.galonaje,
  pb.placa_pvo,
  pb.estado_scop,
  pb.fecha_pedido,
  pb.fecha_pedido_date,
  pb.mes_pedido,
  pb.anio_pedido,
  pb.cliente_pvo AS cliente,
  pb.planta_operadora,

  -- ✅ Mapeo de planta (código Osinerg → nombre)
  mp.codigo_sigmo AS planta_codigo,
  p.nombre AS planta_nombre,

  -- ✅ Datos de ventas (JOIN por SCOP)
  va.proveedor,
  va.asesor,
  va.conductor,
  va.placa_ventas,
  va.galonaje_venta,
  va.monto_venta,
  va.n_facturas,
  va.tipo_negocio,
  va.facturador,
  va.fecha_registro,

  -- ✅ Indicador de match de placas
  CASE
    WHEN va.placa_ventas IS NOT NULL AND pb.placa_pvo IS NOT NULL
      AND UPPER(va.placa_ventas) = UPPER(pb.placa_pvo) THEN 'match'
    WHEN va.placa_ventas IS NOT NULL AND pb.placa_pvo IS NULL THEN 'sin_pvo'
    WHEN va.placa_ventas IS NULL AND pb.placa_pvo IS NOT NULL THEN 'sin_venta'
    WHEN va.placa_ventas IS NOT NULL AND pb.placa_pvo IS NOT NULL
      AND UPPER(va.placa_ventas) != UPPER(pb.placa_pvo) THEN 'diferente'
    ELSE 'sin_datos'
  END AS match_placas

FROM pvo_base pb
LEFT JOIN mapeo_ventas_sigmo mp
  ON mp.tipo = 'planta' AND mp.codigo_osinerg = pb.planta_operadora
LEFT JOIN plantas p ON mp.codigo_sigmo = p.codigo
LEFT JOIN ventas_agg va ON pb.scop = va.nro_scop;

GRANT SELECT ON public.vw_control_registro_pedidos TO authenticated;

-- ══════════════════════════════════════════════════════════════════
-- 2. FUNCIÓN: KPIs del Control de Registro de Pedidos (versión limpia)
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
    'n_pedidos', COUNT(*),
    'n_cisternas', COUNT(DISTINCT placa_pvo),
    'placas_match', COUNT(*) FILTER (WHERE match_placas = 'match'),
    'placas_diferente', COUNT(*) FILTER (WHERE match_placas = 'diferente'),
    'placas_sin_pvo', COUNT(*) FILTER (WHERE match_placas = 'sin_pvo'),
    'placas_sin_venta', COUNT(*) FILTER (WHERE match_placas = 'sin_venta'),
    'placas_sin_datos', COUNT(*) FILTER (WHERE match_placas = 'sin_datos')
  ) INTO v_result
  FROM vw_control_registro_pedidos
  WHERE fecha_pedido_date >= p_desde
    AND fecha_pedido_date <= p_hasta
    AND (p_estado_pedido IS NULL OR estado_scop = p_estado_pedido);
  RETURN v_result;
END;
$func$;

GRANT EXECUTE ON FUNCTION public.fn_kpis_registro_pedidos(DATE, DATE, TEXT) TO authenticated;

-- ══════════════════════════════════════════════════════════════════
-- 3. Índices para optimización
-- ══════════════════════════════════════════════════════════════════
CREATE INDEX IF NOT EXISTS idx_tabla_pvo_scop ON tabla_pvo("SCOP");
CREATE INDEX IF NOT EXISTS idx_tabla_pvo_fecha_pedido ON tabla_pvo("FECHA_PEDIDO");
CREATE INDEX IF NOT EXISTS idx_tabla_pvo_planta ON tabla_pvo("PLANTA_OPERADORA");
CREATE INDEX IF NOT EXISTS idx_tabla_pvo_estado ON tabla_pvo("ESTADO_SCOP");
CREATE INDEX IF NOT EXISTS idx_cantidad_ventas_scop ON cantidad_ventas(nro_scop);

-- ── 4. Verificación ───────────────────────────────────────────────
DO $$
BEGIN
  RAISE NOTICE '✅ Vista: vw_control_registro_pedidos (versión limpia)';
  RAISE NOTICE '✅ Función: fn_kpis_registro_pedidos (versión limpia)';
  RAISE NOTICE '✅ Campos incluidos: SCOP, PRODUCTO, GALONAJE, PLACA_CISTERNA, ESTADO_SCOP, FECHA_PEDIDO, PLANTA_OPERADORA, DGH_CLIENTE';
  RAISE NOTICE '✅ JOINs: cantidad_ventas (por SCOP), mapeo_ventas_sigmo, plantas';
  RAISE NOTICE '✅ Match de placas: match, diferente, sin_pvo, sin_venta, sin_datos';
  RAISE NOTICE '❌ Campos excluidos: FACTURA, GUIA, FECHA_VENTA, FECHA_DESPACHO, FECHA_ENTREGA, ZONA_FISCALIZADA, VENTA_1';
  RAISE NOTICE '❌ Mapeos excluidos: estado_pedido, validacion_factura, cancelacion_fact';
  RAISE NOTICE '✅ Índices creados para optimización';
END $$;