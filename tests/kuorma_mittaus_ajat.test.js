/* Mittarin ajat-lisäykset (§6.11): vaiheen 2 valmistumishetki, cloudfunctions/callable-ajat ja --erittelyn kyselykohtainen alku/loppu.
   Yksikkö: erittelyTeksti (ei selainta). Selain (chrome-tests-job): vaihe2_valmis + erittelyrivin a/l oikealla sivulla. */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'fs';
import { createServer } from 'http';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const S = require('../scripts/kuorma/mittaa_sivut.js');
const { instrumentointi } = require('../scripts/kuorma/mittaus_instrumentointi.js');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));

describe('erittelyTeksti: alku/loppu suhteessa vaiheeseen 2 ja cloudfunctionsiin', () => {
  const avaus = { yht: 5, erittely: { 'seurat/*/pelaajat ← a x.html:1': { n: 3, kutsuja: 1, a: 5800, l: 6400 }, 'seurat/*/viestit ← b x.html:2': { n: 2, kutsuja: 1 } }, ajat: { vaihe2_valmis: 5700, cloudfunctions: [5900, 6600], callablet: [{ n: 'haePelaajanKalenteri', a: 5900, l: 6600 }] } };
  it('ajat-rivi + kyselyn alku/loppu v2- ja cf-suhteessa', () => {
    const t = S.erittelyTeksti('pelaaja', 'puhelin', avaus);
    expect(t).toMatch(/vaihe 2 valmis 5700 · cloudfunctions 5900→6600 · haePelaajanKalenteri 5900→6600/);
    expect(t).toMatch(/\[alku 5800 v2\+100 cf-100 → loppu 6400 v2\+700\]/);
  });
  it('koko näkymän piirrot: määrä + ajat tulostetaan; ilman kenttää ei riviä', () => {
    expect(S.erittelyTeksti('pelaaja', 'puhelin', { ...avaus, ajat: { ...avaus.ajat, piirrot: [5700, 5900, 6300] } })).toMatch(/koko näkymän piirrot \(body\.innerHTML\): 3 @ 5700, 5900, 6300 ms/);
    expect(S.erittelyTeksti('pelaaja', 'puhelin', { ...avaus, ajat: { ...avaus.ajat, piirrot: [] } })).toMatch(/piirrot \(body\.innerHTML\): 0$/m);
    expect(S.erittelyTeksti('pelaaja', 'puhelin', avaus)).not.toMatch(/piirrot/);
  });
  it('rivi ilman aikoja ei kaadu eikä tulosta ajoitusta; ilman ajat-kenttää ei ajat-riviä', () => {
    const t = S.erittelyTeksti('pelaaja', 'puhelin', avaus); expect(t.split('\n').find((r) => /viestit/.test(r))).not.toMatch(/alku/);
    const t2 = S.erittelyTeksti('master', 'tyopoyta', { yht: 1, erittely: { 'x ← y z.html:1': { n: 1, kutsuja: 1, a: 10, l: 20 } } }); expect(t2).not.toMatch(/ajat \(ms/); expect(t2).toMatch(/\[alku 10 → loppu 20\]/);
  });
});

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('mittari selaimessa: vaihe2_valmis + a/l', () => {
  it('tmVaihe2Lataa-lupauksen täyttyminen kirjataan; erittelyrivillä a ≤ l; ajat sisältää vaihe2_valmis', async () => {
    const SIVU = `<!doctype html><title>v2</title><script>window.firebase={apps:[],app(){}};(function(){function Q(p){this.path=p}Q.prototype.get=function(){return new Promise(function(r){setTimeout(function(){r({size:1,docs:[{data:function(){return{a:1}}}]})},80)})};Q.prototype.onSnapshot=function(){return function(){}};function D(p){this.path=p;this.parent={id:'x'}}D.prototype.get=function(){return Promise.resolve({exists:true,data:function(){return{}}})};D.prototype.onSnapshot=Q.prototype.onSnapshot;firebase.firestore={Query:Q,DocumentReference:D}})();
var valmis=false,l=null;window.tmVaihe2Valmis=function(){return valmis};window.tmVaihe2Lataa=function(){return l=l||new Promise(function(r){setTimeout(function(){valmis=true;r()},300)})};
function _lataaX(){var Qc=firebase.firestore.Query;new Qc('seurat/s/pelaajat').get()}
setTimeout(function(){window.tmVaihe2Lataa();_lataaX()},50);setTimeout(function(){document.body.innerHTML='<p>a</p>';document.body.firstChild.innerHTML='z';document.body.innerHTML='<p>b</p><div id="phBody"></div>';document.getElementById('phBody').innerHTML='<p>c</p>'},120);</script><h1>v2</h1>`;
    const palvelin = createServer((rq, rs) => { rs.setHeader('content-type', 'text/html'); rs.end(SIVU); });
    await new Promise((r) => palvelin.listen(0, '127.0.0.1', r)); const portti = palvelin.address().port;
    const { chromium } = require('playwright-core'), selain = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try {
      const ctx = await selain.newContext(), page = await ctx.newPage(); await ctx.addInitScript(instrumentointi, { erittely: true }); const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable');
      const r = await S.mittaaAvaus(page, cdp, 'http://127.0.0.1:' + portti + '/v2.html', { ikkuna: 500, aikaraja: 15000, erittely: true });
      expect(r.ajat.vaihe2_valmis).toBeGreaterThanOrEqual(340); expect(r.ajat.vaihe2_valmis).toBeLessThan(2000);
      expect(r.ajat.piirrot.length).toBe(3); expect(r.ajat.piirrot[1]).toBeGreaterThanOrEqual(r.ajat.piirrot[0]);   // document.body + #phBody (Pelaaja draw() kirjoittaa #phBody:hyn — #1376:n mittari laski vain document.body:n = aina 0); muun elementin sisäistä ei lasketa
      const e = Object.values(r.erittely)[0]; expect(e.a).toBeGreaterThan(0); expect(e.l).toBeGreaterThanOrEqual(e.a + 70);
      await ctx.close();
    } finally { await selain.close(); palvelin.close(); }
  }, 60000);
});
