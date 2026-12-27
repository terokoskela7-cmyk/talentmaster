/* Taktiikkataulu ei sulkeudu itsestään hitaalla yhteydellä (CODE_BRIEF_TAULU_SULKEUTUU_ITSE). Upotettu Master lähetti `suljettu`, jos 350 ms:n päästä ei ollut yhtään taulukerrosta,
   vaikka taulun kirjasto ladataan laiskasti ja kaaviot haetaan vasta sen jälkeen. Tässä taulun avaus (#_kvModal:n piirto) viivästetään 1500 ms ja katsotaan, että taulu tulee näkyviin
   eikä sulkeudu, ja että sulkeminen toimii sen jälkeen (isännän ×, Esc, taulun oma Sulje). Vanhalla koodilla kaikki kolme kaatuvat. */
import { describe, it, expect } from 'vitest';
import { kaynnista, selainKaynnista, CHROME, PELAAJAT } from './helpers/kt_sivu.mjs';
const CHROME_PAALLA = !!(process.env.TM_CHROME_TESTS !== '0' && CHROME);
const SUODATA = (v) => v.filter((e) => !/sentry|integrity|Failed to load resource|net::ERR/i.test(e));
const YV = { kuvaus: '1. kosketus', alue: { x: 25, y: 35, w: 50, h: 61 }, alue_avain: 'keskusta', asetti_uid: 'u1', asetettu_pvm: '2026-10-01' };
const pel = () => PELAAJAT.map((x) => x.id === 'p2' ? Object.assign({}, x, { ydinvahvuus: YV, suostumusTila: 'annettu' }) : x);
const IFR = 'iframe[data-kt-taulu-iframe]';
const VIIVE = 1500;

describe.skipIf(!CHROME_PAALLA)('Taulu · hidas avaus (1500 ms) ei sulje modaalia', () => {
  for (const tapa of ['x', 'esc', 'oma']) {
    it('sulkeminen tavalla "' + tapa + '": taulu tulee näkyviin viiveen jälkeen, pysyy auki ja sulkeutuu vasta pyynnöstä', async () => {
      const selain = await selainKaynnista(); try {
        const { sk, p, virheet } = await kaynnista(selain, { rooli: 'valmentaja', hash: '#pelaaja/p2/tanaan', leveys: 1280, korkeus: 800, pelaajat: pel() });
        /* viive vain upotettuun tauluun: taulun piirto (body.insertAdjacentHTML, jossa #_kvModal) siirtyy VIIVE ms eteenpäin = laiska kirjasto + kaavioiden haku hitaalla yhteydellä */
        await sk.addInitScript((v) => { if (!/upotettu=taktiikka/.test(location.search)) return; const o = Element.prototype.insertAdjacentHTML; Element.prototype.insertAdjacentHTML = function (pos, html) { if (/id="_kvModal"/.test(html)) { const t = this; setTimeout(() => o.call(t, pos, html), v); return; } return o.call(this, pos, html); }; }, VIIVE);
        await p.reload({ waitUntil: 'load' });
        await p.waitForSelector('.kts-kentta-valikko'); await p.locator('.kts-kentta-valikko > summary').click(); await p.locator('#ktSivu_tanaan [data-kt-piirra-taululle]').click(); await p.waitForSelector(IFR);
        const f = p.frameLocator(IFR);
        await p.waitForTimeout(1000);   // vanha koodi lähetti `suljettu` ~0,7 s:ssa → modaali jo poissa
        expect(await p.locator(IFR).count(), 'modaali ei sulkeudu odotellessa').toBe(1);
        await f.locator('#_kvModal').waitFor({ timeout: 25000 }); expect(await p.locator(IFR).count(), 'taulu näkyvissä').toBe(1);
        await p.waitForTimeout(800);   // vielä näkymisen jälkeenkin auki
        expect(await p.locator(IFR).count()).toBe(1);
        if (tapa === 'x') await p.locator('[data-kt-taulu-sulje]').click();
        else if (tapa === 'esc') await p.keyboard.press('Escape');
        else await f.locator('#_kvModal button', { hasText: /^Sulje$/ }).first().click();
        await p.waitForSelector(IFR, { state: 'detached', timeout: 8000 });
        expect(SUODATA(virheet)).toEqual([]); await sk.close();
      } finally { await selain.close(); }
    }, 120000);
  }
});
