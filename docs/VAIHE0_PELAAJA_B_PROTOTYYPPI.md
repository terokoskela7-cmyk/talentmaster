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
