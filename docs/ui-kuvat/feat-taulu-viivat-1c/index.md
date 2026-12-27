# PR 1c — viivojen merkitys (taktiikkataulu)

Design V2: tokenit (`--accent`, `--slate`, `--ink2`), tekstit ≥ 12,5 px, napit ≥ 44 px, ei uusia värejä. Viivanäyte piirretään samalla funktiolla kuin kaavion viiva (`liikeViiva`).

| Kuva | Mitä näkyy |
|---|---|
| `editori_{1280,390}_{dark,light}.png` | Editorin neljä liikenappia (Syöttö, Juoksu, Kuljetus, Laukaus), kussakin viivanäyte; vain Juoksu on katkoviiva |
| `pelaaja_selite_{1280,390}_{dark,light}.png` | Pelaajan kaavionäkymän selite: vain kuvassa olevat viivat |

Huom: pelaajan selite on renderöity oikeilla funktioilla (`_p7KaavioSelite`, `viivaNayte`) minimaalisessa isännässä, ei koko pelaajakortissa.
Mitattu: näyte 32×12 px, teal-viiva (tumma rgb(40,176,144), vaalea rgb(26,122,94)), katkoviivan kuvio `6 4` vain Juoksulla, ei vaakavieritystä, ei sivuvirheitä.
