import { KEY_ENV, parseOptions } from './config.js';
import { createContext } from './context.js';
import { loadDotEnv } from './env.js';
import { collect, run, submit } from './commands.js';

const HELP = `brand-visibility – AI servislerinde marka görünürlüğü (düşük maliyetli)

Kullanım:
  brand-visibility <run|submit|collect> --brand <marka> [seçenekler]

Komutlar:
  run       anlık sorgu (hepsi senkron)
  submit    OpenAI/Anthropic/Gemini için batch aç (~%50 ucuz), Perplexity'yi anlık çalıştır
  collect   bekleyen batch'leri kontrol et, biteni indir, raporu bas

Seçenekler:
  --brand <ad>              marka adı (zorunlu)
  --alias "a,b"             marka takma adları / alan adı
  --q "soru"                soru (tekrarlanabilir)
  --questions-file <dosya>  satır başına bir soru (# ile yorum)
  --samples <n>             soru başına örnek sayısı (varsayılan 3)
  --providers "a,b"         openai,gemini,anthropic,perplexity
  --competitors "a,b"       rakip adları (lokal sayım)
  --maxTokens <n>           çıktı token sınırı (varsayılan 350)
  --search <liste|all>      web search aç (ör. openai,anthropic veya all) – maliyeti ~10x artırır
  --maxSearches <n>         istek başına arama üst sınırı (varsayılan 2)
  --fresh                   cache'i yok say
  -h, --help                bu yardım

collect'e submit'teki ile AYNI --q/--samples/--providers/--maxTokens/--search verilmeli.
Anahtarlar: OPENAI_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY, PERPLEXITY_API_KEY (.env desteklenir).
`;

export async function main(argv = process.argv.slice(2), env = process.env) {
  try {
    loadDotEnv(env);
    const opts = parseOptions(argv);
    if (opts.cmd === 'help') { console.log(HELP); return 0; }

    // run/submit için anahtarı olmayan servisleri uyarıyla atla
    if (opts.cmd !== 'collect') {
      const missing = opts.providers.filter((p) => !env[KEY_ENV[p]]);
      for (const p of missing) console.warn(`Uyarı: ${KEY_ENV[p]} yok, ${p} atlanıyor`);
      opts.providers = opts.providers.filter((p) => !missing.includes(p));
      if (!opts.providers.length) throw new Error('Hiç API anahtarı bulunamadı (.env.example dosyasına bak)');
    }

    const ctx = createContext(opts, { env });
    await ctx.store.init();
    await { run, submit, collect }[opts.cmd](ctx);
    return 0;
  } catch (e) {
    console.error(`Hata: ${e.message}`);
    return 1;
  }
}
