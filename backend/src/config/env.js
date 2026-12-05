import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function isConfiguredValue(val) {
  if (!val) return false;
  const trimmed = String(val).trim();
  if (!trimmed) return false;
  return !/^(your_|replace_with|<|placeholder)/i.test(trimmed);
}

function cleanCredential(val) {
  return isConfiguredValue(val) ? String(val).trim() : '';
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  supabaseUrl: cleanCredential(process.env.SUPABASE_URL),
  supabaseAnonKey: cleanCredential(process.env.SUPABASE_ANON_KEY),
  supabaseServiceRoleKey: cleanCredential(process.env.SUPABASE_SERVICE_ROLE_KEY),
  jwtSecret:
    cleanCredential(process.env.JWT_SECRET) ||
    (process.env.NODE_ENV === 'test' ? 'test-jwt-secret-key-min-32-chars-long' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: cleanCredential(process.env.GEMINI_API_KEY),
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  automationSecret: cleanCredential(process.env.AUTOMATION_SECRET),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
};

export function validateRuntimeEnv() {
  const missing = [];
  if (!isConfiguredValue(env.jwtSecret) || env.jwtSecret.length < 32) {
    missing.push('JWT_SECRET (min 32 chars)');
  }
  if (env.nodeEnv !== 'test') {
    if (!isConfiguredValue(env.supabaseUrl)) {
      missing.push('SUPABASE_URL');
    }
    if (!isConfiguredValue(env.supabaseServiceRoleKey)) {
      missing.push('SUPABASE_SERVICE_ROLE_KEY');
    }
  }
  if (env.nodeEnv === 'production') {
    const origins = env.clientUrl.split(',').map((origin) => origin.trim()).filter(Boolean);
    const secureOrigins = origins.length > 0 && !origins.includes('*') && origins.every((origin) => {
      try {
        const parsed = new URL(origin);
        return parsed.protocol === 'https:' && !['localhost', '127.0.0.1'].includes(parsed.hostname);
      } catch {
        return false;
      }
    });
    if (!process.env.CLIENT_URL?.trim() || !secureOrigins) {
      missing.push('CLIENT_URL (production HTTPS origin(s))');
    }
    if (!isConfiguredValue(env.automationSecret) || env.automationSecret.length < 32) {
      missing.push('AUTOMATION_SECRET (min 32 chars)');
    }
  }
  return {
    ok: missing.length === 0,
    missing,
    supabaseConfigured: isConfiguredValue(env.supabaseUrl) && isConfiguredValue(env.supabaseServiceRoleKey),
    aiConfigured: isConfiguredValue(env.geminiApiKey),
  };
}
