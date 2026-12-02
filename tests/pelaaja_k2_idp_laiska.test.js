/* K2 · tm_idp.js + tm_piirros.js laiskaksi Pelaajan kaksivaiheisessa latauksessa (`window.tmVaihe2Idp()`-portti, scripts/pelaaja_vaihe2.js LAISKAT).
   Vartioi: (1) ei vaihe 2 -listalla eikä tageina, vain LAISKAT-listalla (järjestys tm_idp → tm_piirros), (2) portti: lataa vaiheen 2 jälkeen, kerran, epäonnistuminen → false + ei välimuistia (uusi yritys),
   (3) §28 FAIL-CLOSED: tm_koti_luvut.kypsyysEstetty palauttaa true kun kypsyysvahdin lib puuttuu (ennen false = fail-open), (4) pääsivun kuluttajat varmistavat portin takaa eikä palaa hiljaa (ei `typeof idpKausivuosi !== 'function') return`),
   (5) jokainen sivun idp- ja tmFascia-kuluttaja on joko portin takana tai typeof-vartioitu muuta kuin varapolkua ilman ohjetta. */
import { describe, it, expect } from 'vitest';
import vm from 'vm';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIVU = 'TalentMaster_Pelaaja_v7.html';
const PV2 = require('../scripts/pelaaja_vaihe2.js');
const R = require('../scripts/versiotiiviste.js').laske(JUURI);
const v2js = R.tiedostot['tm_pelaaja_vaihe2.js'], html = R.tiedostot[SIVU];
const odota = (ms = 5) => new Promise((r) => setTimeout(r, ms));

/** Vaihe 2 -lataaja vm-hiekkalaatikossa: document.createElement → script-tynkä, jonka onload/onerror ajetaan ohjatusti. */
function lataaja({ epaonnistuu = [] } = {}) {
  const ladatut = [], tagit = [];
  const document = { head: { appendChild(el) { tagit.push(el); setTimeout(() => { if (epaonnistuu.some((x) => el.src.includes(x))) el.onerror(); else { ladatut.push(el.src); el.onload(); } }, 1); } }, createElement: () => ({}) };
  const win = { document, console: { error() {} }, location: { search: '' }, localStorage: { getItem: () => null }, Promise, setTimeout };
  win.window = win; vm.runInContext(v2js, vm.createContext(win));
  return { win, ladatut };
}

describe('K2 · tm_idp + tm_piirros laiskaksi', () => {
  it('LAISKAT = tm_idp, tm_piirros (tässä järjestyksessä); ei vaihe 2 -listalla, ei <script>-tageina; lataaja listaa ne omana LAISKAT-listanaan (?v-tiivisteellä)', () => {
    expect(PV2.LAISKAT).toEqual(['lib/tm_idp.js', 'lib/tm_piirros.js']);
    expect(PV2.vaihe2('lib/tm_idp.js')).toBe(false); expect(PV2.vaihe2('lib/tm_piirros.js?v=abc')).toBe(false);
    const SRC = JSON.parse(/var SRC = (\[.*?\]), DEMO/.exec(v2js)[1]), LA = JSON.parse(/LAISKAT = (\[.*?\]);/.exec(v2js)[1]);
    expect(SRC.filter((s) => /tm_idp\.js|tm_piirros\.js/.test(s))).toEqual([]);
    expect(LA.map((s) => s.replace(/\?.*/, ''))).toEqual(PV2.LAISKAT); LA.forEach((s) => expect(s).toMatch(/\?v=[0-9a-f]{8}$/));
    expect(html).not.toMatch(/<script[^>]*src="lib\/tm_(idp|piirros)\.js/);
  });
  it('portti: ei lataa ennen kutsua; kutsu lataa vaiheen 2 JÄLKEEN tm_idp → tm_piirros, kerran; toinen kutsu ei lataa uudelleen', async () => {
    const a = lataaja(); await odota(20);
    expect(a.ladatut.some((s) => /tm_idp\.js/.test(s)), 'ei ladattu ennen porttia').toBe(false); expect(a.win.tmVaihe2IdpValmis()).toBe(false);
    const ok = await a.win.tmVaihe2Idp(); expect(ok).toBe(true); expect(a.win.tmVaihe2IdpValmis()).toBe(true);
    const i = a.ladatut.findIndex((s) => /tm_idp\.js/.test(s)), j = a.ladatut.findIndex((s) => /tm_piirros\.js/.test(s));
    expect(i).toBeGreaterThan(-1); expect(j).toBeGreaterThan(i); expect(a.ladatut.slice(0, i).every((s) => !/tm_piirros/.test(s))).toBe(true);
    const n = a.ladatut.length; expect(await a.win.tmVaihe2Idp()).toBe(true); expect(a.ladatut.length).toBe(n);
  });
  it('epäonnistunut lataus → false (ei "ladattu"), tila ei välimuistitu → seuraava kutsu yrittää uudelleen (§28 fail-closed: kuluttaja saa false eikä jatka)', async () => {
    const a = lataaja({ epaonnistuu: ['tm_idp.js'] }); expect(await a.win.tmVaihe2Idp()).toBe(false); expect(a.win.tmVaihe2IdpValmis()).toBe(false);
    expect(a.ladatut.some((s) => /tm_piirros/.test(s)), 'piirros ei ladata jos idp epäonnistui').toBe(false);
    const toinen = a.win.tmVaihe2Idp(); expect(toinen).not.toBe(undefined); expect(await toinen).toBe(false);   // uusi yritys (ei vanhaa lupausta)
  });
  it('§28 FAIL-CLOSED (selainmuoto, window): kypsyysEstetty = true kun tm_idp puuttuu (ennen false = fail-open); tm_idp ladattuna ennallaan (PRE/LAH + gated → true, ei kypsyysrajattu → false)', () => {
    const koti = readFileSync(join(JUURI, 'lib/tm_koti_luvut.js'), 'utf8'), idp = readFileSync(join(JUURI, 'lib/tm_idp.js'), 'utf8');
    const ajaaKoti = (lataaIdp) => { const win = { console }; win.window = win; const c = vm.createContext(win); if (lataaIdp) vm.runInContext(idp, c); vm.runInContext(koti, c); return win.TM_KOTI_LUVUT; };
    const ilman = ajaaKoti(false); expect(ilman.kypsyysEstetty('maksinopeus', { phv_tila: 'POST' })).toBe(true); expect(ilman.kypsyysEstetty('ketteryys', {})).toBe(true);
    const kanssa = ajaaKoti(true); expect(kanssa.kypsyysEstetty('ketteryys', {})).toBe(false);   // ei kypsyysrajattu (IDP_KYPSYYS_GATED: speed/acceleration/endurance/power)
  });
  it('pääsivu: _p7IdpVarmista portin takana (tmVaihe2Idp), epäonnistuminen → ohjetoast; _p7LataaTavoite / _tallennaSitoumus / rTestit varmistavat; EI hiljaista paluuta `typeof idpKausivuosi !== \'function\') return`', () => {
    const main = R.tiedostot['tm_pelaaja_main.js'] || html;
    expect(main).toMatch(/function _p7IdpVarmista\(redraw, virheAvain\)/); expect(main).toMatch(/window\.tmVaihe2Idp\(\)\.then\(function \(ok\) \{\s*if \(!ok\) \{ try \{ console\.error\('\[K2\][^\n]*_tmToast\(T\(virheAvain\), 'error'\)/);   // taustalatauksen avain näytetään kerran (ei toastia joka piirrolla)
    expect(main).toMatch(/virheAvain === 'idp_moduuli_lataus_epaonnistui' && _p7IdpTaustaToastattu/);
    expect(main).toMatch(/async function _p7LataaTavoite\(\) \{[\s\S]{0,400}await _p7IdpVarmista\(true, 'idp_moduuli_lataus_epaonnistui'\)/);
    expect(main).toMatch(/async function _tallennaSitoumus\(\) \{\s*\n\s*if \(_pelaaja[^\n]*await _p7IdpVarmista\(false, 'sitoumusta_ei_juuri_nyt_saatu'\)\)\) return;/);
    expect(main).toMatch(/if \(typeof tmFasciaKuva !== 'function'\) _p7IdpVarmista\(true, 'idp_moduuli_lataus_epaonnistui'\);/);
    expect(main).not.toMatch(/typeof idpKausivuosi !== 'function'\) return;/);
  });
  it('kaikki idp*/tmFascia*-viittaukset pääskriptissä ovat tunnetuissa funktioissa, jotka varmistavat portin (uusi viittaus ilman porttia punertaa)', () => {
    const main = (R.tiedostot['tm_pelaaja_main.js'] || html).split('\n'), re = /\b(idp[A-Z]\w*|tmFascia\w*|TM_FASCIA\w*|tmPelipaikka\w*|tmPositio\w*)\b/;
    const SALLITUT = { _p7IdpVarmista: 1, _p7LataaTavoite: 1, rMinaTavoite: 1, _tallennaSitoumus: 1, rTestit: 1 }, ulkona = []; let fn = '';
    main.forEach((l, i) => { const m = /^(?:async\s+)?function\s+([\w$]+)/.exec(l); if (m) fn = m[1]; if (re.test(l) && !/^\s*(\/\/|\/\*|\*)/.test(l) && !SALLITUT[fn]) ulkona.push((i + 1) + ' [' + fn + '] ' + l.trim().slice(0, 90)); });
    expect(ulkona, 'viittaus portittomassa funktiossa: lisää _p7IdpVarmista() ja listaa tähän').toEqual([]);
  });
});
