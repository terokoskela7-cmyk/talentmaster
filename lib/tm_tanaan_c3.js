/* ════════════════════════════════════════════════════════════════════════
   tm_tanaan_c3.js — TÄNÄÄN C3 (.briefit/CODE_BRIEF_ALOITUSSIVU_JA_VALINTA.md "C: päätökset selvityksen jälkeen" → C3; mallit AB, Uusi, Sunnuntai). PURE: ei Firebasea, ei DOM:ia.
   Pelaajan Tänään-sivun uusi asettelu. VAIN Kenttä-lipun takana (rA1Kentta); lippu pois → rA1() tavu tavulta ennallaan, tätä ei käytetä.
   Sivu kokoaa valmiit lohkot (klippi, Sunnuntai-kysymykset, jakson valinta, päivän treeni, kehu) järjestykseen; lohkojen oma logiikka pysyy omissa libeissään.
   · tmC3Tila(p, f)        → x (tmTanaanTila + osat + viikon osa + vahvuus pelaajan kielellä) — sama laskenta Tänään- ja Minä-sivulle
   · tmC3HTML(c)           → koko sivu. Järjestys: päivä+nimi · "Viikko N" + aihe · klippi · [jakson päätös] · kenttä + vahvuus · "Tällä viikolla" + valinta · päivän treeni (yksi täytetty nappi)
                             · jakson valinnan kortti · perutut (tänään/huomenna) · seuraava tapahtuma (Tulossa / En pääse) · kehu · linkkirivi (Pallo joka päivä · Lisää mennyt päivä · kehityskortti)
     Sunnuntai + avoimet kysymykset: otsikko "Miten viikko meni?" + kysymykset + tapahtumarivi (treeni ilmestyy vastauksen jälkeen: yksi täytetty nappi).
     Uusi pelaaja (ei jaksoa): "Oma kenttä" + kenttä ilman aluetta + "Siihen asti" + treeni.
   · tmC3KenttaSpec        → tm_kentta-spec: alue (jos valmentaja on merkinnyt) + reitti + jakson viikot; ILMAN ALUETTA kenttä, "nyt"-piste ja viikot (aluetta ei arvata eikä keksitä).
   · tmC3Seuraava / tmC3TapahtumaHTML / tmC3Peruttu / tmC3MeistaLkm / tmC3OsatHTML
   §7.22: ei lukuja eikä vertailua. Ei tekstiä alle 12,5 px, kosketuskohteet ≥ 44 px, ei emojeja, tokenit. Teksti c.t:n läpi (tm_lang pelaaja-avaimet tan_* / tanaan_*), fi-oletus tässä.
   Dual-export: module.exports || window.TM_TANAAN_C3.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var OLETUS = {
    valinta_talla_viikolla_sinun: 'Tällä viikolla · sinun valintasi',
    tan_aihe: '{aihe} · {n} viikon jakso', tan_tulossa: 'Tulossa', tan_en_paase: 'En pääse', tan_tap_tanaan: 'Tänään {klo} · {paikka}', tan_tap_huomenna: 'Huomenna {klo} · {paikka}', tan_tap_muu: '{pv} {klo} · {paikka}',
    tan_uusi_otsikko: 'Ensimmäinen viikkosi sovelluksessa', tan_uusi_vahvuus: 'Valmentaja merkitsee tähän vahvuutesi, kun on nähnyt pelejäsi.', tan_sun_otsikko: 'Miten viikko meni?', tan_sun_ohje: 'Valmentajasi näkee vastaukset.',
    tan_osa_nyt: 'tällä viikolla', tan_peruttu_tanaan: 'Peruttu tänään klo {klo}: {nimi}', tan_peruttu_huomenna: 'Peruttu huomenna klo {klo}: {nimi}', tanaan_siihen_asti: 'Siihen asti', tanaan_uusi_ohje: 'Pelaa, kokeile ja tee päivän treeni.', tanaan_lepo: 'Tänään lepopäivä',
    tan_viikko: 'Viikko', tan_oma_kentta: 'Oma kenttä', tan_vahvuutesi: 'Vahvuutesi', nyt: 'nyt', pallo_joka_paiva: 'Pallo joka päivä', takautuva_linkki: 'Lisää mennyt päivä', oma_kehityskorttisi: 'Oma kehityskorttisi', kirjaa_tehdyksi: 'Kirjaa tehdyksi', n_pv: '{n} pv', n_uutta: '{n} uutta',
    tan_aihe_paikka: '{aihe} · {n} viikon jakso · {pelipaikka}', tan_moi: 'Moi, {nimi}!', tan_viikon_tehtava: 'Tässä on viikon tehtävä.', tan_osa_nakyy: 'näkyy pelissä', tan_osa_harjoittelet: 'harjoittelet'
  };
  function _esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function _t(c, k, m) {
    var v = (c && typeof c.t === 'function') ? c.t(k) : k; v = (v && v !== k && v !== 'pelaaja.' + k) ? v : OLETUS[k]; if (v == null) v = k;
    if (m) Object.keys(m).forEach(function (a) { v = String(v).split('{' + a + '}').join(m[a]); });
    return v;
  }
  function _req(g, f) { try { return (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(f) : (root && root[g]); } catch (e) { return root && root[g]; } }
  function _iso(d) { var z = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  function _cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function _klo(d, kieli) { var z = function (n) { return (n < 10 ? '0' : '') + n; }; return z(d.getHours()) + (kieli === 'fi' || !kieli ? '.' : ':') + z(d.getMinutes()); }

  /* ── tila ── x = tmTanaanTila + osat + viikon osa; f = { K (TM_TANAAN_KENTTA), tanaan, konseptiNimi, taitoNimi, kaanon, pelaajaTeksti, viikonOsa (TM_VIIKON_OSA) } */
  function tmC3Tila(p, f) {
    var K = f.K, x = K.tmTanaanTila(p, { tanaan: f.tanaan, konseptiNimi: f.konseptiNimi, alkamaton: 'piilota' }), jf = p && p.jaksofokus, jakso = x.tila === 'jakso' || x.tila === 'sunnuntai';
    if (x.vahvuus && f.taitoNimi) x.vahvuus = f.taitoNimi(x.vahvuus);
    var kaikki = jakso ? K.tmTanaanOsat(jf, { kaanon: f.kaanon, pelaajaTeksti: f.pelaajaTeksti, max: 26 }) : [];
    x.viikonOsa = (jakso && f.viikonOsa) ? f.viikonOsa.tmViikonOsaPelaajalle(jf, kaikki, f.tanaan) : null; x.osat = K.tmOsatPelaajalle(kaikki, x.viikonOsa);
    var oa = (jakso && jf.osa_arviot && jf.konsepti_avain && jf.osa_arviot[jf.konsepti_avain]) || {};   // C4 (Showcase): KAIKKI osat sanallisella tilalla — viikon osa 'nyt' · valmentajan arvioima itsenäisesti (3) 'nakyy' · muut 'harjoittelet'; ei tasoja eikä lukuja
    x.kaikki = kaikki.map(function (o) { return { k: o.k, teksti: o.teksti, tila: o.k === x.viikonOsa ? 'nyt' : (o.koodi && oa[o.koodi] === 3 ? 'nakyy' : 'harjoittelet') }; });
    return x;
  }

  /* ── kenttä: alue vain jos valmentaja on sen merkinnyt (area = tmKenttaPelaajalle tai null); reitti + jakson viikot jaksolla ── */
  function tmC3KenttaSpec(x, area) {
    var jakso = x && (x.tila === 'jakso' || x.tila === 'sunnuntai') && x.viikko && x.kesto_vk > 0;
    var s = area ? Object.assign({}, area) : { koko: 'puoli', ilmanAluetta: true, ase: null, reitti: null, viikot: null, osat: [], historia: [], lempipaikka: null, vaihtoehdot: null };
    if (jakso) { s.reitti = s.reitti || { loppu: 'kausitavoite' }; s.viikot = s.viikot || { n: x.kesto_vk, tehty: Math.max(0, Math.min(x.kesto_vk, x.viikko.n - 1)), valmis: false }; s.nytMerkki = true; }
    return s;
  }

  /* Kentän rajaus (malli AB: viewBox 0 20 390 222, valinnan kanssa 0 46 390 196): kenttä piirretään kokonaisena ja kehys LEIKKAA sen — ei litistetä. Sama korkeus tyhjälle ja täytetylle kentälle (oletusalue + reitti mahtuvat täsmälleen; vain valmentajan epätavallinen alue/reitti kasvattaa);
     y0 seuraa sisältöä (alue, reitin loppu), ettei mikään jää rajauksen ulkopuolelle. Yksiköt = tm_kentta (leveys 100, puolikentän pituus 84). */
  var LOPPU_Y = { maali: 8, kaveri: 24, kausitavoite: 30 }, KOKO_H = 84, RAJAUS_H = 55;
  function tmC3Rajaus(spec) {
    var h = RAJAUS_H, ylin = 30, alin = 74, a = spec && spec.ase && spec.ase.alue;
    if (a && isFinite(+a.y) && isFinite(+a.h) && !(spec && spec.ilmanAluetta)) { ylin = Math.min(ylin, +a.y); alin = Math.max(alin, +a.y + +a.h + 2); }
    if (spec && spec.reitti && LOPPU_Y[spec.reitti.loppu] != null) ylin = Math.min(ylin, LOPPU_Y[spec.reitti.loppu]);
    var y0 = Math.max(0, Math.min(KOKO_H - h, ylin - 5)); if (alin - y0 > h) h = Math.min(KOKO_H - y0, alin - y0);
    return { y0: Math.round(y0 * 100) / 100, h: Math.round(h * 100) / 100 };
  }
  function _kentanKehys(html, r) {
    return '<div data-c3-kehys style="box-sizing:content-box;position:relative;overflow:hidden;aspect-ratio:100/' + r.h + ';border-top:1.5px solid var(--chalk);border-bottom:1.5px solid var(--chalk)"><div style="margin-top:-' + r.y0 + '%">' + html + '</div></div>';
  }

  /* ── tapahtumat ── */
  function tmC3Seuraava(kal, nyt) {
    if (!Array.isArray(kal)) return null; var t0 = (nyt || new Date()).getTime() - 60 * 60000;
    var l = kal.filter(function (e) { return e && e._d && e._d.getTime() >= t0 && e.tila !== 'peruttu' && e.tila !== 'peruutettu' && e.poistettu !== true && e.tyyppi !== 'seuran_tauko'; });
    return l.length ? l[0] : null;
  }
  function _paivaEro(d, nyt) { var a = new Date(nyt.getFullYear(), nyt.getMonth(), nyt.getDate()), b = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return Math.round((b - a) / 86400000); }
  function _tapT(c, d, paikka) {
    var ero = _paivaEro(d, c.nyt || new Date()), k = ero === 0 ? 'tan_tap_tanaan' : ero === 1 ? 'tan_tap_huomenna' : 'tan_tap_muu';
    var s = _t(c, k, { klo: _klo(d, c.kieli), paikka: paikka || '', pv: (typeof c.vkopv === 'function' ? c.vkopv(d.getDay()) + ' ' + d.getDate() + '.' + (d.getMonth() + 1) + '.' : '') });
    return paikka ? s : s.replace(/\s*·\s*$/, '').replace(/\s*·\s*\{paikka\}/, '');
  }
  var NAPPI = 'min-height:44px;padding:0 14px;border-radius:4px;font:600 14px/1.2 var(--font-b,inherit);cursor:pointer;';
  function tmC3TapahtumaHTML(ev, c) {
    if (!ev || !ev._d) return ''; var esc = c.esc || _esc, s = ev._omaSaatavuus || null, fn = (c.fn && c.fn.rsvp) || '_p7MerkitseLasna';
    var b = function (val, k) { var on = s === val; return '<button type="button" data-c3-rsvp="' + val + '" aria-pressed="' + (on ? 'true' : 'false') + '" onclick="' + esc(fn + '(' + JSON.stringify(String(ev.id)) + ",'" + val + "')") + '" style="' + NAPPI + (on ? 'background:rgba(40,176,144,.16);border:1px solid var(--teal-d);color:var(--text)' : 'background:transparent;border:1px solid var(--border3,var(--border2));color:var(--ink2)') + '">' + esc(_t(c, k)) + '</button>'; };
    return '<div data-c3-tapahtuma="' + esc(ev.id) + '" style="margin:14px 20px 0;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap"><div style="min-width:0;flex:1 1 160px"><div style="font-size:13px;color:var(--ink2);overflow-wrap:anywhere">' + esc(_tapT(c, ev._d, ev.paikka)) + '</div>'
      + '<div style="margin-top:2px;font-size:16px;font-weight:600;color:var(--text);overflow-wrap:anywhere">' + esc(ev.nimi || c.nimeton || '') + '</div></div><div style="display:flex;gap:6px">' + b('tulossa', 'tan_tulossa') + b('estynyt', 'tan_en_paase') + '</div></div>';
  }
  /* Perutut tapahtumat, jotka olisivat olleet tänään tai huomenna (päivä + kellonaika). Kuittaamaton, vielä näkyvä ilmoitus; enintään kolme. c: { notif, kalenteri, nyt, kuitatut, t } */
  function tmC3Peruttu(c) {
    var I = c.ilm || _req('TM_KALENTERI_ILM', './tm_kalenteri_ilmoitus.js'), nyt = c.nyt || new Date(), ulos = []; if (!I || !Array.isArray(c.notif)) return ulos;
    c.notif.forEach(function (n) {
      if (!n || n.tyyppi !== 'peruttu') return; var r = I.tmIlmoitusRivi(n, c.kalenteri, nyt, c.t, c.kuitatut || []); if (!r.nakyvissa || !r.pvm) return;
      var ero = _paivaEro(r.pvm, nyt); if (ero < 0 || ero > 1) return;
      var nimi = (n.ilmoitus && n.ilmoitus.nimi) || String(r.runko || n.teksti || '').replace(/^[^:]*:\s*/, ''); ulos.push({ nimi: nimi, d: r.pvm, huomenna: ero === 1, id: n.id });
    });
    ulos.sort(function (a, b) { return a.d - b.d; }); return ulos.slice(0, 3);
  }
  function _peruttuHTML(rivit, c) {
    if (!rivit.length) return ''; var esc = c.esc || _esc;
    return '<div data-c3-peruttu style="margin:14px 20px 0">' + rivit.map(function (r) { return '<div style="font-size:14px;color:var(--amber,var(--ink2));line-height:1.4;overflow-wrap:anywhere">' + esc(_t(c, r.huomenna ? 'tan_peruttu_huomenna' : 'tan_peruttu_tanaan', { klo: _klo(r.d, c.kieli), nimi: r.nimi })) + '</div>'; }).join('') + '</div>';
  }
  /* Meistä-välilehden merkki: lukemattomat ilmoitukset (näkyvät, kuittaamattomat) (valmentajan viestit näkyvät otsikon "N uutta" -merkissä). */
  function tmC3MeistaLkm(c) {
    var I = c.ilm || _req('TM_KALENTERI_ILM', './tm_kalenteri_ilmoitus.js'), nyt = c.nyt || new Date(), n = 0; if (c.kalenteri === null) return 0;   // ilmoitukset vasta kalenterin kanssa (kuten lista)
    (Array.isArray(c.notif) ? c.notif : []).forEach(function (x) { if (!x || x.luettu) return; var r = I ? I.tmIlmoitusRivi(x, c.kalenteri, nyt, c.t, c.kuitatut || []) : { nakyvissa: true }; if (r.nakyvissa) n++; });
    return n;
  }

  /* ── osat (ydinasiat) — Minä-sivulle: viikon osa korostettuna ── */
  function tmC3OsatHTML(x, c) {
    if (!x || !x.osat || !x.osat.length) return ''; var esc = c.esc || _esc;
    return '<div data-c3-osat style="margin:14px 20px 0">' + x.osat.map(function (o) {
      var fokus = x.viikonOsa === o.k;
      return '<div data-c3-osa="' + esc(o.k) + '"' + (fokus ? ' data-c3-fokus' : '') + ' style="display:flex;gap:10px;align-items:baseline;padding:8px 10px;border-top:.5px solid var(--border);border-left:3px solid ' + (fokus ? 'var(--teal)' : 'transparent') + '"><span style="font-family:var(--font-k);font-size:13px;font-weight:600;color:var(--teal-d);flex:0 0 14px">' + esc(o.k) + '</span><span style="font-size:14px;color:var(--text);line-height:1.4;overflow-wrap:anywhere">' + esc(o.teksti) + (fokus ? ' <span style="font-size:13px;color:var(--ink2)">· ' + esc(_t(c, 'tan_osa_nyt')) + '</span>' : '') + '</span></div>';
    }).join('') + '</div>';
  }

  /* "Ensimmäinen viikkosi sovelluksessa" vain jos pelaajalla ei ole aiempia jaksoja eikä yli 7 päivää vanhoja kirjauksia. Kirjaukset eivät vielä ladattu (vanhinKirjaus === undefined) → ei väitetä mitään.
     c: { paiva 'YYYY-MM-DD', vanhinKirjaus (ISO | null = ei kirjauksia | undefined = ei tiedossa), jaksoja (aiempien jaksojen lkm) } */
  function tmC3EnsimmainenViikko(c) {
    if (!c || c.vanhinKirjaus === undefined || Number(c.jaksoja) > 0) return false;
    if (c.vanhinKirjaus === null) return true; var p = String(c.paiva || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(p)) return false;
    var d = new Date(+p.slice(0, 4), +p.slice(5, 7) - 1, +p.slice(8, 10) - 7); return String(c.vanhinKirjaus) > _iso(d);   // vanhin kirjaus enintään 7 pv vanha
  }

  /* C4: tämän kalenteriviikon (ma–su) päivän treenit. c: { paiva 'YYYY-MM-DD', pvmt (ladattujen kirjausten päivät joilla tehty_D | undefined), tanaanTehty (juuri tehty, ei vielä ladattu) }. Ei tavoitelukua. */
  function tmC3ViikonTehdyt(c) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(c && c.paiva || '')); if (!m) return 0;
    var ero = (new Date(+m[1], +m[2] - 1, +m[3]).getDay() + 6) % 7, a = _iso(new Date(+m[1], +m[2] - 1, +m[3] - ero)), b = _iso(new Date(+m[1], +m[2] - 1, +m[3] - ero + 6)), jo = {};
    (Array.isArray(c.pvmt) ? c.pvmt : []).forEach(function (s) { if (s >= a && s <= b) jo[s] = 1; }); if (c.tanaanTehty && c.paiva >= a && c.paiva <= b) jo[c.paiva] = 1; return Object.keys(jo).length;
  }
  /* C4 Showcase: kaikki jakson osat sanallisella tilalla (ei tasoja, numeroita eikä vertailua). Treeni osalistan edellä, jos lista ei mahdu ruudulle (arvio: rivejä ~22 merkkiä/rivi). */
  var OSALISTA_MAX = 270;
  function tmC4OsalistaKorkeus(x) { return (x && x.kaikki || []).reduce(function (h, o) { return h + 19 + 22 * Math.max(1, Math.ceil(String(o.teksti || '').length / 22)); }, 0); }
  function tmC4OsalistaHTML(x, c) {
    var l = x && x.kaikki; if (!l || !l.length) return ''; var esc = c.esc || _esc, V = { nyt: ['tan_osa_nyt', 'var(--amber,var(--ink2))'], nakyy: ['tan_osa_nakyy', 'var(--teal-d)'], harjoittelet: ['tan_osa_harjoittelet', 'var(--ink2)'] };
    return '<div data-c4-osalista style="padding:8px 20px 0">' + l.map(function (o) { var v = V[o.tila] || V.harjoittelet;
      return '<div data-c4-osa="' + esc(o.k) + '" data-c4-tila="' + esc(o.tila) + '" style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:9px 0;border-bottom:1px solid var(--border2,var(--border));font-size:16px"><span style="font-weight:600;line-height:1.35;overflow-wrap:anywhere">' + esc(o.teksti) + '</span><span style="font-size:14px;color:' + v[1] + ';white-space:nowrap">' + esc(o.tila === 'nyt' && c.jvSama ? _t(c, 'valinta_talla_viikolla_sinun').toLowerCase() : _t(c, v[0])) + '</span></div>'; }).join('') + '</div>';
  }

  /* ── sivun osat ── */
  var CSS = '.c3 [data-c3-kehys] .kt{border-width:0;border-radius:0}.c3 .btn-p{background:transparent;color:var(--text);border:1px solid var(--teal-d)}.c3 #p7VkValmis{background:var(--teal);color:var(--on-accent,var(--text));border:0}.c3 #p7VkValmis:disabled{opacity:.45}';
  function _ylaosa(c, esc) {
    var kieli = c.kieli || 'fi', nyt = c.nyt || new Date(), pv = ''; if (c.paiva && /^\d{4}-\d{2}-\d{2}$/.test(c.paiva)) nyt = new Date(+c.paiva.slice(0, 4), +c.paiva.slice(5, 7) - 1, +c.paiva.slice(8, 10));   // otsikon päivä = sovelluksen "tänään" (_paivaIso), ei laitteen kello
    if (typeof c.vkopv === 'function') pv = c.vkopv(nyt.getDay()) + ' ' + nyt.getDate() + '.' + (nyt.getMonth() + 1) + '.';
    else try { pv = _cap(new Intl.DateTimeFormat(kieli === 'sv' ? 'sv-SE' : kieli === 'en' ? 'en-GB' : 'fi-FI', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'Europe/Helsinki' }).format(nyt)); } catch (e) { pv = _iso(nyt); }
    var nimi = c.nimi || '', ini = (String(nimi).charAt(0) + String(c.sukunimi || '').charAt(0)).toUpperCase();
    return '<div data-c3-yla style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:18px 20px 0"><div style="font-size:14px;color:var(--ink2)">' + esc(pv) + '</div>'
      + '<div style="display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;min-width:0"><span style="overflow-wrap:anywhere">' + esc(nimi) + '</span>'
      + (c.streak >= 2 ? '<span data-c3-putki style="font-size:13px;font-weight:600;color:var(--teal-d);white-space:nowrap">' + esc(_t(c, 'n_pv', { n: c.streak })) + '</span>' : '')
      + (c.havLkm > 0 ? '<span class="hav-merkki" onclick="_avaaValmentajalta()"><span class="hm-dot"></span>' + esc(_t(c, 'n_uutta', { n: c.havLkm })) + '</span>' : '')
      + '<span aria-hidden="true" style="width:32px;height:32px;border-radius:50%;background:var(--teal);color:var(--on-accent,var(--text));display:flex;align-items:center;justify-content:center;font-size:13px;flex-shrink:0">' + esc(ini) + '</span></div></div>';
  }
  function tmC3Yla(c) { c = c || {}; return _ylaosa(c, c.esc || _esc); }   // E0: sama yläosa (päivä, nimi, nimikirjaimet) ohje- ja Tehty-sivulle
  function _otsikko(esc, h1, ala, seura) {
    return '<div style="padding:12px 20px 0"><h1 data-c3-otsikko style="margin:0;font-family:var(--font-k);font-weight:800;font-size:44px;line-height:.95;letter-spacing:-.01em;overflow-wrap:anywhere">' + esc(h1) + '</h1>'
      + (ala ? '<div data-c3-ala style="margin-top:8px;font-size:14px;line-height:1.4;color:var(--ink2);overflow-wrap:anywhere">' + esc(ala) + '</div>' : '') + (seura ? '<div style="margin-top:2px;font-size:13px;color:var(--ink3)">' + esc(seura) + '</div>' : '') + '</div>';
  }
  function _linkit(c, esc) {
    var l = 'min-height:44px;display:inline-flex;align-items:center;color:var(--ink3);font-size:13px;text-decoration:none;cursor:pointer;background:none;border:0;padding:0 6px;font-family:inherit';
    var liik = !!c.liikRivi;   // E2: "Liikuitko muuten?" -rivi korvaa Pallo joka päivä- ja Lisää mennyt päivä -linkit (vain Kenttä-lipun takana)
    return (c.liikRivi || '') + '<div data-c3-linkit style="display:flex;flex-wrap:wrap;justify-content:center;gap:2px 14px;padding:' + (liik ? '8px' : '18px') + ' 20px 22px">'
      + (liik ? '' : '<button type="button" id="tKirjausBtn" style="' + l + '" onclick="' + esc((c.fn && c.fn.pallo) || "_kirjaaHarjoite('T',{eiNollaa:true})") + '">' + esc(_t(c, 'pallo_joka_paiva') + ' · ' + _t(c, 'kirjaa_tehdyksi')) + '</button>'
      + '<a data-c3-takautuva style="' + l + '" onclick="' + esc((c.fn && c.fn.takautuva) || '_avaaTakautuvaModal()') + '">' + esc(_t(c, 'takautuva_linkki')) + '</a>')
      + '<a data-card data-c3-kortti style="' + l + '">' + esc(_t(c, 'oma_kehityskorttisi')) + '</a></div>';
  }

  /* c: { t, esc, kieli, nyt, nimi, sukunimi, streak, seura, x, tul (tulevan jakson kortin HTML), area (tmKenttaPelaajalle | null), kentta(spec) → html, lepo,
          frag: { klippiYla, klippiAla, vk, vkAvoin, jvViikolla, jvKortti, treeni, kehu }, kalenteri, notif, kuitatut, vkopv, nimeton, fn } */
  function tmC3HTML(c) {
    c = c || {}; var esc = c.esc || _esc, x = c.x || {}, fr = c.frag || {}, jakso = x.tila === 'jakso' || x.tila === 'sunnuntai', sun = x.tila === 'sunnuntai' && !!fr.vkAvoin, uusi = !jakso && !fr.vk, ika = c.ika === 'leikkija' || c.ika === 'showcase' ? c.ika : 'rakentaja', lk = ika === 'leikkija' && !sun, sc = ika === 'showcase' && jakso && !sun;   // C4: Leikkija (8–12) ja Showcase (16–19 jaksolla) ovat omat sivunsa; rakentaja (13–15) ennallaan
    var seuraava = tmC3TapahtumaHTML(tmC3Seuraava(c.kalenteri, c.nyt), c), peruttu = _peruttuHTML(tmC3Peruttu(c), c), h = '';
    h += '<style>' + CSS + '</style>' + _ylaosa(c, esc);
    if (sun) h += _otsikko(esc, _t(c, 'tan_sun_otsikko'), _t(c, 'tan_sun_ohje'), '');
    else if (lk) h += _otsikko(esc, _t(c, 'tan_moi', { nimi: c.nimi || '' }), _t(c, 'tan_viikon_tehtava'), '');
    else if (jakso) h += _otsikko(esc, _t(c, 'tan_viikko') + ' ' + (x.viikko ? x.viikko.n : 1), x.nimi ? (sc && c.pelipaikka ? _t(c, 'tan_aihe_paikka', { aihe: x.nimi, n: x.kesto_vk || '', pelipaikka: c.pelipaikka }) : _t(c, 'tan_aihe', { aihe: x.nimi, n: x.kesto_vk || '' })) : '', c.seura);
    else if (uusi) h += _otsikko(esc, _t(c, 'tan_oma_kentta'), tmC3EnsimmainenViikko(c) ? _t(c, 'tan_uusi_otsikko') : '', c.seura);
    h += peruttu + (fr.klippiYla || '');   // peruttu tänään/huomenna heti otsikon alle, ennen kenttää
    if (fr.vk) h += fr.vk;
    if (sun) h += fr.treeniKevyt || '';   // sunnuntai: kysymysten alla päivän treeni ilman täytettyä nappia (treenata voi vastaamatta); "Valmis" on ainoa täytetty nappi; kenttää ei piirretä
    h += c.tul || '';
    if (typeof c.kentta === 'function' && !sun && !lk && !sc) {
      var ks = tmC3KenttaSpec(x, c.area);
      h += '<section data-c3-kentta style="margin-top:10px">' + _kentanKehys(c.kentta(ks), tmC3Rajaus(ks)) + '</section>';
      if (jakso && x.vahvuus) h += '<div data-c3-vahvuus style="padding:10px 20px 0;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;font-size:13px;color:var(--ink2)">' + esc(_t(c, 'tan_vahvuutesi')) + '<span style="font-family:var(--font-k);font-weight:800;font-size:19px;line-height:1.15;color:var(--teal-d);overflow-wrap:anywhere">' + esc(x.vahvuus) + '</span></div>';
      if (!jakso && uusi) h += '<div data-c3-uusi style="padding:10px 20px 0;font-size:14px;line-height:1.45;color:var(--ink2)">' + esc(x.vahvuus ? _t(c, 'tan_vahvuutesi') + ': ' + x.vahvuus : _t(c, 'tan_uusi_vahvuus')) + '</div>';
    }
    var vo0 = jakso && !sun && !lk && x.osat && x.viikonOsa ? x.osat.filter(function (o) { return o.k === x.viikonOsa; })[0] : null, JV = _req('TM_JAKSON_VALINTA', './tm_jakson_valinta.js');
    /* Viikon osa = pelaajan valinta → YKSI rivi "Tällä viikolla · sinun valintasi" (Rakentaja: valintarivi kantaa sen; Showcase: osalistan "nyt"-merkki). Eri osa / ei valintaa → kaksi riviä kuten ennen. */
    c = Object.assign({}, c, { jvSama: !!(vo0 && c.jvValinta && JV && JV.tmJvSamaOsa(c.jvValinta, vo0)) });
    var vo = !sc ? vo0 : null;
    if (vo && !c.jvSama) h += '<div data-c3-viikolla style="padding:10px 20px 0"><div style="font-size:13px;color:var(--amber,var(--ink2));font-weight:600">' + esc(_cap(_t(c, 'tan_osa_nyt'))) + '</div><div style="margin-top:3px;font-size:18px;line-height:1.3;font-weight:600;overflow-wrap:anywhere">' + esc(vo.teksti) + '</div></div>';
    var osa = sc ? tmC4OsalistaHTML(x, c) : '', ensin = sc && tmC4OsalistaKorkeus(x) > OSALISTA_MAX, jvV = lk ? '' : (typeof fr.jvViikolla === 'function' ? fr.jvViikolla(c.jvSama ? (sc ? 'teko' : true) : false) : (fr.jvViikolla || ''));
    if (!sc) h += jvV;
    if (uusi && !lk) h += '<div data-c3-siihenasti style="padding:14px 20px 0"><div style="font-size:13px;color:var(--ink2);font-weight:600">' + esc(_t(c, 'tanaan_siihen_asti')) + '</div><div style="margin-top:3px;font-size:16px;line-height:1.35">' + esc(_t(c, 'tanaan_uusi_ohje')) + '</div></div>';
    var treeniH = sun ? '' : c.lepo ? '<section data-c3-lepo style="padding:16px 20px;background:var(--card);font-family:var(--font-k);font-weight:800;font-size:24px">' + esc(_t(c, 'tanaan_lepo')) + '</section>' : (fr.treeni || '');
    h += '<div style="height:10px"></div>' + (sc ? (ensin ? treeniH + osa : osa + treeniH) + jvV : treeniH);   // Showcase: osalista ensin, mutta treeni ennen sitä jos lista ei mahdu ("Aloita" ei saa piiloutua)
    h += (sun || lk ? '' : fr.jvKortti || '') + seuraava + (fr.klippiAla || '') + (fr.kehu || '');
    return '<div class="scroll c3" data-c4-ika="' + ika + '" data-c3="' + (sun ? 'sunnuntai' : jakso ? 'jakso' : fr.vk ? 'paattynyt' : 'uusi') + '" style="background:var(--bg)">' + h + _linkit(c, esc) + '</div>';
  }

  var API = { OLETUS: OLETUS, tmC3Tila: tmC3Tila, tmC3KenttaSpec: tmC3KenttaSpec, tmC3Seuraava: tmC3Seuraava, tmC3TapahtumaHTML: tmC3TapahtumaHTML, tmC3Peruttu: tmC3Peruttu, tmC3MeistaLkm: tmC3MeistaLkm, tmC3OsatHTML: tmC3OsatHTML, tmC3Rajaus: tmC3Rajaus, tmC3EnsimmainenViikko: tmC3EnsimmainenViikko, tmC3ViikonTehdyt: tmC3ViikonTehdyt, tmC4OsalistaHTML: tmC4OsalistaHTML, tmC4OsalistaKorkeus: tmC4OsalistaKorkeus, tmC3HTML: tmC3HTML, tmC3Yla: tmC3Yla };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TM_TANAAN_C3 = API;
})(typeof window !== 'undefined' ? window : this);
