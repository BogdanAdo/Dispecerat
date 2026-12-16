(()=>{
  const config=window.PORT_CONTROL_SUPABASE;
  const client=window.supabase?.createClient&&config?.url&&config?.publishableKey
    ?window.supabase.createClient(config.url,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})
    :null;
  let channel=null,connectedRole=null,pushing=false,remoteRevision=0;
  const roleKey=role=>role==='Dispecer'?'dispatcherEmail':'pilotEmail';
  const roleCode=role=>role==='Dispecer'?'dispatcher':'pilot';
  function status(message,online=false){const el=document.querySelector('#syncStatus');if(el){el.textContent=message;el.dataset.online=online?'true':'false'}}
  function fail(error){console.error('Supabase sync:',error);status('Sincronizare indisponibilă',false);throw error}
  async function currentRole(){const {data,error}=await client.rpc('current_port_control_role');if(error)throw error;return data}
  async function receive(payload,revision){if(!payload)return;if(Number(revision||0)<remoteRevision)return;remoteRevision=Number(revision||remoteRevision);window.applyCloudState?.(payload)}
  async function start(role,seedState){
    if(!client)throw new Error('Clientul Supabase nu s-a încărcat. Verifică conexiunea la internet.');
    const assigned=await currentRole();if(assigned!==roleCode(role))throw new Error('Contul nu are rolul necesar în Supabase.');
    const {data,error}=await client.from('port_control_state').select('payload,revision').eq('id','main').maybeSingle();if(error)throw error;
    if(data?.payload)await receive(data.payload,data.revision);
    else if(role==='Dispecer'){
      const {data:seed,error:seedError}=await client.rpc('save_dispatch_state',{p_payload:seedState,p_expected_revision:0});if(seedError)throw seedError;await receive(seed.payload,seed.revision);
    }else throw new Error('Dispecerul nu a publicat încă datele inițiale.');
    if(channel)await client.removeChannel(channel);
    channel=client.channel('port-control-state-live').on('postgres_changes',{event:'*',schema:'public',table:'port_control_state',filter:'id=eq.main'},event=>receive(event.new?.payload,event.new?.revision)).subscribe((state)=>{if(state==='SUBSCRIBED')status('Sincronizat în timp real',true);else if(state==='CHANNEL_ERROR'||state==='TIMED_OUT')status('Se reconectează…',false)});
    connectedRole=role;return true;
  }
  async function login(role,password,seedState){
    const email=config?.[roleKey(role)];if(!email)return{configured:false};
    if(!client)throw new Error('Clientul Supabase nu s-a încărcat. Verifică conexiunea la internet.');
    const {error}=await client.auth.signInWithPassword({email,password});if(error)throw error;
    await start(role,seedState);return{configured:true};
  }
  async function restore(role,seedState){
    if(!config?.[roleKey(role)])return{configured:false};
    if(!client)throw new Error('Clientul Supabase nu s-a încărcat. Verifică conexiunea la internet.');
    const {data,error}=await client.auth.getSession();if(error)throw error;if(!data.session)return{configured:false};
    await start(role,seedState);return{configured:true};
  }
  async function publish(state,role,operation){
    if(!client||!connectedRole||connectedRole!==role||pushing)return;
    pushing=true;
    try{
      if(role==='Dispecer'){
        const {data,error}=await client.rpc('save_dispatch_state',{p_payload:state,p_expected_revision:remoteRevision});if(error)throw error;await receive(data.payload,data.revision);
      }else if(role==='Pilot'&&operation?.pilotDelayId){
        const {data,error}=await client.rpc('set_pilot_delay',{p_maneuver_id:operation.pilotDelayId,p_delay:operation.delay});if(error)throw error;
        await receive(data.payload,data.revision);
      }
      status('Sincronizat în timp real',true);
    }catch(error){status('Eroare de sincronizare',false);console.error('Supabase sync:',error);const {data}=await client.from('port_control_state').select('payload,revision').eq('id','main').maybeSingle();if(data?.payload){remoteRevision=Number(data.revision||0);window.applyCloudState?.(data.payload)}window.toast?.('Modificarea nu s-a sincronizat. Datele au fost reîncărcate din server.') }finally{pushing=false}
  }
  async function logout(){connectedRole=null;if(channel){await client?.removeChannel(channel);channel=null}if(client)await client.auth.signOut();status('Deconectat',false)}
  async function changeRolePasswords(currentPassword,dispatcherPassword,pilotPassword){
    if(!client||connectedRole!=='Dispecer')throw new Error('Numai dispecerul autentificat poate schimba parolele.');
    const email=config?.dispatcherEmail;if(!email||!config?.pilotEmail)throw new Error('Adresele ambelor conturi nu sunt configurate.');
    const {error:loginError}=await client.auth.signInWithPassword({email,password:currentPassword});if(loginError)throw new Error('Parola actuală a dispecerului nu este corectă.');
    const {data,error}=await client.functions.invoke('admin-passwords',{body:{dispatcherEmail:email,pilotEmail:config.pilotEmail,dispatcherPassword,pilotPassword}});
    if(error){let detail=data?.error||'';try{if(!detail&&error.context?.json){const body=await error.context.json();detail=body?.error||''}}catch{}if(error.name==='FunctionsFetchError')throw new Error('Nu am putut contacta funcția admin-passwords. Verifică dacă a fost publicată în proiectul Supabase wwujfohrrhwbevcaltry.');throw new Error(detail||error.message||'Funcția admin-passwords a răspuns cu eroare.')}
    if(data?.error)throw new Error(data.error);
  }
  window.portControlSync={available:()=>!!client,configured:role=>!!config?.[roleKey(role)],login,restore,publish,logout,status,changeRolePasswords};
})();
