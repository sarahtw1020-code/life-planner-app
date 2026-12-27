/* Adaptive parenting-style quiz engine.
 *
 * - A short core set covers every style, then each next question is the one that best
 *   separates the styles you're currently torn between.
 * - You can pick up to 3 answers. Picks split the question's points, and picking more
 *   than one queues a "fork": a follow-up chosen to tell exactly those styles apart.
 * - It stops ("locked in") when your percentages stop moving: over your last STABLE_N
 *   answers no top style moved more than LOCK_DELTA points.
 *
 * - Question types: normal (pick up to 3), "single" (one answer) and "yesno" (two answers).
 *   An option's `then` asks a "why" follow-up (a question marked followOnly) right away.
 *
 * Pure functions, no DOM. Works in the browser (window.QuizEngine) and in Node (tests).
 */
(function (root) {
  const CORE_N = 12, MIN_N = 18, STABLE_N = 6, LOCK_DELTA = 2, MAX_PICKS = 3, TYPED_SHARE = 0.5, TIE = 3, EVIDENCE = 75;
  // No question limit: a quiz keeps asking until the result is locked in (or every question is used up).
  const MAX_N = Infinity;
  const LOCK_V = 2; // bump when the lock rule changes, so saved lock-ins get re-checked
  const typed = (q) => q.type === "single" || q.type === "yesno";

  // Merge quiz.json questions (ids c01…) with the extra bank (ids b001…)
  function buildBank(Q, B) {
    const core = (Q.questions || []).map((q, i) => ({ ...q, id: q.id || "c" + String(i + 1).padStart(2, "0"), src: "core" }));
    const extra = ((B && B.questions) || []).map((q, i) => ({ ...q, id: q.id || "b" + String(i + 1).padStart(3, "0"), src: "bank" }));
    const all = [...core, ...extra];
    const ids = Q.profiles.map((p) => p.id);
    all.forEach((q) => {
      q.best = {}; q.prim = q.options.map((o) => { let top = null, tv = 0; Object.entries(o.points || {}).forEach(([k, v]) => { if (v > tv) { tv = v; top = k; } }); return tv >= 3 ? top : null; });
      q.options.forEach((o) => Object.entries(o.points || {}).forEach(([k, v]) => (q.best[k] = Math.max(q.best[k] || 0, v))));
    });
    // Core set: greedy pick of quiz.json questions so every style is a primary early on
    const coreSet = [], seen = {};
    ids.forEach((id) => (seen[id] = 0));
    const pool = core.slice();
    while (coreSet.length < Math.min(CORE_N, pool.length)) {
      let best = null, bs = -1;
      pool.forEach((q) => { if (coreSet.includes(q)) return; const s = q.prim.reduce((a, p) => a + (p && seen[p] < 2 ? 1 / (1 + seen[p]) : 0), 0); if (s > bs) { bs = s; best = q; } });
      coreSet.push(best); best.prim.forEach((p) => p && seen[p]++);
    }
    return { all, byId: Object.fromEntries(all.map((q) => [q.id, q])), coreIds: coreSet.map((q) => q.id), ids, profiles: Q.profiles, mode: Q.mode || "blend", insights: { ...(Q.insights || {}), ...((B && B.insights) || {}) } };
  }

  // Score a list of answered question ids (in order) → affinity and percentages
  function score(bank, answers, order) {
    const raw = {}, max = {};
    bank.ids.forEach((id) => { raw[id] = 0; max[id] = 0; });
    let n = 0;
    order.forEach((qid) => {
      const q = bank.byId[qid], picks = answers[qid]; if (!q || !picks || !picks.length) return; n++;
      Object.entries(q.best).forEach(([k, v]) => { if (k in max) max[k] += v; });
      const w = 1 / picks.length;
      picks.forEach((oi) => Object.entries((q.options[oi] || {}).points || {}).forEach(([k, v]) => { if (k in raw) raw[k] += v * w; }));
    });
    const aff = {}; bank.ids.forEach((id) => (aff[id] = max[id] ? raw[id] / max[id] : 0));
    const wt = {}; let tot = 0; bank.ids.forEach((id) => { wt[id] = aff[id] ** 2; tot += wt[id]; });
    const exact = bank.ids.map((id) => ({ id, v: tot ? (wt[id] / tot) * 100 : 0 }));
    const pct = {}; let used = 0;
    exact.forEach((x) => { pct[x.id] = Math.floor(x.v); used += pct[x.id]; });
    exact.slice().sort((a, b) => (b.v % 1) - (a.v % 1)).slice(0, tot ? 100 - used : 0).forEach((x) => pct[x.id]++);
    const exactPct = Object.fromEntries(exact.map((x) => [x.id, x.v]));
    const ranked = bank.ids.slice().sort((a, b) => exactPct[b] - exactPct[a]);
    const lvl = Object.fromEntries(bank.ids.map((id) => [id, Math.round(aff[id] * 100)]));
    if (bank.mode === "traits") ranked.sort((a, b) => aff[b] - aff[a]);
    return { n, aff, pct, exactPct, ranked, lvl, max };
  }


  // Per-trait certainty from how consistent the answers about that trait are.
  // Each question that measures a trait gives a reading r = points earned / points possible (0..1).
  // Mean of readings = the trait's level; their spread / sqrt(count) = how unsure we still are.
  const CUTS = [0.35, 0.55, 0.75], SURE_SE = 0.08, MIN_READS = 3, Z = 1;
  function traitStats(bank, answers, order) {
    const R = {}; bank.ids.forEach((id) => (R[id] = []));
    order.forEach((qid) => {
      const q = bank.byId[qid], picks = answers[qid]; if (!q || !picks || !picks.length) return;
      const w = 1 / picks.length, got = {};
      picks.forEach((oi) => Object.entries((q.options[oi] || {}).points || {}).forEach(([k, v]) => (got[k] = (got[k] || 0) + v * w)));
      Object.entries(q.best).forEach(([k, b]) => { if (R[k] && b > 0) R[k].push(Math.min(1, (got[k] || 0) / b)); });
    });
    const out = {};
    bank.ids.forEach((id) => {
      const r = R[id], k = r.length, m = k ? r.reduce((a, x) => a + x, 0) / k : 0.5;
      const v = k > 1 ? r.reduce((a, x) => a + (x - m) ** 2, 0) / (k - 1) : 0.25;
      const se = Math.sqrt(Math.max(v, 0.02) / Math.max(1, k)); // small floor: a couple of identical answers isn't proof
      const dist = Math.min(...CUTS.map((c) => Math.abs(m - c)));
      out[id] = { k, m, se, dist, sure: k >= MIN_READS && (dist >= Z * se || se <= SURE_SE), need: k < MIN_READS ? 10 + MIN_READS - k : (Z * se) / Math.max(dist, 0.01) };
    });
    return out;
  }
  // Sure = in every group, we know which trait leads (or that the top ones are a real tie).
  // Unsure groups return their top two traits: next() asks questions that tell those two apart.
  const ZG = 1.3, TIE_D = 0.12, TIE_SE = 0.12;
  function traitUnsure(bank, answers, order) {
    const t = traitStats(bank, answers, order), groups = {};
    bank.profiles.forEach((p) => (groups[p.group || "all"] = groups[p.group || "all"] || []).push(p.id));
    const out = [];
    Object.values(groups).forEach((ids) => {
      const few = ids.filter((id) => t[id].k < MIN_READS); if (few.length) { out.push(...few.map((id) => [id, 99])); return; }
      const r = ids.slice().sort((a, b) => t[b].m - t[a].m); if (r.length < 2) return;
      const A = t[r[0]], B = t[r[1]], d = A.m - B.m, sd = Math.sqrt(A.se ** 2 + B.se ** 2);
      const band = (x) => CUTS.filter((c) => x.m >= c).length, bandSure = (x) => x.dist >= x.se;
      // settled: a clear leader, a real tie, or both clearly at the same level (e.g. both Strong)
      if (d >= ZG * sd || (d <= TIE_D && sd <= TIE_SE) || (band(A) === band(B) && bandSure(A) && bandSure(B))) return;
      const need = (ZG * sd) / Math.max(d, 0.01); out.push([r[0], need], [r[1], need]);
    });
    return out.sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  }

  // How settled is the result? Compare now vs STABLE_N answers ago (top 5 styles)
  function confidence(bank, st) {
    const order = st.order.filter((q) => st.a[q] && st.a[q].length);
    const n = order.length;
    if (n < 3) { delete st.lockedAt; return { n, conf: 0, locked: false, drift: 100 }; }
    const now = score(bank, st.a, order);
    const back = score(bank, st.a, order.slice(0, Math.max(1, n - STABLE_N)));
    const top = new Set([...now.ranked.slice(0, 5), ...back.ranked.slice(0, 5)]);
    const val = (sc, id) => (bank.mode === "traits" ? sc.aff[id] * 100 : sc.exactPct[id]);
    const lim = bank.mode === "traits" ? 2.5 : 1; // traits move in bigger steps
    let drift = 0; (bank.mode === "traits" ? bank.ids : [...top]).forEach((id) => (drift = Math.max(drift, Math.abs(val(now, id) - val(back, id)) / lim)));
    // Ties are a real answer: results that sit within TIE points of each other may swap places
    // without counting as "unsettled", so someone who is equally three things can still lock in.
    const v = (id) => val(now, id), pos = (sc, id) => sc.ranked.indexOf(id);
    const pairs = [...new Set([...now.ranked.slice(0, 4), ...back.ranked.slice(0, 4)])];
    const orderSame = pairs.every((a, i) => pairs.slice(i + 1).every((b) => (pos(now, a) < pos(now, b)) === (pos(back, a) < pos(back, b)) || Math.abs(v(a) - v(b)) <= TIE));
    const stab = Math.max(0, Math.min(1, 1 - (drift - LOCK_DELTA) / 18));
    const vol = Math.min(1, n / MIN_N);
    // enough evidence: each top result has had a fair number of chances to show up (blend quizzes)
    // Only needed when results are close: a clear 70% one-style result doesn't need the extra questions.
    const lead = now.exactPct[now.ranked[0]];
    const thin = bank.mode === "traits" ? [] : now.ranked.slice(0, 3).filter((id) => now.exactPct[id] >= lead - 20 && now.max[id] < EVIDENCE);
    let locked = n >= MIN_N && drift <= LOCK_DELTA && (orderSame || drift <= 1) && !thin.length;
    // Traits: locked only when every group is settled (see traitUnsure). There is no question cap:
    // while a group is unsure, next() asks questions that tell its top two traits apart.
    const unsure = bank.mode === "traits" ? traitUnsure(bank, st.a, order) : [];
    if (bank.mode === "traits") locked = n >= MIN_N && !unsure.length;
    // Once a result locks in it stays locked in (saved on the quiz), even if later answers
    // ("Ask me more questions") or an edited question move it a little. Undo past that point, or Start over, clears it.
    // Locks saved under older rules (before LOCK_V) are re-checked against the current rule.
    if (st.lockedAt && st.lockV !== LOCK_V) { delete st.lockedAt; delete st.replayed; }
    if (st.lockedAt && n < st.lockedAt) delete st.lockedAt;
    if (locked && !st.lockedAt) { st.lockedAt = n; st.lockV = LOCK_V; }
    // Answers saved before locks were remembered: replay them once to find where it first locked in.
    if (!locked && !st.lockedAt && !st.replayed && n > MIN_N) {
      st.replayed = true;
      for (let k = MIN_N; k < n; k++) {
        const ids = order.slice(0, k), sub = { a: Object.fromEntries(ids.map((id) => [id, st.a[id]])), order: ids, queue: [], skipped: st.skipped || [], replayed: true };
        if (confidence(bank, sub).locked) { st.lockedAt = k; st.lockV = LOCK_V; break; }
      }
    }
    if (st.lockedAt) locked = true;
    const conf = locked ? 100 : Math.min(97, Math.round(100 * stab * vol * (orderSame ? 1 : 0.9)));
    let cf = conf;
    if (bank.mode === "traits" && !locked) cf = Math.min(97, Math.round(100 * vol * (1 - unsure.length / bank.ids.length)));
    return { n, conf: !locked && thin.length && cf === 100 ? 97 : cf, locked, drift, now, thin, unsure };
  }

  // Candidate styles still in play: top 4, plus anything within 4 points of 4th
  function inPlay(sc, bank) {
    if (bank && bank.mode === "traits") {
      // least-measured traits first, then the ones sitting near the middle (most uncertain)
      return bank.ids.slice().sort((a, b) => (sc.max[a] - sc.max[b]) || (Math.abs(sc.aff[a] - 0.5) - Math.abs(sc.aff[b] - 0.5))).slice(0, 5);
    }
    const r = sc.ranked, cut = sc.exactPct[r[3]] - 4;
    return r.filter((id, i) => i < 4 || sc.exactPct[id] >= cut).slice(0, 7);
  }

  // How well does question q separate the styles in `set`?
  function separation(q, set) {
    const s = new Set(set);
    const prims = new Set(q.prim.filter((p) => p && s.has(p)));
    let spread = 0; // secondary information
    q.options.forEach((o) => { const hit = Object.keys(o.points || {}).filter((k) => s.has(k)); spread += hit.length ? 1 / hit.length : 0; });
    return prims.size * 3 + spread * 0.3;
  }

  // A fork: the unanswered question that best separates the styles behind your picks
  function pickFork(bank, st, qid) {
    const q = bank.byId[qid], picks = st.a[qid] || [];
    const styles = [...new Set(picks.map((oi) => q.prim[oi] || Object.entries(q.options[oi].points || {}).sort((a, b) => b[1] - a[1])[0]?.[0]).filter(Boolean))];
    if (styles.length < 2) return null;
    let best = null, bs = 0;
    bank.all.forEach((c) => {
      if (st.a[c.id] || st.queue.includes(c.id) || c.id === qid || c.followOnly) return;
      const prims = new Set(c.prim.filter((p) => styles.includes(p)));
      if (prims.size < 2) return;
      const s = prims.size * 10 + separation(c, styles) + (c.src === "bank" ? 0.5 : 0) + rand(st, c.id) * 0.4;
      if (s > bs) { bs = s; best = c; }
    });
    return best ? best.id : null;
  }

  // Deterministic jitter so retakes vary a little but a session is stable
  function rand(st, id) { let h = 2166136261 ^ (st.seed || 1); for (const ch of id) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; }

  // What to ask next. Returns { id, kind: "core"|"fork"|"adaptive" } or null when done.
  function next(bank, st) {
    const answered = st.order.filter((q) => st.a[q] && st.a[q].length).length;
    st.queue = st.queue.filter((id) => bank.byId[id] && !st.a[id]);
    if (st.queue.length) return { id: st.queue[0], kind: bank.byId[st.queue[0]].followOnly ? "why" : "fork" };
    // one-answer and yes/no questions are mixed in from the start (every 3rd question or so)
    const open = (q) => !st.a[q.id] && !st.skipped.includes(q.id) && !q.followOnly;
    const asked = st.order.map((id) => bank.byId[id]).filter((q) => q && !q.followOnly);
    const nYes = asked.filter((q) => q.type === "yesno").length, nOne = asked.filter((q) => q.type === "single").length;
    const wantTyped = asked.length >= 2 && (nYes + nOne) / Math.max(1, asked.length) < TYPED_SHARE && bank.all.some((q) => typed(q) && open(q));
    const core = bank.coreIds.find((id) => !st.a[id] && !st.skipped.includes(id));
    if (core && !wantTyped) return { id: core, kind: "core" };
    const c = confidence(bank, st);
    if (c.locked && !(st.keepGoing && answered < st.keepGoing)) return null; // keepGoing = ask until this many
    const sc = c.now || score(bank, st.a, st.order);
    const set = bank.mode === "traits" && c.unsure && c.unsure.length ? c.unsure.slice(0, 2) : inPlay(sc, bank), thin = new Set(c.thin || []);
    const recentTopics = st.order.slice(-4).map((id) => bank.byId[id]?.topic);
    // Keep one-answer and yes/no questions at about TYPED_SHARE of those asked, alternating the two kinds.
    let best = null, bs = -1;
    bank.all.forEach((q) => {
      if (!open(q) || (wantTyped && !typed(q))) return;
      const s = separation(q, set) + (thin.size ? q.prim.filter((p) => p && thin.has(p)).length * 4 : 0) - (recentTopics.includes(q.topic) ? 1.5 : 0) + rand(st, q.id) + (wantTyped && q.type === (nYes <= nOne ? "yesno" : "single") ? 8 : 0);
      if (s > bs) { bs = s; best = q; }
    });
    return best ? { id: best.id, kind: "adaptive" } : null;
  }

  function newState(seed) { return { a: {}, order: [], queue: [], skipped: [], life: {}, seed: seed || Math.floor(Math.random() * 1e9), keepGoing: false }; }

  // Record an answer (array of option indexes), queue a fork if several picked
  function maxPicks(q) { return q && (q.type === "single" || q.type === "yesno") ? 1 : MAX_PICKS; }
  function answer(bank, st, qid, picks) {
    const q = bank.byId[qid];
    st.a[qid] = picks.slice(0, maxPicks(q));
    st.order = st.order.filter((x) => x !== qid).concat(qid);
    st.queue = st.queue.filter((x) => x !== qid);
    if (st.a[qid].length > 1) { const f = pickFork(bank, st, qid); if (f) st.queue.unshift(f); }
    // "why" follow-ups go first
    const whys = st.a[qid].map((oi) => q && q.options[oi] && q.options[oi].then).filter((id) => id && bank.byId[id] && !st.a[id] && !st.queue.includes(id));
    st.queue.unshift(...whys);
    return st;
  }
  // Insights gathered from the options someone picked (for "What works for you")
  function insights(bank, st) {
    const out = [], seen = new Set();
    st.order.forEach((qid) => { const q = bank.byId[qid]; (st.a[qid] || []).forEach((oi) => { const id = q && q.options[oi] && q.options[oi].insight; if (id && !seen.has(id) && bank.insights[id]) { seen.add(id); out.push({ id, ...bank.insights[id], from: q.question }); } }); });
    return out;
  }
  function skip(st, qid) { st.skipped.push(qid); st.queue = st.queue.filter((x) => x !== qid); return st; }
  function undo(st, bank) {
    const last = st.order.pop(); if (!last) return st;
    delete st.a[last];
    st.queue = []; // forks are recomputed from later answers
    // if the answer before still has an unanswered "why", ask it again
    const prev = bank && st.order[st.order.length - 1], q = prev && bank.byId[prev];
    if (q) (st.a[prev] || []).forEach((oi) => { const t = q.options[oi] && q.options[oi].then; if (t && !st.a[t] && t !== last) st.queue.push(t); });
    if (bank && bank.byId[last] && bank.byId[last].followOnly) st.queue.unshift(last);
    return st;
  }

  // Old saved answers (index → option) become core ids c01…
  function migrate(old) {
    if (!old || old.order) return old;
    const st = newState();
    Object.entries(old.a || {}).forEach(([k, v]) => { if (v == null) return; const id = /^\d+$/.test(k) ? "c" + String(+k + 1).padStart(2, "0") : k; st.a[id] = Array.isArray(v) ? v : [v]; st.order.push(id); });
    st.life = old.life || {};
    return st;
  }

  // Results within TIE points of the top one count as tied
  function ties(sc, bank) { const val = (id) => (bank.mode === "traits" ? sc.aff[id] * 100 : sc.exactPct[id]); const top = val(sc.ranked[0]); return sc.ranked.filter((id) => top - val(id) <= TIE && val(id) > 0); }
  const API = { ties, TIE, traitStats, buildBank, score, confidence, next, answer, skip, undo, newState, migrate, inPlay, insights, maxPicks, MAX_PICKS, MIN_N, MAX_N, STABLE_N, LOCK_DELTA };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.QuizEngine = API;
})(typeof window !== "undefined" ? window : globalThis);
