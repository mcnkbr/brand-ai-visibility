export const HELP = `brand-visibility: check how often AI assistants mention your brand

usage:
  brand-visibility <run|submit|collect> --brand <name> [options]

commands:
  run       ask everything right now
  submit    open batches for OpenAI/Anthropic/Gemini (about half price), call the others directly
  collect   poll pending batches, fetch the finished ones, print the report

options:
  --brand <name>            brand to look for (required)
  --alias "a,b"             other names or the domain
  --q "question"            a question, can be repeated
  --questions-file <file>   one question per line, # starts a comment
  --samples <n>             answers per question and provider (default 3)
  --providers "a,b"         openai,gemini,anthropic,perplexity,grok,deepseek
  --competitors "a,b"       competitor names to count
  --maxTokens <n>           output token cap (default 350)
  --search <list|all>       turn on web search, e.g. openai,anthropic or all (roughly 10x the cost)
  --maxSearches <n>         max searches per request (default 2)
  --timeout <seconds>       give up on a request after this long (default 60)
  --retries <n>             retries on timeouts, 429 and 5xx, 0 to disable (default 3)
  --by-question             also print the mention rate for each question
  --format <table|json|csv> how to print the result (default table). json and csv go to stdout,
                            everything else goes to stderr, so you can pipe it
  --output <file>           write the json or csv to a file instead of stdout
  --match-case              match brand and competitor names case-sensitively
  --fresh                   ignore the cache
  -h, --help                show this

Give collect the same --q/--samples/--providers/--maxTokens/--search you gave submit.
Keys: OPENAI_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY, PERPLEXITY_API_KEY, XAI_API_KEY, DEEPSEEK_API_KEY (a .env file works too).
`;
