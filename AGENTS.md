# Android Tester QC MCP contract

This repository is the standalone Hugomemo QA control plane. It is deliberately separate from
the product repository so tester tooling can be versioned, tested, and pushed independently.

## Boundaries

- Android UI interaction belongs to the configured Android MCP target
  (`android_emulator_1` / `emulator-5554`). This server never taps, types, swipes, launches an
  app, or calls `adb`.
- The QA MCP reads server-owned truth through Hugomemo's authenticated API. It must not infer a
  score, difficulty, subscription, or attempt from a screenshot.
- Live game state and the local SQLite queue are optional observability inputs. When they are not
  configured, tools return an explicit `not_observable`/`not_configured` result.
- Fixture mutations are disabled by default, require a local control plane, an explicit opt-in,
  and a non-production environment. No mutation tool may silently fall back to a read operation.

## Safety

- Never commit `.env`, bearer tokens, database URLs, provider credentials, screenshots, UI dumps,
  or raw logs.
- Error output is allow-listed and redacted. Do not print response bodies or authorization
  headers to stdout or stderr.
- Production mode is read-only. The control-plane URL must be loopback unless the operator makes
  a separate, explicit remote-control opt-in.
- The repository must remain usable with only `npm ci`, `npm test`, and `npm run build`; runtime
  connectivity is checked separately with `npm run doctor`.

## Completion gate

Before handoff, run `npm run check`, `npm run lint`, and `git diff --check` from this repository.
If a live device is available, use Android MCP sequentially and record evidence outside git.
