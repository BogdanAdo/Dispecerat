/* Date fictive pentru modul DEMO și scenarii de test. */
(function (root) {
'use strict';
const cfg = () => ({ date: '2026-12-16', rotaStart: '2026-12-16', rotaDays: 10, now: 0, safety: 10, lengthLimit: 200, exactCat: null, cat1Both: false, boatBP: 25, segBoat: 13, segCar: 12, carBN: 20, carBA: 25, carNA: 40,
  tugTransfer: 40, tugPrep: 10, lineTravel: 25, lineDuration: 30, lineLead: 10, boardMargin: 0, maxPilotWait: 90, horizon: 1440 });
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
const man = (id, ship, length, zone, basin, berth, type, time, duration, tugs, extra) => {
  const [h, m] = time.split(':').map(Number);
  return { id, ship, length, zone, basin, berth, type, eta: h * 60 + m, requested: null, duration, tugs, teams: 1, priority: 2, status: 'Planificată', delay: 0, locked: false, ...extra };
};
function base() {
  const tugs = ['A', 'B', 'C'].flatMap((letter, company) => [[40, 'N', '40-1'], [40, 'N', '40-2'], [20, 'N', '20-1'], [20, 'N', '20-2'], [10, 'N', '10-1'], [20, 'A', '20-Agigea'], [40, 'A', '40-Agigea']]
    .map(([power, pos, n]) => ({ id: 'Remorcher ' + letter + ' ' + n, power, pos, company, active: company === 0, canTransfer: true, off: false, freeAt: 0 })));
  const person = (i, cat) => ({ id: 'Pilot ' + String(i).padStart(2, '0'), cat, pos: 'B', active: true, off: false, freeAt: 0 });
  return {
    cfg: cfg(),
    basins: { N: ['B30', 'B40', 'B50', 'B60'], A: [] },
    companies: ['Compania A', 'Compania B', 'Compania C'],
    pilots: [...list(3, i => person(i, 1)), ...list(4, i => person(i + 3, 2))],
    boats: list(5, i => ({ id: 'Pilotina ' + i, pos: 'B', active: i <= 2, off: false, freeAt: 0 })),
    cars: list(2, i => ({ id: 'M-' + i, pos: 'B', off: false, freeAt: 0 })),
    tugs,
    teams: list(4, i => ({ id: 'L' + i, people: 4, pos: i > 2 ? 'A' : 'N', off: false, freeAt: 0 })),
    maneuvers: [
      man('m1', 'DEMO Aurora', 230, 'N', 'B30', '12', 'intrare', '08:00', 60, '1x40+1x20'),
      man('m2', 'DEMO Briza', 150, 'N', 'B40', '23', 'iesire', '08:10', 45, '1x20'),
      man('m3', 'DEMO Corvin', 180, 'N', 'B30', '14', 'iesire', '08:30', 45, '1x20'),
      man('m4', 'DEMO Delta', 190, 'A', '', '101', 'intrare', '09:30', 50, '1x40'),
      man('m5', 'DEMO Egreta', 250, 'A', '', '104', 'intrare', '10:30', 70, '2x40'),
      man('m6', 'DEMO Falcon', 120, 'N', 'B50', '31', 'schimbare', '11:00', 40, '1x10|1x20')
    ],
    v: 4, plan: null, log: []
  };
}
/* Aduce datele salvate cu versiuni vechi la forma actuală. */
function migrate(s) {
  if (s.v === 4) return s;
  const map = { B1: 'B30', B2: 'B40', B3: 'B50', B4: 'B60' };
  if (!s.companies) {
    Object.assign(s.cfg, { date: '2026-12-16', rotaStart: '2026-12-16', rotaDays: 10 });
    s.companies = ['Compania A', 'Compania B', 'Compania C'];
    s.basins.N = ['B30', 'B40', 'B50', 'B60'];
  }
  const days = Math.floor((Date.parse(s.cfg.date) - Date.parse(s.cfg.rotaStart)) / 864e5), onDuty = ((Math.floor(days / s.cfg.rotaDays) % 3) + 3) % 3;
  s.tugs.forEach(t => { if (t.active === undefined) t.active = t.company == null || t.company === onDuty; });
  s.basins.A = [];
  [...s.maneuvers, ...Object.values(s.plan || {})].forEach(m => { if (m.zone === 'A') m.basin = ''; else if (map[m.basin]) m.basin = map[m.basin]; });
  s.v = 4;
  return s;
}
const api = { base, man, migrate };
if (typeof module !== 'undefined') module.exports = api; else root.Demo = api;
})(this);
