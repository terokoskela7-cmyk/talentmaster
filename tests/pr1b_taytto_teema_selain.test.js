/* PR 1b · selain (Playwright + Chrome, kuten k35_6a_taytto_selain): jakson teema mukana Täytä viikossa.
   Masterin OIKEA sivu, Firestore mockattu (tests/helpers/kalenteri_sivu.mjs). Roolit: valmennuspäällikkö (vp) ja valmentaja.
   Kattaa: esikatselussa teema + muokkaus/poisto, Vahvista kirjoittaa treeniteema.konseptit, uuden harjoituksen "Mitä harjoitellaan" (oletus jakson teema),
   muokkauksessa teema vaihtuu/poistuu (FieldValue.delete) vain kun valinta muuttuu. UI-kuvat: TM_KUVAT_DIR=docs/ui-kuvat/<haara> → 1280 ja 390, tumma ja vaalea. */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { sivu, FIXTURE } from './helpers/kalenteri_sivu.mjs';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..'), MASTER = readFileSync(join(JUURI, 'TalentMaster_Master_v16.html'), 'utf8');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
const KAYTOSSA = process.env.TM_CHROME_TESTS !== '0' && !!CHROME;
const KUVAT = process.env.TM_KUVAT_DIR ? join(JUURI, process.env.TM_KUVAT_DIR) : null;
const TAP = [...FIXTURE.historia, FIXTURE.ottelu];
const TEEMAT = { 'seurat/demo/valmennuslinja/teemat': { jaksot: [{ id: 'p13_syksy', joukkue: 'Demo U13', teema: 'Syöttäminen', konsepti: 'y_h2', alkaa: '2026-10-05', paattyy: '2026-11-29', tila: 'hyvaksytty' }] } };

describe.skipIf(!KAYTOSSA)('PR 1b · selain: jakson teema Täytä viikossa', () => {
  const avaa = async (selain, koko, opts) => { const sk = await selain.newContext({ viewport: koko }), p = await sk.newPage(); await p.goto('file://' + sivu(MASTER, JUURI, Object.assign({ tapahtumat: TAP, dokit: TEEMAT }, opts)), { waitUntil: 'domcontentloaded', timeout: 90000 }); await p.waitForSelector('#probe-out', { state: 'attached', timeout: 60000 }); return { sk, p }; };
  const kuva = async (p, nimi) => { if (KUVAT) { mkdirSync(KUVAT, { recursive: true }); await p.screenshot({ path: join(KUVAT, nimi + '.png') }); } };
  for (const rooli of ['vp', 'valmentaja']) {
    it(rooli + ': Täytä viikko → esikatselussa teema; muokkaus: vaihto/poisto; Vahvista kirjoittaa treeniteema.konseptit', async () => {
      const { chromium } = require('playwright-core'), selain = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--allow-file-access-from-files', '--hide-scrollbars'] });
      try {
        const { sk, p } = await avaa(selain, { width: 1280, height: 900 }, { rooli });
        await p.locator('#calTaytaKortti .kv-btn').click(); expect(await p.locator('.kv-ehdotus').count()).toBe(4);
        expect(await p.locator('.kv-ehdotus').first().innerText()).toContain('Syöttäminen');   // teema näkyy jokaisella rivillä
        expect(await p.locator('.kv-ehdotus', { hasText: 'Syöttäminen' }).count()).toBe(4);
        await p.locator('.kv-ehdotus').nth(1).click(); await p.waitForSelector('#calEhdModal select');
        const vaiht = await p.locator('#calEhdModal select option').allInnerTexts(); expect(vaiht[0]).toBe('Ei teemaa'); expect(vaiht[1]).toBe('Syöttäminen · jakson teema'); expect(vaiht.length).toBe(16);
        expect(await p.locator('#calEhdModal select').inputValue()).toBe('jakso');
        expect(await p.evaluate(() => document.querySelector('#calEhdModal select').getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
        await kuva(p, 'taytto_muokkaus_1280_dark');
        await p.locator('#calEhdModal select').selectOption(''); await p.locator('#calEhdModal .cal-modal-ala button:last-child').click();
        expect(await p.locator('.kv-ehdotus', { hasText: 'Syöttäminen' }).count()).toBe(3);   // yksi rivi ilman teemaa
        await p.locator('.kv-ehdotus').nth(2).click(); await p.waitForSelector('#calEhdModal select'); await p.locator('#calEhdModal select').selectOption('k:y_h4'); await p.locator('#calEhdModal .cal-modal-ala button:last-child').click();
        await kuva(p, 'taytto_esikatselu_1280_dark');
        await p.locator('#calTaytaKortti .kv-btn').click(); await p.waitForFunction(() => window.__kirj.length === 4, null, { timeout: 8000 });
        const tt = await p.evaluate(() => window.__kirj.map((o) => o.d.treeniteema || null));
        expect(tt.filter((x) => x && x.konseptit[0] === 'y_h2').length).toBe(2); expect(tt.filter((x) => x === null).length).toBe(1); expect(tt.filter((x) => x && x.avain === 'y_h4' && x.lahde === 'manuaalinen').length).toBe(1);
        tt.filter(Boolean).forEach((x) => expect(x).toMatchObject({ tyyppi: 'teknis_taktinen', koodi: null, pelaajat_id: [] }));
        expect(JSON.stringify(tt.filter((x) => x && x.konseptit[0] === 'y_h2')[0])).toContain('"avain":"p13_syksy"');
        await sk.close();
      } finally { await selain.close(); }
    }, 120000);
  }
  it('muokkaus: teema vaihtuu / poistuu (FieldValue.delete) vain kun valinta muuttuu; ei muutosta → treeniteemaa ei kosketa', async () => {
    const { chromium } = require('playwright-core'), selain = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--allow-file-access-from-files', '--hide-scrollbars'] });
    const E = Object.assign({}, FIXTURE.historia[0], { id: 'e1', pvm: '2026-10-21', luoja_uid: 'u1', treeniteema: { tyyppi: 'teknis_taktinen', avain: 'p13_syksy', nimi: 'Syöttäminen', koodi: null, lahde: 'jakso', konseptit: ['y_h2'], pelaajat_id: [] } });
    try {
      for (const [valinta, odotus] of [[null, 'ei'], ['', 'DEL'], ['k:y_h4', 'y_h4']]) {
        const { sk, p } = await avaa(selain, { width: 1280, height: 900 }, { rooli: 'vp', tapahtumat: [...TAP, E], kutsu: "_calMuokkaaTapahtuma(_kalenteriTapahtumat.find(function(t){return t.id==='e1'}))" });
        await p.waitForSelector('#calModal select, .cal-modal select', { timeout: 15000 }); const sel = p.locator('.cal-modal select', { hasText: 'Ei teemaa' }); expect(await sel.inputValue()).toBe('jakso');
        if (valinta !== null) await sel.selectOption(valinta);
        await p.getByRole('button', { name: 'Tallenna', exact: true }).first().click();
        for (const n of ['Vain tämä', 'Tallenna']) { const b = p.getByRole('button', { name: n, exact: true }); if (await b.count()) { await b.last().click({ timeout: 3000 }).catch(() => {}); } }
        await p.waitForFunction(() => window.__kirj.length >= 1, null, { timeout: 8000 });
        const d = await p.evaluate(() => window.__kirj[0].d);   // batch.set(ref, upd, {merge:true}) → mock kirjaa __kirj:iin
        if (odotus === 'ei') expect('treeniteema' in d).toBe(false); else if (odotus === 'DEL') expect(d.treeniteema).toMatchObject({ _methodName: 'deleteField' }); else expect(d.treeniteema).toMatchObject({ avain: 'y_h4', konseptit: ['y_h4'], lahde: 'manuaalinen' });
        await sk.close();
      }
    } finally { await selain.close(); }
  }, 300000);
  it('uusi harjoitus: "Mitä harjoitellaan" näkyy vain harjoitukselle, oletus = jakson teema; ei-harjoitus piilottaa', async () => {
    const { chromium } = require('playwright-core'), selain = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--allow-file-access-from-files', '--hide-scrollbars'] });
    try {
      const { sk, p } = await avaa(selain, { width: 1280, height: 900 }, { rooli: 'vp', kutsu: "_avaaUusiTapahtuma('2026-10-21')" });
      await p.waitForSelector('#uusiTeemaWrap', { state: 'attached', timeout: 15000 });
      expect(await p.evaluate(() => getComputedStyle(document.getElementById('uusiTeemaWrap')).display)).toBe('block');   // oletustyyppi harjoitus
      expect(await p.locator('#uusiTeemaWrap select').inputValue()).toBe('jakso'); expect((await p.locator('#uusiTeemaWrap label').textContent())).toBe('Mitä harjoitellaan'); await kuva(p, 'uusi_harjoitus_1280_dark');
      await p.locator('#tapahtumaPvm').fill('2027-06-10'); expect(await p.locator('#uusiTeemaWrap select').inputValue()).toBe('');   // päivä jakson ulkopuolella → oletus Ei teemaa (korjaus 3)
      await p.locator('#tapahtumaPvm').fill('2026-10-21'); expect(await p.locator('#uusiTeemaWrap select').inputValue()).toBe('jakso');   // takaisin → jakson teema
      await p.getByRole('button', { name: 'Ottelu', exact: true }).first().click(); expect(await p.evaluate(() => getComputedStyle(document.getElementById('uusiTeemaWrap')).display)).toBe('none');   // ei harjoitus → piiloon
      await p.getByRole('button', { name: 'Harjoitus', exact: true }).first().click(); expect(await p.evaluate(() => getComputedStyle(document.getElementById('uusiTeemaWrap')).display)).toBe('block');
      await p.getByRole('button', { name: 'Tallenna tapahtuma', exact: true }).first().click(); await p.waitForFunction(() => window.__kirj.length >= 1, null, { timeout: 8000 });
      const d = await p.evaluate(() => window.__kirj[0].d); expect(d.tyyppi).toBe('harjoitus'); expect(d.treeniteema).toMatchObject({ tyyppi: 'teknis_taktinen', avain: 'p13_syksy', nimi: 'Syöttäminen', lahde: 'jakso', konseptit: ['y_h2'], pelaajat_id: [] });
      await sk.close();
    } finally { await selain.close(); }
  }, 90000);
});
