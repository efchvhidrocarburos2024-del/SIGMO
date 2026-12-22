-- ══════════════════════════════════════════════════════════════════
-- 08_control_stock_v2.sql
-- Versión: 2.4.1
-- Fecha: 2026-12-22
-- Proyecto: SIGMO — Módulo Control de Stock
--
-- Reemplaza: vw_dashboard_control_stock + fn_kpis_control_stock
--
-- ══════════════════════════════════════════════════════════════════
-- FIXES APLICADOS (vs. versión original en producción)
-- ══════════════════════════════════════════════════════════════════
-- FIX 1:  CUOTA incluye cantidad_adicional (base + reasignada + adicional)
--         → PREMIUM Callao 15-21/12: 28,000 → 35,000 (incluye +7,000)
-- FIX 2:  VENTA usa cv.fecha_orden_entrega con fallback a cv.fecha
-- FIX 3:  VENTA SIN filtro de id_tipo_doc (suma todos los documentos)
-- FIX 4:  Mapeo de planta tolerante (codigo_osinerg O nombre normalizado)
-- FIX 5:  PVO usa tp."GUIA" en lugar de tp."PLANTA_OPERADORA"
--         → CALLAO/PAMPILLA/VALERO/... coinciden con plantas.nombre
-- FIX 6:  PVO filtra por tp."FECHA_PEDIDO" dentro del periodo de la cuota
-- FIX 7:  PVO normaliza producto con LIKE (maneja espacios y guiones)
--         → "Diesel B5 S-50 UV" matchea con grupo "DIESEL"
-- FIX 8:  VENTA filtra por LENGTH(cv.nro_scop) = 11 (SCOPs válidos)
-- FIX 9:  Vista SIN filtro de vigencia (fecha_fin >= CURRENT_DATE eliminado)
--         → el frontend controla el periodo con solapamiento
-- FIX 10: VENTAS atribuidas por proveedor (RUC vs RUC vía pr.codigo)
--         → evita doble conteo cuando hay múltiples proveedores en la misma planta/producto
-- ══════════════════════════════════════════════════════════════════

-- ── 0. Eliminar objetos previos ───────────────────────────────────
DROP VIEW IF EXISTS public.vw_dashboard_control_stock CASCADE;
DROP FUNCTION IF EXISTS public.fn_kpis_control_stock(DATE, DATE);

-- ══════════════════════════════════════════════════════════════════
-- 1. VISTA: vw_dashboard_control_stock (v2.4.1)
-- ══════════════════════════════════════════════════════════════════
CREATE OR REPLACE VIEW public.vw_dashboard_control_stock AS
SELECT 
  c.id_planta,
  p.nombre AS terminal,
  p.codigo AS terminal_codigo,
  COALESCE(pr.nombre, 'SIN PROVEEDOR'::text) AS proveedor,
  c.id_grupo_producto,
  c.id_producto,
  c.id_proveedor,
  prod.nombre AS producto,
  gp.nombre AS grupo_producto,
  c.tipo_cuota,
  c.fecha_inicio,
  c.fecha_fin,
  c.estado,

  -- ═══ FIX 1: CUOTA TOTAL = base + reasignada + ADICIONAL ═══
  sum(
    c.cantidad 
    + COALESCE(c.cantidad_reasignada, 0::numeric) 
    + COALESCE(c.cantidad_adicional, 0::numeric)
  ) AS cuota_total,

  -- ═══ FIX 2 + 3 + 4 + 8 + 10: VENTAS TOTALES ═══
  -- fecha_orden_entrega (fallback fecha) + sin tipo_doc + mapeo tolerante 
  -- + nro_scop=11 + atribución por proveedor (RUC vs RUC)
  COALESCE((
    SELECT sum(cv.cantidad_facturada)
    FROM cantidad_ventas cv
    JOIN mapeo_ventas_sigmo mp 
      ON mp.tipo = 'planta'::text 
      AND (
        mp.codigo_osinerg = cv.planta::text 
        OR UPPER(TRIM(mp.codigo_osinerg)) = UPPER(TRIM(cv.planta::text))
      )
    JOIN productos prod2 ON cv.id_articulo::text = prod2.codigo
    WHERE mp.codigo_sigmo = p.codigo::text 
      AND (
        upper(prod.nombre) = upper(gp.nombre::text) 
          AND prod2.id_grupo_producto = c.id_grupo_producto 
        OR 
        upper(prod.nombre) <> upper(gp.nombre::text) 
          AND prod2.id = c.id_producto
      )
      AND COALESCE(cv.fecha_orden_entrega::date, cv.fecha::date) >= c.fecha_inicio 
      AND COALESCE(cv.fecha_orden_entrega::date, cv.fecha::date) < (c.fecha_fin + '1 day'::interval)
      AND LENGTH(cv.nro_scop) = 11
      AND (c.id_proveedor IS NULL OR UPPER(TRIM(cv.id_proveedor)) = UPPER(TRIM(pr.codigo)))
  ), 0::numeric) AS ventas_totales,

  -- ═══ STOCK DISPONIBLE = cuota_total - ventas_totales ═══
  sum(
    c.cantidad 
    + COALESCE(c.cantidad_reasignada, 0::numeric) 
    + COALESCE(c.cantidad_adicional, 0::numeric)
  ) - COALESCE((
    SELECT sum(cv.cantidad_facturada)
    FROM cantidad_ventas cv
    JOIN mapeo_ventas_sigmo mp 
      ON mp.tipo = 'planta'::text 
      AND (
        mp.codigo_osinerg = cv.planta::text 
        OR UPPER(TRIM(mp.codigo_osinerg)) = UPPER(TRIM(cv.planta::text))
      )
    JOIN productos prod2 ON cv.id_articulo::text = prod2.codigo
    WHERE mp.codigo_sigmo = p.codigo::text 
      AND (
        upper(prod.nombre) = upper(gp.nombre::text) 
          AND prod2.id_grupo_producto = c.id_grupo_producto 
        OR 
        upper(prod.nombre) <> upper(gp.nombre::text) 
          AND prod2.id = c.id_producto
      )
      AND COALESCE(cv.fecha_orden_entrega::date, cv.fecha::date) >= c.fecha_inicio 
      AND COALESCE(cv.fecha_orden_entrega::date, cv.fecha::date) < (c.fecha_fin + '1 day'::interval)
      AND LENGTH(cv.nro_scop) = 11
      AND (c.id_proveedor IS NULL OR UPPER(TRIM(cv.id_proveedor)) = UPPER(TRIM(pr.codigo)))
  ), 0::numeric) AS stock_disponible,

  -- ═══ FIX 5 + 6 + 7: GALONAJE PVO ═══
  -- GUIA (no PLANTA_OPERADORA) + FECHA_PEDIDO en periodo + producto con LIKE
  COALESCE((
    SELECT sum(tp."GALONAJE")
    FROM tabla_pvo tp
    WHERE tp."ESTADO_SCOP" = 'SOLICITADA'
      AND UPPER(TRIM(tp."GUIA")) = UPPER(TRIM(p.nombre))
      AND tp."FECHA_PEDIDO"::date >= c.fecha_inicio
      AND tp."FECHA_PEDIDO"::date <= c.fecha_fin
      AND (
        (upper(prod.nombre) = upper(gp.nombre::text) 
          AND upper(tp."PRODUCTO") LIKE '%' || upper(gp.nombre::text) || '%')
        OR
        (upper(prod.nombre) <> upper(gp.nombre::text) 
          AND upper(tp."PRODUCTO") LIKE '%' || upper(prod.nombre) || '%')
      )
  ), 0::numeric) AS galonaje_pvo,

  -- ═══ STOCK FINAL = cuota_total - ventas_totales - galonaje_pvo ═══
  sum(
    c.cantidad 
    + COALESCE(c.cantidad_reasignada, 0::numeric) 
    + COALESCE(c.cantidad_adicional, 0::numeric)
  ) - COALESCE((
    SELECT sum(cv.cantidad_facturada)
    FROM cantidad_ventas cv
    JOIN mapeo_ventas_sigmo mp 
      ON mp.tipo = 'planta'::text 
      AND (
        mp.codigo_osinerg = cv.planta::text 
        OR UPPER(TRIM(mp.codigo_osinerg)) = UPPER(TRIM(cv.planta::text))
      )
    JOIN productos prod2 ON cv.id_articulo::text = prod2.codigo
    WHERE mp.codigo_sigmo = p.codigo::text 
      AND (
        upper(prod.nombre) = upper(gp.nombre::text) 
          AND prod2.id_grupo_producto = c.id_grupo_producto 
        OR 
        upper(prod.nombre) <> upper(gp.nombre::text) 
          AND prod2.id = c.id_producto
      )
      AND COALESCE(cv.fecha_orden_entrega::date, cv.fecha::date) >= c.fecha_inicio 
      AND COALESCE(cv.fecha_orden_entrega::date, cv.fecha::date) < (c.fecha_fin + '1 day'::interval)
      AND LENGTH(cv.nro_scop) = 11
      AND (c.id_proveedor IS NULL OR UPPER(TRIM(cv.id_proveedor)) = UPPER(TRIM(pr.codigo)))
  ), 0::numeric) - COALESCE((
    SELECT sum(tp."GALONAJE")
    FROM tabla_pvo tp
    WHERE tp."ESTADO_SCOP" = 'SOLICITADA'
      AND UPPER(TRIM(tp."GUIA")) = UPPER(TRIM(p.nombre))
      AND tp."FECHA_PEDIDO"::date >= c.fecha_inicio
      AND tp."FECHA_PEDIDO"::date <= c.fecha_fin
      AND (
        (upper(prod.nombre) = upper(gp.nombre::text) 
          AND upper(tp."PRODUCTO") LIKE '%' || upper(gp.nombre::text) || '%')
        OR
        (upper(prod.nombre) <> upper(gp.nombre::text) 
          AND upper(tp."PRODUCTO") LIKE '%' || upper(prod.nombre) || '%')
      )
  ), 0::numeric) AS stock_final,

  -- ═══ % AVANCE = (ventas / cuota) × 100 ═══
  CASE
    WHEN sum(
      c.cantidad 
      + COALESCE(c.cantidad_reasignada, 0::numeric) 
      + COALESCE(c.cantidad_adicional, 0::numeric)
    ) = 0::numeric 
      THEN 0::numeric
    ELSE round(
      COALESCE((
        SELECT sum(cv.cantidad_facturada)
        FROM cantidad_ventas cv
        JOIN mapeo_ventas_sigmo mp 
          ON mp.tipo = 'planta'::text 
          AND (
            mp.codigo_osinerg = cv.planta::text 
            OR UPPER(TRIM(mp.codigo_osinerg)) = UPPER(TRIM(cv.planta::text))
          )
        JOIN productos prod2 ON cv.id_articulo::text = prod2.codigo
        WHERE mp.codigo_sigmo = p.codigo::text 
          AND (
            upper(prod.nombre) = upper(gp.nombre::text) 
              AND prod2.id_grupo_producto = c.id_grupo_producto 
            OR 
            upper(prod.nombre) <> upper(gp.nombre::text) 
              AND prod2.id = c.id_producto
          )
          AND COALESCE(cv.fecha_orden_entrega::date, cv.fecha::date) >= c.fecha_inicio 
          AND COALESCE(cv.fecha_orden_entrega::date, cv.fecha::date) < (c.fecha_fin + '1 day'::interval)
          AND LENGTH(cv.nro_scop) = 11
          AND (c.id_proveedor IS NULL OR UPPER(TRIM(cv.id_proveedor)) = UPPER(TRIM(pr.codigo)))
      ), 0::numeric)
      / NULLIF(
        sum(
          c.cantidad 
          + COALESCE(c.cantidad_reasignada, 0::numeric) 
          + COALESCE(c.cantidad_adicional, 0::numeric)
        ), 0::numeric
      ) * 100::numeric, 1)
  END AS pct_avance

FROM cuotas c
LEFT JOIN plantas p ON c.id_planta = p.id_planta
LEFT JOIN grupos_productos gp ON c.id_grupo_producto = gp.id
LEFT JOIN productos prod ON c.id_producto = prod.id
LEFT JOIN proveedores pr ON c.id_proveedor = pr.id
-- ═══ FIX 9: SIN filtro fecha_fin >= CURRENT_DATE ═══
-- El frontend (DashboardControlStock.jsx) controla el periodo con solapamiento:
--   .gte('fecha_fin', desde)  AND  .lte('fecha_inicio', hasta)
GROUP BY 
  c.id_planta, 
  p.nombre, 
  p.codigo, 
  pr.nombre, 
  pr.codigo,
  c.id_grupo_producto, 
  c.id_producto, 
  c.id_proveedor,
  prod.nombre, 
  gp.nombre, 
  c.tipo_cuota, 
  c.fecha_inicio, 
  c.fecha_fin, 
  c.estado;

-- ══════════════════════════════════════════════════════════════════
-- 2. FUNCIÓN: fn_kpis_control_stock (v2)
--    FIX: filtro por SOLAPAMIENTO (no fecha_inicio estricto)
-- ══════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.fn_kpis_control_stock(
  p_desde date DEFAULT (date_trunc('month'::text, (CURRENT_DATE)::timestamp with time zone))::date,
  p_hasta date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'cuota_total',       COALESCE(SUM(cuota_total), 0),
    'venta_total',       COALESCE(SUM(ventas_totales), 0),
    'stock_restante',    COALESCE(SUM(stock_disponible), 0),
    'pct_avance',        CASE
      WHEN COALESCE(SUM(cuota_total), 0) = 0 THEN 0
      ELSE ROUND((SUM(ventas_totales) / SUM(cuota_total)::numeric) * 100, 1)
    END,
    'proyeccion_pvo',    COALESCE(SUM(galonaje_pvo), 0),
    'stock_final',       COALESCE(SUM(stock_final), 0),
    'terminales',        COUNT(DISTINCT terminal),
    'riesgo_agotamiento', COUNT(*) FILTER (WHERE stock_final < 0)
  ) INTO v_result
  FROM vw_dashboard_control_stock
  -- ═══ FIX: solapamiento de periodos (coherente con el frontend) ═══
  WHERE fecha_fin >= p_desde 
    AND fecha_inicio <= p_hasta;
  RETURN v_result;
END;
$function$;

-- ══════════════════════════════════════════════════════════════════
-- 3. PERMISOS
-- ══════════════════════════════════════════════════════════════════
GRANT SELECT ON public.vw_dashboard_control_stock TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_kpis_control_stock(DATE, DATE) TO authenticated;

-- ══════════════════════════════════════════════════════════════════
-- 4. ÍNDICES (optimización de los subqueries)
-- ══════════════════════════════════════════════════════════════════
CREATE INDEX IF NOT EXISTS idx_cv_fecha_orden_entrega 
  ON cantidad_ventas(fecha_orden_entrega);
CREATE INDEX IF NOT EXISTS idx_cv_nro_scop_len 
  ON cantidad_ventas(LENGTH(nro_scop));
CREATE INDEX IF NOT EXISTS idx_cv_id_proveedor 
  ON cantidad_ventas(id_proveedor);
CREATE INDEX IF NOT EXISTS idx_pvo_guia_estado 
  ON tabla_pvo("GUIA", "ESTADO_SCOP");
CREATE INDEX IF NOT EXISTS idx_pvo_fecha_pedido 
  ON tabla_pvo("FECHA_PEDIDO");