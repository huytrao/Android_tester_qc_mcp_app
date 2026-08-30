# QA architecture

The tester is intentionally split into three ownership boundaries:

```text
Agent
 ├── Android MCP
 │    └── emulator-5554: open, tap, type, swipe, Back, components, screenshots
 └── hugomemo-qa MCP (this repository)
      ├── Hugomemo API: session, queue, attempts, ratings, score, entitlement, usage
      ├── optional state sidecar/bridge: live JS state and local queue counts
      └── optional local control plane: disposable fixture mutations
```

The server is an application-truth adapter, not a second Android automation server. This avoids
two tools competing to tap the same screen and makes failures attributable:

- A missing UI node is an Android MCP/app accessibility issue.
- A mismatched score or attempt is an API/product issue.
- `not_observable` means the app has not supplied an approved state channel; it is not a pass.
- A control-plane refusal is a safety result, not a failed product assertion.

## Data flow

1. `qa_get_current_session` reads `/api/today`.
2. `qa_get_current_round` uses the next server plan slot and `/api/games/:game/level-queue`.
3. Android MCP uses the returned configuration plus visible accessibility IDs to perform the
   journey.
4. `qa_get_round_detail` and `qa_get_attempts` read the complete authenticated account export;
   server-derived accuracy/rating fields are not recomputed by this repository.
5. `qa_get_memory_score` can compare a UI-observed score to the server value.
6. `qa_validate_app_contract` provides a bounded endpoint-by-endpoint health record for the
   product ledger.

## Why the sidecar is optional

React Native Skia surfaces and Expo SQLite live inside the app process/device. Android UIAutomator
does not expose the React state or SQLite rows. The current Hugomemo contract therefore does not
claim to read them remotely. A future QA build may publish the versioned sidecar described in
`STATE-SIDECAR.md`; until then the MCP reports the limitation explicitly.

## Mutation boundary

The product API intentionally has no public destructive fixture endpoint. Mutation tools call only
the separately configured `/v1/*` local control plane and require:

1. `HUGOMEMO_QA_ENV` is not `production`;
2. a loopback control URL (or explicit remote opt-in);
3. a control token; and
4. `HUGOMEMO_QA_ALLOW_MUTATIONS=1`.

The MCP never turns a missing control plane into a simulated reset, subscription, seed, or offline
success.
