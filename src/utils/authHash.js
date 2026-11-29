// Lee el hash/query que Supabase deja al redirigir (recovery, error o code PKCE)
export function leerHashAuth() {
  const hash = new URLSearchParams((window.location.hash || '').replace(/^#/, ''))
  const query = new URLSearchParams(window.location.search || '')

  if (hash.get('error')) {
    return {
      tipo: 'error',
      codigo: hash.get('error_code') || hash.get('error'),
      descripcion: (hash.get('error_description') || '').replace(/\+/g, ' '),
    }
  }
  if (hash.get('type') === 'recovery' || hash.get('access_token')) {
    return { tipo: 'recovery', accessToken: hash.get('access_token') }
  }
  if (query.get('code')) return { tipo: 'pkce', code: query.get('code') }
  return { tipo: 'ninguno' }
}

// Limpia el hash para que un refresh no reprocese el token/error
export function limpiarHashAuth() {
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
}