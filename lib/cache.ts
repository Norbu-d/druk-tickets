/**
 * Remembers the result of `load` for `ms`. However many people ask at once, only one
 * query runs and they all share it. If a refresh fails, the last good value is served.
 *
 * For showing pages only. Selling and scanning always read the database directly.
 */
export function cached<T>(ms: number, load: () => Promise<T>): () => Promise<T> {
  let last: { value: T } | undefined;
  let freshUntil = 0;
  let pending: Promise<T> | undefined;

  return () => {
    if (last && Date.now() < freshUntil) return Promise.resolve(last.value);
    pending ??= load()
      .then((value) => {
        last = { value };
        freshUntil = Date.now() + ms;
        return value;
      })
      .catch((e) => {
        if (!last) throw e;
        console.error("Serving the last good copy:", e);
        freshUntil = Date.now() + 1000;
        return last.value;
      })
      .finally(() => { pending = undefined; });
    return pending;
  };
}
