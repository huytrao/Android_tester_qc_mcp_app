# Flow organization

Flows are a checklist for the single Android MCP tester. They are not an autonomous launcher and
do not contain credentials.

| File | Scope |
| --- | --- |
| `00-preflight.md` | status, API contract, device ownership, artifact root |
| `10-auth-onboarding.md` | Welcome, auth, onboarding, retry and Back |
| `20-assessment.md` | baseline/reassessment ordering and server result comparison |
| `30-daily-games.md` | four game routes, pause/resume/exit, completion |
| `40-integrity-recovery.md` | offline queue, sync, relaunch, state observability and blockers |
