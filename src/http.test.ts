import assert from 'node:assert/strict';
import { test } from 'node:test';

import { QaError } from './errors.js';
import { SafeHttpClient, type FetchLike } from './http.js';

function client(fetchFn: FetchLike, overrides: Partial<{ maxResponseBytes: number; timeoutMs: number }> = {}): SafeHttpClient {
  return new SafeHttpClient(new URL('http://127.0.0.1:3000/'), {
    timeoutMs: overrides.timeoutMs ?? 500,
    maxResponseBytes: overrides.maxResponseBytes ?? 1024,
    bearerToken: 'test-token',
    fetchFn,
  });
}

test('sends a bearer token and parses JSON', async () => {
  let captured: { input: string | URL; init?: RequestInit } | undefined;
  const fetchFn: FetchLike = async (input, init) => {
    captured = { input, init };
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const result = await client(fetchFn).get<{ ok: boolean }>('/api/health');
  assert.deepEqual(result, { ok: true });
  assert.equal(new URL(String(captured?.input)).pathname, '/api/health');
  assert.equal((captured?.init?.headers as Record<string, string>).Authorization, 'Bearer test-token');
});

test('maps HTTP failures to safe retryable error codes', async () => {
  const fetchFn: FetchLike = async () => new Response('{"error":"internal_error"}', { status: 503 });
  await assert.rejects(
    () => client(fetchFn).get('/api/health'),
    (error: unknown) => error instanceof QaError && error.code === 'api_unavailable' && error.options.retryable === true,
  );
});

test('rejects oversized responses and absolute paths', async () => {
  const fetchFn: FetchLike = async () => new Response('123456789', { status: 200 });
  await assert.rejects(() => client(fetchFn, { maxResponseBytes: 4 }).get('/api/health'), /response_too_large/);
  await assert.rejects(() => client(fetchFn).get('https://other.test/health'), /invalid_api_path/);
});

test('maps an aborted request to a retryable timeout', async () => {
  const fetchFn: FetchLike = async (_input, init) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  });
  await assert.rejects(
    () => client(fetchFn, { timeoutMs: 5 }).get('/api/health'),
    (error: unknown) => error instanceof QaError && error.code === 'api_timeout' && error.options.retryable === true,
  );
});
