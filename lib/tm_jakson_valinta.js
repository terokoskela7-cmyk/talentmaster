/* ════════════════════════════════════════════════════════════════════════
   tm_jakson_valinta.js — pelaajan JAKSON VALINTA: YKSI sääntö (ALOITUSSIVU B; korvaa kolme sitoumuskysymystä ja valmentajan vahvistuksen). PURE (ei Firebasea/DOM:ia/kelloa).
   Data (sama paikka kuin ennen: idp_kausi/{vuosi}.pelaaja_sitoumus; vuodenvaihteen lukija lib/tm_idp_pelaaja_dok.js):
     pelaaja_sitoumus.jaksot[<jaksofokus.alkoi>] = { valinta:{koodi|null, oma|null, teksti}, viikkoteko, valittu_pvm, loppu:{arvio, teksti, pvm}, itsearvio?, sitoumus_pvm? }
   Jaksot kartassa avaimella jakson `alkoi` (merkkijono sellaisenaan; sisältää pisteitä → kirjoitus AINA sisäkkäisenä oliona set+merge, ei pistepolulla). Uusi jakso kirjoittaa uuden avaimen eikä koske vanhoihin → edellisen jakson
   valinta ja loppuarvio säilyvät, sulkipa jakson kuka tahansa. Vanhat `itsearvio`-vastaukset siirretään vanhan jakson avaimen alle (ei muuteta).
   Valinta tehty = valmis: ei valmentajan vahvistusta. `vahvistettu_*`-kentät kulkevat mukana muuttumattomina (Rules-vartija vaatii vahvistettu_pvm:n pysyvän).
   Tehty-sääntö = lib/tm_sitoumus.js tmSitoumus(p).sitoutunut (idp_sitoumus_pvm tämän jakson aikana): myös ennen tätä muutosta annettu sitoumus tälle jaksolle lasketaan tehdyksi.
   tmJvPuuttuu(p, ctx) = "valinta puuttuu": jakso käynnissä, jakson viikko 1, valintaa ei ole tehty, pelaaja ei ole leikkijä (8–12 v → ei koskaan).
   Dual-export: module.exports || window.TM_JAKSON_VALINTA.
   ════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var MAX_OMA = 120, MAX_TEKO = 200, MAX_LOPPU = 200, ARVIOT = ['usein', 'joskus', 'ei_viela'], SEITSEMAN_PV = 7;
  var FI = {
    jv_pelaajan_valinta: 'Pelaajan valinta', jv_teko: 'Tekee joka viikko', jv_loppu: 'Pelaajan arvio jakson lopussa', jv_ei_valintaa: 'Pelaaja ei ole vielä valinnut.',
    jv_usein: 'Usein', jv_joskus: 'Joskus', jv_ei_viela: 'Ei vielä'
  };
  function _req(g, f) { try { return (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(f) : (root && root[g]); } catch (e) { return root && root[g]; } }
  function _txt(c, k) { var v = (c && typeof c.t === 'function') ? c.t(k) : k; return (v && v !== k) ? v : FI[k]; }
  function _esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function _olio(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function _str(v) { return typeof v === 'string' ? v.trim() : ''; }
  function _paiva(ms) { var d = new Date(ms), z = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  function _ms(v) { if (v == null || v === '') return NaN; if (typeof v.toDate === 'function') { try { return v.toDate().getTime(); } catch (e) { return NaN; } } return typeof v === 'number' ? v : new Date(v).getTime(); }

  /* Jakson avain = jaksofokus.alkoi sellaisenaan (sama merkkijono lukijoilla ja kirjoittajilla). */
  function tmJvAvain(jf) { return jf && jf.alkoi != null && String(jf.alkoi) ? String(jf.alkoi) : null; }

  /* Jakson tiedot kartasta. Kaikki kentät puhdistetaan; puuttuva → null / ''. */
  function tmJvLue(sit, alkoi) {
    var tyhja = { valinta: null, viikkoteko: '', loppu: null, valittu_pvm: null }, j = _olio(sit) && _olio(sit.jaksot) && alkoi != null ? sit.jaksot[String(alkoi)] : null;
    if (!_olio(j)) return tyhja;
    var v = _olio(j.valinta) ? j.valinta : null, valinta = v && (_str(v.koodi) || _str(v.oma)) ? { koodi: _str(v.koodi) || null, oma: _str(v.oma) || null, teksti: _str(v.teksti) } : null;
    var l = _olio(j.loppu) && ARVIOT.indexOf(j.loppu.arvio) >= 0 ? { arvio: j.loppu.arvio, teksti: _str(j.loppu.teksti), pvm: j.loppu.pvm || null } : null;
    return { valinta: valinta, viikkoteko: _str(j.viikkoteko), loppu: l, valittu_pvm: j.valittu_pvm || null };
  }
  /* Valinnan näyttöteksti: oma teksti → osan teksti koodilla (osat = [{koodi, teksti|nimi}]) → tallennettu kopio. */
  function tmJvValintaTeksti(valinta, osat) {
    if (!valinta) return '';
    if (valinta.oma) return valinta.oma;
    var l = Array.isArray(osat) ? osat : [], i;
    for (i = 0; i < l.length; i++) if (l[i] && valinta.koodi && String(l[i].koodi) === valinta.koodi) return _str(l[i].teksti || l[i].nimi) || valinta.teksti || '';
    return valinta.teksti || '';
  }
  /* Onko pelaajan valinta SAMA osa kuin viikon osa? valinta = tmJvLue().valinta; osa = {k, koodi?, teksti} (tmTanaanOsat). Koodi (osan koodi tai kirjain) tai — omalla tekstillä — sama teksti. Ei valintaa / ei osaa → false. */
  function tmJvSamaOsa(valinta, osa) {
    if (!valinta || !osa) return false; var ot = _str(osa.teksti || osa.nimi);
    if (valinta.koodi && (valinta.koodi === String(osa.koodi == null ? '' : osa.koodi) || valinta.koodi === String(osa.k == null ? '' : osa.k))) return true;
    var vt = _str(valinta.oma) || _str(valinta.teksti); return !!(vt && ot && vt === ot);
  }
  /* Pelaajan oma teksti: ≤ max, ei kiellettyjä sanoja (sama vartija kuin K3:n oma ehdotus, lib/tm_kielletyt.js). Vartija puuttuu → ei hyväksytä. */
  function tmJvOmaKelpaa(teksti, max) {
    var s = _str(teksti); if (!s) return { ok: false, syy: 'tyhja' };
    if (s.length > (max || MAX_OMA)) return { ok: false, syy: 'pitka' };
    var KI = _req('TM_KIELLETYT', './tm_kielletyt.js'); if (!KI || typeof KI.tmJaksoTekstiKelpaa !== 'function') return { ok: false, syy: 'vartija_puuttuu' };
    return KI.tmJaksoTekstiKelpaa(s).ok ? { ok: true, teksti: s } : { ok: false, syy: 'sana' };
  }
  /* Vapaaehtoinen teksti (viikkoteko / lopun kommentti): tyhjä sallittu → { ok:true, teksti:'' }. */
  function tmJvVapaaTeksti(teksti, max) { var s = _str(teksti); return s ? tmJvOmaKelpaa(s, max) : { ok: true, teksti: '' }; }

  /* Pohja kirjoitukselle: kopio edellisestä; uusi jakso (jakso_alkoi ≠ alkoi) → vanhat itsearvio-vastaukset vanhan jakson avaimen alle, ylätason itsearvio tyhjäksi (ei näy uuden jakson vastauksina). */
  function _pohja(prev, alkoi) {
    var p = _olio(prev) ? Object.assign({}, prev) : {}, jaksot = Object.assign({}, _olio(p.jaksot) ? p.jaksot : {});
    if (p.jakso_alkoi != null && String(p.jakso_alkoi) !== String(alkoi)) {
      var vk = String(p.jakso_alkoi);
      if (_olio(p.itsearvio) || p.sitoumus_pvm) jaksot[vk] = Object.assign({ itsearvio: _olio(p.itsearvio) ? p.itsearvio : undefined, sitoumus_pvm: p.sitoumus_pvm || undefined }, _olio(jaksot[vk]) ? jaksot[vk] : {});
      Object.keys(jaksot[vk] || {}).forEach(function (k) { if (jaksot[vk][k] === undefined) delete jaksot[vk][k]; });
      p.itsearvio = null; p.sitoumus_pvm = null;
    }
    p.jaksot = jaksot; return p;
  }
  /* VALINTA (alku / vaihto jakson 1. viikolla): o = { valinta:{koodi|null, oma|null, teksti}, viikkoteko }; ctx = { nyt (ISO), fokusNimi }. → uusi pelaaja_sitoumus-olio (kirjoitetaan sellaisenaan set+merge). */
  function tmJvKirjoitaValinta(prev, alkoi, o, ctx) {
    ctx = ctx || {}; if (alkoi == null || !_olio(o) || !_olio(o.valinta)) return null;
    var nyt = ctx.nyt || new Date().toISOString(), p = _pohja(prev, alkoi), vanha = _olio(p.jaksot[String(alkoi)]) ? p.jaksot[String(alkoi)] : {}, v = o.valinta;
    var valinta = { koodi: _str(v.koodi) || null, oma: _str(v.oma) || null, teksti: _str(v.teksti) };
    p.jaksot[String(alkoi)] = Object.assign({}, vanha, { valinta: valinta, viikkoteko: _str(o.viikkoteko), valittu_pvm: vanha.valittu_pvm || nyt });
    p.jakso_alkoi = String(alkoi); p.fokus_nimi = ctx.fokusNimi || p.fokus_nimi || null;
    p.sitoumus_pvm = nyt;   // pikakenttä idp_sitoumus_pvm = "valinta tehty tälle jaksolle" (tmSitoumus.sitoutunut)
    p.vahvistettu_pvm = p.vahvistettu_pvm || null; p.vahvistettu_jakso_alkoi = p.vahvistettu_jakso_alkoi || null; p.vahvistaja_rooli = p.vahvistaja_rooli || null;
    return p;
  }
  /* LOPPUARVIO (jakson päätyttyä, 7 pv): vain jos jaksolla on valinta. Ei muuta sitoumus_pvm:ää eikä jakso_alkoi:a (voi olla jo uusi jakso). */
  function tmJvKirjoitaLoppu(prev, alkoi, o, ctx) {
    ctx = ctx || {}; if (alkoi == null || !_olio(o) || ARVIOT.indexOf(o.arvio) < 0) return null;
    var p = _olio(prev) ? Object.assign({}, prev) : null; if (!p) return null;
    var jaksot = Object.assign({}, _olio(p.jaksot) ? p.jaksot : {}), j = jaksot[String(alkoi)];
    if (!_olio(j) || !tmJvLue(p, alkoi).valinta) return null;
    jaksot[String(alkoi)] = Object.assign({}, j, { loppu: { arvio: o.arvio, teksti: _str(o.teksti), pvm: ctx.nyt || new Date().toISOString() } });
    p.jaksot = jaksot; p.vahvistettu_pvm = p.vahvistettu_pvm || null; p.vahvistettu_jakso_alkoi = p.vahvistettu_jakso_alkoi || null; p.vahvistaja_rooli = p.vahvistaja_rooli || null;
    return p;
  }

  /* "Valinta puuttuu": jakso käynnissä + jakson viikko 1 + valintaa ei ole + ei leikkijä. ctx = { nyt (ms|ISO), tanaan (YYYY-MM-DD, paikallinen), leikkija (valinnainen: muuten ikävaihe syntymävuodesta), vuosi }. Yksi sääntö — ei HTML:ssä. */
  function tmJvPuuttuu(p, ctx) {
    ctx = ctx || {}; var TK = _req('TM_TANAAN_KENTTA', './tm_tanaan_kentta.js'), SX = _req('TM_SITOUMUS', './tm_sitoumus.js'); if (!TK || !SX || !p || !p.jaksofokus) return false;
    var nyt = ctx.nyt != null ? _ms(ctx.nyt) : Date.now(); if (isNaN(nyt)) return false;
    var pv = ctx.tanaan || _paiva(nyt), x = TK.tmTanaanTila(p, { tanaan: pv, alkamaton: 'piilota' });   // sama jakson viikko kuin pelaajan "Viikko n"
    if ((x.tila !== 'jakso' && x.tila !== 'sunnuntai') || !x.viikko || x.viikko.n !== 1) return false;
    var leikkija = ctx.leikkija;
    if (leikkija == null) { var IV = _req('TM_IKAVAIHE', './tm_ikavaihe.js'); if (!IV) return false; var v = ctx.vuosi != null ? ctx.vuosi : new Date(nyt).getFullYear(); leikkija = IV.tmIkavaihe(IV.tmPelaajaIka(p.syntymaVuosi, v, p.joukkue)) === 'leikkija'; }
    return !leikkija && !SX.tmSitoumus(p).sitoutunut;
  }
  /* Jakson päätyttyä: 7 päivää aikaa palata valintaan. paatos = tmVkPaatos(...) { alkoi, loppuPvm }; tanaan = YYYY-MM-DD. */
  function tmJvLoppuAuki(sit, paatos, tanaan) {
    if (!paatos || paatos.alkoi == null || !paatos.loppuPvm) return false;
    var e = _ms(paatos.loppuPvm), t = _ms(tanaan); if (isNaN(e) || isNaN(t) || (t - e) / 86400000 > SEITSEMAN_PV) return false;
    var x = tmJvLue(sit, paatos.alkoi); return !!x.valinta && !x.loppu;
  }

  /* ── HENKILÖKUNNAN NÄKYMÄ (Kehitystyöpöytä, VP, Master; yksi renderöijä): valinta, viikkoteko, lopun arvio; "ei valinnut" kun sääntö täyttyy. ──
     d = { sit (pelaaja_sitoumus|null), jf, osat:[{koodi, teksti|nimi}], puuttuu:boolean, historia?:[{alkoi, nimi}] }  c = { esc, t }  → HTML | '' */
  function tmJvKatsausHTML(d, c) {
    d = d || {}; c = c || {}; var esc = c.esc || _esc, t = function (k) { return _txt(c, k); }, alkoi = tmJvAvain(d.jf), x = tmJvLue(d.sit, alkoi), rivit = '';
    var rivi = function (k, v, a) { return '<div class="kt-ar" ' + a + '><div class="kt-as">' + esc(t(k)) + '</div><div class="kt-aq">' + v + '</div></div>'; };
    if (x.valinta) rivit += rivi('jv_pelaajan_valinta', '”' + esc(tmJvValintaTeksti(x.valinta, d.osat)) + '”', 'data-kt-jv="valinta"');
    if (x.valinta && x.viikkoteko) rivit += rivi('jv_teko', '”' + esc(x.viikkoteko) + '”', 'data-kt-jv="teko"');
    if (x.loppu) rivit += rivi('jv_loppu', esc(t('jv_' + x.loppu.arvio)) + (x.loppu.teksti ? ' · ”' + esc(x.loppu.teksti) + '”' : ''), 'data-kt-jv="loppu"');
    if (!x.valinta && d.puuttuu) rivit += '<div class="kt-meta" data-kt-jv="puuttuu">' + esc(t('jv_ei_valintaa')) + '</div>';
    return rivit ? '<div class="kt-aani-sit" data-kt-jakson-valinta>' + rivit + '</div>' : '';
  }

  /* ── EDELLISEN JAKSON ARVIO (jakso suljettu / uusi jakso alkanut) ──
     tmKtPolkuSitoumus ja tmJvKatsausHTML lukevat vain NYKYISEN jakson (jaksofokus.alkoi) → kun jakso suljetaan (jaksofokus puuttuu) tai uusi alkaa (alkoi vaihtuu), pelaajan loppuarvio katosi valmentajalta.
     tmJvEdellinen(sit, ctx) palauttaa muiden kuin nykyisen jakson rivit, joille pelaaja on antanut loppuarvion viimeisten 28 päivän aikana (kalenteripäiviä, loppu.pvm → tanaan; 28 mukana, 29 ei), uusin arvio ensin.
     Rivi = { alkoi, nimi, valinta, viikkoteko, loppu, pvm } — vain jakson OMA data (jaksot[alkoi]); ei koskaan nykyisen jakson valintaa. Nimi jaksohistoriasta (historia[].alkoi = jakson avain); ei löydy → ''.
     ctx = { jf (nykyinen jaksofokus|null), historia:[{alkoi, konsepti_avain, konsepti_nimi}], nyt (ms|ISO) tai tanaan (YYYY-MM-DD), nimiFn(avain, nimi), leikkija (true → []) }. 8–12 v: ei valintaa eikä arviota → ei rivejä. */
  var EDELLINEN_PV = 28;
  function _pvNum(v) {
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return Date.UTC(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10)) / 86400000;
    var ms = _ms(v); if (isNaN(ms)) return NaN; var d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;   // paikallinen kalenteripäivä (§7.26), ei ms-erotus
  }
  function _historiaNimi(historia, avain, ctx) {
    var l = Array.isArray(historia) ? historia : [], h = null, i;
    for (i = 0; i < l.length && !h; i++) if (l[i] && l[i].alkoi != null && String(l[i].alkoi) === avain) h = l[i];
    for (i = 0; i < l.length && !h; i++) if (l[i] && l[i].alkoi != null && String(l[i].alkoi).slice(0, 10) === avain.slice(0, 10)) h = l[i];
    if (!h) return '';
    var n = typeof ctx.nimiFn === 'function' ? ctx.nimiFn(h.konsepti_avain, h.konsepti_nimi) : h.konsepti_nimi;
    return _str(n) || _str(h.konsepti_nimi) || _str(h.konsepti_avain);
  }
  function tmJvEdellinen(sit, ctx) {
    ctx = ctx || {}; if (ctx.leikkija === true || !_olio(sit) || !_olio(sit.jaksot)) return [];
    var tanaan = _pvNum(ctx.tanaan != null ? ctx.tanaan : (ctx.nyt != null ? ctx.nyt : Date.now())); if (isNaN(tanaan)) return [];
    var nyt = ctx.jf && ctx.jf.alkoi != null && String(ctx.jf.alkoi) ? String(ctx.jf.alkoi) : null, ulos = [];
    Object.keys(sit.jaksot).forEach(function (avain) {
      if (avain === nyt) return;   // nykyisen jakson oma arvio kuuluu tmJvKatsausHTML:lle — ei sekoitu
      var x = tmJvLue(sit, avain); if (!x.valinta || !x.loppu) return;
      var pv = _pvNum(x.loppu.pvm), ero = tanaan - pv; if (isNaN(pv) || ero > EDELLINEN_PV || ero < 0) return;
      ulos.push({ alkoi: avain, nimi: _historiaNimi(ctx.historia, avain, ctx), valinta: x.valinta, viikkoteko: x.viikkoteko, loppu: x.loppu, pvm: x.loppu.pvm, _ms: _ms(x.loppu.pvm), _pv: pv });
    });
    ulos.sort(function (a, b) { return (b._pv - a._pv) || ((b._ms || 0) - (a._ms || 0)) || (a.alkoi < b.alkoi ? 1 : -1); });
    return ulos.map(function (r) { delete r._ms; delete r._pv; return r; });
  }
  /* Samat otsikot kuin nykyisellä jaksolla (jv_*) — ei uusia tekstejä. Otsikkorivi: aiheen nimi · arvion päivä (c.pvm(iso) → teksti; oletus d.m.). Valinnan teksti = jakson oma tallennettu teksti (osat: [] → ei nykyisen jakson osakoodeilla). */
  function tmJvEdellinenHTML(d, c) {
    d = d || {}; c = c || {}; var esc = c.esc || _esc, t = function (k) { return _txt(c, k); }, l = Array.isArray(d.rivit) ? d.rivit : tmJvEdellinen(d.sit, d), h = '';
    var pvm = typeof c.pvm === 'function' ? c.pvm : function (v) { var n = _pvNum(v); if (isNaN(n)) return ''; var x = new Date(n * 86400000); return x.getUTCDate() + '.' + (x.getUTCMonth() + 1) + '.'; };
    var rivi = function (k, v, a) { return '<div class="kt-ar" ' + a + '><div class="kt-as">' + esc(t(k)) + '</div><div class="kt-aq">' + v + '</div></div>'; };
    l.forEach(function (r) {
      var ots = [r.nimi, pvm(r.pvm)].filter(Boolean).join(' · ');
      h += '<div data-kt-jv-edellinen="' + esc(r.alkoi) + '">' + (ots ? '<div class="kt-meta" data-kt-jv-ed="otsikko">' + esc(ots) + '</div>' : '')
        + rivi('jv_pelaajan_valinta', '”' + esc(tmJvValintaTeksti(r.valinta, [])) + '”', 'data-kt-jv-ed="valinta"')
        + (r.viikkoteko ? rivi('jv_teko', '”' + esc(r.viikkoteko) + '”', 'data-kt-jv-ed="teko"') : '')
        + rivi('jv_loppu', esc(t('jv_' + r.loppu.arvio)) + (r.loppu.teksti ? ' · ”' + esc(r.loppu.teksti) + '”' : ''), 'data-kt-jv-ed="loppu"') + '</div>';
    });
    return h ? '<div class="kt-aani-sit" data-kt-jakson-valinta-edellinen>' + h + '</div>' : '';
  }

  var API = { FI: FI, MAX_OMA: MAX_OMA, MAX_TEKO: MAX_TEKO, MAX_LOPPU: MAX_LOPPU, ARVIOT: ARVIOT, tmJvAvain: tmJvAvain, tmJvLue: tmJvLue, tmJvValintaTeksti: tmJvValintaTeksti, tmJvSamaOsa: tmJvSamaOsa, tmJvOmaKelpaa: tmJvOmaKelpaa, tmJvVapaaTeksti: tmJvVapaaTeksti,
    tmJvKirjoitaValinta: tmJvKirjoitaValinta, tmJvKirjoitaLoppu: tmJvKirjoitaLoppu, tmJvPuuttuu: tmJvPuuttuu, tmJvLoppuAuki: tmJvLoppuAuki, tmJvKatsausHTML: tmJvKatsausHTML, tmJvEdellinen: tmJvEdellinen, tmJvEdellinenHTML: tmJvEdellinenHTML, EDELLINEN_PV: EDELLINEN_PV };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) { root.TM_JAKSON_VALINTA = API; }
})(typeof window !== 'undefined' ? window : this);
