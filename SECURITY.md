# Security

- Don't commit API keys. `.env` is gitignored; only `.env.example` is meant to be shared.
- If a key does get committed, revoke it at the provider first and clean the history afterwards.
- `.visibility/` holds raw model answers. Look through it before sharing it with anyone.
- To report a vulnerability, use the repository's Security tab ("Report a vulnerability", GitHub private
  reporting) instead of opening a public issue.
