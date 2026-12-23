/* Master · kaksivaiheinen lataus OLETUKSENA (vipu A; scripts/master_vaihe2.js, ajetaan scripts/versiotiiviste.js:stä; TM_MASTER_VAIHE2=0 = A-muoto vain vertailuun). Staattinen + vm (ei Chromea; selaintesti: master_vaihe2_selain.test.js).
   Vahtii: (1) vaiheistuksen muoto (vaihe 1 / vaihe 2 -lista, ei preloadia, tagi pääskriptin jälkeen), (2) lataushetken riippuvuudet (pääskripti ja vaiheen 1 kirjastot eivät lue vaiheen 2 kirjastoja ladattaessa — acorn-ylätasoanalyysi),
   (3) portit pääskriptissä (_lataaValmentaja ei käytä kirjastoja ennen _mVaihe2()-porttia; demo; aikakatko), (4) ei-vaiheistettu muoto ei muutu. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIVU = 'TalentMaster_Master_v16.html', MV2 = require('../scripts/master_vaihe2.js'), LR = require('../scripts/master_lataus_riippuvuudet.js');
const laske = (vaihe2) => { const v = process.env.TM_MASTER_VAIHE2; if (vaihe2) delete process.env.TM_MASTER_VAIHE2; else process.env.TM_MASTER_VAIHE2 = '0'; try { return require('../scripts/versiotiiviste.js').laske(JUURI); } finally { if (v === undefined) delete process.env.TM_MASTER_VAIHE2; else process.env.TM_MASTER_VAIHE2 = v; } };
const srcit = (h) => [...h.matchAll(/<script\b([^>]*)\bsrc="([^"]+)"([^>]*)>/g)].filter((m) => !/type="text\/plain"/.test(m[1] + m[3])).map((m) => m[2].replace(/\?.*/, ''));
const A = laske(false), B = laske(true), a = A.tiedostot[SIVU], b = B.tiedostot[SIVU];
const MOD = 'lib/tm_master_sdk.js';   // M2m: SDK = yksi type=module-tagi (ei defer → ei siirry vaiheeseen 2, pysyy vaiheessa 1 dokumenttijärjestyksessä ennen pääskriptiä)
const polut = (h) => srcit(h).filter((s) => !/^https?:/.test(s));

describe('Master kaksivaiheinen lataus (staattinen)', () => {
  it('OLETUS = vaiheistettu: ei muunnosvirheitä, tm_master_vaihe2.js + ?v raportissa; TM_MASTER_VAIHE2=0 palauttaa A-muodon (ei vaihe 2 -tiedostoa, kaikki lib-tagit paikoillaan)', () => {
    expect(B.virheet).toEqual([]); expect(A.virheet).toEqual([]);
    expect(B.tiedostot['tm_master_vaihe2.js']).toBeTruthy(); expect(B.raportti.sivut[SIVU]['tm_master_vaihe2.js']).toMatch(/^[0-9a-f]{8}$/); expect(b).toMatch(/tm_master_vaihe2\.js\?v=[0-9a-f]{8}" defer/);
    expect(A.tiedostot['tm_master_vaihe2.js']).toBeUndefined(); expect(a).not.toContain('tm_master_vaihe2'); expect(polut(a).filter((s) => /^lib\//.test(s)).length).toBeGreaterThan(100);
  });
  it('vaihe 1 = Sentry, tm_sentry, SDK-moduuli (M2m, ei compat-tageja), VAIHE1_LIB, alku, pääskripti, vaihe 2 -lataaja; muut kirjastot eivät ole <script>-tageina; lataaja heti pääskriptin jälkeen', () => {
    const odotus = srcit(a).filter((s) => /^https?:/.test(s) || /^tm_(sentry|master_alku|master_main)\.js$/.test(s) || s === MOD || MV2.VAIHE1_LIB.indexOf(s) >= 0).concat('tm_master_vaihe2.js');
    expect(srcit(b)).toEqual(odotus);
    expect(srcit(b).filter((s) => /gstatic/.test(s)).length).toBe(0);   // M2m: compat-SDK pois (gapi ei käynnistyksessä)
    expect(srcit(b).filter((s) => s === MOD).length).toBe(1); expect(srcit(b).indexOf(MOD)).toBeLessThan(srcit(b).indexOf('tm_master_main.js'));   // moduuli ennen pääskriptiä → deploy-muodossa __tmFbSdk valmis kun _mAlustaFirebase ajetaan
    expect(b).toContain('<script type="module" src="lib/tm_master_sdk.js?v=');
    const l = srcit(b); expect(l[l.length - 1]).toBe('tm_master_vaihe2.js'); expect(l[l.length - 2]).toBe('tm_master_main.js');
    expect(srcit(b).filter((s) => /^lib\//.test(s)).sort()).toEqual(MV2.VAIHE1_LIB.concat(MOD).sort());
  });
  it('vaihe 2 -lista = A:n paikalliset lib/tm-bus-skriptit miinus vaihe 1 — samassa järjestyksessä; yli 100 tiedostoa', () => {
    const v2 = B.tiedostot['tm_master_vaihe2.js'], SRC = JSON.parse(/var SRC = (\[.*?\]), PALAUTA/.exec(v2)[1]).map((s) => s.replace(/\?.*/, ''));
    const odotus = srcit(a).filter((s) => /^lib\//.test(s) && MV2.VAIHE1_LIB.indexOf(s) < 0 && s !== MOD).concat(srcit(a).filter((s) => s === 'tm-bus.js'));
    expect(SRC.slice().sort()).toEqual(odotus.slice().sort()); expect(SRC.length).toBeGreaterThan(100);
    const jarj = (xs) => xs.filter((s) => /^lib\//.test(s)); expect(jarj(SRC)).toEqual(jarj(odotus));   // lib-järjestys = A:n
  });
  it('B2: EI preload-hintejä vaiheen 2 tiedostoille eikä lataajassa; fonttipreload (jos A:ssa) säilyy', () => {
    const preload = (h) => (h.match(/<link[^>]*rel="(?:module)?preload"[^>]*>/g) || []);
    expect(preload(b).filter((l) => /as="script"|modulepreload|\.js/.test(l))).toEqual([]); expect(preload(b)).toEqual(preload(a));
    expect(B.tiedostot['tm_master_vaihe2.js']).not.toMatch(/preload|prefetch/);
  });
  it('lataaja: async=false -ketju, window.tmVaihe2Valmis/tmVaihe2Lataa, virheet → TM_VAIHE2_VIRHEET + console.error; nimitörmäyslista (PALAUTA) tunnettu (nyt tyhjä)', () => {
    const v2 = B.tiedostot['tm_master_vaihe2.js'];
    expect(v2).toContain('s.async = false'); expect(v2).toContain('window.tmVaihe2Valmis'); expect(v2).toContain('window.tmVaihe2Lataa'); expect(v2).toContain('TM_VAIHE2_VIRHEET'); expect(v2).toContain("console.error('[vaihe2] lataus epäonnistui");
    expect(JSON.parse(/PALAUTA = (\[.*?\]);/.exec(v2)[1])).toEqual([]);   // uusi törmäys (pääskripti vs. vaiheen 2 lib) kaataa tämän → harkittava PALAUTA
  });
  it('lataajan ajo (vm): kaikki skriptit ladataan, tmVaihe2Valmis false → true vasta kun jokainen on kuitattu; epäonnistunut lataus ei jumita (valmis + virhelista)', async () => {
    const lisatyt = [], doc = { head: { appendChild: (s) => lisatyt.push(s) }, createElement: () => ({}) }, w = { document: doc, console: { error() {} } }; w.window = w;
    vm.runInNewContext(B.tiedostot['tm_master_vaihe2.js'], Object.assign(w, { document: doc }));
    expect(w.tmVaihe2Valmis()).toBe(false); expect(lisatyt.length).toBeGreaterThan(100); expect(lisatyt.every((s) => s.async === false)).toBe(true);
    const p = w.tmVaihe2Lataa(); lisatyt.forEach((s, i) => (i === 3 ? s.onerror() : s.onload())); await p;
    expect(w.tmVaihe2Valmis()).toBe(true); expect(w.TM_VAIHE2_VIRHEET).toEqual([lisatyt[3].src]); expect(w.tmVaihe2Lataa()).toBe(p);   // sama lupaus
  });
});

describe('Master vaiheistus: lataushetken riippuvuudet (staattinen ylätasoanalyysi)', () => {
  const main = B.tiedostot['tm_master_main.js'], dep = LR.riippuvuudet(LR.lueTiedostot(JUURI, 'tm_master_main.js', main));
  const SALLITUT_KIELIPAKETIT = ['lib/tm_master_i18n.js', 'lib/tm_lang_sv.js', 'lib/tm_lang_en.js'];   // text/plain-kielipaketit (tmKieliPaketit.valmiit() ennen renderiä; ei vaihe 2)
  it('pääskripti lukee LATAUKSESSA vain vaiheen 1 kirjastoja (TM_KEHITYSTYOPOYTA, TM_NAYTTO_LOHKOT, tmReflektio; tmAppCheckAktivoi poistui M2m:ssä — App Check aktivoidaan tmMasterAlusta:ssa) — uusi ylätason viittaus vaiheen 2 libiin kaataa tämän', () => {
    const tiedostot = Object.keys(dep['tm_master_main.js']).filter((f) => SALLITUT_KIELIPAKETIT.indexOf(f) < 0).sort();
    expect(tiedostot.filter((f) => MV2.VAIHE1_LIB.indexOf(f) < 0), 'vaiheen 2 kirjasto luettu pääskriptin latauksessa → siirrä VAIHE1_LIB:iin tai muuta pääskriptiä').toEqual([]);
    expect(tiedostot).toEqual(['lib/tm_kehitystyopoyta.js', 'lib/tm_naytto_lohkot.js', 'lib/tm_reflektio.js']);
  });
  it('vaiheen 1 kirjastot eivät lue latauksessa vaiheen 2 kirjastoja (kielipaketit sallittu)', () => {
    for (const f of MV2.VAIHE1_LIB) {
      const d = Object.keys(dep[f] || {}).filter((g) => SALLITUT_KIELIPAKETIT.indexOf(g) < 0 && MV2.VAIHE1_LIB.indexOf(g) < 0 && g !== 'tm_master_main.js');
      expect(d, f + ' lukee latauksessa vaiheen 2 kirjastoa').toEqual([]);
    }
  });
});

describe('Master vaiheistus: portit pääskriptissä', () => {
  const html = readFileSync(join(JUURI, SIVU), 'utf8');
  const fnRunko = (nimi) => { const i = html.indexOf('function ' + nimi + '('); const j = html.indexOf('\n}\n', i); return html.slice(i, j); };
  it('_lataaValmentaja: kirjastoja käyttävät askeleet (joukkuevalitsin, _alusta, _lataaPelaajat, demo) vasta `await _mVaihe2()`-portin jälkeen — kolme porttia (SA, valmentaja, claims-haara)', () => {
    const r = fnRunko('_lataaValmentaja'), portit = [...r.matchAll(/await _mVaihe2\(\);/g)].map((m) => m.index);
    expect(portit.length).toBe(3);
    const KIELLETYT = /_rakenna(?:SA|Valmentaja)JoukkueValitsin\(|_alusta\(|_lataaPelaajat\(|_lataaTestitapahtumat\(/;
    const rajat = [r.indexOf('if (adminSnap?.exists)'), r.indexOf('if (claims.seuraId) {'), r.indexOf('const snap = await _db.collection'), r.indexOf('} else if (claims.seuraId) {')];
    expect(rajat.every((x) => x > 0)).toBe(true);
    expect(portit[0]).toBeGreaterThan(rajat[0]); expect(r.slice(rajat[0], portit[0])).not.toMatch(KIELLETYT);   // SA: portti ennen lataus-/valitsinkutsuja
    expect(r.slice(0, rajat[0])).not.toMatch(KIELLETYT);
    expect(r.slice(rajat[2], portit[1])).not.toMatch(KIELLETYT); expect(portit[1]).toBeLessThan(r.indexOf('_alusta(d.etunimi'));   // valmentaja
    expect(r.slice(rajat[3], portit[2])).not.toMatch(KIELLETYT); expect(portit[2]).toBeLessThan(r.indexOf("_alusta(claims.rooli === 'vp'"));   // claims-haara
    expect(r.slice(rajat[3], portit[2])).not.toMatch(/_mSeuranLaajuusRooli\(\)\)/);
    expect(r.indexOf('const token = await _auth.currentUser.getIdTokenResult')).toBeLessThan(portit[0]);   // data (token/admins/kayttajat/seura) kulkee ennen porttia = rinnan kirjastolatauksen kanssa
  });
  it('_mVaihe2 / _kaynnistaDemoTila / aikakatko (vm): ei vaiheistettu → heti; vaiheistettu → odottaa lupausta; aikakatko ei laukea ennen vaihetta 2', async () => {
    const lataa = (n) => { const i = html.indexOf('function ' + n + '('); return html.slice(i, html.indexOf('\n}\n', i) + 2); };
    const a = html.indexOf('setTimeout(function _mAuthAikakatko()'), katko = html.slice(a, html.indexOf('}, 8000);', a) + 9);
    const koodi = lataa('_mVaihe2') + '\n' + lataa('_kaynnistaDemoTila') + '\n' + katko;
    const kutsut = [], ajastus = []; let valmis = false, ratkaise; const lupaus = new Promise((r) => { ratkaise = () => { valmis = true; r(); }; });
    const w = { tmVaihe2Valmis: () => valmis, tmVaihe2Lataa: () => lupaus }; w.window = w;
    const ctx = Object.assign(w, { setTimeout: (f, ms) => ajastus.push([f, ms]), console: { warn() {}, error() {} }, _demo: false, _auth: { currentUser: null }, firebase: undefined, document: { getElementById: () => null }, _kaynnistaDemoTilaSisalto: () => kutsut.push('sisalto'), _lataaDemoScript: () => {} });
    vm.createContext(ctx); vm.runInContext(koodi.replace("typeof DEMO === 'undefined'", 'false') + '\nthis._demoKutsu = _kaynnistaDemoTila;', ctx);
    expect(ajastus.length).toBe(1); expect(ajastus[0][1]).toBe(8000);   // alkuperäinen 8 s kello
    ctx._demoKutsu(); await Promise.resolve(); expect(kutsut).toEqual([]);   // vaihe 2 kesken → demo odottaa
    const kello = ajastus.shift()[0]; kello(); expect(ajastus.length).toBe(0);   // aikakatko odottaa myös (ei laukea)
    ratkaise(); await lupaus; await Promise.resolve(); await Promise.resolve(); expect(kutsut).toEqual(['sisalto']); expect(ajastus.length).toBe(1); expect(ajastus[0][1]).toBe(5000);   // vaiheen 2 jälkeen uusi 5 s kello
    delete ctx.tmVaihe2Lataa; delete ctx.tmVaihe2Valmis; kutsut.length = 0; ctx._demoKutsu(); expect(kutsut).toEqual(['sisalto']);   // ei vaiheistettu (repo/testit) → heti
  });
});
