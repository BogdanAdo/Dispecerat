const assert = require('assert'), E = require('./engine.js'), D = require('./demo.js');
const run = s => E.optimize(s, { iterations: 150, ms: 20000 });
const codes = (r, id) => r.warnings.filter(w => w.man === id).map(w => w.code);
/* invariante: nicio resursă în două locuri, niciun bazin dublu, mereu legători */
function check(s, r) {
  const use = {};
  for (const [id, p] of Object.entries(r.plans)) {
    const m = s.maneuvers.find(x => x.id === id);
    assert(p.teams.length >= 1, 'fără legători');
    const add = (k, a, b) => (use[k] = use[k] || []).push([a, b, id]);
    add(p.pilot, ...p.pilotSpan); p.legs.forEach(l => add(l.res, l.start, l.end));
    p.tugs.forEach(u => add(u.res, u.start, u.end)); p.teams.forEach(u => add(u.res, u.start, u.end));
    if (m.basin) add(m.zone + m.basin, p.start, p.end + s.cfg.safety);
  }
  for (const [k, v] of Object.entries(use)) { v.sort((a, b) => a[0] - b[0]); for (let i = 1; i < v.length; i++) assert(v[i][0] >= v[i - 1][1], 'suprapunere ' + k); }
}
let n = 0;
function test(name, mutate, verify) {
  const s = D.base(); mutate(s); const r = run(s); check(s, r); verify(s, r); n++; console.log('ok', n, name);
}
const all = r => Object.keys(r.plans).length;
test('bazine diferite simultan în Nord', () => {}, (s, r) => { assert.strictEqual(all(r), 6); assert(r.plans.m1.start < r.plans.m2.end && r.plans.m2.start < r.plans.m1.end); });
test('mai multe manevre în Agigea', s => s.maneuvers.push(D.man('x', 'Ag', 100, 'A', '', '1', 'iesire', '13:00', 40, '1x20')), (s, r) => assert(r.plans.x && r.plans.m4 && r.plans.m5));
test('același bazin', () => {}, (s, r) => { const a = r.plans.m1, b = r.plans.m3; assert(b.start >= a.end + 10 || a.start >= b.end + 10); });
test('lipsă remorcher', s => s.tugs.filter(t => t.power === 40).forEach(t => t.off = true), (s, r) => { assert(!r.plans.m1); assert(codes(r, 'm1').includes('remorcher')); });
test('transfer Nord → Agigea', () => {}, (s, r) => { const u = r.plans.m5.tugs.find(t => t.transfer); assert(u && r.plans.m5.start - u.start >= 40); });
test('pilotină indisponibilă', s => s.boats[0].off = true, (s, r) => { assert.strictEqual(all(r), 6); assert(!Object.values(r.plans).some(p => p.legs.some(l => l.res === 'Pilotina 1'))); });
test('mașină indisponibilă', s => s.cars[0].off = true, (s, r) => assert(!Object.values(r.plans).some(p => p.legs.some(l => l.res === 'M-1'))));
test('lipsă pilot categoria 1', s => s.pilots.filter(p => p.cat === 1).forEach(p => p.off = true), (s, r) => { assert(!r.plans.m1); assert(codes(r, 'm1').includes('pilot')); });
test('lipsă legători', s => s.teams.forEach(t => t.off = true), (s, r) => { assert.strictEqual(all(r), 0); assert(codes(r, 'm1').includes('legatori')); });
test('navă întârziată 30 min', s => s.maneuvers[0].delay = 30, (s, r) => assert(r.plans.m1.start >= 510));
test('legători întârziați', s => s.teams.forEach(t => t.freeAt = 600), (s, r) => Object.values(r.plans).forEach(p => p.teams.forEach(t => assert(t.start >= 600))));
test('aceeași echipă succesiv', s => s.teams.splice(1), (s, r) => assert.strictEqual(all(r), 6));
test('Șerpărie', s => { s.maneuvers = [s.maneuvers[0]]; s.cfg.boatBP = 40; }, (s, r) => assert(r.plans.m1.goName.includes('Șerpărie')));
test('replanificare cu alocare blocată', s => { s.plan = run(s).plans; s.maneuvers[0].locked = true; s.tugs.find(t => t.id === s.plan.m1.tugs[0].res).off = true; },
  (s, r) => { assert.deepStrictEqual(r.plans.m1, s.plan.m1); assert(r.warnings.some(w => w.man === 'm1' && w.text.includes('blocată'))); });
test('prag exact 200 m', s => s.maneuvers[0].length = 200, (s, r) => assert(!r.plans.m1));
test('manevră începută care durează mai mult', s => { s.plan = run(s).plans; const m = s.maneuvers[0]; m.status = 'În desfășurare'; m.duration += 30; },
  (s, r) => { assert.strictEqual(r.plans.m1.end, s.plan.m1.end + 30); assert(r.plans.m3.start >= r.plans.m1.end + 10 || r.plans.m3.end + 10 <= r.plans.m1.start); });
/* --- conflicte, legători obligatorii, completitudine --- */
test('două nave, același bazin și aceeași oră', s => s.maneuvers = [D.man('a', 'A', 100, 'N', 'B30', '1', 'iesire', '10:00', 60, '0'), D.man('b', 'B', 100, 'N', 'B30', '2', 'iesire', '10:00', 60, '0')],
  (s, r) => assert(Math.abs(r.plans.a.start - r.plans.b.start) >= 70));
test('teams: 0 introdus greșit primește tot o echipă', s => s.maneuvers.forEach(m => m.teams = 0), (s, r) => Object.values(r.plans).forEach(p => assert(p.teams.length === 1)));
test('nicio plecare înainte de ora curentă', s => s.cfg.now = 540, (s, r) => Object.values(r.plans).forEach(p => [p.pilotSpan[0], ...[...p.legs, ...p.tugs, ...p.teams].map(x => x.start)].forEach(t => assert(t >= 540))));
test('verificatorul detectează alocare dublă și lipsă legători', () => {}, (s, r) => {
  const bad = JSON.parse(JSON.stringify(r.plans)); bad.m2.pilot = bad.m1.pilot; bad.m2.pilotSpan = bad.m1.pilotSpan; bad.m4.teams = [];
  const c = E.verify(s, bad).map(v => v.code); assert(c.includes('dublu') && c.includes('legatori'));
});
test('interval selectat: restul rămâne neplanificat', () => {}, (s) => { const r = E.optimize(s, { iterations: 100, window: { from: 0, to: 540 } }); assert.deepStrictEqual(Object.keys(r.plans).sort(), ['m1', 'm2', 'm3']); });
test('fișa manevrei are toate resursele și următoarea utilizare', () => {}, (s, r) => {
  for (const m of s.maneuvers) { const d = E.details(s, r.plans, m.id); for (const role of ['Pilot', 'Legători']) assert(d.some(x => x.role === role)); d.forEach(x => assert(x.depart <= x.arrive && x.arrive <= x.free)); }
  assert(s.maneuvers.some(m => E.details(s, r.plans, m.id).some(x => x.next)));
});
test('echipă mutată Nord → Agigea are nevoie de 40 min', s => { s.teams.splice(1); s.maneuvers = [D.man('a', 'A', 100, 'N', 'B30', '1', 'iesire', '10:00', 30, '0'), D.man('b', 'B', 100, 'A', '', '1', 'iesire', '11:00', 30, '0')]; },
  (s, r) => { const a = r.plans.a.teams[0], b = r.plans.b.teams[0]; assert(b.start + 25 - a.end >= 40 || a.start + 25 - b.end >= 40); });
test('numai remorcherele din lista de serviciu', () => {}, (s, r) => Object.values(r.plans).forEach(p => p.tugs.forEach(u => assert(s.tugs.find(t => t.id === u.res).active))));
test('dispecerul schimbă lista de remorchere', s => s.tugs.forEach(t => t.active = t.company === 1), (s, r) => assert(Object.values(r.plans).every(p => p.tugs.every(u => u.res.startsWith('Remorcher B')))));
test('rotația orientativă la 10 zile', () => {}, s => { for (const [date, company] of [['2026-12-25', 0], ['2026-12-26', 1], ['2027-01-05', 2], ['2027-01-15', 0]]) { s.cfg.date = date; assert.strictEqual(E.duty(s).index, company, date); } });
test('Agigea fără bazine: manevre simultane permise', s => s.maneuvers = [D.man('a', 'A', 100, 'A', '', '1', 'iesire', '10:00', 60, '0'), D.man('b', 'B', 100, 'A', '', '2', 'iesire', '10:00', 60, '0')],
  (s, r) => assert(r.plans.a.start === 600 && r.plans.b.start === 600));
test('numai două pilotine din listă lucrează', s => s.boats.forEach(b => b.active = true), (s, r) => Object.values(r.plans).forEach(p => p.legs.filter(l => l.kind === 'boat').forEach(l => assert(['Pilotina 1', 'Pilotina 2'].includes(l.res)))));
test('pilot scos din serviciu nu este alocat', s => s.pilots[0].active = false, (s, r) => assert(Object.values(r.plans).every(p => p.pilot !== 'Pilot 01')));
test('un remorcher ales manual, restul automat', s => s.maneuvers[0].pinTugs = ['Remorcher A 40-2'], (s, r) => { const u = r.plans.m1.tugs.map(t => t.res); assert(u.includes('Remorcher A 40-2') && u.length === 2); });
/* --- scenarii aleatorii, repetabile --- */
let seed = 1; const rnd = k => (seed = (seed * 16807) % 2147483647) % k;
const stats = { scenarios: 0, maneuvers: 0, planned: 0, unplanned: 0, replans: 0 }, causes = {};
for (let i = 0; i < 400; i++) {
  const s = D.base(); s.maneuvers = [];
  const count = 3 + rnd(12);
  for (let j = 0; j < count; j++) { const z = rnd(3) ? 'N' : 'A', t = (6 + rnd(10)) * 60 + rnd(12) * 5;
    s.maneuvers.push(D.man('r' + j, 'R' + j, 80 + rnd(220), z, (s.basins[z].length ? s.basins[z][rnd(s.basins[z].length)] : ''), '1', ['intrare', 'iesire', 'schimbare'][rnd(3)], E.hm(t), 20 + rnd(90), ['0', '1x20', '1x40', '1x40+1x20', '2x20+1x10', '2x40 | 3x20'][rnd(6)], { priority: 1 + rnd(3), teams: 1 + (rnd(8) === 0) })); }
  for (const k of ['pilots', 'boats', 'cars', 'tugs', 'teams']) s[k].forEach(x => { if (!rnd(8)) x.off = true; else if (!rnd(8)) x.freeAt = rnd(900); });
  let r = E.optimize(s, { iterations: 12, ms: 60000 });
  const audit = (s, r, fresh) => {
    const v = E.verify(s, r.plans).filter(v => fresh(v.man));
    assert.deepStrictEqual(v, [], 'scenariu ' + i);
    for (const m of s.maneuvers) if (!r.plans[m.id] && m.status !== 'Anulată') assert(r.warnings.some(w => w.man === m.id && w.level === 'bad'), 'manevră pierdută fără avertizare');
  };
  audit(s, r, () => true);
  stats.scenarios++; stats.maneuvers += count; stats.planned += Object.keys(r.plans).length;
  s.maneuvers.filter(m => !r.plans[m.id]).forEach(m => { stats.unplanned++; const c = r.warnings.find(w => w.man === m.id).code; causes[c] = (causes[c] || 0) + 1; });
  /* replanificare: blocări, întârzieri, resursă defectă */
  s.plan = r.plans;
  s.maneuvers.forEach(m => { if (!rnd(5)) m.locked = true; else if (!rnd(3)) m.delay = 30; });
  const pool = s[['pilots', 'boats', 'cars', 'tugs', 'teams'][rnd(5)]]; pool[rnd(pool.length)].off = true;
  const r2 = E.optimize(s, { iterations: 8, ms: 60000 }); stats.replans++;
  s.maneuvers.filter(m => m.locked && s.plan[m.id]).forEach(m => assert.deepStrictEqual(r2.plans[m.id], s.plan[m.id], 'blocare modificată'));
  /* orice neregulă rămasă trebuie să fie anunțată */
  for (const v of E.verify(s, r2.plans)) assert(r2.warnings.some(w => w.man === v.man && w.level === 'bad'), 'neregulă neanunțată ' + v.text);
  audit(s, r2, id => !s.maneuvers.find(m => m.id === id).locked);
}
console.log('ok aleatoriu', JSON.stringify(stats), 'cauze:', JSON.stringify(causes));
/* durată de calcul */
for (const size of [10, 30, 60]) {
  const s = D.base(); s.maneuvers = Array.from({ length: size }, (_, j) => D.man('t' + j, 'T' + j, 100 + j % 3 * 80, j % 4 ? 'N' : 'A', j % 4 ? 'B' + (3 + j % 4) + '0' : '', '1', 'iesire', E.hm(360 + j * 900 / size | 0), 45, '1x20'));
  const t = Date.now(), r = E.optimize(s); console.log('timp', size, 'manevre:', Date.now() - t, 'ms, planificate', Object.keys(r.plans).length);
}
console.log('TOTAL scenarii fixe:', n);
