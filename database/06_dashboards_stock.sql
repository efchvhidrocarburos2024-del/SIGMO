-- ══════════════════════════════════════════════════════════════════
-- 06_dashboards_stock.sql
-- Vistas y funciones para Dashboard de Ventas y Cuotas vs. Ventas
-- ══════════════════════════════════════════════════════════════════

-- ── 1. VISTA: Ventas agregadas por día/planta/producto/asesor ──────
CREATE OR REPLACE VIEW vw_dashboard_ventas AS
SELECT
  DATE(fecha)                              AS fecha_dia,
  planta_codigo,
  id_articulo,
  articulo_descripcion                     AS producto,
  usuario_registro                         AS asesor,
  tipo_doc,
  serie || '-' || nro_documento            AS documento,
  id_cliente,
  COUNT(*)                                 AS n_operaciones,
  SUM(cantidad_facturada)                  AS galones,
  SUM(total_det)                           AS monto_venta,
  SUM(monto_doc)                           AS monto_documento,
  AVG(temperatura)                         AS temp_prom,
  AVG(densidad)                            AS dens_prom,
  COUNT(DISTINCT placa)                    AS n_placas,
  COUNT(DISTINCT id_cliente)               AS n_clientes,
  -- ✅ Columnas personalizadas
  SUM(total_det) / NULLIF(SUM(cantidad_facturada), 0) AS precio_promedio_galon,
  CASE
    WHEN SUM(cantidad_facturada) < 1000 THEN 'Pequeño'
    WHEN SUM(cantidad_facturada) < 5000 THEN 'Mediano'
    ELSE 'Grande'
  END                                      AS ticket_size
FROM cantidad_ventas
WHERE tipo_doc = 'FAC'   -- solo facturas válidas
GROUP BY 1,2,3,4,5,6,7,8,9;

-- ── 2. VISTA: Cuotas vs. Ventas por terminal/producto ──────────────
CREATE OR REPLACE VIEW vw_dashboard_cuotas_vs_ventas AS
SELECT
  c.id_planta,
  p.nombre                                 AS terminal,
  p.codigo                                 AS terminal_codigo,
  c.id_grupo_producto,
  gp.nombre                                AS producto,
  c.fecha_inicio,
  c.fecha_fin,
  SUM(c.cantidad + COALESCE(c.cantidad_reasignada,0)) AS cuota_total,
  COALESCE(SUM(v.galones), 0)              AS venta_total,
  SUM(c.cantidad + COALESCE(c.cantidad_reasignada,0)) - COALESCE(SUM(v.galones), 0) AS stock_restante,
  CASE
    WHEN SUM(c.cantidad + COALESCE(c.cantidad_reasignada,0)) = 0 THEN 0
    ELSE ROUND((COALESCE(SUM(v.galones),0)::numeric /
         NULLIF(SUM(c.cantidad + COALESCE(c.cantidad_reasignada,0)),0)::numeric) * 100, 1)
  END                                      AS pct_avance,
  -- ✅ Proyección PVO: ritmo diario × días restantes
  CASE
    WHEN c.fecha_fin >= CURRENT_DATE THEN
      (COALESCE(SUM(v.galones),0) / NULLIF(CURRENT_DATE - c.fecha_inicio, 0))
      * (c.fecha_fin - CURRENT_DATE + 1)
    ELSE 0
  END                                      AS galonaje_pvo,
  -- ✅ Semáforo
  CASE
    WHEN SUM(c.cantidad + COALESCE(c.cantidad_reasignada,0)) = 0 THEN 'sin_cuota'
    WHEN COALESCE(SUM(v.galones),0) / SUM(c.cantidad + COALESCE(c.cantidad_reasignada,0))::numeric < 0.4 THEN 'en_riesgo'
    WHEN COALESCE(SUM(v.galones),0) / SUM(c.cantidad + COALESCE(c.cantidad_reasignada,0))::numeric < 0.8 THEN 'normal'
    ELSE 'adelantado'
  END                                      AS estado_riesgo
FROM cuotas c
LEFT JOIN plantas p ON c.id_planta = p.id_planta
LEFT JOIN grupos_productos gp ON c.id_grupo_producto = gp.id
LEFT JOIN vw_dashboard_ventas v
  ON v.planta_codigo = p.codigo
 AND v.fecha_dia BETWEEN c.fecha_inicio AND c.fecha_fin
 AND v.id_articulo = gp.codigo
WHERE c.activo = true
GROUP BY 1,2,3,4,5,6,7;

-- ── 3. FUNCIÓN: KPIs globales del día ──────────────────────────────
CREATE OR REPLACE FUNCTION fn_kpis_ventas(p_fecha DATE DEFAULT CURRENT_DATE)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'galones', COALESCE(SUM(galones),0),
    'monto', COALESCE(SUM(monto_venta),0),
    'operaciones', COALESCE(SUM(n_operaciones),0),
    'asesores', COALESCE(COUNT(DISTINCT asesor),0),
    'clientes', COALESCE(COUNT(DISTINCT id_cliente),0),
    'ticket_promedio', COALESCE(SUM(monto_venta)/NULLIF(SUM(n_operaciones),0),0)
  ) INTO v_result
  FROM vw_dashboard_ventas WHERE fecha_dia = p_fecha;
  RETURN v_result;
END;
$$;

-- ── 4. FUNCIÓN: KPIs de cuotas vs. ventas ──────────────────────────
CREATE OR REPLACE FUNCTION fn_kpis_cuotas_vs_ventas(p_mes DATE DEFAULT DATE_TRUNC('month', CURRENT_DATE))
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'cuota_total', COALESCE(SUM(cuota_total),0),
    'venta_total', COALESCE(SUM(venta_total),0),
    'stock_restante', COALESCE(SUM(stock_restante),0),
    'pct_avance', CASE WHEN COALESCE(SUM(cuota_total),0)=0 THEN 0
      ELSE ROUND((SUM(venta_total)/SUM(cuota_total)::numeric)*100,1) END,
    'en_riesgo', COUNT(*) FILTER (WHERE estado_riesgo='en_riesgo'),
    'terminales', COUNT(DISTINCT terminal)
  ) INTO v_result
  FROM vw_dashboard_cuotas_vs_ventas
  WHERE fecha_inicio >= p_mes AND fecha_inicio < p_mes + INTERVAL '1 month';
  RETURN v_result;
END;
$$;

-- ── 5. Permisos ────────────────────────────────────────────────────
GRANT SELECT ON vw_dashboard_ventas TO authenticated;
GRANT SELECT ON vw_dashboard_cuotas_vs_ventas TO authenticated;
GRANT EXECUTE ON fn_kpis_ventas TO authenticated;
GRANT EXECUTE ON fn_kpis_cuotas_vs_ventas TO authenticated;

-- ── 6. RLS: asesor solo ve sus ventas ──────────────────────────────
ALTER VIEW vw_dashboard_ventas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ventas visibles segun rol" ON vw_dashboard_ventas FOR SELECT TO authenticated
USING (
  public.es_admin()
  OR public.es_jefe_comercial()
  OR public.es_jefe_operaciones()
  OR public.es_jefe_pricing()
  OR public.es_analista_comercial()
  OR public.es_auditor()
  OR usuario_registro = (SELECT u.email FROM usuarios u WHERE u.id_usuario = auth.uid())
);