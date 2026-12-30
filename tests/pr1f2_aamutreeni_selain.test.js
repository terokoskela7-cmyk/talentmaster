/* PR 1f-2 · selain (Playwright + Chrome, kuten pr1b_taytto_teema_selain): valmentaja muokkaa / siirtää / poistaa VP:n luoman OMAN joukkueen AAMUTREENIN (poimitut pelaajat, joukkue tyhjä, vastuujoukkue = tunniste).
   Masterin OIKEA sivu; tapahtuma kulkee OIKEAN _kalNormalisoi-funktion läpi. Toisen joukkueen / vanhan (ei vastuujoukkuetta) aamutreenissä vain muistiinpanot: nappi ja otsikko "Muistiinpanot". */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { sivu } from './helpers/kalenteri_sivu.mjs';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..'), MASTER = readFileSync(join(JUURI, 'TalentMaster_Master_v16.html'), 'utf8');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));
const KAYTOSSA = process.env.TM_CHROME_TESTS !== '0' && !!CHROME;
const RAAKA = (id, vastuu, pvm, lisa) => ({ id, d: Object.assign({ tyyppi: 'harjoitus', alalaji: 'aamutreeni', nimi: 'Aamutreeni', joukkue: null, joukkue_nimi: null, joukkueet: [], pelaajat_id: ['p1', 'p2'], kohde: { tyyppi: 'pelaajat' }, nakyvyys: 'kaikki', luoja_uid: 'vp-1', paikka: 'Halli', tila: 'suunniteltu', poistettu: false, a: pvm + 'T07:00:00', b: pvm + 'T08:30:00' }, vastuu ? { vastuujoukkue: vastuu } : {}, lisa || {}) });
const kutsu = (lista) => "window._valmentajaData={etunimi:'Vera',sukunimi:'Valmentaja',joukkueet:['demo_u13']};window.confirm=function(){return true};var L=" + JSON.stringify(lista) + ";_kalenteriTapahtumat=L.map(function(o){var a=new Date(o.d.a),b=new Date(o.d.b),d=Object.assign({},o.d,{alkaa:{toDate:function(){return a}},paattyy:{toDate:function(){return b}}});return _kalNormalisoi({id:o.id,data:function(){return d}})});_joukkue='';renderCal();";
const UUSI_OHJE = 'Voit lisätä tähän muistiinpanoja. Muita tietoja muuttaa tapahtuman luoja tai seuran johto.';

describe.skipIf(!KAYTOSSA)('PR 1f-2 · selain: valmentaja + oman joukkueen aamutreeni', () => {
  const avaa = async (selain, lista) => { const sk = await selain.newContext({ viewport: { width: 1280, height: 900 } }), p = await sk.newPage(); await p.goto('file://' + sivu(MASTER, JUURI, { rooli: 'valmentaja', tapahtumat: [], kutsu: kutsu(lista) }), { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#probe-out', { state: 'attached', timeout: 20000 }); expect(await p.locator('#probe-out').textContent()).toBe('ok'); return { sk, p }; };
  const kaynnista = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--allow-file-access-from-files', '--hide-scrollbars'] });
  it('VP:n luoma oman joukkueen aamutreeni: avaa → Muokkaa → nimi, aika, paikka muokattavissa; tyyppi vain Harjoitus; tallennus lähtee oikeilla kentillä', async () => {
    const selain = await kaynnista();
    try {
      const { sk, p } = await avaa(selain, [RAAKA('a1', 'demo_u13', '2026-10-21')]);
      await p.evaluate(() => calEventClick('a1')); await p.getByRole('button', { name: '✏️ Muokkaa' }).waitFor({ timeout: 8000 });
      expect(await p.getByRole('button', { name: '🗑 Poista' }).count()).toBe(1);
      await p.getByRole('button', { name: '✏️ Muokkaa' }).click(); await p.waitForSelector('#calEditModal input[type=text]');
      const M = p.locator('#calEditModal'); expect(await M.locator('input[type=text]').first().isEnabled()).toBe(true); expect(await M.locator('input[type=time]').first().isEnabled()).toBe(true); expect(await M.locator('input[type=text]').nth(1).isEnabled()).toBe(true);
      expect(await M.locator('select').first().locator('option').allInnerTexts()).toEqual(['Harjoitus']);   // tyyppi ei saa muuttua (Rules)
      await M.locator('input[type=text]').first().fill('Aamu uusi'); await M.locator('input[type=text]').nth(1).fill('Kenttä 1'); await M.locator('input[type=time]').first().fill('06:45');
      await p.getByRole('button', { name: 'Tallenna', exact: true }).last().click(); await p.waitForFunction(() => window.__kirj.length >= 1, null, { timeout: 8000 });
      const d = await p.evaluate(() => window.__kirj[0].d);
      expect(d).toMatchObject({ nimi: 'Aamu uusi', paikka: 'Kenttä 1', muokkaaja_uid: 'u1', muokkaaja_nimi: 'Vera Valmentaja' }); expect(d.alkaa).toBeTruthy(); expect(d.muokattu_pvm).toBeTruthy();
      ['vastuujoukkue', 'joukkue', 'joukkueet', 'luoja_uid', 'joukkue_nimi', 'kohde', 'tyyppi'].forEach((k) => expect(k in d, k).toBe(false));   // Rules: nämä eivät saa muuttua
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);
  it('siirto: lomake avautuu ja tallennus kirjoittaa vain alkaa/paattyy + muokkaaja', async () => {
    const selain = await kaynnista();
    try {
      const { sk, p } = await avaa(selain, [RAAKA('a1', 'demo_u13', '2026-10-21')]);
      expect(await p.locator('[draggable=true]').count()).toBe(1);
      await p.evaluate(() => _calSiirto.avaa('a1', '2026-10-22')); await p.waitForSelector('#siirtoTallenna', { timeout: 8000 }); await p.locator('#siirtoAlkaa').fill('06:30'); await p.locator('#siirtoTallenna').click();
      await p.waitForFunction(() => window.__kirj.length >= 1, null, { timeout: 8000 });
      const s = await p.evaluate(() => window.__kirj[0].d); expect(s).toMatchObject({ muokkaaja_uid: 'u1', muokkaaja_nimi: 'Vera Valmentaja' }); expect(s.alkaa && s.paattyy).toBeTruthy(); ['vastuujoukkue', 'joukkue', 'luoja_uid', 'nimi'].forEach((k) => expect(k in s, k).toBe(false));
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);
  it('peruminen: pehmeä poisto lähtee oikeilla kentillä', async () => {
    const selain = await kaynnista();
    try {
      const { sk, p } = await avaa(selain, [RAAKA('a1', 'demo_u13', '2026-10-21')]);
      await p.evaluate(() => calEventClick('a1')); await p.getByRole('button', { name: '🗑 Poista' }).click(); await p.waitForFunction(() => window.__kirj.length >= 1, null, { timeout: 8000 });
      const d = await p.evaluate(() => window.__kirj[0].d); expect(d).toMatchObject({ poistettu: true, poistettu_uid: 'u1', muokkaaja_uid: 'u1' }); ['vastuujoukkue', 'joukkue', 'luoja_uid'].forEach((k) => expect(k in d, k).toBe(false));
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);
  it('toisen joukkueen / vanha / usean joukkueen aamutreeni: ei Poistoa eikä siirtoa; nappi ja otsikko "Muistiinpanot", vain muistiinpanokenttä', async () => {
    const selain = await kaynnista();
    try {
      for (const [id, vastuu] of [['a2', 'demo_u12'], ['a3', null]]) {   // toisen joukkueen; vanha (ei vastuujoukkuetta = kahden joukkueen pelaajat tai ennen 1f-2)
        const { sk, p } = await avaa(selain, [RAAKA(id, vastuu, '2026-10-21')]);
        await p.evaluate((x) => calEventClick(x), id); await p.waitForSelector('#calDetailModal', { timeout: 8000 });
        expect(await p.getByRole('button', { name: '🗑 Poista' }).count()).toBe(0); expect(await p.getByRole('button', { name: '✏️ Muokkaa' }).count()).toBe(0);
        expect(await p.locator('[draggable=true]').count()).toBe(0);
        await p.getByRole('button', { name: '📝 Muistiinpanot' }).click(); await p.waitForSelector('#calEditModal');
        const M = p.locator('#calEditModal'); expect(await M.locator('input[type=text]').count()).toBe(0); expect(await M.locator('textarea').count()).toBe(1);
        expect(await M.innerText()).toContain(UUSI_OHJE); expect((await M.locator('.cal-modal-yla').innerText()).trim().startsWith('Muistiinpanot')).toBe(true); expect(await M.innerText()).not.toContain('Muokkaa tapahtumaa');
        await sk.close();
      }
    } finally { await selain.close(); }
  }, 180000);
});
