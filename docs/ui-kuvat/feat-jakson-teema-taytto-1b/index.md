# PR 1b — jakson teema Täytä viikkoon

Design V2: tokenit, tekstit ≥ 12,5 px (pienet kenttäotsikot ovat olemassa olevaa `cal-modal`-tyyliä), valinta 44 px korkea, ei uusia värejä, yksi täytetty nappi per näkymä.

| Kuva | Mitä näkyy |
|---|---|
| `esikatselu_{1280,390}_{dark,light}.png` | Täytä viikko -esikatselu: jokaisella ehdotuskortilla "Teema: Syöttäminen" (jakson teema) |
| `muokkaus_{1280,390}_{dark,light}.png` | Esikatselukortin muokkaus: "Mitä harjoitellaan" -valinta, oletuksena jakson teema; "Ei teemaa" poistaa |
| `uusi_harjoitus_{1280,390}_{dark,light}.png` | Uusi tapahtuma (harjoitus): sama valinta, oletus = luotavan päivän jakson teema |

Mitattu (kaikki 8 yhdistelmää): valinnan korkeus 44 px, fontti 14 px, ei vaakavieritystä, oletusvalinta `jakso`.
Kuvat ovat Masterin oikeasta sivusta (VP-rooli), Firestore mockattu muistissa (`tests/helpers/kalenteri_sivu.mjs`), fixture: keksitty joukkue "Demo U13".
