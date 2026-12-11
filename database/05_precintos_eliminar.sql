-- ══════════════════════════════════════════════════════════════════
-- 05_precintos_eliminar.sql
-- Eliminación de precintos por ADMIN_SISTEMA (módulo Consultar Precintos)
-- Aplicar en Supabase → SQL Editor
-- ══════════════════════════════════════════════════════════════════

-- ── 1. Política DELETE explícita solo para ADMIN_SISTEMA ──────────────
-- (La política "Escritura precintos" es FOR ALL y ya lo permite, pero
--  esta deja la intención documentada y permite endurecerla después.)
DROP POLICY IF EXISTS "Eliminacion precintos admin" ON public.precintos;
CREATE POLICY "Eliminacion precintos admin"
ON public.precintos FOR DELETE TO authenticated
USING ( public.es_admin() );

-- ── 2. RPC guardada con validaciones de integridad ───────────────────
CREATE OR REPLACE FUNCTION public.fn_admin_eliminar_precinto(
  p_id_precinto uuid,
  p_motivo text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_precinto record;
  v_transacciones bigint;
  v_id_usuario uuid := auth.uid();
BEGIN
  -- 🔒 Re-validación en servidor (la UI se puede saltar, esto no)
  IF NOT public.es_admin() THEN
    RAISE EXCEPTION 'Solo un administrador del sistema puede eliminar precintos';
  END IF;

  IF p_motivo IS NULL OR length(trim(p_motivo)) < 5 THEN
    RAISE EXCEPTION 'Debes indicar un motivo de eliminación (mínimo 5 caracteres)';
  END IF;

  SELECT * INTO v_precinto
  FROM public.precintos
  WHERE id_precinto = p_id_precinto;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El precinto no existe o ya fue eliminado';
  END IF;

  -- 🔗 Guardas de integridad: no romper la cadena de custodia
  IF v_precinto.estado = 'ASIGNADO' THEN
    RAISE EXCEPTION
      'El precinto % está ASIGNADO a un viaje activo. Anúlalo primero desde Registro de Viajes.',
      v_precinto.correlativo;
  END IF;

  SELECT count(*) INTO v_transacciones
  FROM public.transacciones_precintos
  WHERE id_precinto = p_id_precinto;

  IF v_transacciones > 0 THEN
    RAISE EXCEPTION
      'El precinto % tiene % movimiento(s) registrado(s). No se puede eliminar físicamente; cámbialo a estado BAJA.',
      v_precinto.correlativo, v_transacciones;
  END IF;

  -- 📝 Auditoría en bitácora (ajusta columnas al esquema real de tu bitacora)
  INSERT INTO public.bitacora (id_usuario, accion, modulo, detalle, fecha)
  VALUES (
    v_id_usuario,
    'ELIMINAR_PRECINTO',
    'Consultar Precintos',
    format('Eliminó precinto %s (planta: %s, estado: %s). Motivo: %s',
           v_precinto.correlativo,
           v_precinto.id_planta,
           v_precinto.estado,
           p_motivo),
    now()
  );

  DELETE FROM public.precintos WHERE id_precinto = p_id_precinto;

  RETURN jsonb_build_object(
    'ok', true,
    'correlativo', v_precinto.correlativo,
    'motivo', p_motivo
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_admin_eliminar_precinto(uuid, text)
  FROM public, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_eliminar_precinto(uuid, text)
  TO authenticated;