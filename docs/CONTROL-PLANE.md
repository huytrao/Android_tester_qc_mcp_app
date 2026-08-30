# Optional fixture control plane

The product API has no public endpoint for destructive QA fixtures. The mutation tools in this
repository call a separate local service only when the operator enables every safety gate.

Expected routes:

| Route | Body |
| --- | --- |
| `POST /v1/reset-test-user` | `{ "user_id": "...", "confirm": "RESET_TEST_USER" }` |
| `POST /v1/set-subscription` | `{ "user_id": "...", "plan_id": "free|plus|pro", "status": "active|trialing|grace_period|account_hold|canceled", "confirm": "SET_TEST_SUBSCRIPTION" }` |
| `POST /v1/seed-questions` | `{ "game_id": "link|mask|math|logic", "levels": [1], "confirm": "SEED_TEST_DATA" }` |
| `POST /v1/set-game-level` | `{ "game_id": "...", "level": 1, "config": {}, "confirm": "SET_TEST_LEVEL" }` |
| `POST /v1/force-offline-queue` | `{ "mode": "online|offline", "user_id": "...", "confirm": "SET_TEST_OFFLINE_MODE" }` |

The service is intentionally not included here because its implementation must be owned by the
Hugomemo backend team and must understand current migrations. A conforming service must:

- bind to loopback by default;
- reject production database URLs and production environment markers;
- authenticate `X-Hugomemo-QA-Token` using a secret outside Git;
- allow only an explicit test-user allowlist;
- make resets/seed operations repeatable and auditable;
- never return credentials or provider payloads; and
- keep the product's server-authoritative scoring and difficulty rules intact.

If the service is absent or any gate is missing, the MCP returns `status: not_configured` and does
not make an HTTP request.
