const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Marka tespiti, listedeki sıra, atıf ve rakip sayımı: tamamen lokal, LLM maliyeti yok. */
export function makeAnalyzer({ brand, aliases = [], competitors = [] }) {
  const names = [brand, ...aliases].map((s) => s.trim()).filter(Boolean);
  const re = new RegExp(`(${names.map(esc).join('|')})`, 'i');
  return function analyze(text, citations = []) {
    const lines = text.split('\n').filter((l) => /^\s*(\d+[.)]|[-*•]|\*\*)/.test(l));
    const idx = lines.findIndex((l) => re.test(l));
    const lower = text.toLowerCase();
    return {
      mentioned: re.test(text),
      rank: idx >= 0 ? idx + 1 : null,
      cited: citations.some((u) => re.test(u)),
      competitors: competitors.filter((c) => lower.includes(c.toLowerCase())),
    };
  };
}
