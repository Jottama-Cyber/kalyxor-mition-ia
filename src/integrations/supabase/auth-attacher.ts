import { createMiddleware } from '@tanstack/react-start'
import { supabase } from './client'

/**
 * Client-side function middleware that attaches the active Supabase session
 * as a Bearer token to every server function call. Server functions protected
 * by requireSupabaseAuth validate this token on the server.
 *
 * If the session cannot be read, the request proceeds without a header:
 * public server functions still work, and protected ones are rejected
 * server-side with 401 by requireSupabaseAuth.
 */
export const attachSupabaseAuth = createMiddleware({
  type: 'function',
}).client(async ({ next }) => {
  const { data, error } = await supabase.auth.getSession()

  if (error) {
    console.warn('[Supabase] Não foi possível recuperar a sessão de autenticação.', error)
    return next({ headers: {} })
  }

  const token = data.session?.access_token

  return next({
    headers: token
      ? { Authorization: `Bearer ${token}` }
      : {},
  })
})
