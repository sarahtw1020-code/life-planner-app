// Reality check: reads the money and goals you enter and works out, month by month,
// which goals fit on time, which don't, and the smallest changes that would make them fit.
// Pure functions only (no page code), so it can be tested on its own.
(function (root) {
  "use strict";
  const num = (v) => { const n = parseFloat(String(v ?? "").replace(/[$,%\s]/g, "")); return isFinite(n) ? n : 0; };
  const has = (v) => String(v ?? "").trim() !== "" && isFinite(parseFloat(String(v).replace(/[$,%\s]/g, "")));
  const pmt = (r, n, pv) => (pv <= 0 ? 0 : r ? (pv * r) / (1 - Math.pow(1 + r, -n)) : pv / n);
  // months to pay off a balance at monthly rate r with a fixed payment (Infinity if it never gets paid)
  const nper = (r, pay, pv) => { if (pv <= 0) return 0; if (pay <= 0) return Infinity; if (!r) return Math.ceil(pv / pay); if (pay <= pv * r + 0.005) return Infinity; return Math.ceil(-Math.log(1 - (pv * r) / pay) / Math.log(1 + r)); };

  // Rules of thumb used everywhere (shown to the user on the page)
  const RULES = {
    takeHomeShare: 0.76, // rough share of gross pay left after taxes, if take-home isn't entered
    cushionMonths: 3, // safety cushion: months of living costs + debt payments
    closing: 0.03, // closing costs, share of price
    taxRate: 0.009, // property tax per year, share of price (U.S. average is about 0.9%)
    insRate: 0.008, // homeowners insurance per year, share of price
    pmiRate: 0.006, // mortgage insurance per year, share of the loan, under 20% down
    reserveMonths: 2, // months of the new payment many lenders want left in savings after closing
    dtiMax: 0.43, // most lenders stop near this share of gross pay for all debts
    housingComfy: 0.28, // comfortable housing cost, share of gross pay
    rateDefault: 7, // 30-year mortgage rate if none is entered
    goodSaveShare: 0.15, // a healthy plan saves about 15-20% of take-home
  };

  const GOAL_TYPES = { home: "Buy a home", move: "Big move", school: "School or training", car: "Car", wedding: "Wedding", baby: "Baby", trip: "Trip", other: "Other" };

  function monthsBetween(a, b) { return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()); }
  function addMonths(d, n) { return new Date(d.getFullYear(), d.getMonth() + n, 1); }
  function parseDate(s) { if (!s) return null; const [y, m, d] = String(s).split("-").map(Number); if (!y) return null; return new Date(y, (m || 1) - 1, d || 1); }

  function homeNumbers(g) {
    const price = num(g.price), down = has(g.down) ? num(g.down) / 100 : 0.05, rate = (has(g.rate) ? num(g.rate) : RULES.rateDefault) / 100;
    const loan = price * (1 - down), pi = pmt(rate / 12, 360, loan);
    const tax = (price * RULES.taxRate) / 12, ins = (price * RULES.insRate) / 12, pmi = down < 0.2 ? (loan * RULES.pmiRate) / 12 : 0;
    const monthly = pi + tax + ins + pmi;
    const cash = price * down + price * RULES.closing + RULES.reserveMonths * monthly;
    // cost per $1 of price, to solve for the price that fits a given monthly amount
    const perDollar = (1 - down) * pmt(rate / 12, 360, 1) + RULES.taxRate / 12 + RULES.insRate / 12 + (down < 0.2 ? ((1 - down) * RULES.pmiRate) / 12 : 0);
    const cashPerDollar = down + RULES.closing + RULES.reserveMonths * perDollar;
    return { price, down, rate, loan, pi, tax, ins, pmi, monthly, cash, perDollar, cashPerDollar };
  }

  function analyze(M, now) {
    M = M || {}; now = now || new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const per = M.payPer || "year", hours = has(M.hours) ? num(M.hours) : 40;
    const pay = num(M.pay);
    const gross = per === "hour" ? (pay * hours * 52) / 12 : per === "month" ? pay : pay / 12;
    const takeEntered = has(M.takeHome);
    const take = takeEntered ? num(M.takeHome) : gross * RULES.takeHomeShare;
    const costs = num(M.costs), rent = num(M.rent), saved = num(M.saved);

    const debts = (M.debts || []).map((d, i) => {
      const bal = num(d.balance), rate = num(d.rate), pay = num(d.payment);
      const months = nper(rate / 1200, pay, bal);
      const interest = isFinite(months) ? Math.max(0, pay * months - bal) : Infinity;
      let faster = null; // what $100 more a month does
      if (bal > 0 && isFinite(months)) { const m2 = nper(rate / 1200, pay + 100, bal); faster = { months: months - m2, saves: Math.max(0, interest - Math.max(0, (pay + 100) * m2 - bal)) }; }
      return { i, name: (d.name || "").trim() || `Debt ${i + 1}`, bal, rate, pay, months, interest, faster };
    }).filter((d) => d.bal > 0 || d.pay > 0);
    const debtPay = debts.reduce((a, d) => a + d.pay, 0);
    const left = take - costs - debtPay;
    const cushion = RULES.cushionMonths * (costs + debtPay);
    const ready = gross > 0 && costs > 0;

    const goals = (M.goals || []).map((g, i) => {
      const type = GOAL_TYPES[g.type] ? g.type : "other";
      const date = parseDate(g.date);
      const name = (g.name || "").trim() || GOAL_TYPES[type];
      const h = type === "home" && num(g.price) > 0 ? homeNumbers(g) : null;
      const need = h ? h.cash : num(g.cost);
      return { i, type, name, date, need, home: h, raw: g };
    }).filter((g) => g.date && g.need > 0).sort((a, b) => a.date - b.date);

    // month-by-month savings: leftover each month, plus debt payments freed once a debt is paid off,
    // plus (after buying a home) the old rent minus the new housing cost
    const monthGain = (m, bought) => {
      let g = left;
      debts.forEach((d) => { if (isFinite(d.months) && m > d.months) g += d.pay; });
      bought.forEach((b) => { if (m > b.m) g += b.delta; });
      return g;
    };
    const debtPayAt = (m) => debts.reduce((a, d) => a + (isFinite(d.months) && m > d.months ? 0 : d.pay), 0);
    const results = [];
    let bal = saved; let m = 0; const bought = [];
    const project = (fromBal, fromM, toM, bgt) => { let b = fromBal; for (let k = fromM + 1; k <= toM; k++) b += monthGain(k, bgt); return b; };
    goals.forEach((g) => {
      const gm = Math.max(0, monthsBetween(start, g.date));
      bal = project(bal, m, gm, bought); m = Math.max(m, gm);
      const needWithCushion = g.need + cushion;
      const have = bal;
      const gap = Math.max(0, needWithCushion - have);
      const r = { ...g, months: gm, have, cushion, needWithCushion, gap, after: results.find((x) => x.status === "short") || null };
      // how much more each month would close the gap
      r.extraPerMonth = gap > 0 ? (gm > 0 ? gap / gm : Infinity) : 0;
      // earliest month it would fit, keeping the same plan
      if (gap > 0 || (g.home && gross > 0 && (g.home.monthly + debtPayAt(gm)) / gross > RULES.dtiMax)) {
        let b = have, k = gm, found = null;
        const payFits = (k) => !g.home || (gross > 0 && (g.home.monthly + debtPayAt(k)) / gross <= RULES.dtiMax);
        while (k < gm + 180) { k++; b += monthGain(k, bought); if (b >= needWithCushion && payFits(k)) { found = k; break; } }
        r.fitsAt = found != null ? addMonths(start, found) : null;
        r.delayMonths = found != null ? found - gm : null;
      }
      if (g.home) {
        const h = g.home, dpay = debtPayAt(gm);
        r.housingShare = gross ? h.monthly / gross : Infinity;
        r.dti = gross ? (h.monthly + dpay) / gross : Infinity;
        r.maxPriceDti = gross ? Math.max(0, (RULES.dtiMax * gross - dpay) / h.perDollar) : 0;
        r.comfyPrice = gross ? Math.max(0, (RULES.housingComfy * gross) / h.perDollar) : 0;
        r.maxPriceCash = Math.max(0, (have - cushion) / h.cashPerDollar);
        r.incomeNeeded = ((h.monthly + dpay) / RULES.dtiMax) * 12;
        r.incomeComfy = (h.monthly / RULES.housingComfy) * 12;
        r.afterLeft = monthGain(gm + 1, bought) + rent - h.monthly;
        r.payOk = r.dti <= RULES.dtiMax;
        bought.push({ m: gm, delta: rent - h.monthly });
      } else {
        r.maxCost = Math.max(0, have - cushion);
      }
      const cashOk = gap <= 0, roomy = have >= needWithCushion + 0.1 * g.need;
      r.status = !ready ? "unknown" : !cashOk || (g.home && !r.payOk) ? "short" : (g.home && r.housingShare > RULES.housingComfy) || !roomy ? "tight" : "ok";
      bal = have - g.need; // the goal is paid for (even if short, so later goals feel it too)
      results.push(r);
    });

    // headline
    const counts = { ok: 0, tight: 0, short: 0 };
    results.forEach((r) => { if (counts[r.status] != null) counts[r.status]++; });
    const firstShort = results.find((r) => r.status === "short");

    // best options, most useful first
    const opts = [];
    if (ready && left <= 0) opts.push({ key: "left", text: `Your costs and debt payments use all of your take-home pay${left < 0 ? `, and run ${money(-left)} a month over` : ""}. Nothing can be saved until that changes: cut costs, raise income, or lower a debt payment.` });
    if (ready && saved < cushion) opts.push({ key: "cushion", text: `Build a safety cushion of ${money(cushion)} first (${RULES.cushionMonths} months of costs and debt payments). It's counted before every goal below, so a surprise bill doesn't undo the plan.` });
    const worst = debts.filter((d) => d.rate >= 7 && d.bal > 0).sort((a, b) => b.rate - a.rate)[0];
    if (worst) opts.push({ key: "debt", text: !isFinite(worst.months) ? `${worst.name}: the payment doesn't cover the interest, so it never gets paid off. Raise the payment above ${money((worst.bal * worst.rate) / 1200 + 1)} a month first.` : `Pay extra on ${worst.name} first (${fmtPct(worst.rate)}, your most expensive debt).${worst.faster && worst.faster.months > 0 ? ` $100 more a month clears it ${worst.faster.months} months sooner and saves about ${money(worst.faster.saves)} in interest.` : ""}` });
    results.filter((r) => r.status === "short").forEach((r) => { const f = bestFix(r); if (f) opts.push({ key: "goal" + r.i, text: f }); });
    results.filter((r) => r.home && r.afterLeft < 0).forEach((r) => opts.push({ key: "after" + r.i, text: `${r.name}: after you buy, the home costs about ${money(r.home.monthly)} a month${rent ? `, ${money(r.home.monthly - rent)} more than your rent now` : ""}, so you'd be ${money(-r.afterLeft)} a month short. Goals after it can't be saved for unless costs drop or pay rises.` }));
    results.filter((r) => r.home && r.status !== "short" && r.housingShare > RULES.housingComfy).forEach((r) => opts.push({ key: "comfy" + r.i, text: `${r.name}: it fits, but housing would be ${fmtPct(r.housingShare * 100)} of your pay. A price near ${money(round(r.comfyPrice, 5000))} keeps it at a comfortable 28%.` }));
    if (ready && left > 0 && take > 0 && left / take < RULES.goodSaveShare) opts.push({ key: "rate", text: `You have ${money(left)} a month left to save, ${fmtPct((left / take) * 100)} of take-home pay. Most plans aim for 15-20% (${money(take * RULES.goodSaveShare)}+). Every $100 a month you free up is ${money(1200)} a year toward your goals.` });
    if (ready && results.length && !firstShort && left > 0) { const last = results[results.length - 1]; const spare = last.have - last.need - cushion; if (spare > 0) opts.push({ key: "spare", text: `After your last goal you'd still have about ${money(spare)} above your cushion. Ideas: bring a goal forward, add a retirement goal, or keep it as a bigger cushion.` }); }
    if (ready && !results.length) opts.push({ key: "nogoals", text: "Add a goal with a cost and a date (a home, a move, school, a car) and the check shows whether it fits." });

    return { ready, gross, take, takeEntered, costs, rent, saved, debts, debtPay, left, cushion, results, counts, firstShort, opts, rules: RULES };
  }

  function bestFix(r) {
    const parts = [];
    if (r.after && r.after.i !== r.i) return `${r.name}: this one is short mostly because of ${r.after.name} before it. Fix that first; ${r.fitsAt ? `on the current plan it would fit by ${monthName(r.fitsAt)}` : "on the current plan it doesn't fit within 15 years"}${isFinite(r.extraPerMonth) && r.extraPerMonth > 0 ? `, or with about ${money(r.extraPerMonth)} more saved a month` : ""}.`;
    if (isFinite(r.extraPerMonth) && r.extraPerMonth > 0) parts.push(`save about ${money(r.extraPerMonth)} more a month`);
    if (r.fitsAt) parts.push(`move it to ${monthName(r.fitsAt)}`);
    if (r.home) {
      const p = Math.min(r.maxPriceCash, r.maxPriceDti);
      if (p > 20000) parts.push(`look at homes under ${money(round(p, 5000))}`);
      if (!r.payOk) parts.push(`earn about ${money(round(r.incomeNeeded, 1000))} a year for this price`);
    } else if (r.maxCost > 0 && r.maxCost < r.need) parts.push(`keep the cost under ${money(r.maxCost)}`);
    if (!parts.length) return null;
    return `${r.name}: to make it work, ${joinOr(parts)}.`;
  }

  function round(n, step) { return Math.floor(n / step) * step; }
  function money(n) { if (!isFinite(n)) return "–"; const v = Math.round(n); return (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US"); }
  function fmtPct(n) { return (Math.round(n * 10) / 10).toString().replace(/\.0$/, "") + "%"; }
  function monthName(d) { return d.toLocaleString("en-US", { month: "short", year: "numeric" }); }
  function joinOr(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " or " + a[a.length - 1]; }

  const api = { analyze, homeNumbers, money, fmtPct, monthName, GOAL_TYPES, RULES, num, nper, pmt };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Reality = api;
})(typeof window !== "undefined" ? window : globalThis);
