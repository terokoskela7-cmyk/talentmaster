/* ════════════════════════════════════════════════════════════════════════
   tm_kehitystyopoyta.js — V4a: Kehitystyöpöytä V4 -kehys (docs/CODE_BRIEF_V4_KEHITYSTYOPOYTA.md §2 V4a; design 18 §1–2 + 13 §1 Tänään). PURE (ei Firebasea, ei DOMia): HTML-merkkijonot, adapterit (Master_v16, VP_v25) liittävät toiminnot.
   Sama komponentti molemmille (D38). Koko ruudun näkymä (D46): otsikkorivi ei vieri pois · ‹ › · nimi · joukkue · ikävaihe · PHV · jakson tila · ensisijainen nappi · ⋯ valikko · "Pelaajan silmin" · välilehdet Tänään · Polku · Näyttö.
   · tmKtCss()                    → tyylit: kehys + otsikkorivi (DM Sans/Cormorant, EI Archivoa — D51) + Archivo VAIN .kt-komponentin sisällä (@font-face, oma palvelin assets/fonts). Tokenit skoopattu .kt-shell:iin (--chalk/--chalk2/--amber-dim).
   · tmKtKehysHTML(x, opts)       → koko kehys. x: { pid, nimi, joukkue, ikavaihe, phv, tila (tmJaksoTila), edellinen, seuraava, jarj:{n,yht}, valilehti, silmin, tanaanHTML, polkuHTML, nayttoHTML, ladattu:{polku,naytto} }
        opts: { esc, t, lahde ('master'|'vp'), edellinenFn, seuraavaFn, valilehtiFn, toimiFn, silminFn, suljeFn, slotIds:{polku,naytto,tanaan} }
        Polku ja Näyttö ladataan vasta avattaessa (D52): ladattu:false → tyhjä paikka + data-ladattu="0".
   · tmKtTanaanHTML(y, opts)      → Tänään (vain luku): signaali + kenttä (tmKentta) + kolme kysymystä + osat sanoin. y: { kenttaHTML, signaaliHTML?, kysymyksetHTML?, osat:[{k,teksti}] }
   · tmKtEiOikeuttaHTML(opts) / tmKtLataaHTML(opts) / tmKtEiLoydyHTML(opts)  → "Ei oikeutta" · lataus · pelaajaa ei löydy
   Tekstit opts.t:n läpi (fi-oletukset tässä; sv-avaimet määrittelemättä → Geminin lista). Vain tokenit (ei hex-värejä). §7.22 koskee pelaajan puolta; tässä henkilökunta, mutta "Pelaajan silmin" piilottaa henkilökunnan merkinnät (.kt-hk).
   Dual-export: module.exports || window.TM_KEHITYSTYOPOYTA.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var FI = {
    kt_ei_oikeutta: 'Ei oikeutta', kt_ei_oikeutta_ohje: 'Tämä pelaaja ei kuulu sinun joukkueeseesi. Pyydä VP:tä tai talenttivalmentajaa avaamaan.', kt_takaisin: 'Takaisin listaan', kt_lataa: 'Ladataan pelaajaa…',
    kt_ei_loydy: 'Pelaajaa ei löytynyt', kt_edellinen: 'Edellinen pelaaja', kt_seuraava: 'Seuraava pelaaja', kt_lista: 'Lista', kt_silmin: 'Pelaajan silmin', kt_valikko: 'Lisää toimintoja', kt_valikko_syy_kuvaus: 'Ydinvahvuuden kuvaus puuttuu',
    kt_tanaan: 'Tänään', kt_polku: 'Polku', kt_nayttö: 'Näyttö', kt_nayto: 'Näyttö', kt_profiili: 'Profiili', kt_ladataan: 'Ladataan…', kt_polun_tila: 'Polun tila', kt_osat: 'Ydinasiat', kt_seuraava_askel: 'Seuraava askel', kt_ei_osia: 'Osat tulevat jakson mukana.',
    kt_kysymykset: 'Kolme kysymystä', kt_q_nakyy: 'Näkyykö ydinvahvuus pelissä?', kt_q_treeni: 'Treenattiinko?', kt_q_mukana: 'Onko mukana?', kt_v_ei_tietoa: 'Ei vielä tietoa', kt_v_osaa_itsenaisesti: 'osaa itsenäisesti', kt_v_blokit: 'Kehityssuunnitelman osat tehty',
    kt_v_sitoumus_odottaa: 'Sitoumus odottaa', kt_v_sitoumus_vahvistamatta: 'Sitoumus tehty, vahvistus puuttuu', kt_v_sitoumus_vahvistettu: 'Sitoumus vahvistettu',
    kt_phv: 'PHV', kt_ei_askelta: 'Ei seuraavaa askelta juuri nyt.',
    /* erä 92: kasvupyrähdyksen tila YHTENÄ lauseena (ei 'Tillväxtspurt: lähestyy' -sekakieltä). Koodi = tmPhvKoodi (PRE/LAH/PH/POST/AN; AN → post). */
    kt_phv_pre: 'Kasvupyrähdys: ennen', kt_phv_lah: 'Kasvupyrähdys: lähestyy', kt_phv_ph: 'Kasvupyrähdys: nyt', kt_phv_post: 'Kasvupyrähdys: jälkeen',
    kt_nayto_vain_henk: 'Näyttö näkyy vain henkilökunnalle',
    kt_v_viikkoa: 'viikkoa', kt_l_vk_su: 'pelaajan viikkokatsaus su', kt_v_tulee_tanaan: 'Tulee tänään', kt_l_vk_sunnuntaina: 'pelaaja vastaa sunnuntaina', kt_l_seuraava_harjoitus: 'seuraava harjoitus {pv} klo {klo}', kt_l_seuraava_ottelu: 'seuraava ottelu {pv} klo {klo}', kt_v_tauko: 'Tauolla', kt_l_tauko: 'seuran tauko {loppu} asti',
    kt_l_viikkohavainto: 'viikkohavainto', kt_l_ei_havaintoa: 'ei vielä havaintoa', kt_l_merkitse: 'merkitse viikkohavainto',
    kt_v_sitoutui: 'Sitoutui', kt_l_vahvista: 'vahvista', kt_l_vahvista_nappi: 'Vahvista sitoumus',
    kt_st_itsenaisesti: 'itsenäisesti', kt_st_ohjatusti: 'ohjatusti', kt_st_ei_viela: 'ei vielä', kt_st_arvioi: 'arvioi', kt_st_viikon_osa: 'viikon osa', kt_fokus_merkki: 'Tämän viikon fokus', kt_talla_viikolla_rivi: 'Tällä viikolla: {nimi}',
    kt_v_itsenaisesti: 'Itsenäisesti', kt_v_ohjatusti: 'Ohjatusti', kt_v_ei_viela: 'Ei vielä', kt_v_ei_viela_havaintoa: 'Ei vielä havaintoa', kt_v_ei_tietoa_na: 'Ei vielä tietoa',
    kt_sig_why_osa: 'Viikko {n}/{vk}, osa {k} ”{nimi}” on viikon osa. Noin 10 sekuntia: näkyikö osa harjoituksissa?', kt_sig_why_osa_ilman: 'Osa {k} ”{nimi}” on viikon osa. Noin 10 sekuntia: näkyikö osa harjoituksissa?',
    kt_sig_sit_annettu: 'Sitoumus annettu {a}, vahvistettu {v}', kt_sig_sit_ei: 'Pelaaja sitoutuu sovelluksessa',
    kt_osa_tallennettu: 'Osa-arvio tallennettu', kt_tallennus_virhe: 'Tallennus epäonnistui',
    kt_hav_aiempi: 'aiempi merkintä', kt_hav_merkitsi: 'merkitsi', kt_arviot_eroavat: 'arviot eroavat', kt_nayta_lause: 'näytä lause', kt_l_vk_tanaan: 'viikkokatsaus · pelaaja vastaa tänään',
    kt_jakso: 'Jakso', kt_ei_jaksoa_kortti: 'Ei aktiivista jaksoa', kt_katselmus: 'Jakson yhteenveto', kt_vk_lyhyt: 'vk', kt_aseta_alue: 'Aseta ydinvahvuus kentälle → Polku',
    kt_r_valmentaja: 'valmentaja', kt_r_talenttivalmentaja: 'talenttivalmentaja', kt_r_fysiikkavalmentaja: 'fysiikkavalmentaja', kt_r_fysioterapeutti: 'fysioterapeutti', kt_r_vp: 'VP', kt_r_urheilutoimenjohtaja: 'UTJ', kt_r_seurasihteeri: 'sihteeri', kt_r_super_admin: 'SA',
    kt_pan_ei_jaksoa: 'Havaintoa ei voi merkitä tälle jaksolle', kt_pan_virhe: 'Havaintopaneelia ei voitu avata',
    kt_kumoa_virhe: 'Kumoaminen epäonnistui', kt_pan_otsikko: 'Merkitse viikkohavainto', kt_pan_osa: 'Osa', kt_pan_veo: '+ Liitä VEO-linkki', kt_pan_peru: 'Peru', kt_pan_ei_osia: 'Osat tulevat näkyviin, kun jaksolle on valittu taito.'
  };
  function _esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function _txt(o, k) { var v = (o && typeof o.t === 'function') ? o.t(k) : k; return (v && v !== k) ? v : (FI[k] != null ? FI[k] : k); }
  function _tt(o, k) { return (o && typeof o.t === 'function') ? o.t(k) : k; }   // jakson tilakoneen tekstit (fi-avain → t())
  function _rt(o, r) {   // rivitilan teksti (tmJaksoTeksti: yhdistelmätekstit käännetään mallina, ks. tm_aloita_jakso.js)
    var AJ; try { AJ = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./tm_aloita_jakso.js') : (typeof window !== 'undefined' ? window.TM_ALOITA_JAKSO : null); } catch (e) { AJ = (typeof window !== 'undefined') ? window.TM_ALOITA_JAKSO : null; }
    if (AJ && typeof AJ.tmJaksoTeksti === 'function') return AJ.tmJaksoTeksti(r, o && o.t);
    return _tt(o, r ? r.teksti : '');
  }

  function tmKtCss() {
    return [
      /* Archivo VAIN Kenttä-komponentin (.kt) sisällä (D51): @font-face omalta palvelimelta (assets/fonts, ei Google Fontsia) — ei lataudu ennen kuin .kt renderöidään. */
      "@font-face{font-family:'Archivo Variable';font-style:normal;font-display:swap;font-weight:100 900;font-stretch:62% 125%;src:url(assets/fonts/archivo-latin-wdth-normal.woff2) format('woff2-variations')}",
      '.kt-shell{--kt-sans:\'DM Sans\',system-ui,sans-serif;--kt-serif:\'Cormorant Garamond\',serif}',
      '.kt-shell .kt{--font-k:\'Archivo Variable\',system-ui,sans-serif;font-family:var(--font-k)}',   /* värit/tokenit (--chalk, --chalk2, --amber-dim; .kt: --amber, --blue, --teal-dim) määritellään sivun CSS:ssä (D10) — lib ei sisällä väriarvoja */
      '.kt-shell{position:fixed;inset:0;z-index:250;overflow-y:auto;background:var(--bg);color:var(--ink);font-family:var(--kt-sans)}',
      '.kt-ot{position:sticky;top:0;z-index:5;background:var(--bg);border-bottom:.5px solid var(--border);padding:10px 16px;font-family:var(--kt-sans)}',
      '.kt-ot *{font-family:var(--kt-sans)}',   /* otsikkorivi ja napit = DM Sans, ei Archivoa */
      '.kt-ot-rivi{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      '.kt-nimi{font-family:var(--kt-serif);font-size:22px;line-height:1.1;color:var(--ink);margin:0}',
      '.kt-meta{font-size:12px;color:var(--ink3)}',
      '.kt-chip{display:inline-block;font-size:11px;border:.5px solid var(--border);border-radius:999px;padding:2px 8px;color:var(--ink2)}',
      '.kt-chip-amber{border-color:var(--amber);color:var(--amber)}',
      '.kt-chip-ok{border-color:var(--teal);color:var(--teal)}',
      '.kt-nappi{font-size:13px;font-weight:600;border-radius:8px;padding:8px 14px;cursor:pointer;border:.5px solid var(--teal);background:transparent;color:var(--teal);min-height:36px}',
      '.kt-nappi-ens{background:var(--teal);color:var(--on-accent,var(--bg))}',
      '.kt-nappi-ens-q{background:transparent;color:var(--teal);border-color:var(--teal)}',   /* otsakkeen ensisijainen = ääriviiva (D147: sivun ainoa täytetty nappi on signaalikortin nappi, D100) */
      '.kt-jk{display:grid;gap:8px}.kt-jk-meta{font-size:var(--fs-meta,12.5px);color:var(--ink2)}.kt-jk-osat{display:flex;gap:6px;flex-wrap:wrap}.kt-osa-st.arvioi{color:var(--teal)}.kt-osa-kaikki{display:none;grid-column:1/-1;gap:2px;font-size:var(--fs-meta,12.5px);color:var(--ink2)}.kt-osa-r.auki .kt-osa-kaikki{display:grid}.kt-eroavat{color:var(--teal);text-decoration:underline;cursor:pointer}',
      '.kt-nappi-kuva{padding:6px 10px;min-width:36px;border-color:var(--border);color:var(--ink2)}',
      '.kt-nappi[disabled]{opacity:.4;cursor:default}',
      '.kt-valikko{position:relative}',
      '.kt-valikko>summary{list-style:none;cursor:pointer}',
      '.kt-valikko>summary::-webkit-details-marker{display:none}',
      '.kt-valikko-lista{position:absolute;right:0;top:100%;margin-top:4px;min-width:220px;background:var(--card);border:.5px solid var(--border);border-radius:10px;padding:6px;z-index:6;display:flex;flex-direction:column;gap:2px}',
      '.kt-valikko-lista button{text-align:left;background:none;border:none;color:var(--ink);font-size:13px;padding:8px 10px;border-radius:6px;cursor:pointer}',
      '.kt-valikko-lista button[disabled]{color:var(--ink3);cursor:default}',
      '.kt-valikko-lista button small{display:block;font-size:12.5px;color:var(--ink3);margin-top:2px}',
      '.kt-valilehdet{display:flex;gap:4px;margin-top:8px}',
      '.kt-valilehdet button{font-size:13px;background:none;border:none;border-bottom:2px solid transparent;color:var(--ink2);padding:6px 12px;cursor:pointer}',
      '.kt-valilehdet button[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--teal);font-weight:600}',
      '.kt-sivu{max-width:1100px;margin:0 auto;padding:16px}',
      /* mockup 22 osio 1 (Tänään): kaksi saraketta, alle 720 px yksi (signaali ensin, Kenttä toisena). Tokenit: --line → --border (VP:ssä --line vain .tm-kaavio-skoopissa); --teal-dim vain .kt-sisäinen → color-mix(teal); --sur ei käytössä */
      '.kt-tanaan{display:grid;grid-template-columns:minmax(0,340px) minmax(0,1fr);gap:18px;align-items:start}',
      '.kt-t-oikea{display:grid;gap:12px;min-width:0}',
      '@media (max-width:720px){.kt-tanaan{grid-template-columns:minmax(0,1fr)}.kt-t-kentta{order:2}}',
      '.kt-pan{display:grid;gap:8px;border-top:1px solid var(--border);padding-top:10px}.kt-pan-h{font-size:13.5px;color:var(--ink)}.kt-pan-opts,.kt-pan-act{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
      '.kt-kortti{background:var(--card);border:.5px solid var(--border);border-radius:12px;padding:14px 16px;margin-bottom:12px}',
      '.kt-otsikko-pieni{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink3);margin-bottom:6px}',
      '.kt-osarivi{font-size:13px;color:var(--ink);padding:4px 0}',   /* EI .kt-osa: se on Kenttä-komponentin (tm_kentta.js) absoluuttisesti sijoitettu osatagi — nimikolari */
      '.kt-rivi{display:flex;justify-content:space-between;gap:12px;align-items:baseline;padding:5px 0;font-size:13px;border-top:.5px solid var(--border)}.kt-rivi:first-of-type{border-top:none}',
      '.kt-rivi b{font-weight:600;color:var(--ink)}.kt-rivi span{color:var(--ink2);text-align:right}',
      '.kt-silmin .kt-hk{display:none}',
      '.kt-linkki{background:none;border:none;color:var(--teal);font:inherit;padding:0;cursor:pointer;text-decoration:underline}.kt-sitoumus-rivi{padding:0 4px 12px}',
      '@media (max-width:768px){.kt-tanaan{grid-template-columns:1fr;grid-template-areas:"sig" "kentta" "muut"}.kt-ot{padding:8px 12px}.kt-nimi{font-size:19px}.kt-sivu{padding:12px}}'
    ].join('\n') + '\n' + _komponenttiCss();   // signaalikortti, nappi, yläotsikko, kysymys-/osarivit: jaettu lib/tm_kt_komponentit.js (YKSI paikka, myös Seuran pulssi)
  }
  function _komponenttiCss() {
    var K; try { K = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./tm_kt_komponentit.js') : (typeof window !== 'undefined' ? window.TM_KT_KOMPONENTIT : null); } catch (e) { K = (typeof window !== 'undefined' ? window.TM_KT_KOMPONENTIT : null); }
    return K && K.CSS ? K.CSS : '';
  }

  /* A8 — "Pelaajan silmin": luvut merkitään .kt-hk-luokalla (CSS piilottaa ne silmin-tilassa, sanat jäävät). Tänään + Polku vain; Näyttö on silmin-tilassa kokonaan pois (kehys).
     tmKtHk(html): jo escapetun HTML:n tekstiosista numeroryhmät (+ lyhyt yksikkö: pv/vk/kk/v/s/%) → <span class="kt-hk">. Tagien sisään ei kosketa. */
  var LUKU_RE = /\d+\+?(?:[.,/:]\d+)*\.?(?:\s?(?:pv|vk|kk|v|s|%)(?![A-Za-zÅÄÖåäö]))?/g;
  function tmKtHk(html) {
    return String(html == null ? '' : html).split(/(<[^>]*>)/).map(function (osa, i) { return i % 2 ? osa : osa.replace(LUKU_RE, '<span class="kt-hk">$&</span>'); }).join('');
  }
  /* Polku-välilehden legacy-HTML: sama merkintä DOM:ssa (tekstisolmut), ei kosketa nappeihin/lomakekenttiin/skripteihin. Palauttaa katkaisijan (MutationObserver: asynkroninen sisältö, esim. viikon lataus). */
  function tmKtHkLuvut(juuri) {
    if (!juuri || !juuri.ownerDocument || typeof juuri.ownerDocument.createTreeWalker !== 'function') return function () {};
    var doc = juuri.ownerDocument, ohita = /^(BUTTON|INPUT|SELECT|TEXTAREA|SCRIPT|STYLE|SVG|OPTION)$/i, kesken = false;
    function kasittele() {
      kesken = true;
      try {
        var solmut = [], w = doc.createTreeWalker(juuri, 4, null), n;
        while ((n = w.nextNode())) {
          var ok = true;
          for (var e = n.parentNode; e && e !== juuri; e = e.parentNode) { if (ohita.test(e.nodeName) || (e.classList && e.classList.contains('kt-hk'))) { ok = false; break; } }
          if (ok) { LUKU_RE.lastIndex = 0; if (LUKU_RE.test(n.nodeValue)) solmut.push(n); }
        }
        solmut.forEach(function (sn) {
          var tmp = doc.createElement('span'); tmp.innerHTML = tmKtHk(_esc(sn.nodeValue));
          var frag = doc.createDocumentFragment(); while (tmp.firstChild) frag.appendChild(tmp.firstChild);
          sn.parentNode.replaceChild(frag, sn);
        });
      } finally { kesken = false; }
    }
    kasittele();
    var MO = doc.defaultView && doc.defaultView.MutationObserver; if (typeof MO !== 'function') return function () {};
    var mo = new MO(function () { if (!kesken) kasittele(); });
    mo.observe(juuri, { childList: true, subtree: true });
    return function () { mo.disconnect(); };
  }

  /* erä 92: x.phvKoodi → koko lause yhdellä avaimella; tuntematon koodi → sana + tila kuten ennen. */
  function _phvChip(x, t, esc) {
    var k = String(x.phvKoodi || '').toUpperCase(), a = k === 'AN' ? 'kt_phv_post' : (k ? 'kt_phv_' + k.toLowerCase() : null), s = a && FI[a] ? t(a) : null;
    if (typeof s === 'string' && s && s !== a) return esc(s);
    return esc(t('kt_phv')) + (/^[A-Za-z]+$/.test(String(x.phv)) && String(x.phv) === String(x.phv).toUpperCase() ? ' ' : ': ') + esc(x.phv);
  }
  function _nappi(cls, teksti, fn, esc, extra) { return '<button type="button" class="kt-nappi ' + cls + '" ' + (extra || '') + (fn ? ' onclick="' + esc(fn) + '"' : ' disabled') + '>' + esc(teksti) + '</button>'; }

  function tmKtKehysHTML(x, opts) {
    opts = opts || {}; x = x || {}; var esc = opts.esc || _esc, t = function (k) { return _txt(opts, k); }, pid = esc(x.pid);
    var tila = x.tila || { tila: 'ei_jaksoa', ensisijainen: null, valikko: [], rivitila: { teksti: '', savy: 'neutraali' } };
    var fn = function (nimi) { return opts[nimi] ? opts[nimi] + "('" + pid + "')" : ''; };
    var ens = tila.ensisijainen ? '<button type="button" class="kt-nappi kt-nappi-ens-q" data-kt-ensisijainen="' + esc(tila.ensisijainen.avain) + '" onclick="' + esc(opts.toimiFn + "('" + x.pid + "','" + tila.ensisijainen.avain + "')") + '">' + esc(_tt(opts, tila.ensisijainen.teksti)) + '</button>' : '';
    var valikko = (tila.valikko || []).filter(function (m) { return m; });
    var menu = valikko.length ? '<details class="kt-valikko"><summary class="kt-nappi kt-nappi-kuva" aria-label="' + esc(t('kt_valikko')) + '">⋯</summary><div class="kt-valikko-lista" role="menu">'
      + valikko.map(function (m) { var syyAvain = m.kaytettavissa === false && opts.valikkoSyyt ? opts.valikkoSyyt[m.avain] : null, syy = syyAvain ? _tt(opts, syyAvain) : '';   /* K3a: harmaa rivi + lyhyt syy (vain kun kutsuja antaa opts.valikkoSyyt; Master/VP ennallaan) */
        return '<button type="button" role="menuitem" data-kt-valikko="' + esc(m.avain) + '"' + (m.kaytettavissa === false ? ' disabled' + (syy ? ' title="' + esc(syy) + '"' : '') : ' onclick="' + esc(opts.toimiFn + "('" + x.pid + "','" + m.avain + "')") + '"') + '>' + esc(_tt(opts, m.teksti)) + (syy ? '<small data-kt-valikko-syy>' + esc(syy) + '</small>' : '') + '</button>'; }).join('') + '</div></details>' : '';
    var savy = tila.rivitila && tila.rivitila.savy === 'amber' ? 'kt-chip-amber' : (tila.rivitila && tila.rivitila.savy === 'ok' ? 'kt-chip-ok' : '');
    var jarj = x.jarj && x.jarj.yht ? '<span class="kt-meta" aria-label="' + esc(x.jarj.n + '/' + x.jarj.yht) + '">' + esc(x.jarj.n + '/' + x.jarj.yht) + '</span>' : '';
    var v = x.valilehti || 'tanaan', slot = opts.slotIds || {};
    var NV = opts.profiili === true ? 'profiili' : 'naytto';   // K4a: uusi sivu — kolmas välilehti on Profiili (vanha Näyttö Masterissa ja VP:ssä ennallaan)
    if (v === 'naytto' && NV === 'profiili') v = 'profiili';
    if (x.silmin && v === NV) v = 'tanaan';   // A8: Näyttö/Profiili ei ole pelaajan silmin -tilassa käytössä
    var tabs = [['tanaan', 'kt_tanaan'], ['polku', 'kt_polku'], [NV, NV === 'profiili' ? 'kt_profiili' : 'kt_nayto']].map(function (a) {
      var pois = x.silmin && a[0] === NV;   // A8: Näyttö/Profiili näkyy vain henkilökunnalle
      return '<button type="button" role="tab" data-kt-valilehti="' + a[0] + '" aria-selected="' + (v === a[0] ? 'true' : 'false') + '"' + (pois ? ' disabled aria-disabled="true" title="' + esc(t('kt_nayto_vain_henk')) + '"' : ' onclick="' + esc(opts.valilehtiFn + "('" + x.pid + "','" + a[0] + "')") + '"') + '>' + esc(t(a[1])) + '</button>';
    }).join('');
    var sivu = function (nimi, html, ladattu) {
      return '<section class="kt-sivu" role="tabpanel" id="' + esc(slot[nimi] || ('ktSivu_' + nimi)) + '" data-kt-sivu="' + nimi + '" data-ladattu="' + (ladattu ? '1' : '0') + '"' + (v === nimi ? '' : ' hidden') + '>' + (html || '') + '</section>';
    };
    return '<div id="ktNakyma" class="kt-shell' + (x.silmin ? ' kt-silmin' : '') + '" data-kt-pid="' + pid + '" data-kt-valilehti-nyt="' + esc(v) + '" data-kt-tila="' + esc(tila.tila) + '">'
      + '<header class="kt-ot"><div class="kt-ot-rivi">'
      + _nappi('kt-nappi-kuva', '‹', fn('edellinenFn') && x.edellinen ? fn('edellinenFn') : '', esc, 'aria-label="' + esc(t('kt_edellinen')) + '" data-kt-edellinen')
      + _nappi('kt-nappi-kuva', '›', fn('seuraavaFn') && x.seuraava ? fn('seuraavaFn') : '', esc, 'aria-label="' + esc(t('kt_seuraava')) + '" data-kt-seuraava') + jarj
      + '<h1 class="kt-nimi">' + esc(x.nimi) + '</h1>'
      + '<span class="kt-meta">' + esc([x.joukkue, x.ikavaihe ? _tt(opts, x.ikavaihe) : x.ikavaihe].filter(Boolean).join(' · ')) + '</span>'
      + (x.phv ? '<span class="kt-chip kt-hk"' + (x.phvSelite ? ' title="' + esc(x.phvSelite) + '"' : '') + '>' + _phvChip(x, t, esc) + '</span>' : '')
      + '<span class="kt-chip ' + savy + '" data-kt-rivitila="' + esc(tila.tila) + '">' + esc(_rt(opts, tila.rivitila)) + '</span>'
      + '<span style="flex:1"></span>' + (opts.v2 === true ? '' : ens) + menu   // v2 (uusi sivu, D147): ensisijainen toiminto vain kortissa — otsikkoriville jää ⋯, Pelaajan silmin ja ×
      + '<button type="button" class="kt-nappi" aria-pressed="' + (x.silmin ? 'true' : 'false') + '" data-kt-silmin onclick="' + esc(fn('silminFn')) + '">' + esc(t('kt_silmin')) + '</button>'
      + (opts.suljeFn ? '<button type="button" class="kt-nappi kt-nappi-kuva" data-kt-sulje aria-label="' + esc(t('kt_lista')) + '" onclick="' + esc(opts.suljeFn + '()') + '">×</button>' : '')
      + '</div><div class="kt-valilehdet" role="tablist">' + tabs + '</div></header>'
      + sivu('tanaan', x.tanaanHTML, true) + sivu('polku', x.ladattu && x.ladattu.polku ? x.polkuHTML : '', x.ladattu && x.ladattu.polku) + sivu(NV, x.silmin ? '<div class="kt-meta" data-kt-nayto-pois>' + esc(t('kt_nayto_vain_henk')) + '</div>' : (x.ladattu && x.ladattu.naytto ? x.nayttoHTML : ''), !x.silmin && x.ladattu && x.ladattu.naytto)
      + '</div>';
  }

  /* Tänään (mockup 22 osio 1): koottu osa-HTML:stä. y: { kenttaHTML, signaaliHTML, kysymyksetHTML, osatHTML }. DOM-järjestys: Kenttä, sitten oikea sarake (signaali → kysymykset → Osat); alle 720 px Kenttä toisena (CSS order). */
  function tmKtTanaanHTML(y) {
    y = y || {};
    return '<div class="kt-tanaan' + (y.ilmanKenttaa === true ? ' kt-ei-kenttaa' : '') + '"><div class="kt-t-kentta">' + (y.kenttaHTML || '') + '</div><div class="kt-t-oikea">' + (y.signaaliHTML || '') + (y.kysymyksetHTML || '') + (y.osatHTML || '') + '</div></div>';
  }
  function _fmt(str, o) { return String(str).replace(/\{(\w+)\}/g, function (m, k) { return o && o[k] != null ? o[k] : m; }); }
  function _req(g, f) { try { return (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require(f) : (root && root[g]); } catch (e) { return root && root[g]; } }

  /* Osan nimi ja selitys. Teksti jaetaan ensimmäisestä kaksoispisteestä; jos sitä edeltävä osa on alle 3 sanaa tai alle 20 merkkiä, nimeksi tulee KOKO teksti ("Valitse: hyökkää palloa vastaan…" ei saa jäädä pelkäksi "Valitse"). */
  function tmKtOsaJako(teksti) {
    var s = String(teksti == null ? '' : teksti).trim(), i = s.indexOf(':'); if (i < 0) return { nimi: s, selitys: '' };
    var ed = s.slice(0, i).trim(), sanoja = ed ? ed.split(/\s+/).length : 0;
    if (sanoja < 3 || ed.length < 20) return { nimi: s, selitys: '' };
    return { nimi: ed, selitys: s.slice(i + 1).trim() };
  }
  /* Jakson KAIKKI osat tiloineen henkilökunnalle (sama lähde kuin paneeli ja Polun otsikko): [{k, koodi, teksti, nimi, tila:'itsenaisesti'|'ohjatusti'|'ei_viela'|null}]. ctx: { kaanon }. Pelaajasovelluksen kolmen osan raja ei koske tätä. */
  var OSA_TILAT = { 1: 'ei_viela', 2: 'ohjatusti', 3: 'itsenaisesti' };
  /* D108 (A13 jatko 4) — viikkohavainnot RINNAKKAIN: jaksofokus.osa_havainnot.<konsepti>.<koodi>.<uid> = { arvo: 1|2|3, pvm: 'YYYY-MM-DD', rooli }. Jokaisella merkitsijällä oma rivi (oma uusi merkintä korvaa vain oman); ei nimiä (uid + rooli, nimi haetaan henkilöstöstä).
     osa_arviot.<konsepti>.<koodi> = VOIMASSA OLEVA arvo (kaikki nykyiset lukijat ennallaan): valmentajaroolin viimeisin merkintä; johdon (VP, UTJ, sihteeri, SA) merkintä vain jos valmentajan merkintää ei ole → VP ei koskaan korvaa valmentajaa. */
  var JOHTO = { vp: 1, urheilutoimenjohtaja: 1, seurasihteeri: 1, super_admin: 1 };
  function _rooliNorm(r) { r = String(r || ''); return r === 'superadmin' ? 'super_admin' : r; }
  function _onJohto(r) { return !!JOHTO[_rooliNorm(r)]; }
  /* Konseptin ja osan merkinnät: [{ uid, arvo, pvm, rooli }] — valmentajat ensin, sitten johto; samassa ryhmässä uusin pvm ensin. */
  function tmKtHavainnot(jf, konsepti, koodi) {
    var m = jf && jf.osa_havainnot && konsepti && jf.osa_havainnot[konsepti] && jf.osa_havainnot[konsepti][koodi], ulos = [];
    if (m && typeof m === 'object') Object.keys(m).forEach(function (uid) { var x = m[uid]; if (x && (x.arvo === 1 || x.arvo === 2 || x.arvo === 3)) { var r = { uid: uid, arvo: x.arvo, pvm: x.pvm || null, rooli: _rooliNorm(x.rooli) }; if (typeof x.lause === 'string' && x.lause) r.lause = x.lause; ulos.push(r); } });
    return ulos.sort(function (a, b) { var ja = _onJohto(a.rooli) ? 1 : 0, jb = _onJohto(b.rooli) ? 1 : 0; return ja !== jb ? ja - jb : String(b.pvm || '') < String(a.pvm || '') ? -1 : 1; });
  }
  /* Uusin merkintäpäivä (ISO) annetuista osista (osat = tmKtOsat-rivit) — Q1:n alarivi ja datan ikä. */
  function tmKtHavaintoPvm(osat) { var paras = null; (Array.isArray(osat) ? osat : []).forEach(function (o) { (o.havainnot || []).forEach(function (h) { if (h.pvm && (!paras || h.pvm > paras)) paras = h.pvm; }); }); return paras; }
  function tmKtOsat(jf, ctx) {
    var TK = _TKt(); if (!TK || !jf || typeof jf !== 'object' || jf.tila === 'valittavana') return [];
    var oa = (jf.osa_arviot && jf.konsepti_avain && jf.osa_arviot[jf.konsepti_avain]) || {};
    return TK.tmTanaanOsat(jf, { kaanon: ctx && ctx.kaanon, max: 26 }).map(function (o) { var koodi = o.koodi || '·'; return { k: o.k, koodi: koodi, teksti: o.teksti, nimi: tmKtOsaJako(o.teksti).nimi, tila: OSA_TILAT[oa[koodi]] || null, havainnot: tmKtHavainnot(jf, jf.konsepti_avain, koodi) }; });
  }
  /* YKSI sääntö (lib/tm_viikon_osa.js): viikon osa kiertää viikoittain (viikko 1 = a, 2 = b …), itsenäisesti-arvioitu ohitetaan, valmentajan valinta voittaa; kaikki itsenäisesti → null. VP ja Master käyttävät tätä. */
  /* K1b (kohta 4): sääntö elää lib/tm_viikon_osa.js:ssä (valmentajan valinta "Tämän viikon fokus" voittaa kun se on voimassa tällä ISO-viikolla; muuten tämä sääntö). valittuKoodi = tmViikonOsaKoodi(jf, tanaanIso). */
  function tmKtViikonOsa(osat, valittuKoodi, viikko) { var VO = _req('TM_VIIKON_OSA', './tm_viikon_osa.js'); return VO ? VO.tmViikonOsa(osat, valittuKoodi, viikko) : null; }   // ei varasääntöä: yksi paikka = lib/tm_viikon_osa.js
  /* Kutsujan helpoin muoto: valinta + viikon numero jaksosta ja päivästä (sama osa kuin pelaajalla). */
  function tmKtViikonOsaJakso(osat, jf, tanaan) { var VO = _req('TM_VIIKON_OSA', './tm_viikon_osa.js'); return VO ? VO.tmViikonOsa(osat, VO.tmViikonOsaKoodi(jf, tanaan), VO.tmViikonOsaViikko(jf, tanaan)) : null; }
  function _valittuOsa(jf, tanaan) { var VO = _req('TM_VIIKON_OSA', './tm_viikon_osa.js'); return VO ? VO.tmViikonOsaKoodi(jf, tanaan) : null; }
  /* Polun otsikko "n/m osaa hallussa": m = kaikki osat. */
  function tmKtOsatYhteenveto(osat) { var l = Array.isArray(osat) ? osat : []; return { n: l.filter(function (o) { return o && o.tila === 'itsenaisesti'; }).length, m: l.length }; }

  /* A11 — jakson viikkokatsaukset yhteen riviin. docs = luetut dokumentit (≤ raja; null = ei ladattu / ei käynnissä → null), tanaan = tmPaivaIso() (paikallinen päivä, ei UTC; CLAUDE.md §7.26).
     → { n (vastattuja viikkoja), vk (jakson kuluva viikko), viimeisin (sunnuntain pvm | null), sunnuntai, vastattuTanaan, rajattu (docs.length ≥ raja → n voi olla alaraja) }; vain tämän jakson dokumentit (jakso_alkoi == jakson alku). */
  function _K4() { try { return (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./tm_viikkokatsaus.js') : (root && root.TM_VIIKKOKATSAUS); } catch (e) { return root && root.TM_VIIKKOKATSAUS; } }
  function _TKt() { try { return (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./tm_tanaan_kentta.js') : (root && root.TM_TANAAN_KENTTA); } catch (e) { return root && root.TM_TANAAN_KENTTA; } }
  function _pn(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : null; }
  function tmKtVkKooste(p, docs, tanaan, raja) {
    var K4 = _K4(); if (!K4 || !Array.isArray(docs) || !tanaan || _pn(tanaan) == null) return null;
    var alkoi = K4.tmVkJaksoAlkoi(p && p.jaksofokus); if (!alkoi) return null;
    var rel = docs.filter(function (d) { return d && d.jakso_alkoi === alkoi && Array.isArray(d.vastaukset) && d.vastaukset.length && String(d.id) <= tanaan; }).sort(function (a, b) { return String(a.id || '') < String(b.id || '') ? -1 : 1; });
    var TK = _TKt(), x = TK ? TK.tmTanaanTila(p, { tanaan: tanaan }) : null;
    var vk = x && x.viikko ? x.viikko.n : Math.max(1, Math.floor((_pn(tanaan) - _pn(alkoi)) / 7) + 1);
    return { n: rel.length, vk: vk, viimeisin: rel.length ? String(rel[rel.length - 1].id) : null, sunnuntai: K4.tmVkKysytaan(p && p.jaksofokus, tanaan), vastattuTanaan: rel.some(function (d) { return d.id === tanaan; }), rajattu: docs.length >= (raja || 6) };
  }
  /* Päivä muodossa d.m. (ISO-päivä sellaisenaan; aikaleima → paikallinen päivä). pvmFn-syöte ohitetaan: yksi muoto kaikkialla Tänäänissä. */
  function _cap(x) { x = String(x || ''); return x.charAt(0).toUpperCase() + x.slice(1); }
  function _pvmTxt(opts, iso) {
    if (!iso) return '';
    var s = String(iso), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) { var d = new Date(s); if (isNaN(d.getTime())) return s; m = [0, d.getFullYear(), d.getMonth() + 1, d.getDate()]; }
    return (+m[3]) + '.' + (+m[2]) + '.';
  }
  var OTSIKOT = { nakyyko_fokus: 'kt_q_nakyy', treenataanko: 'kt_q_treeni', onko_mukana: 'kt_q_mukana' };
  var TILA_V = { itsenaisesti: 'kt_v_itsenaisesti', ohjatusti: 'kt_v_ohjatusti', ei_viela: 'kt_v_ei_viela' }, TILA_ST = { itsenaisesti: 'kt_st_itsenaisesti', ohjatusti: 'kt_st_ohjatusti', ei_viela: 'kt_st_ei_viela' };
  function _q(esc, avain, k, v, cls, s) { return '<div class="kt-q" data-kt-kysymys="' + esc(avain) + '"><span class="kt-q-k">' + esc(k) + '</span><span class="kt-q-v' + (cls ? ' ' + cls : '') + '">' + tmKtHk(esc(v)) + '</span>' + (s ? '<span class="kt-q-s" data-kt-lahde>' + s + '</span>' : '') + '</div>'; }

  /* Kysymyskortit (mockup .q3): KAKSI korttia — Näkyykö ydinvahvuus pelissä? (viikon osan tila sanana) · Treenattiinko? (viikkokatsaukset, A11) — ja kolmas vain kun sitoumus odottaa vahvistusta ("Sitoutui · vahvista").
     Ei otsikkoa. Näytetään kun jakso on aktiivinen. d: { osat, viikonOsa, vk (tmKtVkKooste|null), sit (tmSitoumus), nakyy, toimiFn, pid, pvmFn } — c: { esc, t }. */
  function tmKtKysymyksetHTML(d, c) {
    d = d || {}; c = c || {}; if (!d.nakyy) return '';
    var esc = c.esc || _esc, t = function (k) { return _txt(c, k); }, link = function (avain, teksti, extra) { return c.toimiFn && c.pid ? '<button type="button" class="kt-linkki" ' + (extra || '') + ' onclick="' + esc(c.toimiFn + '(' + JSON.stringify(c.pid) + ',' + JSON.stringify(avain) + ')') + '">' + esc(teksti) + '</button>' : esc(teksti); };
    var osat = d.osat || [], vo = d.viikonOsa, q1v, q1c = '';
    if (vo && vo.tila) q1v = t(TILA_V[vo.tila]);
    else if (!vo && osat.length) q1v = t('kt_v_itsenaisesti');   // kaikki osat itsenäisesti
    else { q1v = t('kt_v_ei_viela_havaintoa'); q1c = 'na'; }
    var q1s = (q1c === 'na' ? link('havainto', t('kt_l_merkitse'), 'data-kt-havainto') : link('havainto', t('kt_l_viikkohavainto') + (d.q1pvm ? ' ' + _pvmTxt(c, d.q1pvm) : ''), 'data-kt-havainto-muuta'));
    var k = d.vk, q2v, q2c = '', q2s = '';
    if (k && k.n > 0) { q2v = k.n + (k.rajattu && k.vk > k.n ? '+' : '') + '/' + k.vk + ' ' + t('kt_v_viikkoa'); q2s = tmKtHk(esc(t('kt_l_vk_su') + ' ' + _pvmTxt(c, k.viimeisin))); }
    else if (k && k.sunnuntai && !k.vastattuTanaan) { q2v = t('kt_v_tulee_tanaan'); q2c = ''; q2s = esc(t('kt_l_vk_tanaan')); }   // ei poikkeama → --ink, lähde näkyy (D103)
    else if (k) { q2v = t('kt_v_ei_viela'); q2c = 'na'; q2s = esc(t('kt_l_vk_sunnuntaina')); }
    else { q2v = t('kt_v_ei_tietoa_na'); q2c = 'na'; }
    /* Kalenteri (K35-1): tauolla ei kysytä treenistä; ilman vastauksia lähteenä seuraava harjoitus tai ottelu. d.tauko = tmOnTauko, d.seuraava = tmSeuraavaTapahtuma. */
    if (d.tauko && d.tauko.tauko && q2c === 'na') { q2v = t('kt_v_tauko'); q2s = esc(_fmt(t('kt_l_tauko'), { loppu: _pvmTxt(c, d.tauko.loppu) })); }
    else if (q2c === 'na' && d.seuraava && d.seuraava.alkaa != null) { q2s = esc(_fmt(t(d.seuraava.tyyppi === 'ottelu' ? 'kt_l_seuraava_ottelu' : 'kt_l_seuraava_harjoitus'), { pv: _pvmTxt(c, _paivaIso(new Date(d.seuraava.alkaa))), klo: _klo(d.seuraava.alkaa) })); }
    var odottaa = !!(d.sit && d.sit.sitoutunut && !d.sit.vahvistettu);
    var q3 = odottaa ? '<div class="kt-q" data-kt-sitoumus="kortti"><span class="kt-q-k">' + esc(t('kt_q_mukana')) + '</span><span class="kt-q-v">' + esc(t('kt_v_sitoutui')) + '</span><span class="kt-q-s">' + tmKtHk(esc(_pvmTxt(c, d.sit.annettu_pvm))) + ' · ' + link('vahvista_sitoumus', t('kt_l_vahvista'), 'data-kt-vahvista-sitoumus') + '</span></div>' : '';
    return '<div class="kt-q3' + (odottaa ? '' : ' two') + '" data-kt-kysymykset>' + _q(esc, 'nakyyko_fokus', t(OTSIKOT.nakyyko_fokus), q1v, q1c, q1s) + _q(esc, 'treenataanko', t(OTSIKOT.treenataanko), q2v, q2c, q2s) + q3 + '</div>';
  }
  /* Osat-kortti (.osat): yläotsikko "OSAT · {jakson nimi}", rivi = painike (osaFn(pid, koodi) avaa viikkohavaintopaneelin tämä osa valittuna) tai pelkkä näyttö (Master: ei osaFn). Tilat: itsenäisesti · ohjatusti · ei vielä · arvioi; viikon osa: "viikon osa". */
  /* Merkintöjen nimi: rooli sanana (+ nimi jos tiedossa: "Mika V. (valmentaja)"). c.nimet(uid) → nimi | tyhjä. */
  function _merkitsija(h, c) { var sana = _txt(c, 'kt_r_' + h.rooli); if (sana === 'kt_r_' + h.rooli) sana = h.rooli || ''; var nimi = typeof c.nimet === 'function' ? c.nimet(h.uid) : ''; return nimi ? nimi + ' (' + sana + ')' : sana; }
  /* Osan merkintärivi: "valmentaja 9.10. · VP 9.10."; jos arvot eroavat "valmentaja: ohjatusti 9.10. · VP: itsenäisesti 9.10."; vanha merkintä ilman osa_havainnot-tietoa "aiempi merkintä". Pääarvo (osa_arviot) on rivin tila. */
  /* Osan meta = VIIMEISIN arvio: "itsenäisesti · Tero Koskela 9.10." (henkilön nimi; rooli vain jos nimeä ei tunneta; "SA" ei koskaan). Eroavat arviot: uusin + "· arviot eroavat" (avautuu paikallaan, kaikki arviot). Ei "aiempi merkintä" -tekstiä. → { meta, kaikki:[teksti], eroavat } */
  function _nimiTaiTyhja(h, c) {
    var n = typeof c.nimet === 'function' ? c.nimet(h.uid) : ''; if (n) return n;
    if (h.rooli === 'super_admin' || h.rooli === 'superadmin') return '';
    var sana = _txt(c, 'kt_r_' + h.rooli); return sana === 'kt_r_' + h.rooli ? (h.rooli || '') : sana;
  }
  /* v2 (uusi sivu, D248): merkintälista ja "arviot eroavat" käyttävät SAMOJA sanoja kuin havaintonapit (Ei vielä / Ohjatusti / Itsenäisesti → pienellä), ei osarivin tila-sanastoa (osaa jo / tällä viikolla / myöhemmin); tekijän rooli AINA mukana ("ei vielä · valmentaja 14.10.", "itsenäisesti · VP 9.10."). */
  function _arvioTekstiV2(h, c) {
    var sana = _txt(c, TILA_V[OSA_TILAT[h.arvo]]), rooli = _rooliNorm(h.rooli), rs = rooli ? _txt(c, 'kt_r_' + rooli) : '', nimi = typeof c.nimet === 'function' ? c.nimet(h.uid) : '';
    if (!rs || rs === 'kt_r_' + rooli) rs = rooli || '';
    return [sana.charAt(0).toLowerCase() + sana.slice(1), [nimi, rs, h.pvm ? _pvmTxt(c, h.pvm) : ''].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  }
  function _arvioTeksti(h, c) { if (c && c.v2 === true) return _arvioTekstiV2(h, c); return [_txt(c, TILA_ST[OSA_TILAT[h.arvo]]), [_nimiTaiTyhja(h, c), h.pvm ? _pvmTxt(c, h.pvm) : ''].filter(Boolean).join(' ')].filter(Boolean).join(' · '); }
  function tmKtOsaMeta(o, c) {
    var hs = ((o && o.havainnot) || []).slice().sort(function (a, b) { var pa = String(a.pvm || ''), pb = String(b.pvm || ''); return pa < pb ? -1 : (pa > pb ? 1 : ((a.rooli === 'super_admin' ? 0 : 1) - (b.rooli === 'super_admin' ? 0 : 1))); });   // sama päivä: ylläpito ensin → uusimmaksi nousee seuran oma henkilö
    if (!hs.length) return { meta: '', kaikki: [], kaikkiRivit: [], eroavat: false, lauseita: false };
    var rev = hs.slice().reverse();
    return { meta: _arvioTeksti(hs[hs.length - 1], c), kaikki: rev.map(function (h) { return _arvioTeksti(h, c); }), kaikkiRivit: rev.map(function (h) { return { teksti: _arvioTeksti(h, c), lause: h.lause || null }; }), eroavat: hs.some(function (h) { return h.arvo !== hs[0].arvo; }), lauseita: hs.some(function (h) { return !!h.lause; }) };
  }
  function tmKtHavaintoRivi(o, c) { var m = tmKtOsaMeta(o, c); return m.meta; }
  function tmKtOsatHTML(d, c) {
    d = d || {}; c = c || {}; var esc = c.esc || _esc, t = function (k) { return _txt(c, k); }, osat = d.osat || [];
    var rivit = osat.length ? osat.map(function (o) {
      var on = !!(d.viikonOsa && d.viikonOsa.k === o.k), cls = 'kt-osa-r' + (on ? ' on' : (o.tila === 'itsenaisesti' ? ' ok' : (c.v2 === true && o.tila === 'ei_viela' ? ' ei' : ''))), st = on ? t('kt_fokus_merkki') : (o.tila ? t(TILA_ST[o.tila]) : (c.v2 === true ? '' : t('kt_st_arvioi'))), m = tmKtOsaMeta(o, c), mer = m.meta;
      if (c.v2 === true && !on && o.tila === 'itsenaisesti') st = '✓ ' + st;   // "osaa jo": turkoosi reuna + ✓ + himmeä tausta (CSS .ok); "myöhemmin" himmeämpi (.ei)
      var avattava = c.v2 === true ? (m.eroavat || m.lauseita) : m.eroavat;   // v2 (uusi sivu): arvioimaton osa = tyhjä tila-sarake, ei "arvioi"-tekstiä
      var eroaa = avattava ? ' · <span class="kt-eroavat" role="button" tabindex="0" data-kt-eroavat onclick="event.stopPropagation();this.closest(\'[data-kt-osa]\').classList.toggle(\'auki\')">' + esc(t(m.eroavat ? 'kt_arviot_eroavat' : 'kt_nayta_lause')) + '</span>' : '';
      var sis = '<span class="kt-osa-k">' + esc(o.k) + '</span><span>' + esc(o.nimi) + '</span><span class="kt-osa-st' + (on ? ' kt-fokus-merkki' : '') + (!on && !o.tila ? ' arvioi' : '') + '">' + esc(st) + '</span>' + (mer ? '<span class="kt-osa-mer kt-hk" data-kt-merkinnat>' + tmKtHk(esc(mer)) + eroaa + '</span>' : '')
        + (avattava ? '<span class="kt-osa-kaikki kt-hk" data-kt-kaikki-arviot>' + (c.v2 === true ? m.kaikkiRivit.map(function (x) { return '<span>' + tmKtHk(esc(x.teksti)) + (x.lause ? '<span class="kt-osa-lause" data-kt-lause>“' + esc(x.lause) + '”</span>' : '') + '</span>'; }) : m.kaikki.map(function (x) { return '<span>' + tmKtHk(esc(x)) + '</span>'; })).join('') + '</span>' : '');   // .kt-hk: "Pelaajan silmin" piilottaa merkintärivit
      return c.osaFn && c.pid ? '<button type="button" class="' + cls + '" data-kt-osa="' + esc(o.koodi) + '" onclick="' + esc(c.osaFn + '(' + JSON.stringify(c.pid) + ',' + JSON.stringify(o.koodi) + ')') + '">' + sis + '</button>' : '<div class="' + cls + '" data-kt-osa="' + esc(o.koodi) + '">' + sis + '</div>';
    }).join('') : '<div class="kt-meta">' + esc(t('kt_ei_osia')) + '</div>';
    var vo = osat.filter(function (o) { return d.viikonOsa && d.viikonOsa.k === o.k; })[0];   // K1c: Ydinasiat-otsikon alle yksi rivi "Tällä viikolla: {ydinasia}"
    var viikonRivi = vo ? '<div class="kt-viikon-rivi" data-kt-viikon-rivi>' + esc(t('kt_talla_viikolla_rivi').replace('{nimi}', vo.nimi || '')) + '</div>' : '';
    return '<div data-kt-osat><span class="kt-eb">' + esc(t('kt_osat') + (d.jaksoNimi ? ' · ' + d.jaksoNimi : '')) + '</span>' + viikonRivi + '<div class="kt-osat">' + rivit + '</div></div>';
  }
  /* Viikkohavaintopaneeli (D100) signaalikortin sisällä: otsikko näyttää valitun osan kirjaimen ja nimen; kolme .btn.q (valittu = täytetty); napautus tallentaa (tallennaFn → _vpJfOsaArvioSet, ei uutta kirjoituspolkua). VEO-linkki ja Peru. */
  function tmKtPaneeliHTML(d, c) {
    d = d || {}; c = c || {}; var esc = c.esc || _esc, t = function (k) { return _txt(c, k); }, osat = d.osat || [];
    var o = osat.filter(function (x) { return x.koodi === d.valittu; })[0] || d.viikonOsa || osat[0] || null, pid = c.pid;
    var fn = function (nimi, args) {   // rikkinäistä onclickiä ei renderöidä hiljaa: puuttuva funktio/argumentti (esim. pid) → virhe
      if (!nimi || args.some(function (a) { return a == null || a === ''; })) throw new Error('tmKtPaneeliHTML: onclick-argumentti puuttuu (' + nimi + ': ' + JSON.stringify(args) + ')');
      return esc(nimi + '(' + args.map(function (a) { return JSON.stringify(a); }).join(',') + ')');
    };
    var h = '<div class="kt-pan" data-kt-havainto-paneeli><div class="kt-pan-h">' + esc(t('kt_pan_otsikko')) + (o ? ' · ' + esc(o.k) + ' ' + esc(o.nimi) : '') + '</div>';
    if (!o) h += '<div class="kt-meta">' + esc(t('kt_pan_ei_osia')) + '</div>';
    else {
      var oma = (o.havainnot || []).filter(function (x) { return d.uid && x.uid === d.uid; })[0] || null;   // oma aiempi valinta korostettuna (muiden merkinnät vain tietona)
      h += (o.havainnot || []).filter(function (x) { return !(d.uid && x.uid === d.uid); }).map(function (x) { return '<div class="kt-meta kt-hk" data-kt-muu-merkinta>' + tmKtHk(esc(_cap(_merkitsija(x, Object.assign({}, c, { nimet: d.nimet }))) + ' ' + t('kt_hav_merkitsi') + ': ' + t(TILA_V[OSA_TILAT[x.arvo]]).toLowerCase() + (x.pvm ? ' ' + _pvmTxt(d, x.pvm) : ''))) + '</div>'; }).join('');
      h += '<div class="kt-pan-opts">' + [['ei_viela', 1], ['ohjatusti', 2], ['itsenaisesti', 3]].map(function (a) {
      return '<button type="button" class="kt-btn' + (oma && oma.arvo === a[1] ? '' : ' q') + '" data-kt-havainto-arvo="' + a[1] + '" onclick="' + fn(c.tallennaFn, [pid, d.avain, o.koodi, a[1]]) + '">' + esc(t(TILA_V[a[0]])) + '</button>';
      }).join('') + '</div>';
    }
    return h + '<div class="kt-pan-act"><button type="button" class="kt-btn g" data-kt-havainto-veo onclick="' + fn(c.veoFn, [pid]) + '">' + esc(t('kt_pan_veo')) + '</button><button type="button" class="kt-btn g" data-kt-havainto-peru onclick="' + fn(c.peruFn, []) + '">' + esc(t('kt_pan_peru')) + '</button></div></div>';
  }

  /* YKSI kirjoitusydin osa-arvion tallennukselle (VP + Master; A13 jatko 3–4, D108): rooli + uid luetaan KIRJAUTUMISESTA (auth.uid, claim rooli getIdTokenResult:sta; kuoren antamaan rooliin vain jos claim ei ole saatavilla).
     Kirjoitetaan yhdessä update-kutsussa dot-polkuina (tmPaivitaJaksofokus): (1) jaksofokus.osa_havainnot.<konsepti>.<koodi>.<oma uid> = { arvo, pvm, rooli } — oma rivi, korvaa vain oman aiemman; (2) jaksofokus.osa_arviot.<konsepti> (voimassa oleva arvo)
     VAIN jos kirjoittaja on valmentajarooli TAI johdon (VP/UTJ/sihteeri/SA) merkintä ilman valmentajan merkintää → VP ei koskaan korvaa valmentajaa. Toisen uid:n riviä ei kirjoiteta koskaan (Rules ei voi rajata sisäkkäisiä avaimia → rajaus täällä).
     d: { db, sid, auth (() => currentUser), KS (TM_KEHITYSSILMUKKA), demo, uid?, rooli?, nyt? (() => Date), toast(teksti, 'ok'|'error'), t, viesti, demoLisa, virheTeksti(teksti, virhe), paivita, nayta }
     → Promise<boolean> (true = tallennettu tai demo-lokaali; false = ei jaksoa / virhe — virhe näkyy toastina). Päivä paikallisena päivänä (§7.26). */
  function _paivaIso(dt) { return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'); }
  /* B2c: viikkohistoria — jaksofokus.osa_havainnot_vk.<konsepti>.<koodi>.<vvvv-Www>.<uid>; viikkonumero jaetusta lib/tm_viikko.js:stä (ISO 8601, D140). null jos pvm tai lib puuttuu (ei historiaa, nykytila kirjoitetaan silti). */
  function _vkTunniste(pvm) {
    var V = _req('TM_VIIKKO', './tm_viikko.js'), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(pvm || '')); if (!V || !m) return null;
    return V.tmIsoViikkoYMD(+m[1], +m[2], +m[3]).tunniste;
  }
  function _vkPolku(konsepti, koodi, pvm, uid) { var w = _vkTunniste(pvm); return w ? 'osa_havainnot_vk.' + konsepti + '.' + koodi + '.' + w + '.' + uid : null; }
  function _vkRivi(jf, konsepti, koodi, w, uid) { var x = jf && jf.osa_havainnot_vk && jf.osa_havainnot_vk[konsepti] && jf.osa_havainnot_vk[konsepti][koodi] && jf.osa_havainnot_vk[konsepti][koodi][w]; return x && x[uid] ? Object.assign({}, x[uid]) : undefined; }
  function _vkAseta(jf, konsepti, koodi, w, uid, rivi) {   // paikallinen kopio: rivi undefined → poistetaan
    jf.osa_havainnot_vk = jf.osa_havainnot_vk || {}; var k = (jf.osa_havainnot_vk[konsepti] = jf.osa_havainnot_vk[konsepti] || {}), kk = (k[koodi] = k[koodi] || {}), ww = (kk[w] = Object.assign({}, kk[w]));
    if (rivi === undefined) delete ww[uid]; else ww[uid] = rivi;
    if (!Object.keys(ww).length) delete kk[w];
  }
  /* PR 1b-2: osa-arvion kirjoitus (ja Kumoa) kulkee tm_sisainen.js:n tmJaksofokusKirjoita:n kautta → osa_havainnot/osa_havainnot_vk dual-write sisainen/tiedot:iin kun lippu on päällä; PR 2d: A-polut VAIN sisainen:iin; lib puuttuu → virhe (ei raakaa osapäivitystä). */
  function _jfKirjoita(d, pid, polut) {
    var S = _req('TM_SISAINEN', './tm_sisainen.js');
    if (!S || typeof S.tmJaksofokusKirjoita !== 'function') return Promise.reject(new Error('TM_SISAINEN_PUUTTUU'));   // PR 2d: fail-closed (raaka update veisi osa_havainnot pelaajadokumenttiin)
    return S.tmJaksofokusKirjoita(d.db, d.sid, pid, polut, {});
  }
  function tmKtTallennaOsaArvio(d, p, konsepti, koodi, arvo, lause) {
    d = d || {}; var jf = p && p.jaksofokus, ilm = function (txt, tyyppi) { if (typeof d.toast === 'function') d.toast(txt, tyyppi); };
    if (!jf || !konsepti || !koodi || !d.KS || !(arvo === 1 || arvo === 2 || arvo === 3)) return Promise.resolve(false);
    var demo = !!(d.demo || !d.sid), cu = typeof d.auth === 'function' ? d.auth() : null, uid = (cu && cu.uid) || d.uid || 'demo', viesti = d.viesti || _txt(d, 'kt_osa_tallennettu');
    jf.osa_havainnot = jf.osa_havainnot || {}; jf.osa_arviot = jf.osa_arviot || {};
    var ennen = { oma: jf.osa_havainnot[konsepti] && jf.osa_havainnot[konsepti][koodi] && jf.osa_havainnot[konsepti][koodi][uid], arvio: jf.osa_arviot[konsepti] ? jf.osa_arviot[konsepti][koodi] : undefined };
    var ennenKartta = jf.osa_arviot[konsepti] ? Object.assign({}, jf.osa_arviot[konsepti]) : null, kirjoitettuArvio = false, vkAvain = null, vkTunn = _vkTunniste(_paivaIso(d.nyt ? d.nyt() : new Date())), vkEnnen = vkTunn ? _vkRivi(jf, konsepti, koodi, vkTunn, uid) : undefined, lauseKirjoitettu = typeof lause === 'string' && !!lause.trim();   // B2: Kumoa palauttaa täsmälleen edellisen tilan
    /* Paikallinen päivitys SYNKRONISESTI (näkymä päivittyy heti): alustava rooli = kuoren rooli; kun claim selviää ja rooli eroaa, sovelletaan uudelleen alkutilasta (palautus → sama laskenta oikealla roolilla). */
    var sovella = function (rooliRaaka) {
      var rooli = _rooliNorm(rooliRaaka) || 'tuntematon';
      var hk = (jf.osa_havainnot[konsepti] = jf.osa_havainnot[konsepti] || {}), hkk = (hk[koodi] = Object.assign({}, hk[koodi]));
      if (ennen.oma) hkk[uid] = ennen.oma; else delete hkk[uid];   // palautus alkutilaan
      if (vkTunn && String(konsepti).indexOf('.') < 0) _vkAseta(jf, konsepti, koodi, vkTunn, uid, vkEnnen);
      var ar = jf.osa_arviot[konsepti] = Object.assign({}, jf.osa_arviot[konsepti]); if (ennen.arvio !== undefined) ar[koodi] = ennen.arvio; else delete ar[koodi];
      var muidenValmentajat = Object.keys(hkk).some(function (u) { return u !== uid && hkk[u] && !_onJohto(hkk[u].rooli); });
      var oma = { arvo: arvo, pvm: _paivaIso(d.nyt ? d.nyt() : new Date()), rooli: rooli }; if (typeof lause === 'string' && lause.trim()) oma.lause = lause.trim(); hkk[uid] = Object.assign({}, ennen.oma, oma);   // aiempi lause säilyy kun napautus ei anna uutta (B2b)   // B2: valinnainen lause samassa omassa rivissä (kirjoittaja + päivä mukana)
      var kirjoitaArvio = (!_onJohto(rooli) && rooli !== 'tuntematon') ? true : !muidenValmentajat;   // valmentaja aina; johto/tuntematon vain ilman valmentajan merkintää
      if (kirjoitaArvio) ar[koodi] = arvo; kirjoitettuArvio = kirjoitaArvio;
      var osa = {}; if (String(konsepti).indexOf('.') >= 0) { osa.osa_havainnot = jf.osa_havainnot; if (kirjoitaArvio) osa.osa_arviot = jf.osa_arviot; }
      else { var rp = 'osa_havainnot.' + konsepti + '.' + koodi + '.' + uid + '.'; Object.keys(oma).forEach(function (k) { osa[rp + k] = oma[k]; });
        var vkp = _vkPolku(konsepti, koodi, oma.pvm, uid); if (vkp) { vkAvain = vkp; _vkAseta(jf, konsepti, koodi, vkTunn, uid, Object.assign({}, vkEnnen, oma)); Object.keys(oma).forEach(function (k) { osa[vkp + '.' + k] = oma[k]; }); }   /* B2c: viikkohistoria — viikon merkintä kirjoitetaan viikkoavaimen alle (sama viikko korvaa itsensä) */   /* B2b: vain omat kentät (arvo, pvm, rooli [, lause]) — rivin koko korvaus pyyhkisi aiemman lauseen */ if (kirjoitaArvio) osa['osa_arviot.' + konsepti] = ar; }
      return { rooli: rooli, polut: d.KS.tmPaivitaJaksofokus(p, osa).polut };
    };
    var alku;
    try { alku = sovella(d.rooli); } catch (e) { var txt0 = _txt(d, 'kt_tallennus_virhe'); ilm(typeof d.virheTeksti === 'function' ? d.virheTeksti(txt0, e) : txt0, 'error'); return Promise.resolve(false); }
    if (typeof d.nayta === 'function') d.nayta();
    if (demo) { ilm(viesti + (d.demoLisa || ''), 'ok'); if (d.paivita) d.paivita(); return Promise.resolve(true); }
    return Promise.resolve().then(function () { return cu ? cu.getIdToken(true) : null; })
      .then(function () { return cu && typeof cu.getIdTokenResult === 'function' ? cu.getIdTokenResult().then(function (r) { return r && r.claims ? r.claims.rooli : null; }, function () { return null; }) : null; })   // rooli claimista, ei kuoren väitteestä
      .then(function (claim) { var lopullinen = claim ? sovella(claim) : alku; if (lopullinen.rooli !== alku.rooli && typeof d.nayta === 'function') d.nayta(); return lopullinen; })
      .then(function (l) { return _jfKirjoita(d, p.id, l.polut); })
      .then(function () {
        if (typeof d.kumoaFn === 'function' && String(konsepti).indexOf('.') < 0) d.kumoaFn(function () {   // B2: Kumoa (5 s) — palauttaa oman rivin ja (jos se kirjoitettiin) voimassa olevan arvon; paikallinen tila vasta onnistumisen jälkeen
          var del = d.poista, polut = {}; if (!del) return Promise.resolve(false);
          var rp = 'jaksofokus.osa_havainnot.' + konsepti + '.' + koodi + '.' + uid, kirjoitetut = ['arvo', 'pvm', 'rooli'].concat(lauseKirjoitettu ? ['lause'] : []);   // Kumoa palauttaa vain kirjoitetut kentät (napautus ei koskenut lauseeseen → lause säilyy)
          if (!ennen.oma) polut[rp] = del; else kirjoitetut.forEach(function (k) { polut[rp + '.' + k] = ennen.oma[k] !== undefined ? ennen.oma[k] : del; });
          if (kirjoitettuArvio) polut['jaksofokus.osa_arviot.' + konsepti] = ennenKartta ? ennenKartta : del;
          if (vkAvain) { var vp = 'jaksofokus.' + vkAvain; if (!vkEnnen) polut[vp] = del; else kirjoitetut.forEach(function (k) { polut[vp + '.' + k] = vkEnnen[k] !== undefined ? vkEnnen[k] : del; }); }   // B2c: viikkohistoria palautuu samalla (ei aiempaa viikon riviä → poisto)
          return _jfKirjoita(d, p.id, polut).then(function () {
            var hk2 = jf.osa_havainnot[konsepti][koodi] = Object.assign({}, jf.osa_havainnot[konsepti][koodi]);
            if (!ennen.oma) delete hk2[uid]; else { var rivi = Object.assign({}, hk2[uid]); kirjoitetut.forEach(function (k) { if (ennen.oma[k] !== undefined) rivi[k] = ennen.oma[k]; else delete rivi[k]; }); hk2[uid] = rivi; }
            if (kirjoitettuArvio) { if (ennenKartta) jf.osa_arviot[konsepti] = ennenKartta; else delete jf.osa_arviot[konsepti]; }
            if (vkAvain && vkTunn) { if (!vkEnnen) _vkAseta(jf, konsepti, koodi, vkTunn, uid, undefined); else { var vr = _vkRivi(jf, konsepti, koodi, vkTunn, uid) || {}; kirjoitetut.forEach(function (k) { if (vkEnnen[k] !== undefined) vr[k] = vkEnnen[k]; else delete vr[k]; }); _vkAseta(jf, konsepti, koodi, vkTunn, uid, vr); } }
            if (typeof d.nayta === 'function') d.nayta(); return true;
          }).catch(function (e) { if (typeof console !== 'undefined') console.warn('[osa-arvio kumoa]', e && e.message); var txt = _txt(d, 'kt_kumoa_virhe'); ilm(typeof d.virheTeksti === 'function' ? d.virheTeksti(txt, e) : txt, 'error'); return false; });
        });
        if (!d.eiToastia) ilm(viesti + ' ✓', 'ok'); if (d.paivita) d.paivita(); return true; })
      .catch(function (e) { if (typeof console !== 'undefined') console.warn('[osa-arvio]', e && e.message); var txt = _txt(d, 'kt_tallennus_virhe'); ilm(typeof d.virheTeksti === 'function' ? d.virheTeksti(txt, e) : txt, 'error'); return false; });
  }
  /* Viikkohavaintopaneelin käsittelijät (VP + Master, yksi toteutus): tilan (S.havaintoAuki/-Osa) hallinta, oikeustarkistus, VEO = Lisää klippi, tallennus = d.kirjoita (→ tmKtTallennaOsaArvio).
     d: { S, pelaaja(pid), voi(p), toast, eiOikeutta (teksti), nayta(), kirjoita(p, avain, koodi, arvo), veo(pid) } → { avaa(pid, koodi?), sulje(), veo(pid), tallenna(pid, avain, koodi, arvo) } */
  function tmKtHavaintoKasittelijat(d) {
    var S = d.S, sulje = function () { S.havaintoAuki = null; S.havaintoOsa = null; };
    return {
      avaa: function (pid, koodi) { var p = d.pelaaja(pid); if (!p) return false; if (!d.voi(p)) { if (d.toast) d.toast(typeof d.eiOikeutta === 'function' ? d.eiOikeutta() : d.eiOikeutta, 'err'); return false; } S.havaintoAuki = pid; S.havaintoOsa = koodi || null; d.nayta(); return true; },
      sulje: function () { sulje(); d.nayta(); },
      veo: function (pid) { return d.veo(pid); },
      tallenna: function (pid, avain, koodi, arvo, lause) { var p = d.pelaaja(pid); if (!p || !d.voi(p)) return false; sulje(); var r = lause === undefined ? d.kirjoita(p, avain, koodi, arvo) : d.kirjoita(p, avain, koodi, arvo, lause); d.nayta(); if (r && typeof r.then === 'function') r.then(function () { d.nayta(); }); return true; }   // paikallinen päivitys tapahtuu synkronisesti ennen kirjoitusta → näyttö heti
    };
  }

  /* KOKO Tänään-näkymä (VP + Master; shell antaa vain datan ja funktioiden nimet). p = pelaaja, tila = tmJaksoTila.
     c: { esc, t, pvmFn, hk, toimiFn, osaFn, tallennaFn, veoFn, peruFn, paneeli (bool), voiKirjoittaa (bool), kentta (HTML), kaanon (fn), tanaan (ISO),
          sigCtx: { nyt, profiili, askel, vkEiVastattu, nimi }, vk (tmKtVkKooste | null), havainto: { auki, osa } }
     Viikon osa -sääntö (tmKtViikonOsa) ohjaa signaalin perustelua, Q1:tä, Osat-korttia ja paneelin oletusta; kaikki osat itsenäisesti → havaintoa ei pyydetä. */
  /* Ydinvahvuuden alue {x,y,w,h} (D98; asetetaan PR 4:ssä klikkaamalla). Puuttuu / epäkelpo → null → ei kenttäpiirrosta. */
  function tmKtAlue(p) { var a = p && p.ydinvahvuus && p.ydinvahvuus.alue; return a && [a.x, a.y, a.w, a.h].every(function (v) { return typeof v === 'number' && isFinite(v); }) ? { x: a.x, y: a.y, w: a.w, h: a.h } : null; }
  function _katselmusIso(jf) {   // katselmus = jakson päättymispäivä (alku + kesto × 7 pv), paikallinen päivä
    if (!jf) return null; var d = typeof jf.alku === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(jf.alku) ? new Date(jf.alku + 'T12:00:00') : (jf.alkoi ? new Date(jf.alkoi) : null);
    if (!d || isNaN(d.getTime())) return null; d.setDate(d.getDate() + (Number(jf.kesto_vk) > 0 ? Number(jf.kesto_vk) : 4) * 7); return _paivaIso(d);
  }
  /* Jaksokortti (kun aluetta ei ole): konsepti · osat a–e tiloineen · vk X/6 · katselmuspäivä. d: { nimi, viikko:{n,k}|null, osat, viikonOsa, katselmus (ISO), kaynnissa } — c: { esc, t, pvmFn } */
  function tmKtJaksoKorttiHTML(d, c) {
    d = d || {}; c = c || {}; var esc = c.esc || _esc, t = function (k) { return _txt(c, k); }, osat = d.osat || [], vo = d.viikonOsa;
    var meta = [d.viikko ? t('kt_vk_lyhyt') + ' ' + d.viikko.n + '/' + d.viikko.k : '', d.katselmus ? t('kt_katselmus') + ' ' + _pvmTxt(c, d.katselmus) : ''].filter(Boolean).join(' · ');
    var chips = c.v2 === true ? '' : osat.map(function (o) { var on = !!(vo && vo.k === o.k), st = on ? t('kt_st_viikon_osa') : (o.tila ? t(TILA_ST[o.tila]) : t('kt_st_arvioi')); return '<span class="kt-chip' + (on ? ' kt-chip-ok' : '') + '" data-kt-jk-osa="' + esc(o.koodi || o.k) + '">' + esc(o.k + ' · ' + st) + '</span>'; }).join('');
    var cta = d.asetaAlueFn ? '<div class="kt-jk-cta"><button type="button" class="kt-linkki" data-kt-aseta-alue onclick="' + esc(d.asetaAlueFn) + '">' + esc(t(c.v2 === true ? 'ka_aseta' : 'kt_aseta_alue')) + '</button></div>' : '';   // B1: ei aluetta → ei tyhjää kenttää: jaksokortti + CTA Polkuun
    return '<div class="kt-ev kt-jk" data-kt-jaksokortti><span class="kt-eb">' + esc(t('kt_jakso')) + '</span><div class="kt-ev-h">' + esc(d.nimi || t('kt_ei_jaksoa_kortti')) + '</div>'
      + (meta ? '<div class="kt-jk-meta">' + tmKtHk(esc(meta)) + '</div>' : '') + (chips ? '<div class="kt-jk-osat">' + chips + '</div>' : '') + cta + '</div>';
  }
  /* Kalenteri Tänään-näkymään (K35-1, D193): shell antaa c.kalenteri (seuran tapahtumat, VP:n Timestamp tai Masterin pvm + HH:MM); puuttuu → ei muutosta.
     tauko = koko seuran tai pelaajan joukkueen tauko tänään · seuraava = pelaajan seuraava harjoitus tai ottelu (ryhmät mukana, TM_RYHMAT-sääntö). */
  function tmKtKalenteri(p, kalenteri, nyt) {
    if (!p || !Array.isArray(kalenteri)) return { tauko: null, seuraava: null };
    var KY = _req('TM_KALENTERI_KYSELYT', './tm_kalenteri_kyselyt.js'); if (!KY || !KY.tmOnTauko) return { tauko: null, seuraava: null };
    var n = nyt instanceof Date ? nyt.getTime() : (typeof nyt === 'number' ? nyt : Date.now()), tauko = KY.tmOnTauko(kalenteri, n);
    if (!tauko.tauko) [p.joukkue].concat(p.joukkueet || []).filter(Boolean).some(function (j) { var x = KY.tmOnTauko(kalenteri, n, j); if (x.tauko) { tauko = x; return true; } return false; });
    return { tauko: tauko.tauko ? tauko : null, seuraava: KY.tmSeuraavaTapahtuma(kalenteri, { pelaaja: p, tyyppi: ['harjoitus', 'ottelu', 'talenttileiri'], nyt: n }) };
  }
  function _klo(ms) { try { return new Intl.DateTimeFormat('fi-FI', { timeZone: 'Europe/Helsinki', hour: '2-digit', minute: '2-digit' }).format(new Date(ms)); } catch (e) { var d = new Date(ms); return d.getHours() + '.' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); } }
  function tmKtTanaanKoko(p, tila, c) {
    c = c || {}; var esc = c.esc || _esc, t = function (k) { return _txt(c, k); };
    var TS = _req('TM_TANAAN_SIGNAALI', './tm_tanaan_signaali.js'), PT = _req('TM_POLUN_TILA', './tm_polun_tila.js'), SXL = _req('TM_SITOUMUS', './tm_sitoumus.js'), TK = _TKt();
    var jf = p && p.jaksofokus, nakyy = tmKtKysymyksetNakyy(tila), kaynnissa = !!(tila && (tila.tila === 'kaynnissa' || tila.tila === 'vahvistettu'));
    var osat = tmKtOsat(jf, { kaanon: c.kaanon }), vo = kaynnissa ? tmKtViikonOsaJakso(osat, jf, c.tanaan) : null, kaikkiHallussa = kaynnissa && osat.length > 0 && !vo;
    var sit = nakyy && SXL ? SXL.tmSitoumus(p) : null, sg = c.sigCtx || {}, kal = tmKtKalenteri(p, c.kalenteri, sg.nyt);
    var sig = TS ? TS.tmTanaanSignaali(p, Object.assign({}, sg, { tauko: kal.tauko, tila: tila, eiHavaintoa: kaikkiHallussa, rooli: c.rooli || sg.rooli, keskustelu: c.keskustelu === true }), { t: c.t }) : null, e = sig && sig.ensisijainen;
    var viikko = TK && c.tanaan ? TK.tmTanaanTila(p, { tanaan: c.tanaan }).viikko : null;
    var KSP = _req('TM_KENTTA_SPEC', './tm_kentta_spec.js'), spec = KSP ? KSP.tmKenttaSpec(p, { rooli: 'henkilokunta', tanaan: c.tanaan, kaanon: c.kaanon, ilmanOsia: c.v2 === true || c.ilmanOsia === true }) : null, alue = spec ? (spec.alueAsetettu ? spec.ase.alue : null) : tmKtAlue(p);   // B1: YKSI adapteri (lib/tm_kentta_spec.js); puuttuessa (välimuisti) vanha käytös
    var why = e && e.avain === 'havainto' && vo ? _fmt(t(viikko ? 'kt_sig_why_osa' : 'kt_sig_why_osa_ilman'), { n: viikko && viikko.n, vk: viikko && viikko.k, k: vo.k, nimi: vo.nimi }) : '';
    var ala = [];   // sitoumusrivi vain kun se vaatii toimenpiteen — se on jo kysymyskortti "Sitoutui · vahvista"; vahvistettu sitoumus ei näy signaalikortissa (Tero 11.10.)
    var paneeli = '', paneeliOikea = false;
    var HV = _req('TM_KT_HAVAINTO', './tm_kt_havainto.js');
    if (c.inline === true && HV && c.paneeli && c.voiKirjoittaa && e && e.avain === 'havainto' && vo && jf && jf.konsepti_avain) {   // B2 (D100): viikkohavainto suoraan signaalikortissa (yksi napautus tallentaa); lause/VEO → alasheet (c.lisaFn)
      try { paneeli = HV.tmKtHavaintoInlineHTML({ osa: vo, avain: jf.konsepti_avain, uid: c.uid }, { esc: esc, t: c.t, pid: p.id, tallennaFn: c.tallennaFn, lisaFn: c.lisaFn }); paneeliOikea = !!paneeli; } catch (er) { if (typeof console !== 'undefined') console.error('[Tänään] inline-havainto:', er && er.message); }
    }
    if (!paneeliOikea && c.paneeli && c.voiKirjoittaa && c.havainto && c.havainto.auki) {
      var viesti = function (k) { return '<div class="kt-pan" data-kt-havainto-paneeli="ei"><div class="kt-meta">' + esc(t(k)) + '</div></div>'; };   // tila, jossa käyttäjälle ei näy mitään, ei saa syntyä
      if (!(jf && jf.konsepti_avain)) paneeli = viesti('kt_pan_ei_jaksoa');
      else { try { paneeli = tmKtPaneeliHTML({ osat: osat, viikonOsa: vo, valittu: c.havainto.osa, avain: jf.konsepti_avain, uid: c.uid, nimet: c.nimet }, Object.assign({}, c, { pid: p.id })); paneeliOikea = true; } catch (e) { if (typeof console !== 'undefined') console.error('[Tänään] viikkohavaintopaneeli:', e && e.message); paneeli = viesti('kt_pan_virhe'); } }
    }   // pid kuuluu AINA mukaan (hotfix: onclick="_ktHavaintoTallenna(,…)")
    var jaksoton = !(jf && (jf.konsepti_avain || jf.konsepti_nimi || jf.ohjelma)) && !(jf && jf.tila === 'valittavana'), alueCta = '', voiAsettaa = c.v2 === true && c.voiKirjoittaa !== false && c.toimiFn && c.alueMahdollinen !== false;
    if (c.v2 === true && jaksoton && e && e.avain === 'ei_tietoa' && alue) {   // PR B (22 v2): jaksoton pelaaja, alue asetettu: "Aloita jakso ydinvahvuudesta"
      var yv = p.ydinvahvuus || {}, pv = yv.asetettu_pvm ? _pvmTxt(c, yv.asetettu_pvm) : '';
      sig = Object.assign({}, sig, { ensisijainen: Object.assign({}, e, { teksti: t('ka_aloita_ydinvahvuudesta') }) });
      why = _fmt(t(yv.kuvaus ? 'ka_alue_merkitty' : 'ka_alue_merkitty_ilman_nimea'), { nimi: yv.kuvaus || '', pvm: pv });
    }
    var sigHTML = TS && e ? TS.tmTanaanSignaaliHTML(sig, { esc: esc, t: c.t, toimiFn: c.toimiFn, pid: p.id, hk: c.hk || tmKtHk, why: why, sisalto: paneeli, piilotaNappi: paneeliOikea, alarivit: ala }) : (paneeli ? '<div class="kt-sig n">' + paneeli + '</div>' : '');
    var T = nakyy && PT ? PT.tmPolunTila(p, { askel: sg.askel ? { avain: sg.askel.avain, tila: sg.askel.tila } : null, blokit: null }) : null;
    var qHTML = T ? tmKtKysymyksetHTML({ osat: osat, viikonOsa: vo, vk: c.vk, sit: sit, nakyy: nakyy, q1pvm: tmKtHavaintoPvm(vo ? [vo] : osat), tauko: kal.tauko, seuraava: kal.seuraava }, { esc: esc, t: c.t, pvmFn: c.pvmFn, toimiFn: c.toimiFn, pid: p.id }) : '';
    var osatHTML = tmKtOsatHTML({ osat: osat, viikonOsa: vo, jaksoNimi: jf && jf.konsepti_nimi }, { esc: esc, t: c.t, osaFn: c.paneeli && c.voiKirjoittaa ? c.osaFn : null, pid: p.id, nimet: c.nimet, v2: c.v2 });
    var kenttaHTML = alue ? (typeof c.kenttaFn === 'function' ? c.kenttaFn(alue, p, spec) : (c.kentta || ''))
      : (c.v2 === true && !(jf && (jf.konsepti_nimi || jf.konsepti_avain || jf.ohjelma)) ? '' : tmKtJaksoKorttiHTML({ nimi: jf && jf.konsepti_nimi, viikko: viikko, osat: osat, viikonOsa: vo, katselmus: _katselmusIso(jf), kaynnissa: kaynnissa, asetaAlueFn: c.voiKirjoittaa !== false && c.toimiFn && !(c.v2 === true && c.alueMahdollinen === false) ? c.toimiFn + "('" + p.id + "','" + (c.v2 === true ? 'aseta_alue' : 'avaa_polku') + "')" : '' }, { v2: c.v2, esc: esc, t: c.t, pvmFn: c.pvmFn }));   // ei aluetta (D98) → EI kenttäpiirrosta: jaksokortti + CTA samaan kohtaan; alue → tmKentta (reitti, viikkomerkit, osat adapterista)
    if (voiAsettaa && !alue && kenttaHTML.indexOf('data-kt-aseta-alue') < 0) {   // K1: linkki aina kun aluetta ei ole eikä alue ole mahdoton (5v5) — jaksokortti (jakso käynnissä) sisältää saman linkin jo itse
      alueCta = '<div class="kt-jk-cta" data-kt-alue-cta><button type="button" class="kt-linkki" data-kt-aseta-alue onclick="' + esc(c.toimiFn + "('" + p.id + "','aseta_alue')") + '">' + esc(t('ka_aseta')) + '</button></div>';
    }
    return tmKtTanaanHTML({ ilmanKenttaa: c.v2 === true && !alue, kenttaHTML: kenttaHTML, signaaliHTML: sigHTML + alueCta, kysymyksetHTML: qHTML, osatHTML: osatHTML + (c.toimintakorttiHTML || '') });
  }

  /* 13 §1: kolme kysymystä näytetään vasta kun jakso on aktiivinen (käynnissä · vahvistettu · päättynyt); "sitoumus odottaa" = tilakoneen 'vahvistettu'. Tilatunnisteet täällä, ei adaptereiden render-JS:ssä. */
  function tmKtKysymyksetNakyy(tila) { var n = tila && tila.tila; return n === 'kaynnissa' || n === 'vahvistettu' || n === 'paattynyt'; }
  function tmKtSitoumusOdottaa(tila) { return !!(tila && tila.tila === 'vahvistettu'); }
  function _tyhja(cls, otsikko, ohje, nappiTeksti, fn, esc) {
    return '<div id="ktNakyma" class="kt-shell" data-kt-tila="' + cls + '"><div class="kt-sivu" style="text-align:center;padding-top:80px"><h1 class="kt-nimi">' + esc(otsikko) + '</h1>' + (ohje ? '<p class="kt-meta" style="margin:10px 0 18px">' + esc(ohje) + '</p>' : '')
      + (fn ? '<button type="button" class="kt-nappi kt-nappi-ens" data-kt-sulje onclick="' + esc(fn) + '">' + esc(nappiTeksti) + '</button>' : '') + '</div></div>';
  }
  function tmKtEiOikeuttaHTML(opts) { opts = opts || {}; var esc = opts.esc || _esc; return _tyhja('ei_oikeutta', _txt(opts, 'kt_ei_oikeutta'), _txt(opts, 'kt_ei_oikeutta_ohje'), _txt(opts, 'kt_takaisin'), opts.suljeFn ? opts.suljeFn + '()' : '', esc); }
  function tmKtEiLoydyHTML(opts) { opts = opts || {}; var esc = opts.esc || _esc; return _tyhja('ei_loydy', _txt(opts, 'kt_ei_loydy'), '', _txt(opts, 'kt_takaisin'), opts.suljeFn ? opts.suljeFn + '()' : '', esc); }
  function tmKtLataaHTML(opts) { opts = opts || {}; var esc = opts.esc || _esc; return _tyhja('lataa', _txt(opts, 'kt_lataa'), '', '', '', esc); }

  /* Ikävaihe nimeltä (CLAUDE.md §14: 10–12 Leikkijä · 13–15 Rakentaja · 16–19 Showcase). ika vuosina | null → ''. */
  function tmKtIkavaihe(ika) { var n = Number(ika); if (ika == null || !isFinite(n) || n <= 0) return ''; return n <= 12 ? 'Leikkijä' : n <= 15 ? 'Rakentaja' : 'Showcase'; }
  /* Edellinen/seuraava listan järjestyksessä (ei kierrä ympäri: ensimmäisellä ei edellistä, viimeisellä ei seuraavaa). ids: [pid] listan järjestyksessä. */
  function tmKtJarjestys(ids, pid) {
    var l = Array.isArray(ids) ? ids : [], i = l.indexOf(pid); if (i < 0) return { edellinen: null, seuraava: null, n: 0, yht: l.length };
    return { edellinen: i > 0 ? l[i - 1] : null, seuraava: i < l.length - 1 ? l[i + 1] : null, n: i + 1, yht: l.length };
  }

  var API = { FI: FI, tmKtKatselmusIso: _katselmusIso, tmKtKalenteri: tmKtKalenteri, tmKtAlue: tmKtAlue, tmKtJaksoKorttiHTML: tmKtJaksoKorttiHTML, tmKtOsaMeta: tmKtOsaMeta, tmKtIkavaihe: tmKtIkavaihe, tmKtJarjestys: tmKtJarjestys, tmKtHk: tmKtHk, tmKtHkLuvut: tmKtHkLuvut, tmKtCss: tmKtCss, tmKtKehysHTML: tmKtKehysHTML, tmKtTanaanHTML: tmKtTanaanHTML, tmKtKysymyksetHTML: tmKtKysymyksetHTML, tmKtVkKooste: tmKtVkKooste, tmKtOsaJako: tmKtOsaJako, tmKtOsat: tmKtOsat, tmKtViikonOsa: tmKtViikonOsa, tmKtViikonOsaJakso: tmKtViikonOsaJakso, tmKtValittuOsa: _valittuOsa, tmKtOsatYhteenveto: tmKtOsatYhteenveto, tmKtOsatHTML: tmKtOsatHTML, tmKtPaneeliHTML: tmKtPaneeliHTML, tmKtTanaanKoko: tmKtTanaanKoko, tmKtTallennaOsaArvio: tmKtTallennaOsaArvio, tmKtHavainnot: tmKtHavainnot, tmKtHavaintoPvm: tmKtHavaintoPvm, tmKtHavaintoRivi: tmKtHavaintoRivi, tmKtHavaintoKasittelijat: tmKtHavaintoKasittelijat, tmKtKysymyksetNakyy: tmKtKysymyksetNakyy, tmKtSitoumusOdottaa: tmKtSitoumusOdottaa, tmKtEiOikeuttaHTML: tmKtEiOikeuttaHTML, tmKtEiLoydyHTML: tmKtEiLoydyHTML, tmKtLataaHTML: tmKtLataaHTML };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.TM_KEHITYSTYOPOYTA = API;
})(typeof window !== 'undefined' ? window : this);
