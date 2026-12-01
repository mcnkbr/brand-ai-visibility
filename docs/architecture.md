# Architecture

Layers only call downward, nothing imports back up.

```
bin/visibility.js
  -> src/cli/          args, .env, help, picks the command
  -> src/commands/     run, submit, collect
  -> src/core/         jobs, analyze, cost, report, store, config, context (no network)
  -> src/providers/    openai, gemini, anthropic, perplexity
  -> src/lib/http.js   fetch helpers
```

`src/constants.js` and `src/index.js` (the public API) sit outside the layers.

## How a run goes

1. The CLI parses the options and builds a context: `{ opts, env, cfg, store, analyze, log, table }`.
   Everything takes this context instead of reaching for globals, which is what lets the tests
   swap in a fake env, a temp directory and a silent logger.
2. `core/jobs.buildJobs` expands question x provider x sample, and gives each job a cache key.
3. A command runs the jobs directly (`run`) or through batches (`submit` then `collect`). Raw
   answers are written to `.visibility/cache/`.
4. `core/jobs.toResult` analyses each answer locally: brand, position, citations, competitors, cost.
5. `core/report` prints the summary and writes `.visibility/results.json`.

## Files in `.visibility/`

| Path | What's in it |
|---|---|
| `cache/<sha1>.json` | raw answer: `{ text, citations, searches, inTok, outTok, batch? }` |
| `batches.json` | batches, pending or done: `{ provider, model, id, status, map: { cid: { q, i, key } } }` |
| `results.json` | the last report |

The cache key is `sha1(provider | model | maxTokens | question | sample)`, with `| search | maxSearches`
appended when search is on. The format with search off is kept stable on purpose (there's a test),
so caches survive upgrades.

## Provider interface

Each provider file exports an object with these fields:

| Field | |
|---|---|
| `name` | same as its key in the registry |
| `keyEnv` | env var holding the API key |
| `batchable` | has a batch API worth using |
| `defaults` | `model`, `modelEnv`, `baseUrl`, `baseUrlEnv`, `price: [in, out]` ($ per 1M tokens), and optionally `searchFee`, `extraIn`, `perRequest` |
| `headers(env)` | auth headers |
| `syncUrl(ctx)` | URL for a direct request |
| `body(q, ctx)` | request body. With search on it adds the tool but keeps the model |
| `parse(json)` | returns `{ text, citations, searches, inTok, outTok }` |
| `submitBatch(reqs, ctx)` | takes `[{ cid, q }]`, returns a batch id. Only if `batchable` |
| `collectBatch(id, cids, ctx)` | returns `{ status: 'pending' \| 'done' \| 'failed', results, note }`. Only if `batchable` |

`test/unit/adapters.test.js` checks every registered provider against this list.

### Adding a provider

1. Write `src/providers/<name>.js` with the fields above.
2. Add it to `PROVIDERS` in `src/providers/index.js`. The provider list, `BATCHABLE`, key env var,
   default model and prices, and CLI validation are all derived from there.
3. Add its routes to `tests-support/mock-server.js` and a flow to `test/e2e/flows.test.js`.
4. Mention it in `.env.example` and the README.

## A few decisions

- Analysis is local. Judging answers with another LLM call would add cost for something a regex does fine.
- Search keeps the model fixed. OpenAI's Chat Completions wants a special search model, so with
  search on we use the Responses API instead. That way you can compare the same model with and without search.
- A failing provider doesn't stop the rest, its errors end up in the report.
- Requests are sequential per provider and parallel across providers, which is gentler on rate limits.
