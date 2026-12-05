import { createApp } from './app.js';
import { checkDatabaseConnection } from './config/supabase.js';
import { env, validateRuntimeEnv } from './config/env.js';
import { startCronScheduler } from './jobs/automationService.js';

async function startServer() {
  const runtime = validateRuntimeEnv();
  if (!runtime.ok) {
    console.warn(`[LIFEOS AI] Startup warning — missing env vars: ${runtime.missing.join(', ')}`);
    if (env.nodeEnv === 'production') {
      console.error('[LIFEOS AI] Refusing to start with invalid production configuration.');
      process.exit(1);
    }
  }

  if (runtime.supabaseConfigured) {
    const db = await checkDatabaseConnection();
    if (db.connected) {
      console.log('[LIFEOS AI] Connected to Supabase PostgreSQL.');
    } else {
      console.error('[LIFEOS AI] Supabase PostgreSQL connection failed:', db.error || db.state);
      if (env.nodeEnv === 'production') {
        process.exit(1);
      }
    }
  } else {
    console.warn('[LIFEOS AI] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set. Database endpoints will return 503 until configured.');
  }

  if (env.nodeEnv !== 'test') {
    startCronScheduler();
    console.log('[LIFEOS AI] Autonomous cron scheduler initialized.');
  }

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[LIFEOS AI] Backend listening on port ${env.port} (${env.nodeEnv})`);
  });
}

startServer();
