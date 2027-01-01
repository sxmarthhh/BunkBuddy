import { useEffect, useState } from "react";
import { profileView } from "./privacy.js";
import { factors } from "./matching.js";

export function directoryCache() {
  return { pages: new Map(), cards: new Map(), areas: [] };
}
function requestOptions(opts) {
  const filters = {};
  for (const [k, v] of Object.entries(opts.filters || {})) {
    if (!v) continue;
    filters[k] = /^\d$/.test(k) ? factors[k][2].indexOf(v) : v;
  }
  return JSON.stringify({ ...opts, filters });
}
// Scope the short cache to one signed-in user, one portal and one authorization snapshot.
// Only projected anonymous cards enter the cache. Re-resolve relationships on every render.
export function useDirectory(ctx, opts) {
  const cache = ctx.directory;
  const key = requestOptions(opts);
  const [page, setPage] = useState(null);
  const [attempt, retry] = useState(0);
  const enabled = ctx.d.paged;
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    async function query() {
      try {
        let value = cache.pages.get(key);
        if (!value || Date.now() - value.at > 15000) {
          const data = await ctx.rpc("page", null, JSON.parse(key));
          if (!live) return;
          value = {
            at: Date.now(),
            total: data.total,
            rows: data.people.map((row) => profileView(row, false)),
          };
          if (data.areas) cache.areas = data.areas;
          if (cache.pages.size >= 6)
            cache.pages.delete(cache.pages.keys().next().value);
          cache.pages.set(key, value);
        }
        for (const row of value.rows) cache.cards.set(row.id, row);
        setPage({ ...value, key, cache });
      } catch (e) {
        if (live)
          setPage({
            error: e.message || "Could not load matches.",
            key,
            cache,
          });
      }
    }
    const timer = setTimeout(query, opts.q ? 300 : 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [cache, key, enabled, attempt]);
  if (!enabled) return null;
  if (page?.key !== key || page?.cache !== cache)
    return { loading: true, rows: [] };
  return {
    ...page,
    rows: (page.rows || []).map((p) => ctx.find(p.id) || p),
    retry: () => {
      setPage(null);
      retry(attempt + 1);
    },
  };
}
