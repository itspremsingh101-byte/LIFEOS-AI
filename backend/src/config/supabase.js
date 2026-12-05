import { createClient } from '@supabase/supabase-js';
import { env, validateRuntimeEnv } from './env.js';
import { AppError } from '../utils/errors.js';

let cachedAdminClient = null;
let testClientOverride = null;

/**
 * Allows integration tests (NODE_ENV === 'test') to inject a PostgreSQL-backed
 * Supabase query client without exposing any in-memory fallback in production.
 */
export function setSupabaseTestClient(client) {
  if (env.nodeEnv === 'production') {
    throw new Error('Test database client override is strictly forbidden in production.');
  }
  testClientOverride = client;
}

export function getSupabaseAdmin() {
  if (env.nodeEnv === 'test' && testClientOverride) {
    return testClientOverride;
  }

  const runtime = validateRuntimeEnv();
  if (!runtime.supabaseConfigured) {
    throw new AppError(
      'Supabase PostgreSQL is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env.',
      503,
      'DATABASE_NOT_CONFIGURED'
    );
  }

  if (!cachedAdminClient) {
    cachedAdminClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return cachedAdminClient;
}

export async function checkDatabaseConnection() {
  if (env.nodeEnv === 'test' && testClientOverride) {
    const { error } = await testClientOverride.from('users').select('id').limit(1);
    return {
      connected: !error,
      state: error ? 'error' : 'connected',
      engine: 'postgresql',
      ...(error ? { error: error.message } : {}),
    };
  }

  const runtime = validateRuntimeEnv();
  if (!runtime.supabaseConfigured) {
    return {
      connected: false,
      state: 'unconfigured',
      engine: 'supabase_postgresql',
    };
  }

  try {
    const client = getSupabaseAdmin();
    const { error } = await client.from('users').select('id').limit(1);
    if (error) {
      return {
        connected: false,
        state: 'error',
        engine: 'supabase_postgresql',
        error: error.message,
      };
    }
    return {
      connected: true,
      state: 'connected',
      engine: 'supabase_postgresql',
    };
  } catch (err) {
    return {
      connected: false,
      state: 'error',
      engine: 'supabase_postgresql',
      error: err.message,
    };
  }
}
