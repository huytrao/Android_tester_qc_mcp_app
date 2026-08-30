import { z } from 'zod';

import { QaError } from './errors.js';

const recordSchema = z.record(z.string(), z.unknown());
const gameIdSchema = z.enum(['link', 'mask', 'math', 'logic']);
const skillGroupSchema = z.enum([
  'associative_encoding',
  'visuospatial_memory',
  'working_memory_interference',
  'relational_sequential_memory',
]);

export const gameId = gameIdSchema;

export const healthSchema = z.object({
  ok: z.boolean(),
  db_reachable: z.boolean(),
  checked_in_ms: z.number().nonnegative(),
}).passthrough();

export const todaySchema = z.object({
  date: z.string().min(1),
  session_id: z.string().min(1),
  rounds_completed: z.number().int().nonnegative(),
  duration_seconds: z.number().nonnegative(),
  is_valid: z.boolean(),
  expected_duration_seconds: z.number().nonnegative(),
  skills: z.array(skillGroupSchema),
  games: z.array(gameIdSchema),
  daily_plan: z.array(z.object({
    slot: z.enum(['warm_up', 'core', 'consolidation', 'optional_challenge']),
    game_id: gameIdSchema,
    optional: z.boolean(),
  })).optional(),
  streak: z.number().int().nonnegative(),
  weekly_goal: z.object({ completed: z.number().int().nonnegative(), target: z.number().int().nonnegative() }),
  valid_session: z.object({
    rounds_required: z.number().int().positive(),
    duration_seconds_required: z.number().nonnegative(),
    idle_timeout_seconds: z.number().nonnegative(),
  }),
  level_queue_config_version: z.number().int().nonnegative().optional(),
  reassessment_available: z.boolean().optional(),
}).passthrough();

export const progressSchema = z.object({
  memory_score: z.number().min(0).max(100).nullable(),
  measurement: z.object({
    status: z.enum(['provisional', 'published', 'suppressed']),
    score_conversion_version: z.string(),
    data_window: z.object({ start: z.string().nullable(), end: z.string().nullable() }),
    contributing_skill_groups: z.array(skillGroupSchema),
    uncertainty: z.number().nullable(),
    suppression_reason: z.string().nullable(),
  }).passthrough(),
  skills: z.array(z.object({
    skill_group: skillGroupSchema,
    score: z.number().min(0).max(100),
    percentile: z.number().min(0).max(100).nullable(),
  }).passthrough()),
  self_comparison: recordSchema,
  streak: z.number().int().nonnegative(),
  minutes: z.number().nonnegative(),
  sessions: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(1).nullable(),
  response_time_ms: z.number().nonnegative().nullable(),
  span: z.number().nonnegative().nullable(),
  span_details: recordSchema,
  details: z.object({
    skills: z.array(z.object({
      skill_group: skillGroupSchema,
      rating: z.number(),
      attempts_count: z.number().int().nonnegative(),
      rating_model_version: z.string(),
      rating_uncertainty: z.number().nullable(),
    }).passthrough()),
    score_scale: z.object({ rating_at_zero: z.number(), rating_per_point: z.number().positive() }),
  }).passthrough(),
}).passthrough();

export const entitlementSchema = z.object({
  plan_id: z.enum(['free', 'plus', 'pro']),
  status: z.enum(['active', 'trialing', 'grace_period', 'account_hold', 'canceled']),
  current_period_end: z.string(),
  ai_credits_remaining: z.number().int().nonnegative(),
  store_product_id: z.string().nullable(),
}).passthrough();

export const usageSchema = z.object({
  ai_credits: z.object({ remaining: z.number().int().nonnegative(), reset_at: z.string() }),
  ad_insight_unlocks: z.object({ used: z.number().int().nonnegative(), limit: z.number().int().nonnegative(), reset_at: z.string() }),
  streak_freezes: z.object({ remaining: z.number().int().nonnegative(), reset_at: z.string() }),
  ai_generations: z.array(z.object({ kind: z.string(), credits_used: z.number().int().nonnegative(), created_at: z.string() })),
}).passthrough();

export const queueSchema = z.object({
  game_id: gameIdSchema,
  rounds: z.array(z.object({
    level: z.number().int().positive(),
    config: recordSchema,
    question_id: z.string().min(1),
    payload: recordSchema,
    asset_urls: z.array(z.string()),
    recycled: z.boolean(),
  }).passthrough()),
  rating_at_prefetch: z.number(),
  config_version: z.number().int().nonnegative().optional(),
}).passthrough();

export const accountExportSchema = z.object({
  export_version: z.string(),
  exported_at: z.string(),
  complete: z.literal(true),
  account: recordSchema.nullable(),
  training_sessions: z.array(recordSchema),
  attempts: z.array(recordSchema),
  skill_scores: z.array(recordSchema),
  daily_metrics: z.array(recordSchema),
}).passthrough();

const geometrySchema = z.object({
  id: z.string().min(1),
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().nonnegative().optional(),
  height: z.number().finite().nonnegative().optional(),
}).passthrough();

export const liveGameStateSchema = z.object({
  schema_version: z.literal('hugomemo-live-state-v1'),
  updated_at: z.string().min(1),
  game_id: gameIdSchema,
  phase: z.enum(['memorize', 'interference', 'recall', 'paused', 'complete']),
  round_id: z.string().min(1),
  question_id: z.string().min(1).optional(),
  remaining_ms: z.number().finite().nonnegative().nullable().optional(),
  interaction_enabled: z.boolean(),
  cards: z.array(geometrySchema).optional(),
  targets: z.array(geometrySchema).optional(),
  cells: z.array(geometrySchema).optional(),
  options: z.array(z.union([z.string(), z.number()])).optional(),
  offline_queue: z.object({
    pending_attempts: z.number().int().nonnegative(),
    pending_checkpoints: z.number().int().nonnegative(),
    pending_reviews: z.number().int().nonnegative().optional(),
    last_sync_at: z.string().nullable().optional(),
  }).optional(),
}).passthrough();

export type Health = z.infer<typeof healthSchema>;
export type Today = z.infer<typeof todaySchema>;
export type Progress = z.infer<typeof progressSchema>;
export type Entitlement = z.infer<typeof entitlementSchema>;
export type Usage = z.infer<typeof usageSchema>;
export type Queue = z.infer<typeof queueSchema>;
export type AccountExport = z.infer<typeof accountExportSchema>;
export type LiveGameState = z.infer<typeof liveGameStateSchema>;

export function parseContract<T>(schema: z.ZodType<T>, value: unknown, code = 'contract_invalid'): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new QaError(code);
  }
  return result.data;
}
