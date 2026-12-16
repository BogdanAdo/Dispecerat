/* Server pentru mai mulți utilizatori. Numai module Node (22.13+): http, sqlite, crypto.
   Utilizator nou:  node server.js adduser NUME ROL PAROLA   (ROL: admin|dispecer|operator|vizualizare)
   Pornire:         node server.js            (PORT, DB din variabile de mediu) */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const E = require('./engine.js'), D = require('./demo.js');
const ROLES = ['admin', 'dispecer', 'operator', 'vizualizare'];
const db = new DatabaseSync(process.env.DB || path.join(__dirname, 'dispecerat.db'));
db.exec(`CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY, role TEXT NOT NULL, salt TEXT, hash TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, name TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, at TEXT, user TEXT, what TEXT, before TEXT, after TEXT, why TEXT);`);
const old = db.prepare('SELECT json FROM state').get();
if (old && JSON.parse(old.json).v !== 4) db.prepare('UPDATE state SET json=?, version=version+1').run(JSON.stringify(D.migrate(JSON.parse(old.json))));
if (!old) { const s = D.base(); s.demo = true; db.prepare('INSERT INTO state VALUES(1,1,?)').run(JSON.stringify(s)); }
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');

if (process.argv[2] === 'adduser') {
  const [name, role, pw] = process.argv.slice(3);
  if (!name || !ROLES.includes(role) || !pw || pw.length < 8) { console.error('Folosire: node server.js adduser NUME ' + ROLES.join('|') + ' PAROLA (minim 8 caractere)'); process.exit(1); }
  const salt = crypto.randomBytes(16).toString('hex');
  db.prepare('INSERT OR REPLACE INTO users VALUES(?,?,?,?)').run(name, role, salt, hash(pw, salt));
  db.prepare('DELETE FROM sessions WHERE name=?').run(name);
  console.log('Utilizator salvat: ' + name + ' (' + role + ')'); process.exit(0);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const without = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const LISTS = ['pilots', 'boats', 'cars', 'tugs', 'teams'];
/* Ce are voie fiecare rol să schimbe. Întoarce motivul refuzului sau null. */
function forbidden(role, a, b) {
  if (role === 'admin') return null;
  if (role === 'vizualizare') return 'rolul de vizualizare nu poate modifica';
  if (!same(without(a.cfg, ['now', 'date']), without(b.cfg, ['now', 'date'])) || !same(a.basins, b.basins) || !same(a.companies, b.companies)) return 'numai administratorul schimbă setările și bazinele';
  for (const k of LISTS) {
    if (!same(a[k].map(r => r.id), b[k].map(r => r.id))) return 'numai administratorul adaugă sau elimină resurse';
    if (a[k].some((r, i) => !same(without(r, ['pos', 'off', 'freeAt', 'active']), without(b[k][i], ['pos', 'off', 'freeAt', 'active'])))) return 'numai administratorul schimbă caracteristicile resurselor';
  }
  if (role === 'operator') {
    if (!same(a.plan, b.plan)) return 'operatorul nu poate aproba sau schimba planul';
    if (!same(a.maneuvers.map(m => without(m, ['status', 'delay'])), b.maneuvers.map(m => without(m, ['status', 'delay'])))) return 'operatorul schimbă numai statusul și întârzierea';
  }
  return null;
}
/* Planul primit nu poate introduce alocări duble sau incomplete. */
function unsafe(a, b) {
  const changed = Object.keys(b.plan || {}).filter(id => !same(a.plan?.[id], b.plan[id]));
  if (!changed.length) return null;
  const v = E.verify(b, b.plan).find(v => changed.includes(v.man) || changed.some(id => b.plan[id].teams.some(t => v.text.startsWith(t.res))));
  return v ? v.text : null;
}
const valid = s => s && s.cfg && s.basins && Array.isArray(s.companies) && s.boats?.filter(b => b.active !== false).length <= 2 && Array.isArray(s.maneuvers) && Array.isArray(s.log) && LISTS.every(k => Array.isArray(s[k]));

const clients = new Set();
const FILES = { '/': 'index.html', '/index.html': 'index.html', '/style.css': 'style.css', '/engine.js': 'engine.js', '/demo.js': 'demo.js', '/app.js': 'app.js', '/sw.js': 'sw.js', '/manifest.json': 'manifest.json', '/icon-192.png': 'icon-192.png', '/icon-512.png': 'icon-512.png' };
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json', png: 'image/png' };
const send = (res, code, body, headers) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers }); res.end(body == null ? '' : JSON.stringify(body)); };
const fails = new Map();
function user(req) {
  const t = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return t ? db.prepare('SELECT users.name, users.role, token FROM sessions JOIN users USING(name) WHERE token=? AND expires>?').get(t[1], Date.now()) : null;
}
const body = req => new Promise((ok, no) => { let s = ''; req.on('data', d => { s += d; if (s.length > 2e6) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { no(e); } }); });

const server = http.createServer(async (req, res) => {
  try {
    const url = req.url.split('?')[0];
    if (!url.startsWith('/api/')) {
      const f = FILES[url];
      if (!f) return send(res, 404, { error: 'inexistent' });
      res.writeHead(200, { 'Content-Type': TYPES[f.split('.').pop()] }); return res.end(fs.readFileSync(path.join(__dirname, f)));
    }
    if (req.method !== 'GET' && req.headers['content-type'] !== 'application/json') return send(res, 415, { error: 'cerere nevalidă' });
    if (url === '/api/login' && req.method === 'POST') {
      const { name, password } = await body(req), f = fails.get(name) || { n: 0, until: 0 };
      if (f.until > Date.now()) return send(res, 429, { error: 'prea multe încercări, reveniți peste un minut' });
      const u = db.prepare('SELECT * FROM users WHERE name=?').get(String(name));
      if (!u || !crypto.timingSafeEqual(Buffer.from(hash(String(password), u.salt)), Buffer.from(u.hash))) {
        f.n++; if (f.n >= 5) { f.n = 0; f.until = Date.now() + 60000; } fails.set(name, f);
        return send(res, 401, { error: 'nume sau parolă greșite' });
      }
      fails.delete(name);
      const token = crypto.randomBytes(32).toString('hex');
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token, u.name, Date.now() + 12 * 3600e3);
      return send(res, 200, { name: u.name, role: u.role }, { 'Set-Cookie': `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });
    }
    const me = user(req);
    if (!me) return send(res, 401, { error: 'autentificare necesară' });
    if (url === '/api/me') return send(res, 200, { name: me.name, role: me.role });
    if (url === '/api/logout') { db.prepare('DELETE FROM sessions WHERE token=?').run(me.token); return send(res, 200, {}); }
    if (url === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); res.write('retry: 2000\n\n');
      clients.add(res); req.on('close', () => clients.delete(res));
      return res.write('data: ' + db.prepare('SELECT version FROM state').get().version + '\n\n');
    }
    if (url === '/api/state' && req.method === 'GET') { const r = db.prepare('SELECT * FROM state').get(); return send(res, 200, { version: r.version, state: JSON.parse(r.json) }); }
    if (url === '/api/state' && req.method === 'PUT') {
      const { version, state: next } = await body(req);
      /* de aici până la scriere nu există await: verificarea versiunii și salvarea sunt atomice */
      const row = db.prepare('SELECT * FROM state').get(), cur = JSON.parse(row.json);
      if (version !== row.version) return send(res, 409, { error: 'alt utilizator a modificat datele între timp', version: row.version });
      if (!valid(next)) return send(res, 400, { error: 'date nevalide' });
      const no = forbidden(me.role, cur, next);
      if (no) return send(res, 403, { error: no });
      const risk = unsafe(cur, next);
      if (risk) return send(res, 422, { error: 'plan respins de verificare: ' + risk });
      /* jurnalul nu poate fi rescris de client; autorul este utilizatorul autentificat */
      const at = new Date().toISOString(), fresh = next.log.slice(0, Math.max(1, next.log.length - cur.log.length)).slice(0, 5)
        .map(l => ({ at: new Date().toLocaleString('ro-RO', { timeZone: 'Europe/Bucharest' }), who: me.name, what: String(l.what), before: String(l.before), after: String(l.after), why: String(l.why) }));
      next.log = [...fresh, ...cur.log].slice(0, 500);
      fresh.forEach(l => db.prepare('INSERT INTO audit(at,user,what,before,after,why) VALUES(?,?,?,?,?,?)').run(at, me.name, l.what, l.before, l.after, l.why));
      db.prepare('UPDATE state SET version=?, json=?').run(row.version + 1, JSON.stringify(next));
      clients.forEach(c => c.write('data: ' + (row.version + 1) + '\n\n'));
      return send(res, 200, { version: row.version + 1 });
    }
    send(res, 404, { error: 'inexistent' });
  } catch (e) { console.error(e); if (!res.headersSent) send(res, 400, { error: 'cerere nevalidă' }); }
});
server.listen(process.env.PORT || 8080, () => console.log('Dispecerat pe portul ' + server.address().port));
