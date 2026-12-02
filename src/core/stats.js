const Z95 = 1.96;

// Wilson score interval for a proportion. Behaves much better than the textbook formula
// for small n and for rates near 0% or 100%, which is exactly where we live.
export function wilson(hits, n, z = Z95) {
  if (!n) return null;
  const p = hits / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

// Answers needed for a +/- margin (0.15 = 15 points) at 95%, worst case (rate near 50%).
export const samplesFor = (margin, z = Z95) => Math.ceil((z * z * 0.25) / (margin * margin));

export const pct = (x) => Math.round(x * 100);

// Below this many answers a rate swings too much to read anything into it (rule of thumb, not a law).
export const MIN_USEFUL_N = 10;
