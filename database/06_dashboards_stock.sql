-- ══════════════════════════════════════════════════════════════════
-- 06_dashboards_stock.sql (v3 FINAL)
-- - DROP previo: permite cambiar la lista de columnas de la vista
-- - Sin cliente_descripcion/cliente_ruc en la vista (son detalle)
-- - KPI "clientes" se calcula desde la tabla cruda en la función
-- ══════════════════════════════════════════════════════════════════

-- ── 0. Eliminar objetos previos ───────────────────────────────────
DROP VIEW IF EXISTS public.vw_dashboard_ventas CASCADE;
DROP VIEW IF EXISTS public.vw_dashboard_cuotas_vs_ventas CASCADE;
DROP FUNCTION IF EXISTS public.fn_kpis_ventas(DATE);
DROP FUNCTION IF EXISTS public.fn_kpis_cuotas_vs_ventas(DATE);

-- ── 1. VISTA: Dashboard de Ventas (agregada por día/planta/prod/asesor)
CREATE VIEW public.vw_dashboard_ventas AS
SELECT
  DATE(cv.fecha)                              AS fecha_dia,
  cv.planta,
  cv.id_articulo,
  p.nombre                                    AS planta_nombre,
  prod.nombre                                 AS producto,
  prod.id_grupo_producto,
  gp.nombre                                   AS grupo_producto,
  cv.asesor,
  cv.serie || '-' || cv.nro_documento         AS documento,
  COUNT(*)                                    AS n_operaciones,
  SUM(cv.cantidad_facturada)                  AS galones,
  SUM(cv.total_det)                           AS monto_venta,
  SUM(cv.monto_doc)                           AS monto_documento,
  SUM(cv.total_det) / NULLIF(SUM(cv.cantidad_facturada), 0) AS precio_promedio_galon,
  CASE
    WHEN SUM(cv.cantidad_facturada) < 1000 THEN 'Pequeño'
    WHEN SUM(cv.cantidad_facturada) < 5000 THEN 'Mediano'
    ELSE 'Grande'
  END                                         AS ticket_size
FROM cantidad_ventas cv
LEFT JOIN plantas p           ON cv.planta = p.codigo
LEFT JOIN productos prod      ON cv.id_articulo = prod.codigo
LEFT JOIN grupos_productos gp ON prod.id_grupo_producto = gp.id
WHERE cv.id_tipo_doc = '06'   -- Solo facturas
GROUP BY 1,2,3,4,5,6,7,8,9;   -- ✅ 9 columnas no agregadas

-- ── 2. VISTA: Cuotas vs. Ventas (productos como puente) ───────────
CREATE VIEW public.vw_dashboard_cuotas_vs_ventas AS
SELECT
  c.id_planta,
  p.nombre AS terminal,
  p.codigo AS terminal_codigo,
  c.id_grupo_producto,
  gp.nombre AS producto,
  c.fecha_inicio,
  c.fecha_fin,
  SUM(c.cantidad + COALESCE(c.cantidad_reasignada, 0)) AS cuota_total,
  COALESCE(v.venta_total, 0) AS venta_total,
  SUM(c.cantidad + COALESCE(c.cantidad_reasignada, 0)) - COALESCE(v.venta_total, 0) AS stock_restante,
  CASE
    WHEN SUM(c.cantidad + COALESCE(c.cantidad_reasignada, 0)) = 0 THEN 0
    ELSE ROUND(
      (COALESCE(v.venta_total, 0)::numeric /
       NULLIF(SUM(c.cantidad + COALESCE(c.cantidad_reasignada, 0)), 0)::numeric) * 100, 1)
  END AS pct_avance,
  CASE
    WHEN c.fecha_fin >= CURRENT_DATE AND c.fecha_fin > c.fecha_inicio THEN
      (COALESCE(v.venta_total, 0) / NULLIF(CURRENT_DATE - c.fecha_inicio, 0))
      * (c.fecha_fin - CURRENT_DATE + 1)
    ELSE 0
  END AS galonaje_pvo,
  CASE
    WHEN SUM(c.cantidad + COALESCE(c.cantidad_reasignada, 0)) = 0 THEN 'sin_cuota'
    WHEN COALESCE(v.venta_total, 0) / SUM(c.cantidad + COALESCE(c.cantidad_reasignada, 0))::numeric < 0.4 THEN 'en_riesgo'
    WHEN COALESCE(v.venta_total, 0) / SUM(c.cantidad + COALESCE(c.cantidad_reasignada, 0))::numeric < 0.8 THEN 'normal'
    ELSE 'adelantado'
  END AS estado_riesgo
FROM cuotas c
LEFT JOIN plantas p ON c.id_planta = p.id_planta
LEFT JOIN grupos_productos gp ON c.id_grupo_producto = gp.id
LEFT JOIN (
  -- Ventas agregadas por planta + GRUPO de producto (puente vía productos)
  SELECT
    cv.planta,
    prod.id_grupo_producto,
    SUM(cv.cantidad_facturada) AS venta_total
  FROM cantidad_ventas cv
  JOIN productos prod ON cv.id_articulo = prod.codigo
  WHERE cv.id_tipo_doc = '06'
    AND cv.fecha >= (SELECT MIN(fecha_inicio) FROM cuotas WHERE fecha_fin >= CURRENT_DATE)
  GROUP BY cv.planta, prod.id_grupo_producto
) v ON v.planta = p.codigo AND v.id_grupo_producto = c.id_grupo_producto
WHERE c.fecha_fin >= CURRENT_DATE
GROUP BY c.id_planta, p.nombre, p.codigo, c.id_grupo_producto, gp.nombre,
         c.fecha_inicio, c.fecha_fin, v.venta_total;

-- ── 3. FUNCIÓN: KPIs del Dashboard de Ventas ──────────────────────
CREATE FUNCTION public.fn_kpis_ventas(p_fecha DATE DEFAULT CURRENT_DATE)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'galones', COALESCE(SUM(galones), 0),
    'monto', COALESCE(SUM(monto_venta), 0),
    'operaciones', COALESCE(SUM(n_operaciones), 0),
    'asesores', COALESCE(COUNT(DISTINCT asesor), 0),
    'ticket_promedio', COALESCE(SUM(monto_venta) / NULLIF(SUM(n_operaciones), 0), 0)
  ) INTO v_result
  FROM vw_dashboard_ventas
  WHERE fecha_dia = p_fecha;

  -- ✅ Clientes distintos desde la tabla cruda (no está en la vista)
  v_result := v_result || jsonb_build_object(
    'clientes', COALESCE((
      SELECT COUNT(DISTINCT cliente_ruc)
      FROM cantidad_ventas
      WHERE id_tipo_doc = '06' AND DATE(fecha) = p_fecha
    ), 0)
  );

  RETURN v_result;
END;
$$;

-- ── 4. FUNCIÓN: KPIs del Dashboard Cuotas vs. Ventas ──────────────
CREATE FUNCTION public.fn_kpis_cuotas_vs_ventas(p_mes DATE DEFAULT DATE_TRUNC('month', CURRENT_DATE))
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'cuota_total', COALESCE(SUM(cuota_total), 0),
    'venta_total', COALESCE(SUM(venta_total), 0),
    'stock_restante', COALESCE(SUM(stock_restante), 0),
    'pct_avance', CASE
      WHEN COALESCE(SUM(cuota_total), 0) = 0 THEN 0
      ELSE ROUND((SUM(venta_total) / SUM(cuota_total)::numeric) * 100, 1)
    END,
    'en_riesgo', COUNT(*) FILTER (WHERE estado_riesgo = 'en_riesgo'),
    'terminales', COUNT(DISTINCT terminal)
  ) INTO v_result
  FROM vw_dashboard_cuotas_vs_ventas
  WHERE fecha_inicio >= p_mes
    AND fecha_inicio < p_mes + INTERVAL '1 month';
  RETURN v_result;
END;
$$;

-- ── 5. Permisos ───────────────────────────────────────────────────
GRANT SELECT ON public.vw_dashboard_ventas TO authenticated;
GRANT SELECT ON public.vw_dashboard_cuotas_vs_ventas TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_kpis_ventas(DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_kpis_cuotas_vs_ventas(DATE) TO authenticated;

-- ── 6. Índices ────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_cantidad_ventas_fecha      ON cantidad_ventas(fecha);
CREATE INDEX IF NOT EXISTS idx_cantidad_ventas_planta     ON cantidad_ventas(planta);
CREATE INDEX IF NOT EXISTS idx_cantidad_ventas_articulo   ON cantidad_ventas(id_articulo);
CREATE INDEX IF NOT EXISTS idx_cantidad_ventas_tipo_doc   ON cantidad_ventas(id_tipo_doc);
CREATE INDEX IF NOT EXISTS idx_productos_codigo           ON productos(codigo);
CREATE INDEX IF NOT EXISTS idx_productos_grupo            ON productos(id_grupo_producto);
CREATE INDEX IF NOT EXISTS idx_cuotas_fecha_inicio        ON cuotas(fecha_inicio);
CREATE INDEX IF NOT EXISTS idx_cuotas_fecha_fin           ON cuotas(fecha_fin);

-- ── 7. Verificación ───────────────────────────────────────────────
DO $$
BEGIN
  RAISE NOTICE '✅ Vistas creadas: vw_dashboard_ventas, vw_dashboard_cuotas_vs_ventas';
  RAISE NOTICE '✅ Funciones creadas: fn_kpis_ventas, fn_kpis_cuotas_vs_ventas';
  RAISE NOTICE '✅ Permisos otorgados a authenticated';
  RAISE NOTICE '✅ Índices creados para optimización';
END $$;