# 20 — Assessment

1. Call `qa_get_current_session` before entering the assessment.
2. Use Android MCP to complete the server-selected baseline (`link → mask → link → mask`) or
   reassessment (`math → logic`).
3. Call `qa_get_attempts` and inspect each raw `round_detail`.
4. Compare the visible result with `qa_get_memory_score`/`qa_get_skill_ratings` where applicable.
5. Record Retry, provider failure, rewarded insight fallback, and safe Continue/Back behavior.

The MCP does not recompute or invent an assessment score.
