/* ULOSKIRJAUS vaihe 2 · VARTIJA + lib-yksikkötestit (CODE_BRIEF_ULOSKIRJAUS_VAIHE2 testit 3).
   Sivulista JOHDETAAN tiedostoista (ei käsin): juuren *.html-sivut, jotka lataavat Firebase Authin ([DEFAULT]-istunto) ja joilla ei ole nimettyä appia (tm-pelaaja, tm-vanhempi).
   Säännöt: (1) jokainen tällainen sivu lataa lib/tm_istunto.js, kutsuu tmIstuntoVartija(…) ja tmIstuntoTarkista(…) onAuthStateChanged-käsittelijässä; (2) ei suoria signOut()-kutsuja (kommentit pois lukien) — uloskirjaus kulkee tmKirjauduUlos():n kautta.
   Poikkeukset (nimetty syy): Solo-sivut (ei muuteta tässä PR:ssä, ks. docs/ULOSKIRJAUS_KISA.md §9). */
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const lue = (f) => readFileSync(join(JUURI, f), 'utf8');
const SOLO = { 'TalentMaster_Player_Home.html': 'Solo: anonyymi auth, oma kirjautumisensa (ei muutoksia tässä PR:ssä)', 'TalentMaster_Solo_Koti.html': 'Solo', 'TalentMaster_Solo_Lupa.html': 'Solo', 'TalentMaster_Solo_Profiili.html': 'Solo' };
const POISSA_KOMMENTIT = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1').replace(/<!--[\s\S]*?-->/g, '');
const sivut = readdirSync(JUURI).filter((f) => /\.html$/.test(f));
const kayttaaAuthia = (f) => { const raaka = lue(f); return /\bonAuthStateChanged\(/.test(POISSA_KOMMENTIT(raaka)) && !/['"]tm-(pelaaja|vanhempi)['"]/.test(raaka); };   // Auth-kuuntelija koodissa; nimetyt apit (tm-pelaaja, tm-vanhempi) eivät jaa [DEFAULT]-istuntoa
const HENKILOKUNTA = sivut.filter(kayttaaAuthia).filter((f) => !(f in SOLO));

describe('Uloskirjaus-vartija · sivulista johdettu tiedostoista', () => {
  it('lista ei ole tyhjä ja sisältää odotetut sovellukset', () => {
    for (const f of ['TalentMaster_Master_v16.html', 'TalentMaster_VP_v25.html', 'TalentMaster_Seura.html', 'TalentMaster_Admin.html', 'TalentMaster_Excel_Tuonti.html', 'TalentMaster_ADAR_Pikakortti.html', 'TalentMaster_Kehitystyopoyta.html', 'TalentMaster_Pelihavainto_Kentta.html', 'tm_videopankki_admin.html']) expect(HENKILOKUNTA, f).toContain(f);
    expect(HENKILOKUNTA).not.toContain('TalentMaster_Pelaaja_v7.html');   // nimetty appi tm-pelaaja
    expect(HENKILOKUNTA).not.toContain('TalentMaster_Vanhempi_v2.html');  // nimetty appi tm-vanhempi
  });
  it('Solo-poikkeukset ovat oikeasti auth-sivuja (lista ei vanhene)', () => { for (const f of Object.keys(SOLO)) expect(kayttaaAuthia(f), f).toBe(true); });
  for (const f of HENKILOKUNTA) {
    it(f + ': lataa vartijan ja tarkistaa istunnon käsittelijän alussa', () => {
      const s = POISSA_KOMMENTIT(lue(f));
      expect(lue(f), 'lataa lib/tm_istunto.js').toMatch(/<script[^>]+src="lib\/tm_istunto\.js(\?v=[^"]*)?"/);
      expect(s, 'tmIstuntoVartija(auth)').toMatch(/TM_ISTUNTO\.tmIstuntoVartija\(\s*\w+\s*\)/);
      expect(s, 'tmIstuntoTarkista(auth, käyttäjä) onAuthStateChanged-käsittelijässä').toMatch(/onAuthStateChanged\((?:\s*\w+\s*,)?\s*(?:async\s*)?(?:function\s*)?\(?\s*(\w+)\s*\)?\s*(?:=>)?\s*\{\s*if \(TM_ISTUNTO\.tmIstuntoTarkista\(\s*\w+\s*,\s*\1\s*\)\) return;/);
    });
    it(f + ': ei suoria signOut()-kutsuja', () => { expect(POISSA_KOMMENTIT(lue(f)).match(/\bsignOut\s*\(/g) || [], 'uloskirjaus vain TM_ISTUNTO.tmKirjauduUlos(auth)').toEqual([]); });
  }
  it('modulaarinen videopankki käyttää samaa vartijaa; seura_tuonti.js ja tm_auth.js eivät kutsu signOut():ia suoraan', () => {
    expect(POISSA_KOMMENTIT(lue('seura/seura_tuonti.js')).match(/\bsignOut\s*\(/g) || []).toEqual([]);
    expect(lue('seura/seura_tuonti.js')).toMatch(/TM_ISTUNTO\.tmKirjauduUlos\(auth\)/);
    const ta = POISSA_KOMMENTIT(lue('tm_auth.js')).match(/\bsignOut\s*\(/g) || [];
    expect(ta.length, 'tm_auth.js: vain varapolku, kun lib puuttuu').toBe(1);
    expect(lue('tm_auth.js')).toMatch(/window\.TM_ISTUNTO \? TM_ISTUNTO\.tmKirjauduUlos\(_auth\) : _auth\.signOut\(\)/);
  });
  it('Matrix ei käytä Authia (ei firebase-auth-latausta) → ei vartijaa', () => { expect(kayttaaAuthia('TM_LiikehallintaMatrix_v2.html')).toBe(false); });
  it('Pelaaja ja Vanhempi (nimetyt appit) eivät käytä vartijaa — rajaus', () => { for (const f of ['TalentMaster_Pelaaja_v7.html', 'TalentMaster_Vanhempi_v2.html']) expect(lue(f)).not.toMatch(/tmIstuntoVartija/); });
});

/* ── lib-yksikkötestit: auth_time-sääntö ── */
let LIB, LS, signOutKutsut;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const tok = (at) => b64({ alg: 'x' }) + '.' + b64({ auth_time: at, sub: 'u' }) + '.s';
const kayttaja = (at) => ({ stsTokenManager: { accessToken: tok(at) } });
beforeEach(() => {
  LS = {}; signOutKutsut = 0;
  globalThis.window = { localStorage: { getItem: (k) => (k in LS ? LS[k] : null), setItem: (k, v) => { LS[k] = String(v); } } };
  delete require.cache[require.resolve('../lib/tm_istunto.js')];
  LIB = require('../lib/tm_istunto.js');
});
const auth = (u) => ({ currentUser: u, signOut: () => { signOutKutsut++; return Promise.resolve(); } });
describe('tm_istunto · uloskirjaus pysyy voimassa (auth_time-sääntö)', () => {
  it('tmAuthAika lukee tokenista, myös compat-kääreestä (_delegate) ja toJSON():sta; rikkinäinen → null', () => {
    expect(LIB.tmAuthAika(kayttaja(1700))).toBe(1700);
    expect(LIB.tmAuthAika({ _delegate: kayttaja(1701) })).toBe(1701);
    expect(LIB.tmAuthAika({ toJSON: () => kayttaja(1702) })).toBe(1702);
    for (const u of [null, {}, { stsTokenManager: {} }, { stsTokenManager: { accessToken: 'roskaa' } }, { toJSON: () => { throw new Error('x'); } }]) expect(LIB.tmAuthAika(u)).toBe(null);
  });
  it('uloskirjaus kirjoittaa merkin {at, id} ilman uid:tä/sähköpostia ja kutsuu signOut():in', async () => {
    await LIB.tmKirjauduUlos(auth(kayttaja(1000)));
    const m = JSON.parse(LS.tm_uloskirjattu);
    expect(Object.keys(m).sort()).toEqual(['at', 'id']); expect(m.at).toBe(1000); expect(m.id.length).toBeGreaterThan(5); expect(signOutKutsut).toBe(1);
  });
  it('sääntö: auth_time <= merkki.at → vanha; uudempi → kelpaa (myös eri käyttäjä); merkkiä ei tyhjennetä', async () => {
    await LIB.tmKirjauduUlos(auth(kayttaja(1000)));
    expect(LIB.tmIstuntoVanha(kayttaja(1000))).toBe(true); expect(LIB.tmIstuntoVanha(kayttaja(999))).toBe(true);
    expect(LIB.tmIstuntoVanha(kayttaja(1001))).toBe(false);
    expect(LIB.tmIstuntoTarkista(auth(kayttaja(1001)), kayttaja(1001))).toBe(false); expect(signOutKutsut).toBe(1);
    expect(JSON.parse(LS.tm_uloskirjattu).at).toBe(1000);
  });
  it('tmIstuntoTarkista: vanha istunto → signOut ja true', () => {
    LS.tm_uloskirjattu = JSON.stringify({ at: 500, id: 'x' });
    expect(LIB.tmIstuntoTarkista(auth(null), kayttaja(400))).toBe(true); expect(signOutKutsut).toBe(1);
  });
  it('merkki ei laske (vanhempi uloskirjaus ei pienennä at:ia)', async () => {
    await LIB.tmKirjauduUlos(auth(kayttaja(2000))); await LIB.tmKirjauduUlos(auth(kayttaja(1500)));
    expect(JSON.parse(LS.tm_uloskirjattu).at).toBe(2000);
  });
  it('ei virheellisiä uloskirjauksia: ei merkkiä, ei käyttäjää, ei tokenia, rikkinäinen merkki → false', () => {
    expect(LIB.tmIstuntoVanha(kayttaja(1))).toBe(false);   // ei merkkiä
    LS.tm_uloskirjattu = JSON.stringify({ at: 10, id: 'x' });
    for (const u of [null, undefined, {}, { stsTokenManager: { accessToken: 'x.y.z' } }]) expect(LIB.tmIstuntoVanha(u)).toBe(false);
    LS.tm_uloskirjattu = '{rikki'; expect(LIB.tmIstuntoVanha(kayttaja(1))).toBe(false);
    LS.tm_uloskirjattu = JSON.stringify({ at: 'x' }); expect(LIB.tmIstuntoVanha(kayttaja(1))).toBe(false);
  });
  it('localStorage heittää / auth_time puuttuu → uloskirjaus toimii kuten ennen', async () => {
    globalThis.window.localStorage = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
    delete require.cache[require.resolve('../lib/tm_istunto.js')]; const L2 = require('../lib/tm_istunto.js');
    await L2.tmKirjauduUlos(auth(kayttaja(5))); expect(signOutKutsut).toBe(1); expect(L2.tmIstuntoVanha(kayttaja(1))).toBe(false);
    globalThis.window.localStorage = { getItem: () => null, setItem: (k, v) => { LS[k] = v; } };
    await LIB.tmKirjauduUlos(auth({})); expect(signOutKutsut).toBe(2); expect(LS.tm_uloskirjattu).toBeUndefined();
  });
  it('merkki ei riipu laitteen kellosta (sääntö vertaa vain palvelimen auth_time-arvoja)', async () => {
    const D = Date.now; try { Date.now = () => D() + 3600e3; await LIB.tmKirjauduUlos(auth(kayttaja(1000))); expect(LIB.tmIstuntoVanha(kayttaja(1001))).toBe(false); Date.now = () => D() - 3600e3; expect(LIB.tmIstuntoVanha(kayttaja(1000))).toBe(true); } finally { Date.now = D; }
  });
});
