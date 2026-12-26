# Uloskirjaus-kisa — päätösmuistio (vaihe 1) + toteutus (vaihe 2, §9)

Koodi 25.12.2026 · pohja `origin/main` 07793f0b (M2m #1392 mukana) · kaista: Tero (tietoturvapäätös) · ei muutoksia sovelluksiin.
Merkinnät: **MITATTU** = ajettu testillä (`tests/uloskirjaus_kisa_selain.test.js`, oikea SDK, stubattu backend) · **LUETTU** = luettu koodista/SDK:sta · **ARVIO** = päätelmä tai simulointi.

## 1. Mitä tapahtuu
Henkilökunnan sovellukset jakavat yhden `[DEFAULT]`-istunnon (IndexedDB `firebaseLocalStorageDb`). Kun välilehti A kirjaa ulos, välilehti B huomaa sen vain IndexedDB-pollauksesta (`setInterval` 800 ms, LUETTU `firebase-auth.js` `startPolling`). Jos B:n tokenin uusinta (`getIdToken(true)`) on kesken tai alkaa ennen kuin B on huomannut uloskirjauksen, vastaus kirjoittaa käyttäjän takaisin: `_persistUserIfCurrent(user)` kirjoittaa, kun `user === this.currentUser`, ja B:n muisti pitää käyttäjää yhä nykyisenä (LUETTU). A huomaa IndexedDB:n käyttäjän omalla pollauksellaan ja kirjautuu **takaisin sisään**.

## 2. Toistot (MITATTU)
Menetelmä: uusijan `securetoken`-vastaus pidätetään → toinen välilehti kirjaa ulos → vastaus vapautetaan. Uusijan pollaus jäädytetään ajon ajaksi (= "uloskirjaus ei ole vielä ehtinyt perille"), joten ajoitus ei ole satunnainen. Kontrolli: vastaus vapautetaan vasta, kun uusija on itse huomannut uloskirjauksen.

| Uusii tokenia | Kirjaa ulos | Istunto palasi? | Uusijan välilehti | Uloskirjannut välilehti | Uusi välilehti pääsee sisään? |
|---|---|---|---|---|---|
| Master 10.12.0 | VP/compat 9.22.1 | **KYLLÄ** | kirjautuneena | kirjautui takaisin | **KYLLÄ** (IndexedDB:ssä käyttäjä) |
| VP/compat | Master 10.12.0 | **KYLLÄ** | kirjautuneena | kirjautui takaisin | **KYLLÄ** |
| compat | compat | **KYLLÄ** | kirjautuneena | kirjautui takaisin | **KYLLÄ** |
| vanha Master 5986028d | VP/compat | **KYLLÄ** | kirjautuneena | kirjautui takaisin | **KYLLÄ** |
| VP/compat | vanha Master 5986028d | **KYLLÄ** | kirjautuneena | kirjautui takaisin | **KYLLÄ** |
| *Kontrolli:* kaikki kolme yhdistelmää, uusija huomasi uloskirjauksen ennen vastausta | | ei | ulkona | ulkona | ei |

Lisäksi: kaikissa riveissä uloskirjaus onnistui ennen vapautusta (IndexedDB ilman käyttäjää) ja peruuntui vasta vapautuksessa.

## 3. Ikkunan pituus
- **Näkyvä välilehti — MITATTU** (oikea 800 ms pollaus, 6 mittausta/SDK, vaihteleva vaihe): uloskirjauksesta huomaamiseen 60–698 ms (compat ja Master samat). Ikkuna ≤ 0,8 s.
- **Taustavälilehti — ARVIO.** Headless-Chrome ei harvenna ajastimia (`visibilityState` on aina `visible`, MITATTU), joten harvennus on simuloitu (pollausjakso 1 000 / 3 000 ms): huomaamisviive = 8–837 ms / 825–1 198 ms, rajana pollausjakso. Chromen taustaharvennus on LUETTU: ≥ 1 s, ja pitkän piilossaolon jälkeen jopa kerran minuutissa → ikkuna **jopa ~1 min**. Jäädytetty tai poistettu taustavälilehti (tabletti, iOS) herää vanhalla muistilla: ikkuna on silloin viimeistään heräämiseen asti (ARVIO).
- **Mikä tekee ikkunasta vaarallisen:** pakotettuja uusintoja on paljon ennen kirjoituksia (VP_v25 32, Excel_Tuonti 16 jne., LUETTU briefistä). Taustalla pyörivä tuonti uusii tokenin joka rivillä → osuma on todennäköinen juuri silloin, kun käyttäjä lähtee kesken tuonnin (ARVIO).

## 4. Sama välilehti — MITATTU, turvallinen
Oma kesken oleva uusinta + "Kirjaudu ulos" samassa välilehdessä: istunto ei palaa (Master ja compat). Syy: `signOut` tyhjentää `currentUser`n, jolloin `_persistUserIfCurrent` ei kirjoita (LUETTU).

## 5. Vanha vai uusi ilmiö — MITATTU: vanha
Sama toisto vanhalla Masterilla (5986028d, compat 9.22.1) antaa saman tuloksen (rivit 4–5), samoin compat↔compat (rivi 3). Ilmiö on SDK:n (sekä 9.22.1 että 10.12.0) ja jaetun IndexedDB-istunnon ominaisuus; **M2m ei aiheuttanut sitä**. M2m vain paljasti sen testissä (c).

## 6. Vaihtoehdot
**A. `tmKirjauduUlos(auth)` libissä (`tm_istunto.js`).** Odottaa oman kesken olevan uusinnan, `signOut`, kirjoittaa localStorageen merkin; muut välilehdet kuulevat `storage`-tapahtuman heti ja kutsuvat omaa `signOut`iaan (ei odota pollausta). Uloskirjannut välilehti tarkistaa ~1,5 s päästä IndexedDB:n ja toistaa tarvittaessa. Sulkee näkyvän ja aktiivisen taustavälilehden ikkunan (ei pollauksen varassa). *Aukko:* jäädytetty/poistettu välilehti ei saa `storage`-tapahtumaa.
**B. A + tarkistus avauksessa ja heräämisessä** (`pageshow`/`visibilitychange`): jos merkki on uudempi kuin tämän välilehden viimeisin sisäänkirjautuminen → `signOut`. Kattaa jäädytetyt ja poistetut välilehdet ja kylmän avauksen. **Kellovaara:** vertailu palvelimen `lastSignInTime`en vastaan on epäluotettava (laite edellä → tuore kirjautuminen tulkitaan vanhaksi → VÄÄRÄ uloskirjaus). Suositus: vertaa vain laitteen kelloon — merkki sisältää laitteen ajan, ja välilehti muistaa omalla kellollaan milloin se näki kirjautumisen (`onAuthStateChanged` null→käyttäjä; kattaa salasanan sekä Googlen popupin ja redirectin); merkki tyhjennetään samassa hookissa uuden kirjautumisen yhteydessä. Kylmässä avauksessa sama sääntö: merkki on voimassa vain, jos se on kirjoitettu ennen tämän sivulatauksen alkua EIKÄ tämä sivu ole itse kirjannut sisään sen jälkeen.
**C. Ei muutosta.** Ei suositella: ikkuna on näkyvässä välilehdessä lyhyt, mutta taustalla pitkä (ARVIO) ja seuraus on alaikäisten tietojen näkyminen seuraavalle käyttäjälle jaetulla laitteella.

## 7. Suositus: **B** (toteutus kahdessa osassa: A ensin, B-osa heti perään)
Työarvio: A ≈ 1,5 pv (lib + 10 signOut-kutsupaikkaa: Master, VP, Seura, Admin, Testaus_v9, Excel_Tuonti, Testituonti_Master, Harjoitettavuus_Lomake_v4, Valmennusapuri, Valmentajakortti + testit repo/deploy-muodossa) · B-osa ≈ 1 pv (resume/avaus-tarkistus, kellosäännön testit) · yhteensä ≈ 2,5–3 pv. Vaihe 2 muuttaa tämän testin väitteet: istunto **ei** palaa missään rivissä.

## 8. Reunaehdot ja riskit (kaikille vaihtoehdoille)
- **Ei virheellisiä uloskirjauksia:** merkki syntyy VAIN käyttäjän omasta uloskirjauksesta (ei virheestä, väärästä roolista tai tokenin vanhenemisesta; `tm_istunto.js`:n periaate). `tmKayttajaVaihtui` säilyy; uusi kirjautuminen heti uloskirjauksen jälkeen (myös eri käyttäjänä) toimii, koska merkki tyhjenee kirjautumishookissa.
- **localStorage puuttuu / heittää:** try/catch, uloskirjaus toimii kuten nyt (A:n vahvistus­tarkistus kattaa silti IndexedDB:n).
- **Merkissä** vain laitteen aika ja satunnainen tunniste (ei sähköpostia, ei uid:ta).
- **Riskit:** (1) uloskirjauskutsupaikkoja 10 → yksi puuttuva jättää reiän (vartijatesti: ei suoria `signOut()`-kutsuja HTML:ssä); (2) Master-rivikatto 11 700 (logiikka libiin); (3) `storage`-tapahtuma ei laukea kirjoittavassa välilehdessä itsessään (haluttu); (4) ei SDK:n vendor-muutoksia, Pelaaja/Vanhempi/Solo ennallaan; (5) tämä testi pitää pollauksen jäädytyksen `setInterval`-kääreellä ja olettaa SDK:n 800 ms:n jakson — SDK-nosto vaatii tarkistuksen.
- **Rajaus:** mittaus on stubattua backendia vasten; tuotannon verkkoviiveitä ei ole mitattu (ikkunan pituus riippuu uusinnan kestosta ja pollausvaiheesta).

## 9. Vaihe 2 — toteutus (PM:n kuittaus: B, tunnistussääntö `auth_time`)
Koodi 26.12.2026 · pohja `origin/main` 8854ff76 · kaista: Tero · lib `lib/tm_istunto.js`, testit `tests/uloskirjaus_kisa_selain.test.js` + `tests/uloskirjaus_vartija.test.js`.

**B-sääntö (korvaa §6:n kellosäännön).** Ei hookia `onAuthStateChanged` null→käyttäjä: juuri herännyt istunto näkyy uloskirjanneessa välilehdessä samana siirtymänä kuin uusi kirjautuminen, joten hook tyhjentäisi merkin ja reikä jäisi auki.
- Uloskirjaus (`tmKirjauduUlos(auth)`) lukee `auth_time`n paikallisesti jo olevasta ID-tokenista (ei verkkoa, ei uusintaa), kirjoittaa localStorageen `tm_uloskirjattu = { at, id }` (`at` = päättyneen istunnon `auth_time`, `id` satunnainen; ei uid:tä, sähköpostia eikä muuta henkilötietoa) ja kutsuu `signOut()`. `at` ei koskaan laske.
- Istunto on VANHA, kun sen `auth_time <= at` (`tmIstuntoVanha(user)`) → `signOut()` (`tmIstuntoTarkista`), eikä sovelluksen käsittelijää ajeta. Merkkiä ei tyhjennetä: uuden kirjautumisen `auth_time` on aina suurempi, myös toisella käyttäjällä.
- Molemmat arvot tulevat palvelimelta → laitteen kellolla ei ole väliä (testattu ±1 h). `lastSignInTime`a ei käytetä (voi päivittyä toisella laitteella).
- Vartija (`tmIstuntoVartija(auth)`): `storage`-tapahtuma (muut välilehdet heti), `pageshow` ja `visibilitychange` (jäädytetty/poistettu välilehti herää), tarkistus heti liitettäessä. Jokaisen `onAuthStateChanged`-käsittelijän ensimmäinen rivi tarkistaa istunnon ennen datahakua ja näyttämistä.
- Ei virheellisiä uloskirjauksia: virhe, puuttuva token, rikkinäinen merkki, väärä rooli, verkkovirhe ja tokenin vanheneminen → ei merkkiä, ei uloskirjausta. `localStorage` heittää → uloskirjaus kuten ennen.

**Sovellukset** (kaikki, jotka käyttävät yhteistä `[DEFAULT]`-istuntoa; lista johdetaan vartijatestissä tiedostoista):
| Sovellus | Uloskirjaus (`tmKirjauduUlos`) | Vartija + tarkistus |
|---|---|---|
| Master | `logout()` | kyllä |
| VP_v25 | `kirjauduUlos()` | kyllä |
| Seura (`seura/seura_tuonti.js`) | `kirjauduUlos()` | kyllä |
| Admin | `kirjauduUlos()` | kyllä |
| Testaus_v9, Excel_Tuonti, Testituonti_Master, Harjoitettavuus_Lomake_v4, Valmennusapuri, Valmentajakortti | omat uloskirjauskohdat | kyllä |
| `tm_videopankki_admin.html` (modulaarinen 10.12.0) | `logout()` | kyllä |
| ADAR_Pikakortti, Kehitystyopoyta, Pelihavainto_Kentta | ei uloskirjausnappia | vain vartija + tarkistus |
| `tm_auth.js` | `TmAuth.kirjauduUlos` (ei kutsujia: Admin lataa tiedoston mutta ei käytä sitä) | varapolku `signOut()` vain jos lib puuttuu |
| `TM_LiikehallintaMatrix_v2.html` | — | ei lataa Authia (vain app + app-check + firestore) → ei vartijaa |
| Pelaaja (`tm-pelaaja`), Vanhempi (`tm-vanhempi`) | nimetyt apit, oma istunto | ei muutoksia |

**Solo (Player_Home, Solo_Koti, Solo_Lupa, Solo_Profiili) — ei muutettu.** Ne käyttävät `[DEFAULT]`-appia: Player_Home kirjautuu custom tokenilla, Googlella tai sähköpostilla ja Solo_Lupa sähköpostilla/Googlella; Player_Home ja Solo_Koti kirjaavat vain ANONYYMIN käyttäjän ulos; Solo_Profiili vain lukee uid:n. Seuraus (ei korjata tässä): Solo-vanhemman istunto samassa selaimessa, jonka auth_time on ≤ henkilökunnan uloskirjauksen merkki, kirjataan ulos, jos henkilökunnan sovellus avataan; toisinpäin henkilökunnan uloskirjaus katkaisee jaetun istunnon myös Solo-välilehdestä (kuten ennenkin).

**Testit ja kesto.** Vaiheen 1 ikkunamittaukset ja vanhan Masterin (5986028d) rivit on poistettu: mittaustulokset ovat §3 ja §5, vanhan Masterin rivit ajettiin vain paikallisesti (CI:n matala kloonaus ei sisällä committia, joten ne ohittuivat siellä). Selaintesti ajetaan rinnakkain; ~70 s paikallisesti (ennen ~5 min).

**Kisataulukko ennen/jälkeen** (§2:n menetelmä, `tests/uloskirjaus_kisa_selain.test.js`; "ennen" = vaihe 1, "jälkeen" = tämä PR):
| Uusii tokenia | Kirjaa ulos | Ennen: istunto palasi? | Jälkeen: uusija / uloskirjannut / IndexedDB / uusi välilehti |
|---|---|---|---|
| Master 10.12.0 | VP/compat 9.22.1 | KYLLÄ, uusi välilehti pääsi sisään | ulkona / ulkona / tyhjä / ei pääse |
| VP/compat | Master (`logout()`) | KYLLÄ | ulkona / ulkona / tyhjä / ei pääse |
| compat | compat | KYLLÄ | ulkona / ulkona / tyhjä / ei pääse |
| laitteen kello ±1 h (compat/compat) | | – | sama tulos |
Lisäksi ajetaan: kylmä avaus (herännyt istunto, Master ja compat; 0 Firestore-kutsua), jäädytetty välilehti herää, ulos + heti uusi kirjautuminen (sama ja eri käyttäjä), tokenin vanheneminen / väärä rooli / verkkovirhe (ei merkkiä), `localStorage` heittää.
