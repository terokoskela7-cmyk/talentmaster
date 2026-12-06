# Backlog: Pelaaja ensipiirto

## Päivän kirjaus luetaan ensipiirrossa 2 kertaa (6.12.2026, #1376:n jäännös)
`kirjaukset/<tämä päivä>` luetaan `_paivitaTehtyNapit()`issa (`draw()`in viimeinen rivi) jokaisella koko piirrolla. B:n ensipiirto tekee 2 koko piirtoa (`go('a1')` + `_alustaOmatoimi`n `draw()`), joten luku tehdään 2 kertaa (A: 6). Ratkaisuvaihtoehdot: (a) `_paivitaTehtyNapit`in tuloksen välimuisti päivälle (mitätöidään kirjauksen tallennuksessa), tai (b) `_alustaOmatoimi` päivittää vain streak/tason ilman koko `draw()`ta. Mittaus: `ajat.piirrot` + `kirjaukset`-luvut A/B:ssä; testi `tests/pelaaja_ensipiirto_kirjaushaut.test.js` (kerran-haku = `lueTanaan === 1`). Ei nyt (Tero 6.12.2026); lisäys vain jos vipu 2 -mittaus tai A/B osoittaa hyödyn.
