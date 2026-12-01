# Security

- Don't commit API keys. `.env` is gitignored; only `.env.example` is meant to be shared.
- If a key does get committed, revoke it at the provider first and clean the history afterwards.
- `.visibility/` holds raw model answers. Look through it before sharing it with anyone.
- For a security problem, contact the maintainer directly instead of opening a public issue.
