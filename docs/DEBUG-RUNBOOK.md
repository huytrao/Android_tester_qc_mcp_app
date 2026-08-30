# Android QA debug runbook

This runbook is intentionally sequential. One tester owns `emulator-5554`; no helper or parallel
process takes emulator evidence.

## 1. Static preflight

From this repository:

```bash
npm ci
npm run check
npm run lint
npm run doctor
```

From `hugomemo/`, use the product's read-only status facade only:

```bash
bash scripts/qa-up.sh --status
```

Do not use `adb` for manual actions and do not launch the removed legacy QA pipeline. If the
status facade says the emulator is absent, stop the live journey and record the infrastructure
blocker.

## 2. Deterministic live loop

1. Read the product `AGENTS.md`, `context.md`, and `docs/SCREEN-AUDIT.md`.
2. Open the product through `android_emulator_1`; read components and save visual artifacts under
   the product `temp/` or an exported run root.
3. Call `qa_get_current_session` and `qa_get_current_round`.
4. Use only Android MCP for UI actions. Prefer accessibility labels/IDs; use coordinates only for
   a Skia surface after inspecting the current screen.
5. After completion, call `qa_get_round_detail` with the attempt id if the app exposes it, or
   `qa_get_attempts` to inspect the latest server row.
6. Call `qa_get_memory_score` with the value observed in the UI when a score is present.
7. Call `qa_validate_app_contract` and record route, controls, Back, loading, error, retry,
   offline, empty, and accessibility evidence in the product ledger.

## 3. Failure classification

| Observation | Classification | Next action |
| --- | --- | --- |
| `qa_health` fails | API/DB/infrastructure | Check local API status; do not invent app data. |
| Protected tool says `api_access_token_missing` | Tester configuration | Inject a disposable test token outside git. |
| Contract tool reports `contract_invalid` | App/API schema regression | Preserve safe response metadata and fix the owner layer. |
| `qa_get_game_state` says `not_observable` | Instrumentation gap | Keep the gap open; do not use it as a pass. |
| Mutation tool says `not_configured` | Fixture safety gate | Configure the local control plane or use an approved existing fixture. |
| Android MCP cannot find device | Live-test blocker | Do not use raw adb; wait for the approved device owner to restore it. |
| crash/ANR/Redbox/blank route | P1 blocker | Fix and live-retest before acceptance. |

## 4. Artifact hygiene

The MCP emits bounded JSON only. Keep screenshots, UI dumps, logs, and reports outside this Git
repository (default `.qa-runs/`) and inspect them before sharing. Never include credentials,
private service URLs, `.env` values, or MCP wrapper payloads.
