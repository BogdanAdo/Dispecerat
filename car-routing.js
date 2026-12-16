(function(){
  const active = m => m.status !== 'Anulată' && m.status !== 'Finalizată';
  const planned = m => new Date(new Date(m.start).getTime() + Number(m.delay || 0) * 60000);
  const minutesAfter = (date, mins) => new Date(date.getTime() + mins * 60000);
  const settingsFor = s => ({
    baseNorth: Number(s.carBaseToNorth ?? 25),
    northAgigea: Number(s.carNorthToAgigea ?? 20),
    agigeaNorth: Number(s.carAgigeaToNorth ?? 20),
    northBase: Number(s.carNorthToBase ?? 25),
    betweenNorth: Number(s.carWithinNorth ?? 25),
    betweenAgigea: Number(s.carWithinAgigea ?? 20)
  });
  function outbound(zone, s){return zone==='Agigea'?s.baseNorth+s.northAgigea:s.baseNorth}
  function inbound(zone, s){return zone==='Agigea'?s.agigeaNorth+s.northBase:s.northBase}
  function location(m){return m.type==='Mutare'?m.dockTo:m.dock}
  function leg(a,b,s){if(a.zone===b.zone){if(location(a)&&location(a)===location(b))return 0;return a.zone==='Agigea'?s.betweenAgigea:s.betweenNorth}return a.zone==='Agigea'?s.agigeaNorth:s.northAgigea}
  window.buildCarPlan=function(list,carName,settings){
    const s=settingsFor(settings),jobs=list.filter(m=>active(m)&&m.car===carName).sort((a,b)=>planned(a)-planned(b));
    const trips=[],byId=new Map();let i=0;
    while(i<jobs.length){
      const first=jobs[i],target=planned(first),trip={stops:[],departure:minutesAfter(target,-outbound(first.zone,s)),returnAt:null,passengers:new Set()};
      let prev=null;
      while(i<jobs.length){
        const job=jobs[i],targetTime=planned(job),pilotKey=job.pilot||job.id,proposedPassengers=new Set([...trip.passengers,pilotKey]);
        let eta,depart;
        if(!prev){eta=targetTime;depart=minutesAfter(eta,-outbound(job.zone,s))}
        else{
          const travel=leg(prev.job,job,s),earliest=minutesAfter(prev.eta,travel);
          eta=new Date(Math.max(+earliest,+minutesAfter(targetTime,-10)));
          if(+eta>+minutesAfter(targetTime,10)||proposedPassengers.size>4)break;
          depart=minutesAfter(eta,-travel);
        }
        const stop={job,eta,depart,trip,previous:prev?.job||null};trip.stops.push(stop);trip.passengers=proposedPassengers;byId.set(job.id,stop);prev=stop;i++;
      }
      const last=trip.stops[trip.stops.length-1];trip.returnAt=minutesAfter(last.eta,inbound(last.job.zone,s));trips.push(trip);
    }
    const issues=[];
    for(let n=0;n<trips.length-1;n++){
      const a=trips[n],b=trips[n+1],nextDeparture=b.departure;
      if(+a.returnAt>+minutesAfter(nextDeparture,10)){
        const ids=[a.stops[a.stops.length-1].job.id,b.stops[0].job.id];
        issues.push({ids,message:`${carName} nu revine la bază la timp pentru următoarea cursă`});
      }
    }
    return {trips,byId,issues};
  };
  window.carStopFor=function(m,list,settings){if(!m.car)return null;return window.buildCarPlan(list,m.car,settings).byId.get(m.id)||null};
  window.carAssignmentFits=function(m,name,list,settings){const trial=list.filter(x=>x.id!==m.id).concat({...m,car:name});return window.buildCarPlan(trial,name,settings).issues.length===0};
})();
