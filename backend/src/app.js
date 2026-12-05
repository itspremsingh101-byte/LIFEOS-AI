import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env, validateRuntimeEnv } from './config/env.js';
import { checkDatabaseConnection } from './config/supabase.js';
import authRoutes from './routes/authRoutes.js';
import memoryRoutes from './routes/memoryRoutes.js';
import goalRoutes from './routes/goalRoutes.js';
import planRoutes from './routes/planRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import progressRoutes from './routes/progressRoutes.js';
import agentRoutes from './routes/agentRoutes.js';
import reminderRoutes from './routes/reminderRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import approvalRoutes from './routes/approvalRoutes.js';
import automationRoutes from './routes/automationRoutes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.clientUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('CORS origin not allowed'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 400,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.nodeEnv === 'test',
    message: { success: false, error: 'Too many requests. Please try again shortly.' },
  });
  app.use('/api', globalLimiter);

  app.get('/api/health', async (req, res) => {
    const runtime = validateRuntimeEnv();
    const db = await checkDatabaseConnection();
    const ready = runtime.ok && db.connected;
    res.status(ready ? 200 : 503).json({
      success: ready,
      service: 'LIFEOS AI Backend',
      status: ready ? 'operational' : 'degraded',
      readiness: { ready, missingConfiguration: runtime.missing },
      timestamp: new Date().toISOString(),
      database: env.nodeEnv === 'production' && db.error
        ? { connected: false, state: db.state, engine: db.engine, error: 'Database unavailable' }
        : db,
      ai: {
        configured: runtime.aiConfigured,
        model: env.geminiModel,
      },
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/memories', memoryRoutes);
  app.use('/api/goals', goalRoutes);
  app.use('/api/plans', planRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/progress', progressRoutes);
  app.use('/api/agent', agentRoutes);
  app.use('/api/reminders', reminderRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/approvals', approvalRoutes);
  app.use('/api/automation', automationRoutes);

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: `Route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.statusCode || err.status || 500;
    const hideInternalDetails = env.nodeEnv === 'production' && status >= 500;
    if (hideInternalDetails) {
      console.error('[LIFEOS AI] Internal API error', {
        type: err.name || 'Error',
        code: err.code || 'INTERNAL_ERROR',
      });
    }
    const response = {
      success: false,
      error: hideInternalDetails ? 'An internal server error occurred.' : err.message || 'Internal server error',
    };
    if (err.code) response.code = hideInternalDetails ? 'INTERNAL_ERROR' : err.code;
    if (err.details && !hideInternalDetails) response.details = err.details;
    res.status(status).json(response);
  });

  return app;
}
