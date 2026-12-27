// Backups kept on this device, separate from the live planner.
// Every change is snapshotted (at most every 10 minutes), plus one per day.
// Keeps the last 30 recent snapshots and the last 60 daily ones in IndexedDB,
// so a cleared or broken planner can be restored from the Our family page.
(function (root) {
  "use strict";
  const DB = "lifePlannerBackups", STORE = "snaps", RECENT = 30, DAILY = 60, GAP = 10 * 60 * 1000;
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!root.indexedDB) return rej(new Error("no IndexedDB"));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { const s = r.result.createObjectStore(STORE, { keyPath: "id" }); s.createIndex("t", "t"); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const tx = (mode, fn) => db().then((d) => new Promise((res, rej) => { const t = d.transaction(STORE, mode); const out = fn(t.objectStore(STORE)); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }));
  const day = (t) => new Date(t).toISOString().slice(0, 10);
  let last = 0, lastJson = "", pend = null, waiting = null;
  // leaving or hiding the page: save the waiting copy now instead of losing it
  const flush = () => { if (waiting) { const w = waiting; waiting = null; clearTimeout(pend); w(); } };
  root.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  // summary shown in the list, so you can tell backups apart
  function summary(S) {
    try {
      const f = S.family || {}, ppl = (f.partners || []).map((p) => (p.name || "").split(" ")[0]).filter(Boolean);
      const answers = Object.values(S.quizzes || {}).reduce((n, q) => n + Object.keys((q && q.a) || {}).length, 0);
      return { abroad: !!S.abroad, people: ppl, kids: (f.children || []).map((c) => c.name || (c.code ? "Planning " + c.code : "")).filter(Boolean), answers, events: (S.events || []).length, goals: ((S.money || {}).goals || []).length };
    } catch { return {}; }
  }
  // how much is in a copy: quiz answers count most, then people, events and goals
  const weight = (m) => !m ? 0 : (m.answers || 0) * 3 + (m.people || []).length * 5 + (m.kids || []).length * 5 + (m.events || 0) + (m.goals || 0) * 2 + (m.abroad ? 5 : 0);
  // the fullest copy on this device, to offer when the planner looks empty
  async function best(key) {
    const all = await list(key); if (!all.length) return null;
    return all.reduce((b, r) => weight(r.sum) > weight(b.sum) ? r : b, all[0]);
  }
  async function snap(key, json, S, force) {
    const now = Date.now();
    if (!force && !lastJson) { // first call this visit: compare with the newest stored copy
      lastJson = "-";
      try { const rows = (await tx("readonly", (st) => st.getAll()) || []).filter((r) => r.key === key).sort((x, y) => y.t - x.t); if (rows[0]) { lastJson = rows[0].json; last = rows[0].t; } } catch {}
    }
    if (!force && json === lastJson) return;
    if (!force && now - last < GAP && day(now) === day(last)) { // too soon: save this version when the gap is up
      clearTimeout(pend); waiting = () => snap(key, json, S, true).catch(() => {}); pend = setTimeout(waiting, last + GAP - now); return;
    }
    clearTimeout(pend); waiting = null;
    last = now; lastJson = json;
    const rec = { id: `${key}|${now}`, key, t: now, day: day(now), size: json.length, sum: summary(S), json };
    await tx("readwrite", (s) => s.put(rec));
    await prune(key);
  }
  async function list(key) {
    const all = await tx("readonly", (s) => s.getAll());
    return (all || []).filter((r) => r.key === key).sort((a, b) => b.t - a.t).map(({ json, ...r }) => r);
  }
  async function get(id) { return tx("readonly", (s) => s.get(id)); }
  async function prune(key) {
    const all = (await tx("readonly", (s) => s.getAll()) || []).filter((r) => r.key === key).sort((a, b) => b.t - a.t);
    const keep = new Set(all.slice(0, RECENT).map((r) => r.id));
    const seen = new Set();
    for (const r of all) { if (!seen.has(r.day) && seen.size < DAILY) { seen.add(r.day); keep.add(r.id); } }
    // never drop the fullest copies, so days of an empty or broken planner can't push out the good one
    [...all].sort((a, b) => weight(b.sum) - weight(a.sum) || b.t - a.t).slice(0, 3).forEach((r) => keep.add(r.id));
    const drop = all.filter((r) => !keep.has(r.id));
    if (drop.length) await tx("readwrite", (s) => drop.forEach((r) => s.delete(r.id)));
  }
  // ask the browser not to clear this site's storage on its own (Safari and Chrome honor it for installed apps)
  async function persist() { try { if (navigator.storage && navigator.storage.persist) return (await navigator.storage.persisted()) || (await navigator.storage.persist()); } catch {} return false; }
  root.LPBackup = { snap, list, get, persist, summary, best, weight };
})(window);
