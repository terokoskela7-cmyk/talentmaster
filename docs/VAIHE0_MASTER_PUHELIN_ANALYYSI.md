# Master_v16 puhelimella — mittausvaihe ja analyysi (6.12.2026; EI KOODIA)

Tavoite: kylmä avaus puhelimella **< 10 s** (viimeksi 10,7 s; Slow 4G 1,6 Mbit/s + 150 ms + CPU ×4). Menetelmä kuten Pelaajassa (`VAIHE0_PELAAJA_B_PROTOTYYPPI.md` §6): ensin mittaus ja analyysi, sitten vivut yksi kerrallaan.

**Rehellisyysmerkintä.** Tuoretta Master-ajoa `--erittely/--globaalit`-mittareilla EI ole (token ei Clauden hallussa). Luvut alla ovat (a) viimeisin repoon tallennettu Master-puhelinajo `mittaus_tulokset/sivut.json` (25.11.2026, 1 kylmä, talenttivalmentaja, seura 1, `--erittely`) ja (b) STAATTINEN luku nykyisestä mainista (deploy-muotoinen build `versiotiiviste.js`, gzip -9; Masterin koodi `tm_master_main.js` + `lib/*`). Ne antavat suunnan ja vipujen järjestyksen, eivät lopullisia sekunteja. Nykyinen 10,7 s on Teron luku; sitä vastaavaa JSONia ei ole repossa.

## 1. Mitä mitattiin 25.11. (Master, puhelin, kylmä, 1 toisto)
| | |
|---|---|
| FCP | 0,43 s |
| **Auth alkaa (`auth_haku`)** | **7,50 s** (päättyy 7,84; `kirjautunut` 8,10) |
| 1. Firestore-luku | 8,19 → 8,41 s |
| Kirjautumisruutu pois / dashboard näkyy (`auth_odottaa_pois`, `dash_nakyy`) | 9,58 s |
| **Interaktiivinen** | **11,39 s** (alaraja = auth; 1,8 s dashboardin jälkeen) |
| Luvut / siirto | **72 lukua**, 1,34 MB koodattuna (Script 133 kpl: 1,16 MB koodattu / 3,49 MB purettu; Fetch 39 kpl) |
| Odottava resurssi mittauksen lopussa | `apis.google.com/…gapi_iframes` (Script, ~36 kt) — gapi roikkui koko ajan (`max_odottavat` 131) |

**Luvut ovat jo pienet** (aiemmin 2 499 → 171 → 72): `joukkueet` 25 + `lista_joukkue` 25 = 50 / 72; loput pieniä (seurat/* ×4+1, liput ×3, kalenteri ×3, viestit ×2, valmennuslinja ×2 …). **Lukumäärä ei ole Masterin ongelma; tavut ennen authia ja sarjallinen alustusketju ovat.**

## 2. Vaiheittainen lataus (staattinen, nykyinen main, deploy-muoto)
- **Vaihe 1 = kaikki.** Sivulla on ~155 `<script>`-tagia: Sentry (CDN, ei `defer`, 30 kt gz) + **6 compat-SDK:ta gstatic-originilta** (app, app-check, auth, **firestore 101 kt gz**, functions, storage ≈ 190 kt gz; versio 9.22.1) + **121 paikallista skriptiä = 793 kt gz / 2,49 MB raw**, joista `tm_master_main.js` **208 kt gz / 748 kt raw** (inline-sivu itse 37 kt gz). 23 kirjastoa (478 kt gz) on jo `text/plain`-laiskoja (`tm_laiska_kirjastot`, L1–L7).
- **Auth alkaa vasta pääskriptin ajossa**: `firebase.initializeApp(_FB)` + `firebase.auth()` + `onAuthStateChanged` ovat `tm_master_main.js`:ssä (defer-ketjun VIIMEINEN skripti) → auth alkaa kun KAIKKI ~1,0 MB gz on haettu ja ajettu: 0,24 s + 1 013 kt / 165 kt/s ≈ 6,4 s kaistamallilla; mitattu 7,5 s (CPU ×4:n jäsennys päälle). Täsmälleen sama rakenne kuin Pelaaja ennen B2:ta.
- **Compat-Auth hakee gapin** (`apis.google.com`, `gapi_iframes`) mobiilissa ennen 1. `onAuthStateChanged`ia; Pelaajassa tämä mitattiin: gapi pois = auth −0,78 s, interaktiivinen −0,67 s (§6.3/§6.6). Masterissa gapi näkyy odottavana resurssina myös mittauksen lopussa.
- **Sarjallinen alustusketju authin jälkeen** (`onAuthStateChanged` → `_lataaValmentaja`, rivit ~2377–2670): `tmKieliPaketit.valmiit()` → **`getIdTokenResult(true)` (pakotettu tokenin uusinta = verkkokierros)** → `admins/{uid}` → `seurat/{id}/kayttajat/{uid}` → `seurat/{id}` (rivit 2649/2663) → **`seurat/{id}` uudestaan** (`tmKieliInitSeura`, rivi ~2381) → joukkuevalitsin (`joukkueet`) → `_alusta()` → `_lataaPelaajat()` → `_lataaTestitapahtumat()` → kalenteri. ≥ 6 peräkkäistä verkkokierrosta ennen kuin dashboardin data lähtee liikkeelle; 25.11.: `kirjautunut` 8,10 → dashboard 9,58 = **1,5 s** (= ~5–6 × 0,25–0,3 s, sama suuruus kuin Pelaajan datahaut ennen vipua 1).
- **Piirrot:** ei dataa. Mittari laski vain `document.body`/`#phBody`-kirjoitukset (Pelaaja); Master ei kirjoita niihin → ajossa tarvitaan `--piirrot=#sDash` (tämä PR lisää lipun).

## 3. Kolme isointa vipua (ARVIO — kaistamalli §6.4/§6.5 + Pelaajan mitatut kertoimet; vahvistetaan ajolla)

**Vipu A — kaksivaiheinen lataus (B2) + haku lupauksina authin jälkeen: auth-alku 7,5 → ~3 s.** Vaihe 1 = Sentry + SDK (~190) + tm_appcheck/istunto/lang/kieli + `tm_master_main.js` (208) ≈ 470–480 kt gz → auth ≈ 0,24 + 480/165 ≈ **3,1 s (−4,0…−4,4 s)**. Vaihe 2 (≈ 540 kt gz = 793 − main 208 − ~45 vaiheen 1 libejä; laiskat 478 kt on jo pois) latautuu taustalla; UI:n käynnistys odottaa sitä (kuten Pelaajan `_kaynnistaAppUI`/`draw`-portit), joten **lattia = vaiheen 2 loppu ≈ 3,1 + 540/165 ≈ 6,4 s**; todennäköinen TTI **~7–8 s (−3…−4 s)**. Vaihetta 2 voi keventää laiskoilla (kattavuusajo kertoo, mitkä libit dashboardin piirto ajaa) → lattia alemmas. Riskit: (1) `tm_master_main.js` viittaa kirjastoihin ylätasolla (`TM_*`-lukeminen latauksessa) → `--globaalit` kertoo lukijat; (2) Masterin ~120 skriptin järjestysriippuvuudet (K2/L-sarjan portit on jo olemassa: `tm_laiska_kirjastot`); (3) §28-ketju (tm_koti_luvut, tm_normisto, tm_tekniikka, tm_fyysinen, tm_joukkuesaanto, tm_testipaiva, tm_idp) pysyy yhdessä.

**Vipu B — authin jälkeinen ketju rinnakkain (vipu 1 -malli): −0,7…−1,0 s.** Samaan aikaan käynnistettävät: `admins/{uid}`, `kayttajat/{uid}`, `seurat/{id}`, `joukkueet`, `liput/julkiset`, `testitapahtumat`, `kalenteri` — `seuraId` tulee custom claimsista (`getIdTokenResult()` ilman pakotusta riittää, jos claims ei ole tyhjä; nykyinen `(true)` lisää verkkokierroksen jokaiseen kylmään avaukseen) ja `seurat/{id}` luetaan nyt kahdesti. Ketju 1,5 s → ~0,6–0,8 s. Riski: `getIdTokenResult(true)` lisättiin vanhentuneen tokenin vuoksi ('kpv'-fallback, kommentti rivillä ~2540) → pakotus vain jos claims puuttuu/`claimsAsetettu` ei ole tosi. Rules-riippuvuudet (admins-luku ennen roolia) tarkistettava tm_admin/firestore.rules:sta.

**Vipu C — gapi pois (M2 tai vähintään koe): −0,7…−0,8 s, mahdollisesti enemmän.** Pelaajassa M2 antoi auth −0,78 s / interaktiivinen −0,67 s, ja Masterin mittaus päättyy gapiin odottavana. MUTTA Master ei ole M2-kelpoinen halvalla: kääre `lib/tm_firestore_kaare.js` ei tue `collectionGroup`ia (2 libiä), `runTransaction`ia, `storage()`:a, `startAfter`ia, persistenssia; Google-kirjautuminen (`signInWithPopup`, 4 viittausta) tarvitsee `popupRedirectResolver`in (modulaarisessa annettavissa vasta klikattaessa). → **Ennen päätöstä koe**: ajo `--esta=apis.google.com` (työkalu tukee) kertoo gapin todellisen osuuden Masterissa ilman koodia. Halvempi osa-vipu: compat-SDK:t omalta originilta (vendor, §6.8: hännän poisto, ei mediaania).

**Järjestys:** A (suurin, todistettu malli) → B (pieni, nopea, vähäriskinen; voi tehdä A:n kanssa tai ennen) → C kokeen jälkeen. A+B yhdessä: ~10,7 → **~7–8 s** (ylittää tavoitteen < 10 s; jo A yksin todennäköisesti riittää, B pienentää häntää).

## 4. Mitä Masterin staging-ajoon tarvitaan
1. **Tunnus:** `.briefit/staging_tunnukset.txt`:ssä on jo `talenttivalmentaja.s01@kuorma.test` (oletusrooli `--sivut=master`; näkee koko seuran = 25 joukkuetta, 500 pelaajaa → pahin tapaus) ja `valmentaja1.s01@kuorma.test` (joukkue-rajattu, realistinen valmentaja). Uutta tunnusta ei tarvita.
2. **Token:** `STAGING_APPCHECK_DEBUG_TOKEN` ympäristöstä (Tero; ei repoon/tulosteeseen).
3. **Kanava:** staging `kuorma` (A = `main`), uusin deploy mainista — tarkista, että `?v=`-tiivisteet vastaavat mainia. Työkalu ajetaan paikallisesti tästä haarasta (Playwright, ei deployta mitään): tämän PR:n lisäämät liput `--piirrot=<valitsin>` ja `--rooli=<rooli>` tarvitaan.
4. **Ajot (puhelin, 3 toistoa; ~5–10 min/ajo):**
   - **Perusajo:** `STAGING_APPCHECK_DEBUG_TOKEN=… node scripts/kuorma/mittaa_sivut.js --url=https://talentmaster-staging--kuorma-7tm6a9na.web.app --sivut=master --profiilit=puhelin --toistot=3 --erittely --globaalit --kattavuus --piirrot=#sDash --ulos=mittaus_tulokset/master_perus.json`
   - **Valmentaja:** sama + `--rooli=valmentaja1 --ulos=mittaus_tulokset/master_valmentaja1.json`
   - **gapi-koe:** perusajo + `--esta=apis.google.com --ulos=mittaus_tulokset/master_ilman_gapia.json`
5. **Saadaan:** `ajat.auth_haku` (kirjautumisen alku), vaiheittainen lataus (`vaihe2_valmis` ei ole vielä Masterissa → `resurssit_kylma` + `laiskat`), `luvut/erittely` (polku ← kutsuja, alku/loppu), `ajat.piirrot` + `piirrot_kutsut` (kuka piirsi `#sDash`:n sisällön), `ajat.globaalit` (mitä main lukee latauksessa → vaiheistuksen riskit), `ajat.kattavuus` (mitkä libit ajetaan dashboardin piirrossa).
