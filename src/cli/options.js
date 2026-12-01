import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { COMMANDS, DEFAULT_QUESTION } from '../constants.js';
import { BATCHABLE, PROVIDER_NAMES } from '../providers/index.js';

const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
function posInt(name, v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} pozitif bir tam sayı olmalı (verilen: ${v})`);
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
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  const cmd = v.help ? 'help' : positionals[0] || 'run';
  if (cmd === 'help') return { cmd };
  if (!COMMANDS.includes(cmd)) throw new Error(`Bilinmeyen komut: ${cmd} (kullanım: ${COMMANDS.join(' | ')})`);
  if (!v.brand) throw new Error('--brand zorunlu (örn. --brand papertrack)');

  const providers = list(v.providers);
  for (const p of providers) {
    if (!PROVIDER_NAMES.includes(p)) throw new Error(`Bilinmeyen servis: ${p} (geçerli: ${PROVIDER_NAMES.join(', ')})`);
  }
  const searchList = v.search === 'all' ? BATCHABLE : list(v.search);
  for (const p of searchList) {
    if (!PROVIDER_NAMES.includes(p)) throw new Error(`--search için bilinmeyen servis: ${p}`);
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
    fresh: v.fresh,
    search: new Set(searchList),
  };
}
