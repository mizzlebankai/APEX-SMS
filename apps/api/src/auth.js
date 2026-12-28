import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY
const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
          persistSession: false,
        },
      })
    : null

export async function requireAuthentication(request, response, next) {
  const authorization = request.get('authorization') ?? ''
  const [scheme, accessToken, ...extraParts] = authorization.split(/\s+/)

  if (scheme !== 'Bearer' || !accessToken || extraParts.length > 0) {
    return response.status(401).json({
      error: {
        code: 'UNAUTHENTICATED',
        message: 'A valid bearer token is required.',
      },
    })
  }

  if (!supabase) {
    return response.status(503).json({
      error: {
        code: 'AUTH_NOT_CONFIGURED',
        message: 'Supabase Auth is not configured on this server.',
      },
    })
  }

  let data
  let error
  try {
    ({ data, error } = await supabase.auth.getUser(accessToken))
  } catch (verificationFailure) {
    const message =
      verificationFailure instanceof Error
        ? verificationFailure.message
        : 'Unexpected token verification failure.'
    console.error('Supabase token verification failed:', message)
    return response.status(503).json({
      error: {
        code: 'AUTH_UNAVAILABLE',
        message: 'Authentication could not be verified. Please retry.',
      },
    })
  }

  if (error) {
    if (error.status === 401 || error.status === 403) {
      return response.status(401).json({
        error: {
          code: 'INVALID_TOKEN',
          message: 'The bearer token is invalid or expired.',
        },
      })
    }

    console.error('Supabase token verification failed:', error.message)
    return response.status(503).json({
      error: {
        code: 'AUTH_UNAVAILABLE',
        message: 'Authentication could not be verified. Please retry.',
      },
    })
  }

  request.authenticatedUser = data.user
  request.accessToken = accessToken
  return next()
}

export function createUserSupabaseClient(accessToken) {
  if (!supabaseUrl || !supabaseAnonKey || !accessToken) {
    return null
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: { authorization: `Bearer ${accessToken}` },
    },
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  })
}
