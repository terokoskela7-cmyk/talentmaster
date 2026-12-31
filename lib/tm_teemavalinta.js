/* ════════════════════════════════════════════════════════════════════════
   tm_teemavalinta.js — PR 1d · "Jakson teemat": valitse, mitä jakson teemassa harjoitellaan (PURE: ei DOM/Firebase-riippuvuutta paitsi tmTvTallenna, jolle db annetaan).
   Brief: docs/CODE_BRIEF_HARJOITEPANKKI_JA_HARJOITUKSEN_SUUNNITTELU.md (PR 1d) + docs/CODE_BRIEF_KAUSISUUNNITTELU_K1_K2.md luku 7.3. Sama valitsin siirtyy myöhemmin Joukkueen kausi -sivulle (K2b) ja Seuran linja -sivulle (D199).
   Tallennus (valmennuslinja/teemat.jaksot[i]): `konsepti: ['y_h2']` (pelaajan taito, enintään 2; EI_KONSEPTIA = "Ei pelitilanteen aihetta") ja `joukkuekonsepti: [{vaihe:'rakentelu', aihe:'j_h2'|null}]` (joukkueen pelaaminen, enintään 2).
   Joukkueteema EI kerrytä pelaajan jaksoa (se kertyy myöhemmin joukkueen toteumaan, brief 5.3).
   · tmTvRivit(kerros, joukkue)          → hyväksytyt teemarivit, jotka osuvat joukkueeseen (PR 1b-2:n sääntö: joukkue_id ratkaisee, muuten täsmällinen nimi)
   · tmTvValittu(rivi, omat)             → true kun pelaajan taito on valittu (avain TAI "Ei pelitilanteen aihetta")
   · tmTvYhteenveto(rivit, t)            → { valittu, yht, teksti:"3/7 valittu" }
   · tmTvVaiheet(pelimuoto) / tmTvAiheet(vaihe, pelimuoto, nimiFn) / tmTvVastateema(vaihe) → joukkueen pelaamisen vaiheet (7.3; 5v5 ja 3v3: Tilan laajentaminen + Tiiviys)
   · tmTvMuokkaus(doc, id, valinta)      → uusi jaksot-lista: vain rivin `konsepti` ja `joukkuekonsepti` muuttuvat; rivi puuttuu → virhe (ei luoda uutta)
   · tmTvTallenna(env, id, valinta)      → transaktio (lue valmennuslinja/teemat → tmTvMuokkaus → kirjoita jaksot); ei muokkaajan nimeä eikä uid:tä (pelaaja voi lukea dokumentin)
   · tmTvVoiMuokata(rooli, sa)           → vp, urheilutoimenjohtaja, SA (sama portti kuin Rules onKonseptiMuokkaaja)
   · tmTvPaneeli(c) / tmTvKasittele(env, id, avain) / tmTvRenderoi(env) / tmTvNappi(env, id, avain) (Master: #seasonTeemat, _mTvRender, _mTvTallenna) → Masterin kytkentä (paneeli joukkuekortin alle; napin käsittelijä)
   · tmTvHTML(tiedot, opts)              → lista + valinnat (kaikki kentät aina DOMissa, piilossa kunnes valinta avaa ne); tmTvMuutos(el) päivittää riippuvat kentät heti valinnasta
   · Nimet: fi = PM:n lyhyet nimet (LYHYT, 31.12.2026; kirjaston nimiä ei muuteta), sv = kirjaston ruotsinnos (TM_TT_SV, tavallisin kirjaimin); nimiFn(avain) → sv-nimi | null
   Dual-export: module.exports || window.TM_TEEMAVALINTA.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  function _esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function _req(g, f) { if (root && root[g]) return root[g]; try { return typeof require === 'function' ? require(f) : null; } catch (e) { return null; } }
  function _HP() { return _req('TM_HARJOITEPANKKI', './tm_harjoitepankki.js'); }
  function _TT() { if (root && root.TM_TT_JOUKKUE) return { TM_TT_JOUKKUE: root.TM_TT_JOUKKUE }; try { return typeof require === 'function' ? require('./tm_teknistaktiset.js') : null; } catch (e) { return null; } }
  function _t(opts) { return opts && typeof opts.t === 'function' ? opts.t : function (k) { return k; }; }
  var MAX = 2, EI_AIHETTA = '__ei_aihetta__';

  /* ── Joukkueen pelaaminen: linjan pelin vaiheet (K1/K2-brief 7.3). Taulukko on YHDESSÄ paikassa; jokainen aihe on päävaiheessa täsmälleen kerran. ── */
  var VAIHEET = [
    { avain: 'avaaminen', nimi: 'Avaaminen', aiheet: ['j_h1'], myos: [], vasta: 'avaamisen_esto' },
    { avain: 'rakentelu', nimi: 'Rakentelu', aiheet: ['j_h2', 'j_h3', 'j_h6'], myos: ['j_h4'], vasta: 'rakentelun_esto' },
    { avain: 'murtautuminen', nimi: 'Murtautuminen', aiheet: ['j_h4'], myos: [], vasta: 'murtautumisen_esto' },
    { avain: 'viimeistely', nimi: 'Viimeistely', aiheet: ['j_h5'], myos: [], vasta: 'viimeistelyn_esto' },
    { avain: 'avaamisen_esto', nimi: 'Avaamisen estäminen', aiheet: ['j_p6'], myos: [], vasta: 'avaaminen' },
    { avain: 'rakentelun_esto', nimi: 'Rakentelun estäminen', aiheet: ['j_p1', 'j_p2'], myos: ['j_p3', 'j_p6'], vasta: 'rakentelu' },
    { avain: 'murtautumisen_esto', nimi: 'Murtautumisen estäminen', aiheet: ['j_p3', 'j_p4', 'j_p5'], myos: ['j_p2'], vasta: 'murtautuminen' },
    { avain: 'viimeistelyn_esto', nimi: 'Viimeistelyn estäminen', aiheet: ['j_p7'], myos: [], vasta: 'viimeistely' },
    { avain: 'tilanteenvaihdot', nimi: 'Tilanteenvaihdot', aiheet: ['j_s1', 'j_s2'], myos: ['j_h6', 'j_p4'], vasta: null },
    { avain: 'erikoistilanteet', nimi: 'Erikoistilanteet', aiheet: ['j_e1', 'j_e2'], myos: [], vasta: null }
  ];
  /* 5v5 ja 3v3 (7.3.1): linja painottaa 1v1-pelaamista ja joukkueena vain kahta asiaa. */
  var VAIHEET_5V5 = [
    { avain: 'tilan_laajentaminen', nimi: 'Tilan laajentaminen', aiheet: ['j_h2'], myos: [], vasta: 'tiiviys' },
    { avain: 'tiiviys', nimi: 'Tiiviys', aiheet: [], myos: [], vasta: 'tilan_laajentaminen' }
  ];
  function _pienPeli(pm) { return /^(5v5|3v3)$/i.test(String(pm || '').trim()); }
  function tmTvVaiheet(pelimuoto) { return _pienPeli(pelimuoto) ? VAIHEET_5V5 : VAIHEET; }
  function _vaihe(avain) { var k = VAIHEET.concat(VAIHEET_5V5); for (var i = 0; i < k.length; i++) if (k[i].avain === avain) return k[i]; return null; }
  function tmTvVastateema(avain) { var v = _vaihe(avain); return v && v.vasta ? v.vasta : null; }

  /* Joukkueaiheet kirjastosta (TM_TT_JOUKKUE; avain = koodi pienillä: J-H2 → j_h2). */
  function _aihe(koodi) { return String(koodi || '').toLowerCase().replace(/-/g, '_'); }
  function tmTvLyhytNimi(nimi) { var s = String(nimi == null ? '' : nimi).trim().toLowerCase(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  /* PM:n lyhyet nimet (31.12.2026, HARJOITEPANKKI-briiffi PR 1d): näytetään fi-tilassa. Ruotsissa kirjaston nimi (TM_TT_SV) tavallisin kirjaimin. Kirjaston nimiä ei muuteta. */
  var LYHYT = { j_h1: 'Pelin avaus paineessa', j_h2: 'Ryhmitys ja tilan tasapaino', j_h3: 'Yhdessä eteneminen', j_h4: 'Ylivoiman luominen', j_h5: 'Viimeistely ja maalintekopaikat', j_h6: 'Valppaus hyökätessä',
    j_p1: 'Yhdessä puolustaminen', j_p2: 'Pelikeskustan tasapaino', j_p3: 'Varmistuslinja', j_p4: 'Alivoiman tasaaminen', j_p5: 'Paitsiolinjalla puolustaminen', j_p6: 'Joukkueprässi', j_p7: 'Boksin puolustaminen',
    j_s1: 'Hyökkäyksestä puolustukseen', j_s2: 'Puolustuksesta hyökkäykseen', j_e1: 'Hyökkäävät erikoistilanteet', j_e2: 'Puolustavat erikoistilanteet' };
  function _aiheTiedot() { var T = _TT(), o = {}; ((T && T.TM_TT_JOUKKUE) || []).forEach(function (x) { o[_aihe(x.koodi)] = x; }); return o; }
  /* Aiheen näyttönimi: sv-nimi (nimiFn) tavallisin kirjaimin, muuten PM:n lyhyt nimi, muuten kirjaston nimi tavallisin kirjaimin. */
  function tmTvAiheNimi(avain, nimiFn, kirjastonNimi) { var sv = typeof nimiFn === 'function' ? nimiFn(avain) : null; return sv ? tmTvLyhytNimi(sv) : (LYHYT[avain] || tmTvLyhytNimi(kirjastonNimi)); }
  function tmTvNimiLista() { var a = _aiheTiedot(); return Object.keys(a).sort().map(function (k) { return { avain: k, nimi: a[k].nimi, lyhyt: LYHYT[k] || tmTvLyhytNimi(a[k].nimi) }; }); }
  /* Vaiheen aiheet: päävaiheen aiheet + "löytyy myös täältä" (vain haku, ei muuta tallennusta); vain joukkueen pelimuotoon sopivat (pelimuoto-kenttä; tyhjä = kaikki). */
  function tmTvAiheet(vaihe, pelimuoto, nimiFn) {
    var v = _vaihe(vaihe), tied = _aiheTiedot(); if (!v) return [];
    var sopii = function (k) { var a = tied[k]; if (!a) return false; if (!pelimuoto || !Array.isArray(a.pelimuoto) || !a.pelimuoto.length) return true; return a.pelimuoto.indexOf(pelimuoto) >= 0; };
    return v.aiheet.map(function (k) { return { avain: k, paa: true }; }).concat(v.myos.map(function (k) { return { avain: k, paa: false }; }))
      .filter(function (x) { return sopii(x.avain); }).map(function (x) { return { avain: x.avain, nimi: tmTvAiheNimi(x.avain, nimiFn, tied[x.avain].nimi), paa: x.paa }; });
  }

  /* ── rivit ja tila ── */
  function tmTvRivit(kerros, joukkue) {
    var HP = _HP(), jaksot = kerros && kerros.hyvaksytty && Array.isArray(kerros.hyvaksytty.jaksot) ? kerros.hyvaksytty.jaksot : [];
    return jaksot.filter(function (r) { return r && r.id != null && HP.tmTeemariviOsuu(r, joukkue); })
      .sort(function (a, b) { return String(a.alkaa || '') < String(b.alkaa || '') ? -1 : String(a.alkaa || '') > String(b.alkaa || '') ? 1 : 0; });
  }
  function _eiAihetta(rivi) { var HP = _HP(), r = rivi && rivi.konsepti; return (Array.isArray(r) ? r : [r]).some(function (x) { return x != null && HP.tmHarjoiteKonsepti(String(x)).tila === 'ei_konseptia'; }); }
  function tmTvValittu(rivi, omat) { var HP = _HP(); return !!rivi && (HP.tmTeemanKonseptit(rivi, { omat: omat }).length > 0 || _eiAihetta(rivi)); }
  function tmTvYhteenveto(rivit, omat, t) {
    var f = typeof t === 'function' ? t : function (k) { return k; }, n = (rivit || []).filter(function (r) { return tmTvValittu(r, omat); }).length, yht = (rivit || []).length;
    return { valittu: n, yht: yht, teksti: yht ? n + '/' + yht + ' ' + f('valittu') : '' };
  }
  function tmTvEhdotus(rivi) { var HP = _HP(), h = rivi && rivi.teema ? HP.tmHarjoiteKonsepti(rivi.teema) : null; return h && h.avain ? { avain: h.avain, nimi: (HP.KONSEPTIT.filter(function (k) { return k[0] === h.avain; })[0] || [])[1] } : null; }
  function tmTvVoiMuokata(rooli, sa) { var K = _req('TM_KONSEPTI_RESOLVE', './tm_konsepti_resolve.js'); return !!(K && K.tmKonseptiVoiMuokata ? K.tmKonseptiVoiMuokata(rooli, sa) : (sa || ['vp', 'urheilutoimenjohtaja'].indexOf(String(rooli || '')) >= 0)); }

  /* ── tallennus: puhdas muokkaus + transaktio ── */
  /* valinta = { konsepti: ['y_h2' | EI_AIHETTA, …] (0–2), joukkuekonsepti: [{vaihe, aihe}, …] (0–2) }. Muut rivit ja kentät säilyvät sellaisinaan. */
  function _siisti(valinta) {
    var HP = _HP(), v = valinta || {}, k = [], j = [];
    (Array.isArray(v.konsepti) ? v.konsepti : []).forEach(function (x) {
      var a = x === EI_AIHETTA ? HP.EI_KONSEPTIA : String(x == null ? '' : x).trim(); if (!a) return;
      if (a !== HP.EI_KONSEPTIA && !HP.KONSEPTIT.some(function (z) { return z[0] === a; }) && !/^seura_/.test(a)) throw new Error('tm_teemavalinta: tuntematon aihe ' + a);
      if (k.indexOf(a) < 0) k.push(a);
    });
    if (k.indexOf(HP.EI_KONSEPTIA) >= 0 && k.length > 1) throw new Error('tm_teemavalinta: "Ei pelitilanteen aihetta" ei yhdisty aiheeseen');
    if (k.length > MAX) throw new Error('tm_teemavalinta: enintään ' + MAX + ' aihetta');
    (Array.isArray(v.joukkuekonsepti) ? v.joukkuekonsepti : []).forEach(function (x) {
      if (!x || !_vaihe(x.vaihe)) { if (x && x.vaihe) throw new Error('tm_teemavalinta: tuntematon vaihe ' + x.vaihe); return; }
      var aihe = x.aihe ? String(x.aihe) : null; if (aihe && !_aiheTiedot()[aihe]) throw new Error('tm_teemavalinta: tuntematon joukkueaihe ' + aihe);
      if (aihe) { var vv = _vaihe(x.vaihe); if (vv.aiheet.indexOf(aihe) < 0 && vv.myos.indexOf(aihe) < 0) throw new Error('tm_teemavalinta: aihe ' + aihe + ' ei kuulu vaiheeseen ' + x.vaihe); }
      if (!j.some(function (y) { return y.vaihe === x.vaihe && y.aihe === aihe; })) j.push({ vaihe: x.vaihe, aihe: aihe });
    });
    if (j.length > MAX) throw new Error('tm_teemavalinta: enintään ' + MAX + ' joukkueen pelaamisen valintaa');
    return { konsepti: k, joukkuekonsepti: j };
  }
  function tmTvMuokkaus(doc, id, valinta) {
    var jaksot = doc && Array.isArray(doc.jaksot) ? doc.jaksot : [], s = _siisti(valinta), loytyi = false;
    var uusi = jaksot.map(function (r) { if (r && r.id != null && String(r.id) === String(id)) { loytyi = true; return Object.assign({}, r, { konsepti: s.konsepti, joukkuekonsepti: s.joukkuekonsepti }); } return r; });
    if (!loytyi) throw new Error('tm_teemavalinta: teemariviä ei enää ole');
    return uusi;
  }
  /* env: { db, seuraId, vaihda? } → Promise<jaksot>. Transaktio: kaksi samanaikaista tallennusta eri riveille säilyvät molemmat (toinen yrittää uudelleen tuoreeseen dokumenttiin). */
  function tmTvTallenna(env, id, valinta) {
    var ref = env.db.collection('seurat').doc(env.seuraId).collection('valmennuslinja').doc('teemat');
    return env.db.runTransaction(function (tx) {
      return tx.get(ref).then(function (sn) {
        if (!sn.exists) throw new Error('tm_teemavalinta: teemadokumenttia ei ole');
        var d = sn.data(), jaksot = tmTvMuokkaus(d, id, valinta); tx.update(ref, { jaksot: jaksot }); return jaksot;
      });
    });
  }

  /* ── HTML ── */
  var _nimiFn = null;   // sv-nimifunktio (render → tmTvMuutos käyttää samaa)
  function _nayttoPv(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? (+m[3]) + '.' + (+m[2]) + '.' : ''; }
  function _valinta(arvo, nimi, sel, lisa) { return '<option value="' + _esc(arvo) + '"' + (sel ? ' selected' : '') + (lisa || '') + '>' + _esc(nimi) + '</option>'; }
  var KENTTA = 'width:100%;min-height:44px;font-size:13px;padding:8px 10px;border-radius:8px;border:.5px solid var(--border);background:var(--card);color:var(--ink);box-sizing:border-box';
  var LAB = 'display:block;font-size:12.5px;color:var(--ink2);margin:8px 0 4px';
  function _linjaTeksti(rivi, linja) {
    var l = (Array.isArray(linja) ? linja : []).filter(function (x) { return x && x.joukkue === rivi.joukkue && ((x.jakso && x.jakso === rivi.jakso) || (x.teema && x.teema === rivi.teema)); })[0];
    if (!l) return '';
    return (Array.isArray(l.taito_avainasiat) ? l.taito_avainasiat : []).concat(Array.isArray(l.taktiikka_avainasiat) ? l.taktiikka_avainasiat : []).filter(Boolean).join(' · ');
  }
  /* Pelaajan taidon nimi: fi = konseptin nimi, sv = kirjaston ruotsinnos (TM_TT_SV) tavallisin kirjaimin. */
  function _taitoNimi(avain, fi, nimiFn) { var sv = typeof nimiFn === 'function' ? nimiFn(avain) : null; return sv ? tmTvLyhytNimi(sv) : fi; }
  function _aiheOptiot(vaihe, pm, sel, koko, nimiFn) { return _valinta('', koko, !sel) + tmTvAiheet(vaihe, pm, nimiFn).map(function (a) { return _valinta(a.avain, a.nimi, sel === a.avain); }).join(''); }
  /* tiedot: { rivit, omat, pelimuoto, muokkaus, linja, tallennaFn, kayta, id, aiheNimi, luonnos:{<rivin id>:{t1,t2,j1v,j1a,j2v,j2a}}, avain (seura|joukkue) }; opts: { t } */
  function tmTvHTML(tiedot, opts) {
    var t = _t(opts), HP = _HP(), rivit = (tiedot && tiedot.rivit) || [], omat = (tiedot && tiedot.omat) || [], voi = !!(tiedot && tiedot.muokkaus), pm = tiedot && tiedot.pelimuoto, nf = tiedot && tiedot.aiheNimi;
    if (!rivit.length) return '';
    _nimiFn = nf || null;
    var y = tmTvYhteenveto(rivit, omat, t), vaiheet = tmTvVaiheet(pm), id = (tiedot && tiedot.id) || '_tv', koko = t('Koko vaihe'), dis = voi ? '' : ' disabled';
    var taitoOpt = function (sel) { return _valinta('', t('— ei valintaa —'), !sel) + _valinta(EI_AIHETTA, t('Ei pelitilanteen aihetta'), sel === EI_AIHETTA)
      + HP.KONSEPTIT.map(function (k) { return _valinta(k[0], _taitoNimi(k[0], k[1], nf), sel === k[0]); }).join('') + omat.filter(function (c) { return c && c.avain && c.nimi && !HP.KONSEPTIT.some(function (k) { return k[0] === c.avain; }); }).map(function (c) { return _valinta(c.avain, c.nimi, sel === c.avain); }).join(''); };
    var vaiheOpt = function (sel) { return _valinta('', t('— ei valintaa —'), !sel, ' data-vasta=""') + vaiheet.map(function (v) { var vt = tmTvVastateema(v.avain), vv = vt ? _vaihe(vt) : null; return _valinta(v.avain, t(v.nimi), sel === v.avain, ' data-vasta="' + _esc(vv ? t(vv.nimi) : '') + '"'); }).join(''); };
    var osa = function (k, nimi, sisalto, nakyy) { return '<div data-tv-osa="' + k + '" style="display:' + (nakyy ? 'block' : 'none') + '"><label style="' + LAB + '">' + _esc(t(nimi)) + '</label>' + sisalto + '</div>'; };
    var sel = function (k, optiot) { return '<select data-tv-kentta="' + k + '" onchange="TM_TEEMAVALINTA.tmTvMuutos(this)" style="' + KENTTA + '"' + dis + '>' + optiot + '</select>'; };
    var rivitHTML = rivit.map(function (r) {
      var lk = tiedot.luonnos && tiedot.luonnos[r.id], kons = HP.tmTeemanKonseptit(r, { omat: omat }), ei = _eiAihetta(r), val = ei ? [EI_AIHETTA] : kons, jk = Array.isArray(r.joukkuekonsepti) ? r.joukkuekonsepti : [];
      var v = lk ? { t1: lk.t1 || '', t2: lk.t2 || '', j1v: lk.j1v || '', j1a: lk.j1a || '', j2v: lk.j2v || '', j2a: lk.j2a || '' } : { t1: val[0] || '', t2: val[1] || '', j1v: (jk[0] && jk[0].vaihe) || '', j1a: (jk[0] && jk[0].aihe) || '', j2v: (jk[1] && jk[1].vaihe) || '', j2a: (jk[1] && jk[1].aihe) || '' };
      var eh = !tmTvValittu(r, omat) ? tmTvEhdotus(r) : null, linja = _linjaTeksti(r, tiedot.linja), rid = _esc(id + '_' + r.id), vt1 = v.j1v ? tmTvVastateema(v.j1v) : null, vv1 = vt1 ? _vaihe(vt1) : null;
      return '<div data-tv-rivi="' + _esc(r.id) + '" data-tv-valittu="' + (tmTvValittu(r, omat) ? '1' : '0') + '" style="border:.5px solid var(--border);border-radius:10px;padding:12px 14px;margin-top:10px;background:var(--card)">'
        + '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><b style="font-size:13.5px;color:var(--ink)">' + _esc(r.teema || '') + '</b><span style="font-size:12.5px;color:var(--ink2)">' + _esc(_nayttoPv(r.alkaa)) + '–' + _esc(_nayttoPv(r.paattyy)) + '</span></div>'
        + (linja ? '<div style="font-size:12.5px;color:var(--ink2);margin-top:4px">' + _esc(t('Seuran linjassa')) + ': ' + _esc(linja) + '</div>' : '')
        + (eh ? '<div data-tv-ehdotus style="font-size:12.5px;margin-top:6px;color:var(--ink)">' + _esc(t('Ehdotus')) + ': ' + _esc(_taitoNimi(eh.avain, eh.nimi, nf)) + (voi ? ' <button type="button" onclick="' + _esc(tiedot.kayta || '') + '(\'' + _esc(r.id) + '\',\'' + _esc(eh.avain) + '\')" style="min-height:44px;font-size:12.5px;padding:0 14px;border-radius:8px;border:.5px solid var(--teal);background:transparent;color:var(--teal);cursor:pointer">' + _esc(t('Käytä')) + '</button>' : '') + '</div>' : '')
        + osa('t1', 'Mitä harjoitellaan', sel('t1', taitoOpt(v.t1)), true) + osa('t2', 'Lisää toinen', sel('t2', taitoOpt(v.t2)), !!v.t1 && v.t1 !== EI_AIHETTA)
        + osa('j1v', 'Joukkueen pelaaminen', sel('j1v', vaiheOpt(v.j1v)), true)
        + osa('j1a', 'Aihe', sel('j1a', _aiheOptiot(v.j1v, pm, v.j1a, koko, nf)), !!v.j1v)
        + '<div data-tv-vasta data-tv-vasta-otsikko="' + _esc(t('Vastateema')) + '" style="font-size:12.5px;color:var(--ink2);margin-top:4px;display:' + (vv1 ? 'block' : 'none') + '">' + (vv1 ? _esc(t('Vastateema')) + ': ' + _esc(t(vv1.nimi)) : '') + '</div>'
        + osa('j2v', 'Lisää toinen', sel('j2v', vaiheOpt(v.j2v)), !!v.j1v) + osa('j2a', 'Aihe', sel('j2a', _aiheOptiot(v.j2v, pm, v.j2a, koko, nf)), !!v.j2v)
        + (voi ? '<div style="margin-top:10px"><button type="button" data-tv-tallenna id="' + rid + '" onclick="' + _esc(tiedot.tallennaFn || '') + '(\'' + _esc(r.id) + '\')" style="min-height:44px;font-size:13px;font-weight:600;padding:0 16px;border-radius:8px;border:.5px solid var(--teal);background:var(--teal);color:var(--bg);cursor:pointer">' + _esc(t('Tallenna')) + '</button></div>' : '') + '</div>';
    }).join('');
    return '<div data-tv-lista data-tv-pm="' + _esc(pm || '') + '" data-tv-koko="' + _esc(koko) + '" data-tv-avain="' + _esc((tiedot && tiedot.avain) || '') + '" style="background:var(--card);border:.5px solid var(--border);border-radius:12px;padding:14px 16px;margin-bottom:24px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline"><div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink3)">' + _esc(t('Jakson teemat')) + '</div><div data-tv-tila style="font-size:12.5px;color:var(--ink2)">' + _esc(y.teksti) + '</div></div>'
      + (voi ? '' : '<div style="font-size:12.5px;color:var(--ink2);margin-top:6px">' + _esc(t('Valinnan tekee valmennuspäällikkö.')) + '</div>') + rivitHTML + '</div>';
  }
  /* Valinnan muutos → riippuvat kentät heti (ei vasta tallennuksen jälkeen): Lisää toinen avautuu, vaiheen vaihto rakentaa aihelistan uudelleen ja tyhjentää sopimattoman aiheen, vastateema päivittyy. */
  function tmTvMuutos(el) {
    var rivi = el.closest('[data-tv-rivi]'), lista = el.closest('[data-tv-lista]'); if (!rivi || !lista) return;
    var pm = lista.getAttribute('data-tv-pm') || null, koko = lista.getAttribute('data-tv-koko') || '', n = el.getAttribute('data-tv-kentta');
    var os = function (k) { return rivi.querySelector('[data-tv-osa="' + k + '"]'); }, ke = function (k) { return rivi.querySelector('[data-tv-kentta="' + k + '"]'); };
    var nayta = function (k, on) { var o = os(k); if (o) o.style.display = on ? 'block' : 'none'; if (!on && ke(k)) ke(k).value = ''; };
    var aihelista = function (aK, vaihe) { var s = ke(aK); if (s) s.innerHTML = _aiheOptiot(vaihe, pm, '', koko, _nimiFn); nayta(aK, !!vaihe); };
    if (n === 't1') { var v = el.value; nayta('t2', !!v && v !== EI_AIHETTA); if (ke('t2') && ke('t2').value && ke('t2').value === v) ke('t2').value = ''; }
    else if (n === 't2') { if (ke('t1') && el.value && el.value === ke('t1').value) el.value = ''; }
    else if (n === 'j1v' || n === 'j2v') {
      aihelista(n === 'j1v' ? 'j1a' : 'j2a', el.value);
      if (n === 'j1v') {
        var o = el.options[el.selectedIndex], vs = rivi.querySelector('[data-tv-vasta]'), vt = o ? o.getAttribute('data-vasta') : '';
        if (vs) { vs.textContent = vt ? vs.getAttribute('data-tv-vasta-otsikko') + ': ' + vt : ''; vs.style.display = vt ? 'block' : 'none'; }
        nayta('j2v', !!el.value); if (!el.value) aihelista('j2a', '');
      } 
    }
  }
  /* Lomakkeen kentät → valinta (DOM-lukija, injektoitu: get(n) → arvo). */
  function tmTvLue(get) {
    var t = [get('t1'), get('t2')].filter(Boolean), j = [['j1v', 'j1a'], ['j2v', 'j2a']].map(function (p) { return { vaihe: get(p[0]) || '', aihe: get(p[1]) || null }; }).filter(function (x) { return x.vaihe; });
    return { konsepti: t[0] === EI_AIHETTA ? [EI_AIHETTA] : t, joukkuekonsepti: j };
  }
  /* Kaikkien rivien lomaketila (säilytetään tallentamattomat valinnat uudelleenpiirrossa). */
  function tmTvKuvaa(lista) {
    var o = {}; Array.prototype.forEach.call(lista.querySelectorAll('[data-tv-rivi]'), function (r) { var x = {}; ['t1', 't2', 'j1v', 'j1a', 'j2v', 'j2a'].forEach(function (k) { var e = r.querySelector('[data-tv-kentta="' + k + '"]'); x[k] = e ? e.value : ''; }); o[r.getAttribute('data-tv-rivi')] = x; }); return o;
  }

  /* ── Masterin kytkentä (Master vain kutsuu; logiikka täällä, kasvukatto). ── */
  /* Paneeli joukkueen kortin alle: c = { teemat, linja, joukkue:{id,nimi}, pelimuoto, rooli, sa, omat, t, fn, id, aiheNimi, luonnos, avain }. Tyhjä lista → ''. */
  function tmTvPaneeli(c) {
    c = c || {}; var rivit = tmTvRivit(c.teemat, c.joukkue); if (!rivit.length) return '';
    return tmTvHTML({ rivit: rivit, omat: c.omat || [], pelimuoto: c.pelimuoto, muokkaus: tmTvVoiMuokata(c.rooli, c.sa), linja: c.linja && Array.isArray(c.linja.rivit) ? c.linja.rivit : [], tallennaFn: c.fn, kayta: c.fn, id: c.id, aiheNimi: c.aiheNimi, luonnos: c.luonnos, avain: c.avain }, { t: c.t });
  }
  /* Napin käsittelijä: lukee lomakkeen (env.doc), tarkistaa että teemat on luettu SAMASTA seurasta (SA:n seuranvaihto), tallentaa transaktiolla, päivittää näkymän.
     avain annettu = "Käytä" ehdotukselle (vain pelaajan taito; joukkueen pelaamisen valinta säilyy). env: { doc, db, seuraId, teematSeura(), t, toast, paivita(id) } */
  function tmTvKasittele(env, id, avain) {
    var t = _t(env), rivi = env.doc.querySelector('[data-tv-rivi="' + String(id).replace(/"/g, '') + '"]');
    var ilm = function (k, tyyppi) { if (typeof env.toast === 'function') env.toast(t(k), tyyppi); };
    if (typeof env.teematSeura === 'function' && env.teematSeura() !== env.seuraId) { ilm('Teemat on luettu toisesta seurasta — päivitä sivu', 'error'); return typeof env.paivita === 'function' ? Promise.resolve(env.paivita(null)) : Promise.resolve(null); }
    var get = function (n) { var e = rivi && rivi.querySelector('[data-tv-kentta="' + n + '"]'); return e ? e.value : ''; };
    var valinta = tmTvLue(get); if (avain) valinta = { konsepti: [avain], joukkuekonsepti: valinta.joukkuekonsepti };
    return tmTvTallenna({ db: env.db, seuraId: env.seuraId }, id, valinta).then(function () { ilm('Valinta tallennettu', 'ok'); return typeof env.paivita === 'function' ? env.paivita(id) : null; },
      function (e) { ilm(/ei enää ole/.test(String(e && e.message)) ? 'Teemariviä ei enää ole — päivitä sivu' : 'Valintaa ei voitu tallentaa — tarkista oikeutesi tai yritä uudelleen', 'error'); return null; });
  }
  /* Masterin ympäristö (Master antaa vain sen, minkä vain Master tietää: m = { w: window, db, seuraId, demo, joukkue, joukkueDoc(), rooli, sa, t, toast, lataaTeemat(uusi) }).
     Seurakohtainen välimuisti: w._mTeemat/_mLinja kantavat seuran (w._mTeematSeura/_mLinjaSeura); toisen seuran data ei koskaan näy eikä tallennu. */
  function tmTvEnv(m) {
    var w = m.w, sama = function (k) { return w[k] === m.seuraId; };
    return { doc: w.document, db: m.db, seuraId: m.seuraId, demo: m.demo, joukkue: m.joukkue, joukkueDoc: m.joukkueDoc, rooli: m.rooli, sa: m.sa, t: m.t, toast: m.toast,
      lataaTeemat: function (uusi) { if (uusi || (w._mTeematSeura !== undefined && !sama('_mTeematSeura'))) { w._mTeemat = undefined; w._mTeemaLupaus = null; } return m.lataaTeemat(uusi === true); },
      lataaLinja: function () { if (sama('_mLinjaSeura') || !m.db || !m.seuraId) return Promise.resolve(); var s0 = m.seuraId; return m.db.collection('seurat').doc(s0).collection('valmennuslinja').doc('joukkueharjoittelu').get().then(function (d) { w._mLinja = d.exists ? d.data() : null; w._mLinjaSeura = s0; }, function () { w._mLinja = null; w._mLinjaSeura = s0; }); },
      teemat: function () { return sama('_mTeematSeura') ? w._mTeemat : undefined; }, teematSeura: function () { return w._mTeematSeura; }, linja: function () { return sama('_mLinjaSeura') ? w._mLinja : null; },
      lahde: function (jd) { return w.TM_KALENTERI_TAYTTO.tmKalTeemaLahde(jd, m.seuraId, w._mTeemat); },
      aiheNimi: function (a) { var S = typeof w.tmNykyinenKieli === 'function' && w.tmTtSv ? w.tmTtSv(w.tmNykyinenKieli()) : null; return S && S.paalla ? S.ttSv(a, 'nimi') : null; } };
  }
  /* Masterin kutsut (Master viittaa libiin vasta kutsuhetkellä, ei latauksessa: vaiheen 2 lib). env() palauttaa tuoreen ympäristön (tmTvEnv).
     tmTvRenderoi: piirtää listan #seasonTeemat-konttiin (ilman Kenttä-lippua); tallentamattomat valinnat säilyvät (paitsi tallennetun rivin; toisen seuran/joukkueen piirto ei peri niitä). tmTvNappi: Tallenna / Käytä (id, avain). */
  function tmTvRenderoi(env, valmisId) {
    var e = env(), el = e.doc.getElementById('seasonTeemat'); if (!el) return Promise.resolve();
    if (e.demo || !e.seuraId || !e.joukkue) { el.innerHTML = ''; return Promise.resolve(); }
    return Promise.all([e.lataaTeemat(false), e.lataaLinja()]).then(function () {
      var e2 = env(), jd = e2.joukkueDoc(), el2 = e2.doc.getElementById('seasonTeemat'); if (!el2) return;
      var avain = e2.seuraId + '|' + (jd && jd.id != null ? jd.id : e2.joukkue), vanha = el2.querySelector('[data-tv-lista]'), luonnos = null;
      if (vanha && vanha.getAttribute('data-tv-avain') === avain) { luonnos = tmTvKuvaa(vanha); if (valmisId != null) delete luonnos[valmisId]; }
      el2.innerHTML = tmTvPaneeli({ teemat: e2.teemat(), linja: e2.linja(), joukkue: { id: jd && jd.id != null ? jd.id : null, nimi: (jd && jd.nimi) || e2.joukkue }, pelimuoto: jd && jd.pelimuoto, rooli: e2.rooli, sa: e2.sa, omat: (e2.lahde(jd) || {}).omat || [], aiheNimi: e2.aiheNimi, t: e2.t, fn: '_mTvTallenna', id: 'mtv', luonnos: luonnos, avain: avain });
    }, function () { var el3 = env().doc.getElementById('seasonTeemat'); if (el3) el3.innerHTML = ''; });
  }
  function tmTvNappi(env, id, avain) {
    var e = env(); return tmTvKasittele({ doc: e.doc, db: e.db, seuraId: e.seuraId, teematSeura: e.teematSeura, t: e.t, toast: e.toast, paivita: function (tallennettu) { return Promise.resolve(e.lataaTeemat(true)).then(function () { return tmTvRenderoi(env, tallennettu); }); } }, id, avain);
  }
  var API = { EI_AIHETTA: EI_AIHETTA, MAX: MAX, VAIHEET: VAIHEET, VAIHEET_5V5: VAIHEET_5V5, LYHYT: LYHYT, tmTvVaiheet: tmTvVaiheet, tmTvAiheet: tmTvAiheet, tmTvVastateema: tmTvVastateema, tmTvLyhytNimi: tmTvLyhytNimi, tmTvAiheNimi: tmTvAiheNimi, tmTvNimiLista: tmTvNimiLista, tmTvRivit: tmTvRivit, tmTvValittu: tmTvValittu, tmTvYhteenveto: tmTvYhteenveto, tmTvEhdotus: tmTvEhdotus,
    tmTvVoiMuokata: tmTvVoiMuokata, tmTvMuokkaus: tmTvMuokkaus, tmTvTallenna: tmTvTallenna, tmTvHTML: tmTvHTML, tmTvMuutos: tmTvMuutos, tmTvLue: tmTvLue, tmTvKuvaa: tmTvKuvaa, tmTvPaneeli: tmTvPaneeli, tmTvKasittele: tmTvKasittele, tmTvEnv: tmTvEnv, tmTvRenderoi: tmTvRenderoi, tmTvNappi: tmTvNappi };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) root.TM_TEEMAVALINTA = API;
})(typeof window !== 'undefined' ? window : this);
