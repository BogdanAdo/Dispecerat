(()=>{
  const $=selector=>document.querySelector(selector);
  const escRequest=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const tugNeedLabel=request=>[40,20,10].filter(power=>request.tugRequirements?.[power]).map(power=>`${request.tugRequirements[power]} × ${power} t`).join(' + ')||'Niciun remorcher selectat';
  function renderRequests(){
    $('#requestList').innerHTML=state.requests.length?state.requests.map((r,index)=>`<article class="request-card"><span class="request-order">${index+1}</span><div class="request-main"><b>${escRequest(r.ship)}</b><small>${r.length} m · ${escRequest(r.type)} · ${r.type==='Mutare'?`${escRequest(r.fromZone)} · ${escRequest(r.basinFrom)}${r.dockFrom?' / Dana '+escRequest(r.dockFrom):''} → `:''}${escRequest(r.zone)} · ${escRequest(r.basin||'Fără bazin')}${r.dock?' · Dana '+escRequest(r.dock):''}</small></div><div class="request-tugs"><b>${escRequest(tugNeedLabel(r))}</b><small>remorchere solicitate</small></div>${state.role==='Dispecer'?`<button class="mini-btn" data-remove-request="${escRequest(r.id)}" title="Elimină cererea">×</button>`:''}</article>`).join(''):'<div class="empty"><b>Lista de cereri este goală</b>Adaugă navele solicitate în același moment.</div>';
    $('#proposalPanel').classList.toggle('hidden',!state.queueProposal);
    $('#acceptProposalBtn').hidden=state.role!=='Dispecer'||!state.queueProposal?.items?.length;
    if(state.queueProposal){const proposal=state.queueProposal;$('#proposalList').innerHTML=(proposal.items||[]).map((item,index)=>{const m=item.maneuver,dock=m.type==='Mutare'?m.dockTo:m.dock;return `<article class="proposal-card"><span class="request-order">${index+1}</span><div class="request-main"><b>${escRequest(m.ship)} · ${escRequest(m.type)}</b><small>${m.type==='Mutare'?`${escRequest(m.fromZone)} · ${escRequest(m.basinFrom||'Fără bazin')} / Dana ${escRequest(m.dockFrom||'—')} → `:''}${escRequest(m.zone)} · ${escRequest(m.basin||'Fără bazin')}${dock?' · Dana '+escRequest(dock):''} · start ${dateLabel(m.start)} ${time(m.start)}</small><small>Pilot ${escRequest(m.pilot)} · ${escRequest(m.boat||'Fără pilotină')} · ${escRequest(m.car)}</small></div><div class="request-tugs"><b>${(m.tugs||[]).map(name=>{let t=state.inventory.tugs.find(x=>x.name===name);return escRequest(name)+(t?` ${t.power}t`:'')}).join(', ')}</b><small>${m.duration} min</small></div></article>`}).join('')+(proposal.blocked||[]).map(x=>`<div class="alert"><b>${escRequest(x.ship)}:</b> ${escRequest(x.message)}</div>`).join('');}
    document.querySelectorAll('[data-remove-request]').forEach(button=>button.onclick=()=>{state.requests=state.requests.filter(x=>x.id!==button.dataset.removeRequest);state.queueProposal=null;save();});
  }
  function tugCombinations(requirements){
    const slots=[...Array(Number(requirements?.[40]||0)).fill(40),...Array(Number(requirements?.[20]||0)).fill(20),...Array(Number(requirements?.[10]||0)).fill(10)],available=active('tugs');let combinations=[];
    function choose(index,picked){if(index===slots.length){combinations.push(picked);return}const needed=slots[index],allowed=needed===10?[10,20]:needed===20?[20,40]:[40];for(const power of allowed)for(const tug of available.filter(t=>Number(t.power)===power&&!picked.some(x=>x.name===t.name)))choose(index+1,[...picked,tug])}
    if(slots.length)choose(0,[]);else combinations=[[]];return combinations;
  }
  function makeCandidate(request,start,pilot,boat,car,tugs){
    const stamp=dtLocal(start),pilotTransport=maneuverBoatOnly(request)?'boat':maneuverRoadMode(request)==='midia'?'personal':maneuverRoadMode(request)==='car'?'car':request.type==='Plecare'?'boat':'car';return{id:uid(),requestId:request.id,ship:request.ship,length:Number(request.length),type:request.type,zone:request.zone,basin:request.basin,dock:request.type==='Mutare'?'':request.dock||'',fromZone:request.type==='Mutare'?request.fromZone:request.zone,toZone:request.zone,basinFrom:request.type==='Mutare'?request.basinFrom:request.basin,dockFrom:request.type==='Mutare'?request.dockFrom||'':'',dockTo:request.type==='Mutare'?request.dock||'':'',duration:Number(state.settings.duration||90),start:stamp,pilotBoardAt:request.type==='Sosire'?stamp.slice(11,16):'',pilot:pilot.name,boat:boat?.name||'',car:pilotTransport==='car'?car?.name||'':'',pilotTransport,tugs:tugs.map(t=>t.name),lines:'',status:'Planificată',notes:'Propusă din lista de cereri simultane',tugReq:maneuverHasRada(request)?{40:0,20:0,10:0}:{...request.tugRequirements},tugNeed:tugs.reduce((sum,t)=>sum+Number(t.power||0),0)};
  }
  function assignmentsFor(request,start,scheduled){
    const pilotList=active('pilots').filter(p=>p.cat===1||requiredPilot(request.length)===2).sort((a,b)=>a.cat-b.cat);
    const rada=maneuverBoatOnly(request),road=maneuverRoadMode(request),boats=road&&!rada||request.type==='Mutare'&&!rada?[null]:active('boats'),cars=rada||road==='midia'||request.type==='Plecare'&&!road?[null]:active('cars'),tugSets=maneuverHasRada(request)?[[]]:tugCombinations(request.tugRequirements);let first=null,count=0;
    if(!pilotList.length||!boats.length||!cars.length||!tugSets.length)return{first:null,count:0};
    const base=state.maneuvers;try{
      for(const pilot of pilotList)for(const boat of boats)for(const car of cars)for(const tugs of tugSets){
        const trial=makeCandidate(request,start,pilot,boat,car,tugs);state.maneuvers=base.concat(scheduled.map(x=>x.maneuver),trial);const problems=conflicts(trial);state.maneuvers=base;
        if(!problems.length){count++;if(!first)first=trial;if(count>=100) return{first,count}}
      }
    }finally{state.maneuvers=base}
    return{first,count};
  }
  function waitingForSameBasinPriority(request,remaining){
    return request.type==='Sosire'&&!!request.basin&&remaining.some(other=>(other.type==='Plecare'||other.type==='Mutare')&&other.zone===request.zone&&other.basin===request.basin);
  }
  function determineOrder(){
    if(state.role!=='Dispecer'||!state.requests.length)return;
    const date=$('#dateFilter').value||new Date().toLocaleDateString('en-CA'),timeValue=$('#requestTime').value;
    if(!timeValue){toast('Alege ora solicitată pentru grup.');return}
    let cursor=new Date(`${date}T${timeValue}`),remaining=[...state.requests],scheduled=[],blocked=[];
    for(let n=0;n<state.requests.length&&remaining.length;n++){
      let chosen=null,attempts=0;cursor=new Date(`${date}T${timeValue}`);
      while(!chosen&&attempts<48){
        const options=remaining.map((request,index)=>({request,index,...assignmentsFor(request,cursor,scheduled)})).filter(x=>x.first&&!waitingForSameBasinPriority(x.request,remaining));
        if(options.length){options.sort((a,b)=>a.count-b.count||b.request.tugCount-a.request.tugCount||b.request.tugPower-a.request.tugPower||b.request.length-a.request.length||a.index-b.index);chosen=options[0];break}
        cursor=new Date(+cursor+15*60000);attempts++;
      }
      if(!chosen){for(const request of remaining)blocked.push({ship:request.ship,message:'Nu s-a găsit o alocare fezabilă în următoarele 12 ore.'});break}
      scheduled.push({requestId:chosen.request.id,maneuver:chosen.first});remaining=remaining.filter(r=>r.id!==chosen.request.id);
    }
    state.queueProposal={date,requestedTime:timeValue,items:scheduled,blocked};save();toast(scheduled.length?`Ordine propusă pentru ${scheduled.length} manevre.`:'Nu a fost găsită o ordine fezabilă.');
  }
  function configureRequestLocations(){const move=$('#requestType').value==='Mutare';$('#requestFromZoneWrap').classList.toggle('hidden',!move);$('#requestFromBasinWrap').classList.toggle('hidden',!move);$('#requestFromDockWrap').classList.toggle('hidden',!move);$('#requestBasin').required=false;$('#requestFromBasin').required=false;populateBasins($('#requestBasin'),$('#requestZone').value,$('#requestBasin').value);populateBasins($('#requestFromBasin'),$('#requestFromZone').value,$('#requestFromBasin').value)}
  $('#requestZone').onchange=()=>populateBasins($('#requestBasin'),$('#requestZone').value,$('#requestBasin').value);
  $('#requestFromZone').onchange=()=>populateBasins($('#requestFromBasin'),$('#requestFromZone').value,$('#requestFromBasin').value);
  $('#requestType').onchange=configureRequestLocations;
  $('#addRequestBtn').onclick=()=>{if(state.role!=='Dispecer')return;$('#requestForm').reset();$('#requestType').value='Sosire';['requestTug40','requestTug20','requestTug10'].forEach(id=>$('#'+id).value=0);configureRequestLocations();$('#requestDialog').showModal()};
  $('#requestForm').onsubmit=event=>{event.preventDefault();if(state.role!=='Dispecer')return;const type=$('#requestType').value,tugRequirements={40:Number($('#requestTug40').value),20:Number($('#requestTug20').value),10:Number($('#requestTug10').value)},tugCount=Object.values(tugRequirements).reduce((a,b)=>a+b,0),tugPower=40*tugRequirements[40]+20*tugRequirements[20]+10*tugRequirements[10],request={id:uid(),ship:$('#requestShip').value.trim(),length:Number($('#requestLength').value),type,zone:$('#requestZone').value,basin:$('#requestBasin').value,dock:$('#requestDock').value.trim(),fromZone:$('#requestFromZone').value,basinFrom:$('#requestFromBasin').value,dockFrom:$('#requestFromDock').value.trim(),tugRequirements,tugCount,tugPower};if(!request.ship||!Number.isFinite(request.length)||request.length<=0||!Number.isInteger(tugCount)||Object.values(tugRequirements).some(n=>!Number.isInteger(n)||n<0)){toast('Completează numele și lungimea navei. Remorcherele pot lipsi (nu sunt obligatorii pentru toate manevrele).');return}if(type==='Mutare'&&request.zone===request.fromZone&&request.basin===request.basinFrom&&request.dock===request.dockFrom){toast('Locația inițială și cea finală trebuie să fie diferite.');return}state.requests.push(request);state.queueProposal=null;$('#requestDialog').close();save();toast('Cererea a fost adăugată în listă.')};
  $('#orderRequestsBtn').onclick=determineOrder;
  $('#acceptProposalBtn').onclick=()=>{if(state.role!=='Dispecer'||!state.queueProposal?.items?.length)return;const proposal=state.queueProposal;state.maneuvers.push(...proposal.items.map(x=>x.maneuver));state.requests=state.requests.filter(r=>!proposal.items.some(x=>x.requestId===r.id));state.queueProposal=null;$('#dateFilter').value=proposal.date;save();switchView('schedule');toast('Manevrele propuse au fost adăugate în program.')};
  if(!$('#requestTime').value)$('#requestTime').value=dtLocal(new Date(Date.now()+3600000)).slice(11,16);
  window.renderRequests=renderRequests;
})();
