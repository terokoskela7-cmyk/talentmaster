# Master_v16 puhelimella — mittausvaihe ja analyysi (6.12.2026; EI KOODIA)

Tavoite: kylmä avaus puhelimella **< 10 s** (viimeksi 10,7 s; Slow 4G 1,6 Mbit/s + 150 ms + CPU ×4). Menetelmä kuten Pelaajassa (`VAIHE0_PELAAJA_B_PROTOTYYPPI.md` §6): ensin mittaus ja analyysi, sitten vivut yksi kerrallaan.

**Päivitys 8.12.2026:** vipu A (#1381) mitattu A/B:llä (§6b): ilman gapi-estoa vain −0,2 s, gapi estettynä auth −3,8 s ja TTI −1,5 s → M2 on vivun A edellytys (päätösmuistio `VAIHE0_MASTER_M2_PAATOSMUISTIO.md`).

**Päivitys 6.12.2026:** Teron staging-ajo (§5) on nyt tehty — §5 korvaa tämän dokumentin alkuperäiset arviot, ja §6 kirjaa vivun A (kaksivaiheinen lataus) toteutuksen. Alla §1–§4 ovat alkuperäinen (25.11.-data + staattinen luku) analyysi, jätetty sellaisenaan.

**Rehellisyysmerkintä (alkuperäinen).** Tuoretta Master-ajoa `--erittely/--globaalit`-mittareilla EI ole (token ei Clauden hallussa). Luvut alla ovat (a) viimeisin repoon tallennettu Master-puhelinajo `mittaus_tulokset/sivut.json` (25.11.2026, 1 kylmä, talenttivalmentaja, seura 1, `--erittely`) ja (b) STAATTINEN luku nykyisestä mainista (deploy-muotoinen build `versiotiiviste.js`, gzip -9; Masterin koodi `tm_master_main.js` + `lib/*`). Ne antavat suunnan ja vipujen järjestyksen, eivät lopullisia sekunteja. Nykyinen 10,7 s on Teron luku; sitä vastaavaa JSONia ei ole repossa.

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

## 5. Mittaus 6.12.2026 (Tero; staging `kuorma` = main; puhelin, Slow 4G + CPU ×4; `mittaus_tulokset/master_perus.json`, `master_valmentaja1.json`, `master_ilman_gapia.json`)
| | talenttivalmentaja (koko seura) | valmentaja1 (joukkue-rajattu) | gapi estetty (talenttivalmentaja) |
|---|---|---|---|
| Auth alkaa | 7,2–7,35 s | 7,2 s | **−0,6 s** |
| TTI (kylmä) | 10,15–10,32 s | 10,8–11,8 s | 9,3–9,8 s |
| Luvut | 72 (joukkueet 25, lista_joukkue 25) | **192** (joukkueet 100, kooste 40, kirjaukset 20, harjoitusprioriteetti 4) | — |
| Siirto | 1,29 MB | — | — |
| Piirrot `#sDash`-alla | **46** (9,1 → 10,3 s) | 46 (8,9 → 11,8 s) | 46 |
| Lämmin avaus | 3,2 s | 3,8 s | **8,9 s** (3,2 → 8,9) |
**Tulkinta.** (1) Auth-alku ~7,2 s on edelleen "kaikki ~1,0 MB gz ennen authia" (§2). (2) Valmentajalle luvut ovat 192 (talenttivalmentajalle 72): joukkuedokumentteja luetaan 100 kpl (koko kokoelma), kertymäkoosteet 40 ja kirjaukset 20 — "alle 72" on mahdollista rajaamalla (oma jäsenyys) ja laiskalla haulla. (3) 46 piirtoa 1–2 s aikana: `_paivitaKaikkiNakymat` ajaa jokaisen näkymän jokaisen datavaiheen jälkeen (renderInbox/renderToday/renderCal ×2–3, renderHavainnot, tmNavPiirra, `_lataaTestitapahtumat`, `_lataaKalenteriTapahtumat`, `Object.rerender`) — tavoite < 10. (4) **gapi estetty: auth −0,6 s ja TTI −0,5…−0,9 s, mutta lämmin avaus 3,2 → 8,9 s**: compat-Master jää odottamaan estettyä gapia (sama jumi kuin Pelaajassa ennen M2:ta) → gapin poisto vaatii M2:n, ei pelkkää estoa (M2-päätösmuistio erikseen).

## 6. Vipu A — kaksivaiheinen lataus (toteutus; PR "Master vipu A")
**Vaiheistuslista** (`--globaalit` + `--kattavuus` 6.12. + staattinen ylätasoanalyysi `scripts/master_lataus_riippuvuudet.js`; testi `tests/master_vaihe2.test.js`):
- **Pääskripti lukee latauksessaan vain neljää kirjastoa:** `TM_KEHITYSTYOPOYTA` (rivi `_ktHk = …tmKtHavaintoKasittelijat`), `TM_NAYTTO_LOHKOT` (`_D3_DIMS = …D3_DIMS`), `tmReflektio` (`tmReflektio.mount(…)` → lukee `tmAani`:n → `lib/tm_aani.js`; löytyi selaintestillä, staattinen analyysi ei seuraa kutsuja kirjastojen sisään) ja `tmAppCheckAktivoi`. Kaikki muut globaalit luetaan vasta authin jälkeen (`--globaalit`: ensimmäinen lib-luku kirjautumisen jälkeen on `TM_VIIKKO` 9,13 s = `_alusta`/`_paivitaKaikkiNakymat`).
- **Vaihe 1 (tageina, järjestys ennallaan):** Sentry, tm_sentry, 6 compat-SDK:ta (gstatic), `tm_appcheck`, `tm_istunto` (istuntoturva `TM_ISTUNTO`), `tm_lang`, `tm_kieli_paketit`, `tm_laiska_kirjastot`, `tm_kehitystyopoyta`, `tm_reflektio`, `tm_aani`, `tm_naytto_lohkot`, `tm_kt_sivu` + `tm_kt_taulu` (kirjautumisnäkymän `_naytaLogin` käyttää niitä: upotetun taulun "ei istuntoa" -ilmoitus), `tm_master_alku`, pääskripti. **Koko: paikalliset 316 kt gz + HTML 36 kt + SDK ≈ 190 + Sentry ≈ 30 ≈ 570 kt gz (aiemmin ≈ 1 013 → 56 %).**
- **Vaihe 2 (107 tiedostoa, 482 kt gz):** kaikki muut `lib/*.js` + `tm-bus.js` → `tm_master_vaihe2.js` lataa taustalla (`async=false`, rinnakkaishaku, suoritus järjestyksessä) heti pääskriptin jälkeen; ei preloadeja (B2). §28-ketju (tm_koti_luvut, tm_normisto, tm_tekniikka, tm_fyysinen, tm_joukkuesaanto, tm_testipaiva, tm_idp) pysyy yhdessä vaiheessa 2 samassa järjestyksessä. Nimitörmäyksiä pääskriptin ja vaiheen 2 välillä ei ole (PALAUTA tyhjä; testi vahtii).
- **Portit pääskriptissä (`_mVaihe2()`):** `_lataaValmentaja` odottaa vaihetta 2 ENNEN ensimmäistä kirjastoja käyttävää askelta (joukkuevalitsin / `_alusta`; SA: ennen seuralistaa) — token, admins, kayttajat ja seurat/{id} haetaan siis rinnan vaiheen 2 latauksen kanssa; `_kaynnistaDemoTila` odottaa; 8 s kirjautumisaikakatko ei laukea ennen vaihetta 2 (hidas verkko). Kirjautumisnäkymä ei tarvitse vaihetta 2. Ei-vaiheistettu muoto (repo, `TM_MASTER_VAIHE2=0`) ei muutu.
- **Mitä EI tehty (tarkoituksella):** SDK pysyy compat 9.22.1 gstaticista (gapi/M2 = erillinen päätösmuistio); luvut ja piirrot koskemattomia (omat vipunsa); laiskoja ryhmiä ei muutettu.

**Arvio (kaistamalli; vahvistetaan Teron ajolla).** Mitattu 6,86 ms/kt ≈ 146 kt/s (1 013 kt gz → auth 7,25 s, 0,3 s ensitavu). **Auth alkaa ≈ 0,3 + 570 × 0,00686 ≈ 4,2 s (−3,0 s).** Mutta Masterin ensipiirto tarvitsee KAIKKI vaiheen 2 kirjastot (`_alusta` käyttää niitä), joten TTI:n lattia on tavuraja: kaikki 1 013 kt on haettu ≈ 7,2 s:ssa (sama hetki kuin auth ennen) + vaiheen 2 suoritus ja piirrot. Vipu A saa siis tuloksen vain **päällekkäisyydestä**: auth (~4,2 s), `kirjautunut`, token/admins/kayttajat/seura (~1,0 s) ja kirjaston haku tapahtuvat samanaikaisesti; jäljelle jää joukkueiden haku + piirrot vaiheen 2 jälkeen. **Realistinen TTI ≈ 8,7–9,3 s (−1,0…−1,6 s) talenttivalmentajalle; valmentaja1:llä (192 lukua) ≈ 9,5–10,5 s** — A yksin ei vielä anna "selvästi alle 10 s" valmentajalle; luvut/piirrot (seuraavat PR:t) ja alla oleva A2 tarvitaan.

**A2 (ehdotus, EI tässä PR:ssä): vaihe 2:n kevennys kattavuudella.** `--kattavuus` 6.12.: vaiheen 2 106 kirjastosta **81 (356 kt gz = 75 % vaiheen 2:sta) ei kutsunut yhtään funktiota koko kylmäavauksessa** (talenttivalmentaja; valmentaja1: 75 kpl / 324 kt). Suurimmat: tm_mediaviesti 14,6, tm_idp 13,6, tm_tukitavoitteet 12,9, tm_aloita_jakso 12,3, tm_joukkuejakso 10,9 (valmentaja1: kutsuttu), tm_pelialy_yksilo 9,7, tm_ryhmat 9,6, tm_pikakentat 8,8, tm_viikkopohja 8,8, tm-prescription 8,4 … kt gz. Siirtäminen portin (`tmLaiska`-ryhmä / `data-portit`) taakse poistaisi niiden tavut ensipiirron kriittiseltä polulta: tavuraja 1 013 → ~657 kt ≈ −2,4 s tavuajasta → **TTI arviolta ~6,5–7,5 s**. Edellyttää näkymäkohtaista porttia (mikä kirjasto kuuluu mihin näkymään; `k=0` ≠ "turha": osa on roolista/datasta riippuvia polkuja, joita tämä ajo ei osunut) — oma PR, oma `--kattavuus`-ajo ennen ja jälkeen.

**Mittaus ennen/jälkeen (Tero, staging; sama komento kuin §4, uusi deploy):** `master_perus.json` (A-jälkeen) vs. `master_perus.json` 6.12. Seurattavat: `ajat.auth_haku[0]` (7,2 → ~4,2 s), `tti_ms`, `kirjautunut`, `ajat.piirrot` (46, ei muutu), `luvut` (ei muutu), ja uudet: `ajat.vaihe2_valmis` (mittari koukuttaa `window.tmVaihe2Lataa`-asettimen → kirjautuu Masterillakin; odotus ≈ 7–7,5 s) ja `TM_VAIHE2_VIRHEET` tyhjä (konsolissa ei `[vaihe2] lataus epäonnistui`). Kriittinen vertailu: `vaihe2_valmis` vs. `kirjautunut` — jos vaihe 2 valmistuu vasta kirjautumisen jälkeen, ero on portin odotus.

## 6b. Vipu A mitattu 8.12.2026 (Tero; A/B staging, A = `kuorma` = main ilman vipua, B = `kuorma-b` = vipu A #1381; puhelin, 3 kierrosta × 3 toistoa, talenttivalmentaja)
| | Ajo 1: ilman estoa (`ab_2026-12-08T19-19-13`) | Ajo 2: B:ssä `--esta-b=apis.google.com` (`ab_2026-12-08T19-42-40`) |
|---|---|---|
| Auth alkaa (kylmä) | 7246 → 7053 ms (**−0,19 s**) | 7223 → **3402 ms (−3,82 s)**; kierroksittain −3,81/−3,83/−3,85 |
| 1. Firestore-luku | 7923 → 7745 (−0,18 s) | 7614 → 5329 (−2,29 s) |
| TTI (kylmä) | 10040 → 9859 (**−0,18 s**) | 9724 → **8187 ms (−1,54 s)**; −1,67/−1,57/−1,54 |
| Luvut | 72 = 72 | 72 = 72 |
| Lämmin TTI | 3092 → 3164 (+0,07, kohinaa) | ei vertailukelpoinen: ajo 2:ssa `reititys: molemmat` (Playwright-reititys molemmissa) ohittaa HTTP-välimuistin → "lämpimät" ≈ kylmät (A 9462, B 8088) |

**Tulkinta.** (1) **Vipu A toimii, mutta compat-Auth syö sen:** ilman estoa auth alkaa edelleen ~7,05 s. Mobiilissa compat-Auth hakee gapin (`apis.google.com`, resolver) ennen ensimmäistä `onAuthStateChanged`ia; vipu A käynnistää authin ~3,4 s:ssa, jolloin gapi-pyyntö kilpailee kaistasta vaiheen 2 482 kt:n kanssa ja valmistuu vasta kun vaihe 2 on lähes haettu → auth ≈ sama kuin ennen. Sama ilmiö kuin Pelaajassa B2:n jälkeen (`VAIHE0_PELAAJA_B_PROTOTYYPPI.md` §6, M2-muistio). (2) **Estoajo on M2:n yläraja:** kun gapi ei ole polulla, auth −3,8 s ja TTI −1,5 s, johdonmukaisesti kaikilla kierroksilla. TTI:n parannus on pienempi kuin authin, koska ensipiirto odottaa vaiheen 2 tavut (§6: tavulattia) — auth 3,4 s → 1. luku 5,3 s → TTI 8,2 s. (3) Ennuste §6:ssa (auth ~4,2 s, TTI 8,7–9,3 s) piti vain ilman gapia; gapin vaikutusta vipuun A ei arvioitu. (4) **Johtopäätös: M2 on nyt vivun A edellytys, ei erillinen −0,6 s:n vipu** → nousee järjestyksessä; päätösmuistio `docs/VAIHE0_MASTER_M2_PAATOSMUISTIO.md`. Valmentajan luvut (§7.1) eivät riipu M2:sta ja voivat edetä rinnakkain.

## 6c. Valmentajan luvut (PR "Master valmentajan luvut", 8.12.; Teron päätös 8.12.: halvat ensin, M2 sitten)
**Juurisyyt (toistettu paikallisesti kuormadatan muodolla, `tests/master_valmentaja_luvut_selain.test.js`; erittely 6.12. `master_valmentaja1.json`):**
- `joukkueet` 100 = 4 × 25: (a) valmentajan joukkuevalitsin / `_lataaPelaajat` lukevat KOKO kokoelman (`_mLataaJoukkueDocs`, 25), vaikka valmentaja tarvitsee vain omansa; (b) **joukkuejakso (`_mJjRender`) lukee koko kokoelman uudelleen jokaisella piirrolla (×3)**, kun joukkueen doc-id ≠ nimestä johdettu tunniste (kuorma: `kuorma_s01_u13_a` vs. "Testijoukkue U13 A" → `testijoukkue_u13_a`; sama tilanne oikeassa datassa, esim. KPV P13 → `kpv_u13`, Audit 27) + 3 turhaa doc-lukua väärällä id:llä.
- `kooste` 40 = Pulssin kertymäkoosteet (`_mKertymaPulssi`, 1/pelaaja) jokaisella `_paivitaKaikkiNakymat`-kierroksella, vaikka Pulssi-näkymä ei ole auki.
- `harjoitusprioriteetti` 4 = `_renderTodayFokus` jokaisella piirrolla.
- `kirjaukset` 20 (1 kysely/pelaaja, `limit 7`) — Koti v2 käyttää niitä ensipiirrossa (kirjanneet tällä viikolla) → **pidetään** (kootun luvun = collectionGroup + Rules/indeksi = oma PR, ei nyt).

**Muutos:** rooli `valmentaja` lukee joukkuedokumenteista vain omat (`kayttajat.joukkueet`, `where(documentId(), 'in', omat)`, ≤ 30; joukkueilla ei ole valmentajat-kenttää, jäsenyys on käyttäjädokumentissa); jos jokin oma tunniste ei löydy (legacy: nimi id:n paikalla) → koko kokoelma kuten ennen. SA/VP/UTJ/talenttivalmentaja/muut roolit ennallaan. Joukkuejakso ratkaisee id:n jo ladatuista joukkuedokumenteista (1 doc-luku oikealla id:llä); jos dokumentteja ei vielä ole ladattu (yhden joukkueen valmentajan ensimmäinen piirto ennen `_lataaPelaajat`ia), polku on ennallaan. Pulssin koosteet vasta `setWs('pulse')`. Prioriteetti: yksi luku / joukkue / 60 s (tallennus nollaa). Ei Rules-, indeksi- eikä datamuutoksia.

**Paikallinen tulos (stub, 25 joukkuetta × 6 pelaajaa, valmentaja 5 joukkuetta):** kylmän avauksen lukuoperaatiot 121 → 53; joukkuedokumentit 125 → 5; koosteet 60 → 0 (Pulssia avattaessa 6); prioriteetti 5 → 1. Talenttivalmentaja ennallaan (25 joukkuedokumenttia). VP:llä (koko seura, 150 pelaajaa) lukuoperaatiot 2025 → 525 (Pulssin koosteet).
**Arvio stagingille (valmentaja1, 192):** joukkueet 103 → 8 (5 omaa + 3 joukkuejakson doc-lukua), kooste 40 → 0, prioriteetti 4 → 1 → **≈ 54 lukua** (< 72). Talenttivalmentaja 72 → 72. Vahvistetaan Teron ajolla (perus + `--rooli=valmentaja1`). Joukkuejakson 3 doc-lukua ja prioriteetin toistot poistuvat piirtojen yhdistämisessä (seuraava PR).

**Mitattu stagingissa 9.12. (Tero; `ab_2026-12-09T15-20-15`, `luvut_A/B_valmentaja1.json`; #1385 mergetty):** talenttivalmentaja TTI 10 850 → 9 896 ms (**−0,95 s**, joka kierroksella), luvut 72 = 72. **Valmentaja1: 192 → 54 lukua** (joukkueet 103 → 8, kooste 40 → 0, prioriteetti 4 → 1), TTI noin 11,3 → 10,2 s. Teron käsitarkistus ok: omat joukkueet, joukkuejakso ja Pulssi. Piirrot ennallaan 46 kummallakin → §6d. Kirjaukset (20) jäävät omaksi PR:kseen (collectionGroup + Rules + indeksi).

## 6d. Piirrot (PR "Master piirrot", 9.12.; Teron päätös: halvat ensin)
**Lähtö:** `--piirrot=#sDash` 46 piirtoa (talenttivalmentaja ja valmentaja1). Paikallinen toisto (kt_sivu-stub, 25 joukkuetta × 20 pelaajaa, piirto = `innerHTML` > 500 merkkiä `#sDash`:ssa, kutsupino mukana): valmentaja **59**, talenttivalmentaja **33**.
**Juurisyy:** `_paivitaKaikkiNakymat` piirtää KAIKKI 10 näkymää (Koti, Havainnot, Inbox, Pulssi, Kehitys, Tänään, Valmentajan kortti, Testit, Kalenteri, Kausi) jokaisessa datavaiheessa, ja kutsuttuna kolmesti avauksessa: `_lataaPelaajat` (`_mListaYritaLadata`), `_lataaKirjaukset` ja laiskan kirjaston lataus (`tm_laiska_kirjastot` → `uudelleenpiirto`). Niiden lisäksi `_alusta`, `_lataaTestitapahtumat`, kalenterin `lataa`/`rerender` ja `_lataaKalenteriTapahtumat` piirsivät Tänään/Kalenteri/Inboxin erikseen; Kausi piirsi joukkuejakson (`_mJjRender`) 4×. Näkymistä vain yksi on kerrallaan näkyvissä (`.ws-view.active`), eli ~90 % piirroista meni piilossa olevaan DOMiin.
**Muutos (kapea, ei datanmuutoksia):**
- Piilossa oleva näkymä **ei piirry** datavaiheessa. Koti/Havainnot/Pulssi/Testit: `setWs` piirtää ne jo joka avauskerralla, joten `_paivitaKaikkiNakymat` ohittaa ne kun ne eivät ole auki. Kehitys/Tänään/Kausi/Kalenteri: funktion alussa `_mPiilossa(näkymä)` merkitsee näkymän likaiseksi, ja `setWs` kutsuu `_mHuuhdo(ws)` avattaessa. `renderDev(pid, …)` pid:llä piirtyy aina kuten ennen.
- **Inbox:** badge (sivupalkki, työtila, nav) päivittyy aina (`_inboxBadge`), lista vain kun Inbox on auki.
- **`tmNavBadge`** ei piirrä navia uudelleen, jos arvo ei muutu (toisto jokaisella Inbox-piirrolla).
- Ei muutosta jos `_ws` on määrittelemätön (vm-sandbox-testit piirtävät kuten ennen).
**Todennus:** avattaessa jokaisen näkymän HTML on **merkki merkiltä sama** kuin vanhalla eager-piirrolla (vertailu mainin ja haaran välillä, kaikki 9 näkymää + badge + virheet, valmentaja ja talenttivalmentaja).
**Paikallinen tulos:** valmentaja **59 → 3** (vain Koti: 1/datavaihe), talenttivalmentaja **33 → 0** (Koti v2 ei piirry tällä datalla). Staging-arvio: 46 → noin 3–5. **Sivuvaikutus lukuihin:** piilonäkymien lukeminen siirtyy avaukseen (Kausi: joukkuejakso; Tänään: prioriteetti; Kalenteri), joten lukumäärä laskee edelleen. Paikallisesti valmentaja 53 → 39, talenttivalmentaja 21 → 19 lukuoperaatiota; stagingissa arvio valmentaja1 54 → noin 40 ja talenttivalmentaja 72 → noin 70 (vahvistetaan mittauksella).
**Mittaus (Tero):** `--piirrot=#sDash` perus + `--rooli=valmentaja1`, ennen/jälkeen; seuraa myös `luvut` ja TTI.

## 7. Seuraavat (Teron järjestys 6.12.; päivitetty 8.12.)
1. **Valmentajan luvut** (192 → selvästi < 72): joukkueet vain omat (kysely `valmentajat/jäsenyys`, ei koko kokoelmaa), kertymäkoosteet ja kirjaukset kootusti tai laiskasti (vasta kun näkymä tarvitsee). Oma PR.
2. **Piirrot:** `_paivitaKaikkiNakymat` kerran per datavaihe (debounce / kokoaminen); 46 → < 10. Oma PR.
3. **A2** (yllä) — vaiheen 2 kevennys kattavuudella.
4. **M2 Masterille** (gapi pois; lämmin 8,9 s -jumi + vivun A −3,8 s auth / −1,5 s TTI vapautuu, §6b): kääreeseen `collectionGroup`, `runTransaction`, `storage`, `startAfter` + Google-popupin resolver → päätösmuistio `docs/VAIHE0_MASTER_M2_PAATOSMUISTIO.md` (8.12.). Luvut (1) rinnakkain M2:n kanssa.
