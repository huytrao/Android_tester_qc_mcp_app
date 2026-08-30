import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseContract, todaySchema } from './contracts.js';
import { QaError } from './errors.js';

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

test('accepts the current Today contract and preserves optional compatibility fields', () => {
  const parsed = parseContract(todaySchema, { ...today, legacy_field: 'kept' });
  assert.equal(parsed.session_id, 'session-1');
  assert.equal(parsed.legacy_field, 'kept');
});

test('fails closed on an invalid Today contract', () => {
  assert.throws(
    () => parseContract(todaySchema, { ...today, rounds_completed: -1 }),
    (error: unknown) => error instanceof QaError && error.code === 'contract_invalid',
  );
});
