const AUTH_STORE='port-control-passwords-v1';
const AUTH_SESSION='port-control-auth-role';
const auth$=selector=>document.querySelector(selector);
const authBytesToBase64=bytes=>btoa(String.fromCharCode(...bytes));
const authBase64ToBytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));

async function passwordHash(password,salt){
  if(!crypto.subtle)throw new Error('Autentificarea cu parolă necesită HTTPS (GitHub Pages) sau localhost.');
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:180000,hash:'SHA-256'},key,256);
  return authBytesToBase64(new Uint8Array(bits));
}
async function savePassword(password){
  const salt=crypto.getRandomValues(new Uint8Array(16));
  return{salt:authBytesToBase64(salt),hash:await passwordHash(password,salt)};
}
async function verifyPassword(password,record){
  if(!record)return false;
  return(await passwordHash(password,authBase64ToBytes(record.salt)))===record.hash;
}
function cloudAuth(){const sync=window.portControlSync;return !!(sync&&sync.configured('Dispecer')&&sync.configured('Pilot'))}
function readAuth(){try{return JSON.parse(localStorage.getItem(AUTH_STORE)||'null')}catch{return null}}
function authError(id,message){auth$(id).textContent=message}
function showAuthMode(setup){
  auth$('#authGate').classList.remove('hidden');
  auth$('#authSetup').classList.toggle('hidden',!setup);
  auth$('#authLogin').classList.toggle('hidden',setup);
  if(setup)auth$('#setupDispatch').focus();else auth$('#loginPassword').focus();
}
async function authenticateAs(role,password=null){
  if(window.portControlSync?.available()&&(window.portControlSync.configured('Dispecer')||window.portControlSync.configured('Pilot'))&&!window.portControlSync.configured(role))throw new Error('Contul Supabase pentru acest rol nu este configurat încă.');
  if(window.portControlSync?.configured(role)){
    const result=password!==null?await window.portControlSync.login(role,password,state):await window.portControlSync.restore(role,state);
    if(!result.configured)throw new Error('Nu există o sesiune Supabase activă. Autentifică-te din nou.');
  }
  state.role=role;sessionStorage.setItem(AUTH_SESSION,role);auth$('#logoutBtn').textContent=role==='Dispecer'?'D':'P';
  auth$('#authGate').classList.add('hidden');render();
}

auth$('#authSetupForm').onsubmit=async event=>{
  event.preventDefault();authError('#setupError','');
  const dispatch=auth$('#setupDispatch').value,pilot=auth$('#setupPilot').value;
  if(dispatch.length<8||pilot.length<8){authError('#setupError','Fiecare parolă trebuie să aibă cel puțin 8 caractere.');return}
  if(dispatch!==auth$('#setupDispatch2').value||pilot!==auth$('#setupPilot2').value){authError('#setupError','Confirmările parolelor nu coincid.');return}
  if(dispatch===pilot){authError('#setupError','Alege parole diferite pentru dispeceri și piloți.');return}
  try{localStorage.setItem(AUTH_STORE,JSON.stringify({dispatcher:await savePassword(dispatch),pilot:await savePassword(pilot)}));await authenticateAs('Dispecer',dispatch)}
  catch(error){authError('#setupError',error.message||'Nu am putut salva parolele.')}
};

auth$('#authLoginForm').onsubmit=async event=>{
  event.preventDefault();authError('#loginError','');
  try{
    const config=readAuth(),password=auth$('#loginPassword').value;
    const sync=window.portControlSync;
    if(sync?.configured('Dispecer')&&sync?.configured('Pilot')){
      let lastError;
      for(const role of ['Dispecer','Pilot']){
        try{await authenticateAs(role,password);return}catch(error){lastError=error}
      }
      throw lastError||new Error('Parolă incorectă.');
    }
    if(await verifyPassword(password,config?.dispatcher))await authenticateAs('Dispecer',password);
    else if(await verifyPassword(password,config?.pilot))await authenticateAs('Pilot',password);
    else authError('#loginError','Parolă incorectă.');
  }catch(error){authError('#loginError',error.message||'Autentificarea nu a reușit.')}
};

auth$('#passwordsBtn').onclick=()=>{if(state.role==='Dispecer')auth$('#passwordDialog').showModal()};
auth$('#passwordForm').onsubmit=async event=>{
  event.preventDefault();authError('#passwordError','');
  if(state.role!=='Dispecer'){authError('#passwordError','Numai dispecerul poate schimba parolele.');return}
  const current=auth$('#currentAccountPassword').value,dispatch=auth$('#newDispatchPassword').value,dispatch2=auth$('#confirmDispatchPassword').value,pilot=auth$('#newPilotPassword').value,pilot2=auth$('#confirmPilotPassword').value;
  if(dispatch.length<8||pilot.length<8){authError('#passwordError','Fiecare parolă trebuie să aibă cel puțin 8 caractere.');return}
  if(dispatch!==dispatch2||pilot!==pilot2){authError('#passwordError','Confirmările parolelor nu coincid.');return}
  if(dispatch===pilot){authError('#passwordError','Alege parole diferite pentru dispecer și pilot.');return}
  try{
    if(window.portControlSync?.configured('Dispecer'))await window.portControlSync.changeRolePasswords(current,dispatch,pilot);
    else{
      const config=readAuth();
      if(!await verifyPassword(current,config?.dispatcher)){authError('#passwordError','Parola actuală a dispecerului nu este corectă.');return}
      config.dispatcher=await savePassword(dispatch);config.pilot=await savePassword(pilot);localStorage.setItem(AUTH_STORE,JSON.stringify(config));
    }
    auth$('#passwordDialog').close();auth$('#passwordForm').reset();toast('Parolele dispecerului și pilotului au fost actualizate.');
  }catch(error){authError('#passwordError',error.message||'Nu am putut actualiza parolele.')}
};

auth$('#logoutBtn').onclick=async()=>{
  await window.portControlSync?.logout();sessionStorage.removeItem(AUTH_SESSION);state.role='Vizualizare';auth$('#logoutBtn').textContent='↪';save();
  auth$('#authLoginForm').reset();authError('#loginError','');showAuthMode(!readAuth()&&!cloudAuth());
};

const savedAuth=readAuth(),sessionRole=sessionStorage.getItem(AUTH_SESSION);
if(!savedAuth&&!cloudAuth())showAuthMode(true);
else if(sessionRole==='Dispecer'||sessionRole==='Pilot')authenticateAs(sessionRole).catch(error=>{sessionStorage.removeItem(AUTH_SESSION);authError('#loginError',error.message||'Sesiunea nu a putut fi restaurată.');showAuthMode(false)});
else showAuthMode(false);

/* Buton „arată parola”: când parola este vizibilă, confirmarea se completează singură și se ascunde */
(function(){const pairs={setupDispatch:'setupDispatch2',setupPilot:'setupPilot2',newDispatchPassword:'confirmDispatchPassword',newPilotPassword:'confirmPilotPassword'};
document.querySelectorAll('input[type=password]').forEach(input=>{const wrap=document.createElement('span');wrap.className='pw-wrap';input.parentNode.insertBefore(wrap,input);wrap.appendChild(input);const b=document.createElement('button');b.type='button';b.className='pw-eye';b.title='Arată/ascunde parola';b.setAttribute('aria-label','Arată parola');b.textContent='👁';wrap.appendChild(b);
const confirm=pairs[input.id]?document.getElementById(pairs[input.id]):null,sync=()=>{if(confirm&&input.type==='text')confirm.value=input.value};
input.addEventListener('input',sync);
b.onclick=()=>{const show=input.type==='password';input.type=show?'text':'password';b.textContent=show?'🙈':'👁';b.setAttribute('aria-label',show?'Ascunde parola':'Arată parola');if(confirm){const label=confirm.closest('label');if(label)label.style.display=show?'none':'';sync()}}})})();
