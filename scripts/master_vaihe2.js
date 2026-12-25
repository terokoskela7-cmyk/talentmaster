'use strict';
/* MASTER · kaksivaiheinen lataus (B2-malli kuten Pelaaja, scripts/pelaaja_vaihe2.js; docs/VAIHE0_MASTER_PUHELIN_ANALYYSI.md §5) — OLETUS deploy-muunnoksessa (scripts/versiotiiviste.js), ei preload-hintejä.
   Syy: Masterin auth alkaa vasta pääskriptin ajossa (firebase.initializeApp + onAuthStateChanged), ja pääskripti on defer-ketjun VIIMEINEN → ennen muunnosta kaikki ~120 paikallista skriptiä (790 kt gz) ladattiin ENNEN authia (mitattu 6.12.: auth 7,2–7,35 s).
   VAIHE 1 (tageina): Sentry, SDK (compat), tm_sentry, VAIHE1_LIB, tm-bus EI, pääskripti. Pääskripti käyttää LATAUKSESSA vain neljää kirjastoa (ylätaso: TM_KEHITYSTYOPOYTA, TM_NAYTTO_LOHKOT, tmReflektio, tmAppCheckAktivoi) → ne ja niiden lataus-
   aikaiset riippuvuudet pysyvät vaiheessa 1 (tmReflektio.mount lukee tmAani:n → lib/tm_aani.js; löytyi selaintestillä, staattinen analyysi ei seuraa kutsuja kirjastojen sisään); lisäksi kirjautumisnäkymä (_naytaLogin: TM_KT_TAULU/TM_KT_SIVU) ja istuntoturva (TM_ISTUNTO) → ei vaihetta 2 tarvita kirjautumisruudun näyttämiseen. Lista todennetaan testillä
   (tests/master_vaihe2.test.js: scripts/master_lataus_riippuvuudet.js, staattinen ylätaso-analyysi) — uusi lataushetken viittaus vaiheen 2 kirjastoon kaataa testin.
   VAIHE 2: kaikki muut paikalliset lib/*.js + tm-bus.js → `tm_master_vaihe2.js` lataa ne taustalla (`async=false`: haku rinnan, suoritus järjestyksessä) heti pääskriptin jälkeen.
   PORTIT (pääskriptissä, `_mVaihe2()`): _lataaValmentaja odottaa vaihetta 2 ENNEN ensimmäistä kirjastoja käyttävää askelta (joukkuevalitsin/_alusta/_paivitaKaikkiNakymat) — token, admins, kayttajat ja seurat/{id} haetaan rinnakkain
   vaiheen 2 latauksen kanssa; _kaynnistaDemoTila (demo / anonyymi) odottaa; 8 s kirjautumisaikakatko ei laukea ennen vaihetta 2. Ei-vaiheistetussa muodossa (repo, testit, TM_MASTER_VAIHE2=0) `tmVaihe2Lataa` puuttuu → portti läpäisee heti. */
const crypto = require('crypto');
const PV2 = require('./pelaaja_vaihe2.js');

const SIVU = 'TalentMaster_Master_v16.html';
const TIEDOSTO = 'tm_master_vaihe2.js';
const PAASKRIPTI = 'tm_master_main.js';
/** Vaihe 1:ssä pysyvät lib-skriptit (kaikki muut lib/*.js → vaihe 2). Perustelut: katso otsikko. */
const VAIHE1_LIB = ['lib/tm_appcheck.js', 'lib/tm_firestore_kaare.js', 'lib/tm_master_alusta.js', 'lib/tm_istunto.js', 'lib/tm_lang.js', 'lib/tm_kieli_paketit.js', 'lib/tm_laiska_kirjastot.js', 'lib/tm_kehitystyopoyta.js', 'lib/tm_reflektio.js', 'lib/tm_aani.js', 'lib/tm_naytto_lohkot.js', 'lib/tm_kt_sivu.js', 'lib/tm_kt_taulu.js'];
/** Muut paikalliset skriptit vaiheeseen 2 (juuressa). tm-demo.js ladataan dynaamisesti pääskriptistä (ei tässä). */
const VAIHE2_MUUT = ['tm-bus.js'];
const RE_TAGI = /<script src="([^"]+)" defer><\/script>/g;
const polku = (src) => src.replace(/[?#].*$/, '');
const vaihe2 = (src) => { const p = polku(src); return (/^lib\/[^/]+\.js$/.test(p) && VAIHE1_LIB.indexOf(p) < 0) || VAIHE2_MUUT.indexOf(p) >= 0; };
const tiiviste = (s) => crypto.createHash('sha256').update(String(s).replace(/\r\n/g, '\n')).digest('hex').slice(0, 8);

/** Vaihe 2 -tiedoston sisältö (SRC = lataus- ja suoritusjärjestys). */
function lataajaJs(srcit, palauta) {
  return `/* Master: vaiheen 2 lataaja (scripts/master_vaihe2.js generoi — älä muokkaa käsin). */
(function () {
  'use strict';
  var SRC = ${JSON.stringify(srcit)}, PALAUTA = ${JSON.stringify(palauta || [])};
  var valmis = false, lupaus = null, virheet = [], tallessa = {};
  /* NIMITÖRMÄYKSET: pääskripti ja jokin vaiheen 2 kirjasto määrittelevät saman globaalin nimen. Ennen: kirjastot ajettiin ENNEN pääskriptiä (pääskripti voitti). Nyt kirjastot ajetaan jälkeen → pääskriptin versiot palautetaan. */
  function palauta() { PALAUTA.forEach(function (n) { if (tallessa[n] !== undefined) window[n] = tallessa[n]; }); }
  function lataa() {
    if (lupaus) return lupaus;
    lupaus = new Promise(function (valmiina) {
      var jaljella = SRC.length; PALAUTA.forEach(function (n) { tallessa[n] = window[n]; });
      function kuittaa() { if (--jaljella === 0) { palauta(); valmis = true; window.TM_VAIHE2_VIRHEET = virheet; valmiina(); } }
      if (!jaljella) { valmis = true; valmiina(); return; }
      SRC.forEach(function (src) {   // async=false: haku rinnan, suoritus lisäysjärjestyksessä (kuten defer-ketju ennen)
        var s = document.createElement('script'); s.src = src; s.async = false;
        s.onload = kuittaa; s.onerror = function () { virheet.push(src); try { console.error('[vaihe2] lataus epäonnistui: ' + src); } catch (e) {} kuittaa(); };
        document.head.appendChild(s);
      });
    });
    return lupaus;
  }
  window.tmVaihe2Valmis = function () { return valmis; };
  window.tmVaihe2Lataa = lataa;
  lataa();
})();
`;
}

/** → { html, tiedosto: { nimi, js, t }, siirretyt: [src…], palauta } tai { virhe }. html = deploy-muotoinen sivu. Idempotentti. */
function muunna(html, opts) {
  if (html.indexOf(TIEDOSTO) >= 0) return { html, tiedosto: null, siirretyt: [] };
  const siirretyt = [];
  const ilman = html.replace(RE_TAGI, (all, src) => { if (!vaihe2(src)) return all; siirretyt.push(src); return ''; });
  if (!siirretyt.length) return { virhe: 'Master vaihe 2: ei siirrettäviä skriptejä (sivun muoto muuttunut?)' };
  const tuntemattomat = VAIHE1_LIB.filter((p) => !new RegExp('<script src="' + p.replace(/[.]/g, '\\.') + '(\\?[^"]*)?"[^>]* defer>').test(ilman));
  if (tuntemattomat.length) return { virhe: 'Master vaihe 2: vaiheen 1 kirjasto puuttuu sivulta (VAIHE1_LIB vanhentunut?): ' + tuntemattomat.join(', ') };
  const paa = new RegExp('<script src="' + PAASKRIPTI.replace('.', '\\.') + '\\?v=[0-9a-f]{8}" defer></script>').exec(ilman);
  if (!paa) return { virhe: 'Master vaihe 2: pääskriptin tagia (' + PAASKRIPTI + ') ei löydy — deploy-muunnos (irrotaPaaskripti) ajettava ensin' };
  const o = opts || {}, palauta = o.paaskripti && o.lukija ? PV2.tormaykset(o.paaskripti, o.lukija, siirretyt) : [];
  const js = lataajaJs(siirretyt, palauta), t = tiiviste(js);
  const tagi = '<script src="' + TIEDOSTO + '?v=' + t + '" defer></script>';
  const k = ilman.indexOf(paa[0]) + paa[0].length;   // heti pääskriptin jälkeen: vaihe 2 alkaa kun auth/initializeApp on jo käynnistetty
  return { html: ilman.slice(0, k) + tagi + ilman.slice(k), tiedosto: { nimi: TIEDOSTO, js, t }, siirretyt, palauta };
}

module.exports = { muunna, lataajaJs, vaihe2, SIVU, TIEDOSTO, PAASKRIPTI, VAIHE1_LIB, VAIHE2_MUUT };
