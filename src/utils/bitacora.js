import { supabase } from '../supabase'

// Esquema real de bitacora_eventos:
// id_evento (PK), id_planta, id_usuario, accion, detalles jsonb {mensaje}, fecha
export async function registrarEvento({ accion, detalle, modulo = 'seguridad', usuario_id = null, id_planta = null }) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    await supabase.from('bitacora_eventos').insert({
      id_planta: id_planta || null,
      id_usuario: usuario_id || user?.id || null,
      accion,
      detalles: { mensaje: detalle, modulo },
      fecha: new Date().toISOString(),
    })
  } catch (e) {
    console.warn('Bitácora no registrada:', e?.message)
  }
}