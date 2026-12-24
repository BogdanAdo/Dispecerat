(function(){
  const TOLERANCE = 10, SEATS = 4;
  const active = m => m.status !== 'Anulată' && (m.status !== 'Finalizată' || new Date(planned(m)).getTime()+Number(m.duration||90)*60000 > Date.now()-86400000);
  const planned = m => new Date(new Date(m.start).getTime() + Number(m.delay || 0) * 60000);
  const plus = (date, mins) => new Date(date.getTime() + mins * 60000);
  const settingsFor = s => ({
    baseNorth: Number(s.carBaseToNorth ?? 25), baseAgigea: Number(s.carBaseToAgigea ?? (Number(s.carBaseToNorth ?? 25)+Number(s.carNorthToAgigea ?? 20))), agigeaBase: Number(s.carAgigeaToBase ?? (Number(s.carAgigeaToNorth ?? 20)+Number(s.carNorthToBase ?? 25))), northAgigea: Number(s.carNorthToAgigea ?? 20),
    agigeaNorth: Number(s.carAgigeaToNorth ?? 20), northBase: Number(s.carNorthToBase ?? 25),
    betweenNorth: Number(s.carWithinNorth ?? 25), betweenAgigea: Number(s.carWithinAgigea ?? 20),
    raw: s, duration: Number(s.duration ?? 90)
  });
  const outbound = (zone,s) => zone==='Mangalia'?Number(s.raw.carBaseToMangalia??60):zone==='Midia'?Number(s.raw.carBaseToMidia??45):zone==='Agigea'?s.baseAgigea:s.baseNorth;
  const inbound = (zone,s) => zone==='Mangalia'?Number(s.raw.carMangaliaToBase??60):zone==='Midia'?Number(s.raw.carMidiaToBase??45):zone==='Agigea'?s.agigeaBase:s.northBase;
  function leg(a,b,s){return a.zone===b.zone&&a.dock&&a.dock===b.dock?0:roadTravel(a.zone,b.zone,s.raw)}
  /* La mutare: pilotul este dus la dana inițială și preluat, la final, de la dana de destinație. */
  function stopsFor(m, s){ return stopsRaw(m, s).filter(x => !(m.pilotOnBoard && x.kind === 'drop')); }
  function stopsRaw(m, s){
    const pilot = m.pilot || m.id;
    if (m.type === 'Sosire') return [{job:m,pilot,kind:'pick',time:plus(planned(m),Number(m.duration||s.duration)),zone:m.zone,dock:m.dock}];
    if (m.type !== 'Mutare') return [{job: m, pilot, kind: 'drop', time: planned(m), zone: m.zone, dock: m.dock}];
    return [
      {job: m, pilot, kind: 'drop', time: planned(m), zone: m.fromZone || m.zone, dock: m.dockFrom},
      {job: m, pilot, kind: 'pick', time: plus(planned(m), Number(m.duration || s.duration)), zone: m.toZone || m.zone, dock: m.dockTo}
    ];
  }
  /* Cei mai mulți piloți aflați simultan în mașină: cei de dus urcă din bază, cei preluați rămân la bord. */
  function maxLoad(stops){
    const fromBase = new Set(), picked = new Set();
    for (const x of stops) { if (x.kind === 'pick') picked.add(x.pilot); else if (!picked.has(x.pilot)) fromBase.add(x.pilot); }
    const onBoard = new Set(fromBase); let max = onBoard.size;
    for (const x of stops) { if (x.kind === 'pick') onBoard.add(x.pilot); else onBoard.delete(x.pilot); max = Math.max(max, onBoard.size); }
    return max;
  }
  /* O cursă care începe la prima oprire cu decalajul dat; adaugă opririle următoare cât timp rămân în ±10 min. */
  function buildTrip(jobs, from, firstEta, s){
    const first = jobs[from], trip = {stops: [], departure: plus(firstEta, -outbound(first.zone, s))};
    let prev = null;
    for (let i = from; i < jobs.length; i++) {
      const next = jobs[i];
      let eta = firstEta, depart = trip.departure;
      if (prev) {
        const travel = leg(prev, next, s);
        /* dacă are timp să treacă pe la bază între opriri, începe o cursă nouă */
        if (plus(prev.eta, inbound(prev.zone, s) + outbound(next.zone, s)) <= next.time) break;
        eta = new Date(Math.max(+plus(prev.eta, travel), +plus(next.time, -TOLERANCE)));
        if (+eta > +plus(next.time, TOLERANCE) || maxLoad([...trip.stops, next]) > SEATS) break;
        depart = plus(eta, -travel);
      }
      prev = {...next, eta, depart, previous: prev?.job || null, trip};
      trip.stops.push(prev);
    }
    trip.returnAt = plus(prev.eta, inbound(prev.zone, s));
    trip.passengers = new Set(trip.stops.map(x => x.pilot));
    trip.load = maxLoad(trip.stops);
    return trip;
  }
  window.buildCarPlan = function(list, carName, settings){
    const s = settingsFor(settings);
    const jobs = list.filter(m => active(m) && m.car === carName && (m.pilotTransport || 'car') === 'car').flatMap(m => stopsFor(m, s)).sort((a, b) => a.time - b.time);
    const trips = [], byId = new Map(), pickById = new Map(), issues = [];
    let i = 0, free = null, last = null;
    while (i < jobs.length) {
      const first = jobs[i], earliest = free ? +plus(free, outbound(first.zone, s)) : -Infinity;
      /* ora exactă are prioritate; mai devreme sau mai târziu (max 10 min) numai dacă intră mai multe opriri sau e necesar */
      let trip = null;
      for (const shift of [0, -5, -10, 5, 10]) {
        const eta = plus(first.time, shift);
        if (+eta < earliest) continue;
        const t = buildTrip(jobs, i, eta, s);
        if (!trip || t.stops.length > trip.stops.length) trip = t;
      }
      if (!trip) {
        trip = buildTrip(jobs, i, new Date(earliest), s);
        issues.push({ids: [last.id, first.job.id], message: `${carName} nu poate ajunge la ${first.job.ship} în ±${TOLERANCE} minute`});
      }
      for (const stop of trip.stops) (stop.kind === 'pick' && stop.job.type==='Mutare' ? pickById : byId).set(stop.job.id, stop);
      trips.push(trip); i += trip.stops.length; free = trip.returnAt; last = trip.stops[trip.stops.length - 1].job;
    }
    return {trips, byId, pickById, issues};
  };
  window.carStopFor = function(m, list, settings){ if (!m.car || (m.pilotTransport || 'car') !== 'car') return null; return window.buildCarPlan(list, m.car, settings).byId.get(m.id) || null; };
  window.carPickupFor = function(m, list, settings){ if (!m.car || (m.pilotTransport || 'car') !== 'car') return null; return window.buildCarPlan(list, m.car, settings).pickById.get(m.id) || null; };
  window.carAssignmentFits = function(m, name, list, settings){ const trial = list.filter(x => x.id !== m.id).concat({...m, car: name}); return window.buildCarPlan(trial, name, settings).issues.every(issue=>!issue.ids.includes(m.id)); };
})();
