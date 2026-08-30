# 10 — Auth and onboarding

Use Android MCP only for UI actions:

1. Welcome → Login/Sign up → Back.
2. Empty validation and retryable network state.
3. Onboarding goal tags, skip/next, final save, and Back.
4. Call `qa_get_app_snapshot` after authentication to verify server profile/session state.

Keep OAuth, device eligibility, and mailbox-dependent flows open when their disposable fixture is
not available.
