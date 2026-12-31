/* PR 1d · Jakson teemat oikealla Master-sivulla (file://, Firebase = muististubi, ei verkkoa). Vain keksityt seurat, joukkueet ja nimet.
   VP valitsee vaiheen ja aiheen, vaihtaa vaiheen (aihelista ja Lisää toinen päivittyvät HETI, sopimaton aihe tyhjenee), tallentaa ja lataa sivun uudelleen (valinta säilyy);
   yhden rivin tallennus ei hävitä muiden rivien tallentamattomia valintoja; valmentaja näkee valinnan mutta ei voi muuttaa; SA:n seuranvaihto kahdella seuralla, joilla on SAMA rivin id,
   ei vuoda edellisen seuran teemoja eikä tallenna niitä uuteen seuraan. */
import { describe, it, expect, afterEach } from 'vitest';
import { join } from 'path';
import { STUB, selainKaynnista, CHROME, JUURI } from './helpers/kt_sivu.mjs';
import { asennaEsmReitti } from './helpers/firebase_tynkat.mjs';
const SIVU = 'file://' + join(JUURI, 'TalentMaster_Master_v16.html');
const rivi = (id, o) => Object.assign({ id, joukkue: 'Testijoukkue A', joukkue_id: 'ja', teema: 'Syöttäminen', alkaa: '2026-11-02', paattyy: '2026-12-31', tila: 'hyvaksytty' }, o || {});
function dokit(rooli) {
  const D = {};
  for (const [sid, nimi, rivit] of [['s1', 'Testiseura Yksi', [rivi('r1'), rivi('r2', { teema: 'Nopeus' })]], ['s2', 'Testiseura Kaksi', [rivi('r1', { teema: 'Tilan käyttö' })]]]) {
    D['seurat/' + sid] = { nimi, kieli: 'fi' }; D['seurat/' + sid + '/liput/julkiset'] = { kentta: false };
    D['seurat/' + sid + '/joukkueet/ja'] = { nimi: 'Testijoukkue A', pelimuoto: '11v11' };
    for (let i = 1; i <= 3; i++) D['seurat/' + sid + '/pelaajat/p' + i] = { etunimi: 'Pelaaja' + i, sukunimi: 'Keksitty' + i, syntymaVuosi: 2013, sukupuoli: 'M', joukkue: 'Testijoukkue A', joukkueet: ['ja'] };
    D['seurat/' + sid + '/valmennuslinja/teemat'] = { jaksot: rivit }; D['seurat/' + sid + '/valmennuslinja/teemat_luonnos'] = { jaksot: [] };
    D['seurat/' + sid + '/kayttajat/u1'] = { rooli, joukkueet: ['ja'], joukkueetNimet: ['Testijoukkue A'], joukkue: 'Testijoukkue A', etunimi: 'Testi', sukunimi: 'Kayttaja' };
  }
  if (rooli === 'super_admin') D['admins/u1'] = { rooli: 'super_admin' };
  return D;
}
let selain; const auki = [];
afterEach(async () => { for (const k of auki.splice(0)) await k.close().catch(() => {}); if (selain) { await selain.close().catch(() => {}); selain = null; } }, 60000);
const valitseJoukkue = async (p) => { await p.waitForSelector('#sa-joukkue-valitsin', { timeout: 15000 }); await p.locator('#sa-joukkue-valitsin').selectOption({ label: 'Testijoukkue A' }); await p.waitForTimeout(500); };
async function avaa(rooli, dok, opts) {
  opts = opts || {}; selain = selain || await selainKaynnista();
  const cfg = { dokit: dok || dokit(rooli), claims: rooli === 'super_admin' ? {} : { seuraId: 's1', rooli }, kayttaja: {} };
  const sk = await selain.newContext({ viewport: { width: 1280, height: 900 } }); auki.push(sk); const p = await sk.newPage(), virheet = [];
  if (opts.sa) await p.addInitScript((s) => { try { localStorage.setItem('tm-sa-seura', s); } catch (e) { /* ei */ } }, opts.sa);
  p.on('pageerror', (e) => virheet.push(e.message));
  await p.route('**/*', (r) => {
    const u = r.request().url();
    if (/gstatic\.com\/firebasejs\/.*firebase-app-compat\.js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: STUB(cfg) });
    if (/gstatic\.com\/firebasejs\//.test(u) || /sentry-cdn\.com/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: '' });
    if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(u)) return r.fulfill({ contentType: 'text/css', body: '' });
    if (u.startsWith('file://') || u.startsWith('data:')) return r.continue();
    return r.abort();
  });
  await asennaEsmReitti(p, STUB(cfg));
  await p.goto(SIVU, { waitUntil: 'load' });
  await p.waitForFunction(() => (window.__pyynnot || []).some((x) => /\/pelaajat$/.test(x)), null, { timeout: 20000 });
  await p.waitForTimeout(1500);
  if (rooli === 'vp' || rooli === 'super_admin') await valitseJoukkue(p);
  await p.evaluate(() => setWs('season'));
  try { await p.waitForSelector('#seasonTeemat [data-tv-rivi]', { timeout: 15000 }); } catch (e) { throw new Error('ei listaa: ' + JSON.stringify(await p.evaluate(() => ({ r: _rooli, j: _joukkue, s: _seuraId, d: _demo, sa: _superAdmin, h: document.getElementById('seasonTeemat').innerHTML.slice(0, 200), v: typeof window.TM_TEEMAVALINTA })))); }
  return { p, virheet, dok: () => p.evaluate(() => JSON.parse(JSON.stringify(window.__D))) };
}
const rv = (p, id) => p.locator('#seasonTeemat [data-tv-rivi="' + id + '"]');
const nakyy = (p, id, k) => rv(p, id).locator('[data-tv-osa="' + k + '"]').evaluate((e) => getComputedStyle(e).display !== 'none');
const SUODATA = (v) => v.filter((m) => !/Firebase|App Check|Sentry|ResizeObserver/i.test(m));
const KAYTTO = describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME));
KAYTTO('Jakson teemat · oikea Master-sivu', () => {
  it('VP: vaihe → aihelista ja "Lisää toinen" heti; vaiheen vaihto tyhjentää sopimattoman aiheen; tallennus ja uudelleenlataus säilyttävät oikean valinnan', async () => {
    const { p, virheet, dok } = await avaa('vp');
    expect(await rv(p, 'r1').locator('[data-tv-tallenna]').count()).toBe(1);
    expect(await nakyy(p, 'r1', 'j1a')).toBe(false); expect(await nakyy(p, 'r1', 'j2v')).toBe(false);
    await rv(p, 'r1').locator('[data-tv-kentta="j1v"]').selectOption('rakentelu');
    expect(await nakyy(p, 'r1', 'j1a')).toBe(true); expect(await nakyy(p, 'r1', 'j2v')).toBe(true);   // heti, ei tallennuksen jälkeen
    const aiheet = () => rv(p, 'r1').locator('[data-tv-kentta="j1a"] option').evaluateAll((o) => o.map((x) => x.value));
    const rak = await aiheet(); expect(rak).toContain('j_h2'); await rv(p, 'r1').locator('[data-tv-kentta="j1a"]').selectOption('j_h2');
    await rv(p, 'r1').locator('[data-tv-kentta="j1v"]').selectOption('viimeistely');
    const vii = await aiheet(); expect(vii).not.toContain('j_h2'); expect(vii).toContain('j_h5'); expect(await rv(p, 'r1').locator('[data-tv-kentta="j1a"]').inputValue()).toBe('');   // sopimaton aihe tyhjeni
    await rv(p, 'r1').locator('[data-tv-kentta="j1a"]').selectOption('j_h5');
    await rv(p, 'r1').locator('[data-tv-kentta="t1"]').selectOption('y_h2'); expect(await nakyy(p, 'r1', 't2')).toBe(true);
    await rv(p, 'r1').locator('[data-tv-tallenna]').click(); await p.waitForFunction(() => /1\/2 valittu/.test(document.getElementById('seasonTeemat').textContent), null, { timeout: 8000 });
    const tall = (await dok())['seurat/s1/valmennuslinja/teemat'].jaksot.find((r) => r.id === 'r1');
    expect(tall.konsepti).toEqual(['y_h2']); expect(tall.joukkuekonsepti).toEqual([{ vaihe: 'viimeistely', aihe: 'j_h5' }]);
    expect(SUODATA(virheet)).toEqual([]);
    const p2 = await avaa('vp', await dok());   // sivun uudelleenlataus tallennetulla datalla
    expect(await rv(p2.p, 'r1').locator('[data-tv-kentta="j1v"]').inputValue()).toBe('viimeistely'); expect(await rv(p2.p, 'r1').locator('[data-tv-kentta="j1a"]').inputValue()).toBe('j_h5'); expect(await rv(p2.p, 'r1').locator('[data-tv-kentta="t1"]').inputValue()).toBe('y_h2');
    expect(await nakyy(p2.p, 'r1', 'j2v')).toBe(true);
  }, 120000);
  it('yhden rivin tallennus ei hävitä toisen rivin tallentamattomia valintoja', async () => {
    const { p } = await avaa('vp');
    await rv(p, 'r2').locator('[data-tv-kentta="j1v"]').selectOption('murtautuminen'); await rv(p, 'r2').locator('[data-tv-kentta="t1"]').selectOption('y_h4');
    await rv(p, 'r1').locator('[data-tv-kentta="t1"]').selectOption('y_h2'); await rv(p, 'r1').locator('[data-tv-tallenna]').click();
    await p.waitForFunction(() => /1\/2 valittu/.test(document.getElementById('seasonTeemat').textContent), null, { timeout: 8000 });
    expect(await rv(p, 'r2').locator('[data-tv-kentta="j1v"]').inputValue()).toBe('murtautuminen'); expect(await rv(p, 'r2').locator('[data-tv-kentta="t1"]').inputValue()).toBe('y_h4'); expect(await nakyy(p, 'r2', 'j1a')).toBe(true);
  }, 120000);
  it('valmentaja näkee valinnan mutta ei voi muuttaa sitä (ei tallennusnappeja, kentät lukittu, kirjoitusta ei tule)', async () => {
    const d = dokit('valmentaja'); d['seurat/s1/valmennuslinja/teemat'].jaksot[0].konsepti = ['y_h2']; d['seurat/s1/valmennuslinja/teemat'].jaksot[0].joukkuekonsepti = [{ vaihe: 'rakentelu', aihe: 'j_h2' }];
    const { p } = await avaa('valmentaja', d);
    expect(await rv(p, 'r1').locator('[data-tv-kentta="j1v"]').inputValue()).toBe('rakentelu'); expect(await rv(p, 'r1').locator('[data-tv-kentta="j1a"]').inputValue()).toBe('j_h2');
    expect(await p.locator('#seasonTeemat [data-tv-tallenna]').count()).toBe(0); expect(await rv(p, 'r1').locator('[data-tv-kentta="j1v"]').isDisabled()).toBe(true);
    expect(await p.evaluate(() => (window.__kirj || []).filter((k) => /valmennuslinja\/teemat/.test(k.path)).length)).toBe(0);
  }, 120000);
  it('SA: seuranvaihto kahdella seuralla, joilla on sama rivin id, ei näytä eikä tallenna edellisen seuran teemoja', async () => {
    const { p, dok } = await avaa('super_admin', null, { sa: 's1' });
    expect(await rv(p, 'r1').locator('b').innerText()).toBe('Syöttäminen');
    await rv(p, 'r1').locator('[data-tv-kentta="t1"]').selectOption('y_h2');   // tallentamaton luonnos seuran 1 rivillä
    await p.locator('#sa-joukkue-sel').selectOption('s2'); await p.waitForTimeout(800);
    expect(await p.evaluate(() => [...document.querySelectorAll('#seasonTeemat [data-tv-rivi] b')].some((b) => b.textContent === 'Syöttäminen'))).toBe(false);   // edellisen seuran teema ei näy
    await valitseJoukkue(p);
    await p.evaluate(() => setWs('season')); await p.waitForSelector('#seasonTeemat [data-tv-rivi="r1"]', { timeout: 15000 });
    expect(await rv(p, 'r1').locator('b').innerText()).toBe('Tilan käyttö'); expect(await rv(p, 'r1').locator('[data-tv-kentta="t1"]').inputValue()).toBe('');   // toisen seuran luonnos ei periydy
    await rv(p, 'r1').locator('[data-tv-kentta="t1"]').selectOption('y_h3'); await rv(p, 'r1').locator('[data-tv-tallenna]').click();
    await p.waitForFunction(() => /1\/1 valittu/.test(document.getElementById('seasonTeemat').textContent), null, { timeout: 8000 });
    const d = await dok(); expect(d['seurat/s2/valmennuslinja/teemat'].jaksot[0].konsepti).toEqual(['y_h3']); expect(d['seurat/s1/valmennuslinja/teemat'].jaksot[0].konsepti).toBeUndefined();
  }, 120000);
});
