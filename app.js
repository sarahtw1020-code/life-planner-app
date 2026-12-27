/* Life Planner app. Everything is saved in this browser (localStorage). */
(() => {
  "use strict";
  const D = window.PLANNER_DATA;
  const C = D.content || {};
  // Sample data lives in its own tab (?sample) and its own storage, so it never touches your planner
  const SAMPLE = new URLSearchParams(location.search).has("sample");
  const KEY = SAMPLE ? "lifePlanner.sample" : "lifePlanner.v1";
  const main = document.getElementById("main");

  // ---------- Built-in content ----------
  const WEDDING = [
    { title: "12 months out", offsetDays: -365, items: ["Set the total budget and who is contributing", "Draft the guest list and a rough head count", "Pick a date range and book the ceremony and reception venues", "Decide whether to hire a planner or day-of coordinator", "Start a shared planning folder and calendar"] },
    { title: "9 months out", offsetDays: -270, items: ["Book photographer and videographer", "Book caterer and officiant", "Ask your wedding party", "Start the registry", "Reserve a hotel room block for guests"] },
    { title: "6 months out", offsetDays: -180, items: ["Order attire and schedule fittings", "Book florist, music/DJ, and rentals", "Send save-the-dates", "Plan the honeymoon and check passports", "Book hair and makeup trial"] },
    { title: "4 months out", offsetDays: -120, items: ["Order invitations", "Choose the cake", "Buy rings", "Plan the rehearsal dinner", "Book transportation"] },
    { title: "2 months out", offsetDays: -60, items: ["Mail invitations (6–8 weeks before)", "Look up marriage license rules in your county (waiting period, how long it is valid)", "Final dress fitting", "Write vows", "Draft the day-of timeline"] },
    { title: "1 month out", offsetDays: -30, items: ["Get the marriage license", "Confirm final head count with caterer", "Make the seating chart", "Send the timeline to every vendor", "Break in your shoes"] },
    { title: "Wedding week", offsetDays: -7, items: ["Confirm every vendor's arrival time", "Pack the emergency kit", "Prepare final payments and tip envelopes", "Hand off day-of tasks to the wedding party", "Rest and hydrate"] },
    { title: "After the wedding", offsetDays: 30, items: ["Send thank-you notes (within about 3 months)", "Make sure the signed license was filed and order certified copies", "Start the name change (Social Security first, then license, passport, banks)", "Preserve the dress and return rentals", "Leave vendor reviews"] },
  ];
  const LIFE_TEMPLATES = ["Engagement", "Wedding", "Move", "Buy a home", "New job", "Baby due", "Adoption", "Start homeschool", "Graduation", "Anniversary", "Big trip", "Retirement"];
  const CATS = { milestone: "Life event", appointment: "Appointment", school: "School", family: "Family", home: "Home", money: "Money", wedding: "Wedding", other: "Other", task: "Checklist due" };
  const SUBJECTS = ["Math", "Language arts", "Theme (history & science)", "Reading", "Art & music", "PE & outdoors", "Life skills"];
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const SEASON_START = { Spring: 3, Summer: 6, Fall: 9, Winter: 0 };
  const APPROACH_PROMPTS = [
    ["blend", "Our style blend (fills in from the quiz; edit freely)"],
    ["values", "Our top 3 family values"], ["discipline", "How we handle big feelings and discipline"], ["sleep", "Sleep (where, routines)"],
    ["feeding", "Feeding and food"], ["screens", "Screens and shows"], ["school", "Learning and school"], ["culture", "Faith, culture, and traditions"],
    ["roles", "Who does what (partners, family, childcare)"], ["self", "How we take care of ourselves"],
  ];

  // ---------- State ----------
  const blank = () => ({
    family: { names: "", title: "", state: "", weddingDate: "", closingDate: "", dueDate: "", children: [] }, decisions: [],
    life: null, events: [], plansOn: {}, customPlans: [],
    checks: {}, notes: {}, custom: {}, homeCareLast: {}, gifts: [], houses: [],
    birthPlan: {}, quiz: {}, styleQuiz: null, quizzes: {}, approach: {}, favStyles: {}, shows: {}, saved: {},
    school: { start: "", hoursGoal: "", cycle: 0, themes: {} }, weeks: {},
    money: { payPer: "year", hours: "", debts: [], goals: [] }, abroad: null, abroadMine: [], tabs: [],
    ui: { kid: null, weekStart: null, tab: {}, calMonth: null, editLine: false },
  });
  let S;
  try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { S = blank(); }
  for (const k of Object.keys(blank())) if (S[k] == null && k !== "life") S[k] = blank()[k];
  S.ui = Object.assign(blank().ui, S.ui || {});
  if (!S.life) seedLife();
  const save = () => { const j = JSON.stringify(S); localStorage.setItem(KEY, j); if (window.LPBackup && !SAMPLE) LPBackup.snap(KEY, j, S).catch(() => {}); };
  if (window.LPBackup && !SAMPLE) setTimeout(() => LPBackup.snap(KEY, JSON.stringify(S), S).catch(() => {}), 1500);
  const looksLikeSample = (x) => x && (x.isSample === true || (x.family && ["Sam & Jordan", "Rocco & Jordan"].includes(x.family.names) && (x.family.children || []).some((c) => c.name === "Maya") && (x.family.children || []).some((c) => c.name === "Leo")));
  let movedSample = false;
  if (!SAMPLE && looksLikeSample(S)) {
    // the real planner was holding the sample: move it to the sample tab and start blank
    if (!localStorage.getItem("lifePlanner.sample")) localStorage.setItem("lifePlanner.sample", JSON.stringify(S));
    S = blank(); S.life = []; save(); movedSample = true;
  }
  // A Get started test (Dec 24, 2026) left made-up entries in a real planner: a newborn (id m5wa0zg, Nov 20, 2026),
  // a wedding on Sep 18, 2027, a due date and a family reunion. Remove only those, keep names and quiz answers.
  // A backup is saved first, so it can be undone from Our family > Backups.
  let cleanedTest = false;
  function isTestLeftover(x) {
    const f = (x && x.family) || {}, ans = JSON.stringify(((x && x.intake) || {}).ans || {});
    const kid = (f.children || []).some((c) => c.id === "m5wa0zg") || (ans.includes("2026-11-20") && ans.includes("2027-06-01"));
    return kid && (f.weddingDate === "2027-09-18" || ans.includes("2027-09-18") || (x.life || []).some((l) => l.title === "Wedding" && l.date === "2027-09-18"));
  }
  if (!SAMPLE && isTestLeftover(S)) {
    const before = JSON.stringify(S), f = S.family;
    const testLife = (l) => (l.src || "").startsWith("intake") || (/ born$/.test(l.title || "") && l.date === "2026-11-20") || (l.title === "Wedding" && l.date === "2027-09-18") || (l.title === "Baby due" && ["2027-06-01", "2026-11-20", ""].includes(l.date || "")) || (l.title === "Baby arrived");
    const testKid = (c) => c.id === "m5wa0zg" && (!c.dob || c.dob === "2026-11-20");
    const gone = (f.children || []).filter(testKid).map((c) => c.id);
    S.life = (S.life || []).filter((l) => !testLife(l));
    S.events = (S.events || []).filter((e) => !(e.src || "").startsWith("intake") && !gone.includes(e.kid));
    S.customPlans = (S.customPlans || []).filter((p) => !(p.src || "").startsWith("intake"));
    f.children = (f.children || []).filter((c) => !testKid(c));
    if (f.weddingDate === "2027-09-18") f.weddingDate = "";
    if (["2027-06-01", "2026-11-20"].includes(f.dueDate)) f.dueDate = "";
    if (S.plansOn) { delete S.plansOn.wedding; delete S.plansOn.home; }
    if (gone.includes(S.ui.kid)) S.ui.kid = null;
    S.intake = null;
    const finish = () => { save(); };
    if (window.LPBackup) LPBackup.snap(KEY, before, JSON.parse(before), true).catch(() => {}).then(finish); else finish();
    localStorage.setItem("lifePlanner.beforeCleanup", before);
    localStorage.setItem(KEY, JSON.stringify(S));
    cleanedTest = true;
  }

  function seedLife() {
    const f = S.family; const L = [];
    if (f.weddingDate) L.push({ id: uid(), title: "Wedding", date: f.weddingDate });
    if (f.closingDate) L.push({ id: uid(), title: "Buy a home", date: f.closingDate });
    if (f.dueDate) L.push({ id: uid(), title: "Baby due", date: f.dueDate });
    f.children.forEach((c) => c.dob && L.push({ id: uid(), title: `${kidName(c, "Child")} born`, date: c.dob }));
    S.life = L;
  }

  // ---------- Helpers ----------
  function uid() { return Math.random().toString(36).slice(2, 9); }
  // "Just planning": a child account with no child details, only a random code
  const planCode = () => { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; return Array.from({ length: 6 }, () => a[Math.floor(Math.random() * a.length)]).join(""); };
  const kidName = (k, fb = "Child") => (k && (k.name || "").trim()) || (k && k.planning ? `Planning ${k.code}` : fb);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const parse = (iso) => { if (!iso) return null; const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d || 1); };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = () => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + Math.round(n)); return x; };
  const addMonths = (d, n) => { const x = new Date(d); const whole = Math.floor(n); x.setMonth(x.getMonth() + whole); return addDays(x, (n - whole) * 30); };
  const days = (a, b) => Math.round((b - a) / 86400000);
  const fmt = (d) => d ? d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
  const fmtShort = (d) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const rel = (d) => { const n = days(today(), d); if (n === 0) return "today"; if (n > 0) return n === 1 ? "tomorrow" : n < 60 ? `in ${n} days` : `in ${Math.round(n / 30.4)} months`; return -n < 60 ? `${-n} days ago` : `${Math.round(-n / 30.4)} months ago`; };
  const ageMonths = (dob) => { const t = today(); let m = (t.getFullYear() - dob.getFullYear()) * 12 + t.getMonth() - dob.getMonth(); if (t.getDate() < dob.getDate()) m--; return m; };
  const ageText = (m) => m < 24 ? `${m} month${m === 1 ? "" : "s"}` : `${Math.floor(m / 12)} years${m % 12 ? `, ${m % 12} mo` : ""}`;
  const toast = (msg) => { const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 1800); };
  const setPath = (obj, path, val) => { const ks = path.split("."); let o = obj; ks.slice(0, -1).forEach((k) => { o[k] = o[k] ?? {}; o = o[k]; }); o[ks.at(-1)] = val; };
  const getPath = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
  const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));
  const list = (arr) => (arr && arr.length ? `<ul>${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  const para = (label, text) => (text ? `<h4>${esc(label)}</h4><p>${esc(text)}</p>` : "");
  const soon = (what) => `<div class="soon">${esc(what)} is still being researched. It will appear here once the research is added.</div>`;

  function tabs(name, options, fallback) {
    const cur = S.ui.tab[name] && options.some(([k]) => k === S.ui.tab[name]) ? S.ui.tab[name] : (fallback || options[0][0]);
    return { cur, html: `<div class="tabs" role="tablist">${options.map(([k, label]) => `<button role="tab" aria-selected="${k === cur}" data-action="tab" data-tab="${esc(name)}" data-val="${esc(k)}">${esc(label)}</button>`).join("")}</div>` };
  }

  // Resource and book lists (with save-to-library stars)
  function resList(arr, empty) {
    if (!arr || !arr.length) return empty ? `<p class="muted small">${esc(empty)}</p>` : "";
    return `<ul class="res">${arr.filter((r) => r && r.title).map((r) => {
      const url = r.url || "";
      return `<li><span>${url ? `<a class="t" href="${esc(url)}" target="_blank" rel="noopener">${esc(r.title)}</a>` : `<span class="t">${esc(r.title)}</span>`}${r.by || r.author ? ` <span class="muted small">· ${esc(r.by || r.author)}</span>` : ""}</span>
        <span>${r.type ? `<span class="k">${esc(r.type)}</span>` : ""}${r.cost ? ` <span class="k">${esc(r.cost)}</span>` : ""}${url ? `<button class="star" data-action="save" data-url="${esc(url)}" aria-pressed="${!!S.saved[url]}" title="Save to my library" aria-label="Save ${esc(r.title)}">★</button>` : ""}</span>
        ${r.note || r.why ? `<span class="n">${esc(r.note || r.why)}${r.ages ? ` · Ages ${esc(r.ages)}` : ""}</span>` : ""}</li>`;
    }).join("")}</ul>`;
  }
  const bookList = (arr) => resList((arr || []).map((b) => ({ ...b, by: b.author, type: "book", note: b.why || b.topic })));

  // Checklists: built-in items plus your own added items
  function checks(key, items, opts = {}) {
    const custom = S.custom[key] || [];
    const row = (k, text, removable, j) => {
      const v = S.checks[k];
      return `<li><label><input type="checkbox" data-check="${esc(k)}" ${v ? "checked" : ""}><span>${esc(text)}</span><span class="stamp">${v ? (opts.doneWord || "Done") + " " + fmtShort(parse(v)) : ""}${removable ? ` <button class="danger small" data-action="delItem" data-key="${esc(key)}" data-j="${j}" aria-label="Remove ${esc(text)}">✕</button>` : ""}</span></label></li>`;
    };
    return `<ul class="checks">${(items || []).map((t, i) => row(`${key}:${i}`, t, false)).join("")}${custom.map((t, j) => row(`${key}:c${j}:${t}`, t, true, j)).join("")}</ul>
      ${opts.noAdd ? "" : `<div class="addline no-print"><input type="text" placeholder="${esc(opts.placeholder || "Add your own item")}" data-addto="${esc(key)}" aria-label="Add item"><button class="ghost small" data-action="addItem" data-key="${esc(key)}">Add</button></div>`}`;
  }
  function countDone(key, items) {
    const custom = S.custom[key] || [];
    const total = (items || []).length + custom.length;
    const done = (items || []).filter((_, i) => S.checks[`${key}:${i}`]).length + custom.filter((t, j) => S.checks[`${key}:c${j}:${t}`]).length;
    return [done, total];
  }
  const progress = (done, total) => `<p class="muted small">${done} of ${total} done</p><div class="progress" aria-hidden="true"><span style="width:${total ? (done / total) * 100 : 0}%"></span></div>`;

  function datedPlan(prefix, groups, anchor) {
    let d = 0, t = 0;
    groups.forEach((g) => { const [a, b] = countDone(`${prefix}:${g.title}`, g.items); d += a; t += b; });
    let html = progress(d, t);
    for (const g of groups) {
      const due = anchor ? addDays(anchor, g.offsetDays) : null;
      const [a, b] = countDone(`${prefix}:${g.title}`, g.items);
      const late = due && due < today() && a < b;
      html += `<section class="group"><div class="group-head"><h3>${esc(g.title)}</h3>${due ? `<span class="date${late ? " late" : ""}">${late ? "Past due: " : "By "}${fmt(due)}</span>` : ""}</div>${checks(`${prefix}:${g.title}`, g.items, { placeholder: `Add a task to “${g.title}”` })}</section>`;
    }
    return html;
  }

  // ---------- Schedule data ----------
  function occurrences(e, from, to) {
    const start = parse(e.date); if (!start) return [];
    const out = []; let d = new Date(start); let guard = 0;
    while (d <= to && guard++ < 800) {
      if (d >= from) out.push(new Date(d));
      if (!e.repeat || e.repeat === "none") break;
      if (e.repeat === "weekly") d = addDays(d, 7);
      else if (e.repeat === "monthly") d = new Date(d.getFullYear(), d.getMonth() + 1, start.getDate());
      else if (e.repeat === "yearly") d = new Date(d.getFullYear() + 1, start.getMonth(), start.getDate());
      else break;
    }
    return out;
  }

  // Events belong to the account that added them (older events belong to the first account)
  const evMine = (e) => isSolo() || S.ui.calAll || (e.who || "p1") === meId();
  function scheduleItems(from, to, withTasks = true) {
    const out = [];
    S.events.filter(evMine).forEach((e) => occurrences(e, from, to).forEach((d) => out.push({ date: d, title: e.title, cat: e.cat || "family", time: e.time, href: "#schedule", id: e.id, key: "ev:" + e.id, notes: e.notes })));
    S.life.forEach((l) => { const d = parse(l.date); if (d && d >= from && d <= to) out.push({ date: d, title: l.title, cat: "milestone", href: "#today", key: "life:" + (l.id || l.title) }); });
    S.family.children.forEach((c) => {
      const dob = parse(c.dob); if (!dob) return;
      for (let y = from.getFullYear(); y <= to.getFullYear(); y++) { const b = new Date(y, dob.getMonth(), dob.getDate()); if (b >= from && b <= to && b > dob) out.push({ date: b, title: `${kidName(c, "Child")}'s birthday (${y - dob.getFullYear()})`, cat: "family", href: "#kids", key: `bday:${c.id}:${y}` }); }
      D.wellChildMonths.forEach((v) => { const d = v < 1 ? addDays(dob, v === 0 ? 0 : 4) : addMonths(dob, v); if (d >= from && d <= to) out.push({ date: d, title: `${kidName(c, "Child")}: ${visitLabel(v)} checkup`, cat: "appointment", href: "#kids", key: `chk:${c.id}:${v}` }); });
    });
    if (withTasks) {
      planList().forEach((p) => { if (!p.anchor) return; p.groups.forEach((g) => { const d = addDays(p.anchor, g.offsetDays); const [a, b] = countDone(`${p.prefix}:${g.title}`, g.items); if (d >= from && d <= to && a < b) out.push({ date: d, title: `${p.title}: ${g.title} (${b - a} left)`, cat: "task", href: `#plan/${p.id}`, todo: true, key: `plan:${p.id}:${g.title}` }); }); });
      S.customPlans.forEach((p) => (p.items || []).forEach((it, i) => { const d = parse(it.due); if (d && d >= from && d <= to && !S.checks[`cp:${p.id}:${i}`]) out.push({ date: d, title: `${p.title}: ${it.text}`, cat: "task", href: `#plan/${p.id}`, todo: true, key: `cp:${p.id}:${i}` }); }));
      const due = parse(S.family.dueDate);
      if (due) { const lmp = addDays(due, -280); D.pregnancy.forEach((r, i) => { const d = addDays(lmp, r.week * 7); if (d >= from && d <= to && !S.checks[`preg:${i}`]) out.push({ date: d, title: `Pregnancy: ${r.todo.split(";")[0]}`, cat: "appointment", href: "#baby", todo: true, key: `preg:${i}` }); }); }
      if (S.school.start) { const d = parse(S.school.start); if (d >= from && d <= to) out.push({ date: d, title: "First day of school", cat: "school", href: "#school", key: "school:start" }); }
    }
    tabItems(from, to).forEach((x) => { if (withTasks || !x.todo) out.push(x); });
    const hidden = new Set(S.calHidden || []);
    return out.filter((x) => !hidden.has(x.key)).sort((a, b) => a.date - b.date || String(a.time || "").localeCompare(String(b.time || "")));
  }

  function planList() {
    const L = [];
    if (S.plansOn.wedding !== false && (S.plansOn.wedding || S.family.weddingDate)) L.push({ id: "wedding", title: "Wedding", prefix: "wed", groups: WEDDING, anchor: parse(S.family.weddingDate) });
    if (S.plansOn.home !== false && (S.plansOn.home || S.family.closingDate)) L.push({ id: "home", title: "First home", prefix: "home", groups: D.homeBuying, anchor: parse(S.family.closingDate) });
    return L;
  }

  // ---------- Home care ----------
  function homeCareTasks() {
    const t = today(); const out = [];
    D.homeCare.forEach((g) => g.items.forEach((text, i) => {
      const k = `hc:${g.title}:${i}`; const last = parse(S.homeCareLast[k]); let due;
      if (g.title in SEASON_START) {
        let start = new Date(t.getFullYear(), SEASON_START[g.title], 1);
        if (t >= start && ((last && last >= start) || days(start, t) > 92)) start = new Date(t.getFullYear() + 1, SEASON_START[g.title], 1);
        due = start;
      } else due = last ? addDays(last, g.everyDays) : t;
      out.push({ key: k, text, group: g.title, last, due });
    }));
    return out;
  }
  function chip(due) {
    const n = days(today(), due);
    if (n < 0) return `<span class="chip late">Overdue ${-n} days</span>`;
    if (n <= 14) return `<span class="chip due">Due ${n === 0 ? "today" : rel(due)}</span>`;
    return `<span class="chip ok">Next ${fmtShort(due)}</span>`;
  }

  // ---------- Kids ----------
  function visitLabel(m) { if (m === 0) return "newborn"; if (m < 1) return "3–5 day"; if (m < 24) return `${m}-month`; if (m === 30) return "30-month"; return `${m / 12}-year`; }
  function nextVisit(dob) { const t = today(); for (const v of D.wellChildMonths) { const date = v < 1 ? addDays(dob, v === 0 ? 0 : 4) : addMonths(dob, v); if (date >= t) return { date, label: visitLabel(v) }; } return null; }
  const GRADE_KEYS = ["K", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th"];
  function gradeFor(dob) {
    const t = today(); const sy = t.getMonth() >= 7 ? t.getFullYear() : t.getFullYear() - 1;
    const sept1 = new Date(sy, 8, 1); let age = sept1.getFullYear() - dob.getFullYear(); if (sept1 < new Date(sept1.getFullYear(), dob.getMonth(), dob.getDate())) age--;
    const idx = age - 5; if (idx === -1) return "PreK"; if (idx < -1) return null; if (idx > 12) return "done";
    return GRADE_KEYS[idx];
  }
  function gradeText(subject, grade) {
    const tbl = D.grades[subject]; if (!tbl) return "";
    if (tbl[grade]) return tbl[grade];
    const n = parseInt(grade, 10);
    const key = Object.keys(tbl).find((k) => { const m = k.match(/(\d+)\D+(\d+)/); return m && n >= +m[1] && n <= +m[2]; }) || Object.keys(tbl).find((k) => k.startsWith(grade));
    return key ? tbl[key] : "";
  }
  function choresFor(m) {
    const y = m / 12;
    if (y < 4) return ["Tidy toys", "Help feed a pet", "Put dirty clothes in the hamper"];
    if (y < 5) return ["Make bed", "Empty small wastebaskets", "Bring in mail", "Clear table", "Water plants"];
    const row = D.chores.find((r) => { const [a, b] = r.ages.split(/–|-/).map(Number); return y >= a && y < b + 1; });
    return row ? row.list : ["Unload dishwasher", "Fold laundry", "Clean the bathroom", "Gradually take on most adult household tasks"];
  }

  // Standards from research (PreK–12)
  function allGrades() { return [...((C.standards_prek5 || {}).grades || []), ...((C.standards_6_12 || {}).grades || [])]; }
  function gradeMatch(g, key) {
    const norm = (x) => String(x).toLowerCase().replace(/(st|nd|rd|th)$/, "").replace("kindergarten", "k").replace("pre-k", "prek").trim();
    return norm(g.grade) === norm(key);
  }

  // ---------- Upcoming ----------
  function upcoming() {
    const t = today(); const from = addDays(t, -45); const to = addDays(t, 75);
    const out = scheduleItems(from, to, true).filter((x) => x.todo || x.date >= t).map((x) => ({ due: x.date, text: x.title, where: x.todo ? (x.date < t ? "Not done yet" : CATS[x.cat] || "") : CATS[x.cat] || "", href: x.href }));
    const closing = parse(S.family.closingDate);
    if ((closing && closing <= t) || Object.keys(S.homeCareLast).length) homeCareTasks().forEach((h) => { if (h.due <= addDays(t, 14)) out.push({ due: h.due, text: h.text, where: `Home care (${h.group})`, href: "#plan/homecare" }); });
    return out.filter((x) => x.due >= addDays(t, -30) || x.where.startsWith("Home care")).sort((a, b) => a.due - b.due).slice(0, 14);
  }

  // Life-line events → the page that helps plan them, and the dates the plans count from
  const LIFE_LINKS = [
    [/anniversar/i, null, null, ""],
    [/wedding|engage|elope|marr/i, "#plan/wedding", "weddingDate", "Wedding plan"],
    [/homeschool|school|co-?op|kindergarten|preschool/i, "#school", null, "Homeschool"],
    [/buy|home|house|closing|condo/i, "#plan/home", "closingDate", "Home-buying plan"],
    [/baby|due|pregnan|birth(?!day)|adopt/i, "#baby", "dueDate", "Pregnancy & birth"],
    [/born|birthday/i, "#kids", null, "Milestones"],
  ];
  function lifeMatch(title) { return LIFE_LINKS.find(([re]) => re.test(title || "")) || [null, null, null, ""]; }
  function lifeLink(item) {
    const own = S.customPlans.find((p) => p.title.trim().toLowerCase() === (item.title || "").trim().toLowerCase());
    if (own) return { href: `#plan/${own.id}`, label: "Open plan" };
    const m = lifeMatch(item.title); return m[1] ? { href: m[1], label: m[3] } : null;
  }
  function syncLifeToFamily(item) { const field = lifeMatch(item.title)[2]; if (field && item.date) { S.family[field] = item.date; if (field === "dueDate") S.family.babyPlanning = false; } }
  function syncFamilyToLife(field) {
    const it = S.life.find((x) => lifeMatch(x.title)[2] === field);
    if (it) it.date = S.family[field];
    else if (S.family[field]) S.life.push({ id: uid(), title: { weddingDate: "Wedding", closingDate: "Buy a home", dueDate: "Baby due" }[field], date: S.family[field] });
  }

  // Home page: the "About you" quiz invitation, or what it found
  function startCard() {
    if (!C.intake || (S.intake && S.intake.done) || S.ui.hideStart) return "";
    return `<section class="sheet me-card start-card"><h2 style="margin-top:0">What's coming up?</h2><p>Just planning ahead, or is there a big life event on the way, like a wedding, a baby, an adoption or a new home? A few quick questions and the planner fills in your calendar, life line and plans.</p>
      <p><a class="btn-link" href="#start">Get started</a> <button class="linkish small muted" data-action="hideStart">Not now</button></p></section>`;
  }
  function meCard() {
    if (!quizDefs().some((d) => d.id === "me") || S.ui.hideMe) return "";
    const ctx = quizCtx("me"), s = quizStatus(ctx);
    if (!s.started) return `<section class="sheet me-card"><h2 style="margin-top:0">Let the planner get to know you</h2>
      <p>A few minutes of everyday questions (how you plan, recharge, handle stress and learn best) so the planner can point you to lists, guides and teaching styles that fit your real life.</p>
      <p><a class="btn-link" href="#quizzes/me">Start the About-you quiz</a> <a class="small" href="#quizzes">See all quizzes</a> <button class="linkish small muted" data-action="hideMe">Not now</button></p></section>`;
    const hi = s.R.ranked.filter((x) => x.pct >= 55).slice(0, 3);
    const lead = hi.length ? hi : s.R.ranked.slice(0, 2);
    const recs = []; lead.forEach((x) => (x.p.recommends || []).slice(0, 2).forEach((r) => { if (!recs.some((o) => o.label === r.label)) recs.push(r); }));
    return `<section class="sheet me-card"><h2 style="margin-top:0">Picked for you</h2>
      <p class="small muted">${s.conf.locked ? "From your About-you quiz" : `From your About-you quiz (${s.conf.conf}% sure so far)`}: ${lead.map((x) => `<strong>${esc(x.p.name)}</strong> ${x.pct}%`).join(", ")}.</p>
      ${recLinks(recs.slice(0, 5))}
      <p class="small"><a href="#results">My results</a> · <a href="#quizzes/me">${s.conf.locked ? "About-you results" : "Keep going"}</a> · <a href="#quizzes">All quizzes</a></p></section>`;
  }

  // =============== Views ===============
  const views = {};

  views.today = () => {
    const t = today(); const f = S.family;
    const items = [...S.life].sort((a, b) => (parse(a.date) || 9e15) - (parse(b.date) || 9e15));
    const dated = items.filter((x) => x.date); const nextIdx = dated.findIndex((s) => parse(s.date) >= t);
    let line;
    if (S.ui.editLine) {
      line = `<section class="sheet lifeline"><h2 style="margin-top:0">Edit your life line</h2><p class="muted small">Add the big moments that matter to you, past and future. Nothing here is required.</p>
        ${items.map((x) => `<div class="edit-row"><input type="text" value="${esc(x.title)}" data-life="${x.id}" data-lf="title" aria-label="Event name"><input type="date" value="${esc(x.date)}" data-life="${x.id}" data-lf="date" aria-label="Date"><button class="danger small" data-action="lifeDel" data-id="${x.id}">Remove</button></div>`).join("") || `<p class="muted">Nothing yet. Pick an idea below or add your own.</p>`}
        <div class="addline"><input type="text" placeholder="Add your own (e.g. Move to Portland)" data-addlife aria-label="New life event"><button class="ghost small" data-action="lifeAdd">Add</button></div>
        <p class="small muted" style="margin-bottom:.2rem">Ideas:</p><div class="chips">${LIFE_TEMPLATES.map((n) => `<button data-action="lifeAdd" data-title="${esc(n)}">${esc(n)}</button>`).join("")}</div>
        <button data-action="editLine">Done editing</button></section>`;
    } else if (!items.length) {
      line = `<div class="empty"><p>Your life line is empty. Add the moments that matter to you: a move, a wedding, a new job, a baby, a first day of school.</p><p><button data-action="editLine">Build my life line</button> <button class="ghost" data-action="sample">See sample data (new tab)</button></p></div>`;
    } else {
      line = `<div class="lifeline" role="region" aria-label="Life line"><ol>${items.map((s) => {
        const d = parse(s.date); const i = dated.indexOf(s); const isNext = d && i >= 0 && i === nextIdx; const cls = !d ? "unset" : isNext ? "next" : d < t ? "past" : "";
        const none = S.family.babyPlanning && lifeMatch(s.title)[2] === "dueDate" ? "Just planning" : "No date yet";
        return `<li class="${cls}">${isNext ? `<span class="here" style="left:.5rem">Up next: ${rel(d)}</span>` : ""}${(() => { const L = lifeLink(s); return L ? `<a href="${L.href}" class="life-link"><span class="stage">${esc(s.title)}</span><span class="when">${d ? fmt(d) : none}</span><span class="go">${esc(L.label)}</span></a>` : `<span class="stage">${esc(s.title)}</span><span class="when">${d ? fmt(d) : none}</span>`; })()}</li>`;
      }).join("")}</ol></div><p class="no-print"><button class="ghost small" data-action="editLine">Edit life line</button></p>`;
    }
    const up = upcoming();
    const upHtml = up.length ? `<ul class="upcoming">${up.map((u) => `<li class="${u.due < t ? "late" : ""}"><span class="d">${fmtShort(u.due)}</span><span><a href="${u.href}">${esc(u.text)}</a><span class="where">${esc(u.where)} · ${rel(u.due)}</span></span></li>`).join("")}</ul>` : `<div class="empty"><p>Nothing coming up. Add events on the <a href="#schedule">Schedule</a> or start a plan in <a href="#plans">Plans &amp; checklists</a>.</p></div>`;
    const kids = f.children.filter((c) => c.dob).map((c) => {
      const dob = parse(c.dob); const m = ageMonths(dob); const nv = nextVisit(dob); const g = gradeFor(dob);
      return `<div class="sheet"><h3 style="margin-top:0">${esc(kidName(c, "Child"))}</h3><p class="big-number">${m < 0 ? "Due soon" : ageText(m)}</p><p class="small muted">${nv ? `Next checkup: ${nv.label}, ${fmt(nv.date)}` : ""}${g && g !== "done" ? `<br>School year: ${g === "K" ? "Kindergarten" : g === "PreK" ? "Pre-K" : g + " grade"}` : ""}</p><a href="#kids" data-action="kid" data-id="${c.id}">Milestones and skills</a></div>`;
    }).join("");
    if (f.title) { const p1 = people()[0]; if (!p1.title) p1.title = f.title; delete f.title; save(); }
    const myTitle = (me() || {}).title || "";
    const heading = myTitle || autoHi();
    return `<h1 class="edit-title" contenteditable="true" spellcheck="false" data-edittitle role="textbox" aria-label="Page title (click to rename)" title="Click to rename">${esc(heading)}</h1>${myTitle ? "" : `<p class="small muted no-print edit-hint">${(me() || {}).name ? "Click the heading to make it yours. This greeting is just for your account." : `Add your name in <a href="#account/${meId()}">your profile</a> and this says hi to you. Or click the heading to rename it.`}</p>`}<p class="lede">Your own life line, what's coming up, and your kids at a glance.</p>${line}
      ${startCard()}${meCard()}${abTodayCard()}
      <div class="cols" style="margin-top:2rem"><section><h2 style="margin-top:0">Coming up</h2>${upHtml}</section>
      <section><h2 style="margin-top:0">Kids</h2>${kids ? `<div style="display:grid;gap:1rem">${kids}</div>` : `<div class="empty"><p>Add a child in <a href="#setup">Our family</a> to see milestones, checkups, and grade-level skills.</p></div>`}</section></div>`;
  };

  // ---------- Calendar: refresh, remove, and export for Apple Calendar ----------
  function calRefresh() {
    let n = 0; const seen = new Set(), I = S.intake || {};
    const keepIntake = (src) => { if (!src || !src.startsWith("intake:")) return true; if (!I.done) return false; const k = src.slice(7); return k === "planning" ? I.path === "planning" || I.path === "both" : (I.events || []).includes(k) && (I.path === "event" || I.path === "both"); };
    S.events = S.events.filter((e) => { const k = [e.title, e.date, e.time || "", e.repeat || "none"].join("|").toLowerCase(); const ok = e.title && parse(e.date) && !seen.has(k) && keepIntake(e.src); seen.add(k); if (!ok) n++; return ok; });
    const lseen = new Set(); S.life = S.life.filter((l) => { const k = (l.title || "").trim().toLowerCase() + "|" + (l.date || ""); const ok = !lseen.has(k) && keepIntake(l.src); lseen.add(k); if (!ok) n++; return ok; });
    S.customPlans = S.customPlans.filter((p) => { const ok = keepIntake(p.src); if (!ok) n++; return ok; });
    // forget hidden items that no longer exist
    if (S.calHidden && S.calHidden.length) { const t = today(), all = new Set(); const h = S.calHidden; S.calHidden = []; scheduleItems(addDays(t, -400), addDays(t, 800), true).forEach((x) => all.add(x.key)); S.calHidden = h.filter((k) => all.has(k)); }
    return n;
  }
  function calRemove(key) {
    if (key.startsWith("ev:")) { const e = S.events.find((x) => "ev:" + x.id === key); S.events = S.events.filter((x) => "ev:" + x.id !== key); return e ? `Removed "${e.title}"` : "Removed"; }
    S.calHidden = [...new Set([...(S.calHidden || []), key])]; return "Hidden from the calendar";
  }
  function icsText() {
    const t = today(), pad = (n) => String(n).padStart(2, "0"), ymd = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const escI = (v) => String(v || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
    const fold = (line) => { const out = []; while (line.length > 74) { out.push(line.slice(0, 74)); line = " " + line.slice(74); } out.push(line); return out.join("\r\n"); };
    const hm = (s) => { const m = String(s || "").trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/i); if (!m) return null; let h = +m[1]; const mi = +(m[2] || 0); const ap = (m[3] || "").toLowerCase(); if (ap.startsWith("p") && h < 12) h += 12; if (ap.startsWith("a") && h === 12) h = 0; return h < 24 && mi < 60 ? [h, mi] : null; };
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    const ev = (uid, title, d, time, rrule, notes, cat) => { const tm = hm(time); const L = ["BEGIN:VEVENT", `UID:${uid}@life-planner`, `DTSTAMP:${stamp}`];
      if (tm) { const st = `${ymd(d)}T${pad(tm[0])}${pad(tm[1])}00`, en = new Date(d.getFullYear(), d.getMonth(), d.getDate(), tm[0] + 1, tm[1]); L.push(`DTSTART:${st}`, `DTEND:${ymd(en)}T${pad(en.getHours())}${pad(en.getMinutes())}00`); }
      else L.push(`DTSTART;VALUE=DATE:${ymd(d)}`, `DTEND;VALUE=DATE:${ymd(addDays(d, 1))}`);
      if (rrule) L.push(`RRULE:${rrule}`); L.push(`SUMMARY:${escI(title)}`); const desc = [time && !tm ? "Time: " + time : "", notes || ""].filter(Boolean).join("\n"); if (desc) L.push(`DESCRIPTION:${escI(desc)}`); if (cat) L.push(`CATEGORIES:${escI(CATS[cat] || cat)}`); L.push("END:VEVENT"); return L.map(fold).join("\r\n"); };
    const out = [], hidden = new Set(S.calHidden || []);
    S.events.filter(evMine).forEach((e) => { const d = parse(e.date); if (!d || hidden.has("ev:" + e.id)) return; const rr = { weekly: "FREQ=WEEKLY", monthly: "FREQ=MONTHLY", yearly: "FREQ=YEARLY" }[e.repeat] || ""; out.push(ev(e.id, e.title, d, e.time, rr, e.notes, e.cat)); });
    // everything the planner adds itself, for the next year
    scheduleItems(t, addDays(t, 365), S.ui.calTasks !== false).filter((x) => !(x.key || "").startsWith("ev:")).forEach((x) => out.push(ev(x.key.replace(/[^\w:-]/g, "_") + "-" + ymd(x.date), x.title, x.date, x.time, "", "", x.cat)));
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Life Planner//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Life Planner", ...out, "END:VCALENDAR"].join("\r\n") + "\r\n";
  }

  views.schedule = () => {
    const t = today();
    const cm = S.ui.calMonth ? parse(S.ui.calMonth + "-01") : new Date(t.getFullYear(), t.getMonth(), 1);
    const first = new Date(cm.getFullYear(), cm.getMonth(), 1); const gridStart = addDays(first, -first.getDay()); const gridEnd = addDays(gridStart, 41);
    const items = scheduleItems(gridStart, gridEnd, S.ui.calTasks !== false);
    const edit = !!S.ui.calEdit, hiddenN = (S.calHidden || []).length;
    const x = (e) => edit && e.key ? `<button class="evt-x" data-action="calRemove" data-key="${esc(e.key)}" aria-label="Remove ${esc(e.title)}">×</button>` : "";
    let cells = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<div class="dow">${d}</div>`).join("");
    for (let i = 0; i < 42; i++) {
      const d = addDays(gridStart, i); const k = iso(d); const evs = items.filter((x) => iso(x.date) === k);
      cells += `<div class="day${d.getMonth() !== cm.getMonth() ? " other" : ""}${k === iso(t) ? " today" : ""}" data-action="pickDay" data-date="${k}" role="button" tabindex="0" aria-label="${fmt(d)}, ${evs.length} events"><span class="num">${d.getDate()}</span>${evs.slice(0, edit ? 8 : 4).map((e) => `<span class="evt c-${e.cat}${edit ? " editing" : ""}" title="${esc(e.title)}">${x(e)}${e.time ? esc(e.time) + " " : ""}${esc(e.title)}</span>`).join("")}${evs.length > (edit ? 8 : 4) ? `<span class="small muted">+${evs.length - (edit ? 8 : 4)} more</span>` : ""}</div>`;
    }
    const monthItems = items.filter((x) => x.date.getMonth() === cm.getMonth());
    const nd = S.ui.newDate || iso(t);
    const mine = S.events.filter(evMine).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    return `<h1>Schedule</h1><p class="lede">${isSolo() ? "Your calendar" : `${esc(personName(meId()))}'s calendar`}: your own events plus checkups, birthdays, life events, and checklist due dates.</p>
    <div class="cal-head no-print"><button class="ghost small" data-action="calMove" data-n="-1">Previous</button><h2>${cm.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2><button class="ghost small" data-action="calMove" data-n="1">Next</button><button class="ghost small" data-action="calMove" data-n="0">Today</button>
      <label style="display:flex;gap:.4rem;align-items:center;font-size:var(--step--1)"><input type="checkbox" data-action-change="calTasks" ${S.ui.calTasks !== false ? "checked" : ""}> Show checklist due dates</label>
      ${isSolo() ? "" : `<label style="display:flex;gap:.4rem;align-items:center;font-size:var(--step--1)"><input type="checkbox" data-action-change="calAll" ${S.ui.calAll ? "checked" : ""}> Show everyone's events</label>`}<span class="cal-tools"><button class="ghost small" data-action="calRefresh" title="Clear out old, doubled or leftover events">Refresh</button><button class="small${edit ? "" : " ghost"}" data-action="calEdit" aria-pressed="${edit}">${edit ? "Done editing" : "Edit"}</button><button class="ghost small" data-action="calIcs" title="Download a file Apple Calendar can import">Add to Apple Calendar</button></span></div>
    ${edit ? `<p class="cal-editnote no-print">Editing: press <strong>×</strong> on anything to take it off the calendar, or click a day to add an event there.${hiddenN ? ` ${hiddenN} hidden. <button class="linklike" data-action="calUnhide">Show them again</button>` : ""}</p>` : ""}
    <div class="cal">${cells}</div>
    <div class="legend">${Object.entries(CATS).map(([k, v]) => `<span><span class="evt c-${k}">${v}</span></span>`).join("")}</div>
    <p class="small muted no-print">Add to Apple Calendar downloads <strong>life-planner.ics</strong>: your events plus the next year of checkups, birthdays and due dates. Open it on your Mac or iPhone and Calendar adds them. It's a copy, not a live link. Tip: import it into its own "Life Planner" calendar, and after big changes here, delete that calendar and import a fresh file.</p>
    <div class="cols sched-cols" style="margin-top:1.5rem"><section class="sheet no-print"><h2 style="margin-top:0">Add an event</h2>
      <label class="field">What<input type="text" id="evTitle" placeholder="e.g. Co-op day, OB appointment, swim lessons"></label>
      <div class="row"><label class="field">Date<input type="date" id="evDate" value="${esc(nd)}"></label><label class="field">Time (optional)<input type="text" id="evTime" placeholder="10:30 am"></label></div>
      <div class="row"><label class="field">Type<select id="evCat">${Object.entries(CATS).filter(([k]) => k !== "task").map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label><label class="field">Repeats<select id="evRepeat"><option value="none">Doesn't repeat</option><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="yearly">Every year</option></select></label></div>
      <label class="field">Notes<input type="text" id="evNotes"></label>
      <button data-action="evAdd">Add event</button></section>
      <section><h2 style="margin-top:0">This month</h2>${monthItems.length ? `<ul class="upcoming">${monthItems.map((u) => `<li><span class="d">${fmtShort(u.date)}${u.time ? `<br><span class="small muted">${esc(u.time)}</span>` : ""}</span><span><a href="${u.href}">${esc(u.title)}</a><span class="where">${CATS[u.cat] || ""}</span></span>${edit && u.key ? `<button class="danger small" data-action="calRemove" data-key="${esc(u.key)}">Remove</button>` : ""}</li>`).join("")}</ul>` : `<p class="muted">Nothing this month yet. Click a day to add something.</p>`}</section></div>
    ${mine.length ? `<h2>Your events</h2><div class="table-wrap sheet"><table><thead><tr><th>Event</th><th>Date</th><th>Time</th><th>Type</th><th>Repeats</th><th>Notes</th><th></th></tr></thead><tbody>${mine.map((e) => { const i = S.events.indexOf(e); return `<tr><td><input type="text" value="${esc(e.title)}" data-bind="events.${i}.title" aria-label="Event"></td><td><input type="date" value="${esc(e.date)}" data-bind="events.${i}.date" data-rerender aria-label="Date"></td><td><input type="text" value="${esc(e.time || "")}" data-bind="events.${i}.time" aria-label="Time" style="width:6rem"></td><td><select data-bind="events.${i}.cat" data-rerender aria-label="Type">${Object.entries(CATS).filter(([k]) => k !== "task").map(([k, v]) => `<option value="${k}" ${e.cat === k ? "selected" : ""}>${v}</option>`).join("")}</select></td><td><select data-bind="events.${i}.repeat" data-rerender aria-label="Repeats">${["none", "weekly", "monthly", "yearly"].map((r) => `<option value="${r}" ${(e.repeat || "none") === r ? "selected" : ""}>${r === "none" ? "No" : r}</option>`).join("")}</select></td><td><input type="text" value="${esc(e.notes || "")}" data-bind="events.${i}.notes" aria-label="Notes"></td><td><button class="danger small" data-action="del" data-list="events" data-i="${i}">Remove</button></td></tr>`; }).join("")}</tbody></table></div>` : ""}`;
  };

  views.plans = () => {
    const cards = [
      { id: "wedding", title: "Wedding", desc: "Countdown from 12 months out to thank-you notes, plus a gift tracker.", on: S.plansOn.wedding !== false && (S.plansOn.wedding || S.family.weddingDate) },
      { id: "home", title: "Buying a home", desc: "From credit check to keys, counted back from closing. House tour scorecard.", on: S.plansOn.home !== false && (S.plansOn.home || S.family.closingDate) },
      { id: "homecare", title: "Home care", desc: "Recurring maintenance that tells you what's due.", on: true },
      { id: "reality", title: "Reality check", desc: "Is your plan realistic with the job and money you have now? See what fits and what would make the rest fit.", on: true, href: "#reality" },
      { id: "abroad", title: "Master's abroad", desc: S.abroad ? "Your master's and home plan: timeline, countries, visas and your documents." : "Plan a master's degree abroad with a home: timeline, countries, visas and documents.", on: true, href: "#abroad" },
      { id: "baby", title: "Pregnancy & birth", desc: "Month-by-month to-dos, birth plan, hospital bag.", on: true, href: "#baby" },
    ];
    return `<h1>Plans &amp; checklists</h1><p class="lede">Turn on the plans that fit your life, and make your own for anything else: a move, a career change, a big trip.</p>
    <div class="cards">${cards.map((c) => `<div class="card"><h3>${esc(c.title)}</h3><p class="small">${esc(c.desc)}</p><p><a href="${c.href || "#plan/" + c.id}">Open</a>${c.id === "wedding" || c.id === "home" ? ` · <button class="linkish small" data-action="planToggle" data-id="${c.id}">${c.on ? "Hide from my planner" : "Add to my planner"}</button>` : ""}</p></div>`).join("")}
    ${S.customPlans.map((p) => `<div class="card"><h3>${esc(p.title || "Untitled plan")}</h3><p class="small muted">${(p.items || []).length} tasks${p.date ? ` · ${fmt(parse(p.date))}` : ""}</p><p><a href="#plan/${p.id}">Open</a></p></div>`).join("")}</div>
    <h2>Make your own plan</h2><div class="addline"><input type="text" placeholder="e.g. Move to Portland, Kitchen remodel, Europe trip" data-addplan aria-label="Plan name"><button data-action="planAdd">Create plan</button></div>`;
  };

  // ---------- Master's abroad planner: your own imported plan, with its documents ----------
  // The plan's words come from a plan file you import (they're yours, so they live in your planner, not in the app).
  // Chapters, sources and documents stay on this device in IndexedDB (abroad.js); progress is in the planner.
  let ABIG = null, abLoading = false; const abOpenSet = new Set();
  const AB = () => S.abroad;
  function abLoadBig() {
    if (abLoading || !window.LPFiles) return; abLoading = true;
    Promise.all([LPFiles.getBig("abroad:chapters"), LPFiles.getBig("abroad:refs"), LPFiles.list("abroad")])
      .then(([chapters, refs, files]) => { ABIG = { chapters: chapters || [], refs: refs || [], files: files || [] }; abLoading = false; if (location.hash.startsWith("#abroad")) rerender(); })
      .catch(() => { ABIG = { chapters: [], refs: [], files: [], err: true }; abLoading = false; if (location.hash.startsWith("#abroad")) rerender(); });
  }
  const abCites = (cs) => (cs || []).length ? ` <span class="ab-cites">${cs.map((n) => `<button class="linkish" data-action="abRef" data-n="${n}" title="Open source ${n}">${n}</button>`).join(" ")}</span>` : "";
  const abDet = (id, summary, body, cls = "") => `<details class="ab-det ${cls}" data-abdet="${esc(id)}"${abOpenSet.has(id) ? " open" : ""}><summary>${summary}</summary>${abOpenSet.has(id) ? body() : ""}</details>`;
  function abProgress(P) {
    let n = 0, d = 0;
    P.timeline.forEach((ph, i) => ph.items.forEach((_, j) => { n++; if (S.checks[`ab:t:${i}:${j}`]) d++; }));
    (P.checklist || []).forEach((_, i) => { n++; if (S.checks[`ab:c:${i}`]) d++; });
    return { n, d };
  }
  function abTable(t) {
    return `<div class="table-wrap"><table><thead><tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function abChapter(c) {
    return `${c.intro ? `<p>${esc(c.intro)}</p>` : ""}${c.sections.map((s, k) => abDet(`ch:${c.id}:${k}`, esc(s.title), () => `${s.intro ? `<p class="small">${esc(s.intro)}</p>` : ""}
      ${(s.items || []).map((it) => `<div class="ab-item"><p><span class="pill ${it.kind === "Rule" || it.kind === "Law" ? "must" : "nice"}">${esc(it.kind)}</span> <strong>${esc(it.title)}</strong>${it.confidence && it.confidence !== "confirmed" ? ` <span class="small muted">(${esc(it.confidence)})</span>` : ""}</p>
        <p class="small">${esc(it.detail)}${abCites(it.cites)}</p>${it.numbers ? `<p class="small"><strong>Numbers:</strong> ${esc(it.numbers)}</p>` : ""}
        ${(it.pros || []).length ? `<p class="small"><strong>Pros:</strong> ${esc([].concat(it.pros).join("; "))}</p>` : ""}${(it.cons || []).length ? `<p class="small"><strong>Cons:</strong> ${esc([].concat(it.cons).join("; "))}</p>` : ""}</div>`).join("")}
      ${(s.tables || []).map((t) => `${t.title ? `<h4>${esc(t.title)}</h4>` : ""}${abTable(t)}`).join("")}`)).join("")}`;
  }
  function abDocs() {
    if (!ABIG) return `<p class="muted small">Loading documents…</p>`;
    const kind = (f) => /\.docx?$/i.test(f.name) ? "Word" : /\.xlsx?$/i.test(f.name) ? "Excel" : /\.pdf$/i.test(f.name) ? "PDF" : "File";
    return `${ABIG.files.length ? `<ul class="plain ab-docs">${ABIG.files.map((f) => `<li><span class="pill nice">${kind(f)}</span> <strong>${esc(f.name)}</strong> <span class="small muted">${Math.max(1, Math.round(f.size / 1024))} KB</span>
      <button class="ghost small" data-action="abOpen" data-id="${esc(f.id)}">Open</button> <button class="danger small" data-action="abDocDel" data-id="${esc(f.id)}">Remove</button></li>`).join("")}</ul>` : `<p class="muted small">No documents on this device yet.</p>`}
      <label class="field" style="max-width:22rem">Add a document (Word, Excel, PDF)<input type="file" data-action-change="abAddDoc" multiple></label>
      <p class="small muted">Documents are kept on this device. They're in the plan file too, so importing it on another device brings them along.</p>`;
  }
  const fmtY = (d) => d ? d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
  // Phase "finish by" dates, read from the plan's own wording ("Now – May 2028", "Fall 2030 (target)"); you can change each one
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  function abGuessDate(when) {
    const w = String(when || "").toLowerCase(), ys = w.match(/20\d\d/g); if (!ys) return null;
    const range = /[–-]/.test(w.replace(/\d+[–-]\d+ months/, "")), y = +ys.at(-1), seg = w.split(/[–-]/).at(-1);
    const mi = MONTHS.findIndex((m) => new RegExp("\\b" + m).test(seg));
    const end = (m) => new Date(y, m + 1, 0);
    if (mi >= 0) return range ? end(mi) : new Date(y, mi, 1);
    if (/spring/.test(seg)) return range ? end(4) : new Date(y, 2, 1);
    if (/summer/.test(seg)) return range ? end(7) : new Date(y, 5, 1);
    if (/fall|autumn/.test(seg)) return range ? end(10) : new Date(y, 8, 1);
    if (/early/.test(seg)) return end(2);
    if (/late|winter/.test(seg)) return end(11);
    return range ? end(11) : new Date(y, 0, 1);
  }
  function abFillDates(P) {
    P.phaseDates = P.phaseDates || [];
    const g = P.timeline.map((ph) => abGuessDate(ph.when));
    const mi = P.timeline.findIndex((ph, i) => g[i] && /target|move|leav/i.test(ph.when + " " + ph.title));
    const move = mi >= 0 ? g[mi] : null;
    P.timeline.forEach((ph, i) => {
      if (P.phaseDates[i] !== undefined) return;
      let d = g[i];
      const relM = String(ph.when).match(/(\d+)\s*[–-]\s*(\d+) months before/i) || String(ph.when).match(/(\d+) months before/i);
      if (!d && relM && move) d = addMonths(move, -(+relM[1]));
      P.phaseDates[i] = d ? iso(d) : "";
    });
  }
  // The plan's phases on your life line (kept in step when you change a date)
  function abSyncLife() {
    const P = AB(); S.life = S.life || [];
    S.life = S.life.filter((l) => !String(l.id).startsWith("ab-") || (P && P.phaseDates && P.phaseDates[+l.id.slice(3)] && P.onLine?.[+l.id.slice(3)] !== false));
    if (!P) return;
    P.timeline.forEach((ph, i) => {
      const d = P.phaseDates[i]; if (!d || (P.onLine || {})[i] === false) return;
      const it = S.life.find((l) => l.id === `ab-${i}`);
      if (it) { it.date = d; it.title = ph.title; } else S.life.push({ id: `ab-${i}`, title: ph.title, date: d });
    });
  }
  // Which phase is about what, from its words, so other pages can show the right part
  const abFind = (re) => { const P = AB(); if (!P) return -1; return P.timeline.findIndex((ph) => re.test(ph.title)); };
  function abNext() {
    const P = AB(); if (!P) return null;
    for (let i = 0; i < P.timeline.length; i++) { const ph = P.timeline[i]; const j = ph.items.findIndex((_, k) => !S.checks[`ab:t:${i}:${k}`]); if (j >= 0) return { i, j, ph, it: ph.items[j], date: parse(P.phaseDates?.[i]) }; }
    return null;
  }
  function abPanel(title, body, href) { return AB() ? `<section class="sheet ab-link no-print"><h3 style="margin-top:0">From your Master's abroad plan: ${esc(title)}</h3>${body}${href ? `<p class="small"><a href="${href}">Open in Master's abroad</a></p>` : ""}</section>` : ""; }
  function abPhaseList(i) {
    const P = AB(), ph = P && P.timeline[i]; if (!ph) return "";
    return `<p class="small"><strong>${esc(ph.title)}</strong> (${esc(ph.when)}${P.phaseDates[i] ? `, finish by ${fmtY(parse(P.phaseDates[i]))}` : ""})</p><ul class="checks">${ph.items.map((it, j) => { const k = `ab:t:${i}:${j}`, v = S.checks[k]; return `<li><label><input type="checkbox" data-check="${k}" ${v ? "checked" : ""}><span>${esc(it[0])}<br><span class="small muted">${esc(it[1])}</span></span><span class="stamp">${v ? "Done " + fmtShort(parse(v)) : ""}</span></label></li>`; }).join("")}</ul>`;
  }

  // ---------- Master's abroad on the other pages (only where the plan talks about that topic) ----------
  function abTodayCard() {
    const P = AB(); if (!P) return "";
    const nx = abNext(), pr = abProgress(P);
    return `<section class="sheet me-card ab-link"><h2 style="margin-top:0">Master's abroad</h2>${nx ? `<p>Next step: <strong>${esc(nx.it[0])}</strong></p><p class="small muted">${esc(nx.ph.title)}${nx.date ? `, finish by ${fmtY(nx.date)} (${rel(nx.date)})` : ""}. ${pr.d} of ${pr.n} steps done.</p>
      <ul class="checks"><li><label><input type="checkbox" data-check="ab:t:${nx.i}:${nx.j}"><span>Mark this step done</span><span class="stamp"></span></label></li></ul>` : `<p>Every step is done.</p>`}
      <p class="small"><a href="#abroad/timeline">Open the timeline</a> · <a href="#abroad">Overview</a></p></section>`;
  }
  function abHomePanel() {
    const P = AB(); if (!P) return "";
    const i = abFind(/home/i), r = P.timeline.findIndex((ph, k) => k !== i && /rental|rent/i.test(ph.title)), d = i >= 0 ? P.phaseDates?.[i] : "";
    const ch = (P.chapterTabs || []).filter(([, t]) => /home|rent/i.test(t));
    return abPanel("the home", `${d && d !== S.family.closingDate ? `<p class="small">Your plan says buy by <strong>${fmtY(parse(d))}</strong>.${S.family.closingDate ? ` The closing date above is ${fmtY(parse(S.family.closingDate))}.` : ""} <button class="ghost small" data-action="abUseDate" data-i="${i}">Use the plan's date</button></p>` : ""}
      ${i >= 0 ? abPhaseList(i) : ""}${r >= 0 ? abPhaseList(r) : ""}
      ${ch.length ? `<p class="small">In depth: ${ch.map(([id, t]) => `<a href="#abroad/ch-${id}">${esc(t)}</a>`).join(" · ")}</p>` : ""}`, "#abroad/timeline");
  }
  // goals the plan talks about, for Reality check (home, school fund, move)
  function abGoals() {
    const P = AB(); if (!P) return [];
    const out = [], cost = (t) => { const m = String(t).match(/\$\s?([\d,]+)/); return m ? m[1].replace(/,/g, "") : ""; };
    const add = (type, re, name) => { const i = abFind(re); if (i >= 0 && P.phaseDates[i]) out.push({ type, name: name || P.timeline[i].title, date: P.phaseDates[i], cost: cost(P.timeline[i].title), i }); };
    add("home", /home/i, "Buy a home"); add("school", /master|school|apply/i, "School fund"); add("move", /move/i, "Move abroad");
    return out;
  }
  function abRealityPanel() {
    const P = AB(); if (!P) return "";
    const G = abGoals(), M = MON(); if (!G.length) return "";
    const rows = G.map((g) => { const mine = M.goals.find((x) => x.type === g.type); const pd = parse(g.date), md = mine && parse(mine.date);
      return `<li><strong>${esc(g.name)}</strong>: plan says by ${fmtY(pd)}${g.cost ? `, ${money$(g.cost)}` : ""}. ${mine ? md ? (Math.abs(md - pd) > 45 * 864e5 ? `<span style="color:var(--rose)">Your goal below says ${fmtY(md)}.</span>` : "Matches your goal below.") : "Your goal below has no date yet." : "Not in your goals yet."}</li>`; }).join("");
    const missing = G.filter((g) => !M.goals.some((x) => x.type === g.type));
    return abPanel("money goals", `<ul class="small">${rows}</ul>${missing.length ? `<p><button class="ghost small" data-action="abAddGoals">Add ${missing.length === 1 ? "this goal" : `these ${missing.length} goals`} from the plan</button> <span class="small muted">Fill in the home price after.</span></p>` : ""}
      ${(P.findings || []).filter((f) => /\$|salary|money|afford/i.test(f[0] + f[1])).slice(0, 2).map((f) => `<p class="small"><strong>${esc(f[0])}.</strong> ${esc(f[1])}</p>`).join("")}`, "#abroad/overview");
  }
  function abHealthPanel() {
    const P = AB(); if (!P || !P.health) return "";
    const C = (P.countries || []).filter((c) => P.health[c]); if (!C.length) return "";
    return abPanel("health care abroad", C.map((c) => abDet(`hc:${c}`, `<strong>${esc(c)}</strong>`, () => `<p class="small">${esc(P.health[c])}</p>`)).join(""), "#abroad/countries");
  }
  function abLibraryPanel() {
    const P = AB(); if (!P) return "";
    return abPanel("sources", `<p class="small">The plan's official sources (laws, visa pages, tax and mortgage rules) are listed in the plan itself, with links.</p><p class="small"><a href="#abroad/sources">See the plan's sources</a> · <a href="#abroad/docs">Plan documents</a></p>`);
  }

  views.abroad = (param) => {
    const P = AB();
    if (!P) return `<p><a href="#plans">All plans</a></p><h1>Master's abroad</h1>
      <p class="lede">Plan a master's degree abroad alongside buying a home: a dated timeline, countries side by side, visas, health care, money, and your documents in one place.</p>
      <section class="sheet"><h2 style="margin-top:0">Bring in your plan</h2><p>Choose the plan file (it ends in <code>.json</code>). Your timeline, country comparison, chapters and documents are added to this planner.</p>
      <label class="field" style="max-width:22rem">Plan file<input type="file" accept="application/json,.json" data-action-change="abImport"></label></section>`;
    if (!ABIG) abLoadBig();
    if (!P.phaseDates || P.phaseDates.length < P.timeline.length) { abFillDates(P); abSyncLife(); save(); }
    const chTabs = P.chapterTabs || (ABIG ? ABIG.chapters.map((c) => [c.id, c.tab || c.id + " " + c.title]) : []);
    S.abroadMine = S.abroadMine || [];
    const secs = [["overview", "Overview"], ["docs", "Documents"], ["timeline", "Timeline"], ["before", "Before you go"], ["countries", "Countries"],
      ...chTabs.map(([id, t]) => ["ch-" + id, t]), ["sources", "Sources"], ...S.abroadMine.map((s) => ["mine-" + s.id, s.title || "Untitled section"])];
    const cur = secs.some(([k]) => k === param) ? param : "overview";
    const pr = abProgress(P), pct = pr.n ? Math.round(pr.d / pr.n * 100) : 0, C = P.countries || [];
    const bar = `<nav class="tabs ab-tabs" aria-label="Plan sections">${secs.map(([k, l]) => `<a href="#abroad/${k}"${k === cur ? ' aria-current="page"' : ""}>${esc(l)}</a>`).join("")}<button class="ghost small" data-action="secAdd" data-path="abroadMine" data-go="#abroad/mine-">+ Add a section</button></nav>`;
    const phase = (ph, i) => `<section class="sheet ab-phase"><h3><span class="ab-when">${esc(ph.when)}</span> ${esc(ph.title)}</h3>
      <div class="row ab-phase-date no-print"><label class="field">Finish by<input type="date" value="${esc(P.phaseDates[i] || "")}" data-bind="abroad.phaseDates.${i}" data-rerender data-absync></label>
        <label class="small" style="align-self:end"><input type="checkbox" data-action-change="abOnLine" data-i="${i}" ${(P.onLine || {})[i] === false ? "" : "checked"}> Show on my life line and schedule</label></div>
      <ul class="checks">${ph.items.map((it, j) => { const k = `ab:t:${i}:${j}`, v = S.checks[k], note = it[3] != null && P.notes[it[3] - 1];
        return `<li><label><input type="checkbox" data-check="${k}" ${v ? "checked" : ""}><span><strong>${esc(it[0])}</strong><br><span class="small">${esc(it[1])}${abCites(it[2])}</span></span><span class="stamp">${v ? "Done " + fmtShort(parse(v)) : ""}</span></label>
        ${note ? abDet(`note:${i}:${j}`, `<span class="small">${esc(note[0])}</span>`, () => note[1].map((x) => `<p class="small">${esc(x)}</p>`).join(""), "ab-note") : ""}</li>`; }).join("")}</ul>
      ${ph.table === "debt" && P.debt ? `<h4>Debt order</h4>${abTable({ columns: ["Step", "What to do", "Why"], rows: P.debt })}` : ""}
      ${ph.table === "remote" && P.remote ? `<h4>Working remotely while studying</h4><div class="table-wrap"><table><thead><tr><th>Country</th><th>Rule</th><th>What to do</th></tr></thead><tbody>${P.remote.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}${abCites(r[3])}</td><td>${esc(r[2])}</td></tr>`).join("")}</tbody></table></div>` : ""}</section>`;
    let body = "";
    if (cur === "overview") {
      const nx = abNext();
      body = `<p class="lede">${pr.d} of ${pr.n} steps done (${pct}%).${nx ? ` Next: <strong>${esc(nx.it[0])}</strong>${nx.date ? ` (${esc(nx.ph.title)}, finish by ${fmtY(nx.date)})` : ""}.` : " Every step is done."}</p>
      <div class="ab-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Plan progress"><span style="width:${pct}%"></span></div>
      <p class="small">Also in your planner: <a href="#today">life line</a> · <a href="#schedule">schedule</a> · <a href="#reality">Reality check</a> · <a href="#plan/home">Buying a home</a> · <a href="#health">Health</a> · <a href="#library">Library</a></p>
      ${(P.milestones || []).length ? `<h2>At a glance</h2><ol class="ab-glance">${P.milestones.map((m, i) => `<li><span class="ab-when">${esc(m[0])}</span><strong>${esc(m[1])}</strong><span class="small">${esc(m[2])}</span>${P.phaseDates[i] ? `<span class="small muted">Finish by ${fmtY(parse(P.phaseDates[i]))}</span>` : ""}</li>`).join("")}</ol>` : ""}
      ${(P.findings || []).length ? `<h2>What the research found</h2><div class="cards">${P.findings.map((f) => `<div class="card"><h3>${esc(f[0])}</h3><p class="small">${esc(f[1])}</p>${f[2] ? `<p class="small muted">More in ${esc(f[2])}</p>` : ""}</div>`).join("")}</div>` : ""}
      <section class="sheet" style="margin-top:2rem"><h3 style="margin-top:0">Update or remove this plan</h3><label class="field" style="max-width:22rem">Import a newer plan file (keeps your ticks)<input type="file" accept="application/json,.json" data-action-change="abImport"></label>
      <p><button class="danger small" data-action="abRemove">Remove this plan from the planner</button></p></section>`;
    } else if (cur === "docs") body = `<section class="sheet">${abDocs()}</section>`;
    else if (cur === "timeline") body = `<p class="lede">Tick steps as you finish them; the date is saved with each one. Each stage's "finish by" date shows on your life line and schedule.</p>${P.timeline.map(phase).join("")}`;
    else if (cur === "before") body = (P.checklist || []).length ? `<section class="sheet"><ul class="checks">${P.checklist.map((t, i) => { const k = `ab:c:${i}`, v = S.checks[k]; return `<li><label><input type="checkbox" data-check="${k}" ${v ? "checked" : ""}><span>${esc(t)}</span><span class="stamp">${v ? "Done " + fmtShort(parse(v)) : ""}</span></label></li>`; }).join("")}</ul></section>` : `<p class="muted">No checklist in this plan.</p>`;
    else if (cur === "countries") body = `${(P.compare || []).length ? `<h2>Side by side</h2><div class="table-wrap sheet"><table class="ab-compare"><thead><tr><th></th>${C.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${P.compare.map((r) => `<tr><th scope="row">${esc(r.label)}</th>${C.map((c) => { const x = r.cells[c] || {}; return `<td>${esc(x.text || "")}${abCites(x.cites)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>` : ""}
      <h2>Each country</h2>${C.map((c) => abDet(`c:${c}`, `<strong>${esc(c)}</strong>`, () => `
      ${(P.visa[c] || []).length ? `<h4>Visas and permits</h4><div class="table-wrap"><table><thead><tr><th>Permit</th><th>Money to show / salary</th><th>How long</th><th>Renewing</th></tr></thead><tbody>${P.visa[c].map((v) => `<tr><td><strong>${esc(v.label)}</strong></td><td>${esc(v.money)}${abCites(v.cites)}</td><td>${esc(v.lasts)}</td><td>${esc(v.renew)}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${P.health[c] ? `<h4>Health care</h4><p class="small">${esc(P.health[c])}</p>` : ""}
      ${(P.changes[c] || []).length ? `<h4>Recent and coming changes</h4><ul class="small">${P.changes[c].map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${P.fx && P.fx[c] ? `<p class="small muted">Exchange rate used: ${esc(P.fx[c])}</p>` : ""}`)).join("")}`;
    else if (cur.startsWith("ch-")) { const c = ABIG && ABIG.chapters.find((x) => "ch-" + x.id === cur); body = !ABIG ? `<p class="muted small">Loading…</p>` : c ? `<h2>${esc(c.id)}. ${esc(c.title)}</h2>${abChapter(c)}` : `<p class="muted small">This chapter isn't on this device. Import the plan file again to add it.</p>`; }
    else if (cur === "sources") body = !ABIG ? `<p class="muted small">Loading…</p>` : ABIG.refs.length ? `<ol class="small ab-refs">${ABIG.refs.map((r) => `<li value="${r.n}" id="abref-${r.n}"><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a>, ${esc(r.org)}. ${esc(r.accessed || "")}</li>`).join("")}</ol>` : `<p class="muted small">The sources aren't on this device. Import the plan file again to add them.</p>`;
    else if (cur.startsWith("mine-")) { const k = S.abroadMine.findIndex((s) => "mine-" + s.id === cur); body = sectionEditor("abroadMine", k, "#abroad/mine-", "#abroad"); }
    return `<p><a href="#plans">All plans</a></p><h1>${esc(P.title || "Master's abroad")}</h1>${bar}${body}
    <p class="small muted" style="margin-top:2rem">Laws, fees and rates change. Check the linked official source before you rely on a number. This is a planning tool, not legal or financial advice.</p>`;
  };
  function abImport(txt) {
    let j; try { j = JSON.parse(txt); } catch { return toast("That file isn't a plan file"); }
    if (!j || j.kind !== "lifePlanner.abroadPlan" || !j.core || !j.core.timeline) return toast("That file isn't a Master's abroad plan file");
    const F = window.LPFiles;
    const big = F ? Promise.all([F.putBig("abroad:chapters", j.chapters || []), F.putBig("abroad:refs", j.refs || []), F.delTag("abroad")])
      .then(() => Promise.all((j.files || []).map((f) => F.add("abroad", f.name, F.b64ToBlob(f.data, f.type), f.type)))) : Promise.resolve();
    big.catch(() => toast("The plan was added, but this browser wouldn't store its documents")).then(() => {
      const old = S.abroad; S.abroad = j.core; S.abroad.chapterTabs = (j.chapters || []).map((c) => [c.id, c.tab || c.id + " " + c.title]);
      if (old && old.phaseDates && old.timeline.length === j.core.timeline.length) { S.abroad.phaseDates = old.phaseDates; S.abroad.onLine = old.onLine; }
      abFillDates(S.abroad); abSyncLife(); S.plansOn.abroad = true; save(); ABIG = null; render(); toast("Plan added");
    });
  }

  // =============== Your own tabs and sections: build them from parts and edit them any way you like ===============
  const BLOCKS = { list: "Checklist", text: "Notes", table: "Table", budget: "Budget", date: "Countdown", links: "Links", files: "Documents" };
  function newBlock(type, extra) {
    const b = { id: uid(), type, title: "" };
    if (type === "list" || type === "links" || type === "budget") b.items = [];
    if (type === "table") { b.cols = ["Item", "Notes"]; b.rows = [["", ""]]; }
    if (type === "text") b.body = "";
    if (type === "date") b.date = "";
    return Object.assign(b, extra || {});
  }
  const yearlyOn = (d, from) => { const x = parse(d); if (!x) return null; const y = new Date((from || today()).getFullYear(), x.getMonth(), x.getDate()); return y; };
  const nextYearly = (d) => { const y = yearlyOn(d); if (!y) return null; return y < today() ? new Date(y.getFullYear() + 1, y.getMonth(), y.getDate()) : y; };
  // a yearly list belongs to this year's season until its last date has passed, then to next year's
  function listYear(b) {
    const t = today(), ds = (b.items || []).map((it) => yearlyOn(it.due)).filter(Boolean);
    if (!ds.length) return t.getFullYear();
    return Math.max(...ds) < t ? t.getFullYear() + 1 : t.getFullYear();
  }
  const listKey = (b, it, yr) => `blk:${b.id}:${it.id}${b.yearly ? ":" + (yr || listYear(b)) : ""}`;
  const FILEC = {};
  function blkFiles(tag) {
    if (!window.LPFiles) return [];
    if (FILEC[tag] && FILEC[tag] !== "loading") return FILEC[tag];
    if (!FILEC[tag]) { FILEC[tag] = "loading"; LPFiles.list(tag).then((l) => { FILEC[tag] = l; rerender(); }).catch(() => { FILEC[tag] = []; }); }
    return null;
  }
  const money$ = (n) => (+n || 0).toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  function blockView(b, path, j, n) {
    const p = `${path}.${j}`;
    const tools = `<span class="blk-tools no-print">${j ? `<button class="ghost small" data-action="blkMove" data-path="${path}" data-j="${j}" data-d="-1" aria-label="Move up">↑</button>` : ""}${j < n - 1 ? `<button class="ghost small" data-action="blkMove" data-path="${path}" data-j="${j}" data-d="1" aria-label="Move down">↓</button>` : ""}<button class="danger small" data-action="blkDel" data-path="${path}" data-j="${j}">Remove</button></span>`;
    let body = "";
    const addLine = (what, ph) => `<div class="addline no-print"><input type="text" placeholder="${esc(ph)}" data-blkadd="${p}" aria-label="${esc(ph)}"><button class="ghost small" data-action="blkItemAdd" data-path="${p}">Add ${what}</button></div>`;
    const rm = (k) => `<button class="danger small no-print" data-action="blkItemDel" data-path="${p}.items" data-k="${k}" aria-label="Remove">✕</button>`;
    if (b.type === "text") body = `<textarea rows="5" data-bind="${p}.body" placeholder="Write anything: ideas, plans, notes">${esc(b.body)}</textarea>`;
    if (b.type === "list") {
      const items = b.items.map((it, k) => { const key = listKey(b, it), v = S.checks[key], d = b.yearly ? yearlyOn(it.due, new Date(listYear(b), 0, 1)) : parse(it.due);
        return `<li class="blk-li"><input type="checkbox" data-check="${esc(key)}" ${v ? "checked" : ""} aria-label="Done"><input type="text" value="${esc(it.text)}" data-bind="${p}.items.${k}.text" aria-label="Item"><input type="date" value="${esc(b.yearly && it.due ? listYear(b) + String(it.due).slice(4) : it.due || "")}" data-bind="${p}.items.${k}.due" data-rerender aria-label="Due date">${d ? `<span class="small muted">${v ? "Done " + fmtShort(parse(v)) : chip(d)}</span>` : v ? `<span class="small muted">Done ${fmtShort(parse(v))}</span>` : ""}${rm(k)}</li>`; }).join("");
      body = `<ul class="plain blk-list">${items || `<li class="muted small">Nothing yet.</li>`}</ul>${addLine("item", "Add an item")}
        <label class="small no-print"><input type="checkbox" data-action-change="blkFlag" data-path="${p}.yearly" ${b.yearly ? "checked" : ""}> Repeats every year (ticks start fresh each year)</label>${b.yearly ? ` <span class="small muted">Showing ${listYear(b)}</span>` : ""}`;
    }
    if (b.type === "table") {
      body = `<div class="table-wrap"><table class="blk-table"><thead><tr>${b.cols.map((c, ci) => `<th><input type="text" value="${esc(c)}" data-bind="${p}.cols.${ci}" aria-label="Column name">${b.cols.length > 1 ? `<button class="danger small no-print" data-action="blkColDel" data-path="${p}" data-c="${ci}" aria-label="Remove column">✕</button>` : ""}</th>`).join("")}<th class="no-print"></th></tr></thead>
        <tbody>${b.rows.map((r, ri) => `<tr>${b.cols.map((_, ci) => `<td><input type="text" value="${esc(r[ci] || "")}" data-bind="${p}.rows.${ri}.${ci}" aria-label="${esc(b.cols[ci])}"></td>`).join("")}<td class="no-print"><button class="danger small" data-action="blkRowDel" data-path="${p}" data-r="${ri}" aria-label="Remove row">✕</button></td></tr>`).join("")}</tbody></table></div>
        <p class="no-print"><button class="ghost small" data-action="blkRowAdd" data-path="${p}">Add a row</button> <button class="ghost small" data-action="blkColAdd" data-path="${p}">Add a column</button></p>`;
    }
    if (b.type === "budget") {
      const tp = b.items.reduce((s, x) => s + (+x.plan || 0), 0), ts = b.items.reduce((s, x) => s + (+x.spent || 0), 0);
      body = `<div class="table-wrap"><table class="blk-table"><thead><tr><th>What</th><th>Planned ($)</th><th>Spent ($)</th><th>Left</th><th class="no-print"></th></tr></thead><tbody>${b.items.map((x, k) => `<tr><td><input type="text" value="${esc(x.label)}" data-bind="${p}.items.${k}.label" aria-label="What"></td><td><input type="number" step="any" value="${esc(x.plan || "")}" data-bind="${p}.items.${k}.plan" data-rerender aria-label="Planned"></td><td><input type="number" step="any" value="${esc(x.spent || "")}" data-bind="${p}.items.${k}.spent" data-rerender aria-label="Spent"></td><td${(+x.plan || 0) - (+x.spent || 0) < 0 ? ' style="color:var(--rose)"' : ""}>${money$((+x.plan || 0) - (+x.spent || 0))}</td><td class="no-print">${rm(k)}</td></tr>`).join("")}
        <tr><th>Total</th><th>${money$(tp)}</th><th>${money$(ts)}</th><th${tp - ts < 0 ? ' style="color:var(--rose)"' : ""}>${money$(tp - ts)}</th><th class="no-print"></th></tr></tbody></table></div>${addLine("a line", "Add a budget line (e.g. Gifts)")}`;
    }
    if (b.type === "date") {
      const d = b.yearly ? nextYearly(b.date) : parse(b.date);
      body = `<div class="row"><label class="field" style="max-width:14rem">Date<input type="date" value="${esc(b.yearly && d ? iso(d) : b.date || "")}" data-bind="${p}.date" data-rerender></label>
        <label class="small" style="align-self:end"><input type="checkbox" data-action-change="blkFlag" data-path="${p}.yearly" ${b.yearly ? "checked" : ""}> Every year</label></div>
        ${d ? `<p class="blk-count"><strong>${fmt(d)}</strong>, ${rel(d)}.</p>` : `<p class="muted small">Pick a date to count down to.</p>`}`;
    }
    if (b.type === "links") body = `<ul class="plain blk-list">${b.items.map((x, k) => `<li class="blk-li"><input type="text" value="${esc(x.label)}" data-bind="${p}.items.${k}.label" placeholder="Name" aria-label="Link name"><input type="url" value="${esc(x.url || "")}" data-bind="${p}.items.${k}.url" data-rerender placeholder="https://" aria-label="Web address">${/^https?:\/\//.test(x.url || "") ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">Open</a>` : ""}${rm(k)}</li>`).join("") || `<li class="muted small">No links yet.</li>`}</ul>${addLine("link", "Add a link name (then paste its address)")}`;
    if (b.type === "files") {
      const tag = `blk:${b.id}`, fs = blkFiles(tag);
      body = `${fs === null ? `<p class="muted small">Loading…</p>` : fs.length ? `<ul class="plain ab-docs">${fs.map((f) => `<li><strong>${esc(f.name)}</strong> <span class="small muted">${Math.max(1, Math.round(f.size / 1024))} KB</span> <button class="ghost small" data-action="abOpen" data-id="${esc(f.id)}">Open</button> <button class="danger small" data-action="blkFileDel" data-id="${esc(f.id)}" data-tag="${tag}">Remove</button></li>`).join("")}</ul>` : `<p class="muted small">No documents yet.</p>`}
        <label class="field no-print" style="max-width:22rem">Add a document<input type="file" multiple data-action-change="blkAddFile" data-tag="${tag}"></label><p class="small muted">Documents are kept on this device.</p>`;
    }
    return `<section class="sheet blk blk-${b.type}"><div class="blk-head"><input class="blk-title" type="text" value="${esc(b.title)}" data-bind="${p}.title" placeholder="${esc(BLOCKS[b.type] || "Section")}" aria-label="Title">${tools}</div>${body}</section>`;
  }
  function blocksView(path, blocks) {
    return `${blocks.map((b, j) => blockView(b, path, j, blocks.length)).join("") || `<p class="muted">This section is empty. Add a part below.</p>`}
      <div class="blk-add no-print"><span class="small">Add a part:</span> ${Object.entries(BLOCKS).map(([k, v]) => `<button class="ghost small" data-action="blkAdd" data-path="${path}" data-type="${k}">${v}</button>`).join(" ")}</div>`;
  }
  // one section (with its name, order and parts). path = the list of sections; k = which one
  function sectionEditor(path, k, goPrefix, backTo) {
    const list = getPath(S, path) || [], s = list[k]; if (!s) return `<p class="muted">That section is gone.</p>`;
    s.blocks = s.blocks || [];
    return `<div class="row sec-head no-print"><label class="field">Section name<input type="text" value="${esc(s.title)}" data-bind="${path}.${k}.title" data-rerender placeholder="e.g. Gifts"></label>
      <div class="sec-tools">${k ? `<button class="ghost small" data-action="secMove" data-path="${path}" data-k="${k}" data-d="-1" data-go="${goPrefix}">← Move</button>` : ""}${k < list.length - 1 ? `<button class="ghost small" data-action="secMove" data-path="${path}" data-k="${k}" data-d="1" data-go="${goPrefix}">Move →</button>` : ""}
      <button class="danger small" data-action="secDel" data-path="${path}" data-k="${k}" data-back="${backTo}">Delete section</button></div></div>
      ${blocksView(`${path}.${k}.blocks`, s.blocks)}`;
  }
  // Starting points for a new tab. Everything in them can be renamed, moved or removed.
  const L = (text, due) => ({ id: uid(), text, due: due || "" });
  const yr = () => today().getFullYear();
  const TEMPLATES = {
    blank: { label: "Blank", desc: "Start empty and add what you need.", make: () => [{ id: uid(), title: "Main", blocks: [newBlock("list", { title: "To do" })] }] },
    holiday: { label: "Yearly holiday (like Christmas)", desc: "Countdown, a to-do list that starts fresh each year, gifts, budget, menu and cards.", title: "Christmas", make: (t) => {
      const y = yr(), d = (m, dd) => `${y}-${String(m).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
      return [{ id: uid(), title: "Plan", blocks: [newBlock("date", { title: t || "The day", date: d(12, 25), yearly: true }),
        newBlock("list", { title: "To do", yearly: true, items: [L("Make the gift list and budget", d(11, 1)), L("Decide who's hosting and plan travel", d(11, 10)), L("Order cards and photos", d(11, 15)), L("Decorate", d(12, 1)), L("Mail cards", d(12, 10)), L("Ship the last gifts", d(12, 15)), L("Shop for the big meal", d(12, 20)), L("Wrap gifts", d(12, 23))] }),
        newBlock("budget", { title: "Budget", items: [{ label: "Gifts" }, { label: "Food" }, { label: "Decorations" }, { label: "Travel" }, { label: "Cards and postage" }] })] },
      { id: uid(), title: "Gifts", blocks: [newBlock("table", { title: "Gift list", cols: ["Person", "Gift idea", "Bought", "Wrapped", "Cost"], rows: [["", "", "", "", ""]] })] },
      { id: uid(), title: "Food and traditions", blocks: [newBlock("list", { title: "Menu" }), newBlock("text", { title: "Our traditions" })] },
      { id: uid(), title: "Cards", blocks: [newBlock("table", { title: "Card list", cols: ["Name", "Address", "Sent"], rows: [["", "", ""]] })] }]; } },
    trip: { label: "Trip", desc: "Countdown, before-you-go list, day-by-day plan, budget and packing.", title: "Trip", make: () => [
      { id: uid(), title: "Overview", blocks: [newBlock("date", { title: "We leave" }), newBlock("list", { title: "Before we go", items: [L("Book travel"), L("Book where we're staying"), L("Check passports and IDs"), L("Arrange pet or house sitting")] }), newBlock("links", { title: "Bookings" })] },
      { id: uid(), title: "Day by day", blocks: [newBlock("table", { title: "Itinerary", cols: ["Day", "Plan", "Booking"], rows: [["Day 1", "", ""]] })] },
      { id: uid(), title: "Budget", blocks: [newBlock("budget", { title: "Trip budget", items: [{ label: "Travel" }, { label: "Stay" }, { label: "Food" }, { label: "Activities" }] })] },
      { id: uid(), title: "Packing", blocks: [newBlock("list", { title: "Packing list" })] }] },
    project: { label: "Project", desc: "A to-do list with dates, notes and documents.", title: "Project", make: () => [
      { id: uid(), title: "To do", blocks: [newBlock("list", { title: "Steps" })] }, { id: uid(), title: "Notes", blocks: [newBlock("text", { title: "Notes" })] }, { id: uid(), title: "Documents", blocks: [newBlock("files", { title: "Documents" })] }] },
  };
  views.newtab = () => `<h1>Add a tab</h1><p class="lede">Make a tab for anything: yearly Christmas plans, a trip, a move, a hobby. It shows in the menu, and you can add, rename, move and remove anything in it.</p>
    <section class="sheet"><label class="field" style="max-width:22rem">Tab name<input type="text" data-newtab placeholder="e.g. Christmas" aria-label="Tab name"></label>
    <fieldset class="tpl"><legend>Start from</legend>${Object.entries(TEMPLATES).map(([k, t], i) => `<label class="tpl-opt"><input type="radio" name="tpl" value="${k}" ${i ? "" : "checked"}><span><strong>${esc(t.label)}</strong><br><span class="small muted">${esc(t.desc)}</span></span></label>`).join("")}</fieldset>
    <p><button data-action="tabCreate">Create tab</button></p></section>`;
  views.tab = (param) => {
    const [tid, sid] = String(param || "").split("/"); const i = S.tabs.findIndex((t) => t.id === tid), T = S.tabs[i];
    if (!T) return `<h1>Tab not found</h1><p><a href="#newtab">Add a tab</a></p>`;
    T.sections = T.sections || []; const k = Math.max(0, T.sections.findIndex((s) => s.id === sid));
    const bar = `<nav class="tabs" aria-label="Sections">${T.sections.map((s, j) => `<a href="#tab/${T.id}/${s.id}"${j === k ? ' aria-current="page"' : ""}>${esc(s.title || "Untitled section")}</a>`).join("")}<button class="ghost small" data-action="secAdd" data-path="tabs.${i}.sections" data-go="#tab/${T.id}/">+ Add a section</button></nav>`;
    return `<h1 class="tab-h1"><input type="text" value="${esc(T.title)}" data-bind="tabs.${i}.title" data-rerender aria-label="Tab name" placeholder="Tab name"></h1>
      <p class="small no-print">${i ? `<button class="linkish small" data-action="tabMove" data-i="${i}" data-d="-1">Move up in the menu</button> · ` : ""}${i < S.tabs.length - 1 ? `<button class="linkish small" data-action="tabMove" data-i="${i}" data-d="1">Move down in the menu</button> · ` : ""}<button class="linkish small" data-action="tabDel" data-i="${i}" style="color:var(--rose)">Delete this tab</button></p>
      ${bar}${T.sections.length ? sectionEditor(`tabs.${i}.sections`, k, `#tab/${T.id}/`, `#tab/${T.id}`) : `<p class="muted">No sections yet. Add one above.</p>`}`;
  };
  // dated items from your own tabs, for the schedule
  function tabItems(from, to) {
    const out = [];
    const walk = (secs, href, name) => (secs || []).forEach((s) => (s.blocks || []).forEach((b) => {
      if (b.type === "list") (b.items || []).forEach((it) => { if (!it.due) return; for (let y = from.getFullYear(); y <= (b.yearly ? to.getFullYear() : from.getFullYear()); y++) { const d = b.yearly ? yearlyOn(it.due, new Date(y, 0, 1)) : parse(it.due); if (d && d >= from && d <= to && !S.checks[listKey(b, it, d.getFullYear())]) out.push({ date: d, title: `${name}: ${it.text}`, cat: "task", href: href(s), todo: true, key: `blk:${b.id}:${it.id}:${d.getFullYear()}` }); if (!b.yearly) break; } });
      if (b.type === "date" && b.date) for (let y = from.getFullYear(); y <= to.getFullYear(); y++) { const d = b.yearly ? yearlyOn(b.date, new Date(y, 0, 1)) : parse(b.date); if (d && d >= from && d <= to) out.push({ date: d, title: b.title || name, cat: "milestone", href: href(s), key: `blkd:${b.id}:${y}` }); if (!b.yearly) break; }
    }));
    (S.tabs || []).forEach((T) => walk(T.sections, (s) => `#tab/${T.id}/${s.id}`, T.title || "My tab"));
    walk(S.abroadMine, (s) => `#abroad/mine-${s.id}`, "Master's abroad");
    const P = AB();
    if (P && P.phaseDates) P.timeline.forEach((ph, i) => { const d = parse(P.phaseDates[i]); if (!d || (P.onLine || {})[i] === false || d < from || d > to) return; const left = ph.items.filter((_, j) => !S.checks[`ab:t:${i}:${j}`]).length; if (left) out.push({ date: d, title: `Master's abroad: ${ph.title} (${left} left)`, cat: "task", href: "#abroad/timeline", todo: true, key: `abph:${i}` }); });
    return out;
  }
  function renderMyTabs() {
    const ul = document.getElementById("myTabs"); if (!ul) return;
    ul.innerHTML = (S.tabs || []).map((T) => `<li><a href="#tab/${esc(T.id)}" data-route="tab:${esc(T.id)}">${esc(T.title || "Untitled tab")}</a></li>`).join("") + `<li><a href="#newtab" data-route="newtab" class="add-tab">+ Add a tab</a></li>`;
  }

  // ---------- Reality check: is the plan realistic with the job and money you have now? ----------
  const RC = () => window.Reality;
  const MON = () => { S.money = Object.assign({ payPer: "year", hours: "", debts: [], goals: [] }, S.money || {}); S.money.debts = S.money.debts || []; S.money.goals = S.money.goals || []; return S.money; };
  const STATUS = { ok: ["Fits", "nice"], tight: ["Tight", "must"], short: ["Not yet", "skip"], unknown: ["Needs numbers", "must"] };
  function rcHeadline(a, M) {
    const $ = RC().money, mn = RC().monthName;
    if (!a.ready) return `<p class="rc-head">Fill in your pay and monthly costs, then add a goal. The check updates as you type.</p>`;
    const job = (M.job || "").trim();
    const n = a.results.length, c = a.counts;
    let main = `Realistically, with ${job ? `your work (${esc(job)})` : "the job you have now"} and the numbers you've entered, you have about <strong>${$(Math.max(0, a.left))}</strong> a month to save.`;
    if (!n) return `<p class="rc-head">${main}</p>`;
    main += c.short ? ` <strong>${c.ok + c.tight} of ${n}</strong> goal${n > 1 ? "s" : ""} fit on time.` : ` <strong>All ${n}</strong> goal${n > 1 ? "s" : ""} fit on time${c.tight ? `, ${c.tight} only just` : ""}.`;
    const f = a.firstShort; let second = "";
    if (f) {
      const bits = [];
      if (f.gap > 0) bits.push(`${$(f.gap)} more saved (about ${$(f.extraPerMonth)} more a month)`);
      if (f.home && !f.payOk) bits.push(`about ${$(Math.floor(f.incomeNeeded / 1000) * 1000)} a year in pay`);
      const alt = f.home ? Math.min(f.maxPriceCash, f.maxPriceDti) : 0;
      second = f.home
        ? `You can't buy ${esc(f.name.toLowerCase() === "buy a home" ? "the home" : f.name)} by ${mn(f.date)} without ${bits.join(" and ")}${alt > 20000 ? `, or a home under ${$(Math.floor(alt / 5000) * 5000)}` : ""}.`
        : `${esc(f.name)} by ${mn(f.date)} isn't realistic yet without ${bits.join(" and ") || "a change"}${f.fitsAt ? `; on this plan it fits by ${mn(f.fitsAt)}` : ""}.`;
    } else if (c.tight) second = `This is an okay plan, with little room for surprises. The options below add some.`;
    else second = `This is a realistic plan.`;
    return `<p class="rc-head">${main}</p><p class="rc-head2">${second}</p>`;
  }
  function rcGoalCard(r, a) {
    const $ = RC().money, pct = RC().fmtPct, mn = RC().monthName, [lab, cls] = STATUS[r.status];
    const lines = [];
    lines.push(`<li>Needed by ${mn(r.date)}: <strong>${$(r.need)}</strong>${a.cushion ? ` plus your ${$(a.cushion)} safety cushion` : ""}</li>`);
    lines.push(`<li>You'd have by then: <strong>${$(Math.max(0, r.have))}</strong>${r.gap > 0 ? ` (${$(r.gap)} short)` : ""}</li>`);
    if (r.home) {
      const h = r.home;
      lines.push(`<li>Cash to buy: ${$(h.price * h.down)} down (${pct(h.down * 100)}), ${$(h.price * a.rules.closing)} closing costs, ${$(a.rules.reserveMonths * h.monthly)} left in savings for the lender</li>`);
      lines.push(`<li>Monthly cost: <strong>${$(h.monthly)}</strong> (loan ${$(h.pi)}, tax ${$(h.tax)}, insurance ${$(h.ins)}${h.pmi ? `, mortgage insurance ${$(h.pmi)}` : ""}), ${pct(r.housingShare * 100)} of your pay before tax</li>`);
      lines.push(`<li>All debts with the home: ${pct(r.dti * 100)} of your pay. Most lenders stop near 43%.${r.payOk ? "" : ` <strong>Too high with your pay now.</strong>`}</li>`);
      lines.push(`<li>Highest price your pay supports: about ${$(Math.floor(r.maxPriceDti / 5000) * 5000)}. Comfortable (28%): about ${$(Math.floor(r.comfyPrice / 5000) * 5000)}. Your savings by then cover about ${$(Math.floor(r.maxPriceCash / 5000) * 5000)}.</li>`);
      if (!r.payOk) lines.push(`<li>Pay needed for this price: about ${$(Math.floor(r.incomeNeeded / 1000) * 1000)} a year</li>`);
      lines.push(`<li>Left to save each month after you move in: <strong>${$(r.afterLeft)}</strong>${a.rent ? "" : " (add your rent now above to make this exact)"}</li>`);
    }
    if (r.status === "short") {
      const fix = [];
      if (r.after && r.after.i !== r.i) fix.push(`Mostly short because of ${esc(r.after.name)} before it`);
      if (isFinite(r.extraPerMonth) && r.extraPerMonth > 0) fix.push(`save about ${$(r.extraPerMonth)} more a month`);
      fix.push(r.fitsAt ? `or move it to ${mn(r.fitsAt)}` : r.home && !r.payOk ? `on your pay now, this price doesn't fit at any date` : `it doesn't fit within 15 years at this pace`);
      lines.push(`<li class="rc-fix">${fix.join("; ")}</li>`);
    }
    return `<div class="card rc-goal"><h3>${esc(r.name)} <span class="pill ${cls}">${lab}</span></h3><ul class="small">${lines.join("")}</ul></div>`;
  }
  views.reality = () => {
    const M = MON(); if (!RC()) return `<h1>Reality check</h1><p>Loading…</p>`;
    const a = RC().analyze(M, today()), $ = RC().money, pct = RC().fmtPct, T = RC().GOAL_TYPES;
    const nb = (path, val, label, ph, extra = "") => `<label class="field">${label}<input type="number" inputmode="decimal" step="any" min="0" value="${esc(val ?? "")}" data-bind="${path}" data-rerender placeholder="${esc(ph || "")}"${extra}></label>`;
    const debts = M.debts.map((d, i) => `<tr><td><input type="text" value="${esc(d.name || "")}" data-bind="money.debts.${i}.name" data-rerender placeholder="e.g. Car loan" aria-label="Debt name"></td>
      <td><input type="number" step="any" min="0" value="${esc(d.balance || "")}" data-bind="money.debts.${i}.balance" data-rerender aria-label="Balance" style="width:7rem"></td>
      <td><input type="number" step="any" min="0" value="${esc(d.rate || "")}" data-bind="money.debts.${i}.rate" data-rerender aria-label="Interest rate" style="width:5rem"></td>
      <td><input type="number" step="any" min="0" value="${esc(d.payment || "")}" data-bind="money.debts.${i}.payment" data-rerender aria-label="Monthly payment" style="width:6rem"></td>
      <td class="small">${(() => { const x = a.debts.find((y) => y.i === i); return !x ? "" : !isFinite(x.months) ? `<span style="color:var(--rose)">Payment doesn't cover the interest</span>` : x.months ? `Paid off in ${x.months} months (${RC().monthName(new Date(today().getFullYear(), today().getMonth() + x.months, 1))}), ${$(x.interest)} interest` : ""; })()}</td>
      <td><button class="danger small" data-action="mDel" data-list="debts" data-i="${i}">Remove</button></td></tr>`).join("");
    const goals = M.goals.map((g, i) => `<div class="sheet rc-edit"><div class="row">
      <label class="field">Goal<select data-bind="money.goals.${i}.type" data-rerender>${Object.entries(T).map(([k, v]) => `<option value="${k}" ${g.type === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label class="field">Name<input type="text" value="${esc(g.name || "")}" data-bind="money.goals.${i}.name" data-rerender placeholder="${esc(T[g.type] || "Other")}"></label>
      <label class="field">By when<input type="date" value="${esc(g.date || "")}" data-bind="money.goals.${i}.date" data-rerender></label></div>
      <div class="row">${g.type === "home"
        ? nb(`money.goals.${i}.price`, g.price, "Home price ($)", "e.g. 250000") + nb(`money.goals.${i}.down`, g.down, "Down payment (%)", "5") + nb(`money.goals.${i}.rate`, g.rate, "Mortgage rate (%)", String(RC().RULES.rateDefault))
        : nb(`money.goals.${i}.cost`, g.cost, "Cost ($)", "e.g. 10000")}
      <div style="flex:0 0 auto"><button class="danger small" data-action="mDel" data-list="goals" data-i="${i}">Remove goal</button></div></div></div>`).join("");
    return `<h1>Reality check</h1><p class="lede">Tell it about your job, your money and your goals. It works out month by month what fits, what doesn't yet, and the smallest changes that would make it fit.</p>
    ${abRealityPanel()}
    <section class="sheet rc-verdict" aria-live="polite">${rcHeadline(a, M)}
      ${a.opts.length ? `<h2>Best options for your plan</h2><ol class="rc-opts">${a.opts.map((o) => `<li>${esc(o.text)}</li>`).join("")}</ol>` : ""}</section>
    ${a.results.length ? `<h2>Each goal</h2><div class="cards">${a.results.map((r) => rcGoalCard(r, a)).join("")}</div>` : ""}
    <h2>Your job and pay</h2><section class="sheet"><div class="row">
      <label class="field">Job<input type="text" value="${esc(M.job || "")}" data-bind="money.job" data-rerender placeholder="e.g. Data analyst"></label>
      ${nb("money.pay", M.pay, "Pay before tax ($)", "e.g. 55000")}
      <label class="field">Per<select data-bind="money.payPer" data-rerender>${[["year", "Year"], ["month", "Month"], ["hour", "Hour"]].map(([k, v]) => `<option value="${k}" ${M.payPer === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      ${M.payPer === "hour" ? nb("money.hours", M.hours, "Hours a week", "40") : ""}</div>
      <div class="row">${nb("money.takeHome", M.takeHome, "Take-home pay per month ($, optional)", a.gross ? `about ${Math.round(a.gross * RC().RULES.takeHomeShare)}` : "from your pay stub")}</div>
      ${a.gross ? `<p class="small muted">${$(a.gross)} a month before tax, ${$(a.take)} take-home${a.takeEntered ? "" : " (estimated at 76%; type your real take-home for a sharper check)"}.</p>` : ""}</section>
    <h2>Monthly costs and savings</h2><section class="sheet"><div class="row">
      ${nb("money.costs", M.costs, "Living costs per month ($)", "rent, food, car, phone, other")}
      ${nb("money.rent", M.rent, "…of which rent ($)", "used when you buy a home")}
      ${nb("money.saved", M.saved, "Saved now ($)", "e.g. 2000")}</div>
      ${a.ready ? `<p class="small muted">Left each month after costs and debt payments: <strong>${$(a.left)}</strong>${a.take ? ` (${pct(Math.max(0, a.left) / a.take * 100)} of take-home)` : ""}.</p>` : ""}</section>
    <h2>Debts</h2><div class="table-wrap sheet"><table><thead><tr><th>Debt</th><th>Balance ($)</th><th>Rate (%)</th><th>Payment / month ($)</th><th>What it means</th><th></th></tr></thead><tbody>${debts || `<tr><td colspan="6" class="muted">No debts added. Add loans, cards, tax payment plans or student loans.</td></tr>`}</tbody></table>
      <p><button class="ghost small" data-action="mAdd" data-list="debts">Add a debt</button></p></div>
    <h2>Goals</h2>${goals || `<p class="muted">No goals yet.</p>`}
    <p><button data-action="mAdd" data-list="goals">Add a goal</button></p>
    <details class="small muted rc-rules"><summary>How the check works</summary><p>Each month it adds what you have left after costs and debt payments to your savings. When a debt is paid off, that payment goes to savings too. After you buy a home, your rent is swapped for the home's monthly cost. Goals are paid in date order, and a safety cushion of ${a.rules.cushionMonths} months of costs and debt payments is kept aside first.</p>
      <p>Home estimates: ${pct(a.rules.closing * 100)} closing costs, property tax ${pct(a.rules.taxRate * 100)} and insurance ${pct(a.rules.insRate * 100)} of the price per year, mortgage insurance ${pct(a.rules.pmiRate * 100)} of the loan per year under 20% down, ${a.rules.reserveMonths} months of payments left in savings, 30-year loan. Lenders usually stop near 43% of pay for all debts; 28% for housing is comfortable. Taxes, insurance and rates vary by place and change over time, so check real quotes before you decide. This is a planning tool, not financial advice.</p></details>`;
  };

  views.plan = (id) => {
    if (id === "wedding") {
      const d = parse(S.family.weddingDate);
      const gifts = S.gifts.map((g, i) => `<tr><td><input type="text" value="${esc(g.guest)}" data-bind="gifts.${i}.guest" aria-label="Guest"></td><td><input type="text" value="${esc(g.gift)}" data-bind="gifts.${i}.gift" aria-label="Gift"></td><td><select data-bind="gifts.${i}.event" aria-label="Event">${["Wedding", "Shower", "Engagement party", "Baby shower", "Other"].map((e) => `<option ${g.event === e ? "selected" : ""}>${e}</option>`).join("")}</select></td><td><input type="date" value="${esc(g.sent)}" data-bind="gifts.${i}.sent" aria-label="Thank-you sent"></td><td><button class="danger small" data-action="del" data-list="gifts" data-i="${i}">Remove</button></td></tr>`).join("");
      return `<p><a href="#plans">All plans</a></p><h1>Wedding</h1><label class="field" style="max-width:16rem">Wedding date<input type="date" value="${esc(S.family.weddingDate)}" data-bind="family.weddingDate" data-rerender></label>
      ${d ? `<p class="lede">${fmt(d)}, ${rel(d)}.</p>` : `<p class="muted">Add a date to see every task with a due date.</p>`}${datedPlan("wed", WEDDING, d)}
      <h2>Gifts &amp; thank-you notes</h2><div class="table-wrap sheet"><table><thead><tr><th>Guest</th><th>Gift</th><th>Event</th><th>Thank-you sent</th><th></th></tr></thead><tbody>${gifts}</tbody></table><p><button class="ghost small" data-action="add" data-list="gifts">Add a gift</button></p></div>`;
    }
    if (id === "home") {
      const d = parse(S.family.closingDate); const cats = ["Kitchen", "Layout", "Light", "Yard", "Condition", "Neighborhood"];
      const rows = S.houses.map((h, i) => { const sc = cats.map((c) => +h[c] || 0).filter(Boolean); const avg = sc.length ? (sc.reduce((a, b) => a + b, 0) / sc.length).toFixed(1) : "–";
        return `<tr><td><input type="text" value="${esc(h.address)}" data-bind="houses.${i}.address" aria-label="Address"></td><td><input type="number" value="${esc(h.price)}" data-bind="houses.${i}.price" aria-label="Price" style="width:7.5rem"></td>${cats.map((c) => `<td><select data-bind="houses.${i}.${c}" data-rerender aria-label="${c}">${["", 1, 2, 3, 4, 5].map((n) => `<option ${String(h[c] ?? "") === String(n) ? "selected" : ""}>${n}</option>`).join("")}</select></td>`).join("")}<td><strong>${avg}</strong></td><td><input type="text" value="${esc(h.notes)}" data-bind="houses.${i}.notes" aria-label="Notes"></td><td><button class="danger small" data-action="del" data-list="houses" data-i="${i}">Remove</button></td></tr>`; }).join("");
      return `<p><a href="#plans">All plans</a></p><h1>Buying a home</h1><label class="field" style="max-width:16rem">Closing date (or target)<input type="date" value="${esc(S.family.closingDate)}" data-bind="family.closingDate" data-rerender></label>
      ${d ? `<p class="lede">Closing ${fmt(d)}, ${rel(d)}.</p>` : ""}${datedPlan("home", D.homeBuying, d)}${abHomePanel()}
      <div class="note">Before wiring money at closing, call the title company at a number you already know to confirm the wire instructions. Wire fraud is common.</div>
      <h2>House tour scorecard</h2><div class="table-wrap sheet"><table><thead><tr><th>Address</th><th>Price</th>${cats.map((c) => `<th>${c}</th>`).join("")}<th>Avg</th><th>Notes</th><th></th></tr></thead><tbody>${rows}</tbody></table><p><button class="ghost small" data-action="add" data-list="houses">Add a house</button></p></div>
      <h2>Helpful links</h2>${resList([{ title: "Buying a house: tools and resources", url: "https://www.consumerfinance.gov/owning-a-home/", by: "Consumer Financial Protection Bureau", type: "tool", note: "Loan Estimate explainer, closing checklist, rate tool" }, { title: "Washington State Housing Finance Commission: homebuyers", url: "https://www.wshfc.org/buyers/", by: "WSHFC", type: "program", note: "First-time buyer loans and down payment help in WA" }, { title: "AnnualCreditReport.com", url: "https://www.annualcreditreport.com/", by: "Official free credit reports", type: "tool" }, { title: "HUD-approved housing counselors", url: "https://www.hud.gov/findacounselor", by: "HUD", type: "tool", note: "Free or low-cost homebuyer counseling" }])}`;
    }
    if (id === "homecare") {
      const tasks = homeCareTasks(); const overdue = tasks.filter((x) => x.due < today()).length; const groups = [...new Set(tasks.map((x) => x.group))];
      return `<p><a href="#plans">All plans</a></p><h1>Home care</h1><p class="lede">${overdue ? `${overdue} task${overdue > 1 ? "s" : ""} overdue.` : "Everything is on schedule."} Mark a task done and its next date fills in.</p>
      ${groups.map((g) => `<section class="group"><div class="group-head"><h3>${g}</h3></div><div class="table-wrap"><table><tbody>${tasks.filter((x) => x.group === g).map((x) => `<tr><td>${esc(x.text)}</td><td class="muted" style="white-space:nowrap">${x.last ? "Last done " + fmtShort(x.last) : "Not done yet"}</td><td>${chip(x.due)}</td><td><button class="ghost small" data-action="hcDone" data-k="${esc(x.key)}">Done today</button></td></tr>`).join("")}</tbody></table></div></section>`).join("")}
      <h2>Your own home tasks</h2>${checks("hc:custom", [])}`;
    }
    const p = S.customPlans.find((x) => x.id === id);
    if (!p) return `<h1>Plan not found</h1><p><a href="#plans">Back to plans</a></p>`;
    const i = S.customPlans.indexOf(p);
    return `<p><a href="#plans">All plans</a></p><h1><input type="text" value="${esc(p.title)}" data-bind="customPlans.${i}.title" aria-label="Plan name" style="font:inherit;border:0;background:transparent;padding:0"></h1>
    <label class="field" style="max-width:16rem">Target date (optional)<input type="date" value="${esc(p.date || "")}" data-bind="customPlans.${i}.date" data-rerender></label>
    <div class="table-wrap sheet"><table><thead><tr><th style="width:2rem"></th><th>Task</th><th>Due</th><th></th></tr></thead><tbody>${(p.items || []).map((it, j) => `<tr><td><input type="checkbox" data-check="cp:${p.id}:${j}" ${S.checks[`cp:${p.id}:${j}`] ? "checked" : ""} aria-label="Done"></td><td><input type="text" value="${esc(it.text)}" data-bind="customPlans.${i}.items.${j}.text" aria-label="Task"></td><td><input type="date" value="${esc(it.due || "")}" data-bind="customPlans.${i}.items.${j}.due" data-rerender aria-label="Due"></td><td><button class="danger small" data-action="cpDel" data-i="${i}" data-j="${j}">Remove</button></td></tr>`).join("")}</tbody></table>
    <div class="addline"><input type="text" placeholder="Add a task" data-addcp="${i}" aria-label="New task"><button class="ghost small" data-action="cpAdd" data-i="${i}">Add</button></div></div>
    <p><button class="danger small" data-action="planDelete" data-i="${i}">Delete this plan</button></p>`;
  };

  // Due date field with a "just planning" option, so a date isn't needed
  function dueField(label, rr) {
    const f = S.family;
    if (f.babyPlanning) return `<div class="field due-field"><span>${esc(label)}</span><p class="planning-note">Just planning for now, no date needed. <button class="linklike" data-action="babyPlanning" data-on="0">Add a due date</button></p></div>`;
    return `<div class="field due-field"><label>${esc(label)}<input type="date" value="${esc(f.dueDate)}" data-bind="family.dueDate"${rr ? " data-rerender" : ""}></label><button class="linklike small no-print" data-action="babyPlanning" data-on="1">Just planning? Click here, no date needed</button></div>`;
  }
  // ---------- Pregnancy & birth ----------
  views.baby = () => {
    const P = C.pregnancy_plus; const due = parse(S.family.dueDate);
    const lmp = due ? addDays(due, -280) : null; const wk = lmp ? Math.floor(days(lmp, today()) / 7) : null;
    const T = tabs("baby", [["months", "Month by month"], ["plan", "Birth plan"], ["options", "Birth options"], ["timeline", "Visits & tests"], ["fourth", "Fourth trimester"], ["learn", "Books, videos & classes"]]);
    let top = `<div class="no-print" style="max-width:22rem">${dueField("Due date", true)}</div>`;
    if (S.family.babyPlanning) top += `<p class="lede">Planning ahead. Start with the <a href="#baby" data-action="tab" data-tab="baby" data-val="timeline">before-pregnancy steps</a>, read up month by month, and add a due date once you're expecting.</p>`;
    if (due && wk >= 0 && wk <= 42) top += `<p class="lede"><strong>Week ${wk}</strong>, ${wk < 14 ? "first" : wk < 28 ? "second" : "third"} trimester. Due ${fmt(due)}, ${rel(due)}.</p>`;
    let body = "";
    if (T.cur === "months") {
      if (!P || !P.months) body = soon("The month-by-month guide");
      else {
        const curMonth = wk != null && wk >= 0 ? (P.months.find((m) => { const [a, b] = String(m.weeks).split(/–|-/).map((x) => parseInt(x, 10)); return wk >= a && wk <= (b || a); }) || {}).month : null;
        const sel = S.ui.pmonth || curMonth || 1; const m = P.months.find((x) => x.month == sel) || P.months[0];
        body = `<div class="chips">${P.months.map((x) => `<button data-action="pmonth" data-m="${x.month}" style="${x.month == m.month ? "background:var(--evergreen);color:#fff;border-color:var(--evergreen)" : ""}">Month ${x.month}${x.month == curMonth ? " (now)" : ""}</button>`).join("")}</div>
        <h2>Month ${m.month}: ${esc(String(m.title || "").replace(/^Month\s*\d+\s*[:–-]\s*/i, ""))}</h2><p class="muted">Weeks ${esc(m.weeks)}</p>
        <div class="cols"><section class="sheet">${para("Your baby", m.baby)}${para("You", m.you)}${m.appointments && m.appointments.length ? `<h4>Appointments & tests</h4>${list(m.appointments)}` : ""}</section>
        <section>${[["todos", "To-do"], ["babyPrep", "Getting ready for baby"], ["shopping", "Shopping"], ["partner", "For your partner"]].filter(([k]) => m[k]).map(([k, label]) => { const key = `pm:${m.month}:${k}`; const [a, b] = countDone(key, m[k]); return `<h3>${label} <span class="muted small">${a}/${b}</span></h3>${checks(key, m[k])}`; }).join("")}</section></div>
        <h3>Read & watch this month</h3>${resList(m.resources)}`;
      }
    } else if (T.cur === "plan") {
      if (!P || !P.birthPlan) body = soon("The editable birth plan");
      else {
        const summary = S.ui.bpSummary;
        body = `<p class="no-print"><button class="ghost small" data-action="bpSummary">${summary ? "Edit birth plan" : "Show one-page summary to print"}</button></p>`;
        if (summary) {
          body += `<section class="sheet"><h2 style="margin-top:0">Birth plan${S.family.names ? ` · ${esc(S.family.names)}` : ""}</h2>${P.birthPlan.sections.map((sec) => { const rows = sec.fields.map((f) => { const v = S.birthPlan[f.id]; const txt = Array.isArray(v) ? v.join(", ") : v; return txt ? `<tr><th scope="row" style="width:40%;font-size:var(--step--1)">${esc(f.label)}</th><td>${esc(txt)}</td></tr>` : ""; }).join(""); return rows ? `<h3>${esc(sec.title)}</h3><table><tbody>${rows}</tbody></table>` : ""; }).join("") || `<p class="muted">Nothing filled in yet.</p>`}<p class="small muted">Preferences only. We understand plans may change for safety.</p></section>`;
        } else {
          body += P.birthPlan.sections.map((sec) => `<details class="more" open><summary>${esc(sec.title)}</summary><div class="body">${sec.fields.map((f) => {
            const v = S.birthPlan[f.id];
            let input;
            if (f.type === "text" || !f.options || !f.options.length) input = `<textarea data-bp="${esc(f.id)}" rows="2">${esc(v || "")}</textarea>`;
            else if (f.type === "multi") input = `<div class="opts">${f.options.map((o) => `<label><input type="checkbox" data-bpm="${esc(f.id)}" value="${esc(o)}" ${(v || []).includes(o) ? "checked" : ""}> ${esc(o)}</label>`).join("")}</div>`;
            else input = `<div class="opts">${f.options.map((o) => `<label><input type="radio" name="bp-${esc(f.id)}" data-bp="${esc(f.id)}" value="${esc(o)}" ${v === o ? "checked" : ""}> ${esc(o)}</label>`).join("")}</div>`;
            return `<div class="bp-field"><strong>${esc(f.label)}</strong>${f.info ? `<p class="info">${esc(f.info)}</p>` : ""}${input}</div>`;
          }).join("")}</div></details>`).join("");
        }
      }
    } else if (T.cur === "options") {
      body = P && P.birthOptions ? P.birthOptions.map((o) => `<details class="more"><summary>${esc(o.option)}<span class="sub">${esc((o.what || "").slice(0, 110))}${(o.what || "").length > 110 ? "…" : ""}</span></summary><div class="body">${para("What it is", o.what)}${para("What the evidence says", o.evidence)}${para("Safety", o.safety)}${para("Ask your provider", o.ask)}${resList(o.resources)}</div></details>`).join("") : soon("Birth options");
    } else if (T.cur === "timeline") {
      const rows = due ? D.pregnancy.map((r, i) => { const d = addDays(lmp, r.week * 7); const k = `preg:${i}`; return `<li><label><input type="checkbox" data-check="${k}" ${S.checks[k] ? "checked" : ""}><span><strong>${esc(r.when)}</strong> (${r.week < 0 ? "before pregnancy" : "around " + fmtShort(d)})<br>${esc(r.todo)}</span><span class="stamp">${S.checks[k] ? "Done" : ""}</span></label></li>`; }).join("") : "";
      const pre = !due ? D.pregnancy.map((r, i) => ({ r, i })).filter((x) => x.r.week < 0).map(({ r, i }) => { const k = `preg:${i}`; return `<li><label><input type="checkbox" data-check="${k}" ${S.checks[k] ? "checked" : ""}><span><strong>${esc(r.when)}</strong><br>${esc(r.todo)}</span><span class="stamp">${S.checks[k] ? "Done" : ""}</span></label></li>`; }).join("") : "";
      body = `${due ? `<ul class="checks">${rows}</ul>` : `${pre ? `<h2>Before pregnancy</h2><ul class="checks">${pre}</ul>` : ""}<p class="muted">${S.family.babyPlanning ? "Once you're expecting, add your due date and the rest of the visits and tests show up with dates." : "Add your due date to see dates."}</p>`}<div class="note" style="margin-top:1rem">Vaccine guidance in pregnancy differs between the CDC and ACOG as of 2026. Ask your OB or midwife.</div>
      <div class="cols" style="margin-top:2rem"><section class="callout"><h3>Call 911 or go to the ER</h3><p class="small">During pregnancy and up to a year after birth (CDC Hear Her):</p><ul class="small">${D.warningSigns.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></section>
      <section><h2 style="margin-top:0">Hospital bag</h2>${D.hospitalBag.map((g) => `<h3>${esc(g.title)}</h3>${checks(`bag:${g.title}`, g.items)}`).join("")}</section></div>`;
    } else if (T.cur === "fourth") {
      body = P && P.fourthTrimester ? P.fourthTrimester.map((b, i) => `<details class="more" ${i === 0 ? "open" : ""}><summary>Weeks ${esc(b.weeks)}</summary><div class="body"><div class="cols"><div>${para("You", b.you)}${para("Baby", b.baby)}</div><div><h4>To-do</h4>${checks(`4t:${b.weeks}`, b.todos)}</div></div>${b.warning ? `<div class="note">${esc(b.warning)}</div>` : ""}</div></details>`).join("") : soon("The fourth trimester guide");
    } else {
      body = P ? `<h2>Books</h2>${bookList(P.books)}<h2>Videos</h2>${resList(P.videos)}<h2>Classes</h2>${resList(P.classes)}` : soon("Books, videos and classes");
    }
    return `<h1>Pregnancy &amp; birth</h1>${top}${T.html}${body}`;
  };

  // ---------- Kids ----------
  // A child's own "account": what everyone's answers say about them, plus Help me decide
  function childLevels(kid) {
    const per = people().map((p) => { const c = quizCtx("child", { who: p.id, child: kid.id }); return c ? { p, c, n: QE().confidence(c.bank, c.st).n } : null; }).filter(Boolean);
    const have = per.filter((x) => x.n >= 5);
    if (!have.length) return { per, lv: null };
    // average each trait over the people whose answers actually measured it
    const sum = {}, cnt = {};
    have.forEach((x) => { const sc = QE().score(x.c.bank, x.c.st.a, x.c.st.order); x.c.bank.ids.forEach((id) => { if (sc.max[id] > 0) { sum[id] = (sum[id] || 0) + sc.lvl[id]; cnt[id] = (cnt[id] || 0) + 1; } }); });
    const lv = {}; Object.keys(sum).forEach((id) => (lv[id] = sum[id] / cnt[id]));
    return { per, have, lv };
  }
  function childAccount(kid) {
    const Q = C.quiz_child; if (!Q) return "";
    const { per, have, lv } = childLevels(kid), nm = kid.name || "your child", prof = Object.fromEntries(Q.profiles.map((p) => [p.id, p]));
    const takeBtns = per.filter((x) => x.p.id === meId()).map((x) => `<a class="btn-link${x.p.id === "p1" ? "" : " alt"}" href="#quizzes/child" data-action="takeChild" data-who="${x.p.id}" data-child="${kid.id}">${x.n ? "Continue" : "Answer"} as ${esc(personName(x.p.id))}${x.n ? ` (${x.n})` : ""}</a>`).join("");
    let who = `<p class="muted">Answer the child quiz about ${esc(nm)} to see their temperament and learning style here. Everyone who knows ${esc(nm)} can answer on their own account.</p>`;
    if (lv) {
      const groups = Q.groups || [];
      who = `<p class="small muted">Combined from ${have.map((x) => esc(personName(x.p.id))).join(", ")}. Kids show different sides to different people, and every view counts.</p>${groups.map((g) => { const items = Q.profiles.filter((p) => p.group === g.id && lv[p.id] != null).map((p) => ({ p, v: Math.round(lv[p.id]) })).sort((a, b) => b.v - a.v); return `<h4 class="bar-group">${esc(g.name)}</h4><ul class="bars">${items.map((x) => `<li><span class="bl">${esc(x.p.name)}</span><span class="bt"><span style="width:${x.v}%;background:var(--evergreen)"></span></span><span class="bp">${x.v}%</span></li>`).join("")}</ul>`; }).join("")}
        ${(() => { const t = Q.profiles.map((p) => ({ p, v: lv[p.id] || 0 })).filter((x) => x.v >= 55).sort((a, b) => b.v - a.v).slice(0, 3); return t.length ? t.map((x) => `<details class="more"><summary>${esc(x.p.name)}<span class="sub">${esc(x.p.tagline || "")}</span></summary><div class="body"><p>${esc(x.p.high || "")}</p>${x.p.tips ? `<h4>What helps</h4>${list(x.p.tips.slice(0, 5))}` : ""}${evid(x.p.evidence)}</div></details>`).join("") : ""; })()}`;
    }
    return `<h2>Who ${esc(nm)} is</h2><section class="sheet child-acct">${who}<p class="take-as no-print">${takeBtns}</p></section>${decideTool(kid, lv)}`;
  }
  function decideTool(kid, lv) {
    const DC = C.decisions; if (!DC || !DC.situations) return "";
    const nm = kid.name || "your child", sit = DC.situations.find((x) => x.id === S.ui.decideSit);
    const log = (S.decisions || []).map((d, i) => ({ d, i })).filter((x) => x.d.kid === kid.id);
    const sel = `<label class="field no-print" style="max-width:28rem">What's happening?<select data-uibind="decideSit" data-rerender><option value="">Pick a situation</option>${DC.situations.map((x) => `<option value="${x.id}" ${sit && sit.id === x.id ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select></label>`;
    let body = "";
    if (sit) {
      const like = (r) => Object.entries(r.traits || {}).reduce((t, [k, w]) => t + w * (((lv && lv[k] != null ? lv[k] : 50) - 50) / 50), 0);
      const rs = sit.reasons.map((r) => ({ r, s: lv ? like(r) : 0 })).sort((a, b) => b.s - a.s);
      body = `${sit.prompt ? `<p>${esc(sit.prompt)}</p>` : ""}${lv ? `<p class="small muted">Ordered by what fits ${esc(nm)}'s temperament results. It's a starting point, not an answer: ask ${esc(nm)} too.</p>` : `<p class="small muted">Answer the child quiz about ${esc(nm)} and these get ordered by what fits them.</p>`}
        ${rs.map(({ r, s }, k) => `<details class="more" ${k === 0 && lv ? "open" : ""}><summary>${esc(r.text)}<span class="sub">${lv ? (s >= 0.35 ? `<span class="chip ok">Likely for ${esc(nm)}</span>` : s <= -0.35 ? `<span class="chip">Less likely</span>` : `<span class="chip due">Possible</span>`) : ""}</span></summary><div class="body">
          ${r.signs ? `<h4>Signs</h4>${list(r.signs)}` : ""}<p>${esc(r.meaning || "")}</p>${r.tryThis ? `<h4>Try this</h4>${list(r.tryThis)}` : ""}${r.whenToGetHelp ? `<p class="small note">${esc(r.whenToGetHelp)}</p>` : ""}
          <p class="no-print"><button class="small" data-action="decideLog" data-kid="${kid.id}" data-sit="${sit.id}" data-reason="${r.id}">This is it: save to ${esc(nm)}'s notes</button></p></div></details>`).join("")}
        ${sit.askKid && sit.askKid.length ? `<h3>Ask ${esc(nm)}</h3><ul class="ask-kid">${sit.askKid.map((q) => `<li>${esc(q.q)}${q.pointsTo && q.pointsTo.length ? `<span class="small muted"> Points to: ${q.pointsTo.map((id) => esc((sit.reasons.find((r) => r.id === id) || {}).text || id)).join("; ")}</span>` : ""}</li>`).join("")}</ul>` : ""}
        ${evid(sit.evidence)}`;
    }
    const logHtml = log.length ? `<h3>What you've figured out about ${esc(nm)}</h3><ul class="plain decide-log">${log.map(({ d, i }) => { const st = DC.situations.find((x) => x.id === d.sit), r = st && st.reasons.find((x) => x.id === d.reason); return `<li><span><strong>${esc(st ? st.title : d.sit)}:</strong> ${esc(r ? r.text : d.reason)} <span class="small muted">${esc(d.date)}</span></span><input type="text" value="${esc(d.note || "")}" data-bind="decisions.${i}.note" placeholder="What you tried, what worked" aria-label="Note"><button class="danger small" data-action="del" data-list="decisions" data-i="${i}">Remove</button></li>`; }).join("")}</ul>` : "";
    return `<h2>Help me decide</h2><section class="sheet decide"><p class="small muted">${esc(DC.intro || `When ${nm} pushes back, find the why before you decide.`)}</p>${sel}${body}</section>${logHtml}
      ${DC.askTips ? `<details class="more"><summary>How to ask kids without leading them</summary><div class="body">${Array.isArray(DC.askTips) ? DC.askTips.map((t) => typeof t === "string" ? `<p>${esc(t)}</p>` : `<p><strong>${esc(t.ages || t.title || "")}</strong> ${esc(t.text || (t.tips || []).join(" "))}</p>`).join("") : `<p>${esc(DC.askTips)}</p>`}</div></details>` : ""}`;
  }
  views.kids = () => {
    const all = S.family.children;
    if (!all.length) return `<h1>Kids</h1><div class="empty"><p>Add a child in <a href="#setup">Our family</a>, or <button class="small" data-action="addKidAcct">+ Add a child</button></p></div>`;
    const cur = all.find((c) => c.id === S.ui.kid) || all.find((c) => c.dob) || all[0], ci = all.indexOf(cur);
    const kt = all.length > 1 ? `<div class="tabs" role="tablist">${all.map((c) => `<button role="tab" aria-selected="${c.id === cur.id}" data-action="kid" data-id="${c.id}">${esc(kidName(c, "Child"))}</button>`).join("")}<button role="tab" aria-selected="false" data-action="addKidAcct">+ Child</button></div>` : `<p class="no-print"><button class="ghost small" data-action="addKidAcct">+ Add another child</button></p>`;
    if (cur.planning) return `<h1>Just planning</h1>${kt}<div class="planning-box"><p>No child details are saved. This family is held under the code <strong class="plan-code">${esc(cur.code)}</strong>, so parents and caregivers can still join and take their quizzes.</p><p><a class="btn-link" href="#account/kid-${cur.id}">Add a child's name when you're ready</a></p></div><p class="small muted">Meanwhile: <a href="#baby">pregnancy and birth</a> · <a href="#parenting">parenting styles</a> · <a href="#quizzes">quizzes</a></p>`;
    if (!cur.dob) return `<h1>${esc(kidName(cur, "New child"))}</h1>${kt}<div class="row no-print" style="max-width:34rem"><label class="field">Name<input type="text" value="${esc(cur.name)}" data-bind="family.children.${ci}.name" data-rerender placeholder="Name or nickname"></label><label class="field">Birthday or due date<input type="date" value="${esc(cur.dob)}" data-bind="family.children.${ci}.dob" data-rerender></label></div><p class="small muted">Add a birthday to see milestones, checkups and chores for their age.</p>${childAccount(cur)}`;
    const kids = all;
    const dob = parse(cur.dob); const m = ageMonths(dob); const nv = nextVisit(dob); const g = gradeFor(dob);
    let ms = "";
    if (m < 66) {
      const L = D.milestones; let idx = L.findIndex((x) => x.months > m); if (idx === -1) idx = L.length;
      ms = `<div class="cols">${[L[idx - 1], L[idx]].filter(Boolean).map((cp) => {
        const when = addMonths(dob, cp.months);
        return `<section class="sheet"><h2 style="margin-top:0">${esc(cp.label)}</h2><p class="small muted">${when <= today() ? "Should be in place now" : "Coming up around " + fmt(when)}. Each is something at least 75% of children do by this age (CDC).</p>${Object.entries(cp.domains).map(([dn, items]) => `<h3>${esc(dn)}</h3>${checks(`ms:${cur.id}:${cp.months}:${dn}`, items, { doneWord: "Seen", noAdd: true })}`).join("")}</section>`;
      }).join("")}</div><div class="note" style="margin-top:1rem"><strong>Talk to your pediatrician if:</strong> ${D.actEarly.slice(0, 2).map(esc).join(" ")}</div>`;
    }
    const grade = g && g !== "done" && g !== "PreK" ? `<h2>${g === "K" ? "Kindergarten" : g + " grade"} skills</h2><div class="cols">${Object.keys(D.grades).map((s) => `<section class="sheet"><h3 style="margin-top:0">${s}</h3><p>${esc(gradeText(s, g)) || "See the full outline."}</p></section>`).join("")}</div><p class="small"><a href="#school" data-action="tab" data-tab="school" data-val="standards">See every subject's detailed standards for this grade</a></p>` : "";
    return `<h1>${esc(kidName(cur, "Child"))}</h1>${kt}<p class="lede">${m < 0 ? `Due ${fmt(dob)}.` : `${ageText(m)} old.`} ${nv ? `Next checkup: ${nv.label} visit around ${fmt(nv.date)}.` : ""}</p>
    ${childAccount(cur)}${ms}${grade}<h2>Chores for this age</h2>${checks(`chores:${cur.id}:${Math.floor(Math.max(m, 0) / 12)}`, choresFor(Math.max(m, 0)), { placeholder: "Add a chore" })}
    <h2>Notes &amp; firsts</h2><textarea rows="4" data-bind="notes.kid-${cur.id}" placeholder="First words, favorite things, questions for the doctor">${esc(S.notes["kid-" + cur.id] || "")}</textarea>
    <p class="small muted" style="margin-top:1rem">More: <a href="#health">feeding, screens and mental health</a> · <a href="#parenting">parenting styles</a> · <a href="#shopping">books and toys by age</a></p>`;
  };

  // ---------- Parenting style profile (30-question quiz + star chart) ----------
  const KIND_LABEL = { education: "Learning style", approach: "Parenting approach", culture: "Cultural style" };
  // ---------- Adaptive quizzes (engine: quiz-engine.js) ----------
  const QE = () => window.QuizEngine;
  // Registry. "key" is where answers are stored; the child quiz is stored per child.
  function quizDefs() {
    return [
      { id: "me", Q: C.quiz_me, blurb: "How you run, recharge and learn, so the planner can suggest lists and guides that fit you.", perPartner: true },
      { id: "style", Q: C.quiz, B: C.quiz_bank, title: "Your parenting style", short: "Montessori, Waldorf, classical, gentle, cultural styles and more: your blend.", blurb: "Your blend of Montessori, Waldorf, classical, gentle, cultural styles and more.", perPartner: true },
      { id: "child", Q: C.quiz_child, blurb: "How your child takes things in and works best, with matching teaching styles and activities.", perChild: true, perPartner: true },
    ].filter((d) => d.Q && d.Q.questions && d.Q.questions.length);
  }
  const _banks = {};
  // Partners: two people can each take the About-you and parenting-style quizzes
  // People: every caregiver (parents, step-parents, grandparents, aunts, nannies...) gets their own
  // account with their own quiz answers. Stored in S.family.partners as { id, name, role }.
  const ROLE_FALLBACK = [["coparent", "Parent (same home)"], ["otherHome", "Parent (another home)"], ["stepparent", "Step-parent"], ["grandparent", "Grandparent"], ["relative", "Aunt, uncle or relative"], ["caregiver", "Nanny or caregiver"], ["other", "Other"]];
  const roles = () => { const R = C.caregivers && C.caregivers.roles; return R && R.length ? R.map((r) => [r.id, r.label]) : ROLE_FALLBACK; };
  const roleInfo = (id) => ((C.caregivers && C.caregivers.roles) || []).find((r) => r.id === id) || null;
  const roleLabel = (id) => (roles().find((r) => r[0] === id) || [id, "Caregiver"])[1];
  function people() {
    const f = S.family;
    if (!Array.isArray(f.partners) || !f.partners.length) {
      const guess = (f.names || "").split(/\s*(?:&|\band\b|,|\+)\s*/i).map((x) => x.trim()).filter(Boolean);
      f.partners = [{ id: "p1", name: guess[0] || "" }];
      if (guess[1]) f.partners.push({ id: "p2", name: guess[1] });
    }
    if (f.solo) { f.partners = f.partners.slice(0, 1); delete f.solo; }
    // drop the old empty "Partner 2" placeholder if nobody ever used it
    const used = (id) => Object.keys(S.quizzes || {}).some((k) => k.endsWith(":" + id) && (S.quizzes[k].order || []).length);
    f.partners = f.partners.filter((p, i) => i === 0 || (p.name || "").trim() || used(p.id) || p.added);
    f.partners.forEach((p) => (p.role = p.role || "coparent"));
    return f.partners;
  }
  const partners = people;
  const isSolo = () => people().length < 2;
  const PARENT_ROLES = ["coparent", "otherHome", "stepparent"];
  const personName = (id) => { const ps = people(), i = Math.max(0, ps.findIndex((p) => p.id === id)), p = ps[i]; return ((p && p.name) || "").trim() || (PARENT_ROLES.includes(p.role) ? `Parent ${i + 1}` : `${roleLabel(p.role)} ${i + 1}`); };
  const meId = () => { const ids = people().map((p) => p.id); return ids.includes(S.ui.me) ? S.ui.me : ids[0]; };
  const me = () => people().find((p) => p.id === meId());
  // Greeting: just the signed-in account's first name ("Hi, Sarah")
  const autoHi = () => { const n = ((me() || {}).name || "").trim(); return n ? `Hi, ${n.split(/\s+/)[0]}` : "Your life, in order"; };
  // Family heading for combined views: "The Rivera Family" (from a family name, or the accounts' last names)
  function familyTitle() {
    const f = S.family; if ((f.familyTitle || "").trim()) return f.familyTitle.trim();
    const lasts = [...new Set([f.lastName, ...people().map((p) => p.lastName || ((p.name || "").trim().split(/\s+/).length > 1 ? p.name.trim().split(/\s+/).pop() : ""))].map((x) => (x || "").trim()).filter(Boolean))];
    if (f.lastName && f.lastName.trim()) return `The ${f.lastName.trim()} Family`;
    return lasts.length ? `The ${lasts.slice(0, 2).join(" & ")} Family` : "Your family";
  }
  const partnerName = personName;
  function peopleEditor(open) {
    const ps = people(), opts = (cur) => roles().map(([id, l]) => `<option value="${id}" ${cur === id ? "selected" : ""}>${esc(l)}</option>`).join("");
    const kids = S.family.children;
    return `<details class="more people-ed no-print" ${open ? "open" : ""}><summary>People in this planner<span class="sub">${ps.map((p) => esc(personName(p.id))).join(", ")}${kids.length ? ` · ${kids.length} ${kids.length === 1 ? "child" : "children"}` : ""}</span></summary><div class="body">
      <p class="small muted">Each person gets their own account: their own answers and results. Add a parent in another home, a step-parent, a grandparent, an aunt or a nanny, and name them however you like.</p>
      ${ps.map((p, i) => `<div class="person-row"><label class="field">Name<input type="text" value="${esc(p.name || "")}" data-bind="family.partners.${i}.name" data-rerender placeholder="${esc(personName(p.id))}"></label><label class="field">Role<select data-bind="family.partners.${i}.role" data-rerender>${opts(p.role)}</select></label>${i ? `<button class="danger small" data-action="personDel" data-id="${p.id}">Remove</button>` : `<span class="small muted" style="align-self:center">Main account</span>`}</div>`).join("")}
      <p class="add-people">${[["coparent", "Parent"], ["otherHome", "Parent in another home"], ["stepparent", "Step-parent"], ["grandparent", "Grandparent"], ["relative", "Aunt or uncle"], ["caregiver", "Nanny or caregiver"], ["other", "Someone else"]].map(([r, l]) => `<button class="ghost small" data-action="personAdd" data-role="${r}">+ ${l}</button>`).join("")}<button class="ghost small" data-action="addKidAcct">+ Child</button></p>
      ${kids.length ? `<p class="small">Children: ${kids.map((k) => `<a href="#kids" data-action="kid" data-id="${k.id}">${esc(kidName(k, "Unnamed child"))}</a>`).join(", ")}</p>` : ""}</div></details>`;
  }
  function quizCtx(id, opts = {}) {
    const d = quizDefs().find((x) => x.id === id); if (!d) return null;
    const bank = _banks[id] || (_banks[id] = QE().buildBank(d.Q, d.B));
    const ids = people().map((p) => p.id);
    let who = d.perPartner ? (opts.who || meId()) : null;
    if (who && !ids.includes(who)) who = meId();
    // The child quiz is saved per child. Once a child has a name, answer about that child, not
    // "a child (not saved to a name)": otherwise the same questions end up in two separate quizzes.
    const named = d.perChild ? S.family.children.filter((c) => (c.name || "").trim()) : [];
    let child = d.perChild ? (opts.child || S.ui.quizChild || "any") : null;
    if (d.perChild && named.length && !named.some((k) => k.id === child)) child = named[0].id;
    const key = [id, child, who].filter(Boolean).join(":");
    S.quizzes = S.quizzes || {};
    // Answers saved under "a child" fold into the only named child's quiz (answers already there win)
    if (d.perChild && named.length === 1 && child === named[0].id) {
      const anyKey = [id, "any", who].filter(Boolean).join(":"), A = S.quizzes[anyKey];
      if (A && A.order && A.order.length) {
        const T = S.quizzes[key] && S.quizzes[key].order ? S.quizzes[key] : QE().newState();
        const add = A.order.filter((q) => !(T.a[q] && T.a[q].length) && A.a[q] && A.a[q].length);
        add.forEach((q) => (T.a[q] = A.a[q]));
        T.order = add.concat(T.order.filter((q) => !add.includes(q)));
        T.skipped = [...new Set([...(T.skipped || []), ...(A.skipped || [])])].filter((q) => !T.a[q]);
        T.life = Object.assign({}, A.life || {}, T.life || {});
        delete T.lockedAt; delete T.replayed;
        S.quizzes[key] = T; delete S.quizzes[anyKey]; save();
      }
    }
    // one-time move of answers saved before partners existed → Partner 1
    if (who === "p1" && !S.quizzes[key]) {
      const oldKey = child ? `child:${child}` : id;
      const old = id === "style" ? S.styleQuiz || S.quizzes[oldKey] : S.quizzes[oldKey];
      if (old && (old.order || old.a) && oldKey !== key) { S.quizzes[key] = old; if (id === "style") S.styleQuiz = null; delete S.quizzes[oldKey]; }
    }
    let st = S.quizzes[key];
    if (!st || !st.order) st = S.quizzes[key] = QE().migrate(st && st.a && Object.keys(st.a).length ? st : null) || QE().newState();
    st.queue = st.queue || []; st.skipped = st.skipped || []; st.life = st.life || {};
    return { d, id, key, who, child, Q: d.Q, bank, st, traits: bank.mode === "traits", title: d.title || d.Q.title || "Quiz" };
  }
  function ctxFromEl(el) { const c = el.closest("[data-quiz]"); return c ? quizCtx(c.dataset.quiz, { who: c.dataset.who || undefined, child: c.dataset.child || undefined }) : null; }
  function whoPicker(d) {
    if (!d.perPartner || isSolo()) return `<p class="small no-print"><a href="#quizzes/together">Add another parent, a grandparent or a caregiver</a></p>`;
    return `<p class="small muted no-print">Answering as <strong>${esc(personName(meId()))}</strong>. Answers save as you go. To answer as someone else, switch accounts in the menu.</p>`;
  }
  function quizResult(ctx) {
    const sc = QE().score(ctx.bank, ctx.st.a, ctx.st.order);
    const ranked = ctx.Q.profiles.map((p) => ({ p, pct: ctx.traits ? sc.lvl[p.id] : sc.pct[p.id], aff: sc.aff[p.id] })).sort((a, b) => b.pct - a.pct || b.aff - a.aff);
    return { answered: sc.n, ranked, aff: sc.aff };
  }
  const SHORT = { montessori: "Montessori", waldorf: "Waldorf", classical: "Classical", charlotte: "Charlotte Mason", reggio: "Reggio", relaxed: "Relaxed", nature: "Nature & free-range", attachment: "Gentle", authoritative: "Warm & firm", european: "European", eastasian: "East Asian", southasian: "South Asian", latin: "Latin American", village: "Village" };
  const KIND_COLOR = { education: "var(--evergreen)", approach: "var(--marigold)", culture: "var(--rose)" };
  const GROUP_COLORS = ["var(--evergreen)", "var(--marigold)", "var(--rose)", "#3B4386", "#6B5B95"];
  function colorOf(ctx, p) {
    if (!ctx.traits) return KIND_COLOR[p.kind] || "var(--evergreen)";
    const gi = (ctx.Q.groups || []).findIndex((g) => g.id === p.group); return GROUP_COLORS[Math.max(0, gi) % GROUP_COLORS.length];
  }
  function starChart(ctx, R) {
    const P = ctx.Q.profiles, n = P.length, cx = 210, cy = 200, rad = 135;
    const top = ctx.traits ? 1 : Math.max(...Object.values(R.aff), 0.01);
    const pt = (i, r) => { const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)]; };
    const ring = (f) => P.map((_, i) => pt(i, rad * f).map((v) => v.toFixed(1)).join(",")).join(" ");
    const pctOf = Object.fromEntries(R.ranked.map((x) => [x.p.id, x.pct]));
    const rr = (p) => rad * Math.max(R.aff[p.id] / top, 0.04);
    const shape = P.map((p, i) => pt(i, rr(p)).map((v) => v.toFixed(1)).join(",")).join(" ");
    const labels = P.map((p, i) => {
      const [x, y] = pt(i, rad + 22); const anchor = Math.abs(x - cx) < 8 ? "middle" : x > cx ? "start" : "end";
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle"><tspan class="lab">${esc(p.short || SHORT[p.id] || p.name)}</tspan><tspan class="pc" x="${x.toFixed(1)}" dy="1.15em">${pctOf[p.id]}%</tspan></text>`;
    }).join("");
    const dots = P.map((p, i) => { const [x, y] = pt(i, rr(p)); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${colorOf(ctx, p)}"/>`; }).join("");
    const spokes = P.map((_, i) => { const [x, y] = pt(i, rad); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("");
    return `<svg class="star-chart" viewBox="-55 -5 530 415" role="img" aria-label="Star chart of your results">
      <g class="grid">${[0.25, 0.5, 0.75, 1].map((f) => `<polygon points="${ring(f)}"/>`).join("")}${spokes}</g>
      <polygon class="shape" points="${shape}"/>${dots}<g class="labels">${labels}</g></svg>`;
  }
  function blendSentence(R) {
    const t = R.ranked.filter((x) => x.pct > 0);
    if (!t.length) return "";
    const nm = (x) => `${x.p.name} (${x.pct}%)`;
    const main = t.filter((x) => x.pct >= 15);
    const lead = main.length ? main.slice(0, 3) : t.slice(0, 2);
    const touch = t.filter((x) => !lead.includes(x) && x.pct >= 6).slice(0, 2);
    const join = (a) => a.length < 2 ? a.map(nm).join("") : a.slice(0, -1).map(nm).join(", ") + " and " + nm(a[a.length - 1]);
    return `You lean most toward ${join(lead)}${touch.length ? `, with a touch of ${touch.map((x) => x.p.name).join(" and ")}` : ""}.`;
  }
  function traitSentence(R, who) {
    const hi = R.ranked.filter((x) => x.pct >= 60).slice(0, 4);
    const lead = hi.length ? hi : R.ranked.slice(0, 2);
    return `Strongest for ${who || "you"}: ${lead.map((x) => `${x.p.name} (${x.pct}%)`).join(", ")}.`;
  }
  const levelWord = (v) => (v >= 75 ? "Strong" : v >= 55 ? "Clear" : v >= 35 ? "Some" : "Low");
  function recLinks(recs) {
    return recs && recs.length ? `<ul class="recs">${recs.map((r) => `<li><a href="${esc(r.route)}" ${r.tab ? `data-action="tab" data-tab="${esc(r.tab[0])}" data-val="${esc(r.tab[1])}"` : ""}>${esc(r.label)}</a>${r.why ? `<span class="n">${esc(r.why)}</span>` : ""}</li>`).join("")}</ul>` : "";
  }
  function traitCard(ctx, x, open) {
    const p = x.p;
    return `<details class="more profile" ${open ? "open" : ""}><summary><span><span class="pct-badge" style="--c:${colorOf(ctx, p)}">${x.pct}%</span> ${esc(p.name)}</span><span class="sub">${esc(levelWord(x.pct))} · ${esc(p.tagline || "")}</span></summary><div class="body">
      <p>${esc(p.high || p.meaning || "")}</p>
      ${p.looksLike ? `<h4>What it can look like</h4>${list(p.looksLike)}` : ""}
      ${p.recommends && p.recommends.length ? `<section class="fit"><h4 style="margin-top:0">Made for you in this planner</h4>${recLinks(p.recommends)}</section>` : ""}
      ${p.tips ? `<h4>Tips that fit</h4>${list(p.tips)}` : ""}
      ${p.watchOuts ? `<h4>Watch-outs</h4>${list(p.watchOuts)}` : ""}
      ${p.seeAPro ? `<div class="note" style="margin:1rem 0"><strong>When to get support:</strong> ${esc(p.seeAPro)}</div>` : ""}
      ${p.evidence && p.evidence.length ? `<h4>What the research says</h4><ul class="evidence-list">${p.evidence.map((e) => `<li>${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title)}${e.note ? `<span class="small muted"> ${esc(e.note)}</span>` : ""}</li>`).join("")}</ul>` : ""}
      ${p.resources && p.resources.length ? `<h4>Articles, videos and sites</h4>${resList(p.resources)}` : ""}${p.books && p.books.length ? `<h4>Books</h4>${bookList(p.books)}` : ""}
    </div></details>`;
  }
  function profileCard(ctx, x, open) {
    if (ctx.traits) return traitCard(ctx, x, open);
    const Q = ctx.Q, p = x.p, tags = Object.values(ctx.st.life).filter((v) => typeof v === "string");
    const F = p.fitYourLife || {};
    const TAGNAME = { working: "When you work full time", budget: "On a tight budget", smallSpace: "In a small home", severalKids: "With several kids", homeschool: "If you homeschool" };
    const fit = `${list(F.general)}${tags.filter((t) => F[t] && F[t].length).map((t) => `<h4>${esc(TAGNAME[t] || t)}</h4>${list(F[t])}`).join("")}`;
    const others = Object.keys(TAGNAME).filter((t) => !tags.includes(t) && F[t] && F[t].length);
    const pairs = (p.pairsWellWith || []).map((id) => Q.profiles.find((o) => o.id === id)).filter(Boolean);
    const regionLink = p.kind === "culture" ? `<p class="small"><a href="#parenting" data-action="tab" data-tab="parenting" data-val="world">See what this looks like region by region</a></p>` : "";
    return `<details class="more profile" ${open ? "open" : ""}><summary><span><span class="pct-badge" style="--c:${KIND_COLOR[p.kind]}">${x.pct}%</span> ${esc(p.name)}</span><span class="sub">${esc(KIND_LABEL[p.kind] || "")} · ${esc(p.tagline || "")}</span></summary><div class="body">
      <p>${esc(p.meaning || "")}</p>
      ${p.looksLike ? `<h4>What it looks like at home</h4>${list(p.looksLike)}` : ""}
      <section class="fit"><h4 style="margin-top:0">Make it fit your life</h4>${fit}${others.length ? `<details class="tiny"><summary>More tips: ${others.map((t) => esc(TAGNAME[t].toLowerCase())).join(", ")}</summary>${others.map((t) => `<h4>${esc(TAGNAME[t])}</h4>${list(F[t])}`).join("")}</details>` : ""}</section>
      ${p.watchOuts ? `<h4>Watch-outs</h4>${list(p.watchOuts)}` : ""}
      ${pairs.length ? `<p class="small"><strong>Pairs well with:</strong> ${pairs.map((o) => esc(o.name)).join(", ")}</p>` : ""}
      ${p.relatedStyles && p.relatedStyles.length ? `<p class="small"><strong>Read more on the Styles tab:</strong> ${p.relatedStyles.map(esc).join(", ")}</p>` : ""}${regionLink}
      ${p.resources && p.resources.length ? `<h4>Articles, videos and sites</h4>${resList(p.resources)}` : ""}${p.books && p.books.length ? `<h4>Books</h4>${bookList(p.books)}` : ""}
    </div></details>`;
  }
  // Short status for lists and the home page
  function quizStatus(ctx) {
    const c = QE().confidence(ctx.bank, ctx.st), R = quizResult(ctx);
    return { conf: c, R, started: c.n > 0, top: R.ranked.filter((x) => x.pct > 0).slice(0, 3) };
  }
  function quizView(ctx) {
    const E = QE(), { bank, st, Q } = ctx, LQ = Q.lifeQuestions || [];
    const wrap = (html) => `<div class="quiz-wrap" data-quiz="${esc(ctx.id)}"${ctx.who ? ` data-who="${esc(ctx.who)}"` : ""}${ctx.child ? ` data-child="${esc(ctx.child)}"` : ""}>${html}</div>`;
    const R = quizResult(ctx), conf = E.confidence(bank, st);
    const kid = ctx.d.perChild ? S.family.children.find((c) => c.id === ctx.child) : null;
    const who = ctx.d.perChild ? (kid && kid.name) || "your child" : ctx.d.perPartner && !isSolo() ? partnerName(ctx.who) : "";
    const peek = S.ui.peek === ctx.key;
    const nx = peek ? null : E.next(bank, st);
    const lifeLeft = LQ.filter((lq) => st.life[lq.id + "#"] == null && !(st.lifeSkip || []).includes(lq.id));
    if (!peek && !nx && lifeLeft.length) {
      const lq = lifeLeft[0], k = LQ.indexOf(lq);
      return wrap(`<div class="qcard sheet"><p class="qmeta small"><span>Almost done · about your life · ${k + 1} of ${LQ.length}</span><span>${conf.locked ? "Result locked in" : `How sure: ${conf.conf}%`}</span></p>
        <div class="progress conf" style="max-width:none;margin:.3rem 0 1rem"><span style="width:${conf.conf}%"></span></div>
        <h2 class="qtext">${esc(lq.question)}</h2><p class="small muted" style="margin-top:-.4rem">Not scored. This picks which tips you see.</p>
        <div class="qopts">${lq.options.map((o, oi) => `<button class="qopt" data-action="sqLife" data-id="${esc(lq.id)}" data-o="${oi}">${esc(o.text)}</button>`).join("")}</div>
        <p class="qnav"><button class="ghost small" data-action="sqLifeSkip" data-id="${esc(lq.id)}">Skip</button> <button class="small" data-action="sqResults">See my results</button></p></div>`);
    }
    if (peek || !nx) {
      if (!R.answered) { S.ui.peek = null; return wrap(`<div class="empty"><p>Answer a few questions to see your results.</p><p><button data-action="sqResume">Start</button></p></div>`); }
      const shown = ctx.traits ? R.ranked.filter((x) => x.pct >= 55).slice(0, 5) : R.ranked.filter((x) => x.pct >= 10).slice(0, 4);
      const lead = shown.length ? shown : R.ranked.slice(0, 3);
      const mixed = (conf.unsure || []).slice(0, 2).map((id) => (bank.profiles.find((p) => p.id === id) || {}).name).filter(Boolean);
      const mixedTxt = mixed.length ? ` It's still working out ${mixed.map(esc).join(" and ")}${mixed.length === 2 ? ", so the next questions are about those two" : ""}.` : "";
      const sure = conf.locked
        ? `<p class="lockline"><strong>Locked in after ${conf.n} questions.</strong> ${ctx.traits ? "Every part of your result is settled: in each group the quiz knows what leads, or that it's a real tie." : "Your results stopped changing over your last answers."}</p>`
        : !E.next(bank, st) ? `<p class="lockline">You've answered every question we have, and your answers ${mixed.length ? `about ${mixed.map(esc).join(" and ")} ` : ""}went both ways, so they're shown side by side. That's ${conf.conf}% sure.</p>`
        : `<p class="lockline">We're <strong>${conf.conf}% sure</strong> after ${conf.n} questions. Keep going: the quiz keeps asking until it's sure.${mixedTxt}</p>`;
      const tied = E.ties ? E.ties(E.score(bank, st.a, st.order), bank).map((id) => bank.profiles.find((p) => p.id === id)).filter((p) => p && (!ctx.traits || (R.ranked.find((x) => x.p.id === p.id) || {}).pct >= 55)) : [];
      const tieLine = tied.length >= 2 ? `<p class="lockline tie"><strong>${tied.length === 2 ? "A tie" : `A ${tied.length}-way tie`}:</strong> you're equally ${tied.map((p) => esc(p.name)).join(tied.length === 2 ? " and " : ", ").replace(/, ([^,]*)$/, ", and $1")}. That's a real result, not a gap in the quiz: ${conf.locked ? "it stayed that way across your last answers." : "keep going to confirm it."}</p>` : "";
      const groups = ctx.traits && Q.groups && Q.groups.length ? Q.groups : [{ id: null, name: "" }];
      const bars = groups.map((g) => { const items = R.ranked.filter((x) => !g.id || x.p.group === g.id); return items.length ? `${g.name ? `<h4 class="bar-group">${esc(g.name)}</h4>` : ""}<ul class="bars">${items.map((x) => `<li><span class="bl">${esc(x.p.name)}</span><span class="bt"><span style="width:${ctx.traits ? x.pct : (x.pct / Math.max(R.ranked[0].pct, 1)) * 100}%;background:${colorOf(ctx, x.p)}"></span></span><span class="bp">${x.pct}%</span></li>`).join("")}</ul>` : ""; }).join("");
      const legend = ctx.traits ? "" : `<p class="legend small">${Object.entries(KIND_LABEL).map(([k, l]) => `<span><span class="sw" style="background:${KIND_COLOR[k]}"></span>${l}</span>`).join("")}</p>`;
      const rn = Q.researchNote ? `<p class="small muted" style="margin-top:1rem">${esc(Q.researchNote.text || "")}${Q.researchNote.source && Q.researchNote.source.url ? ` <a href="${esc(Q.researchNote.source.url)}" target="_blank" rel="noopener">${esc(Q.researchNote.source.title || "Source")}</a>` : ""}</p>` : "";
      const back = peek && E.next(bank, st) ? `<div class="peek-bar no-print"><span>Results so far, after ${conf.n} questions${conf.locked ? "" : ` (${conf.conf}% sure)`}.</span><button data-action="sqResume">Back to the quiz</button></div>` : "";
      return wrap(`${back}${Q.disclaimer ? `<p class="note" style="margin-bottom:1rem">${esc(Q.disclaimer)}</p>` : ""}<section class="sheet result">
        <div class="result-grid"><div>${starChart(ctx, R)}</div>
        <div><h2 style="margin-top:0">${ctx.traits ? (who ? `${esc(who[0].toUpperCase() + who.slice(1))}'s results` : "Your results") : (who ? `${esc(who)}'s parenting style blend` : "Your parenting style blend")}</h2><p class="lede" style="margin-bottom:.8rem">${esc(ctx.traits ? traitSentence(R, who) : blendSentence(R))}</p>
          ${bars}${legend}
          ${sure}${tieLine}${rn}<p class="small muted">${ctx.traits ? "Each bar is its own scale: you can be high on several at once. This is a mirror, not a diagnosis or a label." : "This is a mirror, not a label: most families blend several styles and change as kids grow."}</p>
          <p class="no-print">${ctx.id === "style" ? `<button class="small" data-action="sqSaveBlend">Save to our family's approach</button> ` : ""}<button class="ghost small" data-action="sqResume">${conf.locked ? "Ask me more questions" : "Keep going"}</button> <button class="danger small" data-action="sqReset">Start over</button></p></div></div></section>
        ${insightsBlock(ctx)}
        <h2>${ctx.traits ? "What stands out" : "What your top styles mean"}</h2>${lead.map((x, i) => profileCard(ctx, x, i === 0)).join("")}
        <h2>${ctx.traits ? "Everything else" : "The rest of your blend"}</h2>${R.ranked.filter((x) => !lead.includes(x)).map((x) => profileCard(ctx, x, false)).join("")}`);
    }
    const q = bank.byId[nx.id];
    const sel = S.ui.sqSel && S.ui.sqSel.key === ctx.key && S.ui.sqSel.id === q.id ? S.ui.sqSel.picks : [];
    return wrap(`${conf.n === 0 && Q.intro ? `<p class="muted">${esc(Q.intro)} It keeps asking until it's sure. When it's unsure about something, the next questions aim at exactly that. Most people finish in about ${ctx.traits ? "25 to 45" : "50 to 70"} questions, and about half are quick yes/no or pick-one. Being equally two or three things counts as a result. You can stop and see results any time after 10.</p>${Q.disclaimer ? `<p class="small muted">${esc(Q.disclaimer)}</p>` : ""}` : ""}
      <div class="qcard sheet${nx.kind === "fork" || nx.kind === "why" ? " fork" : ""}">
        <p class="qmeta small"><span>Question ${conf.n + 1}${nx.kind === "fork" ? ` · <strong>Follow-up</strong>` : nx.kind === "why" ? ` · <strong>Why?</strong>` : ""}${q.topic && nx.kind !== "why" ? ` · ${esc(q.topic)}` : ""}</span><span>How sure: ${conf.conf}%</span></p>
        <div class="progress conf" style="max-width:none;margin:.3rem 0 1rem" title="How settled your result is"><span style="width:${conf.conf}%"></span></div>
        ${nx.kind === "fork" ? `<p class="fork-note small">You picked more than one last time. This follow-up helps tell those apart.</p>` : nx.kind === "why" ? `<p class="fork-note small">About your last answer. There's no wrong reason: this helps us find what works for you.</p>` : ""}
        <h2 class="qtext">${esc(q.question)}</h2>
        <p class="small muted" style="margin-top:-.4rem">${nx.kind === "why" ? (q.type === "single" ? "Pick the main reason." : `Pick the main reason. More than one? Pick up to ${E.MAX_PICKS}.`) : q.type === "yesno" ? "Yes or no: go with your gut." : q.type === "single" ? "Pick one: what you'd really do." : `Pick the one that fits best. Torn? Pick up to ${E.MAX_PICKS}.`}</p>
        <div class="qopts${q.type === "yesno" ? " yn" : ""}" role="group" aria-label="${esc(q.question)}">${q.options.map((o, oi) => { const k = sel.indexOf(oi); return `<button class="qopt" aria-pressed="${k >= 0}" data-action="sqToggle" data-id="${q.id}" data-o="${oi}">${k >= 0 && sel.length > 1 ? `<span class="pick-n">${k + 1}</span>` : ""}${esc(o.text)}</button>`; }).join("")}</div>
        <p class="qnav"><button class="ghost small" data-action="sqBack" ${conf.n === 0 && !sel.length ? "disabled" : ""}>Back</button>
        <button class="ghost small" data-action="sqSkip" data-id="${q.id}">Skip</button>
        <button class="small" data-action="sqNext" data-id="${q.id}" ${sel.length ? "" : "disabled"}>Next</button>
        ${conf.n >= 10 ? `<button class="ghost small" data-action="sqResults">See my results so far</button>` : ""}</p>
      </div>`);
  }
  function insightsBlock(ctx) {
    const E = QE(); if (!E.insights) return "";
    const list_ = E.insights(ctx.bank, ctx.st); if (!list_.length) return "";
    return `<section class="sheet works"><h2 style="margin-top:0">What works for you as a parent</h2><p class="small muted">From the reasons behind your answers. Use these to shape whichever style you lean toward so it fits you, not just your kids.</p>${list_.map((x) => `<div class="pair-card"><p class="pair-head">${esc(x.title)}</p><p>${esc(x.text)}</p>${x.tips && x.tips.length ? list(x.tips) : ""}${x.basis ? `<p class="small muted evidence"><strong>Research:</strong> ${esc(x.basis.note || "")}${x.basis.source && x.basis.source.url ? ` <a href="${esc(x.basis.source.url)}" target="_blank" rel="noopener">${esc(x.basis.source.title || "Source")}</a>` : ""}</p>` : ""}</div>`).join("")}</section>`;
  }
  function styleQuizView() { const ctx = quizCtx("style"); return whoPicker(ctx.d) + quizView(ctx); }

  // ---------- Together: compare Partner 1 and Partner 2 ----------
  const P1C = "var(--evergreen)", P2C = "var(--marigold)";
  function dualStar(ctx, Ra, Rb) {
    const P = ctx.Q.profiles, n = P.length, cx = 210, cy = 200, rad = 135;
    const top = ctx.traits ? 1 : Math.max(...Object.values(Ra.aff), ...Object.values(Rb.aff), 0.01);
    const pt = (i, r) => { const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)]; };
    const ring = (f) => P.map((_, i) => pt(i, rad * f).map((v) => v.toFixed(1)).join(",")).join(" ");
    const poly = (R) => P.map((p, i) => pt(i, rad * Math.max(R.aff[p.id] / top, 0.04)).map((v) => v.toFixed(1)).join(",")).join(" ");
    const labels = P.map((p, i) => { const [x, y] = pt(i, rad + 20); const anchor = Math.abs(x - cx) < 8 ? "middle" : x > cx ? "start" : "end"; return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle"><tspan class="lab">${esc(p.short || SHORT[p.id] || p.name)}</tspan></text>`; }).join("");
    const spokes = P.map((_, i) => { const [x, y] = pt(i, rad); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("");
    return `<svg class="star-chart dual" viewBox="-55 -5 530 415" role="img" aria-label="Both partners' results on one chart">
      <g class="grid">${[0.25, 0.5, 0.75, 1].map((f) => `<polygon points="${ring(f)}"/>`).join("")}${spokes}</g>
      <polygon class="shape p1" points="${poly(Ra)}"/><polygon class="shape p2" points="${poly(Rb)}"/><g class="labels">${labels}</g></svg>`;
  }
  const FIT = { great: ["Natural teammates", "ok"], good: ["Good fit", "ok"], stretch: ["A stretch", "due"], clash: ["Real clash", "late"] };
  function pairNote(PD, a, b) { return (PD.stylePairs || []).find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)); }
  function stylePcts(who) { const c = quizCtx("style", { who }), R = quizResult(c); return { ctx: c, R, n: QE().confidence(c.bank, c.st).n, pct: Object.fromEntries(R.ranked.map((x) => [x.p.id, x.pct])) }; }
  function dimPos(pp) { const PD = C.partners || {}; if (!PD.dimensions || !PD.styleDims) return null; return Object.fromEntries(PD.dimensions.map((d) => { let t = 0, w = 0; Object.entries(pp).forEach(([k, v]) => { const sd = PD.styleDims[k]; if (sd && sd[d.id] != null) { t += v * sd[d.id]; w += v; } }); return [d.id, w ? t / w : 3]; })); }
  const overlapOf = (pa, pb) => Object.keys(pa).reduce((t, k) => t + Math.min(pa[k], pb[k] || 0), 0);
  function overlapHead(overlap) {
    return overlap >= 70 ? ["Very aligned", "You two mostly want the same things for your kids. Your job is protecting that, not negotiating it."]
      : overlap >= 50 ? ["Mostly aligned, with real differences", "Lots of shared ground, plus a few areas where you'll need a plan before the moment arrives."]
      : overlap >= 30 ? ["Different approaches", "Honestly? Your styles pull in different directions in places. Very workable, but talk it through now, not mid-tantrum."]
      : ["Ooh, these styles don't match", "Being honest: your instincts point in opposite directions on a lot. That's not a dealbreaker. It just means agreeing on a few non-negotiables matters a lot for you two."];
  }
  function compareStyles(wa, wb) {
    const n1 = personName(wa), n2 = personName(wb);
    const a = quizCtx("style", { who: wa }), b = quizCtx("style", { who: wb }), Ra = quizResult(a), Rb = quizResult(b), PD = C.partners || {};
    const pa = Object.fromEntries(Ra.ranked.map((x) => [x.p.id, x.pct])), pb = Object.fromEntries(Rb.ranked.map((x) => [x.p.id, x.pct]));
    const overlap = overlapOf(pa, pb), head = overlapHead(overlap);
    const bars = Ra.ranked.filter((x) => x.pct >= 3 || (pb[x.p.id] || 0) >= 3).concat(Rb.ranked.filter((x) => (pb[x.p.id] || 0) >= 3 && pa[x.p.id] < 3)).filter((x, i, arr) => arr.findIndex((y) => y.p.id === x.p.id) === i)
      .sort((x, y) => (pa[y.p.id] + pb[y.p.id]) - (pa[x.p.id] + pb[x.p.id]));
    const mx = Math.max(...Object.values(pa), ...Object.values(pb), 1);
    // dimensions
    let dimsHtml = "", talk = "", shared = [];
    if (PD.dimensions && PD.styleDims) {
      const pos = (pp) => Object.fromEntries(PD.dimensions.map((d) => { let t = 0, w = 0; Object.entries(pp).forEach(([k, v]) => { const sd = PD.styleDims[k]; if (sd && sd[d.id] != null) { t += v * sd[d.id]; w += v; } }); return [d.id, w ? t / w : 3]; }));
      const A = pos(pa), B = pos(pb);
      const rows = PD.dimensions.map((d) => ({ d, a: A[d.id], b: B[d.id], gap: Math.abs(A[d.id] - B[d.id]) })).sort((x, y) => y.gap - x.gap);
      const X = (v) => ((v - 1) / 4) * 100;
      dimsHtml = `<div class="dims">${rows.map((r) => `<div class="dim"><div class="dim-h"><strong>${esc(r.d.name)}</strong><span class="chip ${r.gap >= 1.2 ? "late" : r.gap >= 0.6 ? "due" : "ok"}">${r.gap >= 1.2 ? "Big gap" : r.gap >= 0.6 ? "Some gap" : "Shared ground"}</span></div>
        <div class="dim-track"><span class="dot p1" style="left:${X(r.a)}%" title="${esc(n1)}"></span><span class="dot p2" style="left:${X(r.b)}%" title="${esc(n2)}"></span></div>
        <div class="dim-ends small muted"><span>${esc(r.d.low)}</span><span>${esc(r.d.high)}</span></div></div>`).join("")}</div>`;
      talk = rows.filter((r) => r.gap >= 0.6).map((r) => { const lean = (v) => (v > 3 ? r.d.high : r.d.low).toLowerCase(); return `<details class="more" ${r.gap >= 1.2 ? "open" : ""}><summary>${esc(r.d.name)}<span class="sub">${esc(n1)} leans ${esc(lean(r.a))}; ${esc(n2)} leans ${esc(lean(r.b))}</span></summary><div class="body"><p>${esc(r.d.why || "")}</p><div class="cols"><div><h4>Talk about</h4>${list(r.d.talkAbout)}</div><div><h4>Middle ground</h4>${list(r.d.middleGround)}</div></div></div></details>`; }).join("");
      shared = rows.filter((r) => r.gap < 0.6).map((r) => r.d.name);
    }
    // style pair notes: top 2 of each
    const ta = Ra.ranked.slice(0, 2).map((x) => x.p), tb = Rb.ranked.slice(0, 2).map((x) => x.p), seen = new Set();
    const pairs = [];
    ta.forEach((x) => tb.forEach((y) => { const k = [x.id, y.id].sort().join("|"); if (seen.has(k)) return; seen.add(k); const note = pairNote(PD, x.id, y.id); if (note) pairs.push({ x, y, note }); }));
    return `<section class="sheet result"><div class="result-grid"><div>${dualStar(a, Ra, Rb)}<p class="legend small" style="justify-content:center"><span><span class="sw" style="background:${P1C}"></span>${esc(n1)}</span><span><span class="sw" style="background:${P2C}"></span>${esc(n2)}</span></p></div>
      <div><h2 style="margin-top:0">${esc(head[0])}</h2><p class="lede" style="margin-bottom:.6rem">${esc(head[1])}</p><p class="big-number" style="margin:.2rem 0">${Math.round(overlap)}%</p><p class="small muted" style="margin-top:0">of your blends overlap</p>
        <ul class="bars duo">${bars.map((x) => `<li><span class="bl">${esc(x.p.name)}</span><span class="bt2"><span class="bt"><span style="width:${(pa[x.p.id] / mx) * 100}%;background:${P1C}"></span></span><span class="bt"><span style="width:${((pb[x.p.id] || 0) / mx) * 100}%;background:${P2C}"></span></span></span><span class="bp">${pa[x.p.id]}% · ${pb[x.p.id] || 0}%</span></li>`).join("")}</ul></div></div></section>
      ${pairs.length ? `<h3>Your top styles, side by side</h3>${pairs.map(({ x, y, note }) => `<div class="pair-card"><p class="pair-h"><span class="chip ${(FIT[note.fit] || FIT.good)[1]}">${(FIT[note.fit] || FIT.good)[0]}</span> <strong>${esc(n1)}: ${esc(x.name)}</strong> + <strong>${esc(n2)}: ${esc(y.name)}</strong></p><p class="pair-head">${esc(note.headline || "")}</p><p>${esc(note.why || "")}</p><p class="small"><strong>Try this:</strong> ${esc(note.tryThis || "")}</p></div>`).join("")}` : ""}
      ${dimsHtml ? `<h3>Where you stand</h3><p class="small muted">Dots show where each of your blends lands on the issues couples most often disagree about.</p>${dimsHtml}` : ""}
      ${shared.length ? `<h3>Shared ground</h3><p>You're already close on <strong>${shared.map(esc).join(", ")}</strong>. Lean on these when the rest feels hard.</p>` : ""}
      ${talk ? `<h3>Talk about these before they come up</h3>${talk}` : ""}`;
  }
  function compareMe(wa, wb) {
    const n1 = personName(wa), n2 = personName(wb);
    const a = quizCtx("me", { who: wa }), b = quizCtx("me", { who: wb }), Ra = quizResult(a), Rb = quizResult(b), PD = C.partners || {};
    const la = Object.fromEntries(Ra.ranked.map((x) => [x.p.id, x.pct])), lb = Object.fromEntries(Rb.ranked.map((x) => [x.p.id, x.pct]));
    const HI = 55, LO = 35, prof = Object.fromEntries(a.Q.profiles.map((p) => [p.id, p]));
    const notes = [];
    a.Q.profiles.forEach((p) => {
      const td = (PD.traitDynamics || {})[p.id]; if (!td) return;
      if (la[p.id] >= HI && lb[p.id] >= HI) notes.push({ t: `You're both ${p.name}`, body: td.bothHigh, tip: td.tip, kind: "both" });
      else if (la[p.id] >= HI && lb[p.id] < LO) notes.push({ t: `${n1} is ${p.name}; ${n2} isn't`, body: td.oneHigh, tip: td.tip, kind: "one" });
      else if (lb[p.id] >= HI && la[p.id] < LO) notes.push({ t: `${n2} is ${p.name}; ${n1} isn't`, body: td.oneHigh, tip: td.tip, kind: "one" });
    });
    (PD.traitCombos || []).forEach((c) => {
      if (c.a === c.b) return;
      if (la[c.a] >= HI && lb[c.b] >= HI) notes.push({ t: `${n1}: ${prof[c.a]?.name || c.a} + ${n2}: ${prof[c.b]?.name || c.b}`, head: c.headline, body: c.note, tip: c.tryThis, kind: "combo" });
      else if (lb[c.a] >= HI && la[c.b] >= HI) notes.push({ t: `${n2}: ${prof[c.a]?.name || c.a} + ${n1}: ${prof[c.b]?.name || c.b}`, head: c.headline, body: c.note, tip: c.tryThis, kind: "combo" });
    });
    const groups = a.Q.groups || [{ id: null, name: "" }];
    const bars = groups.map((g) => { const items = a.Q.profiles.filter((p) => !g.id || p.group === g.id); return `${g.name ? `<h4 class="bar-group">${esc(g.name)}</h4>` : ""}<ul class="bars duo">${items.map((p) => `<li><span class="bl">${esc(p.name)}</span><span class="bt2"><span class="bt"><span style="width:${la[p.id]}%;background:${P1C}"></span></span><span class="bt"><span style="width:${lb[p.id]}%;background:${P2C}"></span></span></span><span class="bp">${la[p.id]} · ${lb[p.id]}</span></li>`).join("")}</ul>`; }).join("");
    return `<section class="sheet"><div class="result-grid"><div>${dualStar(a, Ra, Rb)}<p class="legend small" style="justify-content:center"><span><span class="sw" style="background:${P1C}"></span>${esc(n1)}</span><span><span class="sw" style="background:${P2C}"></span>${esc(n2)}</span></p></div><div>${bars}</div></div></section>
      ${notes.length ? `<h3>How you two work together</h3>${notes.map((x) => `<div class="pair-card ${x.kind}"><p class="pair-h"><strong>${esc(x.t)}</strong></p>${x.head ? `<p class="pair-head">${esc(x.head)}</p>` : ""}<p>${esc(x.body || "")}</p>${x.tip ? `<p class="small"><strong>Try this:</strong> ${esc(x.tip)}</p>` : ""}</div>`).join("")}` : `<p class="muted">No strong pull in opposite directions here. Keep answering to sharpen the picture.</p>`}`;
  }
  function compareTraits(id, opts, wa, wb, about) {
    const n1 = personName(wa), n2 = personName(wb);
    const a = quizCtx(id, { ...opts, who: wa }), b = quizCtx(id, { ...opts, who: wb }), Ra = quizResult(a), Rb = quizResult(b);
    const la = Object.fromEntries(Ra.ranked.map((x) => [x.p.id, x.pct])), lb = Object.fromEntries(Rb.ranked.map((x) => [x.p.id, x.pct]));
    const diffs = a.Q.profiles.map((p) => ({ p, d: la[p.id] - lb[p.id] })).filter((x) => Math.abs(x.d) >= 25).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    const both = a.Q.profiles.filter((p) => la[p.id] >= 55 && lb[p.id] >= 55);
    const groups = a.Q.groups || [{ id: null, name: "" }];
    const bars = groups.map((g) => { const items = a.Q.profiles.filter((p) => !g.id || p.group === g.id); return `${g.name ? `<h4 class="bar-group">${esc(g.name)}</h4>` : ""}<ul class="bars duo">${items.map((p) => `<li><span class="bl">${esc(p.name)}</span><span class="bt2"><span class="bt"><span style="width:${la[p.id]}%;background:${P1C}"></span></span><span class="bt"><span style="width:${lb[p.id]}%;background:${P2C}"></span></span></span><span class="bp">${la[p.id]} · ${lb[p.id]}</span></li>`).join("")}</ul>`; }).join("");
    return `<section class="sheet"><div class="result-grid"><div>${dualStar(a, Ra, Rb)}<p class="legend small" style="justify-content:center"><span><span class="sw" style="background:${P1C}"></span>${esc(n1)}</span><span><span class="sw" style="background:${P2C}"></span>${esc(n2)}</span></p></div><div>${bars}</div></div></section>
      ${both.length ? `<div class="pair-card"><p class="pair-h"><strong>You agree</strong></p><p>You both see ${esc(about)} as strong on <strong>${both.map((p) => esc(p.name)).join(", ")}</strong>.</p></div>` : ""}
      ${diffs.length ? diffs.slice(0, 4).map((x) => `<div class="pair-card one"><p class="pair-h"><strong>${esc(x.p.name)}: ${esc(x.d > 0 ? n1 : n2)} sees much more of this (${la[x.p.id]} vs ${lb[x.p.id]})</strong></p><p>${esc(x.p.tagline || "")}</p><p class="small"><strong>Try this:</strong> ${id === "child" ? `Each of you write down two moments that made you answer the way you did. Kids often show different sides to different people, and both views are real.` : `Ask each other what feels most pressing and why. Then pick one thing to tackle together this month.`}</p></div>`).join("") : `<p class="muted">You answered very similarly. Nice.</p>`}`;
  }
  // Advice from the viewer's side for one other person
  function sideCard(me, other) {
    const CG = C.caregivers || {}, PD = C.partners || {}, A = stylePcts(me), B = stylePcts(other.id), nm = personName(other.id), role = roleInfo(other.role);
    const take = (w, id) => `<a class="btn-link alt" href="${id === "style" ? "#parenting" : "#quizzes/" + id}" data-action="takeAs" data-who="${w}" data-quizid="${id}">${esc(personName(w))}: parenting style quiz</a>`;
    const headTxt = `<p class="pair-h"><strong>${esc(nm)}</strong> <span class="small muted">${esc(roleLabel(other.role))}</span></p>`;
    if (A.n < 10 || B.n < 10) return `<div class="pair-card">${headTxt}<p class="small muted">Once you've both answered at least 10 parenting-style questions, this fills in.</p><p>${A.n < 10 ? take(me, "style") : ""}${B.n < 10 ? take(other.id, "style") : ""}</p>${role && role.framing ? `<p class="small"><strong>How this relationship usually works:</strong> ${esc(role.framing)}</p>` : ""}</div>`;
    const ov = overlapOf(A.pct, B.pct), h = overlapHead(ov), PA = dimPos(A.pct), PB = dimPos(B.pct);
    const rows = PA ? (PD.dimensions || []).map((d) => ({ d, gap: PB[d.id] - PA[d.id] })).filter((r) => Math.abs(r.gap) >= 0.6).sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap)).slice(0, 4) : [];
    const adv = rows.map((r) => {
      const da = (CG.dimAdvice || {})[r.d.id], side = da && (r.gap > 0 ? da.theyHigher : da.theyLower);
      if (!side) return "";
      const rn = side.roleNotes && side.roleNotes[other.role];
      return `<details class="more" ${Math.abs(r.gap) >= 1.2 ? "open" : ""}><summary>${esc(r.d.name)}<span class="sub">${esc(nm)} leans more ${esc((r.gap > 0 ? r.d.high : r.d.low).toLowerCase())} than you</span></summary><div class="body">
        <dl class="side-adv">${side.expect ? `<dt>Expect</dt><dd>${esc(side.expect)}</dd>` : ""}${side.understand ? `<dt>Give a little</dt><dd>${esc(side.understand)}</dd>` : ""}${side.boundary ? `<dt>Hold a line</dt><dd>${esc(side.boundary)}</dd>` : ""}${side.talk ? `<dt>Ask them</dt><dd>${esc(side.talk)}</dd>` : ""}</dl>
        ${rn ? `<p class="small"><strong>Because ${esc(nm)} is a ${esc(roleLabel(other.role).toLowerCase())}:</strong> ${esc(rn)}</p>` : ""}${evid(side.evidence)}</div></details>`;
    }).join("");
    const ta = A.R.ranked[0].p, tb = B.R.ranked[0].p, note = pairNote(PD, ta.id, tb.id);
    return `<div class="pair-card side">${headTxt}<p><span class="chip ${ov >= 50 ? "ok" : ov >= 30 ? "due" : "late"}">${Math.round(ov)}% overlap</span> <strong>${esc(h[0])}.</strong> You lean ${esc(ta.name)}; ${esc(nm)} leans ${esc(tb.name)}.</p>
      ${note ? `<p class="small">${esc(note.headline || "")} ${esc(note.tryThis ? "Try this: " + note.tryThis : "")}</p>` : ""}
      ${role && role.framing ? `<p class="small"><strong>How this relationship usually works:</strong> ${esc(role.framing)}</p>` : ""}
      ${adv || `<p class="small muted">You're close on the big questions. Keep doing what you're doing.</p>`}
      <p class="small"><a href="#quizzes/together" data-action="compareWith" data-who="${other.id}">See everything side by side with ${esc(nm)}</a></p></div>`;
  }
  const evid = (ev) => (ev && ev.length ? `<p class="small muted evidence">Based on: ${ev.map((e) => (e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.title)}</a>` : esc(e.title))).join("; ")}</p>` : "");
  function groupStyle(ps) {
    const have = ps.map((p) => ({ p, s: stylePcts(p.id) })).filter((x) => x.s.n >= 10);
    if (have.length < 2) return "";
    const avg = {}; have.forEach((x) => Object.entries(x.s.pct).forEach(([k, v]) => (avg[k] = (avg[k] || 0) + v / have.length)));
    const prof = Object.fromEntries(C.quiz.profiles.map((p) => [p.id, p])), top = Object.entries(avg).sort((a, b) => b[1] - a[1]);
    const lead = top.filter(([, v]) => v >= 10).slice(0, 3), mx = top[0][1] || 1, CG = C.caregivers || {}, G = CG.group || {};
    const styleTxt = lead.map(([k, v]) => `${prof[k].name} (${Math.round(v)}%)`).join(", ");
    const lean = G.styleLeanText ? G.styleLeanText.replace("{style}", styleTxt) : `Together, your group leans ${styleTxt}.`;
    let spread = 0; have.forEach((x, i) => have.slice(i + 1).forEach((y) => (spread = Math.max(spread, 100 - overlapOf(x.s.pct, y.s.pct)))));
    return `<section class="sheet result"><h2 style="margin-top:0">Your parenting group</h2><p class="lede">${esc(lean)}</p>
      <ul class="bars">${top.filter(([, v]) => v >= 3).map(([k, v]) => `<li><span class="bl">${esc(prof[k].name)}</span><span class="bt"><span style="width:${(v / mx) * 100}%;background:${KIND_COLOR[prof[k].kind] || "var(--evergreen)"}"></span></span><span class="bp">${Math.round(v)}%</span></li>`).join("")}</ul>
      <p class="small muted">The average of ${have.map((x) => esc(personName(x.p.id))).join(", ")}. ${spread >= 70 ? "Some of you are far apart, so agreeing on a few core rules matters more than matching styles." : "You're close enough that a shared plan should feel natural."}</p>
      ${G.consistency ? `<p class="small"><strong>What research says:</strong> ${esc(G.consistency)}</p>` : ""}${G.undermining ? `<p class="small"><strong>Instead of contradicting each other in front of the kids:</strong> ${esc(G.undermining)}</p>` : ""}</section>`;
  }
  function selfAdvice(me) {
    const c = quizCtx("me", { who: me }); if (!c || QE().confidence(c.bank, c.st).n < 10) return "";
    const SA = (C.caregivers || {}).selfTraitAdvice || {}, R = quizResult(c);
    const hi = R.ranked.filter((x) => x.pct >= 55 && SA[x.p.id]).slice(0, 4);
    if (!hi.length) return "";
    return `<h3>What you bring to the group</h3><p class="small muted">From your About-you results: how your temperament shows up when you share parenting, and what helps.</p>${hi.map((x) => `<div class="pair-card"><p class="pair-head">${esc(x.p.name)} <span class="small muted">${x.pct}%</span></p><p>${esc(SA[x.p.id].inGroup || "")}</p>${list(SA[x.p.id].doThis)}</div>`).join("")}`;
  }
  // Switch between one person's results and everyone combined (keeps the same person in view)
  const resultsSwitch = (mode) => `<div class="seg no-print" role="group" aria-label="Show results"><button class="${mode === "separate" ? "on" : ""}" aria-pressed="${mode === "separate"}" data-action="resSwitch" data-to="separate">Separate</button><button class="${mode === "combined" ? "on" : ""}" aria-pressed="${mode === "combined"}" data-action="resSwitch" data-to="combined">Combined</button></div>`;
  function togetherView() {
    const ps = people(), PD = C.partners || {}, CG = C.caregivers || {};
    const top = `<p class="no-print"><a href="#quizzes">All quizzes</a></p>${resultsSwitch("combined")}${ps.length >= 2 ? `<h1 class="edit-title" contenteditable="true" spellcheck="false" data-edittitle="family" role="textbox" aria-label="Family name (click to rename)" title="Click to rename">${esc(familyTitle())}</h1><p class="kicker">Combined results</p>` : `<h1>Combined results</h1>`}<p class="lede">${esc(CG.intro || PD.intro || "Everyone takes the quizzes on their own account. This page puts it together from one person's side: what to expect from the others, where to give a little and where to hold a line.")}</p>${peopleEditor(ps.length < 2)}`;
    if (ps.length < 2) return `${top}<div class="empty"><p>It's just you for now. Add another parent, a grandparent, an aunt or a nanny above and they get their own account. Your own results are in <a href="#results">My results</a>.</p></div>`;
    const ids = ps.map((p) => p.id), me = meId(), others = ps.filter((p) => p.id !== me);
    const withId = others.some((o) => o.id === S.ui.compareWith) ? S.ui.compareWith : others[0].id;
    const pick = (act, cur, list_, label) => `<div class="who-pick no-print" role="group" aria-label="${label}"><span class="small muted">${label}</span>${list_.map((p) => `<button class="${cur === p.id ? "" : "ghost "}small" data-action="${act}" data-who="${p.id}" aria-pressed="${cur === p.id}">${esc(personName(p.id))}</button>`).join("")}</div>`;
    const section = (id, title, fn) => {
      const d = quizDefs().find((x) => x.id === id); if (!d) return "";
      const st = [me, withId].map((w) => { const c = quizCtx(id, { who: w }); return { w, n: QE().confidence(c.bank, c.st) }; });
      const ready = st.every((x) => x.n.n >= 10);
      const statusRow = `<div class="cards two">${st.map((x) => `<div class="card"><h3>${esc(personName(x.w))}</h3><p>${x.n.n === 0 ? `<span class="chip">Not started</span>` : x.n.locked ? `<span class="chip ok">Locked in</span>` : `<span class="chip due">${x.n.n} answered · ${x.n.conf}% sure</span>`}</p><a class="btn-link" href="${id === "style" ? "#parenting" : "#quizzes/" + id}" data-action="takeAs" data-who="${x.w}" data-quizid="${id}">${x.n.n === 0 ? "Start" : x.n.locked ? "See results" : "Continue"} as ${esc(personName(x.w))}</a></div>`).join("")}</div>`;
      return `<h3>${esc(title)}</h3>${statusRow}${ready ? fn(me, withId) : `<p class="muted">Once you've each answered at least 10 questions, your comparison shows up here.</p>`}`;
    };
    const ap = PD.approach || {};
    const kidsHtml = (() => { const kids = S.family.children.filter((c) => c.name); const list2 = kids.length ? kids : [{ id: "any", name: "your child" }];
      return list2.map((k) => { const st = [me, withId].map((w) => { const c = quizCtx("child", { who: w, child: k.id }); return QE().confidence(c.bank, c.st); });
        if (!st.some((x) => x.n)) return "";
        return `<h3>How you each see ${esc(k.name)}</h3>${st.every((x) => x.n >= 10) ? compareTraits("child", { child: k.id }, me, withId, k.name) : `<p class="muted">${st.map((x, i) => `${esc(personName(i ? withId : me))}: ${x.n} answered`).join(" · ")}. Each of you answer at least 10 questions about ${esc(k.name)} to compare.</p>`}`; }).join(""); })();
    return `${top}<p class="small muted no-print">From <strong>${esc(personName(me))}</strong>'s side. Switch accounts in the menu to see it from someone else's.</p>
      ${groupStyle(ps)}
      <h2>From ${esc(personName(me))}'s side</h2><p class="small muted">What to expect from each person, where to be more understanding, where to hold a line, and what to talk about.</p>
      ${others.map((o) => sideCard(me, o)).join("")}
      ${selfAdvice(me)}
      <h2>Side by side</h2>${others.length > 1 ? pick("compareWith", withId, others, `${personName(me)} with:`) : ""}
      ${section("me", "About you", compareMe)}
      ${section("style", "Parenting styles", compareStyles)}
      ${section("start", "Where you each want to start", (x, y) => compareTraits("start", {}, x, y, "this season"))}
      ${kidsHtml}
      ${ap.general ? `<h2>The best way to approach it</h2><section class="sheet">${list(ap.general)}</section>${ap.resources ? `<h3>Read and watch together</h3>${resList(ap.resources)}` : ""}${ap.books && ap.books.length ? `<h3>Books for everyone</h3>${bookList(ap.books)}` : ""}` : ""}
      ${CG.sources && CG.sources.length ? `<h3>Where this advice comes from</h3>${resList(CG.sources)}` : ""}`;
  }

  // ---------- My results: everything one person has taken, read together ----------
  function personResults(who) {
    const out = { who, quizzes: {}, kids: [] };
    ["me", "style", "start"].forEach((id) => { const c = quizCtx(id, { who }); if (!c) return; const conf = QE().confidence(c.bank, c.st); if (conf.n) out.quizzes[id] = { ctx: c, R: quizResult(c), conf }; });
    const kids = S.family.children.filter((k) => k.name); (kids.length ? kids : [{ id: "any", name: "your child" }]).forEach((k) => { const c = quizCtx("child", { who, child: k.id }); if (!c) return; const conf = QE().confidence(c.bank, c.st); if (conf.n) out.kids.push({ kid: k, ctx: c, R: quizResult(c), conf }); });
    return out;
  }
  function ruleHits(PR) {
    const RD = C.readings; if (!RD || !RD.rules) return [];
    const val = (quiz, id, kidR) => { if (quiz === "child") return kidR ? (kidR.ranked.find((x) => x.p.id === id) || {}).pct : undefined; const q = PR.quizzes[quiz]; return q ? (q.R.ranked.find((x) => x.p.id === id) || {}).pct : undefined; };
    const hits = [];
    const test = (rule, kid) => rule.when.every((c) => { const v = val(c.quiz, c.id, kid && kid.R); if (v == null) return false; return (c.min == null || v >= c.min) && (c.max == null || v <= c.max); });
    RD.rules.forEach((rule) => {
      const usesChild = rule.when.some((c) => c.quiz === "child");
      if (!usesChild) { if (test(rule)) hits.push({ rule }); }
      else PR.kids.forEach((k) => { if (test(rule, k)) hits.push({ rule, kid: k.kid }); });
    });
    // strongest matches first: sum of how far each condition clears its bar
    const strength = (h) => h.rule.when.reduce((t, c) => { const v = val(c.quiz, c.id, h.kid ? PR.kids.find((k) => k.kid === h.kid).R : null) || 0; return t + (c.min != null ? v - c.min : (c.max || 0) - v); }, 0);
    return hits.sort((a, b) => strength(b) - strength(a));
  }
  views.results = () => {
    const solo = isSolo(), ids = people().map((p) => p.id), who = meId();
    const picker = solo || true ? "" : `<div class="who-pick no-print" role="group" aria-label="Whose results?"><span class="small muted">Whose results?</span>${ids.map((id) => `<button class="${who === id ? "" : "ghost "}small" data-action="resultsWho" data-who="${id}" aria-pressed="${who === id}">${esc(partnerName(id))}</button>`).join("")}</div>`;
    const PR = personResults(who), name = partnerName(who), you = solo ? "you" : name;
    const Qz = PR.quizzes, have = Object.keys(Qz).length + PR.kids.length;
    const head = `${resultsSwitch("separate")}<h1>My results</h1><p class="lede">${esc((C.readings && C.readings.intro) || "Everything you've answered, read together, so the planner can point you to what fits.")}</p>${picker}`;
    if (!have) return `${head}<div class="empty"><p>No quiz answers yet for ${esc(name)}. Start with About you: it takes a few minutes.</p><p><a class="btn-link" href="#quizzes/me" data-action="takeAs" data-who="${who}" data-quizid="me">Start About you</a> <a href="#quizzes">All quizzes</a></p></div>`;
    // The reading
    const paras = [];
    if (Qz.me) {
      const R = Qz.me.R, groups = Qz.me.ctx.Q.groups || [];
      const bits = groups.map((g) => { const t = R.ranked.filter((x) => x.p.group === g.id)[0]; return t && t.pct >= 35 ? `<strong>${esc(g.name.toLowerCase())}</strong>: ${esc(t.p.name)} (${t.pct}%)` : ""; }).filter(Boolean);
      paras.push(`<p><strong>Who ${esc(you)} ${you === "you" ? "are" : "is"}.</strong> ${bits.length ? `Strongest in each area, ${bits.join("; ")}.` : esc(traitSentence(R))}</p>`);
    }
    if (S.intake && S.intake.done) { const evs = (S.intake.events || []).map((id) => evDef(id)).filter(Boolean); paras.push(`<p><strong>Right now.</strong> ${evs.length ? `Coming up: ${evs.map((e) => `<strong>${esc(e.label.replace(/^an? /i, ""))}</strong>`).join(", ")}. ` : ""}${S.intake.path === "planning" || S.intake.path === "both" ? "You're also planning ahead. " : ""}<a href="#plans">See your plans</a>.</p>`); }
    else if (Qz.start) { const t = Qz.start.R.ranked.filter((x) => x.pct >= 55).slice(0, 2); const lead = t.length ? t : Qz.start.R.ranked.slice(0, 1); paras.push(`<p><strong>Right now.</strong> This season looks like ${lead.map((x) => `<strong>${esc(x.p.name)}</strong> (${x.pct}%)`).join(" and ")}. That's where to put your energy first.</p>`); }
    if (Qz.style) paras.push(`<p><strong>Parenting style.</strong> ${esc(blendSentence(Qz.style.R))}</p>`);
    PR.kids.forEach((k) => { const t = k.R.ranked.filter((x) => x.pct >= 55).slice(0, 3); const lead = t.length ? t : k.R.ranked.slice(0, 2); paras.push(`<p><strong>${esc(k.kid.name[0].toUpperCase() + k.kid.name.slice(1))}.</strong> As ${esc(you)} see${you === "you" ? "" : "s"} it: ${lead.map((x) => `${esc(x.p.name)} (${x.pct}%)`).join(", ")}.</p>`); });
    // Insights
    const hits = ruleHits(PR);
    const insights = hits.slice(0, 6).map((h) => `<div class="pair-card"><p class="pair-head">${esc(h.rule.title)}${h.kid ? ` <span class="small muted">· ${esc(h.kid.name)}</span>` : ""}</p><p>${esc(h.rule.text)}</p>${h.rule.try ? `<h4 style="margin:.4rem 0 .2rem">Try</h4>${list(h.rule.try)}` : ""}${recLinks(h.rule.recommends)}</div>`).join("");
    const fb = C.readings && C.readings.fallback;
    // Top picks: recommendations that show up across quizzes rank highest
    const picks = new Map();
    const add = (r, src) => { const k = r.route + "|" + (r.tab || []).join("/") ; const cur = picks.get(k) || { r, n: 0, src: new Set() }; cur.n++; cur.src.add(src); picks.set(k, cur); };
    ["me", "start"].forEach((id) => Qz[id] && Qz[id].R.ranked.filter((x) => x.pct >= 55).forEach((x) => (x.p.recommends || []).forEach((r) => add(r, x.p.name))));
    PR.kids.forEach((k) => k.R.ranked.filter((x) => x.pct >= 55).forEach((x) => (x.p.recommends || []).forEach((r) => add(r, `${k.kid.name}: ${x.p.name}`))));
    hits.slice(0, 6).forEach((h) => (h.rule.recommends || []).forEach((r) => add(r, h.rule.title)));
    const top = [...picks.values()].sort((a, b) => b.n - a.n).slice(0, 8);
    // How sure
    const rows = [["me", "About you"], ["style", "Parenting style"]].map(([id, label]) => { const q = Qz[id]; const href = id === "style" ? "#parenting" : `#quizzes/${id}`; return `<li><span>${label}</span><span>${q ? (q.conf.locked ? `<span class="chip ok">Locked in</span>` : `<span class="chip due">${q.conf.conf}% sure</span>`) : `<span class="chip">Not taken</span>`}</span><a href="${href}" data-action="takeAs" data-who="${who}" data-quizid="${id}">${q ? (q.conf.locked ? "Full results" : "Keep going") : "Take it"}</a></li>`; }).join("")
      + PR.kids.map((k) => `<li><span>${esc(k.kid.name)}'s learning style</span><span>${k.conf.locked ? `<span class="chip ok">Locked in</span>` : `<span class="chip due">${k.conf.conf}% sure</span>`}</span><a href="#quizzes/child" data-action="takeChild" data-who="${who}" data-child="${k.kid.id}">${k.conf.locked ? "Full results" : "Keep going"}</a></li>`).join("");
    return `${head}
      <section class="sheet reading"><h2 style="margin-top:0">${esc(you === "you" ? "Your reading" : `${name}'s reading`)}</h2>${paras.join("")}</section>
      ${top.length ? `<h2>Top picks for ${esc(you)}</h2><p class="small muted">Ranked by how many of ${you === "you" ? "your" : "their"} results point to the same place.</p><ul class="recs top-picks">${top.map((x) => `<li><a href="${esc(x.r.route)}" ${x.r.tab ? `data-action="tab" data-tab="${esc(x.r.tab[0])}" data-val="${esc(x.r.tab[1])}"` : ""}>${esc(x.r.label)}</a>${x.n > 1 ? ` <span class="chip ok">${x.n} matches</span>` : ""}<span class="n">${esc(x.r.why || "")} <em>From: ${[...x.src].slice(0, 3).map(esc).join(", ")}</em></span></li>`).join("")}</ul>` : ""}
      ${Qz.style ? insightsBlock(Qz.style.ctx) : ""}
      <h2>What stands out when we put it together</h2>${insights || (fb ? `<div class="pair-card"><p class="pair-head">${esc(fb.title)}</p><p>${esc(fb.text)}</p>${list(fb.try)}</div>` : `<p class="muted">Take a couple more quizzes and this fills in.</p>`)}
      <h2>How sure these are</h2><ul class="sure-list">${rows}</ul>
      <p class="small muted">Answering more questions in any quiz sharpens the reading. These are patterns, not diagnoses or labels.</p>`;
  };

  // ---------- Quizzes page ----------
  views.quizzes = (param) => {
    const defs = quizDefs();
    if (param === "together") return togetherView();
    if (param) {
      const d = defs.find((x) => x.id === param);
      if (!d) return `<p><a href="#quizzes">All quizzes</a></p><div class="empty"><p>That quiz isn't available yet.</p></div>`;
      let kidPick = "";
      if (d.perChild) {
        const kids = S.family.children.filter((c) => c.name);
        kidPick = `<label class="field" style="max-width:18rem">Which child?<select data-uibind="quizChild">${kids.length ? "" : `<option value="any">A child (not saved to a name)</option>`}${kids.map((k) => `<option value="${k.id}" ${quizCtx("child").child === k.id ? "selected" : ""}>${esc(k.name)}</option>`).join("")}</select></label>`;
      }
      const ctx = quizCtx(d.id);
      return `<p class="no-print"><a href="#quizzes">All quizzes</a></p><h1>${esc(ctx.title)}</h1><p class="lede">${esc(d.Q.short || d.blurb)}</p>${kidPick}${whoPicker(d)}${quizView(ctx)}`;
    }
    return `<h1>Quizzes</h1><p class="lede">Short, adaptive quizzes that get to know you and your family, then point you to the lists, guides and teaching styles that fit.</p>${peopleEditor(false)}
      <div class="cards">${C.intake ? `<div class="card together-card"><h3>Get started</h3><p class="small muted">Just planning, or a big life event coming up? Answer a few questions and the planner fills in your calendar, life line and plans.</p><p>${S.intake && S.intake.done ? `<span class="chip ok">Done</span>` : `<span class="chip">Not started</span>`}</p><a class="btn-link" href="#start">${S.intake && S.intake.done ? "Change my answers" : "Get started"}</a></div>` : ""}${defs.map((d) => {
        const ctx = quizCtx(d.id), s = quizStatus(ctx);
        const status = !s.started ? `<span class="chip">Not started</span>` : s.conf.locked ? `<span class="chip ok">Locked in</span>` : `<span class="chip due">${s.conf.conf}% sure</span>`;
        if (false) {
          const rows = people().map((pp) => pp.id).map((w) => { const c = quizCtx(d.id, { who: w }), ss = quizStatus(c); return `<li><strong>${esc(partnerName(w))}:</strong> ${!ss.started ? "not started" : ss.conf.locked ? "locked in" : `${ss.conf.conf}% sure`}${ss.started ? ` · ${ss.top.slice(0, 2).map((x) => `${esc(x.p.name)} ${x.pct}%`).join(", ")}` : ""}</li>`; }).join("");
          return `<div class="card"><h3>${esc(ctx.title)}</h3><p class="small muted">${esc(d.blurb)}</p><ul class="small plain">${rows}</ul>
            <p class="take-as">${people().map((pp, i) => `<a class="btn-link${i ? " alt" : ""}" href="${d.id === "style" ? "#parenting" : "#quizzes/" + d.id}" data-action="takeAs" data-who="${pp.id}" data-quizid="${d.id}">${esc(partnerName(pp.id))}</a>`).join("")}</p></div>`;
        }
        return `<div class="card"><h3>${esc(ctx.title)}</h3><p class="small muted">${esc(d.blurb)}</p><p>${status}</p>
          ${s.started ? `<p class="small">${s.top.map((x) => `${esc(x.p.name)} ${x.pct}%`).join(" · ")}</p>` : ""}
          <a class="btn-link" href="${d.id === "style" ? "#parenting" : "#quizzes/" + d.id}" ${d.id === "style" ? `data-action="tab" data-tab="parenting" data-val="quiz"` : ""}>${!s.started ? "Start" : s.conf.locked ? "See results" : "Continue"}</a></div>`;
      }).join("")}<div class="card together-card"><h3>Combined results</h3><p class="small muted">${isSolo() ? "Add another parent, a grandparent or a caregiver to see how your approaches fit together, and what you can do from your side." : "How everyone's results fit together, seen from your side: what to expect from each person, where to give, where to hold a line."}</p><a class="btn-link" href="#quizzes/together">${isSolo() ? "Add people" : "See combined results"}</a></div></div>
      <p class="small"><a href="#results">See all your results in one reading</a></p>
      <p class="small muted" style="margin-top:1.5rem">Quizzes keep asking until they're sure. When one is unsure about something, its next questions aim at exactly that. Most people finish in about 25 to 45 questions (parenting style 50 to 70), and about half are quick yes/no or pick-one questions. On the others, pick up to 3 answers when you're torn: a follow-up question helps sort it out.</p>`;
  };

  function regionsView(RG, P) {
    const groups = [...new Set(RG.regions.map((r) => r.group))];
    const fg = S.ui.regionGroup || "";
    const cmp = RG.compare && RG.compare.length ? `<details class="more"><summary>Side-by-side comparison<span class="sub">Sleep, independence, discipline, food and more across regions</span></summary><div class="body"><div class="table-wrap"><table class="cmp"><thead><tr><th>Topic</th>${Object.keys(RG.compare[0].byRegion).map((k) => `<th>${esc(k)}</th>`).join("")}</tr></thead><tbody>${RG.compare.map((row) => `<tr><th scope="row">${esc(row.topic)}</th>${Object.keys(RG.compare[0].byRegion).map((k) => `<td>${esc(row.byRegion[k] || "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div></details>` : "";
    const ages = [["Baby", "baby"], ["Toddler", "toddler"], ["School age", "schoolAge"], ["Teen", "teen"]];
    const facts = [["Sleep", "sleep"], ["Food", "food"], ["Discipline", "discipline"], ["School", "school"], ["Family", "family"]];
    return `${RG.intro ? `<p class="muted">${esc(RG.intro)}</p>` : ""}
      <div class="filters"><label class="field">Region<select data-uibind="regionGroup"><option value="">Everywhere (${RG.regions.length})</option>${groups.map((g) => `<option ${fg === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></label></div>${cmp}
      ${RG.regions.filter((r) => !fg || r.group === fg).map((r) => `<details class="more"><summary>${esc(r.region)}<span class="sub">${esc(r.countries || "")}</span></summary><div class="body">
        <p>${esc(r.snapshot || "")}</p>${r.values ? `<h4>Core values</h4>${list(r.values)}` : ""}
        ${r.byAge ? `<h4>By age</h4><table><tbody>${ages.filter(([, k]) => r.byAge[k]).map(([l, k]) => `<tr><th scope="row" style="width:7rem;font-size:var(--step--1)">${l}</th><td>${esc(r.byAge[k])}</td></tr>`).join("")}</tbody></table>` : ""}
        ${r.dailyLife ? `<h4>Daily life</h4>${list(r.dailyLife)}` : ""}
        <div class="cols">${facts.filter(([, k]) => r[k]).map(([l, k]) => `<div>${para(l, r[k])}</div>`).join("")}</div>
        ${r.borrow ? `<section class="fit"><h4 style="margin-top:0">Try at home</h4>${list(r.borrow)}</section>` : ""}
        ${r.caution ? `<p class="small muted">${esc(r.caution)}</p>` : ""}${resList(r.resources)}${r.books && r.books.length ? `<h4>Books</h4>${bookList(r.books)}` : ""}</div></details>`).join("")}
      ${P && P.cultures ? `<h2>Country close-ups</h2>${P.cultures.map((c) => `<details class="more"><summary>${esc(c.culture)}<span class="sub">${esc(c.borrow || "")}</span></summary><div class="body">${list(c.practices)}${para("What you might borrow", c.borrow)}${c.caution ? `<p class="small muted">${esc(c.caution)}</p>` : ""}${resList(c.resources)}</div></details>`).join("")}` : ""}`;
  }

  // ---------- Parenting ----------
  views.parenting = () => {
    const P = C.parenting;
    const T = tabs("parenting", [["quiz", "My style quiz"], ["styles", "Styles"], ["world", "Around the world"], ["ours", "Our family's approach"], ["books", "Books"]]);
    let body = "";
    if (T.cur === "ours") {
      body = `<p class="muted">Write down what you believe, in your own words. Come back and change it as your kids grow.</p>${APPROACH_PROMPTS.map(([k, label]) => `<label class="field">${esc(label)}<textarea rows="3" data-bind="approach.${k}">${esc(S.approach[k] || "")}</textarea></label>`).join("")}
      ${Object.keys(S.favStyles).filter((k) => S.favStyles[k]).length ? `<h3>Styles we're drawing from</h3>${list(Object.keys(S.favStyles).filter((k) => S.favStyles[k]))}` : ""}`;
    } else if (!P) body = soon("Parenting styles");
    else if (T.cur === "styles") {
      const cats = [...new Set(P.styles.map((s) => s.category))];
      const fc = S.ui.styleCat || "";
      body = `<div class="filters"><label class="field">Show<select data-uibind="styleCat" data-rerender><option value="">All styles (${P.styles.length})</option>${cats.map((c) => `<option ${fc === c ? "selected" : ""} value="${esc(c)}">${esc(c[0].toUpperCase() + c.slice(1))}</option>`).join("")}</select></label></div>
      ${P.styles.filter((s) => !fc || s.category === fc).map((s) => `<details class="more"><summary>${esc(s.name)}${s.crunchy ? ` <span class="pill nice">natural/crunchy</span>` : ""}<span class="sub">${esc(s.summary)}</span></summary><div class="body">
        <p><label style="display:inline-flex;gap:.4rem;align-items:center"><input type="checkbox" data-fav="${esc(s.name)}" ${S.favStyles[s.name] ? "checked" : ""}> We're drawing from this</label></p>
        ${para("Where it comes from", s.origin)}${s.coreIdeas ? `<h4>Core ideas</h4>${list(s.coreIdeas)}` : ""}
        ${s.atHome ? `<h4>What it looks like at home</h4><table><tbody>${[["Baby", "baby"], ["Toddler", "toddler"], ["Preschool", "preschool"], ["School age", "schoolAge"]].filter(([, k]) => s.atHome[k]).map(([l, k]) => `<tr><th scope="row" style="width:8rem;font-size:var(--step--1)">${l}</th><td>${esc(s.atHome[k])}</td></tr>`).join("")}</tbody></table>` : ""}
        <div class="cols"><div>${s.strengths ? `<h4>Strengths</h4>${list(s.strengths)}` : ""}</div><div>${s.watchOuts ? `<h4>Watch-outs</h4>${list(s.watchOuts)}` : ""}</div></div>
        ${para("What research says", s.research)}${para("A good fit if", s.goodFitIf)}${resList(s.resources)}${s.books && s.books.length ? `<h4>Books</h4>${bookList(s.books)}` : ""}</div></details>`).join("")}`;
    } else if (T.cur === "quiz") {
      if (C.quiz && C.quiz.questions) body = styleQuizView();
      else {
        const answered = Object.keys(S.quiz).length; const score = {};
        P.quiz.forEach((q, qi) => { const oi = S.quiz[qi]; if (oi != null && q.options[oi]) q.options[oi].styles.forEach((s) => (score[s] = (score[s] || 0) + 1)); });
        const top = Object.entries(score).sort((a, b) => b[1] - a[1]).slice(0, 3);
        body = `<p class="muted">No right answers. Pick what sounds most like you.</p><div class="quiz">${P.quiz.map((q, qi) => `<fieldset><legend>${qi + 1}. ${esc(q.question)}</legend>${q.options.map((o, oi) => `<label><input type="radio" name="q${qi}" data-quiz="${qi}" value="${oi}" ${S.quiz[qi] == oi ? "checked" : ""}> ${esc(o.text)}</label>`).join("")}</fieldset>`).join("")}</div>
        ${answered ? `<section class="sheet"><h2 style="margin-top:0">Your closest matches</h2><ol>${top.map(([n, c]) => `<li><strong>${esc(n)}</strong> (${c})</li>`).join("")}</ol><button class="ghost small" data-action="quizReset">Start over</button></section>` : ""}`;
      }
    } else if (T.cur === "world") {
      body = C.regions && C.regions.regions ? regionsView(C.regions, P) : regionsView({ regions: [] }, P);
    } else body = bookList(P.books);
    return `<h1>Parenting styles</h1><p class="lede">Montessori, Waldorf, classical, gentle, relaxed, and more, plus how families around the world raise children. Take what fits.</p>${T.html}${body}`;
  };

  // ---------- Health ----------
  views.health = () => {
    const H = C.health;
    const T = tabs("health", [["feeding", "Breastfeeding & feeding"], ["screens", "Screens & shows"], ["mental", "Mental health"], ["natural", "Natural & crunchy options"], ["books", "Books"]]);
    let body = "";
    if (!H) body = soon("Health & wellbeing");
    else if (T.cur === "feeding") {
      const B = H.breastfeeding || {};
      body = `${B.guidelines ? `<section class="sheet"><h2 style="margin-top:0">What the guidelines say</h2>${list(B.guidelines)}</section>` : ""}
      <h2>Benefits by how long you breastfeed</h2>${(B.byDuration || []).map((d) => `<details class="more"><summary>${esc(d.duration)}</summary><div class="body"><div class="cols"><div><h4>For baby</h4>${list(d.baby)}</div><div><h4>For you</h4>${list(d.mother)}</div></div>${para("How strong is the evidence", d.evidence)}</div></details>`).join("")}
      <h2>Questions about longer breastfeeding</h2>${(B.faq || []).map((f) => `<details class="more"><summary>${esc(f.q)}</summary><div class="body"><p>${esc(f.a)}</p></div></details>`).join("")}
      ${B.formula ? `<h2>Formula and combination feeding</h2>${list(B.formula)}` : ""}<h2>Support</h2>${resList(B.support)}${resList(B.resources)}`;
    } else if (T.cur === "screens") {
      const ST = H.screenTime || {}; const fp = S.ui.pace || ""; const q = (S.ui.showQ || "").toLowerCase();
      const shows = (ST.shows || []).filter((s) => (!fp || s.pace === fp) && (!q || s.title.toLowerCase().includes(q)));
      body = `<h2>Guidelines by age</h2><div class="table-wrap sheet"><table><thead><tr><th>Age</th><th>Guidance</th><th>Source</th></tr></thead><tbody>${(ST.guidelines || []).map((g) => `<tr><td><strong>${esc(g.age)}</strong></td><td>${esc(g.guidance)}</td><td class="muted">${esc(g.source)}</td></tr>`).join("")}</tbody></table></div>
      <h2>Shows</h2><p class="muted">Pacing and stimulation ratings are general consensus, not hard science. Some families avoid fast shows; others don't mind. Mark what's right for yours.</p>
      <div class="filters"><label class="field">Search<input type="text" data-uibind="showQ" value="${esc(S.ui.showQ || "")}" placeholder="Show name"></label><label class="field">Pacing<select data-uibind="pace" data-rerender><option value="">Any</option>${["slow", "medium", "fast"].map((p) => `<option ${fp === p ? "selected" : ""}>${p}</option>`).join("")}</select></label></div>
      <div class="table-wrap sheet"><table class="show-tbl"><thead><tr><th>Show</th><th>Ages</th><th>Pacing</th><th>Stimulation</th><th>Focus</th><th>Where</th><th>In our house</th></tr></thead><tbody>${shows.map((s) => `<tr><td><strong>${esc(s.title)}</strong>${s.note ? `<br><span class="small muted">${esc(s.note)}</span>` : ""}</td><td>${esc(s.ages)}</td><td><span class="pill ${esc(s.pace)}">${esc(s.pace)}</span></td><td><span class="pill ${esc(s.stimulation)}">${esc(s.stimulation)}</span></td><td class="small">${esc(s.focus)}</td><td class="small">${esc(s.where)}</td><td><select data-bind="shows.${esc(s.title)}" aria-label="In our house"><option value="">–</option>${["Yes", "Sometimes", "Not for us"].map((o) => `<option ${S.shows[s.title] === o ? "selected" : ""}>${o}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table></div>
      ${ST.tips ? `<h2>Tips</h2>${list(ST.tips)}` : ""}<h2>Research</h2>${resList(ST.research)}`;
    } else if (T.cur === "mental") {
      const M = H.mentalHealth || {};
      body = `<section class="callout"><h3>If you are in crisis</h3>${resList(M.hotlines)}</section>
      <h2>For moms and parents</h2>${resList(M.parents)}<h2>For partners and dads</h2>${resList(M.partners)}
      <h2>Kids' mental health by age</h2>${(M.kids || []).map((k) => `<details class="more"><summary>${esc(k.age)}</summary><div class="body"><div class="cols"><div><h4>Watch for</h4>${list(k.watchFor)}</div><div><h4>How to help</h4>${list(k.help)}</div></div></div></details>`).join("")}${resList(M.kidResources)}
      ${M.selfCare ? `<h2>Realistic self-care</h2>${checks("selfcare", M.selfCare, { placeholder: "Add something that refills you" })}` : ""}`;
    } else if (T.cur === "natural") {
      body = `<p class="muted">Natural and "crunchy" choices, presented as options, with what medical groups say and how to do each as safely as possible.</p>${(H.crunchy || []).map((c) => `<details class="more"><summary>${esc(c.topic)}<span class="sub">${esc((c.what || "").slice(0, 100))}${(c.what || "").length > 100 ? "…" : ""}</span></summary><div class="body">${para("What it is", c.what)}${para("Mainstream medical view", c.mainstream)}${para("Safety", c.safety)}${para("Doing it as safely as possible", c.safely)}${resList(c.resources)}</div></details>`).join("")}`;
    } else body = bookList(H.books);
    return `<h1>Health &amp; wellbeing</h1><p class="lede">Feeding, screens, mental health, and natural options, with the evidence and the links.</p>${abHealthPanel()}${T.html}${body}`;
  };

  // ---------- Homeschool ----------
  views.school = () => {
    const G = C.homeschool_guide;
    const T = tabs("school", [["ours", "Our school"], ["standards", "Standards by grade"], ["records", "Compliance & records"], ["approaches", "Approaches & curricula"], ["chronology", "Chronological?"], ["activities", "Activities & fairs"]]);
    let body = "";
    if (T.cur === "ours") body = schoolOurs();
    else if (T.cur === "standards") body = schoolStandards();
    else if (!G) body = soon("This part of the homeschool guide");
    else if (T.cur === "records") {
      const c = G.compliance || {};
      body = `<div class="cols"><section class="sheet"><h2 style="margin-top:0">Washington, step by step</h2>${checks("comp:steps", c.steps, { noAdd: true })}</section><section class="sheet"><h2 style="margin-top:0">Portfolio checklist</h2>${checks("comp:portfolio", c.portfolio)}</section></div>
      <h2>Annual assessment: tests families use</h2>${resList(c.tests)}<h2>Finding a certificated evaluator</h2>${list(c.evaluator)}
      <h2>Assessment letter outline</h2>${list(c.letterOutline)}<h2>If the district or CPS asks questions</h2><div class="note">Not legal advice. Keep your declaration, assessment, and portfolio organized and you'll be ready.</div>${list(c.ifQuestioned)}
      ${para("Public school services for homeschoolers", c.publicServices)}${resList(c.resources)}
      <p class="small"><a href="#school" data-action="tab" data-tab="school" data-val="standards">Use Standards by grade to build a portfolio report</a></p>`;
    } else if (T.cur === "approaches") {
      body = `<h2>Approaches</h2>${(G.approaches || []).map((a) => `<details class="more"><summary>${esc(a.name)}<span class="sub">${esc(a.summary)}</span></summary><div class="body">${para("How history is taught", a.history)}<div class="cols"><div><h4>Strengths</h4>${list(a.strengths)}</div><div><h4>Watch-outs</h4>${list(a.watchOuts)}</div></div>${para("A typical day", a.typicalDay)}${para("A good fit if", a.goodFitIf)}${a.curricula && a.curricula.length ? `<h4>Curricula</h4>${resList(a.curricula)}` : ""}${resList(a.resources)}${a.books && a.books.length ? `<h4>Books</h4>${bookList(a.books)}` : ""}</div></details>`).join("")}
      <h2>Curriculum menu by subject</h2>${(G.curricula || []).map((s) => `<details class="more"><summary>${esc(s.subject)}<span class="sub">${(s.options || []).length} options</span></summary><div class="body"><div class="table-wrap"><table><thead><tr><th>Curriculum</th><th>Grades</th><th>Style</th><th>Cost</th><th>Notes</th></tr></thead><tbody>${(s.options || []).map((o) => `<tr><td>${o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.title)}</a>` : esc(o.title)}<br><span class="small muted">${esc(o.by || "")}</span></td><td>${esc(o.grades || "")}</td><td>${esc(o.style || "")}</td><td>${esc(o.cost || "")}</td><td class="small">${esc(o.note || "")}</td></tr>`).join("")}</tbody></table></div></div></details>`).join("")}`;
    } else if (T.cur === "chronology") {
      const ch = G.chronology || {};
      body = `<section class="sheet"><h2 style="margin-top:0">Should learning be chronological?</h2><p>${esc(ch.answer)}</p></section>
      <h2>How different schools sequence it</h2><div class="table-wrap sheet"><table><thead><tr><th>Model</th><th>Sequence</th><th>Notes</th></tr></thead><tbody>${(ch.models || []).map((m) => `<tr><td><strong>${esc(m.name)}</strong></td><td>${esc(m.sequence)}</td><td class="small">${esc(m.notes)}</td></tr>`).join("")}</tbody></table></div>
      ${para("The timeline school model", ch.timelineModel)}${para("Our recommendation", ch.recommendation)}`;
    } else {
      body = `<h2>Activities by age</h2><div class="cards">${(G.extracurriculars || []).map((e) => `<div class="card"><h3>${esc(e.activity)}</h3><p class="small"><strong>Start:</strong> ${esc(e.startAge)} · <strong>Cost:</strong> ${esc(e.cost)}</p><p class="small">${esc(e.benefits)}</p><p class="small muted">${esc(e.howToFind)}</p>${resList(e.resources)}</div>`).join("")}</div>
      <h2>Our activities</h2>${checks("activities", [], { placeholder: "e.g. Ballet, Tuesdays 4pm" })}
      <h2>Fairs, competitions & enrichment</h2><div class="table-wrap sheet"><table><thead><tr><th>Name</th><th>Grades</th><th>What it is</th></tr></thead><tbody>${(G.competitions || []).map((c) => `<tr><td>${c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a>` : esc(c.name)}</td><td>${esc(c.grades)}</td><td class="small">${esc(c.what)}</td></tr>`).join("")}</tbody></table></div>
      <h2>Community & co-ops</h2>${resList(G.community)}<h2>Field trips</h2>${resList(G.fieldTrips)}<h2>Books</h2>${bookList(G.books)}`;
    }
    return `<h1>Homeschool</h1><p class="lede">State law, standards for every grade with portfolio evidence, your weekly plan, and everything in between.</p>${T.html}${body}`;
  };

  function schoolOurs() {
    const st = S.family.state; const law = D.laws.find((l) => l.state === st);
    const states = D.laws.map((l) => `<option ${l.state === st ? "selected" : ""}>${esc(l.state)}</option>`).join("");
    const det = law && D.stateDetails[law.state];
    const lawHtml = law ? `<div class="sheet"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">${esc(law.state)}</h2><span class="chip ${law.level === "High" ? "late" : law.level === "Moderate" ? "due" : "ok"}">${esc(law.level)} regulation</span></div>
      <div class="table-wrap"><table><tbody>${(det ? det.filter(([a]) => a !== "Regulation level") : [["Compulsory ages", law.ages], ["Notice / registration", law.notice], ["Parent qualifications", law.quals], ["Required subjects", law.subjects], ["Days / hours", law.hours], ["Assessment", law.assessment], ["Records", law.records], ["Other legal options", law.alternatives], ["Source", law.source]]).map(([a, b]) => `<tr><th scope="row" style="font-size:var(--step--1);width:12rem">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("")}</tbody></table></div>
      <p class="small">${law.checked.startsWith("Y") ? "Checked against current sources in December 2026." : "<strong>Not re-checked recently.</strong> Confirm with your state."} ${esc(D.lawsIntro)}</p></div>` : `<div class="empty"><p>Choose your state to see its homeschool requirements.</p></div>`;
    const ws = S.ui.weekStart ? parse(S.ui.weekStart) : mondayOf(today()); const wk = iso(ws); const W = S.weeks[wk] || {};
    const cyc = S.school.cycle || 0; const cycle = D.cycle[cyc];
    const themeIdx = (ws.getMonth() + 12 - 8) % 12;
    const themeFor = (i) => cyc === 0 ? (D.year1Themes[i] || {}).theme : ((S.school.themes[cyc] || [])[i] || "");
    const hrs = Object.values(S.weeks).reduce((n, w) => n + Object.values(w.hours || {}).reduce((a, b) => a + (+b || 0), 0), 0); const goal = +S.school.hoursGoal || 0;
    const months = ["Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun"];
    const themeRows = months.map((mo, i) => cyc === 0 ? `<tr><td><strong>${mo}</strong></td><td>${esc(D.year1Themes[i]?.theme)}</td><td class="muted">${esc(D.year1Themes[i]?.project)}</td></tr>` : `<tr><td><strong>${mo}</strong></td><td colspan="2"><input type="text" value="${esc((S.school.themes[cyc] || [])[i] || "")}" data-bind="school.themes.${cyc}.${i}" placeholder="Theme for ${mo}"></td></tr>`).join("");
    return `<label class="field" style="max-width:20rem">Your state<select data-bind="family.state" data-rerender><option value="">Choose a state</option>${states}</select></label>${lawHtml}
    <h2>This school year</h2><div class="row" style="max-width:40rem"><label class="field">First day<input type="date" value="${esc(S.school.start)}" data-bind="school.start"></label><label class="field">Hours required${st === "Washington" ? " (WA: 1,000 for grades 1–12)" : ""}<input type="number" value="${esc(S.school.hoursGoal)}" data-bind="school.hoursGoal" data-rerender></label></div>
    <p><span class="big-number">${hrs}</span> hours logged${goal ? ` of ${goal} (${Math.min(100, Math.round((hrs / goal) * 100))}%)` : ""}</p>${goal ? `<div class="progress"><span style="width:${Math.min(100, (hrs / goal) * 100)}%"></span></div>` : ""}
    <h2>Cycle year &amp; monthly themes</h2><div class="tabs" role="tablist">${D.cycle.map((c, i) => `<button role="tab" aria-selected="${cyc === i}" data-action="cycle" data-i="${i}">${esc(c.year)}</button>`).join("")}</div>
    <p class="muted">${esc(cycle.eras)}. Science tie-in: ${esc(cycle.science)}.</p><div class="table-wrap sheet"><table><thead><tr><th>Month</th><th>Theme</th><th>Project</th></tr></thead><tbody>${themeRows}</tbody></table></div>
    <h2>Week of ${fmt(ws)}</h2><p class="muted">Theme: ${esc(themeFor(themeIdx) || "No theme for this month yet")}. Math, reading, and writing follow your child's level.</p>
    <div class="row no-print" style="max-width:24rem;margin-bottom:1rem"><button class="ghost small" data-action="week" data-n="-7">Previous week</button><button class="ghost small" data-action="week" data-n="0">This week</button><button class="ghost small" data-action="week" data-n="7">Next week</button></div>
    <div class="table-wrap sheet"><table class="week-grid"><thead><tr><th>Subject</th>${DAYS.map((d, i) => `<th>${d} ${fmtShort(addDays(ws, i))}</th>`).join("")}</tr></thead><tbody>
    ${SUBJECTS.map((s) => `<tr><td><strong>${s}</strong></td>${DAYS.map((d) => `<td><textarea data-bind="weeks.${wk}.cells.${s}.${d}" aria-label="${s}, ${d}">${esc(getPath(W, `cells.${s}.${d}`) || "")}</textarea></td>`).join("")}</tr>`).join("")}
    <tr><td><strong>Hours logged</strong></td>${DAYS.map((d) => `<td><input type="number" min="0" step="0.5" value="${esc(getPath(W, `hours.${d}`) || "")}" data-bind="weeks.${wk}.hours.${d}" data-rerender aria-label="Hours ${d}"></td>`).join("")}</tr></tbody></table></div>`;
  }

  function schoolStandards() {
    const grades = allGrades();
    if (!grades.length) return soon("The grade-by-grade standards");
    const kids = S.family.children.filter((c) => c.dob);
    const who = S.ui.stdWho && (S.ui.stdWho === "general" || kids.some((k) => k.id === S.ui.stdWho)) ? S.ui.stdWho : (kids[0] ? kids[0].id : "general");
    const kid = kids.find((k) => k.id === who);
    const defGrade = kid ? gradeFor(parse(kid.dob)) : null;
    const gKey = S.ui.stdGrade || (defGrade && defGrade !== "done" ? defGrade : grades[0].grade);
    const g = grades.find((x) => gradeMatch(x, gKey)) || grades[0];
    const pre = `std:${who}:${g.grade}`;
    const report = S.ui.stdReport;
    let totDone = 0, tot = 0;
    const subj = (g.subjects || []).map((s) => {
      const n = (s.standards || []).length; const d = (s.standards || []).filter((_, i) => S.checks[`${pre}:${s.subject}:${i}`]).length; totDone += d; tot += n; return { s, n, d };
    });
    const head = `<div class="filters no-print"><label class="field">Student<select data-uibind="stdWho" data-rerender>${kids.map((k) => `<option value="${k.id}" ${who === k.id ? "selected" : ""}>${esc(kidName(k, "Child"))}</option>`).join("")}<option value="general" ${who === "general" ? "selected" : ""}>Just browsing</option></select></label>
      <label class="field">Grade<select data-uibind="stdGrade" data-rerender>${grades.map((x) => `<option value="${esc(x.grade)}" ${x === g ? "selected" : ""}>${esc(x.label || x.grade)}</option>`).join("")}</select></label>
      <button class="ghost small" data-action="stdReport" style="flex:0 0 auto">${report ? "Back to checklist" : "Portfolio report"}</button></div>`;
    if (report) {
      return `${head}<section class="sheet"><h2 style="margin-top:0">Portfolio report: ${esc(kid ? kid.name : "Student")}, ${esc(g.label || g.grade)}</h2><p class="muted small">${S.school.start ? `School year starting ${fmt(parse(S.school.start))} · ` : ""}${totDone} of ${tot} standards mastered · Generated ${fmt(today())}</p>
      ${subj.map(({ s, n, d }) => { const rows = (s.standards || []).map((st, i) => { const k = `${pre}:${s.subject}:${i}`; return S.checks[k] ? `<tr><td>${esc(st.text)}</td><td style="white-space:nowrap">${fmt(parse(S.checks[k]))}</td><td class="small">${esc(S.notes[k] || "")}</td></tr>` : ""; }).join(""); return `<h3>${esc(s.subject)} <span class="muted small">${d}/${n}</span></h3>${rows ? `<table><thead><tr><th>Standard</th><th>Mastered</th><th>Evidence</th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="small muted">None marked yet.</p>`}`; }).join("")}</section>`;
    }
    return `${head}<p class="lede" style="margin-bottom:.5rem">${esc(g.overview || "")}</p><p class="muted small">Typical age ${esc(g.typicalAge || "")} · ${totDone} of ${tot} mastered. Check a standard when your child has it, and note your evidence (a work sample, photo, or video) for the portfolio.</p><div class="progress"><span style="width:${tot ? (totDone / tot) * 100 : 0}%"></span></div>
    ${subj.map(({ s, n, d }) => `<details class="more"><summary>${esc(s.subject)}<span class="sub">${d} of ${n} mastered</span></summary><div class="body">
      ${(s.standards || []).map((st, i) => { const k = `${pre}:${s.subject}:${i}`; return `<div class="std-row"><input type="checkbox" data-check="${esc(k)}" ${S.checks[k] ? "checked" : ""} aria-label="Mastered"><div><strong>${esc(st.text)}</strong>${S.checks[k] ? ` <span class="small muted">mastered ${fmtShort(parse(S.checks[k]))}</span>` : ""}${st.howToTeach ? `<div class="how">How to teach: ${esc(st.howToTeach)}</div>` : ""}${st.evidence ? `<div class="how">Evidence idea: ${esc(st.evidence)}</div>` : ""}<input type="text" data-bind="notes.${esc(k)}" value="${esc(S.notes[k] || "")}" placeholder="Our evidence (e.g. Reading video, Oct 3)"></div></div>`; }).join("")}
      ${s.resources && s.resources.length ? `<h4>Resources</h4>${resList(s.resources)}` : ""}${s.books && s.books.length ? `<h4>Books</h4>${bookList(s.books)}` : ""}</div></details>`).join("")}
    <div class="cols" style="margin-top:1.5rem">${g.projects ? `<section class="sheet"><h3 style="margin-top:0">Projects</h3>${checks(`${pre}:projects`, g.projects, { placeholder: "Add a project" })}</section>` : ""}${g.fieldTrips ? `<section class="sheet"><h3 style="margin-top:0">Field trips</h3>${checks(`${pre}:trips`, g.fieldTrips, { placeholder: "Add a field trip" })}</section>` : ""}</div>
    ${para("Showing mastery this year", g.assessment)}
    ${g.grade && /^(9|10|11|12)/.test(g.grade) && C.standards_6_12 && C.standards_6_12.highSchool ? highSchool(C.standards_6_12.highSchool) : ""}`;
  }

  function highSchool(h) {
    return `<h2>High school planning</h2>${h.credits ? `<div class="table-wrap sheet"><table><thead><tr><th>Subject</th><th>Credits</th><th>Notes</th></tr></thead><tbody>${h.credits.map((c) => `<tr><td>${esc(c.subject)}</td><td>${esc(c.credits)}</td><td class="small">${esc(c.notes)}</td></tr>`).join("")}</tbody></table></div>` : ""}
    ${h.fourYearPlan ? `<h3>Four-year plan</h3><div class="cards">${h.fourYearPlan.map((y) => `<div class="card"><h3>${esc(y.year)}</h3>${list(y.courses)}</div>`).join("")}</div>` : ""}
    ${h.transcriptTips ? `<h3>Transcript tips</h3>${list(h.transcriptTips)}` : ""}${para("Running Start", h.runningStart)}${resList(h.tests)}${resList(h.resources)}`;
  }

  // ---------- Shopping ----------
  views.shopping = () => {
    const SH = C.shopping;
    const T = tabs("shopping", [["lists", "Shopping lists"], ["books", "Kids' books by age"], ["toys", "Toys & play by age"], ["tips", "Tips"]]);
    let body = "";
    if (!SH) body = `${soon("The shopping lists")}<h2>My list</h2>${checks("shop:mine", [], { doneWord: "Got", placeholder: "Add anything" })}`;
    else if (T.cur === "lists") {
      const lists = SH.lists || []; const sel = lists.find((l) => l.id === S.ui.shopList) || (S.ui.shopList === "mine" ? null : lists[0]);
      const hideSkip = S.ui.hideSkip;
      body = `<div class="chips">${lists.map((l) => `<button data-action="shopList" data-id="${esc(l.id)}" style="${sel && sel.id === l.id ? "background:var(--evergreen);color:#fff;border-color:var(--evergreen)" : ""}">${esc(l.title)}</button>`).join("")}<button data-action="shopList" data-id="mine" style="${!sel ? "background:var(--evergreen);color:#fff;border-color:var(--evergreen)" : ""}">My own list</button></div>`;
      if (!sel) body += `<h2>My own list</h2>${checks("shop:mine", [], { doneWord: "Got", placeholder: "Add anything" })}`;
      else {
        const items = sel.items || []; const key = `shop:${sel.id}`;
        const got = items.filter((_, i) => S.checks[`${key}:${i}`]).length;
        body += `<h2>${esc(sel.title)}</h2><div class="filters no-print"><label style="display:flex;gap:.4rem;align-items:center"><input type="checkbox" data-action-change="hideSkip" ${hideSkip ? "checked" : ""}> Hide "skip" items</label></div>${progress(got, items.length)}
        <ul class="checks">${items.map((it, i) => it.priority === "skip" && hideSkip ? "" : `<li><label><input type="checkbox" data-check="${key}:${i}" ${S.checks[`${key}:${i}`] ? "checked" : ""}><span><strong>${esc(it.name)}</strong> <span class="pill ${esc(it.priority)}">${esc(it.priority === "must" ? "must have" : it.priority === "nice" ? "nice to have" : "skip")}</span>${it.category ? ` <span class="small muted">${esc(it.category)}</span>` : ""}${it.crunchy ? `<br><span class="small">Natural option: ${esc(it.crunchy)}</span>` : ""}${it.budget ? `<br><span class="small muted">Budget tip: ${esc(it.budget)}</span>` : ""}${it.safety ? `<br><span class="small" style="color:var(--rose)">Safety: ${esc(it.safety)}</span>` : ""}</span><span class="stamp">${S.checks[`${key}:${i}`] ? "Got it" : ""}</span></label></li>`).join("")}</ul>
        <h3>Add your own</h3>${checks(`${key}:own`, [], { doneWord: "Got", placeholder: "Add an item to this list" })}`;
      }
    } else if (T.cur === "books") {
      body = `${(SH.kidsBooks || []).map((b, i) => `<details class="more" ${i === 0 ? "open" : ""}><summary>${esc(b.ageBand)}<span class="sub">${(b.books || []).length} books</span></summary><div class="body">${bookList(b.books)}</div></details>`).join("")}
      <h2>Books for big moments and history themes</h2>${(SH.themeBooks || []).map((b) => `<details class="more"><summary>${esc(b.theme)}<span class="sub">${(b.books || []).length} books</span></summary><div class="body">${bookList(b.books)}</div></details>`).join("")}`;
    } else if (T.cur === "toys") {
      body = (SH.toys || []).map((t) => `<details class="more"><summary>${esc(t.ageBand)}</summary><div class="body"><ul class="res">${(t.ideas || []).map((x) => `<li><span class="t">${esc(x.name)}</span><span>${x.openEnded ? `<span class="k">open-ended</span>` : ""}${x.style && x.style !== "any" ? ` <span class="k">${esc(x.style)}</span>` : ""}</span><span class="n">${esc(x.why)}</span></li>`).join("")}</ul></div></details>`).join("");
    } else {
      body = `${SH.minimalist ? `<section class="sheet"><h2 style="margin-top:0">What you actually need</h2>${list(SH.minimalist)}</section>` : ""}<h2>Registry tips</h2>${list(SH.registryTips)}<h2>Buying secondhand safely</h2>${list(SH.secondhand)}${resList(SH.resources)}`;
    }
    return `<h1>Shopping lists</h1><p class="lede">Must-haves, nice-to-haves, and things to skip, with natural options and safety notes. Add your own items to any list.</p>${T.html}${body}`;
  };

  // ---------- Library ----------
  const SECTION_LABELS = { pregnancy_plus: "Pregnancy & birth", parenting: "Parenting", health: "Health", homeschool_guide: "Homeschool", standards_prek5: "Standards PreK–5", standards_6_12: "Standards 6–12", shopping: "Shopping, books & toys" };
  function collect() {
    const out = []; const seen = new Set();
    const walk = (o, sec) => { if (Array.isArray(o)) o.forEach((x) => walk(x, sec)); else if (o && typeof o === "object") { if (o.title && o.url && !seen.has(o.url + o.title)) { seen.add(o.url + o.title); out.push({ ...o, sec, type: o.author ? "book" : o.type || "link" }); } Object.values(o).forEach((v) => walk(v, sec)); } };
    Object.entries(C).forEach(([k, v]) => walk(v, SECTION_LABELS[k] || k));
    return out;
  }
  views.library = () => {
    const all = collect();
    if (!all.length) return `<h1>Library</h1>${soon("The library of links, articles, videos and books")}`;
    const q = (S.ui.libQ || "").toLowerCase(); const ty = S.ui.libType || ""; const sec = S.ui.libSec || ""; const savedOnly = S.ui.libSaved;
    const types = [...new Set(all.map((r) => r.type))].sort(); const secs = [...new Set(all.map((r) => r.sec))];
    const hits = all.filter((r) => (!ty || r.type === ty) && (!sec || r.sec === sec) && (!savedOnly || S.saved[r.url]) && (!q || `${r.title} ${r.by || ""} ${r.author || ""} ${r.note || ""} ${r.why || ""} ${r.topic || ""}`.toLowerCase().includes(q)));
    return `<h1>Library</h1><p class="lede">Every article, video, website, program, and book in the planner: ${all.length} in all. Star anything to save it to your list.</p>${abLibraryPanel()}
    <div class="filters"><label class="field">Search<input type="text" data-uibind="libQ" value="${esc(S.ui.libQ || "")}" placeholder="e.g. Montessori, sleep, Latin"></label>
    <label class="field">Type<select data-uibind="libType" data-rerender><option value="">All types</option>${types.map((t) => `<option ${ty === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
    <label class="field">Section<select data-uibind="libSec" data-rerender><option value="">All sections</option>${secs.map((t) => `<option ${sec === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
    <label style="display:flex;gap:.4rem;align-items:center;flex:0 0 auto"><input type="checkbox" data-action-change="libSaved" ${savedOnly ? "checked" : ""}> Saved only (${Object.values(S.saved).filter(Boolean).length})</label></div>
    <p class="muted small">${hits.length} result${hits.length === 1 ? "" : "s"}${hits.length > 300 ? ", showing the first 300" : ""}</p>${resList(hits.slice(0, 300).map((r) => ({ ...r, by: r.by || r.author, note: `${r.sec}${r.note || r.why ? " · " + (r.note || r.why) : ""}` })))}`;
  };

  // ---------- Our family ----------
  views.setup = () => {
    const f = S.family;
    const states = D.laws.map((l) => `<option ${l.state === f.state ? "selected" : ""}>${esc(l.state)}</option>`).join("");
    const kids = f.children.map((c, i) => `<div class="row" style="margin-bottom:.5rem"><label class="field">Name<input type="text" value="${esc(c.name)}" data-bind="family.children.${i}.name"></label><label class="field">Birthday or due date<input type="date" value="${esc(c.dob)}" data-bind="family.children.${i}.dob" data-rerender></label><button class="danger small" data-action="removeKid" data-i="${i}" style="flex:0 0 auto;margin-bottom:1rem">Remove</button></div>`).join("");
    return `<h1>Our family</h1><p class="lede">Names, kids, and your state. Life events go on your <a href="#today">life line</a>; appointments go on the <a href="#schedule">Schedule</a>.</p>
    <div class="cols"><section class="sheet"><label class="field">Your name(s)<input type="text" value="${esc(f.names)}" placeholder="Your first name, or both of yours" data-bind="family.names"></label>
      <label class="field">State you live in (for homeschool law)<select data-bind="family.state" data-rerender><option value="">Choose a state</option>${states}</select></label>
      ${dueField("Baby due date (if expecting)", true)}</section>
    <section class="sheet"><h3 style="margin-top:0">Children</h3>${kids || `<p class="muted">No children added yet.</p>`}<button class="ghost" data-action="addKid">Add a child</button></section></div>
    <h2>Back up your planner</h2><p class="muted">Your planner is saved in this browser, and this device also keeps its own backup copies automatically (every change, at most every 10 minutes, plus one a day for 60 days). Download a backup file to keep a copy somewhere else or to move it to another device.</p>
    <section class="sheet" style="margin-bottom:1rem"><h3 style="margin-top:0">Backups on this device</h3><div id="bkList" class="small muted">Loading…</div><p class="small muted" id="bkPersist"></p></section>
    <div class="row" style="max-width:36rem"><button class="ghost" data-action="export">Download backup</button><label class="field" style="margin:0">Restore from backup<input type="file" accept="application/json" data-action-change="import"></label></div>
    <p><button class="ghost small" data-action="sample">See sample data (opens a new tab)</button> <button class="danger small" data-action="reset">Erase everything in this browser</button></p>`;
  };

  function fillBackups() {
    const el = () => document.getElementById("bkList");
    LPBackup.list(KEY).then((rows) => {
      const box = el(); if (!box) return;
      if (!rows.length) { box.textContent = "No backups yet. One is made the next time anything changes."; return; }
      const when = (t) => new Date(t).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
      box.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Saved</th><th>What's in it</th><th></th></tr></thead><tbody>${rows.slice(0, 40).map((r) => { const m = r.sum || {}; return `<tr><td style="white-space:nowrap">${esc(when(r.t))}</td><td>${esc([(m.people || []).join(" & "), (m.kids || []).length ? "kids: " + m.kids.join(", ") : "", `${m.answers || 0} quiz answers`, `${m.events || 0} events`, m.goals ? `${m.goals} goals` : ""].filter(Boolean).join(" · "))}</td><td><button class="ghost small" data-action="bkRestore" data-id="${esc(r.id)}">Restore</button></td></tr>`; }).join("")}</tbody></table></div>`;
    }).catch(() => { const box = el(); if (box) box.textContent = "This browser doesn't allow backups on the device. Use Download backup instead."; });
    LPBackup.persist().then((ok) => { const p = document.getElementById("bkPersist"); if (p) p.textContent = ok ? "This browser has agreed to keep the planner's storage." : "Tip: on iPhone and iPad, add the planner to your Home Screen (Share, then Add to Home Screen). Safari can otherwise clear a website's saved data after about 7 days without a visit."; });
  }

  function fillSample() {
      const t = today(); const maya = uid(); const leo = uid();
      S.family = Object.assign(S.family, { names: "Rocco & Jordan", state: "Washington", weddingDate: iso(addDays(t, -400)), closingDate: iso(addDays(t, 75)), dueDate: iso(addDays(t, 150)), children: [{ id: maya, name: "Maya", dob: iso(addMonths(t, -16)) }, { id: leo, name: "Leo", dob: iso(addMonths(t, -98)) }] });
      S.life = [{ id: uid(), title: "Wedding", date: S.family.weddingDate }, { id: uid(), title: "Leo born", date: iso(addMonths(t, -98)) }, { id: uid(), title: "Maya born", date: iso(addMonths(t, -16)) }, { id: uid(), title: "Buy a home", date: S.family.closingDate }, { id: uid(), title: "Baby due", date: S.family.dueDate }, { id: uid(), title: "Start homeschool co-op", date: iso(new Date(t.getFullYear() + 1, 8, 8)) }];
      S.events.push({ id: uid(), title: "Co-op day", date: iso(mondayOf(t)), time: "9:30 am", cat: "school", repeat: "weekly" }, { id: uid(), title: "Swim lessons (Leo)", date: iso(addDays(mondayOf(t), 3)), time: "4:00 pm", cat: "family", repeat: "weekly" });
      S.school.hoursGoal = "1000"; 
    
    S.family.onboarded = true;
    S.family.partners = [{ id: "p1", name: "Rocco", role: "coparent" }, { id: "p2", name: "Jordan", role: "coparent", added: true }];
    sampleMoney();
    S.isSample = true; // marks example data, so it can never be kept in the real planner
    save();
  }
  function sampleMoney() {
    const t = today(), y = (n) => iso(addMonths(t, n));
    S.money = { job: "nurse and teacher", pay: "112000", payPer: "year", costs: "4600", rent: "1950", saved: "14000",
      debts: [{ name: "Car loan", balance: "13500", rate: "6.9", payment: "330" }, { name: "Credit card", balance: "3200", rate: "23.9", payment: "120" }, { name: "Student loans", balance: "28000", rate: "5.5", payment: "305" }],
      goals: [{ type: "baby", name: "Baby costs", date: S.family.dueDate || y(5), cost: "4000" }, { type: "trip", name: "Family trip", date: y(14), cost: "5000" }, { type: "home", name: "Bigger home", date: y(36), price: "450000", down: "10", rate: "6.8" }] };
  }
  if (SAMPLE && !S.family.onboarded && !S.family.children.length) fillSample();
  if (SAMPLE && S.isSample && !((S.money || {}).goals || []).length) { sampleMoney(); save(); }
  // the example's first parent used to be called Sam: it's Rocco now
  if (SAMPLE) { const p1 = (S.family.partners || []).find((p) => p.id === "p1" && p.name === "Sam"); if (p1) { p1.name = "Rocco"; if (S.family.names === "Sam & Jordan") S.family.names = "Rocco & Jordan"; save(); } }

  // ---------- Get started: just planning, or a big life event? Then fill in the planner ----------
  const IN = () => C.intake;
  function intakeState() { S.intake = S.intake || { path: null, kids: null, events: [], ans: {}, step: "first" }; S.intake.ans = S.intake.ans || {}; return S.intake; }
  const evDef = (id) => (IN().events || []).find((e) => e.id === id);
  const ansMatch = (A, cond) => !cond || Object.entries(cond).every(([q, opts]) => { const v = A[q]; const vs = Array.isArray(v) ? v : v == null ? [] : [v]; return vs.some((x) => opts.includes(x)); });
  function intakeSteps() {
    const I = intakeState(), st = ["first"];
    if (I.path) st.push("kids");
    if (I.path === "event" || I.path === "both") { st.push("events"); I.events.forEach((e) => evDef(e) && st.push("ev:" + e)); }
    if (I.path === "planning" || I.path === "both") st.push("planning");
    if (I.path) st.push("review");
    return st;
  }
  function intakeQ(scope, q, A) {
    const v = A[q.id], name = `${scope}|${q.id}`;
    const btn = (o, on, multi) => `<button class="qopt${q.type === "yesno" ? "" : ""}" aria-pressed="${on}" data-action="inPick" data-k="${esc(name)}" data-o="${esc(o.id)}"${multi ? ` data-multi="1"` : ""}>${esc(o.text)}</button>`;
    let ctl = "";
    if (q.type === "single" || q.type === "yesno") ctl = `<div class="qopts${q.type === "yesno" ? " yn" : ""}">${(q.options || [{ id: "yes", text: "Yes" }, { id: "no", text: "No" }]).map((o) => btn(o, v === o.id)).join("")}</div>`;
    else if (q.type === "multi") ctl = `<div class="qopts">${q.options.map((o) => btn(o, (v || []).includes(o.id), true)).join("")}</div>`;
    else if (q.type === "date") ctl = `<div class="row" style="align-items:center"><input type="date" value="${esc(v && v !== "unknown" ? v : "")}" data-intake="${esc(name)}" aria-label="${esc(q.text)}" style="max-width:14rem">${q.unknown ? `<button class="ghost small" aria-pressed="${v === "unknown"}" data-action="inPick" data-k="${esc(name)}" data-o="unknown">${esc(q.unknown)}</button>` : ""}</div>`;
    else ctl = `<input type="${q.type === "number" ? "number" : "text"}" value="${esc(v || "")}" data-intake="${esc(name)}" aria-label="${esc(q.text)}" style="max-width:24rem">`;
    return `<div class="in-q"><h3>${esc(q.text)}</h3>${q.help ? `<p class="small muted">${esc(q.help)}</p>` : ""}${ctl}</div>`;
  }
  // Work out everything the answers add to the planner (used for the review and for applying)
  function intakePlan() {
    const I = intakeState(), t = today(), out = { family: {}, plansOn: {}, life: [], plans: [], events: [], kids: [], links: [], tips: [] };
    const dated = (anchor, it) => { const d = anchor && it.offsetDays != null ? addDays(anchor, it.offsetDays) : addDays(t, it.fromToday != null ? it.fromToday : 0); return iso(d < t ? t : d); };
    const nextWeekday = (wd) => { const k = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(wd); if (k < 0) return null; const d = addDays(t, ((k - t.getDay() + 7) % 7) || 7); return iso(d); };
    const cal = (c, A, anchor, src) => { if (!ansMatch(A, c.when)) return; let date = null; if (c.weekday) { const wd = A[c.weekday]; if (!wd || wd === "none") return; date = nextWeekday(wd); } else if (c.dateFrom) { const v = A[c.dateFrom]; if (!v || v === "unknown") return; date = v; } else if (c.monthDay) { let d = parse(t.getFullYear() + "-" + c.monthDay); if (d < t) d = parse((t.getFullYear() + 1) + "-" + c.monthDay); date = iso(d); } else date = dated(anchor, c); const title = String(c.title).replace(/\{answer:(\w+)\}/g, (_, q) => A[q] || "your event"); if (date) out.events.push({ title, date, time: c.time || "", cat: c.cat || "family", repeat: c.repeat || "none", src }); };
    const plan = (title, items, A, anchor, src, date) => { const its = (items || []).filter((it) => ansMatch(A, it.when)).map((it) => ({ text: it.text, due: dated(anchor, it) })); out.plans.push({ title, date: date || "", items: its, src }); };
    I.events.forEach((id) => {
      const ev = evDef(id); if (!ev) return; const A = I.ans[id] || {}, src = "intake:" + id;
      const aDate = ev.anchor && A[ev.anchor] && A[ev.anchor] !== "unknown" ? A[ev.anchor] : "", anchor = aDate ? parse(aDate) : null;
      Object.entries(ev.sets || {}).forEach(([path, q]) => { const v = A[q]; if (v && v !== "unknown") out.family[path] = v; });
      if (ev.plan && ev.plan.builtin === "wedding") out.plansOn.wedding = true;
      if (ev.plan && ev.plan.builtin === "home") out.plansOn.home = true;
      if (ev.plan && ev.plan.custom) plan(String(ev.plan.custom.title || ev.label).replace(/\{answer:(\w+)\}/g, (_, q) => A[q] || ev.label), ev.plan.custom.items, A, anchor, src, aDate);
      if (ev.life) { const lt = String(ev.life.title).replace(/\{answer:(\w+)\}/g, (_, q) => A[q] || ""); const ld = A[ev.life.date]; out.life.push({ title: lt || ev.label, date: ld && ld !== "unknown" ? ld : "", src }); }
      let kidDob = false; if (ev.addChild) { const nm = A[ev.addChild.name], dob = A[ev.addChild.dob]; kidDob = !!(dob && dob !== "unknown"); if (nm || kidDob) out.kids.push({ name: nm || "", dob: kidDob ? dob : "" }); }
      // a child with a birthday already gets every checkup on the calendar, so skip the event's own visit reminders
      if (!kidDob) (ev.calendar || []).filter((c) => !(ev.life && c.dateFrom && c.dateFrom === ev.life.date && (!c.repeat || c.repeat === "none"))).forEach((c) => cal(c, A, anchor, src)); // the life line already shows the day itself
      (ev.links || []).forEach((l) => out.links.push(l));
      Object.entries(ev.tips || {}).forEach(([k, tip]) => { const [q, o] = k.split(":"); if (ansMatch(A, { [q]: [o] })) out.tips.push(tip); });
    });
    if (I.path === "planning" || I.path === "both") {
      const P = IN().planning || {}, A = I.ans.planning || {}, O = P.outputs || {}, src = "intake:planning";
      Object.entries(O.life || {}).forEach(([k, l]) => { const [q, o] = k.split(":"); if (ansMatch(A, { [q]: [o] })) out.life.push({ title: l.title, date: "", src }); });
      (O.calendar || []).forEach((c) => cal(c, A, null, src));
      (O.customPlans || []).forEach((cp) => { if (ansMatch(A, cp.when)) plan(cp.title, cp.items, A, null, src); });
      const areas = Object.values(A).flat().filter((x) => typeof x === "string");
      Object.entries(O.links || {}).forEach(([k, l]) => { if (areas.includes(k)) out.links.push(l); });
    }
    const seen = new Set(); out.links = out.links.filter((l) => { const k = l.route + "|" + (l.tab || []).join() + "|" + l.label; return seen.has(k) ? false : seen.add(k); });
    return out;
  }
  function applyIntake() {
    const I = intakeState(), P = intakePlan();
    // re-running replaces what Get started added last time
    S.customPlans = S.customPlans.filter((p) => !(p.src || "").startsWith("intake"));
    S.events = S.events.filter((e) => !(e.src || "").startsWith("intake"));
    S.life = S.life.filter((l) => !(l.src || "").startsWith("intake"));
    Object.entries(P.family).forEach(([path, v]) => { setPath(S, path, v); const m = path.match(/^family\.(weddingDate|closingDate|dueDate)$/); if (m) { syncFamilyToLife(m[1]); if (m[1] === "dueDate") S.family.babyPlanning = false; } });
    Object.assign(S.plansOn, P.plansOn);
    P.life.forEach((l) => { const same = S.life.find((x) => x.title.trim().toLowerCase() === l.title.trim().toLowerCase()); if (same) { if (!same.date && l.date) same.date = l.date; } else S.life.push({ id: uid(), ...l }); });
    P.plans.forEach((p) => S.customPlans.push({ id: uid(), ...p }));
    P.events.forEach((e) => S.events.push({ id: uid(), who: meId(), ...e }));
    P.kids.forEach((k) => { if (!S.family.children.some((c) => c.name && c.name === k.name)) { S.family.children.push({ id: uid(), ...k }); if (k.dob && !S.life.some((l) => l.date === k.dob)) S.life.push({ id: uid(), title: `${k.name || "Baby"} born`, date: k.dob }); } });
    I.done = true; I.step = "done"; I.result = { plans: P.plans.map((p) => p.title), events: P.events.length, life: P.life.length, links: P.links, tips: P.tips };
  }
  views.start = () => {
    const D_ = IN(); if (!D_) return `<h1>Get started</h1><p class="muted">Coming soon.</p>`;
    const I = intakeState(), steps = intakeSteps(); if (!steps.includes(I.step) && I.step !== "done") I.step = "first";
    const idx = steps.indexOf(I.step), nav = (canNext = true) => `<p class="qnav no-print">${idx > 0 ? `<button class="ghost small" data-action="inGo" data-step="${steps[idx - 1]}">Back</button>` : ""} ${canNext && steps[idx + 1] ? `<button class="small" data-action="inGo" data-step="${steps[idx + 1]}">Next</button>` : ""}</p>`;
    const head = (sub) => `<p class="small muted">Get started${sub ? ` · ${esc(sub)}` : ""}${idx >= 0 ? ` · step ${idx + 1} of ${steps.length}` : ""}</p>`;
    if (I.step === "done") {
      const r = I.result || {};
      return `${head()}<h1>${esc((D_.done && D_.done.title) || "You're set up")}</h1><p class="lede">${esc((D_.done && D_.done.text) || "Here's what we added. Change anything any time.")}</p>
        <section class="sheet"><ul>${r.plans && r.plans.length ? `<li>Plans: ${r.plans.map(esc).join(", ")}</li>` : ""}<li>${r.events || 0} calendar ${r.events === 1 ? "event" : "events"}</li><li>${r.life || 0} on your life line</li></ul>
        ${r.tips && r.tips.length ? `<h3>Good to know</h3>${list(r.tips)}` : ""}
        ${r.links && r.links.length ? `<h3>Where to go next</h3><p class="take-as">${r.links.map((l) => `<a class="btn-link alt" href="${esc(l.route)}"${l.tab ? ` data-action="tab" data-tab="${esc(l.tab[0])}" data-val="${esc(l.tab[1])}"` : ""}>${esc(l.label)}</a>`).join("")}</p>` : ""}
        <p><a class="btn-link" href="#today">Go to Today</a> <a href="#schedule">See the calendar</a> · <a href="#plans">See your plans</a></p></section>
        <p class="small"><button class="linklike" data-action="inRedo">Change my answers</button></p>`;
    }
    if (I.step === "first") return `${head()}<h1>${esc(D_.first.question)}</h1><p class="lede">${esc(D_.intro || "")}</p><div class="qopts start-paths">${D_.first.options.map((o) => `<button class="qopt" aria-pressed="${I.path === o.id}" data-action="inPath" data-o="${o.id}"><strong>${esc(o.text)}</strong>${o.sub ? `<span class="small muted">${esc(o.sub)}</span>` : ""}</button>`).join("")}</div>${nav(!!I.path)}`;
    if (I.step === "kids") {
      const K = D_.kids || {}, kids = S.family.children.filter((k) => !k.planning);
      return `${head("your family")}<h1>${esc(K.question || "Do you have children?")}</h1>
        <div class="qopts yn"><button class="qopt" aria-pressed="${I.kids === "yes" || kids.length > 0}" data-action="inKids" data-o="yes">${esc(K.yes || "Yes")}</button><button class="qopt" aria-pressed="${I.kids === "no" && !kids.length}" data-action="inKids" data-o="no">${esc(K.no || "Not yet")}</button></div>
        ${I.kids === "yes" || kids.length ? `<p class="small muted" style="margin-top:1rem">${esc(K.addPrompt || "Add each child: a first name is enough.")}</p>${kids.length ? `<ul class="plain kid-list">${kids.map((k) => `<li>${avatar(k, kidName(k), "sm kid")} <strong>${esc(kidName(k))}</strong>${k.dob ? ` <span class="small muted">${esc(fmt(parse(k.dob)))}</span>` : ""}</li>`).join("")}</ul>` : ""}
          <div class="row" style="max-width:34rem"><label class="field">First name<input type="text" id="inKidName" autocomplete="off"></label><label class="field">Birthday (optional)<input type="date" id="inKidDob"></label></div><p><button class="ghost small" data-action="inKidAdd">+ Add child</button></p>` : ""}
        ${nav(I.kids != null || kids.length > 0)}`;
    }
    if (I.step === "events") return `${head("what's coming up")}<h1>${esc(D_.eventsQuestion || "Which of these is coming up?")}</h1>${/apply/i.test(D_.eventsQuestion || "") ? "" : `<p class="small muted">Pick all that apply.</p>`}<div class="qopts ev-grid">${D_.events.map((e) => `<button class="qopt" aria-pressed="${I.events.includes(e.id)}" data-action="inEvent" data-o="${e.id}"><strong>${esc(e.label)}</strong>${e.sub ? `<span class="small muted">${esc(e.sub)}</span>` : ""}</button>`).join("")}</div>${nav(I.events.length > 0)}`;
    if (I.step.startsWith("ev:")) {
      const ev = evDef(I.step.slice(3)), A = I.ans[ev.id] = I.ans[ev.id] || {};
      const qs = ev.questions.filter((q) => ansMatch(A, q.showIf));
      return `${head(ev.label)}<h1>${esc(ev.label)}</h1>${ev.source ? `<p class="small muted">Based on <a href="${esc(ev.source.url)}" target="_blank" rel="noopener">${esc(ev.source.title)}</a>.</p>` : ""}<section class="sheet in-form">${qs.map((q) => intakeQ(ev.id, q, A)).join("")}</section><p class="small muted">Skip anything you don't know yet.</p>${nav()}`;
    }
    if (I.step === "planning") {
      const P = D_.planning || {}, A = I.ans.planning = I.ans.planning || {};
      return `${head("just planning")}<h1>Let's set up your planner</h1><p class="lede">${esc(P.intro || "")}</p><section class="sheet in-form">${(P.questions || []).filter((q) => ansMatch(A, q.showIf)).map((q) => intakeQ("planning", q, A)).join("")}</section>${nav()}`;
    }
    if (I.step === "review") {
      const P = intakePlan();
      const rows = [
        ...Object.entries(P.family).map(([k, v]) => `<li>${esc({ "family.weddingDate": "Wedding date", "family.closingDate": "Closing or move-in date", "family.dueDate": "Due date", "family.state": "State", "school.start": "Homeschool start" }[k] || k)}: <strong>${/^\d{4}-\d\d-\d\d$/.test(v) ? esc(fmt(parse(v))) : esc(v)}</strong></li>`),
        ...(P.plansOn.wedding ? ["<li>The wedding plan, counted back from your date</li>"] : []), ...(P.plansOn.home ? ["<li>The home-buying plan, counted back from closing</li>"] : []),
        ...P.plans.map((p) => p.items.length ? `<li>A <strong>${esc(p.title)}</strong> plan with ${p.items.length} dated ${p.items.length === 1 ? "task" : "tasks"}</li>` : `<li>A <strong>${esc(p.title)}</strong> plan, ready for your own steps</li>`),
        ...(P.events.length ? [`<li>${P.events.length} calendar ${P.events.length === 1 ? "event" : "events"}: ${P.events.slice(0, 4).map((e) => esc(e.title)).join(", ")}${P.events.length > 4 ? "…" : ""}</li>`] : []),
        ...(P.life.length ? [`<li>On your life line: ${P.life.map((l) => esc(l.title) + (l.date ? ` (${esc(fmt(parse(l.date)))})` : "")).join(", ")}</li>`] : []),
        ...P.kids.map((k) => `<li>A child account for ${esc(k.name || "your baby")}</li>`),
      ];
      return `${head("review")}<h1>Here's what we'll add</h1><section class="sheet">${rows.length ? `<ul>${rows.join("")}</ul>` : `<p class="muted">Nothing to add yet. Go back and answer a few questions, or just open your planner.</p>`}</section>
        <p class="qnav"><button class="ghost small" data-action="inGo" data-step="${steps[idx - 1]}">Back</button> <button data-action="inApply">Add to my planner</button></p>`;
    }
    return "";
  };

  // ---------- Accounts: a profile for every person and child ----------
  const ZODIAC = [["Capricorn", "♑", 1, 19], ["Aquarius", "♒", 2, 18], ["Pisces", "♓", 3, 20], ["Aries", "♈", 4, 19], ["Taurus", "♉", 5, 20], ["Gemini", "♊", 6, 20], ["Cancer", "♋", 7, 22], ["Leo", "♌", 8, 22], ["Virgo", "♍", 9, 22], ["Libra", "♎", 10, 22], ["Scorpio", "♏", 11, 21], ["Sagittarius", "♐", 12, 21], ["Capricorn", "♑", 12, 31]];
  function starSign(isoD) { const d = parse(isoD); if (!d) return null; const m = d.getMonth() + 1, day = d.getDate(); return ZODIAC.find(([, , mm, dd]) => m < mm || (m === mm && day <= dd)) || ZODIAC[0]; }
  const initials = (n) => (n || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
  const avatar = (x, name, cls = "") => x && x.planning && !x.photo ? `<span class="av ${cls} planning" aria-hidden="true">✦</span>` : x && x.photo ? `<img class="av ${cls}" src="${esc(x.photo)}" alt="">` : `<span class="av ${cls}" aria-hidden="true">${esc(initials(name))}</span>`;
  async function hashText(t) {
    try { if (crypto && crypto.subtle) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("lp:" + t)); return "s:" + [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); } } catch {}
    let h = 2166136261; for (const ch of "lp:" + t) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return "f:" + (h >>> 0).toString(16);
  }
  function resizePhoto(file) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onerror = rej; r.onload = () => { const img = new Image(); img.onerror = rej; img.onload = () => { const n = 256, c = document.createElement("canvas"); c.width = c.height = n; const k = Math.min(img.width, img.height); c.getContext("2d").drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, n, n); res(c.toDataURL("image/jpeg", 0.82)); }; img.src = r.result; }; r.readAsDataURL(file); });
  }
  function familyCode() { if (!S.family.code) { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; S.family.code = Array.from({ length: 8 }, () => a[Math.floor(Math.random() * a.length)]).join("").replace(/(.{4})/, "$1-"); save(); } return S.family.code; }
  // Switch which account the planner is showing (asks for the password if that account has one)
  function switchAccount(id, dest, extra) {
    const p = people().find((x) => x.id === id); if (!p) return;
    const go = () => { S.ui.me = p.id; S.ui.quizWho = p.id; S.ui.resultsWho = p.id; S.ui.viewAs = p.id; S.ui.calAll = false; S.ui.sqSel = null; if (extra) extra(); save(); if (dest && location.hash !== dest) location.hash = dest; else rerender(); toast(`Now using the planner as ${personName(p.id)}`); };
    if (p.pw) { const t = prompt(`Password for ${personName(p.id)}`); if (t == null) return; hashText(t).then((h) => (h === p.pw ? go() : toast("That password doesn't match"))); return; }
    go();
  }
  function renderAcct() {
    const slot = document.getElementById("acctSlot"); if (!slot) return;
    slot.onclick = (e) => { const b = e.target.closest('[data-action="switchMe"]'); if (!b) return; e.preventDefault(); setMenu(false); switchAccount(b.dataset.who, b.dataset.go); };
    const ps = people(), me = meId(), p = ps.find((x) => x.id === me), others = ps.filter((x) => x.id !== me), kids = S.family.children;
    slot.innerHTML = `<div class="acct-row"><a class="acct-me" href="#account/${me}">${avatar(p, personName(me))}<span><strong>${esc(personName(me))}</strong><small>${esc(roleLabel(p.role))} · Profile</small></span></a><a class="acct-add" href="#account/new" aria-label="Add an account" title="Add an account">+</a></div>
      ${others.length || kids.length ? `<div class="acct-others">${others.map((o) => `<a href="#today" data-action="switchMe" data-who="${o.id}" data-go="#today" title="Switch to ${esc(personName(o.id))}" aria-label="Switch to ${esc(personName(o.id))}'s account">${avatar(o, personName(o.id), "sm")}</a>`).join("")}${kids.map((k) => `<a href="#account/kid-${k.id}" title="${esc(kidName(k, "Child"))}">${avatar(k, kidName(k, "Child"), "sm kid")}</a>`).join("")}</div>` : ""}`;
  }
  function welcomeView() {
    const step = S.ui.wstep || 1, kids = S.family.children, p1 = people()[0];
    const sampleLink = `<p class="small muted">Just looking around? <button class="linklike" data-action="sample">See it with sample data</button> (opens a new tab, your planner stays blank).</p>`;
    if (step === 1) return `<div class="welcome sheet"><p class="small muted">Step 1 of 2</p><h1>Let's start with your kids</h1>
      <p class="lede">Your planner is built around your children. Each child gets a small account first, and every parent, grandparent or caregiver joins it.</p>
      <p class="small muted">Keep it as light as you like: a first name is enough. The PIN is optional and only used to connect accounts.</p>
      ${kids.length ? `<ul class="plain kid-list">${kids.map((k) => `<li>${avatar(k, kidName(k), "sm kid")} <strong>${esc(kidName(k, "Child"))}</strong>${k.dob ? ` <span class="small muted">${esc(fmt(parse(k.dob)))}</span>` : ""}</li>`).join("")}</ul>` : ""}
      <div class="row" style="max-width:40rem"><label class="field">First name or nickname<input type="text" id="wkName" placeholder="e.g. Maya" autocomplete="off"></label><label class="field">Birthday or due date (optional)<input type="date" id="wkDob"></label><label class="field">PIN (optional)<input type="password" inputmode="numeric" id="wkPin" maxlength="6" placeholder="4–6 digits" autocomplete="off"></label></div>
      <p><button data-action="wAddKid">${kids.length ? "Add another child" : "Add child"}</button> ${kids.length ? `<button class="ghost" data-action="wStep" data-step="2">Next: about you</button>` : ""}</p>
      ${kids.length ? "" : `<div class="planning-box"><p><strong>No kids yet?</strong> Planning a wedding, a home or a family first is great.</p><button class="ghost" data-action="wPlanning">Just planning</button></div>`}
      ${sampleLink}<p class="small"><button class="linklike" data-action="wDone">Skip setup</button></p></div>`;
    return `<div class="welcome sheet"><p class="small muted">Step 2 of 2</p><h1>Now you</h1>
      <p class="lede">${kids.length ? (kids.every((k) => k.planning) ? `You're just planning: your family is saved under the code ${kids.map((k) => esc(k.code)).join(", ")}, with no child details.` : `You're joining ${kids.filter((k) => !k.planning).map((k) => esc(kidName(k, "your child"))).join(" and ")}'s family planner.`) : "Your planner, ready when you are."} Fill in only what you want, and change it any time from the menu.</p>
      <div class="row" style="max-width:40rem"><label class="field">Your name<input type="text" value="${esc(p1.name || "")}" data-bind="family.partners.0.name" placeholder="Parent 1"></label><label class="field">You are a<select data-bind="family.partners.0.role">${roles().map(([id, l]) => `<option value="${id}" ${p1.role === id ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label></div>
      <p><button data-action="wDone">Open my planner</button> <button class="ghost" data-action="wStep" data-step="1">Back</button></p>
      <p class="small muted">Add a photo, birthday, email and more from your profile in the menu. Use the + next to your name to add another parent, a grandparent, an aunt or uncle, or another child.</p></div>`;
  }
  views.account = (param) => {
    const ps = people(), kids = S.family.children;
    if (!param || param === "new") {
      return `<h1>Add an account</h1><p class="lede">Accounts are built around your kids: each child has an account, and every parent figure joins that child's family. Everyone gets their own quizzes and results, and they all combine.</p>
        <div class="cols"><section class="sheet"><h2 style="margin-top:0">A parent or caregiver</h2><p class="small muted">A second parent (same home or another home), a step-parent, grandparent, aunt or uncle, nanny, or anyone who helps raise ${kids.length ? kids.map((k) => esc(kidName(k, "your child"))).join(" and ") : "your kids"}.</p>
          <p class="add-people">${[["coparent", "Parent"], ["otherHome", "Parent in another home"], ["stepparent", "Step-parent"], ["grandparent", "Grandparent"], ["relative", "Aunt or uncle"], ["caregiver", "Nanny or caregiver"], ["other", "Someone else"]].map(([r, l]) => `<button class="ghost small" data-action="personAdd" data-role="${r}" data-go="1">+ ${l}</button>`).join("")}</p></section>
        <section class="sheet"><h2 style="margin-top:0">A child</h2><p class="small muted">Just a first name is enough. Add a birthday later for milestones and checkups.</p><button data-action="kidAcctNew">+ Add a child</button> <button class="ghost" data-action="kidAcctNew" data-planning="1">Just planning</button><p class="small muted" style="margin-top:.5rem">Just planning saves no child details, only a random code.</p></section></div>
        <h2>Everyone in this planner</h2><ul class="plain acct-list">${ps.map((p) => `<li><a href="#account/${p.id}">${avatar(p, personName(p.id), "sm")} ${esc(personName(p.id))}</a> <span class="small muted">${esc(roleLabel(p.role))}${p.id === meId() ? " · using the planner now" : ""}</span></li>`).join("")}${kids.map((k) => `<li><a href="#account/kid-${k.id}">${avatar(k, kidName(k, "Child"), "sm kid")} ${esc(kidName(k, "Unnamed child"))}</a> <span class="small muted">Child</span></li>`).join("")}</ul>`;
    }
    if (param.startsWith("kid-")) {
      const i = kids.findIndex((k) => k.id === param.slice(4)), k = kids[i];
      if (!k) return `<h1>Child not found</h1><p><a href="#account/new">Add an account</a></p>`;
      return `<p class="no-print"><a href="#account/new">All accounts</a></p><div class="profile-head">${avatar(k, kidName(k, "Child"), "lg kid")}<div><h1 style="margin:0">${esc(kidName(k, "New child"))}</h1><p class="small muted">Child account</p></div></div>
        <section class="sheet profile-form"><p class="small muted">Keep it as light as you like. The PIN is optional and only used to connect accounts.</p>
          ${k.planning ? `<div class="planning-box"><p><strong>Just planning.</strong> No child details are saved: this account is only the code <strong class="plan-code">${esc(k.code)}</strong>.</p><button class="ghost small" data-action="kidPlanning" data-kid="${k.id}" data-on="0">Add a child's name instead</button></div>`
          : `<div class="row"><label class="field">First name or nickname<input type="text" value="${esc(k.name)}" data-bind="family.children.${i}.name" data-rerender></label><label class="field">Birthday or due date (optional)<input type="date" value="${esc(k.dob)}" data-bind="family.children.${i}.dob" data-rerender></label></div>
          <p><button class="ghost small" data-action="kidPlanning" data-kid="${k.id}" data-on="1">Just planning</button> <span class="small muted">No child yet? Use a random code instead of a name.</span></p>`}
          <div class="row"><label class="field">Photo (optional)<input type="file" accept="image/*" data-action-change="photo" data-kid="${k.id}"></label>${k.photo ? `<button class="ghost small" data-action="photoDel" data-kid="${k.id}">Remove photo</button>` : ""}</div>
          <div class="row"><label class="field">PIN (optional)<input type="password" inputmode="numeric" maxlength="6" placeholder="${k.pin ? "PIN is set. Type a new one to change it" : "4–6 digits"}" data-action-change="setPin" data-kid="${k.id}" autocomplete="off"></label>${k.pin ? `<button class="ghost small" data-action="pinDel" data-kid="${k.id}">Remove PIN</button>` : ""}</div>
          <p class="small">Family code: <strong>${esc(familyCode())}</strong>. <span class="muted">For connecting accounts on other phones once online accounts exist. For now, add everyone on this device, or share a backup file from Our family.</span></p></section>
        <p><a class="btn-link" href="#kids" data-action="kid" data-id="${k.id}">Open ${esc(kidName(k, "their"))} page: who they are, Help me decide, milestones</a></p>
        <p><button class="danger small" data-action="kidAcctDel" data-i="${i}">Remove this child</button></p>`;
    }
    const i = ps.findIndex((p) => p.id === param), p = ps[i];
    if (!p) return `<h1>Account not found</h1><p><a href="#account/new">Add an account</a></p>`;
    const sign = starSign(p.dob), isMe = p.id === meId(), nm = personName(p.id);
    return `<p class="no-print"><a href="#account/new">All accounts</a></p><div class="profile-head">${avatar(p, nm, "lg")}<div><h1 style="margin:0">${esc(nm)}</h1><p class="small muted">${esc(roleLabel(p.role))}${sign ? ` · ${sign[1]} ${sign[0]}` : ""}</p></div></div>
      ${isMe ? `<p class="chip ok" style="display:inline-block">You're using the planner as ${esc(nm)}</p>` : `<p><button data-action="switchMe" data-who="${p.id}">Use the planner as ${esc(nm)}</button></p>`}
      <section class="sheet profile-form">
        <div class="row"><label class="field">Name<input type="text" value="${esc(p.name || "")}" data-bind="family.partners.${i}.name" data-rerender placeholder="${esc(nm)}"></label><label class="field">Last name (optional)<input type="text" value="${esc(p.lastName || "")}" data-bind="family.partners.${i}.lastName" data-rerender placeholder="Used for “The ___ Family”"></label><label class="field">Role<select data-bind="family.partners.${i}.role" data-rerender>${roles().map(([id, l]) => `<option value="${id}" ${p.role === id ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label></div>
        <div class="row"><label class="field">Photo<input type="file" accept="image/*" data-action-change="photo" data-who="${p.id}"></label>${p.photo ? `<button class="ghost small" data-action="photoDel" data-who="${p.id}">Remove photo</button>` : ""}</div>
        <div class="row"><label class="field">Date of birth<input type="date" value="${esc(p.dob || "")}" data-bind="family.partners.${i}.dob" data-rerender></label><div class="field"><span>Star sign</span><p class="star">${sign ? `${sign[1]} ${sign[0]}` : `<span class="muted">Add a birthday</span>`}</p></div></div>
        <div class="row"><label class="field">Email (optional)<input type="email" value="${esc(p.email || "")}" data-bind="family.partners.${i}.email" autocomplete="email"></label>
          <label class="field">Password (optional)<input type="password" placeholder="${p.pw ? "Password is set. Type a new one to change it" : "Leave blank for none"}" data-action-change="setPw" data-who="${p.id}" autocomplete="new-password"></label></div>
        ${p.pw ? `<p class="small">Password set. <button class="linklike" data-action="pwDel" data-who="${p.id}">Remove password</button></p>` : ""}
        <p class="small muted">A password locks switching to this account on this device. It isn't an online login: everything stays in this browser.</p>
        <h3>More about ${esc(nm)}</h3>
        ${(p.details || []).map((d, j) => `<div class="row detail-row"><label class="field">Detail<input type="text" value="${esc(d.label)}" data-bind="family.partners.${i}.details.${j}.label" placeholder="e.g. Phone, work schedule, allergies"></label><label class="field">Value<input type="text" value="${esc(d.value)}" data-bind="family.partners.${i}.details.${j}.value"></label><button class="danger small" data-action="detailDel" data-who="${p.id}" data-j="${j}">Remove</button></div>`).join("")}
        <button class="ghost small" data-action="detailAdd" data-who="${p.id}">+ Add a detail</button></section>
      <h2>${esc(nm)}'s quizzes</h2><ul class="plain">${quizDefs().filter((d) => d.perPartner && !d.perChild).map((d) => { const c = quizCtx(d.id, { who: p.id }), st = quizStatus(c); return `<li><a href="${d.id === "style" ? "#parenting" : "#quizzes/" + d.id}" data-action="takeAs" data-who="${p.id}" data-quizid="${d.id}">${esc(c.title)}</a> <span class="small muted">${!st.started ? "not started" : st.conf.locked ? "locked in" : st.conf.conf + "% sure"}</span></li>`; }).join("")}</ul>
      <p>${p.id === meId() ? `<a href="#results">See my results</a> · <a href="#quizzes/together">Combined results</a>` : `<button data-action="switchMe" data-who="${p.id}" data-go="#today">Switch to ${esc(nm)}'s account</button>`}</p>
      ${i ? `<p><button class="danger small" data-action="personDel" data-id="${p.id}">Remove this account</button></p>` : ""}`;
  };


  // =============== Safeguards: so a planner can't go missing quietly ===============
  const MAIN_URL = "https://sarahtw1020-code.github.io/life-planner-app/";
  const isTestCopy = () => location.protocol === "file:" || /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname);
  let RESCUE = null;
  function checkRescue() {
    if (SAMPLE || !window.LPBackup) return;
    LPBackup.best(KEY).then((b) => {
      if (!b) return; const W = LPBackup.weight, now = W(LPBackup.summary(S)), was = W(b.sum);
      RESCUE = was >= 10 && now < was / 2 ? b : null; if (RESCUE) rerender();
    }).catch(() => {});
  }
  function safetyBar(route) {
    if (SAMPLE) return "";
    let h = "";
    if (isTestCopy()) h += `<div class="note safety no-print"><strong>This is a test copy on this computer, not your main planner.</strong> Anything entered here, like quiz answers, stays only in this browser at this address. Use <a href="${MAIN_URL}">your main planner</a> for real answers.</div>`;
    if (RESCUE && S.ui.rescueSkip !== RESCUE.id) { const m = RESCUE.sum || {};
      h += `<div class="note safety no-print"><strong>This planner has less in it than a backup on this device.</strong> Backup from ${esc(new Date(RESCUE.t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }))}: ${esc([(m.people || []).join(" & "), (m.kids || []).length ? "kids: " + m.kids.join(", ") : "", `${m.answers || 0} quiz answers`, `${m.events || 0} events`].filter(Boolean).join(", "))}.
        <p><button data-action="bkRestore" data-id="${esc(RESCUE.id)}">Restore that backup</button> <button class="ghost small" data-action="rescueSkip">Not now</button></p></div>`; }
    const W = window.LPBackup ? LPBackup.weight(LPBackup.summary(S)) : 0, last = parse(S.ui.lastExport), snooze = parse(S.ui.exportSnooze);
    if ((route === "today" || route === "setup") && W >= 10 && !isTestCopy() && (!last || today() - last > 14 * 864e5) && !(snooze && snooze > today()))
      h += `<div class="note safety no-print">Save a copy of your planner to Files or iCloud every couple of weeks. Browsers can clear a website's saved data. ${last ? `Last copy: ${fmtShort(last)}.` : "No copy saved yet."}
        <p><button data-action="export">Download backup</button> <button class="ghost small" data-action="exportSnooze">Remind me next week</button></p></div>`;
    return h;
  }

  // =============== Router & events ===============
  function render() {
    const [route, ...rest] = (location.hash.slice(1) || "today").split("/"), param = rest.join("/");
    const view = views[route] || views.today;
    // child-first setup for a brand-new planner (stays up until finished or skipped)
    if (!SAMPLE && !S.family.onboarded && !S.ui.wstep && !S.family.children.length && !people()[0].name && !(S.life || []).length && !S.events.length) S.ui.wstep = 1;
    const needsWelcome = !SAMPLE && route === "today" && !S.family.onboarded && S.ui.wstep;
    main.innerHTML = (SAMPLE ? `<div class="sample-bar no-print"><span><strong>Sample data.</strong> This tab is just for looking around; nothing here touches your planner.</span><span><button class="ghost small" data-action="sampleReset">Reset sample</button> <button class="small" data-action="sampleLeave">Leave sample</button></span></div>` : "")
      + safetyBar(route) + (needsWelcome ? welcomeView() : view(param ? decodeURIComponent(param) : undefined));
    renderAcct();
    if (route === "setup" && window.LPBackup && !SAMPLE) fillBackups();
    renderMyTabs(); const navRoute = route === "plan" ? "plans" : route === "account" ? "acct" : route === "tab" ? "tab:" + rest[0] : route;
    document.querySelectorAll("[data-route]").forEach((a) => { if (a.dataset.route === navRoute) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    document.title = `${document.querySelector(`[data-route="${CSS.escape(navRoute)}"]`)?.textContent || "Today"} · Life Planner`;
  }
  function rerender(sel) { const y = scrollY; render(); scrollTo(0, y); if (sel) main.querySelector(sel)?.focus(); }
  const rail = document.querySelector(".rail"), menuBtn = document.getElementById("menuBtn");
  function setMenu(open) { rail.classList.toggle("open", open); menuBtn.setAttribute("aria-expanded", open); menuBtn.textContent = open ? "Close" : "Menu"; document.body.classList.toggle("menu-open", open); }
  menuBtn.addEventListener("click", () => setMenu(!rail.classList.contains("open")));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && rail.classList.contains("open")) { setMenu(false); menuBtn.focus(); } });
  window.addEventListener("hashchange", () => { setMenu(false); S.ui.peek = null; render(); main.focus({ preventScroll: true }); scrollTo(0, 0); });

  function addCustom(key, input) {
    const v = (input && input.value || "").trim(); if (!v) return;
    (S.custom[key] = S.custom[key] || []).push(v); save(); rerender(`[data-addto="${CSS.escape(key)}"]`); toast("Added");
  }

  main.addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.check) { if (el.checked) S.checks[el.dataset.check] = iso(today()); else delete S.checks[el.dataset.check]; save(); rerender(`[data-check="${CSS.escape(el.dataset.check)}"]`); return; }
    if (el.dataset.life) { if (el.type === "date" && el.value && +el.value.slice(0, 4) < 1900) return; const it = S.life.find((x) => x.id === el.dataset.life); if (it) { it[el.dataset.lf] = el.value; syncLifeToFamily(it); save(); } return; }
    if (el.dataset.bp !== undefined && el.type === "radio") { S.birthPlan[el.dataset.bp] = el.value; save(); toast("Saved"); return; }
    if (el.dataset.bpm) { const a = new Set(S.birthPlan[el.dataset.bpm] || []); el.checked ? a.add(el.value) : a.delete(el.value); S.birthPlan[el.dataset.bpm] = [...a]; save(); toast("Saved"); return; }
    if (el.dataset.quiz) { S.quiz[el.dataset.quiz] = +el.value; save(); rerender(`[name="q${el.dataset.quiz}"]:checked`); return; }
    if (el.dataset.fav) { S.favStyles[el.dataset.fav] = el.checked; save(); toast(el.checked ? "Added to your approach" : "Removed"); return; }
    if (el.dataset.uibind) { S.ui[el.dataset.uibind] = el.value; save(); rerender(`[data-uibind="${el.dataset.uibind}"]`); return; }
    if (el.dataset.bind) {
      // Date boxes: typing a year fires "change" after each digit (0002, 0020, 0200...). Wait for a real year,
      // and redraw only after you leave the box so typing isn't interrupted.
      const isDate = el.type === "date";
      if (isDate && el.value && +el.value.slice(0, 4) < 1900) return;
      setPath(S, el.dataset.bind, el.value); { const km = el.dataset.bind.match(/^family\.children\.(\d+)\.(name|dob)$/); if (km && el.value) { const k = S.family.children[+km[1]]; if (k) k.planning = false; } } const fb = el.dataset.bind.match(/^family\.(weddingDate|closingDate|dueDate)$/); if (fb) syncFamilyToLife(fb[1]); if (el.dataset.absync !== undefined) abSyncLife(); save();
      if (el.dataset.rerender !== undefined) { if (isDate && document.activeElement === el) el.dataset.pending = "1"; else rerender(`[data-bind="${CSS.escape(el.dataset.bind)}"]`); }
      toast("Saved"); return;
    }
    if (el.dataset.intake) { if (el.type === "date" && el.value && +el.value.slice(0, 4) < 1900) return; const [scope, qid] = el.dataset.intake.split("|"), I = intakeState(); (I.ans[scope] = I.ans[scope] || {})[qid] = el.value || null; save(); return; }
    const ac = el.dataset.actionChange;
    if (ac === "photo" && el.files && el.files[0]) { const x = el.dataset.kid ? S.family.children.find((k) => k.id === el.dataset.kid) : people().find((p) => p.id === el.dataset.who); resizePhoto(el.files[0]).then((u) => { if (x) { x.photo = u; save(); rerender(); toast("Photo added"); } }).catch(() => toast("That picture couldn't be read")); return; }
    if (ac === "setPw" || ac === "setPin") { const v = el.value; if (!v) return; if (ac === "setPin" && !/^\d{4,6}$/.test(v)) { toast("PIN should be 4–6 digits"); return; } const x = ac === "setPin" ? S.family.children.find((k) => k.id === el.dataset.kid) : people().find((p) => p.id === el.dataset.who); hashText(v).then((h) => { if (!x) return; if (ac === "setPin") x.pin = h; else x.pw = h; el.value = ""; save(); rerender(); toast(ac === "setPin" ? "PIN saved" : "Password saved"); }); return; }
    if (ac === "calAll") { S.ui.calAll = el.checked; save(); rerender(); return; }
    if (ac === "calTasks") { S.ui.calTasks = el.checked; save(); rerender(); }
    else if (ac === "hideSkip") { S.ui.hideSkip = el.checked; save(); rerender(); }
    else if (ac === "libSaved") { S.ui.libSaved = el.checked; save(); rerender(); }
    else if (ac === "abOnLine") { const P = AB(); if (P) { P.onLine = P.onLine || {}; P.onLine[el.dataset.i] = el.checked; abSyncLife(); save(); rerender(); } }
    else if (ac === "blkFlag") { setPath(S, el.dataset.path, el.checked); save(); rerender(); }
    else if (ac === "blkAddFile" && el.files.length && window.LPFiles) { const tag = el.dataset.tag; Promise.all([...el.files].map((f) => LPFiles.add(tag, f.name, f, f.type))).then(() => { delete FILEC[tag]; rerender(); toast("Document added"); }).catch(() => toast("This browser wouldn't store that document")); }
    else if (ac === "abImport" && el.files[0]) el.files[0].text().then(abImport);
    else if (ac === "abAddDoc" && el.files.length && window.LPFiles) Promise.all([...el.files].map((f) => LPFiles.add("abroad", f.name, f, f.type))).then(() => { ABIG = null; rerender(); toast("Document added"); }).catch(() => toast("This browser wouldn't store that document"));
    else if (ac === "import" && el.files[0]) el.files[0].text().then((txt) => { try { S = Object.assign(blank(), JSON.parse(txt)); S.ui = Object.assign(blank().ui, S.ui || {}); if (!S.life) seedLife(); save(); render(); toast("Backup restored"); } catch { toast("That file isn't a Life Planner backup"); } });
  });

  main.addEventListener("focusout", (e) => {
    if (e.target.dataset && e.target.dataset.pending) { delete e.target.dataset.pending; setTimeout(() => { const f = document.activeElement, sel = f && f !== document.body && f.dataset && f.dataset.bind ? `[data-bind="${CSS.escape(f.dataset.bind)}"]` : null; rerender(sel); }, 0); }
    const el = e.target; if (!el.matches || !el.matches("[data-edittitle]")) return;
    const v = el.textContent.replace(/\s+/g, " ").trim(), p = me();
    if (el.dataset.edittitle === "family") { const f = S.family, next = !v || v === familyTitle() && !f.familyTitle ? "" : v; if (next !== (f.familyTitle || "")) { f.familyTitle = next; save(); toast(next ? "Family name saved" : "Family name reset"); rerender(); } return; }
    const next = !v || v === autoHi() ? "" : v;
    if (next !== (p.title || "")) { p.title = next; save(); toast(next ? "Title saved" : "Title reset"); rerender(); }
  });
  main.addEventListener("keydown", (e) => {
    const el = e.target; if (!el.matches || !el.matches("[data-edittitle]")) return;
    if (e.key === "Enter") { e.preventDefault(); el.blur(); }
    if (e.key === "Escape") { el.textContent = el.dataset.edittitle === "family" ? familyTitle() : (me() || {}).title || autoHi(); el.blur(); }
  });
  main.addEventListener("paste", (e) => {
    if (!e.target.matches || !e.target.matches("[data-edittitle]")) return;
    e.preventDefault(); document.execCommand("insertText", false, (e.clipboardData.getData("text/plain") || "").replace(/\s+/g, " "));
  });
  main.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.bp !== undefined && el.tagName === "TEXTAREA") { S.birthPlan[el.dataset.bp] = el.value; save(); return; }
    if (el.dataset.bind && (el.tagName === "TEXTAREA" || el.type === "text")) { setPath(S, el.dataset.bind, el.value); save(); return; }
    if (el.dataset.uibind && el.type === "text") { S.ui[el.dataset.uibind] = el.value; save(); clearTimeout(main.t); main.t = setTimeout(() => { const pos = el.selectionStart; rerender(`[data-uibind="${el.dataset.uibind}"]`); const n = main.querySelector(`[data-uibind="${el.dataset.uibind}"]`); if (n) n.setSelectionRange(pos, pos); }, 250); }
  });

  main.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const el = e.target;
    if (el.dataset.addto) { e.preventDefault(); addCustom(el.dataset.addto, el); }
    else if (el.dataset.addlife !== undefined) { e.preventDefault(); main.querySelector('[data-action="lifeAdd"]:not([data-title])').click(); }
    else if (el.dataset.addplan !== undefined) { e.preventDefault(); main.querySelector('[data-action="planAdd"]').click(); }
    else if (el.dataset.blkadd !== undefined) { e.preventDefault(); main.querySelector(`[data-action="blkItemAdd"][data-path="${CSS.escape(el.dataset.blkadd)}"]`).click(); }
    else if (el.dataset.newtab !== undefined) { e.preventDefault(); main.querySelector('[data-action="tabCreate"]').click(); }
    else if (el.dataset.addcp !== undefined) { e.preventDefault(); main.querySelector(`[data-action="cpAdd"][data-i="${el.dataset.addcp}"]`).click(); }
    else if (el.classList.contains("day")) { el.click(); }
  });

  // Master's abroad: remember which sections are open, and draw a section's contents only once it's opened
  main.addEventListener("toggle", (e) => { const d = e.target; if (!d.dataset || !d.dataset.abdet) return; const id = d.dataset.abdet;
    if (d.open && !abOpenSet.has(id)) { abOpenSet.add(id); rerender(); } else if (!d.open && abOpenSet.has(id)) abOpenSet.delete(id); }, true);
  main.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]"); if (!b) return;
    const a = b.dataset.action;
    if (a === "addItem") { addCustom(b.dataset.key, main.querySelector(`[data-addto="${CSS.escape(b.dataset.key)}"]`)); return; }
    if (a === "delItem") { e.preventDefault(); const arr = S.custom[b.dataset.key] || []; const j = +b.dataset.j; delete S.checks[`${b.dataset.key}:c${j}:${arr[j]}`]; arr.splice(j, 1); }
    else if (a === "tab") { S.ui.tab[b.dataset.tab] = b.dataset.val; if (b.tagName === "A") { save(); if (location.hash.split("/")[0] !== b.getAttribute("href")) return; e.preventDefault(); } }
    else if (a === "save") { S.saved[b.dataset.url] = !S.saved[b.dataset.url]; toast(S.saved[b.dataset.url] ? "Saved to your library" : "Removed from your library"); }
    else if (a === "editLine") { S.ui.editLine = !S.ui.editLine; }
    else if (a === "lifeAdd") { const inp = main.querySelector("[data-addlife]"); const title = b.dataset.title || (inp && inp.value.trim()); if (!title) return; S.life.push({ id: uid(), title, date: "" }); S.ui.editLine = true; toast(`Added “${title}”. Give it a date.`); }
    else if (a === "lifeDel") { S.life = S.life.filter((x) => x.id !== b.dataset.id); }
    else if (a === "calMove") { const n = +b.dataset.n; const t = today(); const cur = S.ui.calMonth ? parse(S.ui.calMonth + "-01") : new Date(t.getFullYear(), t.getMonth(), 1); const d = n === 0 ? new Date(t.getFullYear(), t.getMonth(), 1) : new Date(cur.getFullYear(), cur.getMonth() + n, 1); S.ui.calMonth = iso(d).slice(0, 7); }
    else if (a === "calRefresh") { const n = calRefresh(); toast(n ? `Refreshed: cleared ${n} old or doubled ${n === 1 ? "item" : "items"}` : "Refreshed: everything is up to date"); }
    else if (a === "calEdit") { S.ui.calEdit = !S.ui.calEdit; }
    else if (a === "calRemove") { toast(calRemove(b.dataset.key)); }
    else if (a === "calUnhide") { S.calHidden = []; toast("Everything is back on the calendar"); }
    else if (a === "calIcs") { const blob = new Blob([icsText()], { type: "text/calendar" }); const u = URL.createObjectURL(blob); const l = document.createElement("a"); l.href = u; l.download = "life-planner.ics"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast("Downloaded life-planner.ics: open it to add to Apple Calendar"); return; }
    else if (a === "pickDay") { S.ui.newDate = b.dataset.date; save(); rerender("#evTitle"); return; }
    else if (a === "evAdd") { const v = (id) => main.querySelector(id).value.trim(); if (!v("#evTitle") || !v("#evDate")) { toast("Add a name and a date"); return; } S.events.push({ id: uid(), who: meId(), title: v("#evTitle"), date: v("#evDate"), time: v("#evTime"), cat: v("#evCat"), repeat: v("#evRepeat"), notes: v("#evNotes") }); S.ui.newDate = null; toast("Event added"); }
    else if (a === "planToggle") { const id = b.dataset.id; const on = S.plansOn[id] !== false && (S.plansOn[id] || (id === "wedding" ? S.family.weddingDate : S.family.closingDate)); S.plansOn[id] = !on; }
    else if (a === "planAdd") { const inp = main.querySelector("[data-addplan]"); const t = inp.value.trim(); if (!t) return; const id = uid(); S.customPlans.push({ id, title: t, date: "", items: [] }); save(); location.hash = `#plan/${id}`; return; }
    else if (a === "planDelete") { if (!confirm("Delete this plan and its tasks?")) return; S.customPlans.splice(+b.dataset.i, 1); save(); location.hash = "#plans"; return; }
    else if (a === "cpAdd") { const i = +b.dataset.i; const inp = main.querySelector(`[data-addcp="${i}"]`); const t = inp.value.trim(); if (!t) return; (S.customPlans[i].items = S.customPlans[i].items || []).push({ text: t, due: "" }); save(); rerender(`[data-addcp="${i}"]`); return; }
    else if (a === "cpDel") { S.customPlans[+b.dataset.i].items.splice(+b.dataset.j, 1); }
    else if (a === "pmonth") { S.ui.pmonth = +b.dataset.m; }
    else if (a === "bpSummary") { S.ui.bpSummary = !S.ui.bpSummary; }
    else if (a === "quizReset") { S.quiz = {}; }
    else if ((a === "takeAs" || a === "takeChild") && b.dataset.who && b.dataset.who !== meId()) { e.preventDefault(); switchAccount(b.dataset.who, b.getAttribute("href"), () => { if (b.dataset.child) S.ui.quizChild = b.dataset.child; if (b.dataset.quizid === "style") S.ui.tab.parenting = "quiz"; }); return; }
    else if (a === "takeAs") { S.ui.quizWho = b.dataset.who; S.ui.sqSel = null; if (b.dataset.quizid === "style") S.ui.tab.parenting = "quiz"; save(); return; }
    else if (a === "resSwitch") { if (b.dataset.to === "combined") { if (S.ui.resultsWho) S.ui.viewAs = S.ui.resultsWho; save(); location.hash = "#quizzes/together"; } else { if (S.ui.viewAs) S.ui.resultsWho = S.ui.viewAs; save(); location.hash = "#results"; } return; }
    else if (a === "resultsWho") { S.ui.resultsWho = b.dataset.who; }
    else if (a === "takeChild") { S.ui.quizWho = b.dataset.who; S.ui.quizChild = b.dataset.child; S.ui.sqSel = null; save(); return; }
    else if (a === "babyPlanning") {
      const on = b.dataset.on === "1"; S.family.babyPlanning = on;
      if (on) { S.family.dueDate = ""; const it = S.life.find((x) => lifeMatch(x.title)[2] === "dueDate"); if (it) it.date = ""; else S.life.push({ id: uid(), title: "Baby due", date: "" }); toast("Just planning: no date needed"); }
    }
    else if (a && a.startsWith("in") && ["inPath", "inKids", "inKidAdd", "inEvent", "inGo", "inPick", "inApply", "inRedo"].includes(a)) {
      const I = intakeState();
      if (a === "inPath") { I.path = b.dataset.o; I.step = "kids"; }
      else if (a === "inKids") { I.kids = b.dataset.o; if (b.dataset.o === "no") { I.step = intakeSteps()[intakeSteps().indexOf("kids") + 1]; } }
      else if (a === "inKidAdd") { const nm = main.querySelector("#inKidName").value.trim(), dob = main.querySelector("#inKidDob").value; if (!nm) { toast("Add a first name"); return; } S.family.children = S.family.children.filter((k) => !k.planning || k.name); S.family.children.push({ id: uid(), name: nm, dob }); if (dob) S.life.push({ id: uid(), title: `${nm} born`, date: dob }); I.kids = "yes"; save(); rerender("#inKidName"); toast(`${nm} added`); return; }
      else if (a === "inEvent") { const o = b.dataset.o; I.events = I.events.includes(o) ? I.events.filter((x) => x !== o) : [...I.events, o]; const order = (IN().events || []).map((e) => e.id); I.events.sort((x, y) => order.indexOf(x) - order.indexOf(y)); }
      else if (a === "inGo") { I.step = b.dataset.step; save(); rerender(); scrollTo(0, 0); return; }
      else if (a === "inPick") { const [scope, qid] = b.dataset.k.split("|"), A = I.ans[scope] = I.ans[scope] || {}, o = b.dataset.o; if (b.dataset.multi) { const cur = A[qid] || []; A[qid] = cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o]; } else A[qid] = A[qid] === o ? null : o; }
      else if (a === "inApply") { applyIntake(); save(); rerender(); scrollTo(0, 0); toast("Added to your planner"); return; }
      else if (a === "inRedo") { I.step = "first"; I.done = false; }
    }
    else if (a === "wAddKid") {
      const nm = (main.querySelector("#wkName") || {}).value?.trim(), dob = (main.querySelector("#wkDob") || {}).value || "", pin = (main.querySelector("#wkPin") || {}).value || "";
      if (!nm) { toast("Add a first name or nickname"); main.querySelector("#wkName")?.focus(); return; }
      const k = { id: uid(), name: nm, dob }; S.family.children.push(k); if (dob) S.life.push({ id: uid(), title: `${nm} born`, date: dob });
      if (pin) { hashText(pin).then((h) => { k.pin = h; save(); }); }
      save(); rerender("#wkName"); toast(`${nm} added`); return;
    }
    else if (a === "wStep") { S.ui.wstep = +b.dataset.step; }
    else if (a === "wPlanning") { S.family.planningKids = true; S.family.babyPlanning = true; S.family.children.push({ id: uid(), name: "", dob: "", planning: true, code: planCode() }); S.ui.wstep = 2; }
    else if (a === "kidPlanning") { const k = S.family.children.find((x) => x.id === b.dataset.kid); if (!k) return; if (b.dataset.on === "1") { if ((k.name || k.dob) && !confirm("Switch to just planning? The name and birthday are cleared and only a random code is kept.")) return; k.planning = true; k.code = k.code || planCode(); k.name = ""; k.dob = ""; delete k.photo; toast(`Just planning: ${k.code}`); } else { k.planning = false; toast("Add their name when you're ready"); } }
    else if (a === "wDone") { S.family.onboarded = true; S.ui.wstep = null; S.ui.me = "p1"; save(); if (C.intake && !(S.intake && S.intake.done)) { location.hash = "#start"; return; } toast("Your planner is ready"); }
    else if (a === "switchMe") { switchAccount(b.dataset.who, b.dataset.go); return; }
    else if (a === "pwDel") { const p = people().find((x) => x.id === b.dataset.who); if (p && confirm("Remove this password?")) delete p.pw; }
    else if (a === "pinDel") { const k = S.family.children.find((x) => x.id === b.dataset.kid); if (k) delete k.pin; }
    else if (a === "photoDel") { const x = b.dataset.kid ? S.family.children.find((k) => k.id === b.dataset.kid) : people().find((p) => p.id === b.dataset.who); if (x) delete x.photo; }
    else if (a === "detailAdd") { const p = people().find((x) => x.id === b.dataset.who); if (p) (p.details = p.details || []).push({ label: "", value: "" }); }
    else if (a === "detailDel") { const p = people().find((x) => x.id === b.dataset.who); if (p && p.details) p.details.splice(+b.dataset.j, 1); }
    else if (a === "kidAcctNew") { const k = b.dataset.planning ? { id: uid(), name: "", dob: "", planning: true, code: planCode() } : { id: uid(), name: "", dob: "" }; S.family.children.push(k); save(); location.hash = `#account/kid-${k.id}`; return; }
    else if (a === "kidAcctDel") { const k = S.family.children[+b.dataset.i]; if (!k || !confirm(`Remove ${kidName(k, "this child")}? Their quiz answers are removed too.`)) return; S.family.children.splice(+b.dataset.i, 1); Object.keys(S.quizzes || {}).forEach((q) => { if (q.startsWith(`child:${k.id}:`)) delete S.quizzes[q]; }); save(); location.hash = "#account/new"; return; }
    else if (a === "decideLog") { S.decisions = S.decisions || []; S.decisions.unshift({ kid: b.dataset.kid, sit: b.dataset.sit, reason: b.dataset.reason, date: new Date().toISOString().slice(0, 10), note: "" }); toast("Saved to their notes"); }
    else if (a === "viewAs") { S.ui.viewAs = b.dataset.who; S.ui.compareWith = null; }
    else if (a === "compareWith") { S.ui.compareWith = b.dataset.who; if (location.hash !== "#quizzes/together") { save(); location.hash = "#quizzes/together"; return; } }
    else if (a === "personAdd") { const ps = people(), n = Math.max(...ps.map((p) => +p.id.slice(1) || 0)) + 1; ps.push({ id: "p" + n, name: "", role: b.dataset.role || "other", added: true }); save(); if (b.dataset.go) { location.hash = `#account/p${n}`; return; } rerender(); main.querySelector(`[data-bind="family.partners.${ps.length - 1}.name"]`)?.focus(); return; }
    else if (a === "personDel") { const id = b.dataset.id, ps = people(), p = ps.find((x) => x.id === id); if (!p || !confirm(`Remove ${personName(id)} and all of their quiz answers?`)) return; S.family.partners = ps.filter((x) => x.id !== id); Object.keys(S.quizzes || {}).forEach((k) => { if (k.endsWith(":" + id)) delete S.quizzes[k]; }); ["quizWho", "resultsWho", "viewAs", "compareWith"].forEach((k) => { if (S.ui[k] === id) S.ui[k] = null; }); }
    else if (a === "addKidAcct") { const k = { id: uid(), name: "", dob: "" }; S.family.children.push(k); S.ui.kid = k.id; save(); location.hash = "#kids"; return; }
    else if (a === "quizWho") { S.ui.quizWho = b.dataset.who; S.ui.sqSel = null; }
    else if (a === "hideStart") { S.ui.hideStart = true; toast("Find it any time under Quizzes → Get started"); }
    else if (a === "hideMe") { S.ui.hideMe = true; toast("Hidden. Find it any time under Quizzes."); }
    else if (a && a.startsWith("sq") && a !== "sqSaveBlend") {
      const ctx = ctxFromEl(b); if (!ctx) return; const E = QE(), st = ctx.st;
      const after = (sel) => { save(); rerender(); main.querySelector(sel || ".qcard, .result, .empty")?.scrollIntoView({ block: "start" }); };
      if (a === "sqToggle") {
        const id = b.dataset.id, o = +b.dataset.o; let cur = S.ui.sqSel && S.ui.sqSel.key === ctx.key && S.ui.sqSel.id === id ? S.ui.sqSel.picks.slice() : [];
        const mp = E.maxPicks ? E.maxPicks(ctx.bank.byId[id]) : E.MAX_PICKS;
        if (cur.includes(o)) cur = cur.filter((x) => x !== o);
        else if (mp === 1) cur = [o];
        else if (cur.length < mp) cur.push(o);
        else { toast(`Up to ${E.MAX_PICKS} answers`); return; }
        S.ui.sqSel = { key: ctx.key, id, picks: cur }; save(); rerender(`[data-action="sqToggle"][data-o="${o}"]`); return;
      }
      if (a === "sqNext") { const sel = S.ui.sqSel; if (!sel || sel.key !== ctx.key || sel.id !== b.dataset.id || !sel.picks.length) return; E.answer(ctx.bank, st, sel.id, sel.picks); S.ui.sqSel = null; return after(); }
      if (a === "sqSkip") { E.skip(st, b.dataset.id); S.ui.sqSel = null; return after(); }
      if (a === "sqBack") { if (S.ui.sqSel && S.ui.sqSel.picks.length) S.ui.sqSel = null; else E.undo(st, ctx.bank); return after(); }
      if (a === "sqLife") { const lq = ctx.Q.lifeQuestions.find((x) => x.id === b.dataset.id), o = +b.dataset.o; st.life[lq.id + "#"] = o; st.life[lq.id] = lq.options[o].tag || null; return after(); }
      if (a === "sqLifeSkip") { st.lifeSkip = [...(st.lifeSkip || []), b.dataset.id]; return after(); }
      if (a === "sqResults") { S.ui.peek = ctx.key; return after(".peek-bar, .result, .qcard"); }
      if (a === "sqResume") { S.ui.peek = null; const c = E.confidence(ctx.bank, st); if (c.locked && !E.next(ctx.bank, st)) st.keepGoing = c.n + 10; return after(".qcard"); }
      if (a === "sqReset") { if (!confirm("Clear all your answers for this quiz?")) return; S.quizzes[ctx.key] = E.newState(); S.ui.sqSel = null; return after(); }
    }
    else if (a === "sqSaveBlend") {
      const R = quizResult(quizCtx("style")), top = R.ranked.filter((x) => x.pct >= 10);
      S.approach.blend = `Our quiz blend (${fmt(today())}): ` + R.ranked.filter((x) => x.pct > 0).map((x) => `${x.p.name} ${x.pct}%`).join(", ");
      top.forEach((x) => (x.p.relatedStyles || []).slice(0, 1).forEach((n) => (S.favStyles[n] = true)));
      toast("Saved to Our family's approach");
    }
    else if (a === "stdReport") { S.ui.stdReport = !S.ui.stdReport; }
    else if (a === "shopList") { S.ui.shopList = b.dataset.id; }
    else if (a === "addKid") { S.family.children.push({ id: uid(), name: "", dob: "" }); }
    else if (a === "removeKid") { S.family.children.splice(+b.dataset.i, 1); }
    else if (a === "add") { S[b.dataset.list].push({}); }
    else if (a === "mAdd") { const M = MON(); M[b.dataset.list].push(b.dataset.list === "goals" ? { type: M.goals.length ? "other" : "home", date: "" } : {}); }
    else if (a === "mDel") { MON()[b.dataset.list].splice(+b.dataset.i, 1); }
    else if (a === "del") { S[b.dataset.list].splice(+b.dataset.i, 1); }
    else if (a === "hcDone") { S.homeCareLast[b.dataset.k] = iso(today()); toast("Marked done"); }
    else if (a === "kid") { S.ui.kid = b.dataset.id; if (location.hash !== "#kids") { save(); location.hash = "#kids"; return; } }
    else if (a === "cycle") { S.school.cycle = +b.dataset.i; }
    else if (a === "week") { const n = +b.dataset.n; const cur = S.ui.weekStart ? parse(S.ui.weekStart) : mondayOf(today()); S.ui.weekStart = n === 0 ? iso(mondayOf(today())) : iso(addDays(cur, n)); }
    else if (a === "bkRestore") { LPBackup.get(b.dataset.id).then((r) => { if (!r) return toast("That backup is gone"); if (!confirm("Replace the planner in this browser with this backup? (The current planner is backed up first, so you can undo this from the same list.)")) return; LPBackup.snap(KEY, JSON.stringify(S), S, true).then(() => { try { S = Object.assign(blank(), JSON.parse(r.json)); S.ui = Object.assign(blank().ui, S.ui || {}); if (!S.life) seedLife(); localStorage.setItem(KEY, JSON.stringify(S)); RESCUE = null; render(); toast("Backup restored"); } catch { toast("That backup couldn't be read"); } }); }); return; }
    else if (a === "abUseDate") { const P = AB(), d = P && P.phaseDates[+b.dataset.i]; if (d) { S.family.closingDate = d; syncFamilyToLife("closingDate"); save(); rerender(); toast("Closing date set from your plan"); } return; }
    else if (a === "abAddGoals") { const M = MON(); abGoals().filter((g) => !M.goals.some((x) => x.type === g.type)).forEach((g) => M.goals.push({ type: g.type, name: g.name, date: g.date, cost: g.cost, from: "abroad" })); M.goals.sort((x, y) => String(x.date).localeCompare(String(y.date))); save(); rerender(); toast("Goals added"); return; }
    else if (a === "secAdd") { const list = getPath(S, b.dataset.path) || (setPath(S, b.dataset.path, []), getPath(S, b.dataset.path)); const sec = { id: uid(), title: "", blocks: [newBlock("list")] }; list.push(sec); save(); location.hash = b.dataset.go + sec.id; setTimeout(() => main.querySelector('.sec-head input')?.focus(), 50); return; }
    else if (a === "secDel") { const list = getPath(S, b.dataset.path), s0 = list[+b.dataset.k]; if (!s0 || !confirm(`Delete the section "${s0.title || "Untitled"}" and everything in it?`)) return; list.splice(+b.dataset.k, 1); save(); location.hash = b.dataset.back; return; }
    else if (a === "secMove") { const list = getPath(S, b.dataset.path), k = +b.dataset.k, d = +b.dataset.d, [x] = list.splice(k, 1); list.splice(k + d, 0, x); save(); rerender(); return; }
    else if (a === "blkAdd") { const list = getPath(S, b.dataset.path); list.push(newBlock(b.dataset.type)); save(); rerender(); const all = main.querySelectorAll(".blk-title"); all[all.length - 1]?.focus(); return; }
    else if (a === "blkDel") { const list = getPath(S, b.dataset.path), x = list[+b.dataset.j]; if (!x || !confirm(`Remove "${x.title || BLOCKS[x.type]}"?`)) return; list.splice(+b.dataset.j, 1); if (x.type === "files" && window.LPFiles) LPFiles.delTag(`blk:${x.id}`).catch(() => {}); save(); rerender(); return; }
    else if (a === "blkMove") { const list = getPath(S, b.dataset.path), j = +b.dataset.j, [x] = list.splice(j, 1); list.splice(j + +b.dataset.d, 0, x); save(); rerender(); return; }
    else if (a === "blkItemAdd") { const bl = getPath(S, b.dataset.path), inp = main.querySelector(`[data-blkadd="${CSS.escape(b.dataset.path)}"]`), v = (inp && inp.value || "").trim(); if (!v) return inp && inp.focus();
      bl.items = bl.items || []; bl.items.push(bl.type === "links" ? { label: v, url: "" } : bl.type === "budget" ? { label: v, plan: "", spent: "" } : { id: uid(), text: v, due: "" }); save(); rerender(`[data-blkadd="${CSS.escape(b.dataset.path)}"]`); return; }
    else if (a === "blkItemDel") { getPath(S, b.dataset.path).splice(+b.dataset.k, 1); save(); rerender(); return; }
    else if (a === "blkRowAdd") { const bl = getPath(S, b.dataset.path); bl.rows.push(bl.cols.map(() => "")); save(); rerender(); return; }
    else if (a === "blkRowDel") { getPath(S, b.dataset.path).rows.splice(+b.dataset.r, 1); save(); rerender(); return; }
    else if (a === "blkColAdd") { const bl = getPath(S, b.dataset.path); bl.cols.push("New column"); bl.rows.forEach((r) => r.push("")); save(); rerender(); return; }
    else if (a === "blkColDel") { const bl = getPath(S, b.dataset.path), c = +b.dataset.c; if (!confirm(`Remove the column "${bl.cols[c]}"?`)) return; bl.cols.splice(c, 1); bl.rows.forEach((r) => r.splice(c, 1)); save(); rerender(); return; }
    else if (a === "blkFileDel") { if (!confirm("Remove this document from this device?")) return; LPFiles.del(b.dataset.id).then(() => { delete FILEC[b.dataset.tag]; rerender(); toast("Removed"); }); return; }
    else if (a === "tabCreate") { const name = (main.querySelector("[data-newtab]").value || "").trim(), k = (main.querySelector('[name="tpl"]:checked') || {}).value || "blank", T0 = TEMPLATES[k];
      const T = { id: uid(), title: name || T0.title || "My tab", sections: T0.make(name) }; S.tabs.push(T); save(); location.hash = `#tab/${T.id}`; toast("Tab added"); return; }
    else if (a === "tabMove") { const i = +b.dataset.i, [x] = S.tabs.splice(i, 1); S.tabs.splice(i + +b.dataset.d, 0, x); save(); rerender(); return; }
    else if (a === "tabDel") { const T = S.tabs[+b.dataset.i]; if (!T || !confirm(`Delete the tab "${T.title}" and everything in it?`)) return; S.tabs.splice(+b.dataset.i, 1); save(); location.hash = "#today"; return; }
    else if (a === "abOpen") { LPFiles.open(b.dataset.id).catch(() => toast("That document isn't on this device")); return; }
    else if (a === "abDocDel") { if (!confirm("Remove this document from this device?")) return; LPFiles.del(b.dataset.id).then(() => { ABIG = null; rerender(); toast("Removed"); }); return; }
    else if (a === "abRef") { const r = ABIG && ABIG.refs.find((x) => String(x.n) === b.dataset.n); if (r) window.open(r.url, "_blank", "noopener"); else toast("Sources are still loading"); return; }
    else if (a === "abRemove") { if (!confirm("Remove the Master's abroad plan and its documents from this planner? Your ticks are kept in case you import it again.")) return; S.abroad = null; save(); if (window.LPFiles) Promise.all([LPFiles.delTag("abroad"), LPFiles.delBig("abroad:chapters"), LPFiles.delBig("abroad:refs")]).catch(() => {}); ABIG = null; render(); toast("Plan removed"); return; }
    else if (a === "rescueSkip") { S.ui.rescueSkip = RESCUE && RESCUE.id; save(); rerender(); return; }
    else if (a === "exportSnooze") { S.ui.exportSnooze = iso(new Date(today().getTime() + 7 * 864e5)); save(); rerender(); return; }
    else if (a === "export") { S.ui.lastExport = iso(today()); save(); setTimeout(rerender, 300); const blob = new Blob([JSON.stringify(S, null, 1)], { type: "application/json" }); const u = URL.createObjectURL(blob); const l = document.createElement("a"); l.href = u; l.download = `life-planner-backup-${iso(today())}.json`; l.click(); URL.revokeObjectURL(u); return; }
    else if (a === "reset") { if (!confirm("Erase every date, check mark, and note in this browser? This can't be undone unless you have a backup.")) return; S = blank(); S.life = []; toast("Planner erased"); }
    else if (a === "sample") { window.open(location.pathname + "?sample=1#today", "_blank", "noopener"); return; }
    else if (a === "sampleLeave") { window.close(); setTimeout(() => { location.href = location.pathname + "#today"; }, 150); return; }
    else if (a === "sampleReset") { if (!confirm("Reset the sample data?")) return; S = blank(); fillSample(); toast("Sample data reset"); }
    save(); rerender();
  });

  document.getElementById("printBtn").addEventListener("click", () => window.print());
  if (cleanedTest) setTimeout(() => toast("Removed leftover test entries (the Nov 20 baby, the Sep 18 wedding, the due date). Your names and quiz answers are kept."), 600);
  if (movedSample) setTimeout(() => toast("Your planner now starts blank. Sample data opens in its own tab."), 600);
  // a plan imported before stages had dates: give them dates, and its chapters tabs
  if (S.abroad && S.abroad.timeline) {
    if (!S.abroad.phaseDates || S.abroad.phaseDates.length < S.abroad.timeline.length) { abFillDates(S.abroad); abSyncLife(); save(); }
    if (!S.abroad.chapterTabs && window.LPFiles) LPFiles.getBig("abroad:chapters").then((c) => { if (c && c.length) { S.abroad.chapterTabs = c.map((x) => [x.id, x.tab || x.id + " " + x.title]); save(); rerender(); } }).catch(() => {});
  }
  render(); checkRescue();
})();
