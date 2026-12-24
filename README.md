# Port Control · Constanța

Aplicație web responsive, instalabilă pe telefon (PWA), pentru demonstrarea fluxului de planificare a manevrelor portuare. Interfața este în limba română și poate fi publicată ca site static prin GitHub Pages.

## Deschidere și publicare

Pentru o previzualizare locală, deschide `index.html` în browser. Pentru instalarea PWA și funcționarea cache-ului offline, servește proiectul prin HTTPS (GitHub Pages oferă HTTPS).

În GitHub: încarcă fișierele în repository, apoi deschide **Settings → Pages**, selectează ramura principală și folderul `/ (root)`, apoi salvează. După publicare, deschide adresa Pages pe telefon și folosește „Add to Home Screen” / „Adaugă la ecranul principal”.

## Funcții incluse

- Programarea manevrelor în bazinele B30, B40, B50 și B60 din Constanța Nord și PL / Bazin Mare din Agigea, inclusiv mutări între zone. Se introduc danele pentru sosire/plecare și danele inițială/finală la mutare.
- Opțiune „Fără bazin”; în acest caz, câmpul de dană devine opțional, iar verificarea nu rezervă un bazin.
- Butonul de optimizare arată modificările propuse și le aplică numai după acceptul dispecerului.
- Ocuparea bazinului: la plecare și mutare, bazinul inițial se eliberează după 30 min; la sosire, ora manevrei este urcarea pilotului, iar nava ajunge în bazin după 45–60 min (calculul folosește 45). La mutare, bazinul final e rezervat din momentul părăsirii celui inițial. Valorile se schimbă în Configurare.
- Cererile simultane pornesc fiecare de la ora cerută; se decalează numai dacă există un conflict.
- Lucrează cel mult două pilotine. Numele din liste pot fi modificate sau șterse.
- Necesarul de remorchere se introduce pe tonaj și se respectă exact; transferul între zone se calculează din poziția remorcherului.
- Pilotul are nevoie de timp de deplasare între două manevre. Manevrele în desfășurare nu sunt realocate.
- Transportul pilotului după manevră se alege între mașină, pilotină și remorcher. La sosire, pilotina duce pilotul la navă; implicit, mașina îl preia de la dana de destinație după terminare. La plecare, pilotina îl preia la finalizare. La mutare, mașina îl preia la dana de destinație după mutare. Piloții pot fi preluați cu un remorcher dacă acesta este ales.
- O pilotină poate deservi manevre suprapuse în aceeași zonă dacă piloții transportați însumează cel mult cinci. Dacă a dus piloți la sosiri apropiate și ajunge la punctul de transfer la cel puțin 30 de minute după ultima îmbarcare, poate fi reutilizată pentru o plecare, în limita capacității.
- După o plecare, când următoarea navă este la mai mult de 30 de minute, pilotina merge la Șerpărie pentru preluarea/debarcarea piloților. La cel mult 30 de minute, pilotul așteaptă pe pilotină până la sosirea navei. Dacă același pilot trece direct de la plecare la sosire, se planifică transferul cu durata estimată de 30 de minute.
- Formularul manevrei cere doar ora. Data pentru o manevră nouă vine din filtrul de zi; la editare data inițială se păstrează.
- Remorchere: la plecare intervalul de utilizare este primele 30 min; la sosire, ultimele 40 min; la mutare, toată manevra. Ora îmbarcării pilotului este introdusă pentru estimarea sosirii remorcherelor: +15 min în Agigea, +30 min în Constanța Nord. Dacă estimarea este după începutul intervalului final de folosire, apare avertizare. Remorcherele sunt ținute ocupate din estimata sosire la navă până la terminarea manevrei. Un remorcher poate fi folosit din nou când intervalele nu se suprapun; între zone se adaugă și timpul configurat pentru transfer.
- Dacă puterea cerută nu este disponibilă, algoritmul folosește doar treapta imediat superioară: 10 t poate fi înlocuit cu 20 t, iar 20 t cu 40 t. O cerere de 10 t nu este acoperită cu 40 t.
- Pentru fiecare remorcher se configurează staționarea în Constanța Nord sau Agigea. La optimizare, remorcherele staționate în aceeași zonă cu manevra au prioritate.
- Pentru transportul cu mașina, opririle sunt preluări la finalul manevrelor. Se verifică numărul de piloți aflați simultan la bord, cu maximum patru. Sosirea mașinii la fiecare oprire poate fi cu cel mult 10 minute mai devreme sau mai târziu decât ora necesară. Dacă traseul nu încape, încearcă o cursă nouă din bază și verifică dacă mașina are timp să revină. Timpii editabili impliciți: Bază–Constanța Nord 25 min, Constanța Nord–Agigea 20 min, Agigea–Constanța Nord 20 min, Constanța Nord–bază 25 min; între dane din aceeași zonă, 25 min în Constanța Nord și 20 min în Agigea.
- Nave cu lungime zecimală, durată configurabilă, timp planificat, stare și note de întârziere.
- Inventare editabile de piloți (categoria 1/2), pilotine, exact două mașini inițiale, remorchere cu tonaj/companie/zonă și echipe de legători.
- Selectarea resurselor active pentru tură din inventarul complet.
- Verificări pentru bazin ocupat, suprapunerea piloților, limitele de capacitate pentru mașini/pilotine și disponibilitatea remorcherelor.
- Acțiune de optimizare care păstrează orele introduse și caută alocări disponibile pentru resursele lipsă sau aflate în conflict.
- Actualizare manuală a întârzierilor/notelor și stării unei manevre; anulare cu păstrarea înregistrării.
- Export/import JSON, scenariu demo, filtre, dashboard și funcționare offline după prima încărcare.
- Fereastră „Situație live” cu manevre active, mașini aflate pe traseele calculate și pilotine asociate manevrelor în desfășurare.
- Listă de cereri simultane cu navă, lungime, zonă, bazin, dană și necesar pe tonaj (cantități de 40 t, 20 t și 10 t). Propunerea selectează remorchere concrete din inventarul activ, ordonează cererile după resursele disponibile, apoi le programează succesiv; dispecerul poate aplica sau respinge ordinea.
- Acces local cu două parole distincte, setate la prima utilizare; parola stabilește rolul de dispecer sau pilot. Dispecerul poate edita programul și resursele, iar pilotul poate schimba numai decalajul unei manevre. Parolele sunt hash-uite și rămân doar în browserul dispozitivului.
- Decalajul modificat de pilot actualizează ora efectivă și declanșează recalcularea automată a alocărilor și curselor; ora planificată originală este păstrată. Editarea orei, duratei, zonei, danei sau transportului pilotului declanșează aceeași recalculare.

## Reguli și ipoteze implementate

- Pilotul categoria 1 poate deservi orice navă; categoria 2 poate deservi nave de cel mult pragul configurat (implicit 200 m). La exact prag categoria se alege în Configurare (implicit 2).
- Echipa de legători rămâne selectabilă și vizibilă, dar nu influențează verificările sau optimizarea.
- Nu se admit două manevre simultane în același bazin sau folosind aceeași resursă identificată.
- Mutarea cere bazine inițial și final diferite.
- Durata implicită este 90 min; intervalul de siguranță implicit este 10 min. Timpii standard de remorcare sunt 30 min la plecare, 40 min la sosire și întreaga durată la mutare ca regulă de domeniu, dar în această interfață nu sunt încă transformați în intervale distincte pe linia de timp.
- Timpurile pentru transfer, deplasarea legătorilor și pilotinelor sunt configurabile și păstrate ca setări, dar optimizatorul demonstrativ nu rutează resursele pe segmente și nu calculează deplasări.
- Ora de începere este tratată ca fixă: optimizarea nu o schimbă. Dacă utilizatorul modifică manual ora, noua oră este salvată și devine ora afișată.

## Limitări importante

Aceasta este o versiune demonstrativă. Sincronizarea Supabase este pregătită în cod, dar rămâne inactivă până la crearea conturilor Auth, atribuirea rolurilor și completarea adreselor de e-mail din configurație. Până atunci, datele și hash-urile parolelor rămân locale în browser; utilizatorii pot ocoli controlul local, deci nu reprezintă securitate potrivită pentru operare reală. Nu include jurnal de audit, GPS, export Excel/PDF sau motor matematic global CP-SAT/MILP. Optimizarea este o alocare euristică simplă, nu certifică fezabilitatea operațională și poate rata combinații mai bune.

## Pregătirea sincronizării Supabase

Aplicația include un client Supabase și schema pentru sincronizarea stării programului. Configurația proiectului este în `supabase-config.js`; cheia publishable poate fi inclusă în aplicația web, însă nu înlocuiește autentificarea utilizatorilor. Sincronizarea pornește numai după autentificarea Supabase și asocierea fiecărui utilizator cu rolul `dispatcher` sau `pilot`.

1. Creează câte un cont Auth pentru dispecer și pilot. Contul de dispecer existent este asociat automat cu rolul `dispatcher` de scriptul SQL.
2. Deschide SQL Editor și rulează `supabase-schema.sql`.
3. E-mailurile ambelor conturi sunt completate în `supabase-config.js`, iar `supabase-schema.sql` atribuie rolurile `dispatcher` și `pilot`. Dacă ai rulat deja schema înainte să creezi contul pilot, rulează din nou scriptul după crearea lui.
4. La prima accesare a aplicației, setează parolele locale folosind parolele conturilor Supabase corespunzătoare: parola contului de dispecer pentru câmpul dispecer și parola contului de pilot pentru câmpul pilot.
5. Pentru ca dispecerul să poată schimba ambele parole din aplicație, publică funcția Supabase `supabase/functions/admin-passwords`. Din terminal, autentifică-te cu Supabase CLI și rulează `supabase link --project-ref wwujfohrrhwbevcaltry`, apoi `supabase functions deploy admin-passwords`. Funcția folosește cheia `service_role` doar pe server; nu o copia în aplicație și nu o adăuga în GitHub.
4. În SQL Editor, atribuie rolurile folosind ID-urile conturilor din Authentication → Users:

```sql
insert into public.port_control_roles (user_id, role) values
  ('UUID_CONT_DISPECER', 'dispatcher'),
  ('UUID_CONT_PILOT', 'pilot');
```

La prima autentificare online, dispecerul publică starea locală curentă dacă baza este goală; altfel se încarcă starea deja salvată. Piloții pot citi starea comună și pot transmite decalajul unei manevre printr-o funcție SQL dedicată. Actualizările de program și resurse sunt rezervate rolului de dispecer. Până la completarea conturilor și a rolurilor, aplicația rămâne în modul local al browserului.

Nu utiliza această versiune pentru dispecerat real și nu introduce date sensibile. Pentru operare reală este necesar un backend securizat cu PostgreSQL, autentificare și politici de acces, sincronizare concurentă, audit și un optimizator verificat împreună cu personalul portuar autorizat. Nicio propunere software nu înlocuiește regulile de siguranță sau aprobarea dispecerului.

## Date de inventar demo

Inventarul inițial este fictiv. Actualizează lista completă și resursele active prin **Resurse → Editează inventarul**. Manevrele demo pot fi încărcate cu butonul „Reîncarcă demo”. Datele demo înlocuiesc datele salvate local.



## Transportul piloților

În manevră se poate alege transport cu mașina, pilotina sau un remorcher alocat. La mutare, mașina poate prelua pilotul de la dana de destinație. Cursele permit maximum 4 piloți simultan și o abatere de cel mult 10 minute. Timpii de transfer se configurează în setări. La Rada Interioară se sugerează pilotina.

## Zona PGM și remorcherele
- **PGM** (lângă locul de îmbarcare a pilotului) este zonă fără bazine. Pentru remorchere face parte din zona Agigea (remorcherele din Agigea ajung în 5 min (`tugAgigeaPGM`), cele din Constanța Nord în ~30 min, setarea `tugNordPGM`); pentru mașină și pilot este tratată ca Constanța Nord; manevra cu remorcherul începe la 10 min după îmbarcarea pilotului la sosire (la fel în Agigea; setarea `tugArriveAgigea`). La PGM sosirea se execută cu remorchere (altfel apare avertisment).
- **Rada Interioară**: manevrele nu se execută cu remorchere; dacă sunt alocate, apare avertisment, iar optimizarea le scoate.
- Remorcherele nu sunt obligatorii pentru toate manevrele: fără necesar de remorcare introdus, manevra rămâne fără remorchere și nu primește avertisment. Optimizarea alocă remorchere doar când există un necesar (sau la sosire în PGM). Cererile simultane pot fi introduse fără remorchere.
- **PGM** este în același loc cu punctul de îmbarcare: pilotul este dus/adus doar cu pilotina (transfer implicit 5 min, setare `transferPGM`).
- **Rada Interioară** este la 10 min de Agigea și la 20 min de Constanța Nord (setări `radaToAgigea`, `radaToNord`); aceste valori se folosesc pentru deplasarea pilotului și a pilotinei.
- **Sosiri cu aceeași pilotină (aceeași zonă):** pilotina lasă pilotul 1 la prima navă și așteaptă pilotul 2 dacă diferența dintre urcările pilotilor este de cel mult 30 min (setare `boatWaitMax`). Dacă așteptarea ar fi mai mare, pilotina merge la Șerpărie imediat după ce lasă pilotul 1 și îl aduce pe al doilea (13 + 13 min, configurabile). Planul apare pe cardul manevrei.
- Cereri simultane: manevrele propuse anterior în aceeași listă sunt acum luate în calcul la alocarea pilotului, mașinii și remorcherului (înainte, două nave primeau aceleași resurse).
- Rada Interioară și PGM sunt la punctul de îmbarcare: pilotina rămâne în aceeași poziție între cele două zone (0 min) și poate lăsa pilotul 1 la o navă și pilotul 2 la cealaltă fără conflict de zonă.
- Drumul pilotinei: Constanța Nord ↔ Agigea 30 min; PGM ↔ Agigea 15 min (punct de îmbarcare ↔ Agigea, setarea `transferPoint`).
- Drumul pilotinei Constanța Nord ↔ PGM: 25 min (setarea `boatNordPGM`).
- **Pilot la bord** (Dispecer): mută startul manevrei la ora reală a urcării pilotului, o trece „În desfășurare” și recalculează de aici bazinul, remorcherele și transferurile (ducerea pilotului dinainte nu se mai ia în calcul).
- **Termină manevra** (Dispecer): manevra devine „Finalizată” la ora apăsării; pilotul, pilotina, mașina și remorcherele devin libere imediat. Butoanele nu sunt disponibile pentru rolul Pilot (sincronizarea îi permite doar decalajul).
- Remorcherele dintr-o altă zonă pleacă mai devreme (timpul de transfer) ca să ajungă la navă odată cu cele din zona manevrei; pe card se vede pentru fiecare „ajunge HH:MM”.
- Selectorul de remorchere din formular este grupat pe zone (zona manevrei prima), cu cartonașe mari și rezumat „Selectate: 2 — 40 t + 20 t”.
- Remorcherul se consideră în zona ultimei manevre doar dacă a terminat-o cu mai puțin de 2 ore înainte (setarea `tugReturnHours`); altfel este în zona de bază din inventar.
- Câmpurile de parolă au buton „arată parola” (👁); cât timp parola e vizibilă, confirmarea se completează automat și se ascunde.
- **Parole:** cu Supabase configurat (cele două adrese din `supabase-config.js`), parolele sunt cele ale conturilor Supabase și valabile pe orice dispozitiv; ecranul „Setează parolele” nu mai apare, se afișează direct „Introdu parola”. Ecranul de setare (parole salvate local, doar în acel browser) apare numai când Supabase nu este configurat.
- **Sosire:** pilotina duce întotdeauna pilotul la navă (punctul de îmbarcare, la ora de start), indiferent de mijlocul ales pentru preluarea de la dană (mașină, pilotină sau remorcher). Pilotina este obligatorie la sosire (în afara zonelor cu drum pe șosea, Mangalia/Midia); optimizarea o alocă automat.
- **Plecare:** pilotina preia obligatoriu pilotul de la punctul de îmbarcare, la terminarea manevrei; ducerea la dană rămâne la mijlocul ales. La **PGM** și **Rada Interioară** pilotul este transportat cu pilotina la toate tipurile de manevră (sosire, plecare, mutare); fără pilotină alocată apare avertisment.

## Publicarea funcției `admin-passwords` (schimbarea parolelor)
GitHub Pages publică doar aplicația. Funcția din `supabase/functions/admin-passwords` trebuie publicată separat în proiectul Supabase `wwujfohrrhwbevcaltry`:
1. Instalează Supabase CLI și autentifică-te: `supabase login`.
2. Din folderul proiectului: `supabase functions deploy admin-passwords --project-ref wwujfohrrhwbevcaltry`
3. Dacă butonul „Schimbă parolele” primește 401 „Invalid JWT” (cheile noi `sb_publishable_…`), publică cu `--no-verify-jwt`; funcția verifică singură utilizatorul și rolul de dispecer.
4. `SUPABASE_URL`, `SUPABASE_ANON_KEY` și `SUPABASE_SERVICE_ROLE_KEY` sunt puse automat de Supabase; nu le pune în aplicație.
5. Tabelul `port_control_roles` trebuie să conțină cele două conturi (vezi `supabase-schema.sql`).
