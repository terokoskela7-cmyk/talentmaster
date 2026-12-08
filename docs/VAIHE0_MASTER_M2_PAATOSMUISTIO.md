# Master M2 — päätösmuistio ennen koodia (8.12.2026; EI KOODIA)

Pohja: Teron toimeksianto 8.12. ja vivun A A/B-mittaus (`VAIHE0_MASTER_PUHELIN_ANALYYSI.md` §6b). Malli: `VAIHE0_PELAAJA_M2_PAATOSMUISTIO.md` (Pelaaja M2 toteutettu 1.12., SDK 10.12.0 ESM omalta originilta, `lib/tm_firestore_kaare.js`). Tämä muistio vastaa neljään kysymykseen: (1) kirjautumistavat ja Google ilman gapia käynnistyksessä, (2) kääreestä puuttuvat kutsut, (3) istunto, App Check, CSP ja SW, (4) työarvio PR:ittäin ja riskit.

**Merkinnät:** **MITATTU** = Teron staging-ajo · **LUETTU** = repon koodista (main 8.12., #1381 mukana) · **ARVIO** = päätelty, ei mitattu.

## 0. Miksi nyt (MITATTU, §6b)
Vipu A (kaksivaiheinen lataus) käynnistää authin ~3,4 s:ssa, mutta compat-Auth 9.22.1 hakee mobiilissa gapin (`apis.google.com`, popup/redirect-resolver) ennen ensimmäistä `onAuthStateChanged`ia. Gapi kilpailee kaistasta vaiheen 2 (482 kt gz) kanssa → ilman estoa auth −0,19 s, TTI −0,18 s. Gapi estettynä: **auth 7223 → 3402 ms (−3,8 s), TTI 9724 → 8187 ms (−1,5 s)**, 72 = 72 lukua. Lisäksi 6.12.: estetty gapi → lämmin avaus 3,2 → 8,9 s (compat jää odottamaan). Esto ei ole tuotantoratkaisu (SA:n Google-kirjautuminen tarvitsee gapia), joten **M2 on vivun A hyödyn edellytys**.

## 1. Päätettävät asiat (Tero/PM)
1. **Suunta C kuten Pelaajassa:** Masterin koko Firebase-kerros modulaariseksi (10.12.0 ESM, `vendor/firebase/10.12.0/`, oma origin) + compat-muotoinen adapteri ja `window.firebase`-shimmi, kutsupaikat ennallaan. Ei kutsupaikkojen uudelleenkirjoitusta (221 `.collection(` + 182 `.doc(` pääskriptissä).
2. **Google-kirjautuminen: resolver ladataan laiskasti vasta kirjautumisnäkymässä** (ei koskaan kirjautuneen käyttäjän käynnistyksessä), §2.2. Päätä samalla: **pidetäänkö redirect-varapolku** (popup estetty → redirect)? Suositus: pidetään, lipulla (§2.3).
3. **Storage laiskana** (`import()` vasta äänen tallennuksessa/poistossa), ei vaiheen 1 tavuihin.
4. **PR-jako §4:n mukaan** (kääre ensin, testiharness toisena, Master kolmantena); valmentajan luvut etenevät rinnakkain omana PR:nään (eivät riipu M2:sta).

## 2. Kirjautumistavat (LUETTU)
### 2.1 Mitä Master käyttää
| Tapa | Kutsupaikka | Kuka | Tarvitsee resolverin? |
|---|---|---|---|
| Sähköposti + salasana | `login()` → `_auth.signInWithEmailAndPassword` | henkilökunta (valmentajat, VP, kuormatunnukset) | Ei |
| Salasanan palautus | `_unohditSalasana` → `firebase.auth().sendPasswordResetEmail` | henkilökunta | Ei |
| **Google-popup** | `kirjauduGooglella()` → `new firebase.auth.GoogleAuthProvider()` + `setCustomParameters({prompt:'select_account'})` + `signInWithPopup` | **SA** (CLAUDE.md §3: SA kirjautuu Googlella) ja kuka tahansa Google-tilillä | **Kyllä** |
| Google-redirect (varapolku) | sama funktio, `auth/popup-blocked` → `signInWithRedirect` | sama | **Kyllä** + tuloksen käsittely paluussa |
| Uloskirjautuminen, tila, token | `signOut`, `onAuthStateChanged` (5), `currentUser` (41 + libit), `user.getIdToken(true)` (`_mTuoreToken`), `user.getIdTokenResult(true)` (`_lataaValmentaja`) | kaikki | Ei (modulaarisen `User`-olion metodit) |
| Demo | ei kirjautumista (Vaihe 0 / PR 2) | — | Ei |

Ei: `signInWithCustomToken` (pelaajan reitti ei kulje Masterin kautta), anonyymi, sähköpostilinkki, `createUser…`, `reauthenticate`, `updatePassword`, `setPersistence`, `getRedirectResult` (compat hoitaa redirect-paluun nyt automaattisesti, koska resolver on alustettu käynnistyksessä — tämä katoaa M2:ssa, ks. 2.3).

### 2.2 Google ilman gapia käynnistyksessä (ARVIO, vahvistetaan selaintestillä ja Teron iPhonella)
- `initializeAuth(app, { persistence })` **ilman** `popupRedirectResolver`ia → käynnistys ei koske gapiin (Pelaajassa MITATTU: 0 pyyntöä `apis.google.com`iin ja `__/auth/iframe`en).
- Kirjautuessa: `signInWithPopup(auth, provider, browserPopupRedirectResolver)` (resolveri kolmantena argumenttina; koodi on jo `firebase-auth.js`-ESM:ssä, ei lisätavuja — vain gapi + iframe ajonaikana).
- **Riski: popup-esto.** Resolverin `_initialize` lataa gapin ja iframen asynkronisesti ennen `window.open`ia; jos se tapahtuu vasta klikkauksessa, käyttäjäele on ehtinyt vanhentua → Safari (iOS) estää popupin. **Ratkaisu: esilämmitys kirjautumisnäkymässä** — kun `onAuthStateChanged(null)` näyttää login-ruudun (`_naytaLogin`), kutsutaan taustalla `getRedirectResult(auth, browserPopupRedirectResolver)`. Se (a) alustaa resolverin ja gapin valmiiksi klikkausta varten ja (b) käsittelee mahdollisen redirect-paluun. Kirjautuneen käyttäjän kylmä avaus (mitattava tapaus) ei näe gapia koskaan; kirjautumaton käyttäjä lataa gapin taustalla katsellessaan lomaketta (ei authin polulla).
- **Shimmi:** `firebase.auth.GoogleAuthProvider` = modulaarinen `GoogleAuthProvider` (sama `setCustomParameters`-API).

### 2.3 Redirect-varapolku
Compat käsittelee redirect-paluun automaattisesti, modulaarinen ilman käynnistysresolveria ei. Jos `signInWithRedirect` pidetään: ennen redirectiä `sessionStorage.tm_google_redirect = 1`; paluussa lippu → näytetään odotustila (ei login-ruudun välähdystä) ja kutsutaan heti `getRedirectResult(auth, browserPopupRedirectResolver)` → lippu pois. Vaihtoehto: poistetaan redirect ja näytetään "Salli ponnahdusikkunat" -ohje (yksinkertaisempi, mutta SA:n kirjautuminen voi katketa estävässä selaimessa). **Suositus: pidetään lipulla** (koodi ~8 riviä, lib:iin).

## 3. Kääreestä puuttuvat kutsut (LUETTU; `lib/tm_firestore_kaare.js` = Pelaajan pinta)
Inventaario: pääskripti + 142 Masterin lataamaa paikallista skriptiä (tagit + `tm_laiska_kirjastot`-ryhmät), grep + käsin luku.

| Puute | Kutsupaikat | Kriittinen polku? | Toteutus kääreessä | ARVIO |
|---|---|---|---|---|
| **`collectionGroup`** | `lib/tm_sisainen.js:372` (`tmSisainenLataaSeura`, `sisainen` where `seuraId`), `:388` (terveys, `terveysSeuraId`); kutsuja `TM_SISAINEN.tmSisainenLataaJaYhdista` pääskriptissä (r. ~2770) | **Kyllä** (pelaajalistan A-kentät, seuratason roolit) | `db.collectionGroup(id)` → `kaareKysely(sdk.collectionGroup(fs, id))`; havaintokoukku tuntee jo `cg:`-polun | 1 h |
| **`runTransaction`** | pääskripti r. ~7915 (IDP-tavoitteen tallennus, `tx.get`×2 + `tx.set`), `lib/tm_idp_lomake.js:158` (sama malli), `lib/tm_idp_pelaaja_dok.js` (`tmIdpPelaajaLisaa(tx, …)`, kirjoittaa samaan transaktioon) | Ei (kirjoitus) | `db.runTransaction(fn)` → `sdk.runTransaction(fs, raw => fn(txKaare(raw)))`; `txKaare.get(ref)` → `raw.get(_pura(ref)).then(kaareSnap)`, `set/update/delete` purkavat refin; koukku: yksi `transaction`-tapahtuma | 0,5 pv (+ uudelleenyritys- ja permission-denied-polun testi) |
| **`startAfter`** | pääskripti r. ~3960 (kalenterin "seuraava tapahtuma", kursori = edellisen sivun viimeinen dokumentti) | Ei (myöhempi haku) | `kaareKysely.startAfter(x)` → `sdk.startAfter(x && x._snap ? x._snap : x)`; `kaareSnap` säilyttää `_snap`in | 1 h |
| **Storage** | `lib/tm_aani.js:148` (`firebase.storage().ref(polku).put(blob, meta)` + `getDownloadURL`), `lib/tm_reflektio.js:157` (`.ref(path).delete()`) | Ei | `tmStorageKaare`: `ref(p)` → `{ put → uploadBytes, getDownloadURL, delete → deleteObject }`; SDK `import()`illa vasta kutsussa; **vendoroitava `firebase-storage.js` 10.12.0** (`scripts/vendoroi_firebase_sdk.mjs` + MANIFEST); portti `firebase_storage_ladattu.test.js` päivitettävä modulaariselle | 0,5 pv |
| **Auth-kutsut** | §2.1: `sendPasswordResetEmail`, `signInWithPopup`, `signInWithRedirect` (+ `getRedirectResult`), `GoogleAuthProvider` | login | `tmAuthKaare` laajennetaan; resolveri parametrina (§2.2) | 0,5 pv |
| **`window.firebase`-shimmi** | `firebase.auth()` 41 + 4 libissä · `firebase.app().functions('europe-west1')` 2 · `firebase.firestore.FieldValue` 33 + 9 libiä · `Timestamp` 17 + `kt_polku`/kalenteri-libit · `FieldPath.documentId()` 1 · `firebase.storage()` 2 | koko sivu | Pelaajan shimmi ei riitä (siinä ei `auth()`/`app()`): `firebase.auth` = funktio → auth-kääre (+ `.GoogleAuthProvider`), `firebase.app()` → funktio-kääre, `firebase.firestore` = `{FieldValue, Timestamp, FieldPath}`, `firebase.storage` → laiska storage-kääre. Yksi tehdasfunktio libissä (`tmCompatShimmi`) | 0,5 pv |
| Jo katettu | `where/orderBy/limit/get/set/add/update/delete`, `batch` (7), `onSnapshot` (3 + `tm_istunto`), `documentId() 'in'`, `arrayUnion/increment/serverTimestamp/delete()`, `doc().id`, `.parent`, `get({source})` | — | — | — |
| Ei käytössä | `enablePersistence` (vain kommentti "EI enablePersistencea"), `startAt/endBefore/limitToLast`, `withConverter`, `docChanges` sivulla, `count()` | — | — | — |

**Piilokutsut:** grep ei näe dynaamisia kutsuja (`db[m](…)`). Kääre heittää tuntemattomasta kutsusta (`TypeError` / `TM_FIRESTORE_KAARE: SDK:sta puuttuu …`), joten Masterin selaintestit oikealla 10.12.0-SDK:lla + stagingin savupolut (§4 M2m) ovat toinen verkko.

## 4. Istunto, App Check, CSP, SW (LUETTU; ARVIO missä merkitty)
- **Sama appi = oletusappi `[DEFAULT]`, ei nimettyä.** Master alustaa `firebase.initializeApp(_FB)` → istuntoavain `firebase:authUser:<apiKey>:[DEFAULT]`, **jaettu muiden henkilökuntasovellusten kanssa samalla originilla** (VP_v25, Seura, Admin: compat 9.22.x/10.7.1; istuntoturva `tm_istunto`: "istunto on yhteinen kaikille henkilökunnan sovelluksille/välilehdille"). Modulaarinen `initializeApp(_FB)` ilman nimeä = `[DEFAULT]` → sama avain. **Ero Pelaajaan:** Pelaajassa testattiin vain vanha build → uusi build; Masterissa **compat (muut sovellukset) ja modulaarinen (Master) ovat auki rinnakkain**. Testattava: (a) VP:ssä (compat) kirjautunut → Master (modulaarinen) samassa kontekstissa → sama uid; (b) uloskirjautuminen Masterissa → VP-välilehti näkee uloskirjautumisen (IndexedDB-synkka) ja päinvastoin; (c) vanha Master-build → uusi build.
- **Persistenssi:** `[indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence]` (compatin oletusjärjestys, sama kuin Pelaaja M2).
- **App Check (§38):** `initializeApp` → `tmAppCheckAktivoiMod(X, app)` (sama rekisteri ja A1-laiska reCAPTCHA; on jo `tm_appcheck.js`:ssä) → `initializeAuth` / `getFirestore` / `getFunctions` → laiska `getStorage` myöhemmin (sama appi, App Check jo aktiivinen). `appcheck_kytkenta.test.js`: Master siirtyy "modulaarinen adapterilla" -ryhmään (kuten Pelaaja); laskuri "23 elävää = 20 compat + 2 modular + 1 adapterilla" → 19 compat + 2 modular + 2 adapterilla. `firebase_sdk_versio.test.js`: Master pois `MIGRAATIOLISTA`lta (erä 3, nyt 9.22.1).
- **CSP (`firebase.json`, vain Hosting):** ei muutosta tarvita — vendor-ESM tulee `'self'`istä; popup-kirjautuminen tarvitsee edelleen `script-src https://apis.google.com` ja `frame-src https://talentmaster-pilot.firebaseapp.com` (molemmat jo listalla). Gstatic voi jäädä (muut sivut). Pages ei palauta CSP:tä.
- **SW:** Masterilla ei ole service workeria (kommentti pääskriptissä). Muiden appien SW:t (allowlist, §27.4) eivät cachea Masteria eivätkä sen vendor-tiedostoja → ei muutosta. Vendor-tiedostojen `Cache-Control` tulee `firebase.json`in `/vendor/firebase/*/*.js`-säännöstä.
- **Suoritusjärjestys (kriittinen, LUETTU):** Master alustaa Firebasen **pääskriptin ylätasolla synkronisesti** (`const _auth = firebase.auth(); const _db = firebase.firestore();`, `_auth.onAuthStateChanged(...)` ylätasolla). `<script type="module">` ajetaan defer-järjestyksessä: deploy-muodossa (pääskripti = defer-tagi vaiheessa 1) moduuli ennen pääskriptiä ✓, mutta **repomuodossa pääskripti on inline-skripti, joka ajetaan ENNEN moduulia** → `__tmFbSdk` puuttuu. Siksi M2m siirtää alustuksen funktioon (`let _auth, _db` + `_mAlustaFirebase()` DOMContentLoadedissa, jolloin moduuli on varmasti ajettu), kuten Pelaajan `_initFirebase`. Kaikki ylätason `_auth`/`_db`-käytöt ajetaan läpi (onAuthStateChanged-rekisteröinti, 8 s aikakatko, demo-portti).
- **Rivikatto:** Master 11 698 / 11 700 → alustus, shimmi ja Google-logiikka libeihin (`lib/tm_master_sdk.js` moduuli + `lib/tm_firestore_kaare.js`); sivulle vain kutsut. Nettomuutos sivulla tavoitteena ≤ 0.

## 5. Tavut ja ennuste (ARVIO)
- SDK vaiheessa 1: compat 6 tiedostoa ≈ 190 kt gz (gstatic) → modulaarinen app + app-check + auth + firestore + functions ≈ 183 kt gz (Pelaajan MITATTU taulukko) omalta originilta; storage pois vaiheesta 1 (laiska). Ei olennaista tavumuutosta; hyöty on gapin ja `__/auth/iframe`n poistumisessa authin polulta.
- **Ennuste talenttivalmentajalle:** ≈ vivun A estoajo (auth ~3,4 s, TTI ~8,2 s) ± 0,15 s (ESM-yleiskulu vs. gstatic-TLS:n poisto). Estoajo on yläraja kuten Pelaajassa. Lämmin avaus: gapi ei ole enää polulla → ei 8,9 s -jumia; ennuste ≈ 3,2 s tai parempi.
- Tavoite < 10 s täyttyy jo talenttivalmentajalla; valmentaja1 (192 lukua, TTI 10,8–11,8 s) tarvitsee lisäksi lukujen karsinnan (rinnakkain).

## 6. Työarvio PR:ittäin (ARVIO)
| PR | Sisältö | Arvio | Kaista |
|---|---|---|---|
| **M1m** kääre | `lib/tm_firestore_kaare.js`: `collectionGroup`, `runTransaction` (+tx-kääre), `startAfter` (`_snap`), storage-kääre, auth-laajennus (reset, popup/redirect resolveri parametrina, `GoogleAuthProvider`), `tmCompatShimmi`. Storage 10.12.0 vendoroiduksi. Offline-yksikkötestit + emulaattoritesti (kuten Pelaajan kääreellä). Ei kytketty Masteriin. Pelaaja ennallaan (regressiotestit). | 1,5–2 pv | auto, jos auto-merge on päällä; muuten Tero |
| **M1.5** testiharness | ESM-tynkä Chrome-apureihin: `tests/helpers/chrome_ajo.mjs` (`FIREBASE_TYNKA` reitittää nyt gstatic `firebase-app-compat.js`n), `kt_sivu.mjs`, `kalenteri_sivu.mjs`, `perhe_sivu.mjs` → tukee sekä compat- että `vendor/firebase/10.12.0/*`-reittiä. **54 testitiedostoa** koskee Masteria ja tynkää Firebasen; muutos keskitetään apureihin, jotta testit eivät muutu. | 0,5–1 pv | auto/Tero (vain testit) |
| **M2m** Master | `lib/tm_master_sdk.js` (moduuli, sama vendor) · alustus funktioon (§4 suoritusjärjestys) · `initializeAuth` ilman resolveria · resolverin esilämmitys login-ruudussa + redirect-lippu · App Check Mod · portit (`firebase_sdk_versio`, `appcheck_kytkenta`, `firebase_storage_ladattu`, `master_vaihe2` vaihe 1 -lista: SDK-tagit → moduuli) · uusi selaintesti `master_m2_modulaarinen_selain` (mobiili-UA: 0 gapi-pyyntöä kylmässä kirjautuneessa avauksessa; login-ruutu: gapi ladataan; istunto compat-VP ↔ Master; vanha build → uusi; SW/CSP; demo) · rivikatto | 2–3 pv | **Tero** |
| (mittaus) | Tero: A/B **ilman** estoa, A = main (vipu A), B = M2m; perus + `--rooli=valmentaja1`; lisäksi SA:n Google-kirjautuminen käsin iPhonella (popup) ja desktopilla | 1–2 h | Tero |
| (rinnakkain) | Valmentajan luvut 192 → < 72 (`VAIHE0_MASTER_PUHELIN_ANALYYSI.md` §7.1) | oma arvio | Tero |

Yhteensä M1m + M1.5 + M2m ≈ **4–6 pv**. Järjestys: M1m ja M1.5 voivat olla auki yhtä aikaa (eri tiedostot, kumpikin `origin/main`in päältä); M2m vasta molempien mergen jälkeen (ei pinottuja PR:iä).

## 7. Riskit
1. **Popup-esto iOS Safarissa** (§2.2): esilämmitys ratkaisee todennäköisesti, mutta headless-Chrome ei todista sitä → Teron iPhone-savu ennen mergeä on ehto. Varapolkuna redirect-lippu (§2.3).
2. **Istunto compat- ja modulaarisen SDK:n välillä rinnakkain** (§4): jos IndexedDB-muoto tai välilehtisynkka eroaa 9.22/10.7 ↔ 10.12 välillä, seurauksena uloskirjautuminen tai "väärä käyttäjä" toisessa sovelluksessa. Ei julkaista ilman (a)–(c)-testejä. Pelaajan vanha→uusi-testi läpäisi samoilla versioilla (MITATTU 1.12.).
3. **Redirect-paluu katoaa hiljaa**, jos lippulogiikka puuttuu → SA palaa login-ruutuun. Testi: tynkä-redirect-paluu käsitellään.
4. **Suoritusjärjestys repo- vs. deploy-muodossa** (§4): ylätason `_auth`/`_db`-viittaukset → `ReferenceError`/`undefined` vain toisessa muodossa. Selaintestit ajetaan molemmissa muodoissa (vaihe 2 -harness on jo olemassa).
5. **Piilokutsut** (§3): ilmenevät vasta polulla, jota testit eivät aja (esim. IDP-transaktion permission-denied-uudelleenyritys, äänen tallennus). Kääre heittää näkyvästi; staging-savulista: kirjautuminen (salasana, Google, palautus), IDP-tavoitteen tallennus, pelaajalista seuratason roolilla (collectionGroup), kalenterin "seuraava" (startAfter), äänireflektion tallennus ja poisto (storage), callablet (`paivitaListaYhteenveto`, kalenteritilaus).
6. **Storage laiska lataus epäonnistuu** (verkko) → näkyvä toimintaohje-toast, ei hiljaista virhettä (vrt. VP_v25:n "firebase.storage is not a function", `firebase_storage_ladattu.test.js`).
7. **Rivikatto 11 700** (2 riviä varaa): kaikki uusi logiikka libeihin; katto tarkistetaan ennen PR:ää.
8. **Tuotannon reCAPTCHA** ei näy stagingin A/B:ssä (debug-token) — sama rajoitus kuin Pelaajassa; App Check Mod -polku on jo tuotannossa Pelaajalla.
