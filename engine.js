/* Motorul de planificare. Fără DOM, fără dependențe. Timpii = minute de la 00:00 a zilei de plan. */
(function (root) {
'use strict';
const FIXED = ['Confirmată', 'În pregătire', 'În desfășurare', 'Finalizată'];
const ZN = { N: 'Constanța Nord', A: 'Agigea' };
const hm = m => (m >= 1440 ? '+' + Math.floor(m / 1440) + 'z ' : '') + String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
const toMin = s => { const x = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim()); return x && +x[1] < 24 && +x[2] < 60 ? +x[1] * 60 + +x[2] : null; };

/* „1x40+1x20 | 3x20” → [{40:1,20:1},{20:3}] ; „0” = fără remorcher ; null = text greșit */
function parseTugs(s) {
  s = String(s == null ? '' : s).trim();
  if (s === '0') return [{}];
  const out = [];
  for (const alt of s.split('|')) {
    const c = {};
    for (const part of alt.split('+')) {
      const x = /^\s*(\d+)\s*[x×*]\s*(10|20|40)\s*t?\s*$/i.exec(part);
      if (!x) return null;
      c[x[2]] = (c[x[2]] || 0) + +x[1];
    }
    out.push(c);
  }
  return out;
}

function travel(cfg, a, b, kind) {
  if (a === b) return 0;
  const k = [a, b].sort().join('');
  if (kind === 'boat') return ({ BP: cfg.boatBP, BS: cfg.segBoat, PS: cfg.segBoat })[k] ?? Infinity;
  return ({ BS: cfg.segCar, BN: cfg.carBN, AB: cfg.carBA, AN: cfg.carNA ?? 40, NS: cfg.carBN + cfg.segCar, AS: cfg.carBA + cfg.segCar })[k] ?? Infinity;
}

/* Calendarul unei resurse: intervale cu loc de plecare și loc de sosire. */
function fits(cal, start, end, from, to, tt) {
  const r = cal.r;
  if (r.off) return false;
  let prev = null, next = null;
  for (const b of cal.busy) {
    if (start < b.end && b.start < end) return false;
    if (b.end <= start && (!prev || b.end > prev.end)) prev = b;
    if (b.start >= end && (!next || b.start < next.start)) next = b;
  }
  const at = prev ? prev.end : Math.max(r.freeAt || 0, cal.now || 0); /* nimic nu poate pleca în trecut */
  if (at + tt(prev ? prev.to : r.pos, from) > start) return false;
  if (next && end + tt(to, next.from) > next.start) return false;
  return true;
}
function lastPos(cal, t) {
  let p = null;
  for (const b of cal.busy) if (b.end <= t && (!p || b.end > p.end)) p = b;
  return p ? p.to : cal.r.pos;
}
const load = cal => cal.busy.reduce((s, b) => s + b.end - b.start, 0);

/* Compania de remorcaj de serviciu: rotație pe perioade egale (implicit 10 zile). */
function duty(state) {
  const c = state.cfg, list = state.companies || [];
  if (!list.length) return null;
  const days = Math.floor((Date.parse(c.date) - Date.parse(c.rotaStart)) / 864e5), len = c.rotaDays || 10;
  const k = Math.floor((days || 0) / len), index = ((k % list.length) + list.length) % list.length;
  const day = n => new Date(Date.parse(c.rotaStart) + n * 864e5).toISOString().slice(0, 10);
  return { index, name: list[index], from: day(k * len), to: day((k + 1) * len - 1) };
}
/* De ce nu poate fi folosită o resursă (null = poate). */
function down(state, list, r) {
  if (!r) return 'inexistentă';
  if (r.off) return 'indisponibilă';
  if (r.active === false) return 'nu este în serviciu';
  if (list === 'boats' && state.boats.filter(x => x.active !== false).indexOf(r) >= 2) return 'peste cele două pilotine de serviciu';
  return null;
}

function category(cfg, m) {
  if (m.length > cfg.lengthLimit) return 1;
  if (m.length < cfg.lengthLimit) return 2;
  return m.cat || cfg.exactCat || null; /* exact la prag: decide administratorul */
}

/* Drumul pilotului spre navă (dir='to') sau înapoi la bază (dir='back'): variantele posibile. */
function routes(cfg, m, dir, t) {
  const Z = m.zone, leg = (kind, from, to) => ({ kind, from, to });
  let opts;
  if (dir === 'to') opts = m.type === 'intrare'
    ? [['pilotină directă', [leg('boat', 'B', 'P')]], ['mașină + Șerpărie + pilotină', [leg('car', 'B', 'S'), leg('boat', 'S', 'P')]]]
    : [['mașină', [leg('car', 'B', Z)]]];
  else opts = m.type === 'iesire'
    ? [['pilotină directă', [leg('boat', 'P', 'B')]], ['pilotină + Șerpărie + mașină', [leg('boat', 'P', 'S'), leg('car', 'S', 'B')]]]
    : [['mașină', [leg('car', Z, 'B')]]];
  return opts.map(([name, legs]) => {
    let at = dir === 'to' ? t - legs.reduce((s, l) => s + travel(cfg, l.from, l.to, l.kind), 0) : t;
    const timed = legs.map(l => { const d = travel(cfg, l.from, l.to, l.kind), o = { ...l, start: at, end: at + d }; at += d; return o; });
    return { name, legs: timed, start: timed[0].start, end: at };
  });
}

/* Alege mijloacele pentru un traseu; întoarce null dacă vreun segment nu are vehicul. */
function assignRoute(ctx, m, route) {
  const old = ctx.old[m.id], was = id => old && old.legs.some(x => x.res === id) ? 0 : 1;
  const chosen = [];
  for (const l of route.legs) {
    const pool = l.kind === 'car' ? ctx.cars : ctx.boats, pin = l.kind === 'car' ? m.pinCar : m.pinBoat;
    const tt = (a, b) => travel(ctx.cfg, a, b, l.kind);
    let best = null;
    for (const c of pool) {
      if (pin && c.r.id !== pin) continue;
      if (!fits(c, l.start, l.end, l.from, l.to, tt)) continue;
      const cost = tt(lastPos(c, l.start), l.from) + was(c.r.id) * 0.5 + load(c) / 100000; /* drum în gol */
      if (!best || cost < best.cost) best = { c, cost };
    }
    if (!best) return { fail: l.kind };
    chosen.push({ cal: best.c, leg: l, cost: best.cost });
  }
  return { route, chosen, cost: chosen.reduce((s, x) => s + x.cost + x.leg.end - x.leg.start, 0) };
}
function bestRoute(ctx, m, dir, times) {
  const fail = new Set();
  for (const t of times) {
    let best = null;
    for (const r of routes(ctx.cfg, m, dir, t)) {
      const a = assignRoute(ctx, m, r);
      if (a.fail) fail.add(a.fail); else if (!best || a.cost < best.cost) best = a;
    }
    if (best) return best;
  }
  return { fail };
}
const vehicleMsg = f => f.has('car') && f.has('boat') ? 'nicio mașină și nicio pilotină liberă' : f.has('car') ? 'nicio mașină liberă' : 'nicio pilotină liberă';

/* Încearcă manevra la ora t. Întoarce {plan} sau {code, why}. */
/* Echipă care schimbă zona: drumul standard se completează până la timpul Nord–Agigea. */
const teamMove = (cfg, a, b, trav) => a === b ? 0 : Math.max(0, (cfg.carNA ?? 40) - trav);
function tryAt(ctx, m, t) {
  const cfg = ctx.cfg, end = t + m.duration, old = ctx.old[m.id];
  const was = (list, id) => old && [].concat(list === 'pilot' ? { res: old.pilot } : old[list]).some(x => x.res === id) ? 0 : 1;
  for (const b of ctx.basins) if (m.basin && b.zone === m.zone && b.basin === m.basin && t < b.end + cfg.safety && b.start < end + cfg.safety)
    return { code: 'bazin', why: 'bazinul ' + m.basin + ' este ocupat de ' + b.ship + ' (' + hm(b.start) + '–' + hm(b.end) + ')' };

  /* Pilot */
  const cat = category(cfg, m);
  if (!cat) return { code: 'pilot', why: 'nava are exact ' + cfg.lengthLimit + ' m: stabiliți categoria pilotului' };
  const qualified = ctx.pilots.filter(p => (p.r.cat === cat || (cfg.cat1Both && p.r.cat === 1)) && (!m.pinPilot || p.r.id === m.pinPilot));
  if (!qualified.length) return { code: 'pilot', why: 'nu există pilot de categoria ' + cat + (m.pinPilot ? ' (alocarea manuală ' + m.pinPilot + ' nu are calificarea)' : '') };
  const go = bestRoute(ctx, m, 'to', [t - cfg.boardMargin]);
  if (go.fail) return { code: 'transport', why: 'dus pilot: ' + vehicleMsg(go.fail) };
  const waits = []; for (let w = 0; w <= cfg.maxPilotWait; w += 5) waits.push(end + w);
  /* drumul de întoarcere se caută după rezervarea provizorie a dusului */
  go.chosen.forEach(x => x.cal.busy.push({ start: x.leg.start, end: x.leg.end, from: x.leg.from, to: x.leg.to, tmp: 1 }));
  const back = bestRoute(ctx, m, 'back', waits);
  go.chosen.forEach(x => x.cal.busy = x.cal.busy.filter(b => !b.tmp));
  if (back.fail) return { code: 'transport', why: 'întoarcere pilot: ' + vehicleMsg(back.fail) };
  const ptt = (a, b) => travel(cfg, a, b, 'car');
  const pilot = qualified.filter(p => fits(p, go.route.start, back.route.end, 'B', 'B', ptt)).sort((a, b) => was('pilot', a.r.id) - was('pilot', b.r.id) || load(a) - load(b))[0];
  if (!pilot) return { code: 'pilot', why: 'niciun pilot de categoria ' + cat + ' disponibil ' + hm(go.route.start) + '–' + hm(back.route.end) };

  /* Remorchere */
  const combos = parseTugs(m.tugs);
  if (!combos) return { code: 'remorcher', why: 'necesarul de remorchere „' + m.tugs + '” nu poate fi citit' };
  let tugSet = null, tugWhy = '';
  for (const combo of combos) {
    const picked = [], miss = [];
    for (const [power, n] of Object.entries(combo)) {
      const cands = [];
      for (const c of ctx.tugs) {
        if (c.r.power !== +power) continue;
        const from = lastPos(c, t), transfer = from !== m.zone;
        if (transfer && !c.r.canTransfer) continue;
        const start = t - cfg.tugPrep - (transfer ? cfg.tugTransfer : 0);
        const tt = (a, b) => a === b ? 0 : cfg.tugTransfer;
        if (fits(c, start, end, from, m.zone, tt)) cands.push({ cal: c, start, transfer, from });
      }
      const pinned = x => (m.pinTugs || []).includes(x.cal.r.id) ? 0 : 1;
      cands.sort((a, b) => pinned(a) - pinned(b) || a.transfer - b.transfer || was('tugs', a.cal.r.id) - was('tugs', b.cal.r.id) || load(a.cal) - load(b.cal));
      if (cands.length < n) miss.push((n - cands.length) + '×' + power + ' t'); else picked.push(...cands.slice(0, n));
    }
    for (const id of m.pinTugs || []) if (!picked.some(x => x.cal.r.id === id)) miss.push(id + ' (ales manual)');
    if (!miss.length) { const tr = picked.filter(p => p.transfer).length; if (!tugSet || tr < tugSet.tr) tugSet = { picked, tr }; }
    else tugWhy = tugWhy || 'lipsesc remorchere ' + miss.join(', ') + ' în ' + ZN[m.zone] + ' (inclusiv prin transfer)';
  }
  if (!tugSet) return { code: 'remorcher', why: tugWhy };

  /* Legători: obligatorii, minim o echipă */
  const pins = m.pinTeams || [], need = Math.max(1, m.teams || 1, pins.length), trav = m.lineTravel || cfg.lineTravel, serv = m.lineDuration || cfg.lineDuration;
  const present = m.type === 'intrare' ? end - cfg.lineLead : t - cfg.lineLead;
  const lEnd = m.type === 'iesire' ? t + serv : end + serv;
  const lStart = present - trav;
  const teams = ctx.teams.filter(c => fits(c, lStart, lEnd, m.zone, m.zone, (a, b) => teamMove(cfg, a, b, trav)))
    .sort((a, b) => !pins.includes(a.r.id) - !pins.includes(b.r.id) || (lastPos(a, lStart) !== m.zone) - (lastPos(b, lStart) !== m.zone) || was('teams', a.r.id) - was('teams', b.r.id) || load(a) - load(b)).slice(0, need);
  const lost = pins.find(id => !teams.some(c => c.r.id === id));
  if (lost) return { code: 'legatori', why: 'echipa aleasă manual ' + lost + ' nu este liberă' };
  if (teams.length < need) return { code: 'legatori', why: 'lipsesc ' + (need - teams.length) + ' echipe de legători pentru ' + hm(lStart) + '–' + hm(lEnd) };

  const plan = {
    id: m.id, zone: m.zone, basin: m.basin, type: m.type, length: m.length, start: t, end, cat, pilot: pilot.r.id, pilotSpan: [go.route.start, back.route.end],
    goName: go.route.name, backName: back.route.name,
    legs: [...go.chosen, ...back.chosen].map(x => ({ res: x.cal.r.id, kind: x.leg.kind, start: x.leg.start, end: x.leg.end, from: x.leg.from, to: x.leg.to })),
    tugs: tugSet.picked.map(p => ({ res: p.cal.r.id, start: p.start, end, from: p.from, to: m.zone, transfer: p.transfer })),
    teams: teams.map(c => ({ res: c.r.id, start: lStart, present, end: lEnd }))
  };
  return { plan };
}

function makeCtx(state) {
  const cal = list => r => ({ r: { ...r, off: !!down(state, list, r) }, busy: [], now: state.cfg.now || 0 });
  return { cfg: state.cfg, old: state.plan || {}, basins: [], pilots: state.pilots.map(cal('pilots')), boats: state.boats.map(cal('boats')), cars: state.cars.map(cal('cars')), tugs: state.tugs.map(cal('tugs')), teams: state.teams.map(cal('teams')) };
}
function book(ctx, m, p) {
  const add = (list, id, o) => { const c = list.find(x => x.r.id === id); if (c) c.busy.push({ ...o, man: m.id }); };
  ctx.basins.push({ zone: m.zone, basin: m.basin, start: p.start, end: p.end, ship: m.ship });
  add(ctx.pilots, p.pilot, { start: p.pilotSpan[0], end: p.pilotSpan[1], from: 'B', to: 'B' });
  p.legs.forEach(l => add(l.kind === 'car' ? ctx.cars : ctx.boats, l.res, { start: l.start, end: l.end, from: l.from, to: l.to }));
  p.tugs.forEach(u => add(ctx.tugs, u.res, { start: u.start, end: u.end, from: u.from, to: u.to }));
  p.teams.forEach(u => add(ctx.teams, u.res, { start: u.start, end: u.end, from: m.zone, to: m.zone }));
}
const wanted = (state, m) => Math.max(m.eta + (m.delay || 0), m.requested ?? 0, state.cfg.now || 0);
const isFixed = m => m.locked || FIXED.includes(m.status);

/* Verifică dacă o alocare păstrată (blocată/confirmată) mai este valabilă. */
function fixedProblems(state, m, p) {
  const out = [], off = (list, id) => !!down(state, list, state[list].find(x => x.id === id));
  if (p.zone && (p.zone !== m.zone || p.basin !== m.basin || p.type !== m.type || p.length !== m.length)) out.push(['date', 'datele manevrei (zonă, bazin, tip sau lungime) s-au schimbat']);
  const differs = (pin, used) => pin && !used.includes(pin);
  if (differs(m.pinPilot, [p.pilot]) || differs(m.pinBoat, p.legs.map(l => l.res)) || differs(m.pinCar, p.legs.map(l => l.res)) || (m.pinTugs || []).some(x => differs(x, p.tugs.map(u => u.res))) || (m.pinTeams || []).some(x => differs(x, p.teams.map(u => u.res))))
    out.push(['manual', 'alocarea manuală cerută nu se aplică alocării păstrate']);
  if (p.teams.length < Math.max(1, m.teams || 1)) out.push(['legatori', 'numărul echipelor de legători este insuficient']);
  if (off('pilots', p.pilot)) out.push(['pilot', 'pilotul ' + p.pilot + ' este indisponibil']);
  p.legs.forEach(l => off(l.kind === 'car' ? 'cars' : 'boats', l.res) && out.push(['transport', l.res + ' este indisponibil(ă)']));
  p.tugs.forEach(u => off('tugs', u.res) && out.push(['remorcher', 'remorcherul ' + u.res + ' este indisponibil']));
  p.teams.forEach(u => off('teams', u.res) && out.push(['legatori', 'echipa ' + u.res + ' este indisponibilă']));
  if (p.start < wanted(state, m) && m.status !== 'În desfășurare' && m.status !== 'Finalizată') out.push(['ora', 'nava nu poate fi gata la ' + hm(p.start) + ' (ora nouă ' + hm(wanted(state, m)) + ')']);
  return out;
}

function stretch(p, m, d) {
  const end = p.end + d, move = x => ({ ...x, start: x.start + d, end: x.end + d });
  return { ...p, end, pilotSpan: [p.pilotSpan[0], p.pilotSpan[1] + d], legs: p.legs.map(l => l.start >= p.end ? move(l) : l),
    tugs: p.tugs.map(u => ({ ...u, end })), teams: p.teams.map(u => ({ ...u, present: m.type === 'intrare' ? u.present + d : u.present, end: m.type === 'iesire' ? u.end : u.end + d })) };
}
/* Ce nu mai este valabil în planul aflat în vigoare (de ex. după respingerea unei propuneri). */
function planIssues(state) {
  return state.maneuvers.filter(m => state.plan && state.plan[m.id] && !isFixed(m) && m.status !== 'Anulată').flatMap(m =>
    fixedProblems(state, m, state.plan[m.id]).map(([code, why]) => ({ man: m.id, code, level: 'bad', text: m.ship + ': planul în vigoare nu mai este valabil, ' + why + '.' })));
}

/* Verificator independent de planificator: completitudine, calificare, suprapuneri și continuitatea deplasărilor. */
function verify(state, plans) {
  const out = [], use = {}, cfg = state.cfg;
  const bad = (man, code, text) => out.push({ man, code, text });
  const add = (res, start, end, from, to, man) => (use[res] = use[res] || []).push({ start, end, from, to, man });
  const basins = [];
  for (const m of state.maneuvers) {
    const p = plans[m.id];
    if (!p || m.status === 'Anulată') continue;
    const pilot = state.pilots.find(x => x.id === p.pilot), cat = category(cfg, m);
    if (!pilot) bad(m.id, 'pilot', 'fără pilot');
    else if (pilot.cat !== cat && !(cfg.cat1Both && pilot.cat === 1)) bad(m.id, 'pilot', 'pilot ' + pilot.id + ' fără calificarea necesară');
    if (!p.teams.length || p.teams.length < (m.teams || 1)) bad(m.id, 'legatori', 'fără numărul obligatoriu de echipe de legători');
    if (!p.legs.length) bad(m.id, 'transport', 'fără transport pentru pilot');
    const combos = parseTugs(m.tugs) || [];
    const has = power => p.tugs.filter(u => state.tugs.find(x => x.id === u.res)?.power === +power).length;
    if (!combos.some(c => Object.entries(c).every(([pw, n]) => has(pw) >= n))) bad(m.id, 'remorcher', 'necesarul de remorchere nu este acoperit');
    for (const [list, items] of [['pilots', [{ res: p.pilot }]], ['cars', p.legs.filter(l => l.kind === 'car')], ['boats', p.legs.filter(l => l.kind === 'boat')], ['tugs', p.tugs], ['teams', p.teams]])
      for (const u of items) { const r = state[list].find(x => x.id === u.res); if (m.status !== 'Finalizată' && down(state, list, r)) bad(m.id, list, u.res + ' indisponibil sau inexistent'); }
    add('P:' + p.pilot, p.pilotSpan[0], p.pilotSpan[1], 'B', 'B', m.id);
    p.legs.forEach(l => add((l.kind === 'car' ? 'C:' : 'B:') + l.res, l.start, l.end, l.from, l.to, m.id));
    p.tugs.forEach(u => add('T:' + u.res, u.start, u.end, u.from, u.to, m.id));
    p.teams.forEach(u => add('L:' + u.res, u.start, u.end, p.zone || m.zone, p.zone || m.zone, m.id));
    for (const b of basins) if (m.basin && b.zone === m.zone && b.basin === m.basin && p.start < b.end + cfg.safety && b.start < p.end + cfg.safety) bad(m.id, 'bazin', 'bazinul ' + m.basin + ' ocupat simultan cu altă manevră');
    basins.push({ zone: m.zone, basin: m.basin, start: p.start, end: p.end });
  }
  for (const [key, v] of Object.entries(use)) {
    v.sort((a, b) => a.start - b.start);
    const kind = key[0], res = key.slice(2);
    for (let i = 1; i < v.length; i++) {
      const a = v[i - 1], b = v[i];
      const move = kind === 'C' ? travel(cfg, a.to, b.from, 'car') : kind === 'B' ? travel(cfg, a.to, b.from, 'boat') : kind === 'T' && a.to !== b.from ? cfg.tugTransfer : kind === 'L' ? teamMove(cfg, a.to, b.from, state.maneuvers.find(m => m.id === b.man).lineTravel || cfg.lineTravel) : 0;
      if (b.start < a.end) bad(b.man, 'dublu', res + ' alocat în două locuri simultan');
      else if (a.end + move > b.start) bad(b.man, 'deplasare', res + ' nu poate ajunge la timp de la misiunea anterioară');
    }
  }
  return out;
}

/* Detaliile cerute de dispecer: plecare, sosire, eliberare și următoarea utilizare pentru fiecare resursă. */
function details(state, plans, id) {
  const uses = [];
  for (const m of state.maneuvers) {
    const p = plans[m.id];
    if (!p || m.status === 'Anulată') continue;
    const add = (role, res, depart, arrive, free, from, to) => uses.push({ man: m.id, ship: m.ship, role, res, depart, arrive, free, from, to });
    add('Pilot', p.pilot, p.pilotSpan[0], p.legs.filter(l => l.start < p.start).reduce((s, l) => Math.max(s, l.end), p.pilotSpan[0]), p.pilotSpan[1], 'B', 'B');
    p.legs.forEach(l => add(l.kind === 'car' ? 'Mașină' : 'Pilotină', l.res, l.start, l.end, l.end, l.from, l.to));
    p.tugs.forEach(u => add('Remorcher', u.res, u.start, u.transfer ? u.start + state.cfg.tugTransfer : u.start, u.end, u.from, u.to));
    p.teams.forEach(u => add('Legători', u.res, u.start, u.start + (m.lineTravel || state.cfg.lineTravel), u.end, m.zone, m.zone));
  }
  uses.sort((a, b) => a.depart - b.depart);
  /* mașinile și pilotinele pleacă mai devreme dacă trebuie să ajungă întâi la locul de preluare */
  const last = {};
  for (const u of uses) {
    if (u.role === 'Mașină' || u.role === 'Pilotină') {
      const kind = u.role === 'Mașină' ? 'car' : 'boat';
      const r = state[kind + 's'].find(x => x.id === u.res);
      u.empty = travel(state.cfg, last[u.res] ?? r?.pos ?? u.from, u.from, kind);
      u.pickup = u.depart; u.depart -= u.empty; last[u.res] = u.to;
    }
  }
  return uses.filter(u => u.man === id).map(u => ({ ...u, next: uses.find(n => n.res === u.res && n.man !== id && n.depart >= u.depart) || null }));
}

function schedule(state, order, win) {
  const inWin = m => !win || (wanted(state, m) >= win.from && wanted(state, m) <= win.to);
  const ctx = makeCtx(state), plans = {}, warnings = [];
  const warn = (m, code, text, level) => warnings.push({ man: m.id, code, level: level || 'bad', text: m.ship + ': ' + text });
  const active = state.maneuvers.filter(m => m.status !== 'Anulată');
  const kept = active.filter(m => (isFixed(m) || !inWin(m)) && state.plan && state.plan[m.id]);
  for (const m of kept) {
    let p = state.plan[m.id];
    const more = m.duration - (p.end - p.start);
    if (more && m.status === 'În desfășurare') p = stretch(p, m, more); /* manevră începută: aceleași resurse, ocupate mai mult sau mai puțin */
    else if (more) warn(m, 'durata', 'durata s-a schimbat față de alocarea păstrată. Deblocați pentru replanificare.');
    for (const b of ctx.basins) if (m.basin && b.zone === m.zone && b.basin === m.basin && p.start < b.end + state.cfg.safety && b.start < p.end + state.cfg.safety)
      warn(m, 'bazin', 'suprapunere în bazinul ' + m.basin + ' cu ' + b.ship);
    if (m.status !== 'Finalizată') fixedProblems(state, m, p).forEach(([c, w]) => warn(m, c, 'alocare blocată în conflict, ' + w + '. Deblocați (sau treceți statusul la Planificată) pentru replanificare.'));
    plans[m.id] = p; book(ctx, m, p);
  }
  for (const id of order) {
    const m = active.find(x => x.id === id);
    if (!m || plans[id] || m.status === 'Finalizată' || !inWin(m)) continue;
    const from = wanted(state, m);
    let first = null, done = null;
    for (let t = from; t <= from + state.cfg.horizon; t += 5) {
      const r = tryAt(ctx, m, t);
      if (r.plan) { done = r.plan; break; }
      first = first || r;
    }
    if (done) {
      plans[id] = done; book(ctx, m, done);
      const late = done.start - (m.requested ?? m.eta);
      if (late > 0) warn(m, first ? first.code : 'ora', 'începe la ' + hm(done.start) + ' (+' + late + ' min). Cauza: ' + (first ? first.why : 'întârzierea navei') + '.', 'warn');
    } else warn(m, first.code, 'NU POATE FI PLANIFICATĂ: ' + first.why + '. Variante: reactivați sau adăugați resursa, eliberați o alocare blocată, ori schimbați ora/necesarul.');
  }
  /* plasă de siguranță: orice neregulă rămasă în plan este afișată, inclusiv între alocări blocate */
  for (const v of verify(state, plans)) if (!warnings.some(w => w.man === v.man && w.level === 'bad')) warn(active.find(m => m.id === v.man), v.code, v.text + '.');
  return { plans, warnings };
}

function score(state, res, win) {
  let changes = 0, unplanned = 0, delay = 0, transfers = 0, moves = 0, wait = 0;
  for (const m of state.maneuvers) {
    if (m.status === 'Anulată' || m.status === 'Finalizată') continue;
    const p = res.plans[m.id], w = 4 - (m.priority || 2);
    if (!p && win && (wanted(state, m) < win.from || wanted(state, m) > win.to)) continue;
    if (!p) { unplanned += w; continue; }
    const o = state.plan && state.plan[m.id], key = q => [q.start, q.pilot, ...[...q.legs, ...q.tugs, ...q.teams].map(x => x.res).sort()].join();
    if (o && key(o) !== key(p)) changes++;
    const late = Math.max(0, p.start - (m.requested ?? m.eta));
    delay += late * w; wait += late;
    transfers += p.tugs.filter(u => u.transfer).length;
    moves += p.legs.reduce((s, l) => s + l.end - l.start, 0);
  }
  return { unplanned, delay, wait, transfers, moves, value: unplanned * 1e9 + delay * 1e3 + transfers * 500 + moves + changes * 20 };
}

/* Căutare locală peste ordinea de planificare (repetabilă, cu sămânță fixă). */
function optimize(state, opts) {
  const budget = (opts && opts.ms) || 1200, maxIt = (opts && opts.iterations) || 600, t0 = Date.now();
  const ids = state.maneuvers.filter(m => m.status !== 'Anulată').map(m => m.id);
  const M = id => state.maneuvers.find(m => m.id === id);
  let seed = 7; const rnd = n => (seed = (seed * 16807) % 2147483647) % n;
  const evalOrder = o => { const r = schedule(state, o, opts && opts.window); return { ...r, order: o, score: score(state, r, opts && opts.window) }; };
  const fcfs = evalOrder(ids.slice().sort((a, b) => wanted(state, M(a)) - wanted(state, M(b))));
  let best = fcfs;
  const byPrio = evalOrder(ids.slice().sort((a, b) => (M(a).priority || 2) - (M(b).priority || 2) || wanted(state, M(a)) - wanted(state, M(b))));
  if (byPrio.score.value < best.score.value) best = byPrio;
  for (let i = 0; i < maxIt && ids.length > 1 && Date.now() - t0 < budget; i++) {
    const o = best.order.slice(), a = rnd(o.length), b = rnd(o.length);
    if (a === b) continue;
    o.splice(b, 0, o.splice(a, 1)[0]);
    const c = evalOrder(o);
    if (c.score.value < best.score.value) best = c;
  }
  return { plans: best.plans, warnings: best.warnings, score: best.score, baseline: fcfs.score };
}

const api = { duty, down, optimize, verify, details, planIssues, parseTugs, hm, toMin, travel, category, wanted, isFixed, ZN };
if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
