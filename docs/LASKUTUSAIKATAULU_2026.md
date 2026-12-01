# Laskutusaikataulu — TalentMaster™ (SJK + Sibbo)

> **Sibbo-Vargarna: allekirjoitettu sopimus voimassa 2.11.2026 alkaen** (`docs/SOPIMUS_SIBBO_2026.md`). Hinnoittelu: `docs/HINNOITTELU_LASKUTUS.md`.
> Kaikki hinnat **alv 0 %** (TalentMasterID Oy ei arvonlisäverovelvollinen, ks. §5). **EI kirjanpidollinen neuvonta.**

## 1. Aikajana (Sibbo)

| Vaihe | Aika | Laskutus |
|---|---|---|
| Käyttöönotto (koulutus + datan tuonti + suostumukset) | – **1.11.2026** | **maksuton** |
| Lokakuu 2026 | 10/2026 | **ei laskutettu** |
| Sopimus voimaan, maksullinen käyttö alkaa | **2.11.2026** | ensimmäinen laskutuskausi **11/2026** |
| Jatkuva | 2.11.2026 → | kuukausittain |

- **Ensimmäinen lasku: marraskuu 2026** (lähetetään 12/2026). Laskutetaan marraskuun seuralisenssi + marraskuun maksulliset pelaajat (kuun lopun tilanne).
- **Laskutusrytmi:** kuukausittain. **Maksuehto:** 14 pv netto. **Viivästyskorko:** korkolain mukaan.
- **Laskutushetki:** kuukauden lopun jälkeen, kun pelaajamäärä on lukittu (ajastettu snapshot kuun 1. pv klo 6, ks. §4).
- SJK:n aikataulu (§2) on erillinen ja ennallaan.

## 2. Seurakohtaiset hinnat (alv 0 %)

Molemmat seurat liittyvät **perustajaseuroina** (lukittu perustajahinta, 24 kk sitoumus, täysi moduulipääsy + mahdollisuus brändättyyn hallintanäkymään — ks. sopimusten kohta 6):

| Seura | Taso | Seuralisenssi/kk (perustaja, lukittu) | Pelaajamaksu/kk | Sisältyy |
|---|---|---|---|---|
| **Sibbo-Vargarna** | 1 · Kehitys | **80 €** | **1 € / maksullinen pelaaja, katto 25 € / joukkue** (alle 10 v maksutta) | koulutus + seuranta 2×/v + täysi moduulipääsy |
| **SJK** | 2 · Akatemia | **70 €** | **5 € / aktiivipelaaja** | koulutus + seuranta 2×/v + kasvumittaus-ohjeistus + täysi moduulipääsy |

> Sibbon hinta on lukittu 24 kk:n sitoumusajaksi voimaantulosta 2.11.2026. SJK:n Taso 2:n **vakiohinta** on 150–400 €/kk;
> perustajaetu = lukittu 70 €. Video-media ja tekoälyavustajat hinnoitellaan erikseen.

## 3. Laskun rakenne (malli)

**Esimerkki — Sibbo, marraskuu 2026** (aktiivisten joukkueiden maksulliset pelaajat kuun lopun tilanteen mukaan):

| Rivi | Määrä | à | Yhteensä |
|---|---|---|---|
| Seuralisenssi (perustajahinta, lukittu), 11/2026 | 1 kk | 80,00 € | 80,00 € |
| Pelaajamaksu, joukkue j, 11/2026 | n_j | 1,00 € (katto 25,00 €) | min(n_j × 1,00 €; 25,00 €) |
| **Yhteensä (alv 0 %)** | | | **80,00 € + Σ min(n_j × 1 €; 25 €)** aktiivisista joukkueista |

Maksulliset pelaajat n_j: huoltajan suostumus annettu, kuuluu pääjoukkueeseensa, ikä ≥ 10 v. Passiiviset joukkueet eivät tuota rivejä.

Laskulle maininta: *"Ei arvonlisäverovelvollinen (liikevaihto alle 20 000 €/v)."*

**Esimerkki — SJK, lokakuu 2026** (M = lokakuun lopun aktiiviset akatemiapelaajat):

| Rivi | Määrä | à | Yhteensä |
|---|---|---|---|
| Akatemialisenssi (Taso 2, perustajahinta, lukittu), 10/2026 | 1 kk | 70,00 € | 70,00 € |
| Pelaajamaksu, aktiiviset pelaajat 10/2026 | M | 5,00 € | M × 5,00 € |
| **Yhteensä (alv 0 %)** | | | **70,00 € + M × 5,00 €** |

## 4. Laskennan peruste (Sibbo)
- **Maksullinen pelaaja = `suostumusTila: 'annettu'` JA kuuluu aktiiviseen joukkueeseen JA ikä ≥ 10 v.** Pelaaja lasketaan kerran, pääjoukkueessaan.
- EI lasketa: `pilotti`/`odottaa`-tilassa olevat (ei suostumusta), deaktivoidut, demo, alle 10-vuotiaat, passiivisten joukkueiden pelaajat.
- Joukkueen pelaajamaksu on enintään 25 € / kk. Joukkue = joukkue, jolla on oma vastuuvalmentaja; aktiivisuus merkitään joukkueelle (seura ei voi aktivoida passiivista ilman sopimista).
- **Toteutus:** `lib/tm_laskutus.js` laskee sopimuksen mukaan; **ajastettu snapshot kuun 1. pv klo 6** tallentaa edellisen kuun tilanteen. Tulokset: Adminin **Laskutus**-näkymä. Alkutila: `scripts/laskutus_alkutila_sibbo.json`.
- **SJK:** aktiivinen = `suostumusTila: 'annettu'` + aktiivinen joukkue (kuun lopun lukumäärä); sama tekninen laskenta, tason mukainen hinta.

## 5. Arvonlisävero
- Nyt: laskut **ilman ALV:tä**, maininta verottomuudesta. Ei oikeutta vähentää ostojen ALV:tä.
- **Seuranta:** kun kalenterivuoden liikevaihto lähestyy **20 000 €**, rekisteröidy ALV:hen ennen rajan ylitystä.
  Seuraa tilannetta uusien seurojen myötä. Sopimuksissa on ALV-ehto (netto + ALV erikseen),
  joten rekisteröityessä ALV tulee asiakkaan maksettavaksi katteen päälle.

## 6. Tarkistuslista ennen ensimmäistä laskua (Sibbo, marraskuu 2026)
- [x] Sopimus **allekirjoitettu** (voimassa 2.11.2026).
- [x] Hinnat 80 €/kk + 1 €/pelaaja (katto 25 €/joukkue) + 24 kk sitoumus kirjattu sopimukseen.
- [ ] TalentMasterID Oy:n **laskutusohjelma** valmis (verkkolasku/lasku, verottomuusmaininta, maksuehto 14 pv netto).
- [ ] Seuran **laskutus-/verkkolaskuosoite** kerätty.
- [ ] Marraskuun snapshot tarkistettu Adminin Laskutus-näkymässä (aktiiviset joukkueet, maksulliset pelaajat).
- [ ] Liite: tietosuojaseloste + palvelun kuvaus mukaan sopimukseen.

## 7. Avoimet päätökset (Tero vahvistaa)
1. **Perustajahinta lukittu 24 kk — PÄÄTETTY.** Sibbo 80 €/kk (allekirjoitettu 2.11.2026), SJK 70 €/kk.
2. **Laskutushetki:** kuukauden alussa (kiinteä) vai lopussa (tarkka pelaajamäärä). *(Suositus: lopussa.)*
3. **Laskutusohjelma:** mikä (esim. laskutusohjelma X / verkkolaskuoperaattori) — vaikuttaa verkkolaskun tekniseen muotoon.
4. Halutaanko **koko lisenssi kerralla** joltain seuralta (esim. 6 kk) vai puhtaasti kuukausittain.
