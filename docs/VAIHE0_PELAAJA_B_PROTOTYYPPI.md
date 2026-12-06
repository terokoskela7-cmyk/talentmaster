# Vaihe 0 — Pelaaja B: kaksivaiheinen lataus (29.11.2026 prototyyppi; **2.12.2026: oletuksena tuotannossa, ks. §7**)

Tausta: `docs/VAIHE0_PELAAJA_TTI_YHTEISSUUNNITELMA.md` §4 vaihe 2, §7 (portti), §9; kattavuus `docs/VAIHE0_PELAAJA_KATTAVUUS.md` §7. Hypoteesi: Pelaajan auth alkaa vasta kun kaikki skriptit on ladattu ja ajettu (`_initFirebase` DOMContentLoadedissa, deferatut ennen sitä). Jos auth käynnistyy ilman muita kirjastoja ja kirjastot haetaan taustalla, auth-alku (5,9 s) ja interaktiivinen (~7,3 s K1:n jälkeen) paranevat.

## 1. Mitä on rakennettu (§1–§6 = prototyypin historia; opt-in `TM_PELAAJA_VAIHE2=1` on poistettu §7:ssä — nyt oletus)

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
Puhelinprofiili: 1,6 Mbit/s (200 kt/s), RTT 150 ms, CPU ×4. *(ARVIO-kappale korjattu 1.12. mittauksen jälkeen: aiempi väite "~3,5 s on CPU:ta" oli väärä — mittaus §6.4 osoittaa, että pääskriptin ajo on 16 ms ja firestore-compat 9 ms; auth-alku on KAISTASIDONNAINEN.)*

Tiedostoittainen aikajana mitattu paikallisesti → §6.4. (Staging-kattavuusajo `kattavuus_skriptit.js` tarvitaan vielä vain sitä varten, mitkä pääskriptin FUNKTIOT ajetaan ennen authia — vipu 1.)

### 6.3 Arvio: M2 vs. vaiheen 1 karsinta (ARVIO, ei mittaus)
- **M2 (modulaarinen Auth/Firestore, ei gapi):** gapi-A/B (26.11., puhelin, mitattu) antoi auth-alku **−0,78 s**, interaktiivinen **−0,67 s**; mekanismi on `apis.google.com`-haku, jonka compat-Auth käynnistää mobiilissa → ei riipu vaiheen 1 koosta, joten **additiivinen B:n kanssa** (tässä B-mittauksessa gapi on edelleen mukana, koska auth on compat). Kokovoittoa CDN-ESM:llä ei oleteta. Arvio: **−0,7…−0,8 s auth-alkuun** (rajaus: doc `VAIHE0_PELAAJA_MODULAARINEN_AUTH` M2-hyväksymisehto ≥ −0,6 s).
- **Vaiheen 1 karsinta** (Sentry CDN 30 kt + `tm_sentry` 2,7 + functions-compat 3,3 + `tm_lang` 27,7 → ennen pääskriptiä pois ≈ 64 kt gz = 17 % vaiheen 1 tavuista; pääskripti 34 % ja firestore-compat 27 % jäävät): siirto ≈ −0,3 s (64 kt / 200 kt/s) + CPU ×4 niiden jäsennys/suoritus (Sentry init + tm_lang 88 kt raw) arviolta −0,2…−0,4 s → **−0,4…−0,7 s auth-alkuun**. Riskit: virheet ennen Sentryn latausta jäävät kirjautumatta (puskuri `window.onerror`), tm_lang tarvitaan PIN-näkymän tekstiin ensipiirrossa (flash of fi), functions tarvitaan PIN-kutsussa (haku ennen käyttöä).
- **Ei kumpikaan yksin riitä:** portti vaatii auth ≥ −1,5 s B:n päälle; B2 (preload pois) + M2 + karsinta antaisi arviolta −0,2 (B) −0,75 (M2) −0,5 (karsinta) ≈ **−1,4 s** — portin rajalla, ja epälineaarinen (kaista/CPU kilpailevat). Suurimmat jäljellä olevat palat ovat pääskripti (127 kt gz / 412 kt raw, 34 %) ja firestore-compat (100 kt, 27 %): jos tavoitellaan selvästi yli porttia, pääskriptin jako (kriittinen auth/PIN-polku erilleen) ja Firestoren lataus authin jälkeen (modulaarinen M2 tekee tämän mahdolliseksi) ovat isommat vivut kuin Sentry/tm_lang.

### 6.4 MITATTU paikallisesti 1.12.2026: `kylma_aikajana.js TalentMaster_Pelaaja_v7.html 4 slow --deploy`
Ei stagingia, ei tunnusta. Deploy-muotoinen puu (versiotiiviste), gzip, Chrome 390×844, Slow 4G 1,6 Mbit/s + 150 ms, CPU ×4, kirjautumaton kylmä avaus. `init` = `firebase.initializeApp`-kutsun hetki (App Check + Auth alkavat; ≈ staging-mittarin `auth_haku`:n alku miinus ~0,3 s). 3 ajoa / haara; A = main, B2 = `TM_PELAAJA_VAIHE2=1` ilman preloadia, B(preload) = edellinen versio (kalibrointi, 2 ajoa).

| ms | A (3 ajoa) | **B2 (3 ajoa)** | B + preload (2 ajoa) |
|---|---|---|---|
| **init (auth/AppCheck alkaa)** | 5067 / 5010 / 5032 | **2500 / 2541 / 2502** | 4988 / 4997 |
| FCP | 420 / 380 / 396 | 376 / 396 / 388 | 376 / 384 |
| pääskripti ladattu → ajettu | 5024 → ajo **16–17 ms** | 2460 → ajo **15–16 ms** | 4955 |
| firestore-compat ladattu → ajo | 3202 → ajo **9–10 ms** | 2319 → ajo **8–10 ms** | 3299 |
| kaikki ei-reCAPTCHA-kirjastot ladattu | 5024 | 6264 *(vaihe 2, reCAPTCHA 354 kt kilpailee 2,7 s alkaen)* | 4955 |

**Tulos (MITATTU):** B2 aikaistaa auth-alkua **−2,5 s** (5,04 → 2,51 s), johdonmukaisesti. **B preloadilla = A** (4,99 vs 5,04 s) → paikallinen malli toistaa Teron staging-A/B:n (B−A −0,2 s): **preload oli syy.** Aiempi B ei parantunut, koska 54 hintiä veivät saman kaistan kuin kriittinen polku.

**Pääskriptin oma ajo ja firestore-compat ennen authia (MITATTU):** pääskriptin compile+evaluate **16–17 ms**, firestore-compat **9–10 ms**, auth-compat 23 ms, Sentry+tm_sentry ~15–30 ms, kaikki vaiheen 1 JS yhteensä < 100 ms. Ennen authia **kuluu aika siirtoon, ei ajoon**: A:ssa pääskripti valmistuu vasta 5,0 s:ssa, koska 73 skriptiä (1 274 kt) jakavat 200 kt/s; B2:ssa vaihe 1 (≈ 360 kt) valmistuu 2,46 s:ssa (≈ 165 kt/s todellinen läpisyöttö, RTT mukana).

**Varaukset (MITATTU-rajat):** paikallinen palvelin ilman `apis.google.com`-gapi-hakua ja ilman oikeaa auth-pyyntöä (`init` ≠ `auth_haku`); reCAPTCHA latautuu tässä (ei debug-tokenia) heti initin jälkeen ja pidentää B2:n vaiheen 2 valmistumista (6,3 s) — stagingissa debug-tokenilla ei, tuotannossa kyllä (~354 kt, A1-laiska lykkää vain ensimmäiseen backend-kutsuun). **Interaktiivinen** (kirjautunut Tänään) ei mitattu tässä; sen portti (≥ −1,0 s) on eri asia kuin auth-alku: vaiheen 2 kirjastot ovat B2:ssa valmiit vasta kun kaikki tavut on siirretty (samat tavut kuin A:ssa) ja `draw()` odottaa niitä → interaktiivinen paranee vain sen verran kuin Firestore-luku ja authin verkkokierros limittyvät kirjastojen latauksen kanssa.

### 6.5 Kaksi isointa vipua — ARVIO (ei mitattu; pohjana §6.4:n kaistamalli: aika ≈ 0,24 s + tavut / 165 kt/s)
**Vipu 1 — pääskriptin jako** (auth + PIN-näkymä omaksi pieneksi skriptiksi, loput authin jälkeen). Pääskripti on 124 kt gz = 34 % vaiheen 1:stä ja ajo vain 16 ms → hyöty on **kokonaan tavuja**. Jos kirjautumis-/PIN-polku on ~25–35 kt gz (raaka ~80–110 kt; *tarkka raja vaatii `kattavuus_skriptit.js --sivu=pelaaja`:n funktiokattavuuden*), ennen authia siirrettävä määrä pienenee ~90–100 kt → **−0,55…−0,6 s init-ajassa (B2:n päälle, 2,5 → ~1,9 s paikallisesti)**. Muu pääskripti latautuu authin kanssa rinnan → interaktiiviseen vaikutus pienempi (**arvio −0,2…−0,4 s**), koska samat tavut siirretään silti. Riskit: pääskriptin sisäiset globaalit/IIFE-sidokset (jako ei ole mekaaninen; ~412 kt raakaa yhtä scopea), `draw()`-portin laajennus, nimitörmäykset.
**Vipu 2 — Firestoren lataus vasta authin jälkeen (M2, modulaarinen SDK).** firestore-compat on 99 kt = 27 % vaiheen 1:stä, auth-compat 38 kt. Compat-Firestorea ei voi jättää pois (`firebase.firestore()` kuuluu samaan appiin; §8 A hylätty) → vaatii M2:n. Pelkkä Firestore pois ennen authia: **−0,55…−0,6 s init-ajassa** (99 kt / 165 kt/s). M2 lisää **gapi-hyödyn −0,78 s** (mitattu 26.11. puhelimella; ei toistu tässä paikallisessa ajossa) → **−1,3…−1,4 s auth-alkuun puhelimella** B2:n päälle (arvio, mukana modulaarisen Authin pienempi koko ~ −5…−10 kt ei oleteta). Interaktiiviseen Firestore-lataus pitää käynnistää heti authin alussa (rinnan securetoken-kierroksen kanssa), jolloin hyöty jää **~−0,3…−0,5 s**. Riskit: istunnon palautus (persistenssijärjestys), App Check -laiskuuden portaus, ESM-URLien SW-cache (doc §8.4).
**Yhdessä (vivut 1+2, ei täysin additiivinen, sama kaista):** init paikallisesti 2,5 → arviolta **~1,3 s** (−1,15 s B2:n päälle) + gapi −0,78 s puhelimella. **Johtopäätös:** auth-alun osalta B2 yksin on jo yli portin (−2,5 s ≥ −1,5 s paikallisesti) — Teron ajettava A/B kertoo, pitääkö se stagingissa. **Portin toinen ehto (interaktiivinen ≥ −1,0 s) on riski:** B2 ei vähennä siirrettäviä tavuja, vain järjestää ne; jos interaktiivinen ei ylity, vivut 1 ja 2 (pienempi kriittinen polku + limittäinen Firestore) ovat oikea jatko, ei Sentry/tm_lang-karsinta (−0,3…−0,5 s init, §6.3).

### 6.6 Teron A/B 1.12.2026 B2:lla (puhelin, AB/BA/AB, kylmä mediaani; B = B2 kuorma-b + `--esta-b=apis.google.com`) — MITATTU
| | A | B (B2 + gapi estetty) | B−A | per kierros |
|---|---|---|---|---|
| auth-haun alku | 5609 | 2446 | **−3163** | −3166 / −3156 / −3163 |
| 1. Firestore | 6057 | 3689 | −2368 | johdonmukainen |
| interaktiivinen | 7148 | 5929 | **−1219** | −1248 / −1149 / −955 |
| lämmin interaktiivinen | 2453 | 1993 | −460 | johdonmukainen |

Portti (auth ≥ −1,5 s JA interaktiivinen ≥ −1,0 s) **ylittyy kaikilla kierroksilla**. **Ilman gapi-estoa B2 antoi vain −0,1 s** (auth odottaa `gapi_iframes`-latausta, joka kilpailee vaiheen 2 kanssa) → **B2 ja M2 kuuluvat yhteen, kumpikaan ei yksin riitä.** §6.4:n paikallinen malli (B2 init −2,5 s) ennusti suunnan oikein; puhelimella auth-haun alku −3,2 s on suurempi, koska gapi-esto poistaa myös gapin oman latauksen ja iframen.

### 6.7 557 s vs 57 s: syy on MITTARISSA, ei sivussa — MITATTU/LUETTU 1.12.2026
- `scripts/kuorma/mittaa_sivut.js` kuuntelee CDP:n `Network.requestWillBeSent` + `loadingFinished`, mutta **ei `loadingFailed`ia**. `--esta-b=apis.google.com` keskeyttää pyynnön (`abort('blockedbyclient')`) → `Script`-pyyntö jää `valmis:false`-tilaan ikuisesti → `odottavatLataukset() > 0` → avaussilmukka ei pääty ennen 90 s aikarajaa (jokainen avaus). Sama virhetyyppi kuin `onAuthIframe`-poikkeus (kommentti: "~1098 s"). Toistettu: aborttoitu Script antaa `requestWillBeSent` → `loadingFailed` (ei `loadingFinished`iä).
- **Sivu itse ei jää odottamaan abortattua gapia** (compat Auth: ensimmäinen `onAuthStateChanged` 6–15 ms, ei gapia desktop-UA:lla; mobiili-UA:lla gapi pyydetään, abort → 15 ms). Mutta: **jos gapi-pyyntö jää roikkumaan (ei vastausta, ei aborttia), mobiili-UA:lla `onAuthStateChanged` EI lauennut 6 s:ssa lainkaan** → Pelaaja jäisi latausnäkymään (verkko joka blackholaa `apis.google.com`). Katso M2-päätösmuistio.

### 6.8 SDK omalta originilta (PR "pelaaja-sdk-oma-origin", 2.12.2026) — MITATTU paikallisesti

Muutos: `lib/tm_pelaaja_sdk.js` tuo modulaarisen SDK:n (10.12.0) tiedostoista `vendor/firebase/10.12.0/` (sisäiset tuonnit `./firebase-app.js`, yksi app-instanssi; `MANIFEST.json`-tiivisteet, `scripts/vendoroi_firebase_sdk.mjs`). SW-allowlist + Hosting `immutable`-cache (versio polussa), CSP ennallaan (`'self'`), versioportti hyväksyy vendor-polun. Pages ja Hosting palvelevat samaa tiedostoa.

A/B: `kylma_aikajana --deploy` (Slow 4G, CPU ×4), 3 vuorottelevaa kierrosta, A = B2+M2 gstatic-ESM, B = oma origin:

| kierros | A init_ms | B init_ms | A gstatic-SDK kt | B |
|---|---|---|---|---|
| 1 | 2695 | 2705 | 183 | 0 |
| 2 | **4354** | 2702 | **500** (pakkaamaton) | 0 |
| 3 | 2707 | 2695 | 183 | 0 |

Tulkinta: B on vakaa (2695–2705, hajonta ~10 ms). A on yhtä nopea, kun gstatic palvelee pakattuna, mutta kierroksella 2 gstatic palveli pakkaamattomana → +1,65 s (sama ilmiö kuin Teron 2.12. mittauksessa). Hyöty on siis **hännän poisto ja ennustettavuus**, ei mediaanin pudotus. Rajat: paikallinen palvelin antaa gzipin, ei brotlia (Hosting br säästää arviolta ~29 kt ≈ 0,18 s lisää); A:n gstatic-handshake puuttuu B:stä; Pages (gzip) vs Hosting (br) ei mitattu. Oikea vahvistus: Teron puhelin-A/B.

### 6.9 reCAPTCHA Enterprise -järjestys (PR "pelaaja-recaptcha-jarjestys", 2.12.2026) — MITATTU paikallisesti, ILMAN debug-tokenia

Havainto (A, main): kylmässä avauksessa reCAPTCHA (enterprise.js + `recaptcha__fi` 354 kt) alkaa 2,7–2,8 s eli SAMALLA hetkellä kuin vaihe 2 (54 kirjastoa, 442 kt gz) ja kestää 4,4 s (kilpailu kaistasta; yksin 1,96 s). **Juurisyy ei ollut esihaku vaan SDK:n token-refresher**: `initializeAppCheck(…, {isTokenAutoRefreshEnabled:true})` käynnistää refresherin heti → `provider.getToken` → A1:n laiska kääre lataa reCAPTCHAn (pino: `Refresher.operation → provider.getToken`). Pelkän esihaun siirto ei muuttanut mitään (A/B 1: identtiset 6450 ms).

Muutos: kaksivaiheisella sivulla (`window.tmVaihe2Lataa`) aktivointi tehdään heti §38:n mukaan (initializeApp → initializeAppCheck → Auth/Firestore/Functions) mutta `isTokenAutoRefreshEnabled:false`; `setTokenAutoRefreshEnabled(true)` + esihaku käynnistetään vaiheen 2 valmistuttua (virhe → heti, aikakatko 10 s). Oikea tarve (Auth/Firestore/Functions/PIN-kirjautuminen) kutsuu edelleen `provider.getToken`:ia → reCAPTCHA latautuu heti tarpeesta; kääre ei koskaan keksi tokenia (ENFORCE-turva). SDK ilman `setTokenAutoRefreshEnabled`ia / ei-vaiheistettu sivu → ennallaan.

| kierros | vaihe 2 valmis A → B (ms) | reCAPTCHA alkaa A → B | reCAPTCHA kesto A → B | reCAPTCHA valmis A → B |
|---|---|---|---|---|
| 1 | 6473 → 5736 | 2,77 → 5,74 s | 4,43 → 1,96 s | 7,4 → 7,9 s |
| 2 | 6465 → 5706 | 2,72 → 5,71 s | – → 1,97 s | – → 7,9 s |
| 3 | 6430 → 7369* | | | |

*B3: gstatic palveli SDK:n pakkaamattomana (init 4342 vs 2700; PR "SDK omalta originilta" poistaa tämän); vaiheen 2 kesto init:stä 3,03 s vs A:n 3,75 s → sama −0,7 s. Johtopäätös: **vaihe 2 valmistuu ~0,75 s aiemmin** (→ draw()/Tänään-näkymä); reCAPTCHA-token valmistuu ~0,5 s myöhemmin kylmässä avauksessa — vaikutus vain kylmään avaukseen ilman tokenia (PIN-näkymä, ensimmäinen backend-kutsu); lämmin avaus (voimassa oleva token) ei lataa reCAPTCHAa lainkaan kuten A1:ssä. Rajat: `login`-mittari (60 s) on tunnettu artefakti (§6.7); headless-localhost ei saa oikeaa tokenia (`recaptcha-error`, ei vaikuta latausaikoihin); puhelin-A/B jää Teron ajettavaksi.

**Ensimmäisen pyynnön token-odotus (ENFORCE-simulaatio, 2.12.2026).** Kysymys: milloin kylmässä avauksessa ilman välimuistitokenia ensimmäinen Auth-/Firestore-pyyntö saa App Check -tokenin? SDK:n Auth/Firestore/Functions-interceptor kutsuu `appCheck.getToken()`:ia ja **pyyntö ei lähde ennen kuin se valmistuu** → odottaa `provider.getToken`:ia → reCAPTCHA (enterprise.js → `recaptcha__fi` 354 kt → anchor → execute) → token-vaihto. "Token 7,4 → 7,9 s" (yllä) = reCAPTCHAn valmistumishetki navigaatiosta; A:ssa se alkoi 2,7 s ja jakoi kaistan vaiheen 2 kanssa (valmis 7,4), B:ssä alkaa vaiheen 2 jälkeen (5,7 s) ja kestää yksin 2 s (valmis 7,9). `scripts/kuorma/appcheck_odotus.js <tarve>` simuloi tarpeen (julkinen `getToken(appCheck)` = sama provider-polku; headless-localhost antaa `recaptcha-error`, jolloin SDK:n sisäinen getToken palauttaa dummy-tokenin ja pyyntö lähtee — mitataan tuo hetki) neljällä tarvehetkellä; A = sama puu + `lib/tm_appcheck.js` ennen muutosta; Slow 4G, CPU 4×, 2 kierrosta vuorotellen, gstatic-hännän poikkeamat (init 4,3 s) pois:

| tarve alkaa | A: pyyntö lähtee (token valmis) | B: pyyntö lähtee | ero |
|---|---|---|---|
| init+300 ms (palaava kirjautunut: `getIdTokenResult(true)` vaiheessa 1) | 7,93 / 7,97 s | 7,92 / 8,00 s | **±0** (oikea tarve käynnistää reCAPTCHAn heti molemmissa; odotus 4,9 s kummassakin) |
| 4,5 s (kesken vaiheen 2) | 7,95 / 7,91 s | 8,05 s | +0,1 s |
| heti kun vaihe 2 valmis (A 6,48 s / B 5,81 s) | 7,92 s | 8,38 / 8,46 s | **+0,5 s** (odotus 1,4 → 2,6 s) |
| vaihe 2 valmis + 1,5 s | 7,97 / 7,99 s (token jo valmis) | 8,39 / 8,46 s | **+0,4–0,5 s** (odotus 0 → 1,1 s) |

Tulkinta: (1) Autorefresh-lippu koskee vain SDK:n omaa taustarefresheriä + esihakua; **oikea tarve hakee tokenin heti** (reCAPTCHA alkaa tarvehetkellä: `tarve_ms` ≈ `enterprise.js`-haun alku kaikilla riveillä) → ENFORCE-turva ja palaavan käyttäjän polku ovat ennallaan. (2) Viive on todellinen mutta rajattu: se syntyy vain jos ensimmäinen backend-tarve osuu ikkunaan [vaihe 2 valmis … +2 s] eli käyttäjä toimii (PIN/PalloID-kirjautuminen) heti kun sivu on interaktiivinen; B:n reCAPTCHA-ketju (354 kt + anchor) alkaa nollasta kun A:n suurin tiedosto ladattiin jo vaiheen 2 aikana. (3) Lippua ei voi rajata tämän enempää: viive on pelkän siirron hinta, ei lipun virhe. Vaiheen 2 hakujen ja ajon välissä ei ole joutoaikaa piilottaa reCAPTCHAa (vesiputous: skripti ajetaan heti kun haku valmis, kaista kiinni 5,75 s asti) → esihaun aikaistaminen vaiheen sisään söisi vaihetta 2. Vaihtokauppa: vaihe 2 −0,7 s (draw/Tänään) vs. ensimmäinen backend-pyyntö +0,4–0,5 s kylmässä, token-vapaassa avauksessa jos käyttäjä ehtii toimia 2 s sisällä; palaavalla kirjautuneella ero 0. Lämmin avaus (voimassa oleva token) ei kosketa reCAPTCHAa.

### 6.10 K2: tm_idp + tm_piirros laiskaksi portin (`tmVaihe2Idp`) taakse (PR "pelaaja-k2-idp-laiska", 2.12.2026) — MITATTU paikallisesti

Muutos: `tm_idp.js` (§28-kypsyysvahti + tavoite/aikajana) ja `tm_piirros.js` (fascia/pelipaikka) pois vaiheesta 2 (`LAISKAT` scripts/pelaaja_vaihe2.js:ssä); `window.tmVaihe2Idp()` lataa ne vaiheen 2 jälkeen järjestyksessä idp → piirros, kerran; epäonnistuminen → `false`, ei välimuistia (uusi yritys). Kuluttajat (`_p7LataaTavoite`, `_tallennaSitoumus`, `rTestit`) varmistavat portin (`_p7IdpVarmista`); epäonnistuminen → `false`: sitoumuksen tallennus näyttää ohjetoastin (`sitoumusta_ei_juuri_nyt_saatu`) eikä tallenna paikallisesti; tavoite/piirros (taustalataus) kirjaa console.error ja yrittää uudelleen seuraavalla avauksella → nyt myös näkyvä ohjetoast uudella avaimella `pelaaja.idp_moduuli_lataus_epaonnistui` (fi "Latautuminen ei onnistunut — tarkista verkkoyhteys ja yritä uudelleen.", en lisätty; **sv tyhjänä erässä `docs/i18n/sv_kaannoserae_109_gemini.json` → PM kirjoittaa palautuksen**; avain `tests/tm_lang_sv_odotuslista.cjs`:ssä ja erä 109 `ODOTTAVAT_ERAT`-listalla kunnes palautus viety). Taustalatauksen toast näytetään kerran per sivulataus (ei joka piirrolla). Ei hiljaista paluuta tallennuspolulla. **§28 fail-closed:** `tm_koti_luvut.kypsyysEstetty` palauttaa nyt `true` kun tm_idp puuttuu (ennen `false` = ei estetty). Huom: Pelaaja-sivun oma koodi ei kutsu kypsyysvahdin kuluttajia (tm_koti_luvut/tm_fyysinen/tm_tukitavoitteet) lainkaan — fail-closed on suojaverkko tulevia kutsujia varten. Vartija `tests/pelaaja_k2_idp_laiska.test.js` (6): jokainen idp*/tmFascia*-viittaus pääskriptissä on tunnetussa portitetussa funktiossa.

A/B (3 vuorottelevaa kierrosta, A = main, B = K2): siirretty koko −17 kt gz (enc 1306 → 1289 kt); **vaihe 2 valmis 6481/6461/6456 → 6327/6321/6307 ms (−0,15 s, kaikilla kierroksilla)**. Tänään-piirto ja Polku-teksti = A:n (selaintesti: Polku odottaa porttia + uudelleenpiirto). Hinta: tavoitekortti/fasciat piirtyvät hieman myöhemmin (portti ladataan vasta vaiheen 2 jälkeen; Tänään itse tarvitsee tm_idp:n tavoite-lukuun heti ensipiirrosta → tosiasiallinen hyöty on vain polussa ennen ensipiirtoa).
### 6.11 Mittarin ajat-lisäykset ennen vipua 1 (PR "kuorma-mittari-ajat", 5.12.2026) — mittari, ei sovelluskoodia

**Miksi.** Vipu 1 (haut lupauksina heti authin jälkeen; `_kaynnistaAppUI` käyttää samoja lupauksia) hyväksyttiin suunnaksi ehdoin. Ennen toteutusta on nähtävä, MISSÄ kylmän avauksen aika nyt kuluu: kuinka kauan haut odottavat vaiheen 2 valmistumista ja milloin kalenteri-callable lähtee suhteessa niihin. Nykymittari antoi vain `auth_haku`/`firestore_ensimmainen`-ajat, ei vaiheen 2 hetkeä eikä callable-pyyntöjä.

**Mitä lisättiin** (`scripts/kuorma/mittaus_instrumentointi.js`, `mittaa_sivut.js`; vain mittari):
- `ajat.vaihe2_valmis` — `performance.now()` kun `tmVaihe2Lataa()`-lupaus täyttyy (koukku `window.tmVaihe2Lataa`-asettimessa, varalla 10 ms:n kysely `tmVaihe2Valmis()`:lle; ei muuta tuotantokoodia; sivu ilman vaihetta 2 → `null`).
- `ajat.cloudfunctions` (1. pyynnön alku→loppu) ja `ajat.callablet` (`[{n, a, l}]`, enintään 20) — Resource Timing, isäntä `cloudfunctions.net` tai `.run.app`.
- Erittelyrivin `a` (aikaisin alku) ja `l` (1. vastauksen loppu; myöhemmät snapshot-päivitykset eivät siirrä sitä). `--erittely` tulostaa jokaiselle riville `[alku <ms> v2±<ms> cf±<ms> → loppu <ms> v2±<ms>]` (v2 = vaiheen 2 valmistuminen, cf = 1. cloudfunctions-pyynnön alku) sekä yläpuolelle `ajat`-rivin.
- Testit: `tests/kuorma_mittaus_ajat.test.js` (tekstin muoto yksikkönä; selaimessa `vaihe2_valmis` ≥ vale-lataajan viive ja `a ≤ l`).

**Seuraava.** Tero ajaa yhden `mittaa_sivut.js --erittely` -ajon kuorma-b:lle (pelaaja, puhelin) tämän mergen jälkeen; tulokset kirjataan tähän (§6.11.1) ja VASTA sen jälkeen aloitetaan vipu 1. Vivun ehdot: haut käynnistetään heti authin jälkeen lupauksina ja `_kaynnistaAppUI` käyttää samoja lupauksia (ei tuplalukuja — Firestore-lukujen määrä pysyy 14:ssä, testi vahtii); UI-portti ja piirtojärjestys säilyvät; haun epäonnistuminen ennen vaihetta 2 käyttäytyy kuten nyt; kalenteri-callable lähtee samaan aikaan; `minInstances`ia ei aseteta (maksaa).

#### 6.11.1 Erittely 5.12.2026 (Tero, `mittaus_tulokset/erittely_pelaaja_kuorma-b.json`, main kuorma-b) — MITATTU

Auth valmis ~3,3 s; pelaajadokumentti 3,9→5,0 s; **vaihe 2 valmis 5,39 s (kaikki 3 kierrosta)**; 13 lukua + `haePelaajanKalenteri` + `haePelaajanKertyma` alkavat **5,39–5,42 s** eli heti vaiheen 2 jälkeen; luvut valmiit ~5,65 s (kerran 6,64 s); harjoitepankki alkaa vasta muiden jälkeen (+0,15–0,2 s, peräkkäin); TTI 5,87 / 6,35 / 6,76 s. Ryhmät (kerran luvut 1,2 s, Kertymä-callable kerran 0,85 s) selittyvät backendin vastausajoilla, EI käynnistyksellä. Johtopäätös: haut odottavat vaihetta 2 (`_kaynnistaAppUI`-portti) vaikka auth ja pelaajadokumentti ovat tiedossa 0,4–2,1 s aiemmin → vipu 1.

### 6.12 Vipu 1: datahaut lupauksina heti pelaajadokumentin jälkeen (PR "pelaaja-vipu1-haut-lupauksina", 5.12.2026) — TOTEUTETTU, A/B ajettu (§6.12.1)

**Muutos** (`TalentMaster_Pelaaja_v7.html`): `_ennakkoKaynnista()` (kutsutaan `_lataaOmaPelaaja`ssa pelaajadokumentin luvun jälkeen, ENNEN `_kaynnistaAppUI`ta — ei mitään ennen authia/pelaajadokumenttia, joten pelaajadokumentin 1 s:n kaistakilpailu ei pitene) käynnistää raakahaut lupauksina: notifikaatiot, kirjaukset (60), kehut, liput, `haePelaajanKalenteri`, `haePelaajanKertyma`, havainto-kuuntelija; harjoitepankki ketjutettuna lippu-lupaukseen. Kuluttajat (`_p7LataaNotif`, `_p7LataaKalenteri`, `_p7KertymaHTML`, `_haePerhekehu`, `_alustaOmatoimi`, `_p7LataaLiput`, `_p7LataaSeuranPankki`) ottavat SAMAN lupauksen `_ennakkoOta(nimi, tee)`:lla (kerran, poistuu rekisteristä; rekisterissä ei lupausta → hakee itse kuten ennen). Rekisterissä on vain raaka verkkohaku — tulosten käsittely (libit) tapahtuu kuluttajassa kuten ennen, eli vaiheen 2 jälkeen. Muuttumatonta: `_kaynnistaAppUI`n vaiheen 2 -portti, `draw()`-portti, piirtojärjestys.

- **Havainto-kuuntelija** (`_p6Tilaa`): snapshot-käsittelijä siirretty `_p6KasitteleSnap`iin. Jos snapshot tulee ennen vaihetta 2 (`_p6NakyyPelaajalle` tarvitsee libit), viimeisin snapshot puskuroidaan (`window._havPuskuri`); `_p6KaynnistakuuntelIja` (kutsutaan `_kaynnistaAppUI`sta) tunnistaa ennakkokuuntelijan (`window._havEnnakko`), EI tilaa uudelleen ja käsittelee puskurin. Muu kutsu (uudelleenkirjautuminen) toimii kuten ennen.
- **Harjoitepankki rinnakkain — riippuvuus:** pankki luetaan vain kun Kenttä-lippu on päällä (ennen: `rA1Kentta`). Lippu on 1 dokumentti, pankki n dokumenttia → spekulatiivinen luku lipun ollessa pois maksaisi turhia lukuja jokaiselta seuralta. Siksi pankki alkaa heti lipun vastauksesta (`liput.then`), ei piirron/vaiheen 2 jälkeen; se on silti rinnakkain kaikkien muiden hakujen kanssa. Lippusääntö (`_ennakkoKenttaLippu`) on kopio `lib/tm_liput.js`:n `tmKenttaLippu(julkiset, null)`:sta, koska lib latautuu vasta vaiheessa 2; testi vertaa libiin. Jos halutaan täysin samanaikainen pankkihaku (säästö ~1 RTT), se on seurakohtaisen lukukustannuksen vaihtokauppa → erillinen päätös.
- **Virhepolku:** hylätty lupaus kulkee kuluttajan omaan try/catchiin kuten ennen (notif/kalenteri → `[]`, kertyma → null, kehut/kirjaukset → varoitus); lupauksiin on kiinnitetty hiljainen `.catch`, ettei `unhandledrejection` laukea ennen kuin kuluttaja ottaa lupauksen.
- **Ei tuplahakuja:** lukumäärä pysyy ennallaan (2 callablea, 1 havaintokuuntelija, kukin luku kerran); testi `tests/pelaaja_vipu1_haut_lupauksina.test.js` vertaa hakujoukkoa ilman ennakkoa vs. ennakolla (täsmälleen sama) ja lähdekoodin raakahakujen määrää (mutaatio "ennakko ei kuluta lupausta" kaataa testin). Absoluuttinen "14" varmistuu A/B-ajon `--erittely`-lukumäärästä.
- **Rajaus:** vain `_kaynnistaAppUI`n käynnistyshaut. Piirtopolun omat haut (esim. `kirjaukset/<pvm>` `_paivitaTehtyNapit`, viestit, viikkokatsaukset, kausi-/kaaviodokumentit) eivät kuulu tähän — ne riippuvat DOM-tilasta/näkymästä; jos erittely osoittaa niiden olevan seuraava pullonkaula → oma vipu.

**A/B (Tero):** A = nykyinen main kuorma-b:hen (kuorma), B = PR-haara kuorma-b:hen. `mittaa_sivut.js --erittely --sivut=pelaaja --profiilit=puhelin`. Katso: lukujen alku (`[alku … v2±…]` — odotus: alku ennen v2:ta, `v2-…`), lukumäärä 14 / 2 callablea, TTI, ettei pelaajadokumentin luku (3,9→5,0 s) pidentynyt. Tulokset kirjataan §6.12.1:een; vipu 2 (vaiheen 2 keventäminen) päätetään vasta niiden jälkeen.

#### 6.12.1 A/B 5.12.2026 (Tero, `mittaus_tulokset/ab_2026-12-05T16-26-21`, A = main, B = PR #1374, kuorma-b, puhelin) — MITATTU

- **Interaktiivinen (mediaani) 5985 → 5588 ms (−0,4 s)**; kierroskohtaiset erot −0,86 / −0,19 / −0,64 s (kaikilla kierroksilla B nopeampi).
- **Lukumäärä 14 = 14** (A = B), 2 callablea molemmilla: ei tuplahakuja.
- **Callablet alkavat ~4,97 s:ssa** (A: ~5,40 s; = pelaajadokumentin valmistuminen), **vaihe 2 valmis ~5,44 s**, **TTI ≈ v2 + 0,1 s → vaihe 2 on nyt lattia** B:n nopeilla avauksilla.
- B:n hitaat avaukset (6,37 / 6,21 s): `haePelaajanKalenteri` vastasi 1,0–1,3 s:ssa ja mittarin TTI odottaa sitä (ks. §6.14: ensipiirto EI odota kalenteria; TTI-mittari odottaa kalenterivastauksen aiheuttamaa uudelleenpiirtoa).
- Johtopäätös: vipu 1 toimi ennustetusti (haut ennen v2:ta, ei lisälukuja). Seuraavat rajoitteet: (1) vaihe 2 (§6.13), (2) kalenterivastauksen jälkeinen koko näkymän uudelleenpiirto (§6.14).

### 6.13 Vipu 2: vaihe 2 kevyemmäksi — EHDOKASLISTA (EI TOTEUTETTU; PM + Tero hyväksyvät ennen koodia), 5.12.2026

**Lähtötilanne (mitattu/laskettu).** Vaihe 2 = 53 skriptiä, **1395 kt raw / 426 kt gz** (gzip -9; `scripts/pelaaja_vaihe2.js`:n `vaihe2()`-suodatin, tm_idp + tm_piirros jo K2:ssa laiskoja). Vaihe 2 valmis 5,44 s; pelaajadokumentti valmis ~5,0 s; vipu 1:n jälkeen TTI ≈ v2 + 0,1 s.

**Katto (rehellinen).** TTI ei voi mennä pelaajadokumentin valmistumisen (~5,0 s) + piirron alle. Nykyinen v2 5,44 s → suora hyöty on **enintään ~0,4 s**, jos v2 saadaan ≤ 5,0 s:iin. K2:n mittaama suhde: −17 kt gz → −0,15 s (~9 ms/kt gz; kaistamalli §6.4: 165 kt/s ≈ 6 ms/kt + jäsennys/ajo). 0,44 s vaatii siis karkeasti **50–75 kt gz** ulos vaiheesta 2. Mahdollinen lisähyöty (HYPOTEESI, ei mitattu): vaiheen 2 lataus kilpailee samasta kaistasta kuin auth + pelaajadokumentti (dokumentin luku 1 s, §6.11.1) → pienempi vaihe 2 voi lyhentää myös sitä.

**Menetelmä ja sen rajat.** Staattinen viittausanalyysi (`TalentMaster_Pelaaja_v7.html`:n ylätason funktiot, saavutettavuus `rA1`/`rA1Kentta`/`_kaynnistaAppUI`/`_lataaOmaPelaaja`/`rTabs` -lähtöjen mukaan, `draw`/`go`/`bind`/`rMina`/`rMeista`/`rValinta` ei-läpikäytävät) kirjastoittain: onko mikään Tänään-/käynnistyspolun funktio viittaa kirjaston julkisiin nimiin. Analyysi yliarvioi saavutettavuuden (onclick-merkkijonot, `_p7LataaTavoite`-ketju) ja aliarvioi kirjastojen välisen ajonaikaisen riippuvuuden → se antaa **ehdokkaat, ei totuutta**. Totuus mitataan toteutuksen 1. vaiheessa: getter-vakoilu `window.TM_*`/`tm*`-globaaleille kylmässä ensipiirrossa (Playwright, `--erittely`-ajon rinnalla) → vain mitatusti ensipiirrossa käyttämättömät portitetaan.

**Taso A — ei viittauksia Tänään-/käynnistyspolulta, ei Tänään-polun kirjaston riippuvuutta (korkea varmuus): 8 tiedostoa, 82,8 kt raw / ~29,6 kt gz**

| kirjasto | gz kt | kuluttaja |
|---|---|---|
| tm-bus.js | 6,5 | ei viittauksia pääskriptissä (varmistettava: muut sivut/ylätason koodi) |
| tm_kaavio_render.js | 5,0 | `_p7KaavioHTML/_p7KaavioPiirra` (Minä/konsepti; `draw()` kutsuu `_p7KaavioPiirra` typeof-vartioituna) |
| tm_havaintohistoria.js | 4,7 | vain tm_tekija_nimi |
| tm_kaavio_policy.js | 4,5 | kaaviovalinta |
| tm_idp_pelaaja.js | 3,8 | ei viittauksia |
| tm_kortti_rubriikit.js | 2,5 | ei viittauksia |
| tm_kaavio_konsepti.js | 1,6 | `_p7KaavioHTML` |
| tm_tekija_nimi.js | 1,1 | `_p7TekijaNimi` |

**Taso B — kuluttajat ovat Minä-/Meistä-näkymissä tai modaaleissa, mutta ketju käynnistysfunktioista (`_p7LataaTavoite`, `_fcKorttiData`, `_p7TaitoNimi`) kulkee niiden kautta → vaatii mittauksen ja `varmista()`-portin kuluttajille: 14 tiedostoa, 410,3 kt raw / ~114,6 kt gz**

| kirjasto | gz kt | huomio |
|---|---|---|
| tm_teknistaktiset.js | 37,5 | `tmTtPelaaja` (Minä/konsepti); `_p7TaitoNimi` käyttää `TM_TT_YOUTH`:ia → portti taitonimen ympärille |
| docs/testit_indeksit.js | 20,9 | `TM_TESTIT` vain Minä/tekniikka-kortit; tm_eerikkila_normit mainitsee → varmista ajonaikainen riippuvuus |
| tm_kehityskaari.js | 17,4 | Minä-kehityskaari; riippuu pelialy/alusta/ennatykset |
| tm_pelialy_yksilo.js + tm_adar_rubriikki.js | 9,7 + 2,8 | `rAdar`, `_fcKorttiData` (FIFA-kortti-overlay) |
| tm_konsepti_resolve.js + tm_tt_sv_valinta.js | 5,6 + 2,1 | konseptinimet/kaanon |
| tm_ennatykset.js + tm_alusta.js | 5,5 + 2,2 | `_ennRivit` |
| tm_idp_pelaaja_dok.js | 3,2 | `_p7LataaTavoite`/`_tallennaSitoumus` (K2:n tmVaihe2Idp-ketju) |
| tm_d3_itsearvio.js, tm_kotiharjoitteet.js, tm_taito_nimi.js, tm_merkki_nakyma.js | 2,5 / 2,1 / 1,6 / 1,5 | Minä-osiot |

**Yhteensä A + B ≈ 144 kt gz (34 % vaiheesta 2) / 493 kt raw.** Arvio ms-säästöstä (9 ms/kt gz, K2:n mittaama; 6 ms/kt kaistamalli): taso A **~0,18–0,27 s** vaiheessa 2, A+B **~0,9–1,3 s** vaiheessa 2. **Tästä TTI:hin näkyy enintään ~0,4 s** (katto yllä) — A+B ylittää kattoon tarvittavan 50–75 kt gz selvästi, joten **riittää todennäköisesti tason A + B:n suurimmat (teknistaktiset 37,5 + testit_indeksit 20,9 = 58,4 kt gz → ~0,35–0,5 s vaiheessa 2)**; kehityskaari/pelialy jatkoon vain jos mittaus osoittaa tarvetta.

**Ei portitettavissa (Tänään-polulla tai pelaajapolun ajonaikainen riippuvuus):** harjoitelogiikka_v4 (74,8 gz; `_laskeStage` jo `_kaynnistaAppUI`ssa, rA1), tm_eerikkila_normit (43,6; `raeKvartaali` rA1/rA1Kentta — vain yksi funktio, lib-jako olisi oma työ), tm-microcycles (16,7; harjoitelogiikan/viikon riippuvuus), tm_tukitavoitteet/tm_joukkuejakso/tm_taman_tueksi/tm_reitin_valinta/tm_tanaan_kentta/tm_kentta*/tm_viikon_osa/tm_viikko (Kenttä-näkymä), tm_phv_tila, tm_koti_luvut/tm_normisto/tm_tekniikka/tm_fyysinen/tm_joukkuesaanto/tm_testipaiva (**§28-kypsyysvahdin ketju — EI kosketa**), tm_kalenteri_*/tm_ilmoitus_lista/tm_harjoituskertyma* (Tänään: aikataulu, ilmoitukset, kertymä), tm_why_lauseet, tm_liput, tm_kielletyt.

**Toteutusehdotus (K2-malli, ei vielä koodia).**
1. `LAISKAT`-listaan uusi ryhmä (esim. `muu` / `mina`) → `window.tmVaihe2Mina()`: lataa vaiheen 2 jälkeen järjestyksessä, kerran; epäonnistuminen → `false`, ei välimuistia (kuten `tmVaihe2Idp`).
2. Jokainen kuluttaja varmistaa portin ennen käyttöä (`_p7MinaVarmista`): epäonnistuminen → ohjetoast (uusi i18n-avain, sv tyhjänä PM:n palautukseen — kuten K2), ei hiljaista paluuta, ei paikallista tallennusta.
3. **§28 fail-closed:** kypsyysvahdin ketjuun (`tm_koti_luvut`, `tm_normisto`, `tm_tekniikka`, `tm_fyysinen`, `tm_joukkuesaanto`, `tm_testipaiva`, `tm_idp`) ei kosketa; portin takana vain sisältö, joka ei ohita vahtia. Puuttuva portitettu kirjasto = sisältöä ei näytetä (ei "ei estetty").
4. Vartija-testi (kuten `pelaaja_k2_idp_laiska.test.js`): jokainen portitetun kirjaston globaaliviittaus pääskriptissä on tunnetussa porttifunktiossa; deploy-muotoinen testi (kirjasto EI vaiheen 2 listalla, on `LAISKAT`issa).
5. A/B: vaihe 2 valmis + TTI + pelaajadokumentin lukuaika (kaistahypoteesi).
6. Mittaus ensin: getter-vakoilu kylmällä ensipiirrolla → lista käyttämättömistä; portitetaan vain ne.

**Päätettävää (PM + Tero):** (a) mukaan vain taso A (~30 kt gz, ~0,2 s vaiheessa 2, matala riski) vai A + B:n suurimmat (teknistaktiset + testit_indeksit, ~88 kt gz yhteensä A:n kanssa)? (b) hyväksytäänkö, että Minä-välilehden ensiavaus voi viivästyä portin latauksen verran (ensimmäinen avaus; näytetään "Ladataan…")? Suositus: A + teknistaktiset + testit_indeksit, mittauksen jälkeen.

### 6.13.1 Vipu 2 — MITTAUSVAIHE (6.12.2026; ei sovelluskoodia): mitä kylmä ensipiirto oikeasti lukee

**Mittarit (tämä PR, vain `scripts/kuorma/` + testit):** (1) `--globaalit` (`mittaa_sivut.js`, `mittaus_instrumentointi.js`): accessor jokaiselle `TM_*`/`tm*`-globaalille (staattinen nimihaku `lib/`, juuri, `docs/`: `window.X =`, ylätason `var X`) ENNEN kirjastoja → `ajat.globaalit[nimi] = { n, eka, viim, asetettu, lukijat:{tiedosto:kpl} }`; erittelyrivit: lukija-tiedosto, "(itse)" = kirjaston oma `window.X = window.X || …` -alustus (ei kuluttaja). Raja: ylätason `function tmX(){}` -ilmoitus ylikirjoittaa accessorin → ei mitattavissa tällä; siksi (2) V8-kattavuus (`Profiler.startPreciseCoverage`, kutsulaskuri nollataan vaiheen 2 valmistuttua → vain latauksen JÄLKEEN ajetut funktiot skriptiä kohti) — toistaiseksi vain irrallinen ajo (alla), ei vielä `mittaa_sivut`issa. (3) KORJAUS `ajat.piirrot`: #1376:n koukku laski vain `document.body.innerHTML`, mutta `draw()` kirjoittaa `#phBody.innerHTML` → luku olisi ollut aina 0; nyt molemmat (testi `kuorma_mittaus_ajat`).

**Tulos 1 — esimerkki, EI lopullinen:** paikallinen deploy-muotoinen build (`versiotiiviste.js --kirjoita` → vaihe 2 + tm_pelaaja_main.js), demo-pelaaja (`demoKirjaudu('aleksi')`), Chrome 390 px, ei kuristusta. Demo ohittaa Firestore-haut, auth-polun ja ennakon, joten tämä on **alaraja** Tänään-polun luvuille; auth-polku (kalenteri, kertymä, liput, Kenttä) mitataan stagingilla (komento alla).

*TM_*-globaalit joita luettiin (16 kpl; lukija ≠ määrittelijä):* `TM_SENTRY`, `TM_APPCHECK_SITE_KEY`, `TM_LANG_PAKETIT`, `TM_FIRESTORE_KAARE` (pääskripti); `tmPhvTila`, `tmPhvIlmoitettuPH` (pääskripti 5×); `TM_NORMISTO` (tm_tukitavoitteet, tm_koti_luvut, tm_tekniikka); `TM_TEKNIIKKA`, `TM_FYSINEN` (harjoitelogiikka_v4); `TM_HARJOITUSKERTYMA(+_NAKYMA)`, `TM_KALENTERI_ILM`, `TM_ILMOITUS_LISTA`, `tmLibT` (pääskripti); **`TM_ADAR_NIMET` (lukija tm_kehityskaari.js, latauksessa)**. `TM_KAAVIO_RENDER` luettiin 7× mutta vain omassa alustuksessa.

*V8-kattavuus (ladonnan jälkeen ajetut funktiot):* kaikista **22 §6.13-ehdokaskirjastosta (taso A + B) 0 funktiota ajettu** sekä vaiheen 2 valmistumiseen mennessä että ensipiirron jälkeen (tm-bus.js: 12 funktiota ajettiin latauksessa, 0 jälkeen). Ajettuja Tänään-polulla: tm_phv_tila, tm_eerikkila_normit (`raeKvartaali`), harjoitelogiikka_v4, tm_why_lauseet, tm_normisto/tekniikka/fyysinen, tm_kalenteri_ilmoitus, tm_ilmoitus_lista (= ei-portitettavat, kuten §6.13 arvioi).

**Tulos 2 — ainoa löytynyt lib-lib-riippuvuus:** `tm_kehityskaari.js` lukee latauksessa `TM_ADAR_NIMET`:n (`tm_pelialy_yksilo.js`). Portitettaessa nämä kaksi kuuluvat samaan ryhmään (jo tasolla B). Muita ehdokkaiden välisiä tai ehdokkaista ei-ehdokkaisiin -lukuja ei näkynyt.

**Pelaajadokumentin luku (kaistakilpailu):** viimeisin mitattu erittely (`erittely_pelaaja_kuorma-b.json`, ennen vipu 1:tä, 3 kylmää avausta puhelinprofiililla): luku alkaa 3,90–3,94 s ja päättyy 4,96–4,97 s → **≈ 1,03 s** (pelaajadokumentti 59,6 kt JSON, `dokTavut`), samalla kun vaihe 2 (426 kt gz ≈ 2,1 s kaistaa 1,6 Mbit/s:llä) latautuu. Auth päättyy 3,25–3,28 s; luku alkaa vasta ~0,65 s myöhemmin. 6.12. A/B:ssä erittelyä ei ajettu → tuoretta lukua ei ole; mitataan seuraavassa ajossa (`--globaalit` sisältää erittelyn).

**Arvio (ennen koodia):** mittaus vahvistaa §6.13:n tason A + B kirjastojen irrotettavuuden Tänään-polulta (demossa 0 kutsua / 22 kirjastoa). Hyöty ei muutu §6.13:sta: ≈ 29,6 kt gz (A) + 114,6 kt gz (B) → vaiheessa 2 −0,18…0,27 s (A) / −0,9…1,3 s (A+B); TTI:hin ≤ ~0,4 s (katto = pelaajadokumentin valmistuminen ~5,0 s). Suositus ennallaan: A + teknistaktiset + testit_indeksit (~88 kt gz) → kaistan vapautuminen ~0,4–0,6 s kilpailevalle dokumentin lukemiselle (HYPOTEESI: dokumentin luku 1,03 s → ~0,7 s; varmistetaan A/B:llä). Ehto koodille: **auth-polun** globaalilista stagingilla (komento: `STAGING_APPCHECK_DEBUG_TOKEN=… node scripts/kuorma/mittaa_sivut.js --url=… --sivut=pelaaja --profiilit=puhelin --toistot=3 --globaalit`) — portitetaan vain nimet, joita sekä demo- että auth-ajo ei lue.

### 6.13.2 Vipu 2 — STAGING-MITTAUS 6.12.2026 (`mittaus_tulokset/globaalit_pelaaja_kuorma-b.json`, `--globaalit`, kuorma-b = main, puhelin, 3 kylmää) + portituspäätös — MITATTU, KOODIA EI VIELÄ

**Aikajana (ms navigaatiosta, 3 avausta; ensimmäinen / vaihteluväli).** Auth 2553→3291 · pelaajadokumentti (59,6 kt) alkaa 3936 (3899–3936), päättyy 4997 (4946–4997) = **1,0–1,06 s** · datahaut (notifikaatiot, kehut, kirjaukset-kokoelma, liput, havainnot) 5005→5339 (4953→5277) · harjoitepankki 5336→5571 (5236→5425 / 5236→5417) · vaihe 2 valmis 5489 (5457–5489) · `kirjaukset/<pvm>` ×3 alkaa 5502 (5470–5502), loppuu 5598 (5565–5598) · TTI 5598 / 5566 / 5573. **Vaihe 2 on yhä pelaajadokumentin jälkeen**; dokumentin luku kilpailee vaiheen 2 latauksen (426 kt gz) kanssa kaistasta.

**TTI:n häntä ei ole harjoitepankki.** Mittarin TTI = viimeisen kiireisen jakson (pitkä tehtävä > 50 ms TAI avoin Firestore-luku) loppu (`laskeInteraktiivinen`). Kaikissa 3 avauksessa TTI osuu ±1 ms:n sisään viimeisen **`kirjaukset/<pvm>`-luvun** loppuun (5598 / 5565 / 5573), ei pankin (5571 / 5425 / 5417). Nuo luvut alkavat vasta vaiheen 2 jälkeisistä piirroista (5502), joten ne ovat peräkkäin v2:n kanssa (v2 → piirto → luku ~100 ms).

**Luetut globaalit (48 / 136 nimeä; 88 ei luettu kertaakaan).** Pääskripti: `TM_SENTRY`/`tmSentryContext`, `TM_APPCHECK_*`, `TM_FIRESTORE_KAARE`, `TM_LANG_PAKETIT`, `tmPhvTila`/`tmPhvIlmoitettuPH` (5×), `TM_LIPUT`, `tmKenttaCss`, `TM_TAMAN_TUEKSI`, `TM_TANAAN_KENTTA`, `TM_KLIPPI_PERHE` (4×), `TM_VIIKKOKATSAUS`, `TM_REITIN_VALINTA`, `TM_VIIKON_OSA`, `TM_KALENTERI_TILAUS_UI` (8×), `TM_HARJOITUSKERTYMA(+_NAKYMA)`, `TM_KALENTERI_ILM`, `tmLibT` (12×), **`TM_TESTIT` (1×, 5492)**. Lib → lib: `TM_NORMISTO` (tm_tukitavoitteet, tm_koti_luvut), `TM_TUKITAVOITTEET`/`TM_JOUKKUEJAKSO`/`TM_KOTIHARJOITTEET` (tm_taman_tueksi), `TM_KENTTA_SPEC` (tm_tanaan_kentta), `TM_TT_*`/`TM_KAAVIO_*`/`TM_K_*`/`TM_KONSEPTI_API` (teknistaktiset, konsepti_resolve, kaavio_*; latauksessa 5476–5484), `TM_ADAR_NIMET` (tm_kehityskaari, latauksessa 5485–5489). Mittarin raja pysyy: ylätason `function`-ilmoitukset (esim. `tmKonseptiKaanon`, `tmAdar*`) eivät näy globaalilistassa — ne todennetaan kattavuudella (`--kattavuus`, alla).

**Löydös 1 — ryhmää T EI voi portittaa sellaisenaan.** `TM_TT_YOUTH` (7 lukua), `TM_TT_JOUKKUE` (7) ja `TM_TT_FUNDAMENTIT` (21) luetaan 5480–5508, ja **viimeiset lukuhetket 5507–5508 ovat vaiheen 2 valmistumisen (5489) jälkeen**: lukija on `tm_konsepti_resolve.js` (`_tmKKaanonLista` ← `tmKonseptiKaanon`), joka lukee kaanonin tm_teknistaktiset.js:n datasta joka kutsulla. Ajaja on pääskriptin ensipiirto: `rA1Kentta` → `K.tmTanaanOsat(jf, { kaanon: _p7KaanonFn() })` ja `TM_VIIKON_OSA.tmViikonOsaPelaajalle(…)` (rivit ~1526–1527; `TM_VIIKON_OSA` luetaan 5507, samalla hetkellä), eli **jaksofokuksellisen pelaajan Tänään-näkymä** (`_p7KaanonFn()` palauttaa `null`, jos libiä ei ole → osat piirtyisivät hiljaa ilman kaanonia = fail-open). Siksi **tm_teknistaktiset (37,5 kt gz) + tm_konsepti_resolve (5,6)** pysyvät vaiheessa 2: ne ovat Tänään-polun ajonaikaisia riippuvuuksia (vaikka globaalilista ei näytä pääskriptin lukevan niitä suoraan). `tmTtPelaaja`/`tmTtVaihe` (Minä-kortti `rMinaKonseptiFokus`) ovat samassa tiedostossa, joten niitäkään ei voi erottaa ilman lib-jakoa. Jäljelle jää kaavioryhmä: **tm_kaavio_render 5,0 + tm_kaavio_konsepti 1,6 + tm_kaavio_policy 4,5 = 11,2 kt gz** (`_p7KaavioHTML` ← `rMinaKonseptiFokus` ← rMina; `draw()` kutsuu `_p7KaavioPiirra`:a typeof-vartioituna) — vaatii silti kattavuustodistuksen.

**Löydös 2 — docs/testit_indeksit.js jää vaiheeseen 2.** Se asettaa `window.TM_TESTIT`:n (rivi 1622; `lib/tm_tki_core.js` lisää samaan nimiavaruuteen) ja pääskripti lukee sen **5492 ms:ssa** ensipiirrossa: `_kaynnistaAppUI` → `_lataaTekniikka()` → `_tekniikkaPikakentista` (`window.TM_TESTIT || {}`), lisäksi `_minaValitavoite`, `_tekKorttiData`, `_tkMitalit` ym. (20,9 kt gz ei portita).

**Löydös 3 — lib/tm_eerikkila_normit.js EI portitettavissa (43,6 kt gz, 137,8 kt raw).** (a) Ensipiirto kutsuu sitä (`raeKvartaali`: rivit 1086, 1538; V8-kattavuus demossa: 1 kutsu ajonaikana). (b) Se on §28-kypsyysvahdin ketjun ajonaikainen riippuvuus: `tm_normisto`, `tm_tekniikka`, `tm_fyysinen` hakevat sen `_lib('./tm_eerikkila_normit.js')`:llä (`normiIka`, `normSukupuoliMN`, normirajat), ja `tm_pikakentat` käyttää sitä; kirjasto sisältää myös itse `kypsyysTila`/`onNeutraaliPrePHV`-funktiot. Fail-closed-portti ei sovi: ketju ajetaan Tänään-polulla. Vaihtoehto "irrota `raeKvartaali` omaan tiedostoon" ei vähennä kuormaa, koska loput kirjastosta tarvitaan silti.

**Ryhmä P (tm_pelialy_yksilo 9,7 + tm_kehityskaari 17,4 = 27,1 kt gz) — EI TODISTETTU.** Globaalilista: `TM_ADAR_NIMET` luetaan vain latauksessa (tm_kehityskaari 5485/5489), pääskripti ei lue sitä, `TM_ADAR_PORTAAT`/`TM_KEHITYSKAARI` ei kertaakaan. Mutta tm_pelialy_yksilon funktioita (`tmAdarNorm99`, `tmAdarTaso5`, `tmAdarBand`, `tmAdarYht` …) kutsutaan **suojaamatta** `_fcKorttiData`:ssa (rivit 5851, 5870) ja `rAdar`:ssa (6733–6745), ja `_fcKorttiData` on mm. merkkien `ansainta`-funktiossa (rivi 3276) `try{…}catch→false` -kääreessä: puuttuva lib antaisi siellä hiljaa "merkkiä ei ansaittu" (fail-open). `tmKaariRenderPelaaja` (`rMinaKehityskaari`, rivi 3604) palauttaa puuttuessaan hiljaa `''`. Funktiotason todistus (ajetaanko niitä ensipiirrossa tälle pelaajalle) puuttuu → **mittaus: `--kattavuus`**.

**Piirrot (5 koko piirtoa: 2505, 5493, 5499, 5504, 5512).** Ensimmäinen (2505) on ennen vaihetta 2 (kirjautumis-/latausnäkymä). Neljä seuraavaa tulee `_kaynnistaAppUI`:sta heti v2:n jälkeen; #1376:n arvio 2 oli vm-testin luku, jossa `_lataaTekniikka` ja `_haePerhekehu` olivat tynkiä. Koodista luettu (VARMISTETAAN `piirrot_kutsut`-mittarilla, alla): (1) **`_lataaTekniikka()`** — `async`, mutta ilman `await`ia → kutsuu `draw()`ta SYNKRONISESTI `_kaynnistaAppUI`ssa ennen `go('a1')`ia (rivi ~1957; data lasketaan paikallisesti `_tekniikkaPikakentista(_pelaaja)`:sta) — turha, `go('a1')` piirtää saman datan; (2) `go('a1')`; (3) `_alustaOmatoimi` → `draw()` (streak/taso); (4) `_p7LataaLiput` → `draw()` kun Kenttä-lippu on päällä (rivi ~1308: koko näkymä vaihtuu rA1 → rA1Kentta) — tai `_haePerhekehu` → `draw()` jos tuore kehu. Kalenteri/ilmoitukset/kertymä eivät piirrä (säiliöpäivitys #1376). Yhdistys: (1) poistetaan (ei vaikutusta lopputilaan; −1 piirto, −1 `kirjaukset/<pvm>`-luku, koska luku on draw():n lopussa); (4) häviää kokonaan jos lippu tiedetään ennen ensipiirtoa (alla (a)); (3) → paikallinen päivitys (backlog). Tavoite 4 → 1–2 piirtoa.

**Harjoitepankki ja TTI:n häntä (arvio, ei koodia).** (a) *Lippu luetaan heti pelaajadokumentin kanssa rinnakkain:* `liput/julkiset` tarvitsee vain `seuraId`:n (`_lataaOmaPelaaja(db, seuraId, pelaajaId)` -argumentti, tiedossa ENNEN dokumentin lukua); jos sekä liput että pankki (ketjutettuna lippuun) käynnistetään samassa kohdassa kuin dokumentti (~3,94 s), ne päättyvät noin 4,3–4,6 s eli ennen dokumenttia (4,97 s). Hyödyt: pankki pois hännästä (5,34→5,57 s), **ensipiirto on heti Kenttä-näkymä** (nyt rA1 → rA1Kentta -vaihto = yksi koko piirto + ulkoasun vilahdus), lukujen määrä ennallaan (sama lukema aikaisemmin; lippuvirheen/puuttuvan dokumentin tapauksessa +1–2 turhaa lukua). Riski: sääntö — `liput/julkiset`-luku ennen pelaajadokumenttia (oletettavasti sama token-ehto; firestore.rules ei repossa → vahvistettava staging-ajolla). (b) *Pankki ei estä interaktiivisuutta, Kenttä-osio täydennetään säiliöön:* pankki on tällä seuralla tyhjä (ei piirtoa 5571 jälkeen), joten (b) säästäisi piirron vasta seuralla, jolla pankissa on hyväksyttyjä harjoitteita; TTI-mittarissa se ei näy lainkaan (avoin luku lasketaan kiireiseksi, kunnes se päättyy), vaikka käyttäjälle UI ei estyisi. **Suositus: (a)**; (b) jälkeenpäin säiliöpäivityksenä. Realistinen TTI-hyöty: häntä on ketju v2 → piirto → `kirjaukset/<pvm>` (~100 ms) → vasta sen jälkeen pankki. Ilman `kirjaukset/<pvm>`-luvun siirtoa ennakkohakuun (`_ennakkoKaynnista`: päivän dokumentti ID tiedossa) (a) ei siirrä TTI:tä (run 0: 5598 = kirjaukset, pankki 5571). Molemmat yhdessä: TTI ≈ max(v2 + piirto ≈ 5,50 / 5,47 / 5,47, pankki) → **−0,03 / −0,10 / −0,10 s**; (a) lisäksi poistaa run 0:n pankkihännän (5571 → ~5,50). Tämä on vaiheen 2 keventämisen **lattia**: kun v2 < ~5,3 s, hännän määräävät datahaut (5,0→5,34) eikä lisäkevennys näy TTI:ssä, ellei dokumentin luku itse nopeudu (HYPOTEESI: pienempi v2 → luku ~1,0 → ~0,7 s → koko ketju siirtyy aikaisemmaksi).

**Johtopäätös portituksesta (PM/Tero päättävät):** Mittaus kumoaa osan §6.13:n ja 6.12. briefin oletuksista: T-ryhmästä (teknistaktiset + konsepti_resolve, 43,1 kt gz) ei voi portittaa; testit_indeksit ja eerikkila_normit jäävät; todistettavasti portitettavaa on vain kaavio-kolmikko (11,2 kt gz ≈ 0,1 s vaiheessa 2) ja mahdollisesti ryhmä P (27,1 kt gz ≈ 0,25 s) kattavuusajon jälkeen — yhteensä enintään **38,3 kt gz** (vs. suositeltu ~88). TTI-hyöty ≈ 0 (v2 5,46–5,49 → ~5,3 s; häntä on `kirjaukset/<pvm>` + pankki). Siksi **portitusta ei toteutettu**; ensin piirto-/lukuhäntä (`_lataaTekniikka`:n turha `draw()`, päivän dokumentin ennakkohaku, liput+pankki rinnakkain dokumentin kanssa) ja kattavuusajo.

**PÄÄTÖS 6.12.2026 (Tero): vipu 2 JÄTETÄÄN — ei portitusta, ei kattavuusajoa.** Peruste: ensipiirto käyttää suurimpia portitusehdokkaita, joten ne pysyvät vaiheessa 2: **tm_teknistaktiset.js (37,5 kt gz; kaanon-data → `tmKonseptiKaanon`, Tänään-osat)**, **docs/testit_indeksit.js (20,9; `TM_TESTIT`, `_lataaTekniikka`)**, **tm_konsepti_resolve.js (5,6; `tmKonseptiKaanon`)** ja **lib/tm_eerikkila_normit.js (43,6; `raeKvartaali` + §28-ketju)**. Jäljelle jäävät vain kaavio-kolmikko (11,2) ja todistamaton ryhmä P (27,1) — ei kannata. Mittarit (`piirrot_kutsut`, `--kattavuus`) jäävät työkaluiksi. Jatko: piirto-/lukuhäntä (oma PR, ks. backlog/§6.14).

**Mittarit tässä PR:ssä:** `ajat.piirrot_kutsut` (kunkin #phBody-piirron kutsupino, `--erittely`; demossa: `draw ← window.draw ← _p7SailioPaivita ← _p7LataaKalenteri ← _kaynnistaAppUI` = demon synkroninen kalenteri → säiliö puuttuu → varapiirto, vain demo) ja `--kattavuus` (V8 `Profiler.takePreciseCoverage`, kumulatiivinen: ajetut nimetyt funktiot skriptiä kohti; latauksessa nimettyjä kutsuja vain tm-bus.js ~12 ja tm_koti_luvut.js ~2). Seuraava staging-ajo (Tero): `STAGING_APPCHECK_DEBUG_TOKEN=… node scripts/kuorma/mittaa_sivut.js --url=https://talentmaster-staging--kuorma-b-chay448i.web.app --sivut=pelaaja --profiilit=puhelin --toistot=3 --globaalit --kattavuus` → `piirrot_kutsut` (kuka piirsi) + kattavuus (ajetaanko kaavio_*, pelialy_yksilo, kehityskaari ensipiirrossa).

### 6.14 Kalenteri ja ensipiirto — SELVITYS (luettu koodista, ei mitattu; ei koodia vielä), 5.12.2026

**Odottaako Tänään-näkymä kalenteria ennen piirtoa? EI.** `_p7AikatauluHTML()` palauttaa `window._p7Kalenteri === null` -tilassa paikanpitäjän `T('ladataan_aikataulua')` ("Ladataan aikataulua…", pieni harmaa teksti) ja kertymä-kortti (`_p7KertymaHTML`) ja ilmoitus-osio (`_p7NotifHTML`) palauttavat `''` kunnes data on. Ensipiirto ei siis blokkaa kalenterin callablea; piirto on portitettu vain vaiheeseen 2 (`draw()`/`_kaynnistaAppUI`-portti) ja kieleen.

**Miksi kalenterin hitaus silti näkyy mittarissa.** Kun vastaus tulee, koodi piirtää KOKO näkymän uudelleen (`body.innerHTML = …`): `_p7LataaKalenteri` → `_rerender()` → `draw()` **ja** `_kaynnistaAppUI`:n `.then(draw)` = **2 koko piirtoa per kalenterivastaus**; sama notif (`draw()` + `.then(draw)` = 2) ja kertymä (`.then(draw)` = 1). Startissa siis jopa **5 koko piirtoa** vastausten saapuessa eri aikoihin. Jokainen on rA1Kentta/rA1:n täysi rakennus + `bind()` + `_paivitaTehtyNapit` (+ `kirjaukset/<pvm>`-luku) → CPU-aktiivisuus siirtää TTI-mittarin "rauhoittunut"-hetkeä vastauksen mukana (B:n hitaat avaukset 6,2–6,4 s: ARVIO — kalenterivastaus 1,0–1,3 s + sen laukaisemat piirrot; piirtojen osuutta ei ole vielä mitattu). Lisäksi ilmoitus-rivit riippuvat kalenterista (`tmIlmoitusRivi(n, _p7Kalenteri, …)` piilottaa päättyneen tapahtuman muistutuksen) → ilmoitus voi vilahtaa ennen kalenteria ja kadota sen jälkeen.

**Mitä käyttäjä näkee nyt kalenterin latautuessa:** Tänään-näkymä on kokonaan piirretty heti v2:n jälkeen; aikataulu-osion kohdalla "Ladataan aikataulua…". Kertymä-kortti ja ilmoitus-osio puuttuvat kokonaan (ei paikanvarausta) → kun ne tulevat, sisältö alapuolella **hyppää alaspäin** (asettelun siirtymä) ja koko ruutu rakennetaan uudelleen (vieritys/fokus/animaatiot nollautuvat; vastausten välillä 1–3 ylimääräistä uudelleenpiirtoa).

**Ehdotus (omaan PR:ään, EI vielä koodattu):** PAIKALLINEN päivitys K1c/3-periaatteella (kuten `_p7NotifKuittaa`: rivi poistuu paikallaan, ei `draw()`):
1. Aikataulu-, kertymä- ja ilmoitus-osiot saavat vakaat säiliöt (`<div id="p7Aik">` / `p7Kert` / `p7Ilm`), joiden sisältö renderöidään samoilla funktioilla.
2. Vastauksen saapuessa: jos näkymä on Tänään (`_sc==='main'`, `_tab` ≠ mina/meista) ja säiliö on DOMissa → vaihdetaan vain säiliön `innerHTML` (+ vain osion tarvitsemat kuuntelijat; inline-`onclick`-osiot eivät tarvitse `bind()`ia) — EI `draw()`. Muuten (säiliötä ei ole / eri näkymä) → vanha `draw()`-polku (= ennallaan, turvallinen).
3. Poistetaan tuplapiirto (`_rerender` + `.then(draw)` → yksi paikallinen päivitys).
4. Ilmoitusosio päivitetään samassa vaiheessa kalenterin kanssa (riippuvuus), ettei vilahdusta synny.
5. Paikanvaraus: kertymä-kortille ja ilmoituksille ei lisätä uutta paikanvarausta ennen kuin Tero/PM päättää (se muuttaisi ensipiirron ulkoasua; ilman sitä asettelun siirtymä jää — mutta tapahtuu ilman koko ruudun uudelleenpiirtoa).
6. Testit: (a) kalenterivastaus ei kutsu `draw()`:ta Tänään-näkymässä (laskuri), (b) säiliön sisältö = sama kuin täysi piirto, (c) näkymä vaihtunut vastausta odottaessa → `draw()`-fallback, (d) virhepolku (hylätty callable → `[]`/muistista) ennallaan, (e) `K1c/3`-periaate: `_p7NotifKuittaa`-testit ennallaan.
7. Mittaus: A/B `--erittely` + uusi laskuri `ajat.piirrot` (kuinka monta `draw()`-kutsua / `body.innerHTML`-asetusta ennen TTI:tä).

**Odotus:** ensipiirto ei muutu (se ei odota kalenteria); TTI-mittari ei enää seuraa kalenterivastauksen hintaa (−0,5…0,8 s hitailla avauksilla) ja käyttäjälle kalenterin saapuminen ei enää pyyhi koko ruutua. **Päätettävää:** onko kertymä-/ilmoitus-osioiden asettelun siirtymälle tehtävä jotain (paikanvaraus/skeleton) vai riittääkö paikallinen päivitys.

### 6.14.1 #1376 A/B 6.12.2026 + kirjaushakujen selvitys — MITATTU (A/B) + AJETTU vm-testillä

**A/B** (`mittaus_tulokset/ab_2026-12-06T11-37-40`; A = main kuorma, B = #1376 kuorma-b; puhelin, 3 kierrosta × 3 toistoa, kylmä):

| | A | B |
|---|---|---|
| Interaktiivinen (mediaani) | 5571 ms | 5586 ms (ei muutosta) |
| Interaktiivinen, hitain / vaihteluväli | 6975 ms · 5533–6975 | 5929 ms · 5536–5929 |
| Luvut / avaus | 14 (kierroksen 1 ensimmäinen 12) | 10 (kaikilla kierroksilla) |
| `kirjaukset` | 8 (6) | 4 |
| pelaajat / notifikaatiot / kehut / liput / havainnot / harjoitepankki | 1 / 1 / 1 / 1 / 1 / 1 | samat |

Mediaani ei liikkunut, koska 6 yhdeksästä A-avauksesta oli nopeita (kalenterivastaus valmis ennen rauhoittumista). Kahdessa hitaassa A-avauksessa interaktiivinen seurasi kalenterin callablen loppua (6975 ≈ callable 6874; 6139 ≈ 6051), B:ssä ei samalla tavalla (hitain 5929, callable 5707): hännän lyheneminen on suuntaa-antava (n = 9), ei todiste. §6.14:n odotus "−0,5…0,8 s hitailla avauksilla" toteutui siis vain hännässä, ei mediaanissa. A/B-ajossa ei ollut `ajat.piirrot`-lukua (ajon mittaus-skripti ei sisältänyt #1376:n mittarilisäystä) → piirtomäärät ovat tässä vain testistä (alla), ei mitattu selaimesta; seuraavissa ajoissa luku tulee mukaan.

**Mitkä `kirjaukset`-haut jäivät pois:** vain `kirjaukset/<tämä päivä>` (doc-luku), ja se tehdään yhdessä paikassa: `_paivitaTehtyNapit()` (`draw()`in viimeinen rivi, "✓ Tehty jo" -napit). Jokainen koko `draw()` luki saman päivän dokumentin uudelleen, koska `body.innerHTML` nollaa napit. A:n ylimääräiset haut olivat siis saman päivän tuplahakuja ylimääräisiltä piirroilta (kalenteri 2, ilmoitukset 2, kertymä 1; B poistaa ne). Mitään toista päivää ei haettu A:ssakaan. Kyselyhaku `kirjaukset.orderBy(paivitetty).limit(60)` (putki + kompleksisuustaso, `_alustaOmatoimi` / ennakko) on 1 kysely molemmissa. Muut kokoelmat eivät kuulu piirtopolkuun → samat.

**Jääkö jokin päivä/näkymä hakematta? Ei.**
- Tänään: kaikki piirrot ovat täysiä `draw()`-piirtoja (ensipiirto, omatoimi) → luku joka piirrolla; napit palautuvat "Tehty jo" -tilaan. Säiliöpäivitys ei koske nappeja.
- Putki / kompleksisuus: hakee `_alustaOmatoimi` kyselyllä (ei piirtoriippuvainen); `_lataaCStreak` päivittyy kirjauksen jälkeen (setTimeout), ei piirrosta.
- Viikkopalkki: `laskePalloliittoViikot` (52 vk, yksi kysely) ei ole piirtopolulla (kutsutaan ulkoa, `window`-vienti) → ei muutosta.
- Polku (`mina`) ja Näyttö (`meista`): eivät sisällä päiväkirjausnappeja, joten `_paivitaTehtyNapit` ei lue mitään (ennenkin 0). Säiliöpäivitys ei vaikuta niihin: kalenterivastaus kun `_tab` ≠ tanaan → säiliöt puuttuvat DOMista → `_p7SailioPaivita` tekee täsmälleen yhden koko `draw()`-varapolun (testattu), joten data ei jää näyttämättä.
- Välilehden vaihto Tänään → Meistä → Tänään: paluu piirtää säiliöt suoraan jo ladatusta muistista (`window._p7Kalenteri/_p7Notif/_p7Kertyma`, ei uutta callablea), ja `kirjaukset/<pvm>` luetaan uudelleen (1 luku per paluu; ennallaan).

**Jäännös (ei ratkaistu tässä):** B:n ensipiirto tekee yhä 2 koko piirtoa (`go('a1')` + `_alustaOmatoimi`n `draw()`), joten tämän päivän doc luetaan 2 kertaa, ei kerran (A: 6 kertaa). Kerran-haku vaatisi `_paivitaTehtyNapit`in tuloksen välimuistin (kirjausten jälkeen mitätöitävä) tai `_alustaOmatoimi`n piirron muuttamista paikalliseksi — oma pieni vipu, ei tässä PR:ssä.

**KORJAUS 6.12.2026 (§6.13.2 staging-mittaus):** yllä oleva "2 kertaa / 2 piirtoa" oli vm-testin luku, jossa `_lataaTekniikka()` ja `_haePerhekehu()` olivat tynkiä. Todellinen B stagingilla: `kirjaukset/<pvm>` luetaan **3 kertaa** (`pelaajat/*/kirjaukset/* n=3`, 3/3 avausta) ja koko piirtoja on **4 vaiheen 2 jälkeen** (+1 ennen sitä). Kolmas luku = `_lataaTekniikka()`:n `draw()` (ks. §6.13.2). Backlog: `docs/BACKLOG_PELAAJA_ENSIPIIRTO.md`.

**Testi** `tests/pelaaja_ensipiirto_kirjaushaut.test.js` (vm; oikeat `draw`/`_paivitaTehtyNapit`/lataajat/`_alustaOmatoimi`/`_kaynnistaAppUI`, Firestore = laskuri): (1) B:n ensipiirron jälkeen säiliöt täynnä ja Tehty jo -tila palautunut; (2) ainoa päiväkohtainen haku on tämä päivä, ja hakujen määrä = piirtojen määrä (ei piirtoa ilman hakua, ei hakua ilman piirtoa); (3) enintään 2 koko piirtoa; (4) välilehden vaihto; (5) lopputila = uusi täysi `draw()`; (6) **A vs B** (A = `git show origin/main`, ohitetaan kun main ei enää sisällä vanhaa tuplapiirtoa): lopullinen näkymä (kääreettä) identtinen, samat päivähaut, pois jääneet haut = pois jääneet piirrot. Ajossa: koko piirrot **6 → 2**, `kirjaukset/<pvm>`-haut **6 → 2** (A/B-mittauksen ero 8 → 4 = −4, sama).

**Mittari:** `ajat.piirrot` (body.innerHTML-asetusten aikaleimat) on mukana #1376:ssa (`mittaus_instrumentointi.js`, `mittaa_sivut.js` erittelyrivi "koko näkymän piirrot"), jotta piirtomäärät näkyvät seuraavissa A/B-ajoissa.

**Paikanvaraus — AVOIN DESIGN-KOHTA (§6.14, ei tässä PR:ssä):** kertymä-kortti ja ilmoitus-osio puuttuvat ensipiirrosta ja ilmestyvät vastauksen jälkeen → sisältö alapuolella hyppää alas (asettelun siirtymä). Säiliöpäivitys poistaa koko ruudun uudelleenpiirron mutta ei siirtymää. Päätettävää (Tero/PM): paikanvaraus/skeleton vai riittääkö paikallinen päivitys.

### 6.15 LOPPUYHTEENVETO — Pelaajan nopeutus pysäytetään tähän (Tero 6.12.2026)

**Lopputulos (puhelin, Slow 4G + CPU ×4, staging, #1379:n jälkeen, Teron ajo 6.12.):** kylmä avaus **5,6 s**, **9 Firestore-lukua**, **3 koko piirtoa** (mittari `ajat.piirrot`, §6.11/§6.14). Lähtötaso ennen vipuja ~7,5 s / 12 lukua (sivut.json 25.11.). **Lattia on vaihe 2** (53 skriptiä, 426 kt gz; §6.13.2): tm_teknistaktiset, testit_indeksit, tm_konsepti_resolve ja tm_eerikkila_normit ovat ensipiirron ajonaikaisia riippuvuuksia, joten vaihetta 2 ei voi enää keventää ilman lib-jakoa; auth-alku, datahaut ja piirrot on jo viety lattiaan (vipu 1 lupaukset, #1376 säiliöpäivitys, #1379 lippu/kirjaus ennakkoon).

**Mitä tehtiin (PR:t):** B2 kaksivaiheinen lataus + M2 modulaarinen SDK omalta originilta (gapi pois; §6.6–§6.8) · reCAPTCHA-järjestys (§6.9) · K2 tm_idp/tm_piirros laiskoiksi (§6.10) · vipu 1 datahaut lupauksina (§6.12) · #1376 kalenteri/kertymä/ilmoitukset säiliöpäivityksenä · #1378 mittarit (`--globaalit`, `--kattavuus`, `piirrot_kutsut`) · #1379 lippu+pankki rinnakkain dokumentin kanssa, päivän kirjaus ennakkoon, `_lataaTekniikka` ei piirrä. **Hylätty mittauksella:** vipu 2 (portitus; §6.13.2).

**Backlogiin (ei nyt; `docs/BACKLOG_PELAAJA_ENSIPIIRTO.md`):** (1) Eerikkilä-normien jako (`raeKvartaali` omaan pieneen tiedostoon → loput 43,6 kt gz pois Tänään-polulta; vaatii §28-ketjun tarkistuksen), (2) taktiikkadatan jako (tm_teknistaktiset 37,5 kt gz: kaanon-data vs. Minä-kortin cue-kerros → Tänään tarvitsee vain konseptihaun), (3) Tänään-piirto ennen vaihetta 2 (kevyt ensipiirto ilman kirjastoja → TTI ei olisi sidottu vaiheen 2 loppuun).

## 7. Tuotantoon (2.12.2026) — vaiheistus oletukseksi `versiotiiviste.js`:ssä

**Päätös:** A/B (§6.6) ylitti portin kaikilla kierroksilla (auth −3,2 s, interaktiivinen −1,2 s; gapi estettynä) → B2 on oletus. Sen ehdoton edellytys on M2 (§6.6: ilman gapi-estoa B2 antoi vain −0,1 s); M2 on tuotannossa (#1361), joten B2 ei enää tarvitse lippua.

**Muutokset (oma PR, kaista: Tero):**
- `scripts/versiotiiviste.js`: `scripts/pelaaja_vaihe2.js`-muunnos ajetaan oletuksena Pelaajan sivulle. `TM_PELAAJA_VAIHE2=0` ohittaa sen **vain diagnostiikkaan** (A-muoto vertailuun/testeihin); tuotannon workflowt eivät aseta sitä. `deploy-pages.yml`/`deploy-hosting.yml` ajavat saman komennon kuin ennen.
- **Ei preloadia (B2):** vaiheen 2 tiedostoille ei `<link rel=preload|modulepreload>`-hintejä eikä dynaamista preloadia lataajassa (testi vartioi).
- **M2:n jälkeinen löydös: `lib/tm_firestore_kaare.js` kuuluu vaiheeseen 1.** Se on `lib/*.js`, joten prototyypin sääntö ("kaikki muu lib/ → vaihe 2") olisi siirtänyt sen vaiheeseen 2 → `_initFirebase` (DOMContentLoaded) ei olisi löytänyt `TM_FIRESTORE_KAARE`a. `VAIHE1_LIB` = appcheck, **firestore_kaare**, verkko, lang. Vaihe 1 (järjestyksessä): Sentry, `tm_sentry`, `tm_appcheck`, `tm_firestore_kaare`, **`<script type="module" lib/tm_pelaaja_sdk.js>`**, `tm_verkko`, `tm_lang`, pääskripti, P6, vaiheen 2 lataaja.
- **`type=module`-SDK toimii vaiheistuksen kanssa:** muunnos koskee vain `<script src … defer>` -tageja; module-tagi jää koskemattomaksi ja suoritetaan dokumenttijärjestyksessä (deferred) ennen pääskriptiä → `window.__tmFbSdk` + `__tmFsKaareAlustettu` ovat valmiina ennen `_initFirebase`a, vaikka vaihe 2 on kesken (testattu viiveellä 1 500 ms oikealla gstatic-ESM:llä: `{fbSdk:'object', kaare:'object', alustettu:true, v2valmis:false}`). Lataaja ei koske SDK:hon eikä lisää moduuleja (yksi `type=module` koko sivulla). Savutestin kirjoitusvartija (#1363/#1364) näkee kääreen `alustus`-tapahtuman vaiheessa 1.
- **SW:** `sw_pelaaja.js` allowlist `tm_pelaaja_(main|p6|vaihe2)`. **Offline-avaus testattu oikealla service workerilla** (`tests/pelaaja_vaihe2_selain.test.js`): 1. avaus → SW aktiivinen → uudelleenlataus täyttää cachen (vaihe 2:n 54 tiedostoa, SDK-moduuli, kääre, gstatic-ESM) → palvelin kiinni + ulkoiset aborttiin → avaus: PIN-näkymä, vaihe 2 valmis ilman lataus-virheitä, `_fbApp 'tm-pelaaja'`, ei sivuvirheitä. SW-cachenimi muuttuu vaiheistuksen mukana (shell sisältää uuden `?v`), joten vanha cache siivoutuu activatessa.
- **§2:n löydökset testeinä** (`tests/pelaaja_vaihe2_selain.test.js`, lisätty `.github/chrome_testit.txt`:iin): 1 `_kaynnistaAppUI`-portti (demoKirjaudu kesken vaiheen 2), 2 `_laskeStage`-nimitörmäys (lista täsmälleen `['_laskeStage']`; uusi törmäys kaataa testin; ajonaikaisesti pääskriptin versio = A:n), 3 PIN-näkymän uudelleenpiirto (lopputeksti = A), 4 `load`-viive (`load` ≥ vaihe 2 valmis, auth ennen sitä), 5 ei preloadia, 6 kypsyysvahti aktiivinen ensimmäisessä piirrossa.
- Staattiset testit päivitetty: `pelaaja_deploy_muoto_selain` (vaihe 1 + lataaja viimeisinä), `versiotiiviste` (testipuu kopioi `pelaaja_vaihe2.js`:n).

**Ei muutu:** mitään tuotantokirjoitusta, Firestore-sääntöjä tai funktioita ei kosketa. `tm-demo.js` ladataan vain `?demo`/`tm-demo-panel`-lipulla (kuten §1).

**Tunnettu rajaus:** `load`-pohjaiset mittarit eivät ole vertailukelpoisia A:han (§2.4). K2 (`tm_idp`/`tm_piirros` laiskaksi `varmista()`-portin taakse, §28 fail-closed) on erillinen PR: nyt kaikki vaihe 2 on ajettu ennen ensimmäistä Tänään-/Polku-piirtoa, joten kypsyysvahti on aktiivinen.

**Teron ajo PR:n jälkeen:** A/B ilman gapi-estoa (M2:ssa gapia ei ladata): A = `origin/main` ennen tätä PR:ää (deploy-staging, kanava `kuorma`), B = tämän PR:n haara (kanava `kuorma-b`). Huom: prototyypin `pelaaja_vaihe2`-valinta `deploy-staging.yml`:ssä (§1) ei ole mainissa eikä sitä enää tarvita — vaiheistus on oletus.
