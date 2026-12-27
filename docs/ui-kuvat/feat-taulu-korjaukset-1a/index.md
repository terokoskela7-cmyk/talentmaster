# UI-kuvat · taulun korjaukset PR 1a

Oikea VP_v25 + oikea `lib/tm_kaavio_ui.js`, editori auki (4 pelaajaa, 1 syöttö, selite-työkalu valittuna → tekstikenttä näkyy). Ei Firebasea.
Valmentajan Master_v16 käyttää samaa libiä; sitä ei kuvattu erikseen (PM ajoi Master_v16:n selaimessa).

| leveys | tumma | vaalea |
|---|---|---|
| 1280 | ![](taulu_1280_dark.png) | ![](taulu_1280_light.png) |
| 390 | ![](taulu_390_dark.png) | ![](taulu_390_light.png) |

Mitattu samassa ajossa: piirtoalue 467 px (1280×900: mahtuu korkeuteen, 700 px) / 332 px (390); kaikki 22 editorin nappia ≥ 44 px; ei vaakavieritystä; raahaus (35,74)→(60,40), Kumoa → (35,74), Tee uudelleen → (60,40) oikealla hiirellä.


Oikealla hiirellä (samassa ajossa): 3 px veto → ei siirry, ei historiariviä; 8 px ja 13 px → siirtyy + 1 historiarivi, Kumoa palauttaa (35,74). Selite-työkalu: klikkaus piirtoalueeseen → fokus kentässä (`_kvSeliteTeksti`), klikkaus kenttään + kirjoitus + Enter → selite syntyy (+1). Ei sivuvirheitä.
