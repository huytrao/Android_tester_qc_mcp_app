# Security notes

- Treat `HUGOMEMO_QA_ACCESS_TOKEN`, bridge tokens, and control tokens as secrets. Inject them at
  runtime; do not put them in `.env.example`, MCP JSON, screenshots, or issue reports.
- Use a disposable test account and local/test API only. Production mode rejects fixture writes.
- Keep the control plane on loopback unless a reviewed remote-control exception is required.
- The MCP intentionally omits asset URLs and account-export personal/content fields from its normal
  snapshot output. Use the product's approved data-access process for any privacy-sensitive audit.
- Report a suspected credential leak by rotating the affected test credential first, then opening a
  private maintainer channel. Do not paste the credential into an issue.
