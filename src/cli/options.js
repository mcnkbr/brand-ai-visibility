import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { COMMANDS, DEFAULT_QUESTION } from '../constants.js';
import { BATCHABLE, PROVIDER_NAMES } from '../providers/index.js';

const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
function posInt(name, v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} must be a positive integer (got ${v})`);
  return n;
}
function nonNegInt(name, v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} must be 0 or a positive integer (got ${v})`);
  return n;
}

export function parseOptions(argv = process.argv.slice(2), readFile = (f) => readFileSync(f, 'utf8')) {
  const { values: v, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      brand: { type: 'string' },
      alias: { type: 'string', default: '' },
      q: { type: 'string', multiple: true },
      'questions-file': { type: 'string' },
      samples: { type: 'string', default: '3' },
      providers: { type: 'string', default: PROVIDER_NAMES.join(',') },
      competitors: { type: 'string', default: '' },
      maxTokens: { type: 'string', default: '350' },
      fresh: { type: 'boolean', default: false },
      search: { type: 'string', default: '' },
      maxSearches: { type: 'string', default: '2' },
      timeout: { type: 'string', default: '60' },
      retries: { type: 'string', default: '3' },
      'by-question': { type: 'boolean', default: false },
      'match-case': { type: 'boolean', default: false },
      format: { type: 'string', default: 'table' },
      output: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  const cmd = v.help ? 'help' : positionals[0] || 'run';
  if (cmd === 'help') return { cmd };
  if (!COMMANDS.includes(cmd)) throw new Error(`Unknown command: ${cmd} (use ${COMMANDS.join(' | ')})`);
  if (!v.brand) throw new Error('--brand is required (e.g. --brand papertrack)');

  if (!['table', 'json', 'csv'].includes(v.format)) throw new Error(`--format must be table, json or csv (got ${v.format})`);
  if (v.output && v.format === 'table') throw new Error('--output needs --format json or --format csv');

  const providers = list(v.providers);
  for (const p of providers) {
    if (!PROVIDER_NAMES.includes(p)) throw new Error(`Unknown provider: ${p} (valid: ${PROVIDER_NAMES.join(', ')})`);
  }
  const searchList = v.search === 'all' ? BATCHABLE : list(v.search);
  for (const p of searchList) {
    if (!PROVIDER_NAMES.includes(p)) throw new Error(`--search: unknown provider ${p}`);
  }

  let questions = v.q ?? [];
  if (v['questions-file']) {
    questions = [...questions, ...readFile(v['questions-file']).split(/\r?\n/)
      .map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))];
  }
  if (!questions.length) questions = [DEFAULT_QUESTION];

  return {
    cmd,
    brand: v.brand,
    aliases: list(v.alias),
    competitors: list(v.competitors),
    questions,
    providers,
    samples: posInt('samples', v.samples),
    maxTokens: posInt('maxTokens', v.maxTokens),
    maxSearches: posInt('maxSearches', v.maxSearches),
    timeout: posInt('timeout', v.timeout),
    retries: nonNegInt('retries', v.retries),
    byQuestion: v['by-question'],
    matchCase: v['match-case'],
    format: v.format,
    output: v.output,
    fresh: v.fresh,
    search: new Set(searchList),
  };
}
