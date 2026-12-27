/**
 * Counts wrong guesses and blocks a key once it has too many. Kept in memory, which is
 * enough for the single server this runs on.
 */
export function missLimiter(max: number, windowMs: number) {
  const misses = new Map<string, { n: number; until: number }>();
  return {
    blocked(...keys: string[]) {
      return keys.some((k) => {
        const m = misses.get(k);
        return !!m && m.until > Date.now() && m.n >= max;
      });
    },
    miss(...keys: string[]) {
      const now = Date.now();
      if (misses.size > 5000) for (const [k, m] of misses) if (m.until <= now) misses.delete(k);
      for (const k of keys) {
        const m = misses.get(k);
        if (m && m.until > now) m.n++;
        else misses.set(k, { n: 1, until: now + windowMs });
      }
    },
  };
}
