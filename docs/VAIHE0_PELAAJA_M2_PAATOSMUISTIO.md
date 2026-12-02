# Pelaaja M2 — päätösmuistio ennen koodia (1.12.2026)

Pohja: `CODE_BRIEF_PELAAJA_B2_M2_TUOTANTOON.md` (PR 1). Täydentää, ei korvaa, suunnitelmaa `docs/VAIHE0_PELAAJA_MODULAARINEN_AUTH.md` (28.11., M0–M4, §8: sekakäyttö A ja uudempi compat E kokeilla hylätty). Tämä muistio vastaa briiffin kysymyksiin: mitä kirjautumistapoja tarvitaan, miten Firestore hoidetaan, mitä työ maksaa, ja mikä 557 s oli.

**Merkinnät:** **MITATTU** = ajettu 1.12. oikealla Chromella ja gstatic-SDK:lla (kertakäyttöiset skriptit, eivät repossa); **LUETTU** = repon koodista; **ARVIO** = laskettu/päätelty, ei mitattu.

## 1. Päätettävät asiat (Tero/PM)

1. **Suunta: koko Pelaajan Firebase-kerros modulaariseksi yhdellä kertaa + compat-muotoinen adapteri** (28.11.:n B/M1–M2). Ei muita vaihtoehtoja (§4).
2. **Authissa ei popup/redirect-resolveria.** Tarvittavat kirjautumistavat: vain custom token ja sähköposti+salasana (§2).
3. **Firestore: ensin täysi modulaarinen SDK adapterin takana (M2), kevyt `firestore-lite` erillisenä jatkoaskeleena (M2b)** — vain jos haluat vielä ~0,35 s (ARVIO). Päätä nyt vain, otetaanko M2b suunnitelmaan.
4. **Mittarin korjaus** (`loadingFailed`, §3) erilliseksi pieneksi PR:ksi ennen seuraavia estoajoja — ei estä M1:tä.

## 2. Mitä kirjautumistapoja tarvitaan (LUETTU)

| Sovellus | Käytetyt Auth-kutsut | Resolveria tarvitseva? |
|---|---|---|
| Pelaaja_v7 (+ 63 skriptiä/libiä) | `signInWithCustomToken` (PalloID+PIN ja kutsulinkki+PIN → `pelaajaKirjaudu` → token), `signInWithEmailAndPassword` (SA:n esikatselu / sähköposti), `signOut`, `onAuthStateChanged`, `getIdToken` | **Ei.** Ei popupia, redirectiä, `getRedirectResult`ia, Google-/muuta providerta, sähköpostilinkkiä |
| Vanhempi_v2 (huoltaja) | `signInWithEmailAndPassword`, `sendPasswordResetEmail`, `signOut` | **Ei.** Sama (oma PR M3) |

Resolveria ei siis tarvita yhdessäkään polussa; `initializeAuth(app, {persistence})` ilman `popupRedirectResolver`ia kattaa kaiken. SA:n Google-kirjautuminen tapahtuu muissa sovelluksissa (Admin/VP), ei Pelaajassa.

## 3. 557 s vs 57 s — syy (MITATTU/LUETTU) ja yksi oikea löydös

**Syy on mittarissa, ei sivussa.** `scripts/kuorma/mittaa_sivut.js` kuuntelee `Network.requestWillBeSent` ja `loadingFinished`, ei `loadingFailed`ia. `--esta-b=apis.google.com` abortoi pyynnön → Script-pyyntö jää `valmis:false` → `odottavatLataukset() > 0` → avaussilmukka ei pääty ennen 90 s aikarajaa, joka avauksella. (Toistettu: aborttoitu Script antaa `loadingFailed`, ei `loadingFinished`iä.) Sama virhetyyppi kuin `onAuthIframe`-poikkeuksen kommentissa ("~1098 s"). Korjaus: `loadingFailed` → `valmis = true` (+ yksikkötesti `mittaus_lib`iin).

**Sivu ei jää odottamaan abortattua gapia** (compat 9.22.1, mobiili-UA, gapi abort: ensimmäinen `onAuthStateChanged` 15 ms; ei estoa: 115 ms; desktop-UA: ei gapia lainkaan).

**Oikea riski, jonka mittaus paljasti:** jos `apis.google.com`-pyyntö **roikkuu** (ei vastausta eikä aborttia, esim. suodatettu koulu-/yritysverkko joka blackholaa), compat-Authin ensimmäinen `onAuthStateChanged` **ei laukea 6 s:ssa lainkaan** (mobiili-UA, MITATTU; pidempää odotusta ei mitattu). Pelaaja pysyisi latausnäkymässä. Tämä on **toinen peruste M2:lle gapi-latenssin lisäksi** — modulaarinen Auth ilman resolveria ei kosketa gapia. Huom. `authDomain`in poisto compat-configista **ei auta** (gapi pyydetään silti, MITATTU) → compat-tason kiertotietä ei ole.

## 4. Vaihtoehdot ja päätös

| | Vaihtoehto | Tulos |
|---|---|---|
| A | Modulaarinen Auth + compat-Firestore | **Hylätty** (28.11., kokeilla: `Component auth has not been registered yet`; eri `@firebase/app`-kopiot) |
| B | Compat-taso: resolverin esto | **Hylätty**: ei API:a (28.11.); `authDomain` pois ei auta (1.12.); versiot 9.22.1…12.0.0 kaikki pyytävät gapin mobiilissa |
| C | **Kaikki modulaarisena, compat-muotoinen adapteri (`db`/`_fbApp.functions()`-kääre)** | **Valittu.** Kutsupinta suppea (get/set/add/update/batch/where/orderBy/limit + 1 `onSnapshot` + `serverTimestamp`/`Timestamp`/`FieldPath`), 3 libiä + `tm_appcheck` koskee SDK:ta suoraan, loput saavat `db`:n parametrina |
| D | Kaikki modulaarisena, kutsupaikat kirjoitetaan uusiksi | Sama hyöty, ~190 `.collection/.doc`-paikkaa + libit → suurempi diffi ja regressioriski; vain adapterin purkuna (M4) jos hyödyllistä |

**Pakolliset invariantit (kaikille vaihtoehdoille):** nimetty app `'tm-pelaaja'` säilyy (istuntoavain `firebase:authUser:<apiKey>:tm-pelaaja`; jos nimi muuttuu, kaikki kirjautuvat ulos) · persistenssi `[indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence]` (compatin oletusjärjestys; **vahvistettava istunnonpalautustestillä samalla originilla**) · §38-järjestys `initializeApp → initializeAppCheck → initializeAuth/Firestore/Functions` ja yksi alustuspolku · `tm_verkko`, Sentry (PII-skrubi), SW-allowlist (`gstatic.com/firebasejs/` kattaa ESM-URLit, LUETTU) ennallaan · `_authTilaSelvilla`/15 s PIN-varakeino ennallaan.

## 5. Tavut — mitä M2 ei tuo, ja mitä lite tuo (MITATTU gz -9, gstatic 10.7.1; 9.22.1 samaa luokkaa)

| gz kt | compat (nyt) | modulaarinen ESM (täysi) | modulaarinen + firestore-lite |
|---|---|---|---|
| app | 9,4 | 20,9 | 20,9 |
| app-check | 7,8 | 7,7 | 7,7 |
| auth | 39,0 | 39,0 | 39,0 |
| firestore | 100,5 | 110,5 | **30,5** |
| functions | 3,3 | 4,5 | 4,5 |
| **yhteensä** | **160,0** | **182,6 (+22,6)** | **102,6 (−57,4)** |

- Ilman bundleria modulaarinen ESM on **~23 kt isompi**, ei pienempi (ei tree-shakea). M2:n hyöty ei ole tavuissa vaan: (a) gapi-pyyntö ja `__/auth/iframe` pois (−0,78 s puhelimella, MITATTU 26.11.), (b) roikkuvan gapin jumi pois (§3), (c) Firestore voidaan ladata erillään.
- **M2b (lite):** kaikki Pelaajan kutsut paitsi P6:n yksi `onSnapshot` toimivat liten API:lla (get/set/add/update/`writeBatch`/where/orderBy/limit/`serverTimestamp`/`Timestamp`). Pelaaja ei käytä `enablePersistence`a. Lite vie −57 kt vs. compat ≈ **−0,35 s** (ARVIO: 165 kt/s) ennen ensimmäistä Firestore-lukua; P6 hakee täyden SDK:n (110 kt) vasta authin jälkeen ja ennen omaa tilaustaan. Riskit: lite ei jonota kirjoituksia offline (nykyinen kommentti rivillä ~5096: compat `set/commit` jää odottamaan; liten kirjoitus epäonnistuu heti → näytettävä toimintaohje-toast, ks. memory "kirjaus-write valeonnistuminen"), kaksi Firestore-instanssia samassa appissa.
- ESM: modulit tuodaan `<script type="module">`:lla; `modulepreload`-vihjeet sallittu (eivät ole skriptien preload-hintejä, joita B2 poisti), mutta mitataan.

## 6. Työarvio (ARVIO) ja PR-järjestys

| PR | Sisältö | Arvio | Kaista |
|---|---|---|---|
| M1 | `lib/tm_firestore_kaare.js` (adapteri) + offline-yksikkötestit kaikille §5:n kutsuille; ei kytketty mihinkään | 1–1,5 pv | auto (lib+testit, ei näkyvää muutosta) tai Tero |
| M2 | Pelaaja_v7: ESM-importit, `_initFirebase` modulaariseksi, Auth ilman resolveria, adapteri `_db`:lle, `functions('europe-west1')`-kääre, App Check modulaarisena (A1-laiskuuden `_tmAppCheckLaiska`-portti), testit: istunnonpalautus, PIN/linkki/sähköposti, offline-avaus + SW, deploy-muodon selaintesti, vartijat (`firebase_sdk_versio`, `appcheck_kytkenta`) | 1,5–2 pv | Tero |
| M2b | (valinn.) lite ennen authia, täysi SDK vasta P6:lle | 0,5–1 pv | Tero |
| M3 | Vanhempi_v2 samalla adapterilla | 0,5–1 pv | Tero |
| (mittari) | `loadingFailed`-korjaus | 1–2 h | auto/Tero |

Jokaisen jälkeen Tero ajaa A/B:n **ilman** gapi-estoa (M2:ssa gapia ei ladata). Ennakko (ARVIO): B2:n estoajon tulos (auth −3,2 s, interaktiivinen −1,2 s) on yläraja M2:n tulokselle, koska esto ei maksa mitään mutta M2 lisää ~23 kt ESM-overheadia (≈ +0,14 s); M2b palauttaa −0,35 s.

## 7. Avoimet riskit
- **Istunnonmenetys** (§4): ei julkaista ilman samalla originilla ajettua palautustestiä (vanha build kirjautuu → uusi build → `currentUser` säilyy).
- **`type=module` + klassiset defer-skriptit:** suoritusjärjestys deploy-muodossa testattava (B2:n `_kaynnistaAppUI`-portti ja `draw()`-portti ennallaan).
- **Tuotannon reCAPTCHA (354 kt)** ei näy stagingin A/B:ssä → PR 3 mittaa sen paikallisesti `kylma_aikajana --deploy`:lla ilman tokenia.

## 8. M2 toteutettu (1.12.2026) — SDK-versio, mitatut tulokset, avoimet

**SDK-versio: 10.12.0 (ESM, gstatic).** Perustelu: (1) se on jo versioportin `MODULAR_VERSIO` ja pyörii tuotannossa kahdessa modulaarisessa apissa (videopankki, Matrix) → ei uutta versiota ylläpidettäväksi; (2) portti vaatii modulaarisilta sivuilta yhden version → 10.7.1 olisi vaatinut portin haarauttamisen, 10.12.0 vain Pelaajan siirron compat-joukosta modulaariseen; (3) M3 (Vanhempi_v2) käyttää samaa versiota; (4) selaintesti ajaa adapterin täsmälleen tällä versiolla (emulaattoritesti 12.14.0 vahvistaa vain kutsupinnan). Portti: Pelaaja pois `MIGRAATIOLISTA`lta (9 → 8), compat 21 → 20, modular 2 → 3; `appcheck_kytkenta` erottaa "modulaarinen adapterilla" -ryhmän (aktivointi `tmAppCheckAktivoiMod`, ei omaa `initializeAppCheck`ia sivulla).

**Toteutus:** `<script type="module" src="lib/tm_pelaaja_sdk.js">` (oma tiedosto, jottei ESLint lintaa sivun klassisia skriptejä moduulina; staattiset importit → graafi haetaan ennen evaluointia → `window.__tmFbSdk` on valmis DOMContentLoadedissa) · `initializeAuth(app, {persistence:[indexedDB, browserLocal, browserSession]})` ilman `popupRedirectResolver`ia · nimi `tm-pelaaja` · §38-järjestys: `initializeApp` → `tmAppCheckAktivoiMod` (sama rekisteri ja A1-laiska reCAPTCHA kuin compat-polussa) → Auth/Firestore/Functions · `lib/tm_firestore_kaare.js` (+`tmAuthKaare`) pitää kutsupaikat ennallaan.

**Selaintestit (`tests/pelaaja_m2_modulaarinen_selain.test.js`, oikea SDK 10.12.0, backend tynkätty):** mobiili-UA: 0 pyyntöä `apis.google.com`iin ja `__/auth/iframe`en, auth selviää, SDK vain ESM 10.12.0 · kontrolli: compat 9.22.1 mobiili-UA:lla pyytää gapin (tunnistin ei vacuous) · **istunnonpalautus samalla originilla**: vanha build (compat, `tm-pelaaja`, oletuspersistenssi) kirjautuu → uusi build samassa kontekstissa → sama uid, ei uloskirjausta · SW-allowlist osuu ESM-URL:eihin · CSP kattaa gstatic-moduulit.
`pelaaja_deploy_muoto_selain` (inline vs. deploy-muoto, defer-järjestys): **`type=module` toimii deploy-muodossa** (moduuli suoritetaan dokumenttijärjestyksessä muiden defer-skriptien kanssa, ennen pääskriptiä/DOMContentLoadedia; moduulin `?v` ja SW-allowlist kuten muilla libeillä); B2:n vaiheistus ei kuulu tähän PR:ään (ei mainissa), järjestysvaatimus on testattu: `tm_appcheck.js` → `tm_firestore_kaare.js` → `tm_pelaaja_sdk.js` (module) → pääskripti.

**Ei vielä tehty / avoin:** (a) offline-kirjaustesti `firestore-lite`lle ennen M2b-päätöstä; (b) Teron A/B ilman gapi-estoa; (c) Vanhempi_v2 (M3); (d) oikea tuotanto-App Check (reCAPTCHA Enterprise) ei ole testattu paikallisesti — testit tynkäävät sen, ja `[AppCheck] aktivoitu (…, modulaarinen)` näkyy konsolissa stagingissa.
