/* PR 1f-fix · selain (Playwright + Chrome, kuten pr1b_taytto_teema_selain): valmentaja muokkaa / siirtää / poistaa VP:n luoman OMAN joukkueen harjoituksen.
   Masterin OIKEA sivu; tapahtuma kulkee OIKEAN _kalNormalisoi-funktion läpi: joukkue 'demo_u13', joukkue_nimi 'FC Demo U14' (nimi ≠ tunniste, kuten tuotannossa kauden vaihdon jälkeen).
   Toisen joukkueen harjoituksessa vain muistiinpanot. */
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
const RAAKA = (id, joukkue, nimi, pvm) => ({ id, d: { tyyppi: 'harjoitus', nimi: 'VP:n harjoitus', joukkue, joukkue_nimi: nimi, joukkueet: [joukkue], kohde: { tyyppi: 'joukkue' }, luoja_uid: 'vp-1', paikka: 'Kenttä 2', tila: 'suunniteltu', poistettu: false, a: pvm + 'T17:30:00', b: pvm + 'T19:00:00' } });
/* kutsu: tapahtumat OIKEAN _kalNormalisoin läpi (Timestamp-tynkä: toDate); valmentajan joukkueet = tunnisteet */
const kutsu = (lista) => "window._valmentajaData={etunimi:'Vera',sukunimi:'Valmentaja',joukkueet:['demo_u13']};window.confirm=function(){return true};var L=" + JSON.stringify(lista) + ";_kalenteriTapahtumat=L.map(function(o){var a=new Date(o.d.a),b=new Date(o.d.b),d=Object.assign({},o.d,{alkaa:{toDate:function(){return a}},paattyy:{toDate:function(){return b}}});return _kalNormalisoi({id:o.id,data:function(){return d}})});_joukkue='';renderCal();";

describe.skipIf(!KAYTOSSA)('PR 1f-fix · selain: valmentaja + oman joukkueen tapahtuma (nimi ≠ tunniste)', () => {
  const avaa = async (selain, lista) => { const sk = await selain.newContext({ viewport: { width: 1280, height: 900 } }), p = await sk.newPage(); await p.goto('file://' + sivu(MASTER, JUURI, { rooli: 'valmentaja', tapahtumat: [], kutsu: kutsu(lista) }), { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#probe-out', { state: 'attached', timeout: 20000 }); expect(await p.locator('#probe-out').textContent()).toBe('ok'); return { sk, p }; };
  const kaynnista = () => require('playwright-core').chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--allow-file-access-from-files', '--hide-scrollbars'] });
  it('VP:n luoma oma harjoitus: avaa → Muokkaa → nimi, aika, paikka muokattavissa; tyyppi vain Harjoitus/Ottelu; tallennus lähtee oikeilla kentillä', async () => {
    const selain = await kaynnista();
    try {
      const { sk, p } = await avaa(selain, [RAAKA('v1', 'demo_u13', 'FC Demo U14', '2026-10-21')]);
      await p.evaluate(() => calEventClick('v1')); await p.getByRole('button', { name: '✏️ Muokkaa' }).waitFor({ timeout: 8000 });
      expect(await p.getByRole('button', { name: '🗑 Poista' }).count()).toBe(1);
      await p.getByRole('button', { name: '✏️ Muokkaa' }).click(); await p.waitForSelector('#calEditModal input[type=text]');
      const M = p.locator('#calEditModal'); expect(await M.locator('input[type=text]').first().isEnabled()).toBe(true); expect(await M.locator('input[type=time]').first().isEnabled()).toBe(true); expect(await M.locator('input[type=text]').nth(1).isEnabled()).toBe(true);
      expect(await M.locator('select').first().locator('option').allInnerTexts()).toEqual(['Harjoitus', 'Ottelu']);
      await M.locator('input[type=text]').first().fill('Uusi nimi'); await M.locator('input[type=text]').nth(1).fill('Halli'); await M.locator('input[type=time]').first().fill('18:00');
      await p.getByRole('button', { name: 'Tallenna', exact: true }).last().click(); await p.waitForFunction(() => window.__kirj.length >= 1, null, { timeout: 8000 });
      const d = await p.evaluate(() => window.__kirj[0].d);
      expect(d).toMatchObject({ nimi: 'Uusi nimi', paikka: 'Halli', muokkaaja_uid: 'u1', muokkaaja_nimi: 'Vera Valmentaja' }); expect(d.alkaa).toBeTruthy(); expect(d.muokattu_pvm).toBeTruthy();
      ['joukkue', 'joukkueet', 'luoja_uid', 'joukkue_nimi'].forEach((k) => expect(k in d).toBe(false));   // Rules: nämä eivät saa muuttua
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);
  it('siirto: Siirrä-lomake avautuu ja tallennus kirjoittaa vain alkaa/paattyy + muokkaaja', async () => {
    const selain = await kaynnista();
    try {
      const { sk, p } = await avaa(selain, [RAAKA('v1', 'demo_u13', 'FC Demo U14', '2026-10-21')]);
      expect(await p.locator('[draggable=true]').count()).toBe(1);   // kortti on siirrettävä
      await p.evaluate(() => _calSiirto.avaa('v1', '2026-10-22')); await p.waitForSelector('#siirtoTallenna', { timeout: 8000 }); await p.locator('#siirtoAlkaa').fill('18:15'); await p.locator('#siirtoTallenna').click();
      await p.waitForFunction(() => window.__kirj.length >= 1, null, { timeout: 8000 });
      const s = await p.evaluate(() => window.__kirj[0].d); expect(s).toMatchObject({ muokkaaja_uid: 'u1', muokkaaja_nimi: 'Vera Valmentaja' }); expect(s.alkaa && s.paattyy).toBeTruthy(); ['joukkue', 'luoja_uid', 'nimi'].forEach((k) => expect(k in s).toBe(false));
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);
  it('poisto: pehmeä poisto lähtee oikeilla kentillä', async () => {
    const selain = await kaynnista();
    try {
      const { sk, p } = await avaa(selain, [RAAKA('v1', 'demo_u13', 'FC Demo U14', '2026-10-21')]);
      await p.evaluate(() => calEventClick('v1')); await p.getByRole('button', { name: '🗑 Poista' }).click(); await p.waitForFunction(() => window.__kirj.length >= 1, null, { timeout: 8000 });
      expect(await p.evaluate(() => window.__kirj[0].d)).toMatchObject({ poistettu: true, poistettu_uid: 'u1', muokkaaja_uid: 'u1' });
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);
  it('toisen joukkueen harjoitus: ei Poista-nappia, Muokkaa-ikkunassa vain muistiinpanot', async () => {
    const selain = await kaynnista();
    try {
      const { sk, p } = await avaa(selain, [RAAKA('v2', 'demo_u12', 'FC Demo U12', '2026-10-21')]);
      await p.evaluate(() => calEventClick('v2')); await p.waitForSelector('#calDetailModal', { timeout: 8000 });
      expect(await p.getByRole('button', { name: '🗑 Poista' }).count()).toBe(0);
      expect(await p.evaluate(() => window._calSaaMuokataTapahtuma(_kalenteriTapahtumat.find(x => x.id === 'v2')))).toBe(false);
      expect(await p.locator('[draggable=true]').count()).toBe(0);   // ei siirrettävä
      await p.evaluate(() => _calMuokkaaTapahtuma(_kalenteriTapahtumat.find(x => x.id === 'v2'))); await p.waitForSelector('#calEditModal'); expect(await p.locator('#calEditModal input[type=text]').count()).toBe(0); expect(await p.locator('#calEditModal textarea').count()).toBe(1);   // vain muistiinpanot
      await sk.close();
    } finally { await selain.close(); }
  }, 120000);
});
