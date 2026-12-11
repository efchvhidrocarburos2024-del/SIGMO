-- ═══════════════════════════════════════════════════════════════
-- 04_vista_viajes_completa.sql (aplicación + mejoras)
-- Ejecutar en Supabase → SQL Editor
-- ═══════════════════════════════════════════════════════════════

-- Por si existe una versión vieja con otras columnas (CREATE OR REPLACE
-- falla si cambia la lista de columnas)
DROP VIEW IF EXISTS vista_viajes_completa;

-- ══ VISTA v3: GALONAJE es numeric → SUM directo sin regex ══
CREATE VIEW vista_viajes_completa
WITH (security_invoker = true)   -- ✅ mejora: respeta el RLS del usuario que consulta
AS
SELECT 
    t.id_transaccion,
    t.id_planta,
    t.scop,
    t.tipo_venta,
    t.cantidad_precintos,
    t.estado,
    t.fecha_asignacion,
    t.observaciones,
    p.nombre  AS planta_nombre,
    p.codigo  AS planta_codigo,
    u.email   AS usuario_email,
    -- Rango de correlativos (primero y último del viaje)
    (SELECT MIN(pr.correlativo) 
     FROM transacciones_precintos tp 
     JOIN precintos pr ON tp.id_precinto = pr.id_precinto 
     WHERE tp.id_transaccion = t.id_transaccion) AS correlativo_del,
    (SELECT MAX(pr.correlativo) 
     FROM transacciones_precintos tp 
     JOIN precintos pr ON tp.id_precinto = pr.id_precinto 
     WHERE tp.id_transaccion = t.id_transaccion) AS correlativo_al,
    -- Productos asociados (solo Terceros)
    CASE 
        WHEN t.tipo_venta = 'TERCEROS' THEN
            (SELECT json_agg(json_build_object('producto', pv."PRODUCTO", 'galonaje', pv."GALONAJE"))
             FROM tabla_pvo pv 
             WHERE pv."SCOP" = t.scop)
        ELSE NULL
    END AS productos_json,
    -- ✅ Corregido: GALONAJE ya es numeric → SUM directo
    CASE 
        WHEN t.tipo_venta = 'TERCEROS' THEN
            (SELECT SUM(pv."GALONAJE")
             FROM tabla_pvo pv 
             WHERE pv."SCOP" = t.scop)
        ELSE NULL
    END AS galonaje_total
FROM transacciones t
LEFT JOIN plantas  p ON t.id_planta  = p.id_planta
LEFT JOIN usuarios u ON t.id_usuario = u.id_usuario;

-- Permisos de lectura para el frontend autenticado
GRANT SELECT ON vista_viajes_completa TO authenticated;

-- Índices de apoyo
CREATE INDEX IF NOT EXISTS idx_transacciones_scop    ON transacciones(scop);
CREATE INDEX IF NOT EXISTS idx_transacciones_estado  ON transacciones(estado);
CREATE INDEX IF NOT EXISTS idx_transacciones_tipo    ON transacciones(tipo_venta);
CREATE INDEX IF NOT EXISTS idx_transacciones_fecha   ON transacciones(fecha_asignacion DESC);
CREATE INDEX IF NOT EXISTS idx_transacciones_planta  ON transacciones(id_planta);
CREATE INDEX IF NOT EXISTS idx_transacciones_usuario ON transacciones(id_usuario);

-- ══ RPC de conteo (la usa el frontend antes de cada página) ══
CREATE OR REPLACE FUNCTION fn_contar_viajes_filtrados(
    p_planta_id UUID DEFAULT NULL,
    p_estado TEXT DEFAULT NULL,
    p_tipo_venta TEXT DEFAULT NULL,
    p_scop TEXT DEFAULT NULL,
    p_usuario_email TEXT DEFAULT NULL,
    p_fecha_desde TIMESTAMPTZ DEFAULT NULL,
    p_fecha_hasta TIMESTAMPTZ DEFAULT NULL
)
RETURNS BIGINT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_count BIGINT;
BEGIN
    SELECT COUNT(*)
    INTO v_count
    FROM vista_viajes_completa v
    WHERE 
        (p_planta_id IS NULL OR v.id_planta = p_planta_id)
        AND (p_estado IS NULL OR p_estado = 'TODOS' OR v.estado = p_estado)
        AND (p_tipo_venta IS NULL OR p_tipo_venta = 'TODOS' OR v.tipo_venta = p_tipo_venta)
        AND (p_scop IS NULL OR v.scop ILIKE '%' || p_scop || '%')
        AND (p_usuario_email IS NULL OR v.usuario_email ILIKE '%' || p_usuario_email || '%')
        AND (p_fecha_desde IS NULL OR v.fecha_asignacion >= p_fecha_desde)
        AND (p_fecha_hasta IS NULL OR v.fecha_asignacion <= p_fecha_hasta);
    
    RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION fn_contar_viajes_filtrados TO authenticated;