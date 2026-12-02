'use strict';
/* PELAAJA · kaksivaiheinen lataus (yhteissuunnitelma §4 vaihe 2) — OLETUS deploy-muunnoksessa (scripts/versiotiiviste.js), B2 = ilman preload-hintejä. A/B 1.12.2026: portti ylittyi (M2:n kanssa, docs/VAIHE0_PELAAJA_B_PROTOTYYPPI.md §6.6).
   Hypoteesi (KYLMA_AVAUS §19.8, VAIHE0_PELAAJA_KATTAVUUS §3/§7): Pelaajan auth alkaa vasta kun KAIKKI skriptit on ladattu ja ajettu (_initFirebase DOMContentLoadedissa, deferatut ennen sitä).
   Muunnos (DEPLOY-muoto; versiotiiviste.js ajaa tämän oletuksena. Vain diagnostiikkaan/A-vertailuun: `TM_PELAAJA_VAIHE2=0` ohittaa muunnoksen):
     VAIHE 1 (pysyy tageina, ennen DOMContentLoadedia): Sentry, SDK-moduuli (`type=module` lib/tm_pelaaja_sdk.js — moduuli suoritetaan dokumenttijärjestyksessä defer-skriptien kanssa → `window.__tmFbSdk` valmis ennen `_initFirebase`a), tm_appcheck, tm_firestore_kaare (compat-adapteri; ENNEN SDK-moduulia, pääskripti käyttää heti), tm_verkko, tm_lang (+ kielipaketit), pääskripti, P6 → `_initFirebase` + auth käynnistyvät ilman muita kirjastoja.
     VAIHE 2: kaikki muut lib/*.js + harjoitelogiikka_v4 + tm-bus + tm_why_lauseet + docs/testit_indeksit → `tm_pelaaja_vaihe2.js` lataa ne taustalla (`async=false`: rinnakkaishaku, suoritus järjestyksessä) heti pääskriptin jälkeen; B2: ei preload-hintejä.
     PIN-näkymä piirretään uudelleen kun vaihe 2 valmis ("Tällä viikolla" tarvitsee harjoitelogiikan).
     PORTIT: (1) `_kaynnistaAppUI()` (kaikkien kirjautumisreittien yhteinen UI-käynnistys) odottaa vaihetta 2; (2) `draw()` kääritään — muu kuin lataus-/PIN-näkymä odottaa vaiheen 2 valmistumista (sama kuvio kuin tmLangValmis/tmLangLataa); sen jälkeen piirto kuten ennen. Kirjautumisnäkymä ei odota mitään.
     tm-demo.js: ladataan vain `?demo` / `localStorage['tm-demo-panel']==='on'` (ei yhtään riippuvaa — VAIHE0_PELAAJA_KATTAVUUS §7.1).
   K2 TEHTY (tm_idp + tm_piirros, `window.tmVaihe2Idp()`-portti; ks. LAISKAT). Muu EI_KUTSUTTU-ryhmän laiska lataus jää jatkoon:  (alkuper. teksti:) laiska lataus `varmista()`-portin takaa (K2; tm_idp/tm_piirros vain portilla, §28-kypsyysvahti on fail-open ilman libiä). Nyt KAIKKI vaihe 2 on ladattu ennen ensimmäistä Tänään-piirtoa → kypsyysvahti on aktiivinen. */
const crypto = require('crypto');

const SIVU = 'TalentMaster_Pelaaja_v7.html';
const TIEDOSTO = 'tm_pelaaja_vaihe2.js';
/** Vaihe 1:ssä pysyvät lib-skriptit (kaikki muut lib/*.js → vaihe 2). */
const VAIHE1_LIB = ['lib/tm_appcheck.js', 'lib/tm_firestore_kaare.js', 'lib/tm_verkko.js', 'lib/tm_lang.js'];   // M2: tm_firestore_kaare.js = pääskriptin Firestore-adapteri (_initFirebase DOMContentLoadedissa) → vaihe 1
/** Muut paikalliset skriptit, jotka kuuluvat vaiheeseen 2 (juuressa / docs/). */
const VAIHE2_MUUT = ['harjoitelogiikka_v4.js', 'tm-bus.js', 'tm_why_lauseet.js', 'docs/testit_indeksit.js'];
const DEMO = 'tm-demo.js';
/** K2: EI ladata vaiheessa 2 vaan laiskasti `tmVaihe2Idp()`-portin takaa (tm_idp: §28-kypsyysvahti + tavoite; tm_piirros: fascia/pelipaikka). Portittomat kuluttajat eivät saa nähdä puuttuvaa libiä hiljaa. */
const LAISKAT = ['lib/tm_idp.js', 'lib/tm_piirros.js'];
const RE_TAGI = /<script src="([^"]+)" defer><\/script>/g;
const polku = (src) => src.replace(/[?#].*$/, '');
const vaihe2 = (src) => { const p = polku(src); if (LAISKAT.indexOf(p) >= 0) return false; return (/^lib\/[^/]+\.js$/.test(p) && VAIHE1_LIB.indexOf(p) < 0) || VAIHE2_MUUT.indexOf(p) >= 0 || p === DEMO; };

function tiiviste(s) { return crypto.createHash('sha256').update(String(s).replace(/\r\n/g, '\n')).digest('hex').slice(0, 8); }

/** Vaihe 2 -tiedoston sisältö (SRC = lataus- ja suoritusjärjestys, DEMO erikseen). */
function lataajaJs(srcit, demoSrc, palauta, laiskat) {
  return `/* Pelaaja: vaiheen 2 lataaja (scripts/pelaaja_vaihe2.js generoi — älä muokkaa käsin). */
(function () {
  'use strict';
  var SRC = ${JSON.stringify(srcit)}, DEMO = ${JSON.stringify(demoSrc)}, PALAUTA = ${JSON.stringify(palauta || [])}, LAISKAT = ${JSON.stringify(laiskat || [])};
  var valmis = false, lupaus = null, virheet = [], tallessa = {};
  /* NIMITÖRMÄYKSET: pääskripti ja jokin vaiheen 2 kirjasto määrittelevät saman globaalin nimen (esim. harjoitelogiikka_v4: _laskeStage, PANKKI). Ennen: kirjastot ajettiin ENNEN pääskriptiä → pääskriptin määrittely voitti. Nyt kirjastot ajetaan jälkeen → palautetaan pääskriptin versiot, jotta lopputila = ennen. */
  function palauta() { PALAUTA.forEach(function (n) { if (tallessa[n] !== undefined) window[n] = tallessa[n]; }); }
  function demoPaalla() { try { return /[?&]demo\\b/.test(location.search) || localStorage.getItem('tm-demo-panel') === 'on'; } catch (e) { return false; } }
  function lataa() {
    if (lupaus) return lupaus;
    lupaus = new Promise(function (valmiina) {
      var lista = SRC.slice(); if (DEMO && demoPaalla()) lista.push(DEMO);
      var jaljella = lista.length; PALAUTA.forEach(function (n) { tallessa[n] = window[n]; });
      function kuittaa() { if (--jaljella === 0) { palauta(); valmis = true; window.TM_VAIHE2_VIRHEET = virheet; valmiina(); } }
      if (!jaljella) { valmis = true; valmiina(); return; }
      lista.forEach(function (src) {   // async=false: haku rinnan, suoritus lisäysjärjestyksessä (kuten defer-ketju ennen)
        var s = document.createElement('script'); s.src = src; s.async = false;
        s.onload = kuittaa; s.onerror = function () { virheet.push(src); try { console.error('[vaihe2] lataus epäonnistui: ' + src); } catch (e) {} kuittaa(); };
        document.head.appendChild(s);
      });
    });
    return lupaus;
  }
  window.tmVaihe2Valmis = function () { return valmis; };
  window.tmVaihe2Lataa = lataa;
  /* K2 (laiska ryhmä 'idp': tm_idp + tm_piirros): Promise<boolean>. Ladataan vaiheen 2 JÄLKEEN (järjestys: kirjastot, jotka viittaavat niihin ajonaikaisesti, ovat jo paikallaan) kerran; epäonnistuminen EI välimuistiteta (seuraava kutsu yrittää uudelleen)
     ja palauttaa false → kutsuja näyttää ohjeen eikä jatka (§28 fail-closed: kypsyysvahdin lib puuttuu → ei gated-sisältöä). Ei-ladattu ei koskaan näytä "ladattuna". */
  var idpTila = null, idpLadattu = LAISKAT.length === 0;
  window.tmVaihe2IdpValmis = function () { return idpLadattu; };
  window.tmVaihe2Idp = function () {
    if (idpLadattu) return Promise.resolve(true);
    if (idpTila) return idpTila;
    idpTila = lataa().then(function () {
      return LAISKAT.reduce(function (ketju, src) {
        return ketju.then(function (ok) {
          if (!ok) return false;
          return new Promise(function (valmiina) {
            var s = document.createElement('script'); s.src = src; s.async = false;
            s.onload = function () { valmiina(true); }; s.onerror = function () { try { console.error('[vaihe2] laiska lataus epäonnistui: ' + src); } catch (e) {} valmiina(false); };
            document.head.appendChild(s);
          });
        });
      }, Promise.resolve(true));
    }).then(function (ok) { if (ok) idpLadattu = true; else idpTila = null; return ok; }, function () { idpTila = null; return false; });
    return idpTila;
  };
  /* Portti: muu kuin lataus-/PIN-näkymä piirretään vasta kun vaihe 2 on ajettu. Pääskriptin draw() on globaali funktiodeklaraatio → bare draw()-kutsut osuvat tähän. */
  var vanhaDraw = window.draw;
  if (typeof vanhaDraw === 'function') window.draw = function () {
    if (!valmis && typeof _sc === 'string' && _sc !== 'lataa' && _sc !== 'pin') { lataa().then(function () { window.draw(); }); return; }
    return vanhaDraw.apply(this, arguments);
  };
  /* Portti 2: sovelluksen käynnistys (_kaynnistaAppUI: kaikkien kirjautumisreittien — PIN, sähköposti, huoltaja, demo — yhteinen kohta; kutsuu mm. tmPhvTila/_laskeStage) odottaa vaihetta 2.
     Firestore-luvut (pelaajadokumentti jne.) ehtivät silti rinnakkain kirjastojen haun kanssa — portti on vasta ennen UI:n käynnistystä, ei ennen dataa. Löydös: pelkkä draw()-portti ei riitä (ReferenceError tmPhvTila demoKirjaudu → _kaynnistaAppUI -polulla). */
  var vanhaApp = window._kaynnistaAppUI;
  if (typeof vanhaApp === 'function') window._kaynnistaAppUI = function () {
    if (!valmis) { var t = this, a = arguments; lataa().then(function () { window._kaynnistaAppUI.apply(t, a); }); return; }
    return vanhaApp.apply(this, arguments);
  };
  /* PIN-näkymän "Tällä viikolla" -lohko lasketaan harjoitelogiikasta (vaihe 2) → ensipiirto ilman sitä näyttää oletussisällön. Kun vaihe 2 on valmis ja ollaan yhä PIN-näkymässä, piirretään uudelleen (draw ei nollaa _pin-syötettä; go() nollaisi). */
  lataa().then(function () { if (typeof _sc === 'string' && _sc === 'pin' && typeof window.draw === 'function') window.draw(); });
})();
`;
}

/** Globaalit nimet, jotka pääskripti/P6 JA joku vaiheen 2 -skripti määrittelee (ylätason function/var/window.X=). let/const-törmäys heittäisi jo ennen (SyntaxError) → ei mukana. */
function nimet(js) {
  const n = new Set();
  for (const m of js.matchAll(/^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm)) n.add(m[1]);
  for (const m of js.matchAll(/^var\s+([A-Za-z_$][\w$]*)/gm)) n.add(m[1]);
  for (const m of js.matchAll(/^\s*window\.([A-Za-z_$][\w$]*)\s*=(?!=)/gm)) n.add(m[1]);
  return n;
}
function tormaykset(paaJs, lukija, srcit) {
  const p = nimet(paaJs), ulos = new Set();
  for (const src of srcit) { const t = lukija(polku(src)); if (t == null) continue; for (const x of nimet(t)) if (p.has(x)) ulos.add(x); }
  return [...ulos].sort();
}

/** → { html, tiedosto: { nimi, js }, siirretyt: [src…] } tai { virhe }. html = deploy-muotoinen sivu (src-osoitteissa ?v). Idempotentti (jo muunnettu → ei muutu). */
function muunna(html, opts) {
  if (html.indexOf(TIEDOSTO) >= 0) return { html, tiedosto: null, siirretyt: [] };
  const siirretyt = [], laiskat = []; let demoSrc = null;
  const ilman = html.replace(RE_TAGI, (all, src) => {
    if (LAISKAT.indexOf(polku(src)) >= 0) { laiskat.push(src); return ''; }
    if (!vaihe2(src)) return all;
    if (polku(src) === DEMO) { demoSrc = src; return ''; }
    siirretyt.push(src); return '';
  });
  if (!siirretyt.length) return { virhe: 'vaihe 2: ei siirrettäviä skriptejä (sivun muoto muuttunut?)' };
  const p6 = /<script src="tm_pelaaja_p6\.js\?v=[0-9a-f]{8}" defer><\/script>/.exec(ilman);
  if (!p6) return { virhe: 'vaihe 2: P6-tagia (tm_pelaaja_p6.js) ei löydy — deploy-muunnos (LOHKOT_ULOS) ajettava ensin' };
  const o = opts || {}, palauta = o.paaskripti && o.lukija ? tormaykset(o.paaskripti, o.lukija, siirretyt.concat(demoSrc ? [demoSrc] : [])) : [];
  const js = lataajaJs(siirretyt, demoSrc, palauta, laiskat), t = tiiviste(js);
  const tagi = '<script src="' + TIEDOSTO + '?v=' + t + '" defer></script>';
  // B2 (1.12.2026): EI <link rel=preload> -rivejä (54 hintiä kilpaili kaistasta kriittisen polun kanssa; doc §2.5). Haku alkaa vasta tm_pelaaja_vaihe2.js:n suorituksessa.
  const ulos = ilman;
  if (ulos.indexOf('<head>') < 0) return { virhe: 'vaihe 2: <head> puuttuu' };
  const k = ulos.indexOf(p6[0]) + p6[0].length;
  return { html: ulos.slice(0, k) + tagi + ulos.slice(k), tiedosto: { nimi: TIEDOSTO, js, t }, siirretyt, laiskat, palauta };
}

module.exports = { LAISKAT, muunna, tormaykset, nimet, lataajaJs, SIVU, TIEDOSTO, VAIHE1_LIB, VAIHE2_MUUT, vaihe2 };
