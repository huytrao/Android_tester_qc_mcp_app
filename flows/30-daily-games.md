# 30 — Daily games

For each server-selected game:

1. Call `qa_get_current_round` and retain its `session_id`, `question_id`, config, and payload.
2. Use Android MCP to enter the route and inspect accessibility controls.
3. Verify configured timing, pause/resume, late-input behavior, and safe Exit/Back.
4. Complete or time out the round.
5. Call `qa_get_round_detail`/`qa_get_attempts` and `qa_get_sync_status`.

The active UI round remains a separate observation unless the optional sidecar is configured.
