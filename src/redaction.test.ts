import assert from 'node:assert/strict';
import { test } from 'node:test';

import { redact, safeJson } from './redaction.js';

test('redacts credentials recursively without changing ordinary data', () => {
  const value = {
    ok: true,
    authorization: 'Bearer very-secret',
    nested: { refresh_token: 'refresh-secret', label: 'round-1' },
    values: [{ password: 'secret', value: 7 }],
  };
  assert.deepEqual(redact(value), {
    ok: true,
    authorization: '[redacted]',
    nested: { refresh_token: '[redacted]', label: 'round-1' },
    values: [{ password: '[redacted]', value: 7 }],
  });
});

test('redacts credential-bearing URLs', () => {
  assert.equal(redact('https://example.test/image.png?token=secret'), '[redacted-url]');
  assert.equal(redact('https://example.test/image.png'), 'https://example.test/image.png');
});

test('safeJson remains valid JSON', () => {
  const parsed = JSON.parse(safeJson({ secret: 'hidden', value: 3 })) as Record<string, unknown>;
  assert.deepEqual(parsed, { secret: '[redacted]', value: 3 });
});
