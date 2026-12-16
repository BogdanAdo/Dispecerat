/* Utilizare simultană: trei sesiuni reale către server. */
const assert = require('assert'), { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const env = { ...process.env, DB: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'disp-')), 't.db'), PORT: '8791' }, B = 'http://localhost:8791/';
const srv = path.join(__dirname, 'server.js'), E = require('./engine.js');
for (const [n, r] of [['ana', 'dispecer'], ['dan', 'dispecer'], ['olga', 'operator'], ['vlad', 'vizualizare'], ['adi', 'admin']]) execFileSync('node', [srv, 'adduser', n, r, 'parola-test'], { env, stdio: 'ignore' });
const start = () => new Promise(ok => { const p = spawn('node', [srv], { env }); p.stdout.once('data', () => ok(p)); });
let n = 0; const ok = t => console.log('ok server', ++n, t);
(async () => {
  let p = await start();
  const session = async name => {
    const r = await fetch(B + 'api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, password: 'parola-test' }) });
    const cookie = r.headers.get('set-cookie').split(';')[0];
    return { get: async () => (await fetch(B + 'api/state', { headers: { cookie } })).json(),
      put: (version, state) => fetch(B + 'api/state', { method: 'PUT', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ version, state }) }), cookie };
  };
  try {
    assert.strictEqual((await fetch(B + 'api/state')).status, 401); ok('fără autentificare nu există acces');
    assert.strictEqual((await fetch(B + 'dispecerat.db')).status, 404); assert.strictEqual((await fetch(B + 'server.js')).status, 404); ok('baza de date și codul serverului nu sunt servite');
    const [ana, dan, olga, vlad, adi] = await Promise.all(['ana', 'dan', 'olga', 'vlad', 'adi'].map(session));
    const events = await fetch(B + 'api/events', { headers: { cookie: dan.cookie } }), reader = events.body.getReader();
    const read = async () => new TextDecoder().decode((await reader.read()).value);
    let seen = await read(); if (!seen.includes('data: 1')) seen += await read();
    const a = await ana.get(), b = await dan.get();
    a.state.maneuvers[0].delay = 30; b.state.maneuvers[0].delay = 60;
    const res = await Promise.all([ana.put(a.version, a.state), dan.put(b.version, b.state)]);
    assert.deepStrictEqual(res.map(r => r.status).sort(), [200, 409]); ok('două salvări simultane: una trece, cealaltă este refuzată');
    assert((await read()).includes('data: 2')); ok('ceilalți utilizatori sunt anunțați în timp real');
    let c = await vlad.get(); c.state.maneuvers[0].delay = 90; assert.strictEqual((await vlad.put(c.version, c.state)).status, 403); ok('vizualizare: nu poate scrie');
    c = await olga.get(); c.state.plan = E.optimize(c.state, { iterations: 30 }).plans; assert.strictEqual((await olga.put(c.version, c.state)).status, 403); ok('operator: nu poate aproba planul');
    c = await olga.get(); c.state.teams[0].off = true; c.state.log.unshift({ what: 'Echipă indisponibilă', who: 'altcineva' }); assert.strictEqual((await olga.put(c.version, c.state)).status, 200);
    c = await olga.get(); assert.strictEqual(c.state.log[0].who, 'olga'); ok('operator: actualizează disponibilitatea; autorul din jurnal este cel autentificat');
    c.state.cfg.safety = 0; assert.strictEqual((await dan.put(c.version, c.state)).status, 403); ok('dispecer: nu poate schimba regulile');
    c = await dan.get(); c.state.plan = E.optimize(c.state, { iterations: 30 }).plans;
    const bad = JSON.parse(JSON.stringify(c.state)); bad.plan.m1.teams = []; assert.strictEqual((await dan.put(c.version, bad)).status, 422); ok('server: refuză plan fără legători');
    const dbl = JSON.parse(JSON.stringify(c.state)); dbl.plan.m2.pilot = dbl.plan.m1.pilot; dbl.plan.m2.pilotSpan = dbl.plan.m1.pilotSpan; assert.strictEqual((await dan.put(c.version, dbl)).status, 422); ok('server: refuză resursă în două locuri');
    assert.strictEqual((await dan.put(c.version, c.state)).status, 200); ok('dispecer: aprobă un plan valid');
    p.kill(); p = await start();
    const d = await adi.get(); assert(d.state.plan.m1 && d.state.teams[0].off); ok('datele persistă după repornirea serverului');
    await reader.cancel().catch(() => {});
  } finally { p.kill(); }
  console.log('TOTAL server:', n);
})().catch(e => { console.error(e); process.exit(1); });
