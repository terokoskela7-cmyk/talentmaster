/* sv-ODOTUSLISTA (lib/tm_lang.js). Claude/Code ei kirjoita ruotsia (CLAUDE.md §0) — uudet avaimet
   tehdään fi + en, sv tulee Geminin kautta. Kattavuustestit ohittavat VAIN nämä avaimet;
   tests/tm_lang_sv_odotuslista.test.js varmistaa, että lista on elävä (sv saapui → poista rivi). */
module.exports = [
  // Tyhjä 15.10.2026: sv-erä 54 (suostumus.* 24 riviä) vietiin scripts/i18n_vie_sv_era54.cjs:llä. Uusi avain → fi + en, sv Geminiltä → lisää tähän kunnes sv saapuu. Erä 112 (pelaaja.ulos_vahvistus_otsikko) vietiin 25.12.2026 scripts/i18n_vie_sv_era112.cjs:llä. Erä 117 (yleiset.joukkue_nimi_varattu) sv PM:ltä 28.12.2026, suoraan lib/tm_lang_sv.js:ään. Erä 109 (pelaaja.idp_moduuli_lataus_epaonnistui) vietiin 3.12.2026 scripts/i18n_vie_sv_era109.cjs:llä.
];
