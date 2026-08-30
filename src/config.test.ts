import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ConfigError, loadConfig } from './config.js';

function env(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return { ...overrides };
}

test('loads safe development defaults without requiring a token', () => {
  const config = loadConfig(env());
  assert.equal(config.apiBaseUrl.origin, 'http://127.0.0.1:3000');
  assert.equal(config.environment, 'development');
  assert.equal(config.allowMutations, false);
  assert.equal(config.apiAccessToken, undefined);
});

test('rejects production mutation mode', () => {
  assert.throws(
    () => loadConfig(env({ HUGOMEMO_QA_ENV: 'production', HUGOMEMO_QA_ALLOW_MUTATIONS: '1' })),
    (error: unknown) => error instanceof ConfigError && error.code === 'production_mutations_forbidden',
  );
});

test('requires explicit opt-in for a remote fixture control URL', () => {
  assert.throws(
    () => loadConfig(env({ HUGOMEMO_QA_CONTROL_URL: 'https://qa.example.test' })),
    (error: unknown) => error instanceof ConfigError && error.code === 'remote_control_requires_explicit_opt_in',
  );
  const config = loadConfig(env({
    HUGOMEMO_QA_CONTROL_URL: 'https://qa.example.test',
    HUGOMEMO_QA_ALLOW_REMOTE_CONTROL: '1',
  }));
  assert.equal(config.controlUrl?.origin, 'https://qa.example.test');
});

test('rejects endpoint credentials, paths, and query strings', () => {
  for (const value of ['http://user:pass@127.0.0.1:3000', 'http://127.0.0.1:3000/api', 'http://127.0.0.1:3000?token=secret']) {
    assert.throws(
      () => loadConfig(env({ HUGOMEMO_API_URL: value })),
      (error: unknown) => error instanceof ConfigError && error.code === 'invalid_api_url',
    );
  }
});

test('bounds timeout and response-size settings', () => {
  const config = loadConfig(env({
    HUGOMEMO_QA_REQUEST_TIMEOUT_MS: '1200',
    HUGOMEMO_QA_MAX_RESPONSE_BYTES: '65536',
  }));
  assert.equal(config.requestTimeoutMs, 1200);
  assert.equal(config.maxResponseBytes, 65536);
  assert.throws(() => loadConfig(env({ HUGOMEMO_QA_REQUEST_TIMEOUT_MS: '1' })), ConfigError);
});
