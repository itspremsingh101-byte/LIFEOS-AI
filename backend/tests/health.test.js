import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.JWT_SECRET = 'test-jwt-secret-key-min-32-chars-long';
const { createApp } = await import('../src/app.js');

test('GET /api/health reports degraded readiness when the database is unconfigured', async () => {
  const app = createApp();
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 503);
  assert.equal(res.body.success, false);
  assert.equal(res.body.service, 'LIFEOS AI Backend');
  assert.equal(res.body.status, 'degraded');
  assert.equal(res.body.database.connected, false);
  assert.equal(res.body.readiness.ready, false);
});
