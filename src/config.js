import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';

export const PROVIDER_NAMES = ['openai', 'gemini', 'anthropic', 'perplexity'];
// Batch indirimi olan servisler. Perplexity'nin batch'i ayrı bir Agent API üzerinden çalışıyor
// ve ayrı bir indirimi yok; bu yüzden anlık çalıştırılır.
export const BATCHABLE = ['openai', 'gemini', 'anthropic'];
export const BATCH_DISCOUNT = 0.5;
export const KEY_ENV = {
  openai: 'OPENAI_API_KEY',
  gemini: 'GEMINI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  perplexity: 'PERPLEXITY_API_KEY',
};
export const DEFAULT_QUESTION =
  'What are the best tools to track who opens and reads a PDF or pitch deck?';
export const SYSTEM =
  'Answer concisely (max ~200 words). Give a short ranked list of tools, one line each.';
export const COMMANDS = ['run', 'submit', 'collect'];

/**
 * Model, fiyat ve base URL ayarları. Fiyatlar $/1M token ve YAKLAŞIKTIR; güncel fiyat
 * sayfalarıyla doğrula. Model adları env ile değiştirilebilir.
 *  - searchFee : arama başına $ (OpenAI $10-30/1k arası raporlanıyor, Anthropic $10/1k, Gemini $14/1k)
 *  - extraIn   : arama başına sabit ek input token (OpenAI mini modellerde ~8k)
 *  - perRequest: istek başı sabit ücret (Perplexity)
 */
export function buildConfig(env = process.env) {
  const url = (key, def) => (env[key] || def).replace(/\/+$/, '');
  return {
    openai: {
      model: env.OPENAI_MODEL || 'gpt-4o-mini',
      price: [0.15, 0.6], searchFee: 0.01, extraIn: 8000,
      baseUrl: url('OPENAI_BASE_URL', 'https://api.openai.com'),
    },
    gemini: {
      model: env.GEMINI_MODEL || 'gemini-2.5-flash-lite',
      price: [0.1, 0.4], searchFee: 0.014,
      baseUrl: url('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com'),
    },
    anthropic: {
      model: env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
      price: [1.0, 5.0], searchFee: 0.01,
      baseUrl: url('ANTHROPIC_BASE_URL', 'https://api.anthropic.com'),
    },
    perplexity: {
      model: env.PERPLEXITY_MODEL || 'sonar',
      price: [1.0, 1.0], perRequest: 0.005,
      baseUrl: url('PERPLEXITY_BASE_URL', 'https://api.perplexity.ai'),
    },
  };
}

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
