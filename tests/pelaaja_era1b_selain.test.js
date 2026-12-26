/* PELAAJA ERÄ 1 · PR B (PM 25.12.2026, CODE_BRIEF_PELAAJA_ERA1 kohdat 5–8; kohta 9 EI toteutettu: seuran nimeä ei voi lukea nykyisillä säännöillä, ks. PR). Playwright + Chrome (chrome-tests-job), synteettinen pelaaja.
   5 "Lisää kalenteriini" -nappi saa .tl-painike-tyylin heti (ei selaimen oletusnappi)   6 Itsearvion Valmis pois käytöstä kunnes yksi kohta valittu
   7 Konseptifokus: ei oletusaihetta ilman jaksofokusta/kehityskohdetta; "Valmentajasi katsoo" vain jaksofokuksella; "Ei ennätyksiä" pois kun Kehityskaari näyttää parannuksia   8 sparkline: parannus nousee myös aikatesteissä (puhdas lib-testi). */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIVU = join(JUURI, 'TalentMaster_Pelaaja_v7.html');
const K = require('../lib/tm_kehityskaari.js');

/* Sparkline-pisteiden y-koordinaatit: [ensimmäinen, viimeinen]. SVG:ssä pienempi y = ylempänä. */
const spark_y = (html) => { const m = /points="([^"]+)"/.exec(html); const pts = m[1].split(' ').map((s) => Number(s.split(',')[1])); return [pts[0], pts[pts.length - 1]]; };
const sarjaA = (arvot) => arvot.map((a, i) => ({ arvo: a, pvm: '2026-0' + (i + 1) + '-01' }));

describe('Pelaaja erä 1 PR B · kohta 8 — kehityskaaren viiva pelaajalle (lib)', () => {
  const pelaajaHtml = (p) => K.tmKaariRenderPelaaja(p, { ika: 12, t: (x) => x });
  it('aikatesti (30 m 5,0 → 4,6 s, pienempi parempi): parannus NOUSEE (viimeinen piste ylempänä kuin ensimmäinen)', () => {
    const html = pelaajaHtml({ hh_historia: [{ pvm: '2026-01-01', lin30m: 5.0 }, { pvm: '2026-06-01', lin30m: 4.6 }] });
    expect(html).toContain('<polyline');
    const [a, b] = spark_y(html); expect(b).toBeLessThan(a);
  });
  it('suurempi parempi (CMJ 20 → 24): parannus nousee kuten ennenkin', () => {
    const html = pelaajaHtml({ hh_historia: [{ pvm: '2026-01-01', cmj: 20 }, { pvm: '2026-06-01', cmj: 24 }] });
    const [a, b] = spark_y(html); expect(b).toBeLessThan(a);
  });
  it('henkilöstön/huoltajan _testiRivi-piirto ennallaan: raaka-arvo (aikatesti 5,0 → 4,6) piirtyy edelleen laskevana', () => {
    const html = K.tmKaariRenderFull({ hh_historia: [{ pvm: '2026-01-01', lin30m: 5.0 }, { pvm: '2026-06-01', lin30m: 4.6 }] }, { esc: (x) => x, t: (x) => x });
    const [a, b] = spark_y(html); expect(b).toBeGreaterThan(a);
  });
  it('tmKaariPelaajaParannukset: sama lista kuin renderin rivit; ei dataa → tyhjä', () => {
    expect(K.tmKaariPelaajaParannukset({ hh_historia: [{ pvm: '2026-01-01', lin30m: 5.0 }, { pvm: '2026-06-01', lin30m: 4.6 }] }).map((m) => m.k)).toEqual(['lin30m']);
    expect(K.tmKaariPelaajaParannukset({})).toEqual([]);
    expect(K.tmKaariPelaajaParannukset({ hh_historia: [{ pvm: '2026-01-01', lin30m: 4.6 }, { pvm: '2026-06-01', lin30m: 5.0 }] })).toEqual([]);
  });
});

describe('Pelaaja erä 1 PR B · kohta 5 — .tl-painike-tyyli napin mukana (lib)', () => {
  it('tmTilausPainikeHTML asentaa tlCss-tyylin sivulle kerran, ennen modaalin avausta', () => {
    const U = require('../lib/tm_kalenteri_tilaus_ui.js');
    const lapset = []; const doc = { head: { appendChild: (e) => lapset.push(e) }, getElementById: (id) => lapset.find((e) => e.id === id) || null, createElement: () => ({}) };
    globalThis.document = doc;
    try {
      const h1 = U.tmTilausPainikeHTML({ t: (x) => x, onclick: 'x()' }); U.tmTilausPainikeHTML({ t: (x) => x, onclick: 'x()' });
      expect(h1).toContain('class="tl-painike"'); expect(lapset.length).toBe(1); expect(lapset[0].id).toBe('tlCss'); expect(lapset[0].textContent).toContain('.tl-painike{');
    } finally { delete globalThis.document; }
  });
});

describe.skipIf(!CHROME_KAYTOSSA)('Pelaaja erä 1 PR B (selain)', () => {
  let selain;
  beforeAll(async () => { selain = await kaynnistaSelain(); }, 60000);
  afterAll(async () => { if (selain) await selain.close(); });
  const avaa = async () => {
    const a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: 393, height: 852 }, odota: () => typeof draw === 'function' && typeof rMinaItsearvio === 'function' });
    await a.p.evaluate((pel) => { localStorage.setItem('tm_pelaaja_tervetullut_' + pel.id, '1'); _isDemoUser = false; _pelaaja = pel; window._seuraId = pel.seuraId; }, Object.assign({ id: 'x1' }, ALEX));
    return a;
  };

  it('5 · "Lisää kalenteriini" -nappi: tyyli (reunus teal, läpinäkyvä tausta) on heti, ennen tilausikkunaa', async () => {
    const { p, sulje } = await avaa();
    const m = await p.evaluate(() => { const U = window.TM_KALENTERI_TILAUS_UI; document.body.insertAdjacentHTML('beforeend', U.tmTilausPainikeHTML({ t: (x) => x, onclick: '' })); const b = document.querySelector('.tl-painike'), cs = getComputedStyle(b); return { bg: cs.backgroundColor, border: cs.borderTopColor, css: !!document.getElementById('tlCss') }; });
    expect(m.css).toBe(true); expect(m.bg).toBe('rgba(0, 0, 0, 0)'); expect(m.border).not.toBe('rgb(118, 118, 118)');
    await sulje();
  }, 60000);

  it('6 · itsearvio: Valmis pois käytöstä kunnes yksi kohta valittu; valinta ottaa napin käyttöön', async () => {
    const { p, sulje } = await avaa();
    const m = await p.evaluate(() => {
      for (const k of Object.keys(_minaD3)) delete _minaD3[k];
      document.body.insertAdjacentHTML('beforeend', '<div id="itsT">' + rMinaItsearvio() + '</div>');
      const b = () => document.getElementById('miaValmis'), ennen = { dis: b().disabled, op: b().style.opacity };
      document.querySelector('#itsT [id^="mia_"]').click();
      return { ennen, jalkeen: { dis: b().disabled, op: b().style.opacity } };
    });
    expect(m.ennen.dis).toBe(true); expect(m.jalkeen.dis).toBe(false); expect(m.jalkeen.op).toBe('1');
    await sulje();
  }, 60000);

  it('7 · konseptifokus: ilman jaksofokusta ja kehityskohdetta lohko pois; kehityskohteella ilman "Valmentajasi katsoo" -lausetta; jaksofokuksella lause', async () => {
    const { p, sulje } = await avaa();
    const m = await p.evaluate(() => {
      const kopio = (x) => Object.assign({}, _pelaaja, x);
      _pelaaja = kopio({ jaksofokus: null, tki_kehityskohde: null }); const ei = rMinaKonseptiFokus();
      _pelaaja = kopio({ jaksofokus: null, tki_kehityskohde: 'syotto' }); const kk = rMinaKonseptiFokus();
      _pelaaja = kopio({ jaksofokus: { konsepti_avain: 'y_h2' }, tki_kehityskohde: null }); const jf = rMinaKonseptiFokus();
      return { ei, kk: kk.length > 0, kkLause: kk.includes(_tKonsepti('valmentaja_katsoo')), jf: jf.length > 0, jfLause: jf.includes(_tKonsepti('valmentaja_katsoo')), lause: _tKonsepti('valmentaja_katsoo') };
    });
    expect(m.lause).toBeTruthy(); expect(m.ei).toBe('');
    expect(m.kk).toBe(true); expect(m.kkLause).toBe(false); expect(m.jf).toBe(true); expect(m.jfLause).toBe(true);
    await sulje();
  }, 60000);

  it('7 · "Ei ennätyksiä vielä" -lohko pois, kun Kehityskaari näyttää parannuksia; muuten teksti säilyy', async () => {
    const { p, sulje } = await avaa();
    const m = await p.evaluate(() => {
      const ilman = Object.assign({}, _pelaaja, { hh_historia: [], tki_historia: [], flei_historia: [], ennatykset: null }), teksti = T('ei_ennatyksia_viela_tee_testi');
      const a = _kkEnnatyksetHTML(ilman, '2_rakentaja');
      const parani = Object.assign({}, ilman, { hh_historia: [{ pvm: '2026-01-01', lin30m: 5.0 }, { pvm: '2026-06-01', lin30m: 4.6 }] });
      const b = _kkEnnatyksetHTML(parani, '2_rakentaja');
      return { aTeksti: a.includes(teksti), bTyhja: b === '', dbg: a.slice(0, 300), teksti };
    });
    expect(m.aTeksti, JSON.stringify(m)).toBe(true); expect(m.bTyhja).toBe(true);
    await sulje();
  }, 60000);
});
