# Contributing

```bash
nvm use      # Node 20+, see .nvmrc
npm install  # dev tools only (ESLint), the tool itself has no runtime dependencies
npm run lint
npm test
```

The tests talk to the fake server in `tests-support/mock-server.js`, never to a real API. If you
want to try real keys, copy `.env.example` to `.env` (it's gitignored).

## Branches and commits

Keep `main` green and work in short-lived branches (`feat/...`, `fix/...`, `refactor/...`,
`docs/...`). Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/):
`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`. Each commit should make sense on its own
and pass the tests.

## Before opening a PR

- `npm run lint` and `npm test` pass
- new behaviour has a test (a new provider is covered by `adapters.test.js`, add an e2e flow too)
- `CHANGELOG.md` has a line under Unreleased
- if the cache key format changed, say so, because it invalidates existing caches
- if you changed prices or default models, link where the numbers came from

## Notes

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Questions and
ideas are welcome in GitHub Discussions, and issues labelled `good first issue` are a good place to start.

No runtime dependencies, please. The project only uses what Node ships with. How the pieces fit
together and how to add a provider is in [docs/architecture.md](docs/architecture.md). If you
couldn't verify an assumption (a price, an API response shape), put that in a comment and in the
README's limitations list rather than writing it as fact.
