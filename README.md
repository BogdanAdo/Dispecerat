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
- La mutare, pilotina este opțională. Algoritmul numără piloții alocați aceleiași mașini pe trasee suprapuse și limitează mașina la patru piloți, fără câmp de numărare manuală.
- O pilotină poate deservi manevre suprapuse în aceeași zonă dacă piloții transportați însumează cel mult cinci; pilotina se poate realoca în afara acestor intervale.
- După o plecare, dacă pilotina are o următoare manevră planificată, se verifică dacă intervalul permite retur și o nouă deplasare: la bază folosind `boatBase` în fiecare sens, apoi la Șerpărie folosind `boatLeg` în fiecare sens. Se recomandă baza dacă există cel puțin 2 × timpul bazei; altfel Șerpărie dacă există cel puțin 2 × timpul segmentului. Cardul afișează debarcarea pilotului și plecarea spre următoarea navă. Această estimare folosește timpii configurați și nu folosește GPS.
- Formularul manevrei cere doar ora. Data pentru o manevră nouă vine din filtrul de zi; la editare data inițială se păstrează.
- Remorchere: la plecare intervalul de utilizare este primele 30 min; la sosire, ultimele 40 min; la mutare, toată manevra. Ora îmbarcării pilotului este introdusă pentru estimarea sosirii remorcherelor: +15 min în Agigea, +30 min în Constanța Nord. Dacă estimarea este după începutul intervalului final de folosire, apare avertizare. Remorcherele sunt ținute ocupate din estimata sosire la navă până la terminarea manevrei. Un remorcher poate fi folosit din nou când intervalele nu se suprapun; între zone se adaugă și timpul configurat pentru transfer.
- Pentru transportul cu mașina, opririle se ordonează după ora manevrei. Algoritmul grupează până la patru piloți într-un traseu, pleacă din bază pentru prima destinație și apoi continuă către următoarea; sosirea la fiecare oprire trebuie să fie în intervalul −10/+10 minute față de ora manevrei. Dacă traseul nu încape, încearcă o cursă nouă din bază și verifică dacă mașina are timp să revină. Timpii editabili impliciți: Bază–Constanța Nord 25 min, Constanța Nord–Agigea 20 min, Agigea–Constanța Nord 20 min, Constanța Nord–bază 25 min; între dane din aceeași zonă, 25 min în Constanța Nord și 20 min în Agigea.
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
- Decalajul modificat de pilot nu realocă singur resursele; el actualizează ora efectivă în verificarea conflictelor, ordonarea manevrelor, ferestrele remorcherelor, traseele mașinilor, calculele pilotinelor și fereastra live; ora planificată originală este păstrată.

## Reguli și ipoteze implementate

- Pilotul categoria 1 poate deservi orice navă; categoria 2 poate deservi nave de cel mult pragul configurat (implicit 200 m). La exact prag categoria se alege în Configurare (implicit 2).
- Echipa de legători rămâne selectabilă și vizibilă, dar nu influențează verificările sau optimizarea.
- Nu se admit două manevre simultane în același bazin sau folosind aceeași resursă identificată.
- Mutarea cere bazine inițial și final diferite.
- Durata implicită este 90 min; intervalul de siguranță implicit este 10 min. Timpii standard de remorcare sunt 30 min la plecare, 40 min la sosire și întreaga durată la mutare ca regulă de domeniu, dar în această interfață nu sunt încă transformați în intervale distincte pe linia de timp.
- Timpurile pentru transfer, deplasarea legătorilor și pilotinelor sunt configurabile și păstrate ca setări, dar optimizatorul demonstrativ nu rutează resursele pe segmente și nu calculează deplasări.
- Ora de începere este tratată ca fixă: optimizarea nu o schimbă. Dacă utilizatorul modifică manual ora, noua oră este salvată și devine ora afișată.

## Limitări importante

Aceasta este o versiune demonstrativă statică, cu date și hash-urile parolelor păstrate local în browser. Parolele nu sunt verificate de server și nu se sincronizează între dispozitive; utilizatorii pot ocoli controlul în browser, deci nu reprezintă securitate potrivită pentru operare reală. Nu are bază relațională, sincronizare multiutilizator în timp real, jurnal de audit, GPS, export Excel/PDF sau motor matematic global CP-SAT/MILP. Optimizarea este o alocare euristică simplă, nu certifică fezabilitatea operațională și poate rata combinații mai bune.

Nu utiliza această versiune pentru dispecerat real și nu introduce date sensibile. Pentru operare reală este necesar un backend securizat cu PostgreSQL, autentificare și politici de acces, sincronizare concurentă, audit și un optimizator verificat împreună cu personalul portuar autorizat. Nicio propunere software nu înlocuiește regulile de siguranță sau aprobarea dispecerului.

## Date de inventar demo

Inventarul inițial este fictiv. Actualizează lista completă și resursele active prin **Resurse → Editează inventarul**. Manevrele demo pot fi încărcate cu butonul „Reîncarcă demo”. Datele demo înlocuiesc datele salvate local.
