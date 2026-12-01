# Vaihe 0 — Pelaaja B-prototyyppi: kaksivaiheinen lataus (29.11.2026, PROTOTYYPPI — ei tuotantoon)

Tausta: `docs/VAIHE0_PELAAJA_TTI_YHTEISSUUNNITELMA.md` §4 vaihe 2, §7 (portti), §9; kattavuus `docs/VAIHE0_PELAAJA_KATTAVUUS.md` §7. Hypoteesi: Pelaajan auth alkaa vasta kun kaikki skriptit on ladattu ja ajettu (`_initFirebase` DOMContentLoadedissa, deferatut ennen sitä). Jos auth käynnistyy ilman muita kirjastoja ja kirjastot haetaan taustalla, auth-alku (5,9 s) ja interaktiivinen (~7,3 s K1:n jälkeen) paranevat.

## 1. Mitä on rakennettu (opt-in, oletuksena EI muutu mikään)

`scripts/pelaaja_vaihe2.js` (kutsutaan `versiotiiviste.js`:stä vain kun `TM_PELAAJA_VAIHE2=1`; ilman lippua julkaisun sisältö on bitti bittiin entinen — testattu):

| | Sisältö |
|---|---|
| **Vaihe 1** (`defer`, ennen DOMContentLoadedia) | Sentry, SDK:t (app, app-check, auth, firestore, functions), `tm_appcheck`, `tm_verkko`, `tm_lang` (+ kielipaketti-inline), pääskripti, P6 → `_initFirebase` + `onAuthStateChanged` käynnistyvät heti |
| **Vaihe 2** (`tm_pelaaja_vaihe2.js`, defer P6:n jälkeen) | kaikki muut `lib/*.js` + `harjoitelogiikka_v4`, `tm-bus`, `tm_why_lauseet`, `docs/testit_indeksit` (54 tiedostoa, alkuperäisessä järjestyksessä). Haku rinnakkain (`async=false`: suoritus lisäysjärjestyksessä). **B2 (1.12.): ei `<link rel=preload>` -hintejä.** `tm-demo.js` vain `?demo`/`tm-demo-panel`-lipulla |
| **Portit** | (1) `_kaynnistaAppUI()` — kaikkien kirjautumisreittien (PIN, sähköposti, huoltaja, demo) yhteinen UI-käynnistys — odottaa vaihetta 2; Firestore-luvut kulkevat silti rinnakkain kirjastojen haun kanssa. (2) `draw()`: muu kuin lataus-/PIN-näkymä odottaa. PIN-näkymä piirtyy heti ja uudelleen vaiheen 2 jälkeen |

Julkaisu stagingiin: `deploy-staging.yml` → uusi valinta **`pelaaja_vaihe2`** (oletus pois), kanava `kuorma-b`. Paikallisesti: `TM_PELAAJA_VAIHE2=1 node scripts/versiotiiviste.js --kirjoita` (idempotentti, exit 0).

## 2. Löydökset rakentaessa (myös K2/laiska-erille)

1. **Pelkkä `draw()`-portti ei riitä.** `demoKirjaudu → _kaynnistaAppUI → _laskeStage → tmPhvTila` heitti ReferenceErrorin, jos kirjasto ei ollut vielä ajettu. Kaikki piirron ulkopuolinen kirjastokäyttö kulkee `_kaynnistaAppUI`:n kautta → portti sinne. (Selaintesti ajaa tämän viiveistetyllä vaiheella 2.)
2. **Globaalien nimien törmäys muuttaa järjestyksen merkityksen.** `harjoitelogiikka_v4.js` määrittelee oman `_laskeStage(pelaaja)`-funktion; ennen kirjastot ajettiin ENNEN pääskriptiä, jolloin pääskriptin `_laskeStage(sy, pd)` voitti. Vaiheessa 2 kirjasto ajetaan jälkeen ja **ylikirjoittaisi pääskriptin version** → väärä `stage` (`3` vs. `2_rakentaja`), tyhjä "Pallo joka päivä" -selite ja puuttuva T-kortin perustelu. Korjaus: generaattori etsii törmäävät globaalit (`function`/`var`/`window.X=`) pääskriptin ja vaiheen 2 tiedostojen väliltä ja **palauttaa pääskriptin versiot** vaiheen 2 valmistuttua (nyt: `_laskeStage`). Tämä on yleinen riski jokaiselle laiskalle ryhmälle — K2-erät tarkistettava samalla skannauksella.
3. **PIN-näkymän "Tällä viikolla" -lohko tarvitsee harjoitelogiikan** (vaihe 2) → ensipiirto näyttää oletussisällön; uudelleenpiirto vaiheen 2 jälkeen (draw ei nollaa PIN-syötettä).
4. **`load`-tapahtuma viivästyy** vaiheen 2 mukana (dynaamisesti lisätyt skriptit); DOMContentLoaded ei. SW-rekisteröinti ym. `load`-kuuntelijat siirtyvät vastaavasti — ei vaikuta TTI:hin, mutta mittarit, jotka odottavat `load`ia, eivät ole vertailukelpoisia A:han.
5. **Preload kilpailee kaistasta.** 54 preload-hintiä alkavat jäsennyksessä samaan aikaan kuin kriittinen polku (SDK, pääskripti). HTTP/2:ssa (Hosting) priorisointi hoitaa osan, mutta tämä on A/B:n päävaikutus: jos B ei paranna, kokeile ilman preloadia (`<link>`-rivit pois `muunna()`:sta).
6. **§28-kypsyysvahti** (`tm_idp` → `idpKypsyysEstetty`, `tm_phv_tila`): prototyypissä KAIKKI vaihe 2 on ajettu ennen ensimmäistä Tänään-/Polku-piirtoa → vahti aktiivinen (testattu). Laiska K2-ryhmä (`tm_idp`, `tm_piirros`) vaatii oman `varmista()`-portin ennen piirtoa — ei toteutettu tässä (kattavuusdoc §7.1). Muista: `tm_koti_luvut.js:182` palauttaa `false` (= ei estetty), jos funktio puuttuu (fail-open).

## 3. Testit (`tests/pelaaja_b_prototyyppi_selain.test.js`)

Staattiset: oletus ei muutu; vaihe 1 -tagit täsmälleen listatut ja järjestyksessä; vaihe 2 -lista = A:n lib-skriptit miinus vaihe 1, samassa järjestyksessä; preloadit; idempotenssi; nimitörmäys (`_laskeStage`) palautetaan; **SW offline** (allowlist osuu `tm_pelaaja_vaihe2.js`:ään ja kaikkiin vaiheen 2 URL:eihin; `sw_pelaaja.js` regex `tm_pelaaja_(main|p6|vaihe2)`).
Selain (Chrome, oikea HTTP-palvelin, oikea Firebase-SDK, verkko estetty, vaiheen 2 tiedostoille 1 500 ms viive `page.route`lla):
- **PIN-näkymä (kylmä):** auth käynnistyy B:ssä **48 ms** vs. A **1 580 ms**; PIN-näkymä 60 ms vs. 1 601 ms; vaihe 2 valmis 1 545 ms; lopputeksti = A, samat sivuvirheet. *(Paikallinen, viiveistetty — ei A/B-luku, ei verrattavissa porttiin.)*
- **Tänään kesken vaiheen 2** (`demoKirjaudu` kutsuttu kun vaihe 2 vielä kesken): ei piirtoa/virhettä ennen valmistumista; jälkeen Tänään-teksti = A; `idpKypsyysEstetty`, `IDP_KYPSYYS_GATED`, `tmPhvTila` olemassa ensimmäisessä piirrossa ja Polku-piirrossa; ei uusia sivuvirheitä.
- **Kutsulinkki** (`?seura=&p=`): `_URL` ja teksti = A.
Regressio: `versiotiiviste`, `l6_defer`, `pelaaja_deploy_muoto_selain` vihreinä.

## 4. Portti ja Teron ajo (§7)

Portti: **auth-alku ≥ −1,5 s JA interaktiivinen ≥ −1,0 s**, deploy-muodon testit (✓), PIN + kutsulinkki (✓ testi) ja SW offline (✓ staattinen; **offline-avaus oikealla SW:llä ajettava stagingissa vielä käsin**).

1. A = `main` → `deploy-staging.yml` kanava `kuorma`; B = tämä haara → kanava **`kuorma-b`, `pelaaja_vaihe2` = päällä**.
2. `! STAGING_APPCHECK_DEBUG_TOKEN=… node scripts/kuorma/ab_vuorotellen.js --a=…--kuorma-<tunniste>.web.app --b=…--kuorma-b-<tunniste>.web.app --sivut=pelaaja --profiilit=puhelin` (3 kierrosta; **lisää `--odotettu-dokero="B: vaihe 2 -lataus (pääskripti + kirjastot erillään)"`** jos dokumentin koko-vartija laukeaa).
3. Tulkinta: sama suunta kaikilla kierroksilla. Huomaa: `load`-pohjaiset mittarit eivät ole vertailukelpoisia (§2.4); luotettavat ovat auth-haun alku ja interaktiivinen.

## 5. Avoimet

- Käyttökelpoisuus **oikealla kirjautuneella** polulla (PIN → Firestore → Tänään) stagingissa: paikallinen testi kattaa vain demo-polun. `kattavuus_skriptit.js --sivu=pelaaja` kuormakanavalla B:stä näyttää, mitä ajetaan ennen/jälkeen authin.
- Jos portti ylittyy: seuraavat PR:t (jokainen oma + A/B): (1) tuotantokelpoinen vaihe 2 (lippu pois, deploy-muunnos versiotiiviste.js:ään oletukseksi), (2) K2 laiskaksi `varmista()`-portin takaa (`tm_idp`/`tm_piirros` §28), (3) K0 `tm-demo.js` pois, (4) M2 modulaarinen Auth.
- Jos ei ylity: fallback K1 + K2 + M2 (~5,8–6,1 s, **ei alle 5 s**) — lisävipuina SDK-kevennys (firestore compat 98 kt).

## 6. A/B 1.12.2026 (Tero, puhelin, 3 kierrosta AB/BA/AB, kylmä mediaani) + B2

| | A (main) | B (vaihe 2) | B−A | per kierros |
|---|---|---|---|---|
| auth-haun alku | 5609 | 5401 | −208 | −237 / −226 / −237 |
| 1. Firestore | 6347 | 6134 | −213 | johdonmukainen |
| interaktiivinen | 7347 | 7306 | −41 | +360 / +188 / −210 (kohinaa) |
| siirto | 0,98 MB | 0,92 MB | | |

Portti (auth ≥ −1,5 s JA interaktiivinen ≥ −1,0 s) **ei ylity**. B on aktiivinen (siirto pienempi), mutta auth alkaa B:ssäkin vasta ~5,4 s:ssa → pullonkaula on vaiheessa 1 (SDK:t + pääskripti), ei vaiheen 2 kirjastoissa.

### 6.1 B2 = ilman preloadia (tehty 1.12.)
`muunna()` ei enää lisää 54 `<link rel=preload as=script>` -riviä (`scripts/pelaaja_vaihe2.js`); kaikki muu ennallaan. Staattinen testi vaatii nyt, ettei vaiheen 2 preload-hintejä ole (A:n oma fonttipreload säilyy). Staattiset + selaintestit (9) vihreinä, lint ok. **A/B B2:lla ajamatta (Tero: Deploy Staging, kanava kuorma-b).**

### 6.2 Vaihe 1 ennen `auth_haku`-hetkeä — STAATTINEN erittely (B-build, `versiotiiviste.laske` + gzip -9 / gstatic-siirtokoko)
Kaikki vaiheen 1 skriptit ovat `defer`: haku alkaa jäsennyksessä rinnan, mutta **suoritus on peräkkäin dokumenttijärjestyksessä** → pääskripti (ja siten auth) odottaa jokaista edellä olevaa.

| # | Tiedosto | gz kt | raw kt | Osuus |
|---|---|---|---|---|
| – | HTML (`TalentMaster_Pelaaja_v7.html`) | 17,5 | 62,5 | 5 % |
| 1 | Sentry CDN `bundle.min.js` 10.58.0 | 30,1 | – | 8 % |
| 2 | `tm_sentry.js` | 2,7 | 6,7 | 1 % |
| 3 | firebase-app-compat 9.22.1 | 9,3 | – | 2 % |
| 4 | firebase-app-check-compat | 7,8 | – | 2 % |
| 5 | firebase-auth-compat | 38,1 | – | 10 % |
| 6 | **firebase-firestore-compat** | **100,7** | – | **27 %** |
| 7 | firebase-functions-compat | 3,3 | – | 1 % |
| 8 | `lib/tm_appcheck.js` | 4,1 | 10,3 | 1 % |
| 9 | `lib/tm_verkko.js` | 1,5 | 3,3 | <1 % |
| 10 | `lib/tm_lang.js` (+ kielipaketit `type=text/plain`, ei suoriteta) | 27,7 | 87,9 | 7 % |
| 11 | **`tm_pelaaja_main.js`** (pääskripti) | **127,2** | **412,4** | **34 %** |
| 12 | `tm_pelaaja_p6.js` | 4,8 | 11,9 | 1 % |
| 13 | `tm_pelaaja_vaihe2.js` (lataaja) | 2,5 | 5,4 | 1 % |
| | **Yhteensä vaihe 1** | **≈ 377** | | |

Vaihe 2 (taustalla, 54 tiedostoa): 1 439 kt raw / 442 kt gz.
Puhelinprofiili (`mittaa_sivut.js`): 1,6 Mbit/s (200 kt/s), RTT 150 ms, CPU ×4 → vaihe 1 pelkkänä siirtona ≈ 1,9 s; auth alkaa ~5,4 s → **~3,5 s on CPU:ta** (jäsennys + suoritus ×4: pääskripti 412 kt raw, SDK:t, Sentry, tm_lang) ja RTT:tä, ei kaistaa. Tämä selittää, miksi vaiheen 2 pois siirto (−0,06 MB) ja preload eivät liikuttaneet auth-alkua enempää kuin −0,2 s.

**Latauksen alku/loppu ja suoritusaika tiedosto kerrallaan** vaativat oikean stagingmittauksen (V8-kattavuus + aikajana kuorma-b:llä; tarvitsee debug-tokenin → Tero): `! STAGING_APPCHECK_DEBUG_TOKEN=<token> node scripts/kuorma/kattavuus_skriptit.js --url=https://talentmaster-staging--kuorma-b-<tunniste>.web.app --sivu=pelaaja --profiili=puhelin` sekä `scripts/kuorma/kylma_aikajana.js` samalle URL:lle. **Tätä taulukkoa ei ole mitattu aikajanana — vain koot.**

### 6.3 Arvio: M2 vs. vaiheen 1 karsinta (ARVIO, ei mittaus)
- **M2 (modulaarinen Auth/Firestore, ei gapi):** gapi-A/B (26.11., puhelin, mitattu) antoi auth-alku **−0,78 s**, interaktiivinen **−0,67 s**; mekanismi on `apis.google.com`-haku, jonka compat-Auth käynnistää mobiilissa → ei riipu vaiheen 1 koosta, joten **additiivinen B:n kanssa** (tässä B-mittauksessa gapi on edelleen mukana, koska auth on compat). Kokovoittoa CDN-ESM:llä ei oleteta. Arvio: **−0,7…−0,8 s auth-alkuun** (rajaus: doc `VAIHE0_PELAAJA_MODULAARINEN_AUTH` M2-hyväksymisehto ≥ −0,6 s).
- **Vaiheen 1 karsinta** (Sentry CDN 30 kt + `tm_sentry` 2,7 + functions-compat 3,3 + `tm_lang` 27,7 → ennen pääskriptiä pois ≈ 64 kt gz = 17 % vaiheen 1 tavuista; pääskripti 34 % ja firestore-compat 27 % jäävät): siirto ≈ −0,3 s (64 kt / 200 kt/s) + CPU ×4 niiden jäsennys/suoritus (Sentry init + tm_lang 88 kt raw) arviolta −0,2…−0,4 s → **−0,4…−0,7 s auth-alkuun**. Riskit: virheet ennen Sentryn latausta jäävät kirjautumatta (puskuri `window.onerror`), tm_lang tarvitaan PIN-näkymän tekstiin ensipiirrossa (flash of fi), functions tarvitaan PIN-kutsussa (haku ennen käyttöä).
- **Ei kumpikaan yksin riitä:** portti vaatii auth ≥ −1,5 s B:n päälle; B2 (preload pois) + M2 + karsinta antaisi arviolta −0,2 (B) −0,75 (M2) −0,5 (karsinta) ≈ **−1,4 s** — portin rajalla, ja epälineaarinen (kaista/CPU kilpailevat). Suurimmat jäljellä olevat palat ovat pääskripti (127 kt gz / 412 kt raw, 34 %) ja firestore-compat (100 kt, 27 %): jos tavoitellaan selvästi yli porttia, pääskriptin jako (kriittinen auth/PIN-polku erilleen) ja Firestoren lataus authin jälkeen (modulaarinen M2 tekee tämän mahdolliseksi) ovat isommat vivut kuin Sentry/tm_lang.
