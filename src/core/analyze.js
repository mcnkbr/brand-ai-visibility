const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A name only counts as a whole word, so "Pitch" doesn't match "Pitchbook" or "pitched", and
// "track" doesn't match "tracking". Dots and other symbols inside a name (papertrack.io) are fine.
function matcher(name, caseSensitive) {
  const body = esc(name).replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, caseSensitive ? 'u' : 'iu');
}

// "Pitch", "Notion", "Slack": one capitalised word, which is usually also an ordinary word.
// Matching those case-sensitively keeps "pitch deck" from counting as a mention of Pitch.
const looksLikeCommonWord = (name) => /^\p{Lu}\p{Ll}+$/u.test(name);

/**
 * Brand match, position in the answer's list, citations and competitor counts. Local only, no LLM call.
 * Brand and aliases ignore case unless matchCase is set. Competitors that look like common
 * words are always matched case-sensitively.
 */
export function makeAnalyzer({ brand, aliases = [], competitors = [], matchCase = false }) {
  const brandMatchers = [brand, ...aliases].map((s) => s.trim()).filter(Boolean).map((n) => matcher(n, matchCase));
  const competitorMatchers = competitors.map((c) => [c, matcher(c, matchCase || looksLikeCommonWord(c))]);
  const isBrand = (text) => brandMatchers.some((m) => m.test(text));

  return function analyze(text, citations = []) {
    const lines = text.split('\n').filter((l) => /^\s*(\d+[.)]|[-*•]|\*\*)/.test(l));
    const idx = lines.findIndex(isBrand);
    return {
      mentioned: isBrand(text),
      rank: idx >= 0 ? idx + 1 : null,
      cited: citations.some(isBrand),
      competitors: competitorMatchers.filter(([, m]) => m.test(text)).map(([c]) => c),
    };
  };
}
