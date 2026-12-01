import { createContext } from '../core/context.js';
import { collect, run, submit } from '../commands/index.js';
import { KEY_ENV } from '../providers/index.js';
import { loadDotEnv } from './dotenv.js';
import { HELP } from './help.js';
import { parseOptions } from './options.js';

const COMMAND_FNS = { run, submit, collect };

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
    await COMMAND_FNS[opts.cmd](ctx);
    return 0;
  } catch (e) {
    console.error(`Hata: ${e.message}`);
    return 1;
  }
}
