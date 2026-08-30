# Tool catalog

All successful tool responses include a `source` and timestamp where applicable. Errors use stable
allow-listed codes and never include bearer tokens, response bodies, or private URLs.

| Tool | Class | Evidence returned | Important limit |
| --- | --- | --- | --- |
| `qa_health` | read | API/database health | No user token required; it does not prove a screen is mounted. |
| `qa_get_app_snapshot` | read | Today, Progress, entitlement, usage, account export sections | Sections are reported independently so one broken endpoint is visible. |
| `qa_get_current_session` | read | Session id/date, duration, valid-session counters, plan slots | Server session, not an in-process UI session. |
| `qa_get_current_round` | read | Next server queue round, config, payload, queue metadata | Asset URLs are omitted; active UI round is explicitly not observable. |
| `qa_get_game_state` | optional read | Versioned live game state, bounds, phase, queue counts | Requires a state sidecar/bridge; otherwise returns `not_observable`. |
| `qa_get_attempts` | read | Recent account-export attempts and raw detail | Bounded by the requested limit. |
| `qa_get_round_detail` | read | One exact attempt or latest attempt | Uses `client_attempt_id` when supplied; no client-side scoring. |
| `qa_get_skill_ratings` | read | Raw ratings, counts, uncertainty, conversion metadata | Server source only. |
| `qa_get_memory_score` | read/assert | Server score and optional UI-vs-server comparison | Missing server score stays `null`; never becomes zero. |
| `qa_get_entitlement` | read | Plan, status, period end, product id, AI credits | Server-authoritative; no native billing introspection. |
| `qa_get_usage` | read | Separate credit/ad/freeze ledgers and bounded AI activity | Raw prompts/content are never returned. |
| `qa_get_sync_status` | read | Server sessions/attempts plus local queue observability status | Without sidecar, local SQLite is `not_observable`. |
| `qa_validate_app_contract` | read/assert | Per-endpoint contract pass/fail | Requires an authenticated token for the protected endpoints. |
| `qa_reset_test_user` | mutation | Local control-plane response | Requires explicit confirmation and all mutation gates. |
| `qa_set_subscription` | mutation | Local control-plane response | Test fixture only; never production. |
| `qa_seed_questions` | mutation | Local control-plane response | Test fixture only; no client difficulty fallback. |
| `qa_set_game_level` | mutation | Local control-plane response | Test fixture only; server config remains authoritative. |
| `qa_force_offline_queue` | mutation | Local control-plane response | A control service must own the app/device fixture; no fake local queue state. |

## Current UI pairing

Use Android MCP to find these product controls, then use this MCP for truth checks:

| Game | Route marker | Stable controls currently in the app |
| --- | --- | --- |
| Associative Memory | `game-associative-screen` | `associative-target-{pair_index}`, localized image-option labels |
| Visual Memory | `game-visuospatial-screen` | localized cell labels |
| Working Memory Math | `game-working-memory-screen` | localized answer-option labels |
| Logical Memory | `game-logical-memory-screen` | `logical-phase-progress`, localized element labels |

The catalog does not invent selector IDs that are not in the product source.
