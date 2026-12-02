/* Mittari · kirjaudu() odottaa Firebasen valmiutta oikein sekä compat- että M2-Pelaajaa (#1361) vasten.
   M2:ssa window.firebase on vain vakiokääre ({ firestore: { FieldValue… }, functions: true }) — ei apps/auth → vanha ehto (firebase.apps.length > 0) aikakatkaisi 30 s.
   Pelaaja: valmis = window._fbApp && window._auth (molemmat muodot asettavat ne). Henkilökunta (Seura, compat): firebase.apps.length > 0 ennallaan. */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'fs';
import { createServer } from 'http';
import vm from 'vm';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const S = require('../scripts/kuorma/mittaa_sivut.js');
const CHROME = [process.env.TM_CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find((p) => existsSync(p));

/** Ehto ajetaan kuten selaimessa: toString → ('(' + fn + ')(window)') eristetyssä kontekstissa, jossa on vain annettu window. */
const aja = (fn, win) => vm.runInNewContext('(' + fn.toString() + ')(window)', { window: win });

const COMPAT_PELAAJA = { firebase: { apps: [{}], auth: () => ({}) }, _fbApp: {}, _auth: {} };
const M2_PELAAJA = { firebase: { firestore: { FieldValue: {}, Timestamp: {}, FieldPath: {} }, functions: true }, _fbApp: {}, _auth: {} };
const SEURA_COMPAT = { firebase: { apps: [{}], auth: () => ({}) } };

describe('mittari · Firebase-valmiusehdot (yksikkö)', () => {
  it('pelaaja: valmis kun _fbApp && _auth — sekä compat- että M2-muodolla (M2:ssa firebase.apps/auth puuttuvat)', () => {
    expect(aja(S.pelaajaFirebaseValmis, COMPAT_PELAAJA)).toBe(true);
    expect(aja(S.pelaajaFirebaseValmis, M2_PELAAJA)).toBe(true);
  });
  it('pelaaja: ei valmis ennen kuin molemmat on asetettu (ei pelkkä firebase-kääre)', () => {
    expect(aja(S.pelaajaFirebaseValmis, { firebase: M2_PELAAJA.firebase })).toBe(false);
    expect(aja(S.pelaajaFirebaseValmis, { firebase: COMPAT_PELAAJA.firebase, _fbApp: {} })).toBe(false);
    expect(aja(S.pelaajaFirebaseValmis, { _auth: {} })).toBe(false);
    expect(aja(S.pelaajaFirebaseValmis, {})).toBe(false);
  });
  it('henkilökunta (compat) ennallaan: vaatii firebase.auth + apps.length > 0; M2-kääre EI kelpaa (Seura ei ole M2:ssa)', () => {
    expect(aja(S.henkilokuntaFirebaseValmis, SEURA_COMPAT)).toBe(true);
    expect(aja(S.henkilokuntaFirebaseValmis, { firebase: { apps: [], auth: () => ({}) } })).toBe(false);
    expect(aja(S.henkilokuntaFirebaseValmis, { firebase: { apps: [{}] } })).toBe(false);
    expect(aja(S.henkilokuntaFirebaseValmis, M2_PELAAJA)).toBe(false);
    expect(aja(S.henkilokuntaFirebaseValmis, {})).toBe(false);
  });
});

/** Vale-sivut: kirjautuminen onnistuu, kun kirjaudu() kutsuu pelaajaKirjaudu → signInWithCustomToken (pelaaja) tai signInWithEmailAndPassword (Seura). */
const PELAAJA_APP = `
  var kayttaja = null;
  window._fbApp = { functions: function (alue) { return { httpsCallable: function (nimi) { return function (d) { return Promise.resolve({ data: { token: 'T-' + nimi + '-' + alue + '-' + d.liittoTunnus } }); }; } }; } };
  window._auth = { get currentUser() { return kayttaja; }, signInWithCustomToken: function (t) { kayttaja = { uid: 'u1', t: t }; return Promise.resolve({ user: kayttaja }); } };`;
const SIVUT = {
  '/TalentMaster_Pelaaja_v7.html': {   // M2: vakiokääre, EI apps/auth; appi + auth asetetaan hieman viiveellä (kuten _initFirebase DOMContentLoadedissa)
    m2: `<!doctype html><title>m2</title><script>window.firebase = { firestore: { FieldValue: {}, Timestamp: {}, FieldPath: {} }, functions: true }; setTimeout(function () {${PELAAJA_APP} }, 400);</script>`,
    compat: `<!doctype html><title>compat</title><script>window.firebase = { apps: [], auth: function () {} }; setTimeout(function () { firebase.apps.push({});${PELAAJA_APP} }, 400);</script>`,
  },
  '/TalentMaster_Seura.html': `<!doctype html><title>seura</title><script>(function () { var u = null; window.firebase = { apps: [], auth: function () { return { get currentUser() { return u; }, signInWithEmailAndPassword: function (e, p) { u = { email: e }; return Promise.resolve({}); } }; } }; setTimeout(function () { firebase.apps.push({}); }, 400); })();</script>`,
};

describe.skipIf(!(process.env.TM_CHROME_TESTS !== '0' && CHROME))('mittari · kirjaudu() selaimessa (compat ja M2)', () => {
  async function aja_kirjaudu(sivuMuoto, tunnus, sivuPolku) {
    const palvelin = createServer((rq, rs) => { rs.setHeader('content-type', 'text/html'); const x = SIVUT[rq.url.split('?')[0]]; rs.end(typeof x === 'string' ? x : (x ? x[sivuMuoto] : '')); });
    await new Promise((r) => palvelin.listen(0, '127.0.0.1', r)); const portti = palvelin.address().port;
    const { chromium } = require('playwright-core'), selain = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    try { const t0 = Date.now(); const tila = await S.kirjaudu(selain, 'http://127.0.0.1:' + portti, tunnus, 'TOKEN', [], sivuPolku); return { tila, ms: Date.now() - t0 }; }
    finally { await selain.close(); palvelin.close(); }
  }
  it('Pelaaja compat -muoto: kirjautuu', async () => {
    const r = await aja_kirjaudu('compat', { palloId: '12345', salasana: '1234' }, 'TalentMaster_Pelaaja_v7.html'); expect(r.tila).toBeTruthy(); expect(r.ms).toBeLessThan(15000);
  }, 60000);
  it('Pelaaja M2-muoto (firebase = vakiokääre ilman apps/auth): kirjautuu ilman 30 s aikakatkaisua', async () => {
    const r = await aja_kirjaudu('m2', { palloId: '12345', salasana: '1234' }, 'TalentMaster_Pelaaja_v7.html'); expect(r.tila).toBeTruthy(); expect(r.ms).toBeLessThan(15000);
  }, 60000);
  it('Henkilökunta (Seura, compat): kirjautuu ennallaan', async () => {
    const r = await aja_kirjaudu(null, { email: 'a@b.fi', salasana: 'x' }, 'ei-käytössä'); expect(r.tila).toBeTruthy(); expect(r.ms).toBeLessThan(15000);
  }, 60000);
});
