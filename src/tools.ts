import { z } from 'zod';

import { type HugomemoApiClient } from './api.js';
import { type LiveStateBridge } from './bridge.js';
import { type QaConfig } from './config.js';
import { type QaControlClient } from './control.js';
import { QaError, publicError } from './errors.js';
import { redact, safeJson } from './redaction.js';
import type { ToolContext, ToolDefinition, ToolResult } from './types.js';

const emptySchema = { type: 'object', additionalProperties: false } as const;
const gameIds = ['link', 'mask', 'math', 'logic'] as const;

const snapshotArgs = z.object({ max_rows: z.number().int().min(1).max(10_000).optional() }).strict();
const attemptsArgs = z.object({ limit: z.number().int().min(1).max(500).optional() }).strict();
const roundArgs = z.object({ client_attempt_id: z.string().min(1).optional(), limit: z.number().int().min(1).max(500).optional() }).strict();
const currentRoundArgs = z.object({ game_id: z.enum(gameIds).optional() }).strict();
const memoryScoreArgs = z.object({ ui_score: z.number().min(0).max(100).optional(), tolerance: z.number().min(0).max(5).optional() }).strict();
const resetArgs = z.object({ user_id: z.string().uuid(), confirm: z.literal('RESET_TEST_USER') }).strict();
const subscriptionArgs = z.object({
  user_id: z.string().uuid(),
  plan_id: z.enum(['free', 'plus', 'pro']),
  status: z.enum(['active', 'trialing', 'grace_period', 'account_hold', 'canceled']),
  confirm: z.literal('SET_TEST_SUBSCRIPTION'),
}).strict();
const seedArgs = z.object({
  game_id: z.enum(gameIds).optional(),
  levels: z.array(z.number().int().min(1).max(40)).max(40).optional(),
  confirm: z.literal('SEED_TEST_DATA'),
}).strict();
const levelArgs = z.object({
  game_id: z.enum(gameIds),
  level: z.number().int().min(1).max(40),
  config: z.record(z.string(), z.unknown()),
  confirm: z.literal('SET_TEST_LEVEL'),
}).strict();
const offlineArgs = z.object({
  mode: z.enum(['online', 'offline']),
  user_id: z.string().uuid().optional(),
  confirm: z.literal('SET_TEST_OFFLINE_MODE'),
}).strict();

const TOOL_INPUTS = {
  qa_health: emptySchema,
  qa_get_app_snapshot: {
    type: 'object',
    properties: { max_rows: { type: 'integer', minimum: 1, maximum: 10_000 } },
    additionalProperties: false,
  },
  qa_get_current_session: emptySchema,
  qa_get_current_round: {
    type: 'object',
    properties: { game_id: { type: 'string', enum: [...gameIds] } },
    additionalProperties: false,
  },
  qa_get_game_state: emptySchema,
  qa_get_attempts: {
    type: 'object',
    properties: { limit: { type: 'integer', minimum: 1, maximum: 500 } },
    additionalProperties: false,
  },
  qa_get_round_detail: {
    type: 'object',
    properties: {
      client_attempt_id: { type: 'string', minLength: 1 },
      limit: { type: 'integer', minimum: 1, maximum: 500 },
    },
    additionalProperties: false,
  },
  qa_get_skill_ratings: emptySchema,
  qa_get_memory_score: {
    type: 'object',
    properties: {
      ui_score: { type: 'number', minimum: 0, maximum: 100 },
      tolerance: { type: 'number', minimum: 0, maximum: 5 },
    },
    additionalProperties: false,
  },
  qa_get_entitlement: emptySchema,
  qa_get_usage: emptySchema,
  qa_get_sync_status: {
    type: 'object',
    properties: { limit: { type: 'integer', minimum: 1, maximum: 500 } },
    additionalProperties: false,
  },
  qa_validate_app_contract: emptySchema,
  qa_reset_test_user: {
    type: 'object',
    required: ['user_id', 'confirm'],
    properties: { user_id: { type: 'string', format: 'uuid' }, confirm: { type: 'string', const: 'RESET_TEST_USER' } },
    additionalProperties: false,
  },
  qa_set_subscription: {
    type: 'object',
    required: ['user_id', 'plan_id', 'status', 'confirm'],
    properties: {
      user_id: { type: 'string', format: 'uuid' },
      plan_id: { type: 'string', enum: ['free', 'plus', 'pro'] },
      status: { type: 'string', enum: ['active', 'trialing', 'grace_period', 'account_hold', 'canceled'] },
      confirm: { type: 'string', const: 'SET_TEST_SUBSCRIPTION' },
    },
    additionalProperties: false,
  },
  qa_seed_questions: {
    type: 'object',
    required: ['confirm'],
    properties: {
      game_id: { type: 'string', enum: [...gameIds] },
      levels: { type: 'array', items: { type: 'integer', minimum: 1, maximum: 40 }, maxItems: 40 },
      confirm: { type: 'string', const: 'SEED_TEST_DATA' },
    },
    additionalProperties: false,
  },
  qa_set_game_level: {
    type: 'object',
    required: ['game_id', 'level', 'config', 'confirm'],
    properties: {
      game_id: { type: 'string', enum: [...gameIds] },
      level: { type: 'integer', minimum: 1, maximum: 40 },
      config: { type: 'object' },
      confirm: { type: 'string', const: 'SET_TEST_LEVEL' },
    },
    additionalProperties: false,
  },
  qa_force_offline_queue: {
    type: 'object',
    required: ['mode', 'confirm'],
    properties: {
      mode: { type: 'string', enum: ['online', 'offline'] },
      user_id: { type: 'string', format: 'uuid' },
      confirm: { type: 'string', const: 'SET_TEST_OFFLINE_MODE' },
    },
    additionalProperties: false,
  },
} satisfies Record<string, Record<string, unknown>>;

function ok(data: Record<string, unknown>): ToolResult {
  const safe = redact({ ok: true, ...data });
  const structuredContent = (safe && typeof safe === 'object' && !Array.isArray(safe))
    ? safe as Record<string, unknown>
    : { value: safe };
  return {
    content: [{ type: 'text', text: safeJson(safe) }],
    structuredContent,
  };
}

function failed(error: unknown, hint?: string): ToolResult {
  const publicFailure = publicError(error);
  return ok({
    ok: false,
    error: publicFailure,
    ...(hint ? { hint } : {}),
  });
}

function invalidArguments(): QaError {
  return new QaError('invalid_tool_arguments');
}

function parseArgs<T>(schema: z.ZodType<T>, args: Record<string, unknown>): T {
  const parsed = schema.safeParse(args);
  if (!parsed.success) throw invalidArguments();
  return parsed.data;
}

async function guarded(handler: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await handler();
  } catch (error) {
    return failed(error);
  }
}

function now(): string {
  return new Date().toISOString();
}

type SectionResult =
  | { status: 'ok'; data: unknown }
  | { status: 'error'; error: ReturnType<typeof publicError> };

function section<T>(promise: Promise<T>): Promise<SectionResult> {
  return promise
    .then((data): SectionResult => ({ status: 'ok', data }))
    .catch((error: unknown) => ({ status: 'error', error: publicError(error) }));
}

function chooseGame(today: Awaited<ReturnType<HugomemoApiClient['today']>>, requested?: string): string {
  if (requested) return requested;
  const planIndex = Math.min(today.rounds_completed, (today.daily_plan?.length ?? today.games.length) - 1);
  return today.daily_plan?.[Math.max(planIndex, 0)]?.game_id ?? today.games[Math.max(planIndex, 0)] ?? today.games[0] ?? '';
}

function sanitizeRound(round: Record<string, unknown>): Record<string, unknown> {
  const payload = sanitizeRoundValue(round.payload, 'payload');
  const assetUrls = Array.isArray(round.asset_urls) ? round.asset_urls : [];
  return {
    level: round.level,
    question_id: round.question_id,
    config: sanitizeRoundValue(round.config, 'config'),
    payload,
    asset_count: assetUrls.length,
    assets_omitted: true,
    recycled: round.recycled,
  };
}

function sanitizeRoundValue(value: unknown, key: string): unknown {
  if (/asset_urls|image_url|image_uri|uri|url$/i.test(key)) {
    return '[omitted]';
  }
  if (Array.isArray(value)) return value.map((entry) => sanitizeRoundValue(entry, key));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, childValue]) => [childKey, sanitizeRoundValue(childValue, childKey)]),
    );
  }
  return value;
}

function sanitizeAttempt(attempt: Record<string, unknown>): Record<string, unknown> {
  const safeAttempt = { ...attempt };
  delete safeAttempt.user_id;
  return sanitizeRoundValue(safeAttempt, 'attempt') as Record<string, unknown>;
}

function summarizeAccountExport(exported: Awaited<ReturnType<HugomemoApiClient['accountExport']>>): Record<string, unknown> {
  const collectionNames = [
    'training_sessions', 'attempts', 'skill_scores', 'daily_metrics', 'daily_metric_calculation_runs',
    'training_plans', 'ai_reports', 'documents', 'memory_decks', 'review_state', 'review_events',
    'milestones', 'referrals', 'ai_facts_manifests', 'ai_generation_feedback',
  ] as const;
  const counts = Object.fromEntries(collectionNames.map((name) => {
    const collection = exported[name];
    return [name, Array.isArray(collection) ? collection.length : 0];
  }));
  const latestAttempt = exported.attempts.at(-1);
  const latestSession = exported.training_sessions.at(-1);
  return {
    export_version: exported.export_version,
    exported_at: exported.exported_at,
    complete: exported.complete,
    counts,
    latest_attempt: latestAttempt ? sanitizeAttempt(latestAttempt) : null,
    latest_session: latestSession ? sanitizeRoundValue(latestSession, 'session') : null,
    personal_fields: { status: 'omitted', reason: 'Account export contains personal/content data not needed for QA assertions.' },
  };
}

function testIdsFor(gameId: string): Record<string, unknown> {
  const common = { game_screen: `game-${gameId === 'link' ? 'associative' : gameId === 'mask' ? 'visuospatial' : gameId === 'math' ? 'working-memory' : 'logical-memory'}-screen` };
  if (gameId === 'link') return { ...common, target_pattern: 'associative-target-{pair_index}', card_accessibility: 'localized image-option label' };
  if (gameId === 'mask') return { ...common, cell_accessibility: 'localized visuospatial cell label' };
  if (gameId === 'math') return { ...common, option_accessibility: 'localized math answer-option label' };
  return { ...common, phase_progress: 'logical-phase-progress', option_accessibility: 'localized logical element label' };
}

export function createToolDefinitions(context: ToolContext): ToolDefinition[] {
  const { api, bridge, control, config } = context;
  const definitions: ToolDefinition[] = [
    {
      name: 'qa_health',
      description: 'Read-only Hugomemo API/database health. Does not require a user token.',
      inputSchema: TOOL_INPUTS.qa_health,
      handler: () => guarded(async () => {
        const health = await api.health();
        return ok({ checked_at: now(), health, status: health.ok ? 'healthy' : 'degraded' });
      }),
    },
    {
      name: 'qa_get_app_snapshot',
      description: 'Fetch a bounded server-truth snapshot for Today, Progress, entitlement, usage, and account data.',
      inputSchema: TOOL_INPUTS.qa_get_app_snapshot,
      handler: (args) => guarded(async () => {
        const { max_rows = 100 } = parseArgs(snapshotArgs, args);
        const [today, progress, entitlement, usage, account] = await Promise.all([
          section(api.today()),
          section(api.progress()),
          section(api.entitlement()),
          section(api.usage()),
          section(api.accountExport(max_rows).then(summarizeAccountExport)),
        ]);
        return ok({ source: 'hugomemo_api', fetched_at: now(), today, progress, entitlement, usage, account });
      }),
    },
    {
      name: 'qa_get_current_session',
      description: 'Read the authenticated server session from Today, including validity and progress counters.',
      inputSchema: TOOL_INPUTS.qa_get_current_session,
      handler: () => guarded(async () => {
        const today = await api.today();
        return ok({ source: 'hugomemo_api', fetched_at: now(), session: {
          session_id: today.session_id,
          date: today.date,
          rounds_completed: today.rounds_completed,
          duration_seconds: today.duration_seconds,
          is_valid: today.is_valid,
          expected_duration_seconds: today.expected_duration_seconds,
          valid_session: today.valid_session,
          daily_plan: today.daily_plan ?? null,
        } });
      }),
    },
    {
      name: 'qa_get_current_round',
      description: 'Read the next server-selected queue round. This is not a claim about the active UI round.',
      inputSchema: TOOL_INPUTS.qa_get_current_round,
      handler: (args) => guarded(async () => {
        const { game_id: requestedGame } = parseArgs(currentRoundArgs, args);
        const today = await api.today();
        const selectedGame = chooseGame(today, requestedGame);
        if (!selectedGame) throw new QaError('server_has_no_playable_game');
        const queue = await api.levelQueue(selectedGame);
        const round = queue.rounds[0];
        if (!round) throw new QaError('server_queue_empty');
        return ok({
          source: 'hugomemo_api',
          fetched_at: now(),
          active_ui_round: { status: 'not_observable', reason: 'Android MCP exposes UI controls; it does not expose the in-process round object.' },
          session_id: today.session_id,
          selected_game: queue.game_id,
          queue: { rating_at_prefetch: queue.rating_at_prefetch, config_version: queue.config_version ?? null, rounds_available: queue.rounds.length },
          round: sanitizeRound(round),
          test_ids: testIdsFor(queue.game_id),
        });
      }),
    },
    {
      name: 'qa_get_game_state',
      description: 'Read optional instrumented live game state; returns not_observable when no sidecar/bridge is configured.',
      inputSchema: TOOL_INPUTS.qa_get_game_state,
      handler: () => guarded(async () => {
        try {
          const state = await bridge.read();
          return ok({ source: config.stateFile ? 'state_sidecar' : 'state_bridge', fetched_at: now(), state });
        } catch (error) {
          if (error instanceof QaError && ['live_state_not_configured', 'live_state_unavailable'].includes(error.code)) {
            return ok({ status: 'not_observable', source: 'none', reason: 'No app-side JS/SQLite state sidecar or bridge is configured.' });
          }
          throw error;
        }
      }),
    },
    {
      name: 'qa_get_attempts',
      description: 'Read recent server-owned attempts from the complete account export; raw round details are retained.',
      inputSchema: TOOL_INPUTS.qa_get_attempts,
      handler: (args) => guarded(async () => {
        const { limit = 50 } = parseArgs(attemptsArgs, args);
        const exported = await api.accountExport(Math.max(limit, 100));
        const attempts = exported.attempts.slice(-limit).map(sanitizeAttempt);
        return ok({ source: 'hugomemo_api.account_export', fetched_at: now(), count: attempts.length, attempts });
      }),
    },
    {
      name: 'qa_get_round_detail',
      description: 'Find one exact server attempt by client_attempt_id, or return the most recent bounded attempt.',
      inputSchema: TOOL_INPUTS.qa_get_round_detail,
      handler: (args) => guarded(async () => {
        const { client_attempt_id: requestedId, limit = 100 } = parseArgs(roundArgs, args);
        const exported = await api.accountExport(Math.max(limit, 100));
        const attempts = exported.attempts.map(sanitizeAttempt);
        const attempt = requestedId
          ? attempts.find((item) => item.client_attempt_id === requestedId)
          : attempts.at(-1);
        if (!attempt) throw new QaError('attempt_not_found');
        return ok({ source: 'hugomemo_api.account_export', fetched_at: now(), attempt });
      }),
    },
    {
      name: 'qa_get_skill_ratings',
      description: 'Read raw skill ratings, attempt counts, uncertainty, and the score conversion source.',
      inputSchema: TOOL_INPUTS.qa_get_skill_ratings,
      handler: () => guarded(async () => {
        const progress = await api.progress();
        return ok({ source: 'hugomemo_api.progress', fetched_at: now(), skills: progress.details.skills, score_scale: progress.details.score_scale, measurement: progress.measurement });
      }),
    },
    {
      name: 'qa_get_memory_score',
      description: 'Read the server memory score without inventing zero; optionally compare a score observed in the UI.',
      inputSchema: TOOL_INPUTS.qa_get_memory_score,
      handler: (args) => guarded(async () => {
        const { ui_score: uiScore, tolerance = 0 } = parseArgs(memoryScoreArgs, args);
        const progress = await api.progress();
        const serverScore = progress.memory_score;
        const comparison = uiScore === undefined || serverScore === null
          ? { status: 'not_comparable', reason: serverScore === null ? 'server_score_unavailable' : 'ui_score_not_supplied' }
          : { status: Math.abs(uiScore - serverScore) <= tolerance ? 'pass' : 'fail', ui_score: uiScore, server_score: serverScore, tolerance };
        return ok({ source: 'hugomemo_api.progress', fetched_at: now(), memory_score: serverScore, measurement: progress.measurement, comparison });
      }),
    },
    {
      name: 'qa_get_entitlement',
      description: 'Read server-authoritative plan, status, billing product identity, and AI credits.',
      inputSchema: TOOL_INPUTS.qa_get_entitlement,
      handler: () => guarded(async () => ok({ source: 'hugomemo_api.entitlement', fetched_at: now(), entitlement: await api.entitlement() })),
    },
    {
      name: 'qa_get_usage',
      description: 'Read the separate AI-credit, rewarded-insight, streak-freeze, and bounded AI activity ledgers.',
      inputSchema: TOOL_INPUTS.qa_get_usage,
      handler: () => guarded(async () => ok({ source: 'hugomemo_api.usage', fetched_at: now(), usage: await api.usage() })),
    },
    {
      name: 'qa_get_sync_status',
      description: 'Report server attempt/session evidence and clearly identify whether the local SQLite queue is observable.',
      inputSchema: TOOL_INPUTS.qa_get_sync_status,
      handler: (args) => guarded(async () => {
        const { limit = 100 } = parseArgs(attemptsArgs, args);
        const [today, exported] = await Promise.all([api.today(), api.accountExport(Math.max(limit, 100))]);
        let localQueue: Record<string, unknown>;
        try {
          const state = await bridge.read();
          localQueue = state.offline_queue
            ? { status: 'observed', ...state.offline_queue }
            : { status: 'not_observable', reason: 'The configured state channel has no offline_queue section.' };
        } catch (error) {
          if (error instanceof QaError && ['live_state_not_configured', 'live_state_unavailable'].includes(error.code)) {
            localQueue = { status: 'not_observable', reason: 'React Native SQLite is on the emulator; configure a state sidecar/bridge to inspect it.' };
          } else {
            throw error;
          }
        }
        return ok({ source: 'hugomemo_api', fetched_at: now(), server: {
          session_id: today.session_id,
          rounds_completed: today.rounds_completed,
          attempts_visible: exported.attempts.length,
          sessions_visible: exported.training_sessions.length,
        }, local_queue: localQueue });
      }),
    },
    {
      name: 'qa_validate_app_contract',
      description: 'Run bounded read-only contract checks against health and all authenticated application-truth endpoints.',
      inputSchema: TOOL_INPUTS.qa_validate_app_contract,
      handler: () => guarded(async () => {
        const checks = await Promise.all([
          section(api.health()),
          section(api.today()),
          section(api.progress()),
          section(api.entitlement()),
          section(api.usage()),
          section(api.accountExport(100).then(summarizeAccountExport)),
        ]);
        const names = ['health', 'today', 'progress', 'entitlement', 'usage', 'account_export'];
        const results = checks.map((result, index) => ({ name: names[index] ?? 'unknown', ...result }));
        return ok({ source: 'hugomemo_api', checked_at: now(), overall: results.every((item) => item.status === 'ok'), checks: results });
      }),
    },
  ];

  definitions.push(
    mutationDefinition('qa_reset_test_user', 'Reset a test user through the opt-in local fixture control plane.', resetArgs, TOOL_INPUTS.qa_reset_test_user, control, config, 'reset-test-user'),
    mutationDefinition('qa_set_subscription', 'Set a test subscription through the opt-in local fixture control plane.', subscriptionArgs, TOOL_INPUTS.qa_set_subscription, control, config, 'set-subscription'),
    mutationDefinition('qa_seed_questions', 'Seed test questions through the opt-in local fixture control plane.', seedArgs, TOOL_INPUTS.qa_seed_questions, control, config, 'seed-questions'),
    mutationDefinition('qa_set_game_level', 'Set one test game level config through the opt-in local fixture control plane.', levelArgs, TOOL_INPUTS.qa_set_game_level, control, config, 'set-game-level'),
    mutationDefinition('qa_force_offline_queue', 'Toggle a test offline-queue fixture through the opt-in local fixture control plane.', offlineArgs, TOOL_INPUTS.qa_force_offline_queue, control, config, 'force-offline-queue'),
  );
  return definitions;
}

function mutationDefinition<T>(
  name: string,
  description: string,
  schema: z.ZodType<T>,
  inputSchema: Record<string, unknown>,
  control: QaControlClient,
  config: QaConfig,
  operation: Parameters<QaControlClient['call']>[0],
): ToolDefinition {
  return {
    name,
    description,
    inputSchema,
    handler: (args) => guarded(async () => {
      const body = parseArgs(schema, args) as T & Record<string, unknown>;
      if (!config.controlUrl || !config.controlToken || !config.allowMutations || config.environment === 'production') {
        return ok({ status: 'not_configured', mutation: name, reason: 'Fixture mutations require a local control plane, control token, non-production mode, and explicit opt-in.' });
      }
      const response = await control.call(operation, body);
      return ok({ source: 'local_qa_control_plane', operation, completed_at: now(), result: response as unknown as Record<string, unknown> });
    }),
  };
}

export function createToolContext(
  config: QaConfig,
  api: HugomemoApiClient,
  bridge: LiveStateBridge,
  control: QaControlClient,
): ToolContext {
  return { config, api, bridge, control };
}

export type ToolDependencySet = {
  api: HugomemoApiClient;
  bridge: LiveStateBridge;
  control: QaControlClient;
};
