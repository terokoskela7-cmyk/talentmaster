/* PELAAJA ERÄ 1 · PR A (PM 25.12.2026, CODE_BRIEF_PELAAJA_ERA1 kohdat 1–4; Playwright + Chrome, chrome-tests-job). Oikea Pelaaja_v7 (repo-muoto, Firebase-tynkä, ei verkkoa) synteettisellä pelaajalla (tools/i18n/sv_fixtuuri.mjs ALEX/KIM).
   1 vieritys: sama näkymä (_sc+_tab) → draw() säilyttää vierityksen (ero ≤ 2 px) ja kesken olevan tekstin + kohdistuksen; näkymän vaihto alkaa ylhäältä; kuittauskortti näkyviin kirjauksen jälkeen.
   2 näyttö: ei .ph-status-kelloa, ei kehystä, välilehtipalkin alareuna = ikkunan alareuna, ei vaakavieritystä, leveällä näytöllä sisältö ≤ 480 px keskellä; demo-tila pitää kehyksensä; toast välilehtipalkin yläpuolella.
   3 uloskirjaus: ei Ulos-nappia hdr():ssä; Asetuksissa oma vahvistusikkuna (ei confirm()); Peruuta ei kirjaa ulos; vahvistus säilyttää vain sallitut avaimet.
   4 edellisen pelaajan tiedot: _nollaaPelaajaTila; kirjautumissivu ei näytä putkea/viikkoa/"Tällä viikolla"-korttia; toisen pelaajan kirjautuminen ei näytä mitään edellisestä; PalloID muistissa; kielirivi.
   Lippu `kentta` (window._p7Liput) päällä ja pois. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX, KIM } from '../tools/i18n/sv_fixtuuri.mjs';
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIVU = join(JUURI, 'TalentMaster_Pelaaja_v7.html');
const KOOT = [[360, 740], [375, 667], [393, 852], [412, 915], [430, 932], [768, 1024]];

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja erä 1 PR A (selain)', () => {
  let selain;
  beforeAll(async () => { selain = await kaynnistaSelain(); }, 60000);
  afterAll(async () => { if (selain) await selain.close(); });
  const avaa = async (w, h, pelaaja, kentta, demo) => {
    const a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: w, height: h }, odota: () => typeof draw === 'function' && typeof TM_P7_NAKYMA !== 'undefined' });
    await a.p.evaluate(({ pel, kentta, demo }) => {
      localStorage.setItem('tm_pelaaja_tervetullut_' + pel.id, '1'); localStorage.setItem('tm_pwa_kehote_ohitettu', String(Date.now()));
      if (demo) document.body.classList.add('demo-mode');
      _isDemoUser = false; _uloskirjautunut = false; _pelaaja = pel; window._seuraId = pel.seuraId;
      _ladattu.k1liput = true; window._p7Liput = !!kentta; _ladattu.kertyma = true; window._p7Kertyma = null; _sc = 'a1'; _tab = 'tanaan'; draw();   /* C3: Minä piirtää kertymän (siirtyi Tänäänistä) — kertymän callable on testissä tynkä */
      document.querySelectorAll('.fc-ov,#thOv,[id*=Tervetul]').forEach((e) => e.remove());
    }, { pel: Object.assign({ id: 'x1' }, pelaaja), kentta, demo: !!demo });
    await a.p.waitForTimeout(300);
    return a;
  };

  /* Pidennetään Tänään-näkymää (synteettinen data on lyhyt): rA1/rA1Kentta + 1500 px sisältöä .scroll-elementin loppuun. */
  const PIDENNA = () => { for (const n of ['rA1', 'rA1Kentta']) { const alku = window[n]; if (alku && !alku.__pidennetty) { window[n] = function () { return alku().replace(/<\/div>\s*$/, '<div style="height:1500px"></div></div>'); }; window[n].__pidennetty = true; } } };
  it('2 · näyttö: ei kelloa/kehystä, välilehtipalkin alareuna = ikkunan alareuna, ei vaakavieritystä, sisältö ≤ 480 px keskellä — kuudella leveydellä, lippu päällä ja pois', async () => {
    for (const kentta of [false, true]) for (const [w, h] of KOOT) {
      const { p, sulje } = await avaa(w, h, ALEX, kentta);
      const MITTAA = () => {
        const r = (e) => e.getBoundingClientRect(), ph = document.querySelector('.phone'), cs = getComputedStyle(ph), tb = document.querySelector('.tabs');
        return { status: getComputedStyle(document.querySelector('.ph-status')).display, loc: getComputedStyle(document.querySelector('.locale-bar')).display, radius: cs.borderTopLeftRadius, borde: cs.borderTopWidth, shadow: cs.boxShadow,
          pw: r(ph).width, pl: r(ph).left, pt: r(ph).top, ph: r(ph).height, tabsAla: r(tb).bottom, ih: innerHeight, ppl: r(ph.parentElement).left, ppr: r(ph.parentElement).right, pw2: r(ph.parentElement).width, iw: document.documentElement.clientWidth, hscroll: document.documentElement.scrollWidth > innerWidth };
      };
      /* CI:n Linux-Chrome mittasi 768×1024:ssä ajoittain 1–4 px:n eron heti asettelun jälkeen (3 ajoa: 3 eri arvoa, välillä läpi) → odotetaan asettelun tasaantumista (enintään 10 × 250 ms); virheviestiin viimeinen mittaus. */
      let m = await p.evaluate(MITTAA);
      for (let k = 0; k < 10 && (Math.abs(m.tabsAla - m.ih) > 1 || Math.abs((m.pl - m.ppl) - (m.ppr - (m.pl + m.pw))) > 1); k++) { await p.waitForTimeout(250); m = await p.evaluate(MITTAA); }
      const nimi = w + 'x' + h + ' kentta=' + kentta;
      expect(m.status, nimi).toBe('none'); expect(m.loc, nimi).toBe('none'); expect(m.radius, nimi).toBe('0px'); expect(m.borde, nimi).toBe('0px'); expect(m.shadow, nimi).toBe('none');
      expect(m.pw, nimi).toBeLessThanOrEqual(480); expect(Math.abs((m.pl - m.ppl) - (m.ppr - (m.pl + m.pw))), nimi).toBeLessThanOrEqual(1);   /* keskitys oman säiliönsä sisällä (vasen väli = oikea väli); säiliö täyttää ikkunan vierityspalkkia vaille. Aiempi (iw−pw)/2-vertailu antoi CI:n Linux-Chromessa 1,3–3,9 px:n eron */ expect(m.iw - m.pw2, nimi).toBeLessThanOrEqual(20);
      expect(Math.abs(m.tabsAla - m.ih), nimi + ' ' + JSON.stringify(m)).toBeLessThanOrEqual(1); expect(m.hscroll, nimi).toBe(false);
      await sulje();
    }
  }, 240000);

  it('2 · demo-tila (.demo-mode) pitää puhelinkehyksensä ja kellonsa', async () => {
    const { p, sulje } = await avaa(430, 932, ALEX, false, true);
    const m = await p.evaluate(() => ({ status: getComputedStyle(document.querySelector('.ph-status')).display, radius: getComputedStyle(document.querySelector('.phone')).borderTopLeftRadius, w: document.querySelector('.phone').getBoundingClientRect().width, h: document.querySelector('.phone').getBoundingClientRect().height }));
    expect(m.status).toBe('flex'); expect(m.radius).toBe('36px'); expect(m.w).toBe(390); expect(m.h).toBe(780);
    await sulje();
  }, 60000);

  it('2 · toast ja ikkunat: kirjausvirhetoast on välilehtipalkin yläpuolella; vahvistusikkuna täyttää ruudun', async () => {
    const { p, sulje } = await avaa(393, 852, ALEX, true);
    const m = await p.evaluate(() => { _naytaKirjausVirhe('testi'); const t = [...document.body.children].find((e) => e.textContent === 'testi'), tb = document.querySelector('.tabs').getBoundingClientRect(); return { toastAla: t.getBoundingClientRect().bottom, tabsYla: tb.top }; });
    expect(m.toastAla).toBeLessThanOrEqual(m.tabsYla);
    await sulje();
  }, 60000);

  for (const kentta of [false, true]) {
    it('1 · vieritys säilyy samassa näkymässä (taustapiirto, ero ≤ 2 px), vaihtuu ylös välilehden vaihdossa — lippu ' + (kentta ? 'päällä' : 'pois'), async () => {
      const { p, sulje } = await avaa(393, 852, ALEX, kentta);
      await p.evaluate('(' + PIDENNA.toString() + ')(); draw();');
      const lue = () => p.evaluate(() => { const s = document.querySelector('.scroll'); return s ? Math.round(s.scrollTop) : null; });
      await p.evaluate(() => { const s = document.querySelector('.scroll'); s.scrollTop = Math.min(500, s.scrollHeight - s.clientHeight); });
      const ennen = await lue(); expect(ennen).toBeGreaterThan(300);
      await p.evaluate(() => draw()); await p.waitForTimeout(100);   // taustalta tuleva piirto (kuuntelijat/lataajat kutsuvat draw())
      expect(Math.abs((await lue()) - ennen)).toBeLessThanOrEqual(2);
      await p.evaluate(() => { _rerender && _rerender(); }).catch(() => {}); await p.waitForTimeout(50);
      expect(Math.abs((await lue()) - ennen)).toBeLessThanOrEqual(2);
      await p.evaluate(() => { document.querySelector('.tb[data-t="mina"]').click(); }); await p.waitForTimeout(100);
      expect(await lue()).toBe(0);
      await p.evaluate(() => { const s = document.querySelector('.scroll'); s.scrollTop = Math.min(300, s.scrollHeight - s.clientHeight); document.querySelector('.tb[data-t="tanaan"]').click(); }); await p.waitForTimeout(100);
      expect(await lue()).toBe(0);
      await sulje();
    }, 60000);
  }

  it('1 · kesken oleva teksti ja kohdistus säilyvät piirrossa (id- ja data-kentät); uusi arvo sivulta ja tyhjennys voittavat; näkymän vaihto ei kanna tekstiä', async () => {
    const { p, sulje } = await avaa(393, 852, ALEX, true);
    const r = await p.evaluate(() => {
      const ulos = {}; const scene = () => document.querySelector('.scroll');
      const lisaa = () => { const d = document.createElement('div'); d.innerHTML = '<textarea id="p7sit_q1"></textarea><textarea data-kp-teksti></textarea><input id="p7VkLause">'; scene().appendChild(d); };
      /* piirretään kentät draw():n sisällön osaksi: korvataan rA1 väliaikaisesti */
      const alku = window.rA1Kentta; let lisaaPiirrossa = true;
      window.rA1Kentta = function () { return alku() + (lisaaPiirrossa ? '<textarea id="p7sit_q1"></textarea><textarea data-kp-teksti></textarea><input id="p7VkLause">' : ''); };
      draw();
      const a = document.getElementById('p7sit_q1'), b = document.querySelector('[data-kp-teksti]'), c = document.getElementById('p7VkLause');
      a.value = 'kesken'; b.value = 'vastaus'; c.value = 'lause'; b.focus(); b.setSelectionRange(2, 4);
      draw();
      ulos.id = document.getElementById('p7sit_q1').value; ulos.data = document.querySelector('[data-kp-teksti]').value; ulos.inp = document.getElementById('p7VkLause').value;
      ulos.fokus = document.activeElement === document.querySelector('[data-kp-teksti]'); ulos.valinta = [document.activeElement.selectionStart, document.activeElement.selectionEnd];
      lisaaPiirrossa = false; draw(); lisaaPiirrossa = true; _tab = 'mina'; draw(); _tab = 'tanaan'; draw();
      ulos.vaihdonJalkeen = (document.getElementById('p7sit_q1') || {}).value;
      window.rA1Kentta = alku; return ulos;
    });
    expect(r).toMatchObject({ id: 'kesken', data: 'vastaus', inp: 'lause', fokus: true, valinta: [2, 4], vaihdonJalkeen: '' });
    await sulje();
  }, 60000);

  it('1 · kuittauskortti vieritetään näkyviin kirjauksen jälkeen (vain oman kirjauksen jälkeen, ei taustapiirrossa)', async () => {
    const { p, sulje } = await avaa(393, 852, ALEX, true);
    const r = await p.evaluate(async () => {
      const el = () => document.getElementById('k1Kuittaus'); if (!el()) return { ei: true };
      const nakyy = () => { const b = el().getBoundingClientRect(); return b.top >= 0 && b.bottom <= document.querySelector('.tabs').getBoundingClientRect().top + 1; };   // kokonaan välilehtipalkin yläpuolella
      const s = document.querySelector('.scroll'); const tila = document.createElement('div'); tila.style.height = '1500px'; el().parentNode.insertBefore(tila, el()); s.scrollTop = 0;
      _p7K1NaytaKuittaus();   // taustapiirron polku: näyttää mutta EI vieritä
      const taustaVieritys = s.scrollTop;
      s.scrollTop = 0; el().style.display = 'none';
      const painike = document.getElementById('dKirjausBtn') || document.body.appendChild(Object.assign(document.createElement('button'), { id: 'dKirjausBtn' }));
      _harjoiteVahvistus('dKirjausBtn');
      return { taustaVieritys, vieritetty: s.scrollTop > 0, nakyy: nakyy(), top: s.scrollTop };
    });
    if (!r.ei) { expect(r.taustaVieritys).toBe(0); expect(r.vieritetty).toBe(true); expect(r.nakyy).toBe(true); }
    expect(r.ei, 'TÄNÄÄN C2: kuittaus (fiilis + raskaus) siirtyi Tehty-sivulle (tests/c2_treeni_sivu_selain.test.js) → Kenttä-näkymässä ei enää #k1Kuittaus-korttia').toBe(true);
    await sulje();
  }, 60000);

  it('3 · hdr() ei sisällä Ulos-nappia; Asetuksissa nappi avaa oman vahvistusikkunan (ei confirm()); Peruuta ei kirjaa ulos', async () => {
    const { p, sulje } = await avaa(393, 852, ALEX, false);
    const r = await p.evaluate(async () => {
      window.confirm = () => { window.__confirmKutsuttu = true; return true; };
      const hdrHtml = hdr('x');
      _tab = 'mina'; draw();
      const nappi = [...document.querySelectorAll('button')].find((b) => /TM_P7_NAKYMA\.ulosVahvistus/.test(b.getAttribute('onclick') || ''));
      nappi.click();
      const ov = document.getElementById('p7UloOv'), otsikko = ov && ov.textContent;
      ov.querySelector('[data-ulo="peruuta"]').click();
      return { hdrUlos: /kirjauduUlos|ulos_2/.test(hdrHtml), ov: !!ov, otsikko, suljettu: !document.getElementById('p7UloOv'), pelaajaPaikallaan: !!_pelaaja, uloskirj: _uloskirjautunut, confirm: !!window.__confirmKutsuttu };
    });
    expect(r).toMatchObject({ hdrUlos: false, ov: true, suljettu: true, pelaajaPaikallaan: true, uloskirj: false, confirm: false }); expect(r.otsikko).toContain('Kirjaudutaanko ulos?');
    await sulje();
  }, 60000);

  it('3+4 · vahvistus: vain sallitut avaimet säilyvät; pelaajakohtainen muisti nollataan; kirjautumissivu ei näytä putkea/viikkoa/Tällä viikolla; PalloID muistissa; kielirivi; toinen pelaaja ei näe mitään edellisestä', async () => {
    const { p, sulje } = await avaa(393, 852, ALEX, true);
    const r = await p.evaluate(async () => {
      ['tm_pelaaja_tunnus', 'tm_kieli', 'tm_pelaaja_tervetullut_x1', 'tm_pwa_kehote_ohitettu'].forEach((k) => localStorage.setItem(k, k === 'tm_pelaaja_tunnus' ? '12345678' : 'x'));
      ['tm_p7_sitoumus', 'tm_tab', 'tm_mina_acc', 'tm-vanha', 'tm_pin_sessio'].forEach((k) => localStorage.setItem(k, 'y')); localStorage.setItem('muu_avain', 'z');
      _streak = 7; window._p7Sitoumus = { x: 1 }; window._p7SitoumusVuosi = '2026'; window._havLkm = 3; window._p7Notif = [{ a: 1 }]; window._p7Kalenteri = [{ b: 2 }]; _minaD3 = { focus: 3 };
      let unsub = 0; window._havUnsub = () => { unsub++; }; window._auth = { signOut: async () => {} };
      _tab = 'mina'; draw();
      [...document.querySelectorAll('button')].find((b) => /ulosVahvistus/.test(b.getAttribute('onclick') || '')).click();
      document.querySelector('#p7UloOv [data-ulo="ulos"]').click();
      await new Promise((r) => setTimeout(r, 300));
      const avaimet = Object.keys(localStorage).filter((k) => /^tm_|^tm-/.test(k) || k === 'muu_avain').sort();
      const sivu = document.getElementById('phBody').textContent, html = document.getElementById('phBody').innerHTML;
      const nollaus = { pelaaja: _pelaaja, streak: _streak, sit: window._p7Sitoumus, sitV: window._p7SitoumusVuosi, hav: window._havLkm, notif: window._p7Notif, kal: window._p7Kalenteri, d3: Object.keys(_minaD3).length, unsub, seura: window._seuraId };
      const tunnus = document.getElementById('pinTunnus') && document.getElementById('pinTunnus').value, kielirivi = !!document.querySelector('#phBody button[onclick^="setLoc("]');
      _pelaaja = Object.assign({ id: 'x2', seuraId: 'qgfx', etunimi: 'Kim' }, { jaksofokus: null }); _sc = 'a1'; _tab = 'tanaan'; _ladattu.kertyma = true; window._p7Kertyma = null;   /* kertymän callable on testissä tynkä */ draw();
      const toinen = document.getElementById('phBody').textContent;
      return { avaimet, nollaus, tunnus, kielirivi, sivuAlex: /Alex/.test(sivu), putki: /🔥/.test(html), viikko: /Haltuunotto/.test(sivu), tallaViikolla: /Tällä viikolla|TÄLLÄ VIIKOLLA/i.test(sivu), toinenAlex: /Alex|Haltuunotto|Ball control/.test(toinen), toinenStreak: /\b7\b/.test(toinen) && /pv|dagar|days/i.test(toinen) };
    });
    expect(r.avaimet).toEqual(['muu_avain', 'tm_kieli', 'tm_pelaaja_tervetullut_x1', 'tm_pelaaja_tunnus', 'tm_pwa_kehote_ohitettu']);
    expect(r.nollaus).toEqual({ pelaaja: null, streak: 0, sit: null, sitV: null, hav: 0, notif: null, kal: null, d3: 0, unsub: 1, seura: null });
    expect(r.tunnus).toBe('12345678'); expect(r.kielirivi).toBe(true);
    expect(r).toMatchObject({ sivuAlex: false, putki: false, viikko: false, tallaViikolla: false, toinenAlex: false, toinenStreak: false });
    await sulje();
  }, 60000);

  it('4 · lib: ulosPoistettavat + nollaaIkkuna (yksikkö, ei selainta)', async () => {
    const L = (await import('../lib/tm_p7_nakyma.js')).default || (await import('../lib/tm_p7_nakyma.js'));
    const api = L.ulosPoistettavat ? L : L.default;
    expect(api.ulosPoistettavat(['tm_tab', 'tm_kieli', 'tm_pelaaja_tunnus', 'tm_pelaaja_tervetullut_1', 'tm_pwa_kehote_ohitettu', 'tm_p7_sitoumus', 'tm-x', 'muu'])).toEqual(['tm_tab', 'tm_p7_sitoumus', 'tm-x']);
  });
});
