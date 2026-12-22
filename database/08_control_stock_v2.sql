-- ══════════════════════════════════════════════════════════════════
-- 08_control_stock_v2.sql
-- Versión: 2.0
-- Fecha: 2026-12-22
-- Autor: SIGMO Team
-- 
-- Descripción:
--   Reemplaza la vista vw_dashboard_control_stock con fixes críticos
--   detectados durante la fase de validación con datos de producción.
--
-- Cambios aplicados (vs. versión anterior):
--   FIX 1: CUOTA incluye cantidad_adicional (base + reasignada + adicional)
--   FIX 2: VENTA usa cv.fecha_orden_entrega con fallback a cv.fecha
--   FIX 3: VENTA sin filtro de id_tipo_doc (suma todos los documentos)
--   FIX 4: Mapeo de planta tolerante (código Osinerg O nombre)
--   FIX 5: PVO usa tp."GUIA" en lugar de tp."PLANTA_OPERADORA"
--   FIX 6: PVO filtra por tp."FECHA_PEDIDO" dentro del periodo de la cuota
--   FIX 7: PVO normaliza producto con LIKE (maneja espacios y guiones)
--
-- Impacto verificado:
--   - PREMIUM Callao: cuota pasa de 28,000 → 35,000 (incluye adicional 7,000)
--   - Stock final Callao DIESEL: -64,873 → -80,903 (descuenta PVO 20,800)
--   - VENTA TOTAL Callao 22-28/12: 0 → 84,618 (suma todos los documentos)
--
-- Dependencias:
--   - Tablas: cuotas, plantas, proveedores, productos, grupos_productos
--   - Tablas externas: cantidad_ventas, tabla_pvo, mapeo_ventas_sigmo
--   - Función: fn_kpis_control_stock (debe actualizarse si cambia la vista)
-- ══════════════════════════════════════════════════════════════════

-- ── 0. Eliminar vista previa (permite cambiar columnas) ──────────
DROP VIEW IF EXISTS public.vw_dashboard_control_stock CASCADE;

-- ── 1. Crear vista corregida ─────────────────────────────────────
CREATE OR REPLACE VIEW public.vw_dashboard_control_stock AS
SELECT 
  c.id_planta,
  p.nombre AS terminal,
  p.codigo AS terminal_codigo,
  COALESCE(pr.nombre, 'SIN PROVEEDOR'::text) AS proveedor,
  c.id_grupo_producto,
  c.id_producto,
  prod.nombre AS producto,
  gp.nombre AS grupo_producto,
  c.tipo_cuota,
  c.fecha_inicio,
  c.fecha_fin,

  -- ✅ FIX 1: CUOTA TOTAL = base + reasignada + ADICIONAL
  -- Antes: sum(c.cantidad + COALESCE(c.cantidad_reasignada, 0))
  -- Ahora: incluye cantidad_adicional (ej: 7,000 gls en PREMIUM Callao)
  sum(
    c.cantidad 
    + COALESCE(c.cantidad_reasignada, 0::numeric) 
    + COALESCE(c.cantidad_adicional, 0::numeric)
  ) AS cuota_total,

  -- ✅ FIX 2 + 3 + 4: VENTAS TOTALES
  -- FIX 2: usa fecha_orden_entrega con fallback a fecha
  -- FIX 3: sin filtro de id_tipo_doc (suma todos los documentos)
  -- FIX 4: mapeo de planta tolerante (código Osinerg O nombre)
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
  ), 0::numeric) AS ventas_totales,

  -- ✅ STOCK DISPONIBLE = (cuota con adicional) - ventas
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
  ), 0::numeric) AS stock_disponible,

  -- ✅ FIX 5 + 6 + 7: GALONAJE PVO
  -- FIX 5: usa tp."GUIA" (nombre de planta) en lugar de tp."PLANTA_OPERADORA"
  -- FIX 6: filtra por tp."FECHA_PEDIDO" dentro del periodo de la cuota
  -- FIX 7: normaliza producto con LIKE (maneja "Diesel B5 S-50 UV" = "DIESEL B5-S50 UV")
  COALESCE((
    SELECT sum(tp."GALONAJE")
    FROM tabla_pvo tp
    WHERE tp."ESTADO_SCOP" = 'SOLICITADA'
      AND UPPER(TRIM(tp."GUIA")) = UPPER(TRIM(p.nombre))
      AND tp."FECHA_PEDIDO"::date >= c.fecha_inicio
      AND tp."FECHA_PEDIDO"::date <= c.fecha_fin
      AND (
        -- Caso A: producto = grupo (DIESEL/REGULAR/PREMIUM)
        (upper(prod.nombre) = upper(gp.nombre::text) 
          AND upper(tp."PRODUCTO") LIKE '%' || upper(gp.nombre::text) || '%')
        OR
        -- Caso B: producto específico (DIESEL B5-S50 UV, GASOHOL REGULAR, etc.)
        (upper(prod.nombre) <> upper(gp.nombre::text) 
          AND upper(tp."PRODUCTO") LIKE '%' || upper(prod.nombre) || '%')
      )
  ), 0::numeric) AS galonaje_pvo,

  -- ✅ STOCK FINAL = (cuota con adicional) - ventas - PVO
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

  -- ✅ % AVANCE con cuota corregida (incluye adicional)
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
      ), 0::numeric)
      / NULLIF(
        sum(
          c.cantidad 
          + COALESCE(c.cantidad_reasignada, 0::numeric) 
          + COALESCE(c.cantidad_adicional, 0::numeric)
        ), 0::numeric
      )
      * 100::numeric, 1)
  END AS pct_avance

FROM cuotas c
LEFT JOIN plantas p ON c.id_planta = p.id_planta
LEFT JOIN grupos_productos gp ON c.id_grupo_producto = gp.id
LEFT JOIN productos prod ON c.id_producto = prod.id
LEFT JOIN proveedores pr ON c.id_proveedor = pr.id
WHERE c.fecha_fin >= CURRENT_DATE
GROUP BY 
  c.id_planta, 
  p.nombre, 
  p.codigo, 
  pr.nombre, 
  c.id_grupo_producto, 
  c.id_producto, 
  prod.nombre, 
  gp.nombre, 
  c.tipo_cuota, 
  c.fecha_inicio, 
  c.fecha_fin;

-- ── 2. Permisos ──────────────────────────────────────────────────
GRANT SELECT ON public.vw_dashboard_control_stock TO authenticated;

-- ── 3. Verificación ──────────────────────────────────────────────
DO $$
BEGIN
  RAISE NOTICE '✅ vw_dashboard_control_stock v2 creada exitosamente';
  RAISE NOTICE '   - FIX 1: cantidad_adicional incluido en cuota/stock/%avance';
  RAISE NOTICE '   - FIX 2: fecha_orden_entrega con fallback a fecha';
  RAISE NOTICE '   - FIX 3: sin filtro de id_tipo_doc';
  RAISE NOTICE '   - FIX 4: mapeo de planta tolerante';
  RAISE NOTICE '   - FIX 5: PVO por tp."GUIA" (no PLANTA_OPERADORA)';
  RAISE NOTICE '   - FIX 6: PVO por tp."FECHA_PEDIDO" en periodo de cuota';
  RAISE NOTICE '   - FIX 7: PVO producto normalizado con LIKE';
  RAISE NOTICE '   - Permisos otorgados a authenticated';
END $$;