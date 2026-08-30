import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HugomemoApi } from './api.js';
import type { QaConfig } from './config.js';
import { QaError } from './errors.js';
import type { FetchLike } from './http.js';

const config: QaConfig = {
  apiBaseUrl: new URL('http://127.0.0.1:3000/'),
  apiAccessToken: 'test-token',
  environment: 'test',
  requestTimeoutMs: 500,
  maxResponseBytes: 1024 * 1024,
  stateMaxAgeMs: 5_000,
  allowMutations: false,
  allowRemoteControl: false,
  artifactRoot: '/tmp/hugomemo-qa-tests',
};

const today = {
  date: '2026-08-30',
  session_id: 'session-1',
  rounds_completed: 0,
  duration_seconds: 0,
  is_valid: false,
  expected_duration_seconds: 120,
  skills: ['associative_encoding', 'visuospatial_memory'],
  games: ['link', 'mask'],
  streak: 1,
  weekly_goal: { completed: 0, target: 3 },
  valid_session: { rounds_required: 2, duration_seconds_required: 120, idle_timeout_seconds: 30 },
};

const queue = {
  game_id: 'link',
  rounds: [{ level: 1, config: { pair_count: 1 }, question_id: 'question-1', payload: { pairs: [] }, asset_urls: [], recycled: false }],
  rating_at_prefetch: 1200,
  config_version: 1,
};

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), { status: 200, headers: { 'content-type': 'application/json' } });
}

test('uses the authenticated API contract and expected endpoint paths', async () => {
  const paths: string[] = [];
  const fetchFn: FetchLike = async (input, init) => {
    paths.push(new URL(String(input)).pathname);
    const path = new URL(String(input)).pathname;
    if (path !== '/api/health') {
      assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer test-token');
    }
    if (path === '/api/health') return jsonResponse({ ok: true, db_reachable: true, checked_in_ms: 1 });
    if (path === '/api/today') return jsonResponse(today);
    if (path === '/api/games/link/level-queue') return jsonResponse(queue);
    return new Response('{}', { status: 404 });
  };
  const api = new HugomemoApi(config, fetchFn);
  assert.equal((await api.health()).ok, true);
  assert.equal((await api.today()).session_id, 'session-1');
  assert.equal((await api.levelQueue('link')).rounds[0]?.question_id, 'question-1');
  assert.deepEqual(paths, ['/api/health', '/api/today', '/api/games/link/level-queue']);
});

test('does not attempt a protected request without a token', async () => {
  const noToken = { ...config, apiAccessToken: undefined };
  const api = new HugomemoApi(noToken, async () => jsonResponse(today));
  await assert.rejects(
    () => api.today(),
    (error: unknown) => error instanceof QaError && error.code === 'api_access_token_missing',
  );
});
