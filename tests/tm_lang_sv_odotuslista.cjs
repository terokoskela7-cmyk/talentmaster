/* sv-ODOTUSLISTA (lib/tm_lang.js). Claude/Code ei kirjoita ruotsia (CLAUDE.md §0) — uudet avaimet
   tehdään fi + en, sv tulee Geminin kautta. Kattavuustestit ohittavat VAIN nämä avaimet;
   tests/tm_lang_sv_odotuslista.test.js varmistaa, että lista on elävä (sv saapui → poista rivi). */
module.exports = [
  // Tyhjä 15.10.2026: sv-erä 54 (suostumus.* 24 riviä) vietiin scripts/i18n_vie_sv_era54.cjs:llä. Uusi avain → fi + en, sv Geminiltä → lisää tähän kunnes sv saapuu.
  'pelaaja.idp_moduuli_lataus_epaonnistui',   // erä 109 (Pelaaja K2: taustalatauksen virhetoast) — sv tyhjänä docs/i18n/sv_kaannoserae_109_gemini.json; poista rivi + 109 ODOTTAVAT_ERAT-listalta kun PM:n palautus viety
];
