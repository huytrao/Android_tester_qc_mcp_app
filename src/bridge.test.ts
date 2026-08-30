import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { LiveStateBridge } from './bridge.js';
import type { QaConfig } from './config.js';
import { QaError } from './errors.js';

function config(stateFile: string): QaConfig {
  return {
    apiBaseUrl: new URL('http://127.0.0.1:3000/'),
    environment: 'test',
    requestTimeoutMs: 500,
    maxResponseBytes: 1024 * 1024,
    stateMaxAgeMs: 5_000,
    stateFile,
    allowMutations: false,
    allowRemoteControl: false,
    artifactRoot: '/tmp/hugomemo-qa-tests',
  };
}

function state(updatedAt = new Date().toISOString()): Record<string, unknown> {
  return {
    schema_version: 'hugomemo-live-state-v1',
    updated_at: updatedAt,
    game_id: 'link',
    phase: 'recall',
    round_id: 'round-1',
    interaction_enabled: true,
  };
}

test('reads a fresh versioned state sidecar', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hugomemo-qa-'));
  const file = join(root, 'state.json');
  await writeFile(file, JSON.stringify(state()), 'utf8');
  try {
    const live = await new LiveStateBridge(config(file)).read();
    assert.equal(live.round_id, 'round-1');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('rejects a stale sidecar instead of exposing old coordinates', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hugomemo-qa-'));
  const file = join(root, 'state.json');
  await writeFile(file, JSON.stringify(state(new Date(Date.now() - 10_000).toISOString())), 'utf8');
  try {
    await assert.rejects(
      () => new LiveStateBridge(config(file)).read(),
      (error: unknown) => error instanceof QaError && error.code === 'live_state_stale',
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
