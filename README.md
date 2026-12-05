# brand-ai-visibility

[![CI](https://github.com/mcnkbr/brand-ai-visibility/actions/workflows/ci.yml/badge.svg)](https://github.com/mcnkbr/brand-ai-visibility/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node 20+](https://img.shields.io/badge/node-%3E%3D20-brightgreen)

An open-source CLI for AI search visibility and generative engine optimization (GEO). It checks how
often ChatGPT, Gemini, Claude, Perplexity, Grok and DeepSeek mention your brand when someone asks a question you
care about, and tries to do it as cheaply as possible.

You give it a brand and one or more questions. It asks each provider a few times and tells you
whether the brand showed up, where in the list, whether it was cited, and which competitors
appeared instead. No dependencies, just Node 20+.

## Setup

```bash
git clone <repo-url>
cd brand-ai-visibility
cp .env.example .env     # add your keys, providers without one are skipped
npm test                 # optional, never touches a real API (npm install first if you want to lint too)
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

# export for a spreadsheet or another tool
node bin/visibility.js run --brand papertrack --format csv --output result.csv
```

`npm link` gives you a `brand-visibility` command if you prefer that.

![Example output of a run with two questions and four samples](docs/result.png)

| Option | |
|---|---|
| `--brand` | brand to look for (required) |
| `--alias "a,b"` | other names or the domain |
| `--q "question"` | a question, can be repeated. Without any, a sample question is used |
| `--questions-file f` | one question per line, `#` starts a comment |
| `--samples n` | answers per question and provider, default 3 |
| `--providers "a,b"` | any of `openai,gemini,anthropic,perplexity,grok,deepseek` |
| `--competitors "a,b"` | competitor names to count |
| `--match-case` | match brand and competitor names case-sensitively |
| `--maxTokens n` | output token cap, default 350 |
| `--search list\|all` | turn on web search, e.g. `openai,anthropic` |
| `--maxSearches n` | max searches per request, default 2 |
| `--timeout s` | give up on a request after this many seconds, default 60 |
| `--retries n` | retries on timeouts, 429 and 5xx, `0` turns it off, default 3 |
| `--by-question` | also print the mention rate for each question |
| `--format table\|json\|csv` | how to print the result, default `table`. `json` and `csv` go to stdout and all other messages to stderr, so you can pipe them |
| `--output f` | write the `json` or `csv` to a file instead of stdout |
| `--fresh` | ignore the cache |

The output is a summary table (mention rate with its 95% interval, average position, citations, searches, cost) and
`.visibility/results.json`. Cache, pending batches and results all live in `.visibility/`, which
git ignores.

## Keeping the cost down

- Brand matching, ranking and competitor counting happen locally. No second LLM call to judge answers.
- Cheap models by default, and a cap on output tokens, since output is the expensive part.
- Every answer is cached on disk, so repeating a run costs nothing.
- Batch mode takes about 50% off on OpenAI, Anthropic and Gemini.
- Gemini's thinking is switched off.
- Web search is off unless you ask for it, because it multiplies the cost by roughly ten.

For 20 questions at 3 samples across OpenAI, Gemini, Anthropic and Perplexity I get about $0.40 a week without search
and $4 to $6 with it. There's a spreadsheet with the model behind those numbers in
[`docs/cost-model.xlsx`](docs/cost-model.xlsx). Prices in it are approximations, check them
against the providers' pricing pages before relying on them.

### Batch mode

`submit` skips anything that's already cached or sitting in a pending batch, so running it twice
doesn't send duplicates. `collect` shows unfinished batches as pending and you can run it again
later. Perplexity, Grok and DeepSeek have no batch discount here, so `submit` just calls them directly. Grok and DeepSeek have no web search in this tool.

### Web search

OpenAI goes through the Responses API with the `web_search` tool, Anthropic uses its `web_search`
tool, Gemini uses `google_search` grounding. The model doesn't change, but the output cap goes up
to 800 tokens and the results are cached separately from the no-search ones.

## How names are matched

A name has to appear as a whole word: `track` doesn't match "tracking", `Pitch` doesn't match
"Pitchbook". Brand and aliases ignore case. A competitor written as one capitalised word (`Pitch`,
`Notion`, `Slack`) is matched case-sensitively, since those are usually also ordinary words and
"pitch deck" shouldn't count as a mention of Pitch. Sentence-initial uses can still slip through.

If your own brand is a common word, add `--match-case`. Put the domain in `--alias` too, since
answers often mention it on its own (`--alias "papertrack.io"`).

## When something goes wrong

Requests time out after 60 seconds. Timeouts, network errors, 429 and 5xx responses are retried up
to 3 times, waiting longer each time and honouring `Retry-After`. A failure in one provider is
reported at the end and doesn't stop the others.

Creating a batch is the exception: it's only retried on 429, 503 and 529, never after a timeout
or a 500, because the batch may already exist and you'd pay for it twice.

The cache, the batch list and `results.json` are written atomically. If `batches.json` is ever
corrupt the run stops instead of carrying on as if there were no batches, since that would resend
(and pay for) everything. `submit` and `collect` take a lock so two of them can't overwrite each
other's state. If some requests inside a batch fail, `collect` says so and the next `submit` sends
just those again.

What it can't cover: if the process dies after a provider created a batch but before
`batches.json` was saved, that batch is orphaned and still billed.

## How much to trust the numbers

Every provider row shows the mention rate with a 95% Wilson interval. With 3 answers, "67%" can
mean anything from about 21% to 94%. Below 10 answers per provider the tool prints a warning, and
tells you that about 43 answers get you to roughly +/-15 points (worst case, rate near 50%).

Two caveats. The interval treats answers as independent draws, and the main table pools all
questions, which looks more precise than it is when the questions behave very differently. Use
`--by-question` to see each one separately. And when comparing two weeks, if the intervals overlap
a lot, don't read the change as real.

## Layout

```
bin/visibility.js    entry point
src/cli/             argument parsing, .env, help
src/commands/        run, submit, collect
src/core/            jobs, analysis, cost, report, store, config (no network)
src/providers/       one file per provider, same interface
src/lib/             http client (timeouts, retries), atomic writes, lock file
test/unit, test/e2e  tests, no real network
tests-support/       fake versions of the provider APIs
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
- SQLite history for weekly trends, with a proper test for week-over-week changes
