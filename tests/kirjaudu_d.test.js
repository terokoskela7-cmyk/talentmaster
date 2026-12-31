/* OSA D — kirjautumissivu: puhdas logiikka (käyttöönotto, laitemerkki, alkukieli, HTML-invariantit, ohjaus) + vienti + rajat (functions/ ja Rules ennallaan). */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
import { execSync } from 'child_process';
const require = createRequire(import.meta.url), K = require('../lib/tm_kirjaudu.js'), juuri = new URL('..', import.meta.url).pathname, teksti = (f) => readFileSync(juuri + f, 'utf8');
const mem = (init) => { const m = Object.assign({}, init || {}); return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m }; };
const heita = { getItem() { throw new Error('estetty'); }, setItem() { throw new Error('estetty'); }, removeItem() { throw new Error('estetty'); } };
const T = (k) => k;

describe('D · käyttöönotto: ?uusi_kirjautuminen=1 tai laitemerkki', () => {
  it('param ilman muistia ja yhdessä ?p=&seura= -linkin kanssa; ilman kumpaakaan vanha sivu', () => {
    expect(K.tmKirjKaytossa({ search: '?uusi_kirjautuminen=1', storage: mem() })).toBe(true);
    expect(K.tmKirjKaytossa({ search: '?p=abc&seura=kpv&uusi_kirjautuminen=1', storage: mem() })).toBe(true);
    expect(K.tmKirjKaytossa({ search: '?uusi_kirjautuminen=1&p=abc&seura=kpv', storage: mem() })).toBe(true);
    expect(K.tmKirjKaytossa({ search: '?p=abc&seura=kpv', storage: mem() })).toBe(false);
    expect(K.tmKirjKaytossa({ search: '', storage: mem() })).toBe(false);
    expect(K.tmKirjKaytossa({ search: '?uusi_kirjautuminen=0', storage: mem() })).toBe(false);
    expect(K.tmKirjKaytossa({ search: '?x_uusi_kirjautuminen=1', storage: mem() })).toBe(false);
  });
  it('laitemerkki; demo aina vanha; paikallismuisti estetty → param toimii, merkki ei', () => {
    expect(K.tmKirjKaytossa({ search: '', storage: mem({ tm_kentta_laite: '1' }) })).toBe(true);
    expect(K.tmKirjKaytossa({ search: '', storage: mem({ tm_kentta_laite: '0' }) })).toBe(false);
    expect(K.tmKirjKaytossa({ search: '?demo=1&uusi_kirjautuminen=1', storage: mem({ tm_kentta_laite: '1' }) })).toBe(false);
    expect(K.tmKirjKaytossa({ search: '', storage: heita })).toBe(false); expect(K.tmKirjKaytossa({ search: '?uusi_kirjautuminen=1', storage: heita })).toBe(true); expect(K.tmKirjKaytossa({})).toBe(false);
  });
  it('merkki: true → päälle, false → pois, muu (lukuvirhe) → ei muutu; estetty muisti ei heitä', () => {
    const a = mem(); expect(K.tmKirjMerkki(a, true)).toBe(true); expect(a._m.tm_kentta_laite).toBe('1'); expect(K.tmKirjMerkki(a, undefined)).toBe(false); expect(a._m.tm_kentta_laite).toBe('1'); expect(K.tmKirjMerkki(a, null)).toBe(false); expect(a._m.tm_kentta_laite).toBe('1');
    expect(K.tmKirjMerkki(a, false)).toBe(true); expect('tm_kentta_laite' in a._m).toBe(false); const b = mem(); K.tmKirjMerkki(b, undefined); expect('tm_kentta_laite' in b._m).toBe(false);
    expect(K.tmKirjMerkki(heita, true)).toBe(false); expect(K.tmKirjMerkki(null, true)).toBe(false);
  });
  it('merkki säilyy uloskirjauksessa (SAILYTA) ja kaikki muu tm_* poistuu', () => {
    const N = require('../lib/tm_p7_nakyma.js'); expect(N.ulosPoistettavat(['tm_kentta_laite', 'tm_pelaaja_tunnus', 'tm_kieli', 'tm_tab', 'tm_seura_nimi_kpv'])).toEqual(['tm_tab', 'tm_seura_nimi_kpv']);
  });
});

describe('D · alkukieli ennen kirjautumista', () => {
  it('sv vain kun tm_kieli puuttuu ja selaimen ensisijainen kieli on sv; oma valinta voittaa; ei tallenna', () => {
    const s = mem(); expect(K.tmKirjAlkuKieli({ storage: s, navigator: { languages: ['sv-FI', 'fi'] } })).toBe('sv'); expect(K.tmKirjAlkuKieli({ storage: s, navigator: { language: 'sv' } })).toBe('sv'); expect(Object.keys(s._m)).toEqual([]);
    expect(K.tmKirjAlkuKieli({ storage: mem({ tm_kieli: 'fi' }), navigator: { languages: ['sv'] } })).toBe(null); expect(K.tmKirjAlkuKieli({ storage: mem(), navigator: { languages: ['fi-FI', 'sv'] } })).toBe(null);
    expect(K.tmKirjAlkuKieli({ storage: mem(), navigator: { languages: ['en-US'] } })).toBe(null); expect(K.tmKirjAlkuKieli({ storage: mem(), navigator: {} })).toBe(null); expect(K.tmKirjAlkuKieli({ storage: heita, navigator: { languages: ['sv'] } })).toBe('sv');
  });
});

describe('D · tunnus', () => {
  it('puhdistus ja näyttö (1234 5678)', () => { expect(K.tmKirjPuhdista(' 1234-5678 ')).toBe('12345678'); expect(K.tmKirjPuhdista('<b>1</b>')).toBe('b1b'); expect(K.tmKirjNayta('12345678')).toBe('1234 5678'); expect(K.tmKirjNayta('AB12')).toBe('AB12'); expect(K.tmKirjPuhdista(null)).toBe(''); });
});

describe('D · HTML-invariantit', () => {
  const c = (o) => Object.assign({ t: T, kieli: 'fi', vaihe: 'pin', lahde: 'muistettu', tunnus: '1234 5678', syote: '', pin: 0, muistettu: true, virhe: false, linkki: false }, o || {});
  it('PIN-näkymä: 6 pistettä, 10 numeronappia, ei OK-nappia eikä 4-numeroisen vihjettä, ei nimeä', () => {
    const h = K.tmKirjHTML(c()); expect((h.match(/class="tmk-kp"/g) || []).length).toBe(1); expect((h.match(/_p7KirjA\.num\(/g) || []).length).toBe(10); expect(h).toContain('id="pinTunnus"'); expect(h).not.toMatch(/pinOk|pin4|\bOK\b|4-numero|etunimi|Tervetuloa/i);
    const piste = /id="kirjPisteet"[^>]*>((?:<span[^>]*><\/span>)+)<\/div>/.exec(h); expect((piste[1].match(/<span/g) || []).length).toBe(6);
  });
  it('Hei taas vain muistetulle; muuten Oma kenttäsi odottaa; linkki ilman PalloID-riviä', () => {
    expect(K.tmKirjHTML(c())).toContain('kirj_hei_taas'.replace('kirj_hei_taas', 'Hei taas!')); expect(K.tmKirjHTML(c({ lahde: 'syotetty', muistettu: false }))).toContain('Oma kenttäsi odottaa'); expect(K.tmKirjHTML(c({ lahde: 'syotetty', muistettu: false }))).not.toContain('Hei taas');
    const l = K.tmKirjHTML(c({ lahde: 'linkki', muistettu: false, linkki: true })); expect(l).not.toContain('id="pinTunnus"'); expect(l).toContain('Oma kenttäsi odottaa'); expect(l).toContain('Kirjaudu PalloID:llä'); expect(l).not.toContain('Vaihda pelaaja');
    expect(K.tmKirjHTML(c({ lahde: 'linkki', muistettu: true, linkki: true }))).toContain('Hei taas!');
  });
  it('Ensikerta: PalloID-kenttä + Jatka + Mistä saan tunnukset; linkillä myös "Kirjaudu PalloID:llä"', () => {
    const h = K.tmKirjHTML(c({ vaihe: 'tunnus', lahde: 'muistettu', muistettu: false, tunnus: '' })); expect(h).toContain('id="kirjTunnus"'); expect(h).toContain('Jatka'); expect(h).toContain('Mistä saan tunnukset?'); expect(h).toContain('inputmode="numeric"'); expect(h).not.toContain('_p7KirjA.num(');
    expect(K.tmKirjHTML(c({ vaihe: 'tunnus', linkki: true, muistettu: false }))).toContain('_naytaPalloIdKentta');
  });
  it('syöte escapataan; ei tekstiä alle 12,5 px; täytetty nappi: yksi per näkymä; sähköpostilinkki ≥ 44 px ja lomake-id:t ennallaan', () => {
    expect(K.tmKirjHTML(c({ vaihe: 'tunnus', syote: '"><img src=x>' }))).not.toContain('<img'); const css = require('fs').readFileSync(juuri + 'lib/tm_kirjaudu.js', 'utf8');
    for (const m of css.matchAll(/font(?:-size)?:\s*(?:[0-9]{3} )?([0-9.]+)px/g)) { if (+m[1] < 12.5) throw new Error('liian pieni fontti ' + m[1]); }
    for (const v of ['tunnus', 'pin']) { const h = K.tmKirjHTML(c({ vaihe: v, muistettu: false })); for (const id of ['emailLoginForm', 'pinEmail', 'pinPassword', 'emailLoginErr', '_toggleEmailLogin()', '_kirjauduEmaililla()']) expect(h, id).toContain(id); expect(h).toContain('min-height:44px'); }
    expect((K.tmKirjHTML(c({ vaihe: 'tunnus', muistettu: false })).replace(/<style>[\s\S]*?<\/style>/, '').match(/background:var\(--teal\)/g) || []).length).toBeLessThanOrEqual(2);   // Jatka + (piilotettu) sähköpostilomakkeen nappi
  });
  it('pisteiden tekstit: ei numeroita / {n} kuudesta', () => {
    expect(K.tmKirjHTML(c({ pin: 0 }))).toContain('Ei numeroita annettu'); expect(K.tmKirjHTML(c({ pin: 3 }))).toContain('3 numeroa kuudesta annettu'); expect(K.tmKirjHTML(c({ pin: 3 }))).toMatch(/<span class="on"><\/span><span class="on"><\/span><span class="on"><\/span><span><\/span>/);
  });
});

describe('D · ohjaus (ei selainta)', () => {
  const luo = (o) => {
    o = o || {}; const kutsut = []; let pin = '', draws = 0, mem1 = o.muistettu || '', ajastimet = [];
    const doc = { getElementById: () => null, querySelector: () => null };
    const L = K.tmKirjLiima({ win: { setTimeout: (f, ms) => { ajastimet.push([f, ms]); return ajastimet.length; } }, doc, t: T, kieli: () => 'fi', draw: () => { draws++; }, kirjaudu: (p) => kutsut.push(p), getPin: () => pin, setPin: (v) => { pin = v; }, muistettu: () => mem1, poistaMuistettu: () => { mem1 = ''; }, linkki: () => o.linkki || null, naytaPalloIdKentta() {} });
    return { L, A: L.A, kutsut, ajasta: () => { const a = ajastimet.splice(0); a.filter((x) => x[1] === 280).forEach((x) => x[0]()); }, pin: () => pin, draws: () => draws, mem: () => mem1 };
  };
  it('kuusi numeroa → yksi kutsu; kaksoisnapautus viimeisellä numerolla ei tee toista; seitsemäs ei mene läpi', () => {
    const x = luo({ muistettu: '12345678' }); for (const d of [1, 2, 3, 4, 5, 6, 6, 7]) x.A.num(d); x.ajasta(); x.ajasta(); expect(x.kutsut).toEqual(['123456']); expect(x.pin()).toBe('123456');
  });
  it('poisto ja ei-numerot; kesken-tilassa poisto ei toimi', () => {
    const x = luo(); x.A.num('a'); x.A.num(12); x.A.num(1); x.A.num(2); x.A.poista(); expect(x.pin()).toBe('1'); for (const d of [2, 3, 4, 5, 6]) x.A.num(d); x.A.poista(); expect(x.pin()).toBe('123456');
  });
  it('Vaihda pelaaja tyhjentää muistetun tunnuksen ja PIN:n; nollaa() poistaa syötetyn', () => {
    const x = luo({ muistettu: '12345678' }); x.A.num(1); x.A.vaihda(); expect(x.mem()).toBe(''); expect(x.pin()).toBe(''); expect(x.draws()).toBe(1);
    const h = x.L.html(); expect(h).toContain('id="kirjTunnus"'); expect(h).not.toContain('1234');
  });
  it('virhe-koukku: vain data-kirj="virhe" -elementtiin; väärä PIN muistetulle vs syötetylle', () => {
    const el = () => ({ _a: { 'data-kirj': 'virhe' }, getAttribute(k) { return this._a[k] || null; }, innerHTML: '' });
    const x = luo({ muistettu: '12345678' }); x.L.html(); const e = el(); expect(x.A.virhe(e, K.OLETUS.tunnus_tai_pin_on_vaarin)).toBe(true); expect(e.innerHTML).toContain('PIN ei täsmännyt.'); expect(e.innerHTML).toContain('Kokeile uudelleen');
    expect(x.A.virhe({ getAttribute: () => null }, 'x')).toBe(false); expect(x.A.virhe(null, 'x')).toBe(false);
    const e2 = el(); x.A.virhe(e2, 'Liian monta yritystä'); expect(e2.innerHTML).toContain('Liian monta yritystä');
  });
});

describe('D · rajat', () => {
  it('functions/ ja Rules eivät muutu tässä PR:ssä', () => {
    let d = ''; try { d = execSync('git diff --name-only origin/main...HEAD', { cwd: juuri, encoding: 'utf8' }); } catch (e) { return; }   // ei origin/mainia (esim. matala kloonaus) → ohitetaan
    expect(d.split('\n').filter((f) => /^functions\/|firestore\.rules|storage\.rules/.test(f))).toEqual([]);
  });
  it('Pelaaja_v7: kirjautumiskutsu ja istunnonkäsittely ennallaan (pelaajaKirjaudu, signInWithCustomToken, onAuthStateChanged-haarat) + rivikatto', () => {
    const h = teksti('TalentMaster_Pelaaja_v7.html'); expect(h).toContain("httpsCallable('pelaajaKirjaudu')"); expect(h).toContain('await window._auth.signInWithCustomToken(d.token);'); expect(h.split('\n').length).toBeLessThanOrEqual(7050);
    expect(h).toContain('function rPin(){ if (_p7KirjKaytossa()) return _p7KirjL().html();'); expect(h).toContain("T('liian_monta_yritysta_yrita_myohemm')"); expect(h).not.toMatch(/_pinVirhe\(viesti \|\|/);
  });
  it('erät 116 (kirj.*) + 124: sha ja 13 + 5 riviä koodissa merkki merkiltä (fi + sv), en olemassa; idempotentti', () => {
    const sha = (f) => createHash('sha256').update(readFileSync(juuri + f)).digest('hex');
    expect(sha('docs/i18n/sv_kaannoserae_124_palautus.json')).toBe('89c4ebad6c7aff04fa6963a562660532c91bb9d86881f6c98ef654a34d128cb7'); expect(sha('docs/i18n/sv_kaannoserae_116_palautus.json')).toBe('702d573ee2c31d7c0b9b74378b77278148e6cdb1fb01e97aa1322881b4f83819');
    const V = require('../scripts/i18n_vie_sv_era116_124_kirj.cjs'); expect(V.RIVIT).toHaveLength(18); const x = V.vie({ kirjoita: false }); expect(x.virheet).toEqual([]); expect(x.lisatty).toBe(0); expect(x.ohitettu).toHaveLength(18);
    const lang = require('../scripts/lang_lahde.cjs').lue(juuri), sb = { module: { exports: {} }, console: { log() {}, warn() {} }, window: undefined, localStorage: undefined, navigator: undefined }; require('vm').createContext(sb); require('vm').runInContext(lang + '\n;this.__x = TM_LANG;', sb); const L = sb.__x;
    const era = (n) => JSON.parse(readFileSync(juuri + 'docs/i18n/sv_kaannoserae_' + n + '_palautus.json', 'utf8')).osiot.tekstit.rivit; let n = 0;
    for (const e of ['116', '124']) for (const [k, r] of Object.entries(era(e))) { if (!k.startsWith('kirj.')) continue; const a = k.replace('.', '_'); expect(L.fi.pelaaja[a], k).toBe(r.fi); expect(L.sv.pelaaja[a], k).toBe(r.sv); expect(typeof L.en.pelaaja[a], k).toBe('string'); n++; }
    expect(n).toBe(18);
    for (const [k, v] of Object.entries(K.OLETUS)) if (k.startsWith('kirj_')) expect(L.fi.pelaaja[k], k).toBe(v);   // lib-oletus = fi-teksti
  });
});
