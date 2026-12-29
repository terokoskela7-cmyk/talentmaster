/* PELAAJATEKSTIT (CODE_BRIEF_ALOITUSSIVU_JA_VALINTA osa A) — selaintesti 393 × 852. Tänään (viikon osa, osarivit), sunnuntain kysymykset, Minä (miksi), päivän treenin ohje; leikkijä × 13–19 v × fi/sv/en; seuran oma osa voittaa. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { CHROME_KAYTOSSA, kaynnistaSelain, avaaSivu } from './helpers/chrome_ajo.mjs';
import { ALEX } from '../tools/i18n/sv_fixtuuri.mjs';
const SIVU = process.env.TM_SIVU_VERTAILU || join(dirname(fileURLToPath(import.meta.url)), '..', 'TalentMaster_Pelaaja_v7.html');

describe.skipIf(!CHROME_KAYTOSSA)('Pelaajatekstit (selain)', () => {
  let selain, a;
  beforeAll(async () => {
    selain = await kaynnistaSelain();
    a = await avaaSivu(selain, { tiedosto: SIVU }, { viewport: { width: 393, height: 852 }, odota: () => typeof draw === 'function' && window.TM_PELAAJATEKSTIT !== undefined });
    await a.p.evaluate((pel) => { window.__pel = pel; localStorage.setItem('tm_pelaaja_tervetullut_' + pel.id, '1'); localStorage.setItem('tm_pwa_kehote_ohitettu', String(Date.now())); }, Object.assign({ id: 'x1' }, ALEX));
  }, 60000);
  afterAll(async () => { if (a) await a.sulje(); if (selain) await selain.close(); }, 30000);

  /* o: { ika (vuotta), kieli, osat (jakson omat osat | undefined = kanoni), sivu, paiva (siirto päivinä: sunnuntaihin) } */
  const aseta = (o) => a.p.evaluate((o) => {
    const t = new Date(), y = t.getFullYear(), pel = JSON.parse(JSON.stringify(window.__pel));
    if (typeof tmAsetaKieli === 'function') tmAsetaKieli(o.kieli || 'fi', false);
    delete pel.luotu; pel.syntymaVuosi = y - (o.ika || 14); pel.phv = null; pel.jaksofokus_historia = [];
    pel.jaksofokus = { konsepti_avain: 'y_h1', konsepti_nimi: 'HALTUUNOTTO', alkoi: new Date(y, t.getMonth(), t.getDate() - 2, 12).toISOString(), kesto_vk: 6, osat: o.osat };
    _isDemoUser = false; _uloskirjautunut = false; _pelaaja = pel; window._seuraId = pel.seuraId; _ladattu.k1liput = true; window._p7Liput = true; _ladattu.idp = true; window._p7IdpLuettu = true;
    _ladattu.kertyma = true; window._p7Kertyma = null; _p7Tavoite = window._p7Tavoite = null; pel.idp_fokus = null; window._p7Sitoumus = null; window._p7Kp = { ladattu: Date.now(), ketjut: [] }; window._p7Vk = { pvm: null, tila: null, valinnat: {}, lause: '', tallentaa: false, kysymykset: [] };
    _sc = 'main'; _tab = o.sivu || 'tanaan'; draw(); document.querySelectorAll('.fc-ov,#thOv,[id*=Tervetul]').forEach((e) => e.remove());
    return { stage: _laskeStage(pel.syntymaVuosi, pel) };
  }, o).then(async (r) => { await a.p.waitForTimeout(150); return r; });
  const osat = async () => { await a.p.evaluate(() => { _tab = 'mina'; draw(); }); const l = await a.p.evaluate(() => Array.from(document.querySelectorAll('[data-c3-osa]')).map((e) => e.textContent.replace(/\s+/g, ' ').trim())); await a.p.evaluate(() => { _tab = 'tanaan'; draw(); }); return l; };   // C3: osat siirtyivät Tänäänistä Minään
  const fokus = () => a.p.evaluate(() => { const e = document.querySelector('[data-c3-viikolla]'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; });   // C3: "Tällä viikolla" + viikon osa
  const virheet = () => a.virheet.filter((e) => !/tmKertymaLueCallable|fn\(\.\.\.\)\.then/.test(e));

  it('13–19 v (fi): osarivit ja "Tällä viikolla harjoittelet" pelaajan sanoin; kirjain säilyy', async () => {
    const r = await aseta({ ika: 14 }); expect(r.stage).not.toBe('1_leikkija');
    const l = await osat(); expect(l.length).toBe(3); expect(l[0]).toContain('Katso ympärillesi, ennen kuin pallo tulee.'); expect(l[1]).toContain('Mene palloa vastaan, jos prässi on lähellä.'); expect(l.join(' ')).not.toContain('Käännä pää');
    expect(await fokus()).toBe('Tällä viikolla Katso ympärillesi, ennen kuin pallo tulee.'); expect(virheet()).toEqual([]);
  }, 60000);
  it('8–12 v (fi): leikkijän lyhyet tekstit', async () => {
    const r = await aseta({ ika: 10 }); expect(r.stage).toBe('1_leikkija'); const l = await osat(); expect(l[0]).toContain('Katso ympärillesi ennen palloa.'); expect(l[1]).toContain('Mene palloa vastaan.'); expect(l[1]).not.toContain('prässi');
  }, 60000);
  it('sv: ruotsinnos merkki merkiltä molemmille ikäryhmille', async () => {
    await aseta({ ika: 14, kieli: 'sv' }); expect((await osat())[0]).toContain('Titta dig omkring innan bollen kommer.'); expect(await fokus()).toContain('Titta dig omkring innan bollen kommer.');
    await aseta({ ika: 10, kieli: 'sv' }); expect((await osat())[0]).toContain('Titta dig omkring före bollen.');
    await aseta({ ika: 14, kieli: 'fi' });
  }, 60000);
  it('en: ei pelaajatekstiä (puuttuu tarkoituksella) → nykyinen kanonin teksti', async () => {
    await aseta({ ika: 14, kieli: 'en' }); const l = await osat(); expect(l.length).toBeGreaterThan(0); expect(l[0]).not.toContain('Katso ympärillesi'); expect(l[0]).not.toContain('Titta dig'); await aseta({ ika: 14, kieli: 'fi' });
  }, 60000);
  it('jakson omat osat (seuran/valmentajan) voittavat pelaajatekstin', async () => {
    await aseta({ ika: 14, osat: [{ teksti: 'Valmentajan oma osa' }, { teksti: 'Toinen oma osa' }] }); const l = await osat(); expect(l[0]).toContain('Valmentajan oma osa'); expect(l.join(' ')).not.toContain('Katso ympärillesi');
  }, 60000);
  it('Minä: "miksi tämä auttaa" pelaajatekstistä (fi + sv)', async () => {
    await aseta({ ika: 14, sivu: 'mina' }); let b = await a.p.evaluate(() => document.body.textContent); expect(b).toContain('Kun ensimmäinen kosketus menee oikeaan suuntaan, olet askeleen edellä puolustajaa.');
    await aseta({ ika: 14, sivu: 'mina', kieli: 'sv' }); b = await a.p.evaluate(() => document.body.textContent); expect(b).toContain('När första touchen går åt rätt håll är du ett steg före försvararen.'); await aseta({ ika: 14, kieli: 'fi' });
  }, 60000);
  it('päivän treenin ohje (C2: ohjesivulla, kaikki ikäryhmät samalla lauserajasäännöllä): enintään kolme vaihetta; kortilla ei ohjetta', async () => {
    for (const ika of [14, 10]) {
      await aseta({ ika }); const k = await a.p.evaluate(() => { const o = document.querySelector('[data-tr-kortti]'); return o ? { vaiheita: o.querySelectorAll('[data-tr-vaihe]').length } : null; }); expect(k).not.toBeNull(); expect(k.vaiheita).toBe(0);
      await a.p.click('[data-tr-aloita], [data-tr-tehtava]'); await a.p.waitForSelector('[data-tr-ohje]'); const n = await a.p.evaluate(() => document.querySelectorAll('[data-tr-vaihe]').length); expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(3);
      await a.p.evaluate(() => _p7TrSulje(true)); await a.p.waitForTimeout(100);
    }
  }, 60000);
});
