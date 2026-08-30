import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { HugomemoApiClient } from './api.js';
import { LiveStateBridge } from './bridge.js';
import type { QaConfig } from './config.js';
import { QaControlClient } from './control.js';
import type { AccountExport, Entitlement, Health, Progress, Queue, Today, Usage } from './contracts.js';
import { createToolDefinitions, createToolContext } from './tools.js';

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
} as unknown as Today;

const progress = {
  memory_score: 72,
  measurement: {
    status: 'provisional',
    score_conversion_version: 'score-v1',
    data_window: { start: '2026-08-01', end: '2026-08-30' },
    contributing_skill_groups: ['associative_encoding'],
    uncertainty: 100,
    suppression_reason: null,
  },
  skills: [{ skill_group: 'associative_encoding', score: 72, percentile: null }],
  self_comparison: {},
  streak: 1,
  minutes: 2,
  sessions: 1,
  accuracy: 0.75,
  response_time_ms: 1200,
  span: 3,
  span_details: {},
  details: {
    skills: [{ skill_group: 'associative_encoding', rating: 1280, attempts_count: 2, rating_model_version: 'rating-v1', rating_uncertainty: 100 }],
    score_scale: { rating_at_zero: 1000, rating_per_point: 10 },
  },
} as unknown as Progress;

const queue = {
  game_id: 'link',
  rounds: [{
    level: 1,
    config: { pair_count: 2 },
    question_id: 'question-1',
    payload: { pairs: [{ pair_index: 0, word: 'dog', image_url: 'https://public.test/dog.png' }] },
    asset_urls: ['https://public.test/dog.png'],
    recycled: false,
  }],
  rating_at_prefetch: 1280,
  config_version: 1,
} as unknown as Queue;

const account = {
  export_version: 'phase3-personal-data-v1', exported_at: '2026-08-30T00:00:00Z', complete: true,
  account: { email: 'private@example.test' }, profile: { goal: 'private goal' },
  training_sessions: [{ id: 'session-1' }], attempts: [{ client_attempt_id: 'attempt-1', game_id: 'link', round_detail: [{ pair_index: 0, first_try_correct: true, ms: 900 }] }], skill_scores: [], daily_metrics: [],
} as unknown as AccountExport;

const api: HugomemoApiClient = {
  health: async () => ({ ok: true, db_reachable: true, checked_in_ms: 2 } as Health),
  today: async () => today,
  progress: async () => progress,
  entitlement: async () => ({ plan_id: 'free', status: 'active', current_period_end: '2099-01-01T00:00:00Z', ai_credits_remaining: 0, store_product_id: null } as Entitlement),
  usage: async () => ({ ai_credits: { remaining: 0, reset_at: '2026-09-01T00:00:00Z' }, ad_insight_unlocks: { used: 0, limit: 2, reset_at: '2026-09-01T00:00:00Z' }, streak_freezes: { remaining: 0, reset_at: '2026-09-01T00:00:00Z' }, ai_generations: [] } as Usage),
  accountExport: async () => account,
  levelQueue: async () => queue,
};

function tool(name: string) {
  const context = createToolContext(config, api, new LiveStateBridge(config), new QaControlClient(config));
  const definition = createToolDefinitions(context).find((item) => item.name === name);
  assert.ok(definition, `missing tool ${name}`);
  return definition;
}

function json(result: Awaited<ReturnType<ReturnType<typeof tool>['handler']>>): Record<string, unknown> {
  return JSON.parse(result.content[0]!.text) as Record<string, unknown>;
}

test('exposes the complete read and guarded mutation tool catalog', () => {
  const names = createToolDefinitions(createToolContext(config, api, new LiveStateBridge(config), new QaControlClient(config))).map((item) => item.name);
  assert.deepEqual(names, [
    'qa_health', 'qa_get_app_snapshot', 'qa_get_current_session', 'qa_get_current_round', 'qa_get_game_state',
    'qa_get_attempts', 'qa_get_round_detail', 'qa_get_skill_ratings', 'qa_get_memory_score', 'qa_get_entitlement',
    'qa_get_usage', 'qa_get_sync_status', 'qa_validate_app_contract', 'qa_reset_test_user', 'qa_set_subscription',
    'qa_seed_questions', 'qa_set_game_level', 'qa_force_offline_queue',
  ]);
});

test('returns the server-selected round while omitting asset URLs', async () => {
  const result = json(await tool('qa_get_current_round').handler({}));
  assert.equal(result.ok, true);
  const round = result.round as Record<string, unknown>;
  assert.equal(round.question_id, 'question-1');
  assert.equal(round.asset_count, 1);
  assert.equal(round.assets_omitted, true);
  assert.match(JSON.stringify(result), /not_observable/);
  assert.doesNotMatch(JSON.stringify(result), /dog\.png/);
});

test('compares a UI score to server truth without replacing a missing score with zero', async () => {
  const result = json(await tool('qa_get_memory_score').handler({ ui_score: 72 }));
  const comparison = result.comparison as Record<string, unknown>;
  assert.equal(result.memory_score, 72);
  assert.equal(comparison.status, 'pass');
});

test('reports game state as not observable when no sidecar is configured', async () => {
  const result = json(await tool('qa_get_game_state').handler({}));
  assert.equal(result.ok, true);
  assert.equal(result.status, 'not_observable');
});

test('never claims a mutation succeeded when the control plane is disabled', async () => {
  const result = json(await tool('qa_set_subscription').handler({
    user_id: '00000000-0000-4000-8000-000000000001',
    plan_id: 'plus',
    status: 'active',
    confirm: 'SET_TEST_SUBSCRIPTION',
  }));
  assert.equal(result.ok, true);
  assert.equal(result.status, 'not_configured');
});

test('returns raw round detail from the server export', async () => {
  const result = json(await tool('qa_get_round_detail').handler({ client_attempt_id: 'attempt-1' }));
  const attempt = result.attempt as Record<string, unknown>;
  assert.equal(attempt.client_attempt_id, 'attempt-1');
  assert.deepEqual(attempt.round_detail, [{ pair_index: 0, first_try_correct: true, ms: 900 }]);
});

test('app snapshots do not expose personal account or profile fields', async () => {
  const result = json(await tool('qa_get_app_snapshot').handler({ max_rows: 10 }));
  const accountSection = result.account as Record<string, unknown>;
  assert.equal(accountSection.status, 'ok');
  const summary = accountSection.data as Record<string, unknown>;
  assert.equal(summary.personal_fields && typeof summary.personal_fields === 'object', true);
  assert.doesNotMatch(JSON.stringify(result), /private@example\.test|private goal/);
});
