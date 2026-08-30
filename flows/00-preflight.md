# 00 — Preflight

1. Confirm one tester owns `android_emulator_1` / `emulator-5554`.
2. Run `npm run check`, `npm run lint`, and `npm run doctor` in this repository.
3. Run `bash hugomemo/scripts/qa-up.sh --status` from the product root.
4. Open Hugomemo through Android MCP and read its component tree.
5. Call `qa_health`, then `qa_validate_app_contract` after injecting a disposable token.

Expected result: all available checks are explicit `PASS`; missing emulator, token, or sidecar is
recorded as a blocker/gap, never as a guessed pass.
