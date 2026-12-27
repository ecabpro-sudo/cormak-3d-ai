import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createService, tools } from './server.mjs';

const requestId = '11111111-1111-4111-8111-111111111111';
const jobId = '22222222-2222-4222-8222-222222222222';
const key = 'ck_live_' + '3'.repeat(64);
const generation = { request_id: requestId, expected_max_credits: 25, confirm_spend: true, prompt: 'A white ceramic mug' };
const mock = (routes, env = {}) => {
  const calls = [];
  const call = createService({
    env: { CORMAK_API_KEY: key, ...env },
    request: async (url, options) => {
      assert.equal(new URL(url).origin, 'https://api.cormak.app');
      assert.equal(options.redirect, 'error');
      const request = new URL(url);
      const route = options.method + ' ' + request.pathname + request.search;
      calls.push({ route, ...options });
      const answer = routes[route];
      assert.ok(answer, route);
      return typeof answer === 'function' ? answer() : Response.json(answer);
    },
  });
  return { call, calls };
};

test('public discovery sends no credentials and returns live-format data', async () => {
  const { call, calls } = mock({
    'GET /v1/models': { models_3d: [{ id: 'fixture' }] },
    'POST /v1/quote': { credits: 35, currency: 'ai_credits' },
  });
  assert.deepEqual(await call('list_3d_models'), { models: [{ id: 'fixture' }] });
  assert.equal((await call('quote_3d', { quality: 'medium' })).credits, 35);
  assert.deepEqual(JSON.parse(calls[1].body), { kind: '3d', quality: 'medium' });
  assert.ok(calls.every(call => !call.headers.Authorization));
});

test('account and async workflow keep the UUID on retries and return GLB status', async () => {
  const { call, calls } = mock({
    'GET /v1/account': { ai_credits: 70, ai_consent_required: false, plan: 'pro' },
    'POST /v1/3d': () => Response.json({ id: jobId, status: 'running', poll_after_seconds: 10 }, { status: 202 }),
  });
  assert.equal((await call('get_3d_credits')).ai_credits, 70);
  assert.equal((await call('generate_3d', generation)).id, jobId);
  await call('generate_3d', generation);
  assert.equal(calls[1].headers.Authorization, 'Bearer ' + key);
  assert.equal(calls[1].headers['Idempotency-Key'], requestId);
  assert.equal(calls[1].body, calls[2].body);
  assert.deepEqual(JSON.parse(calls[1].body), {
    request_id: requestId, expected_max_credits: 25, quality: 'basic', input_mode: 'prompt', prompt: generation.prompt,
  });
  const completed = { kind: '3d', id: jobId, status: 'complete', output: { url: 'https://storage.example/model.glb' } };
  const recovery = mock({
    ['GET /v1/jobs/' + jobId]: completed,
    'GET /v1/jobs?limit=100': { data: [{ kind: 'video', request_id: requestId }, { kind: '3d', id: jobId, request_id: requestId }] },
  });
  assert.deepEqual(await recovery.call('get_3d_status', { job_id: jobId }), completed);
  assert.deepEqual(await recovery.call('list_3d_jobs', { request_id: requestId }), { jobs: [{ kind: '3d', id: jobId, request_id: requestId }] });
});

test('rejects missing approval and malformed inputs without calling the API', async () => {
  const { call, calls } = mock({});
  await assert.rejects(call('generate_3d', { ...generation, confirm_spend: false }), { code: 'invalid_input' });
  await assert.rejects(call('generate_3d', { ...generation, prompt: 'x' }), { code: 'invalid_input' });
  await assert.rejects(call('get_3d_status', { job_id: '../account' }), { code: 'invalid_input' });
  assert.equal(calls.length, 0);
  const withoutKey = mock({}, { CORMAK_API_KEY: '' });
  await assert.rejects(withoutKey.call('get_3d_credits'), { code: 'missing_api_key' });
  assert.equal(withoutKey.calls.length, 0);
});

test('reads approved images and blocks traversal and escaping symlinks', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'cormak-3d-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const photos = join(directory);
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  await writeFile(join(photos, 'photo.png'), png);
  await symlink(tmpdir(), join(photos, 'outside'));
  const { call, calls } = mock({
    'POST /v1/3d': { id: jobId },
  }, { CORMAK_3D_INPUT_DIR: photos });
  for (const path of ['../photo.png', join(photos, 'photo.png'), 'outside/photo.png']) {
    await assert.rejects(call('generate_3d', { ...generation, photo_paths: [path] }), { code: 'invalid_input' });
  }
  assert.equal(calls.length, 0);
  await call('generate_3d', { ...generation, photo_paths: ['photo.png'] });
  const body = JSON.parse(calls[0].body);
  assert.equal(body.input_mode, 'photo');
  assert.deepEqual(body.images, [{ mime_type: 'image/png', data: png.toString('base64') }]);
});

test('errors expose retry timing and preserve the request ID', async () => {
  const { call } = mock({
    'POST /v1/3d': () => Response.json({ error: { code: 'rate_limit_reached' } }, { status: 429, headers: { 'Retry-After': '60' } }),
  });
  await assert.rejects(call('generate_3d', generation), {
    code: 'rate_limit_reached', details: { request_id: requestId, retry_after_seconds: 60 },
  });
  const ambiguous = createService({ env: { CORMAK_API_KEY: key }, request: async () => { throw new Error('connection lost'); } });
  await assert.rejects(ambiguous('generate_3d', generation), { code: 'service_unavailable', details: { request_id: requestId } });
});

test('standalone stdio server initializes and advertises six tools, including via a symlink', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'cormak-stdio-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const primary = fileURLToPath(new URL('./server.mjs', import.meta.url));
  const kimi = fileURLToPath(new URL('./kimi/server.mjs', import.meta.url));
  const link = join(directory, 'linked-server.mjs');
  await symlink(primary, link);
  for (const program of [primary, kimi, link]) {
    const proc = spawnSync(process.execPath, [program], {
      encoding: 'utf8',
      input: [
        JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }),
        JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
        JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      ].join('\n') + '\n',
    });
    assert.equal(proc.status, 0, proc.stderr);
    const replies = proc.stdout.trim().split('\n').map(JSON.parse);
    assert.equal(replies.length, 2);
    assert.equal(replies[0].result.protocolVersion, '2025-06-18');
    assert.deepEqual(replies[1].result.tools, tools);
  }
});
