/* Taktiikkataulun editori oikealla hiirellä (VP_v25, 1280×900, oikea lib/tm_kaavio_ui.js). Ajetaan vain chrome-tests-vaiheessa.
   Kattaa: pieni tärähdys + myöhempi raahaus (selaimen oma drag-and-drop → pointercancel), klikkaus/tuplaklikkaus → raahaus,
   kentän paikka ei hyppää kun pelaaja valitaan. vm-hiekkalaatikko ei näe näitä (ei oikeaa hiirtä eikä selaimen drag-and-dropia). */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
const SIVU = join(dirname(fileURLToPath(import.meta.url)), '..', 'TalentMaster_VP_v25.html');
const SPEC = { avain: 'y_h0', suunta: 'ylos', pelimuoto: '8v8', nimi: { fi: 'Esimerkki' },
  pelaajat: [{ id: 'O1', joukkue: 'oma', rooli: 'tuki', x: 35, y: 74 }, { id: 'O2', joukkue: 'oma', rooli: 'tuki', x: 65, y: 74 }, { id: 'V1', joukkue: 'vastustaja', rooli: 'paine', x: 45, y: 40 }],
  liikkeet: [] };

describe.skipIf(!CHROME_KAYTOSSA)('Taulu · hiiri (selain)', () => {
  let selain, a;
  beforeAll(async () => {
    selain = await kaynnistaSelain();
    a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: 1280, height: 900 }, odota: () => typeof _kaavioAvaaEditori === 'function' });
  }, 60000);
  afterAll(async () => { if (a) await a.sulje(); if (selain) await selain.close(); }, 60000);
  const avaa = async () => {
    await a.p.evaluate((spec) => {
      window._uid = window._uid || 'vp1'; window._seuraId = window._seuraId || 'demo-fc';
      document.getElementById('_kvEditori')?.remove();
      _kaavioAvaaEditori({ id: null, _uusi: true, spec: JSON.parse(JSON.stringify(spec)), review: {} });
    }, SPEC);
    await a.p.waitForSelector('#_kvCanvas svg');
  };
  const piste = (x, y) => a.p.evaluate(([x, y]) => { const r = document.querySelector('#_kvCanvas svg').getBoundingClientRect(); return [r.left + (kaavioEdPX(x) / 300) * r.width, r.top + (kaavioEdPY(y) / 450) * r.height]; }, [x, y]);
  const pos = (id = 'O1') => a.p.evaluate((id) => { const p = _kaavioTila.muokkaus.spec.pelaajat.find((q) => q.id === id); return [p.x, p.y]; }, id);
  const hist = () => a.p.evaluate(() => _kaavioTila.historia.length);
  const veda = async (x, y, dx, dy) => { const [px, py] = await piste(x, y); await a.p.mouse.move(px, py); await a.p.mouse.down(); await a.p.mouse.move(px + dx / 2, py + dy / 2, { steps: 4 }); await a.p.mouse.move(px + dx, py + dy, { steps: 4 }); await a.p.mouse.up(); };

  it('3 px tärähdys, 1 s tauko, 80 px raahaus → siirtyy, ei seuraa hiirtä irrotuksen jälkeen, Kumoa palauttaa', async () => {
    await avaa(); const [px, py] = await piste(35, 74);
    await a.p.mouse.move(px, py); await a.p.mouse.down(); await a.p.mouse.move(px + 3, py); await a.p.mouse.up();
    expect(await pos()).toEqual([35, 74]); expect(await hist()).toBe(0);
    await a.p.waitForTimeout(1000);
    await veda(35, 74, 80, 0);
    const siirretty = await pos(); expect(siirretty).not.toEqual([35, 74]);
    expect(await a.p.evaluate(() => _kaavioTila.drag)).toBeNull();
    await a.p.mouse.move(px + 200, py + 150, { steps: 5 });                 // ilman nappia: ei saa seurata
    expect(await pos()).toEqual(siirretty);
    expect(await hist()).toBe(1);
    await a.p.evaluate(() => _kaavioKumoa()); expect(await pos()).toEqual([35, 74]);
  }, 30000);

  it('klikkaus → raahaus ja tuplaklikkaus → raahaus', async () => {
    await avaa(); const [px, py] = await piste(35, 74);
    await a.p.mouse.click(px, py);
    await veda(35, 74, 80, 0);
    expect((await pos())[0]).toBeGreaterThan(35); expect(await a.p.evaluate(() => _kaavioTila.drag)).toBeNull();
    await avaa(); const [qx, qy] = await piste(65, 74);
    await a.p.mouse.dblclick(qx, qy);
    await veda(65, 74, -80, 0);
    expect((await pos('O2'))[0]).toBeLessThan(65); expect(await a.p.evaluate(() => _kaavioTila.drag)).toBeNull();
    expect(await hist()).toBe(1);
  }, 30000);

  it('pointercancel kesken raahauksen: tila palaa, drag nollautuu, ei historiariviä', async () => {
    await avaa(); const [px, py] = await piste(35, 74);
    await a.p.mouse.move(px, py); await a.p.mouse.down(); await a.p.mouse.move(px + 40, py, { steps: 3 });
    expect(await pos()).not.toEqual([35, 74]);
    await a.p.evaluate(() => document.querySelector('#_kvCanvas svg').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true })));
    expect(await pos()).toEqual([35, 74]); expect(await a.p.evaluate(() => _kaavioTila.drag)).toBeNull(); expect(await hist()).toBe(0);
    await a.p.mouse.up();
  }, 30000);

  it('SVG:n yläreuna on samassa kohdassa ennen pelaajan valintaa ja sen jälkeen', async () => {
    await avaa();
    const ylos = () => a.p.evaluate(() => document.querySelector('#_kvCanvas svg').getBoundingClientRect().top);
    const ennen = await ylos(); const [px, py] = await piste(35, 74);
    await a.p.mouse.click(px, py);
    expect(await a.p.evaluate(() => !!_kaavioTila.valittu)).toBe(true);
    expect(await ylos()).toBe(ennen);
    expect(a.virheet.filter((e) => !/fn\(\.\.\.\)\.then/.test(e))).toEqual([]);
  }, 30000);
});
