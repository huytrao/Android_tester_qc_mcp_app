# 40 — Offline and recovery integrity

1. Run `qa_get_sync_status` before and after an approved offline journey.
2. Use the app's visible offline path through Android MCP; do not use raw adb or a second tester.
3. Confirm the app preserves pending work when sync fails and exposes retry/recovery UI.
4. After relaunch, call `qa_get_game_state`; if it returns `not_observable`, leave the process-death
   state explicitly open in the product ledger.
5. Finish with `qa_validate_app_contract` and status-only infrastructure evidence.

Do not discard a queue or delete a real account to make a test green.
