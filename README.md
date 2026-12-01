# brand-ai-visibility

Checks how often ChatGPT, Gemini, Claude and Perplexity mention your brand when someone asks a
question you care about, and tries to do it as cheaply as possible.

You give it a brand and one or more questions. It asks each provider a few times and tells you
whether the brand showed up, where in the list, whether it was cited, and which competitors
appeared instead. No dependencies, just Node 20+.

## Setup

```bash
git clone <repo-url>
cd brand-ai-visibility
cp .env.example .env     # add your keys, providers without one are skipped
npm test                 # optional, never touches a real API
```

## Usage

```bash
# ask everything right now
node bin/visibility.js run --brand papertrack --alias "paper track,papertrack.io" \
  --competitors "DocSend,Papermark,Pitch"

# batch mode: cheaper, results arrive later
node bin/visibility.js submit  --brand papertrack --samples 5
node bin/visibility.js collect --brand papertrack --samples 5   # same arguments as submit

# questions from a file, one per line
node bin/visibility.js run --brand papertrack --questions-file questions.txt

# with web search (same models, see below)
node bin/visibility.js run --brand papertrack --search all --samples 1 --maxSearches 2
```

`npm link` gives you a `brand-visibility` command if you prefer that.

| Option | |
|---|---|
| `--brand` | brand to look for (required) |
| `--alias "a,b"` | other names or the domain |
| `--q "question"` | a question, can be repeated. Without any, a sample question is used |
| `--questions-file f` | one question per line, `#` starts a comment |
| `--samples n` | answers per question and provider, default 3 |
| `--providers "a,b"` | any of `openai,gemini,anthropic,perplexity` |
| `--competitors "a,b"` | competitor names to count |
| `--maxTokens n` | output token cap, default 350 |
| `--search list\|all` | turn on web search, e.g. `openai,anthropic` |
| `--maxSearches n` | max searches per request, default 2 |
| `--fresh` | ignore the cache |

The output is a summary table (mention rate, average position, citations, searches, cost) and
`.visibility/results.json`. Cache, pending batches and results all live in `.visibility/`, which
git ignores.

## Keeping the cost down

- Brand matching, ranking and competitor counting happen locally. No second LLM call to judge answers.
- Cheap models by default, and a cap on output tokens, since output is the expensive part.
- Every answer is cached on disk, so repeating a run costs nothing.
- Batch mode takes about 50% off on OpenAI, Anthropic and Gemini.
- Gemini's thinking is switched off.
- Web search is off unless you ask for it, because it multiplies the cost by roughly ten.

For 20 questions at 3 samples across all four providers I get about $0.40 a week without search
and $4 to $6 with it. There's a spreadsheet with the model behind those numbers in
[`docs/cost-model.xlsx`](docs/cost-model.xlsx). Prices in it are approximations, check them
against the providers' pricing pages before relying on them.

### Batch mode

`submit` skips anything that's already cached or sitting in a pending batch, so running it twice
doesn't send duplicates. `collect` shows unfinished batches as pending and you can run it again
later. Perplexity has no batch discount, so `submit` just calls it directly.

### Web search

OpenAI goes through the Responses API with the `web_search` tool, Anthropic uses its `web_search`
tool, Gemini uses `google_search` grounding. The model doesn't change, but the output cap goes up
to 800 tokens and the results are cached separately from the no-search ones.

## Layout

```
bin/visibility.js    entry point
src/cli/             argument parsing, .env, help
src/commands/        run, submit, collect
src/core/            jobs, analysis, cost, report, store, config (no network)
src/providers/       one file per provider, same interface
src/lib/http.js      fetch helpers
test/unit, test/e2e  tests, no real network
tests-support/       fake versions of the four APIs
docs/                architecture notes and the cost model
```

More in [`docs/architecture.md`](docs/architecture.md), including how to add a provider.
See also [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CHANGELOG.md`](CHANGELOG.md).

## Limitations

- It hasn't been run against the real APIs yet. The fake server in the tests follows the
  providers' docs, nothing more.
- Cheap API models aren't what people see in the apps (system prompts, memory, location, when the
  app decides to search). Use the numbers to watch a trend from week to week, not as an absolute
  rate. Now and then run a check with `--search` and a stronger model (`*_MODEL` env vars) to see
  how far off the cheap setup is.
- Things I couldn't confirm: the shape of Gemini's batch results (the docs contradict each other,
  both variants are handled), whether Anthropic's batch API accepts the search tool, whether
  Haiku 5.5 supports it, whether batch pricing applies to search fees, and whether OpenAI accepts
  `max_tool_calls`. If it rejects it, delete that line in `src/providers/openai.js`.
- Prices and default models are in each provider's file under `src/providers/`.

## Maybe later

- several customers in one run, with a shared cache
- a different sample count per provider
- SQLite history for weekly trends
