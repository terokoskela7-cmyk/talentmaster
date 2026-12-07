/* Pelaaja · ENSIPIIRTO + KIRJAUSHAUT (docs/VAIHE0_PELAAJA_B_PROTOTYYPPI.md §6, #1376 selvitys).
   Kysymys: kun kalenteri-/kertymä-/ilmoitusvastaus ei enää kutsu koko draw():ta, (1) onko ensipiirron jälkeinen näkymä sama kuin ennen (main = "A"),
   (2) mitä kirjaukset/<pvm>-hakuja jää pois ja (3) jääkö jokin päivä hakematta (välilehden vaihto mukaan lukien).
   Ajaa TODELLISET funktiot (draw, _paivitaTehtyNapit, lataajat, _alustaOmatoimi, _kaynnistaAppUI) vm-hiekkalaatikossa: renderöijät (rA1 ym.) tynkiä, Firestore = kirjuri joka laskee haut.
   Tynkien nimet = tuotannon nimet (ei piilota ReferenceErroria). B = työhakemiston Pelaaja_v7; A = origin/main (git show) — A-vertailu ohitetaan jos mainissa ei enää ole vanhaa tuplapiirtoa. */
import { describe, it, expect } from 'vitest';
import vm from 'vm';
import { readFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const B_SRC = readFileSync(join(JUURI, 'TalentMaster_Pelaaja_v7.html'), 'utf8');
let A_SRC = null;
try { A_SRC = execFileSync('git', ['show', 'origin/main:TalentMaster_Pelaaja_v7.html'], { cwd: JUURI, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { A_SRC = null; }
const A_KAYTETTAVISSA = !!A_SRC && !A_SRC.includes('function _p7SailioPaivita');   // main = vanha tuplapiirto
const odota = (ms = 5) => new Promise((r) => setTimeout(r, ms));

function funktio(src, nimi) {
  const m = new RegExp('^(?:async )?function ' + nimi + '\\(', 'm').exec(src); if (!m) throw new Error('funktiota ei löydy: ' + nimi);
  const rivit = src.slice(m.index).split('\n'), eka = rivit[0];
  if ((eka.match(/\{/g) || []).length === (eka.match(/\}/g) || []).length && /\}\s*(\/\/.*|\/\*.*\*\/)?\s*$/.test(eka)) return eka;
  const ulos = [eka]; for (let i = 1; i < rivit.length; i++) { ulos.push(rivit[i]); if (rivit[i] === '}') break; } return ulos.join('\n');
}
const KAIKKI = ['draw', '_paivitaTehtyNapit', '_merkitseNappiTehdyksi', '_paivaIso', '_ennakkoId', '_ennakkoOta', '_hakuKalenteri', '_hakuKertyma', '_kertymaKutsu', '_hakuNotif', '_hakuKirjaukset', '_p7LataaKalenteri', '_p7LataaNotif',
  '_p7KertymaHTML', '_p7AikatauluHTML', '_p7NotifHTML', '_p7Kuitatut', '_p7KuittausTunniste', '_alustaOmatoimi', '_treeniPaivaIdt', '_laskeStreak', '_kaynnistaAppUI'];
const VALINNAISET = ['_p7SailioPaivita', '_p7AikSisalto', '_p7NotifSisalto', '_hakuKirjausPaiva'];   // vain B:ssä
const PVM = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();   // tämä päivä (paikallinen, kuten _paivaIso) — ei kovakoodattua: testi kaatui heti seuraavana päivänä (#1379)

/** Sisällön rajat <div id="x">…</div>:n sisällä (syvyyslaskenta). */
function rajat(h, id) {
  const alku = h.indexOf('<div id="' + id + '">'); if (alku < 0) return null;
  const sisaAlku = alku + ('<div id="' + id + '">').length; let syvyys = 1, i = sisaAlku;
  while (syvyys > 0 && i < h.length) { const a = h.indexOf('<div', i), l = h.indexOf('</div>', i); if (l < 0) return null; if (a >= 0 && a < l) { syvyys++; i = a + 4; } else { syvyys--; if (syvyys === 0) return { alku, sisaAlku, sisaLoppu: l, loppu: l + 6 }; i = l + 6; } }
  return null;
}
const SAILIOT = ['p7Ilm', 'p7Kert', 'p7Aik'];
/** Elementti-näkymä: säiliö-id:t kirjoittavat body-merkkijonoon, napit (disabled) ovat omia olioitaan. */
function elementti(id, body) {
  const e = { id, disabled: false, textContent: '', style: {} };
  if (SAILIOT.includes(id)) Object.defineProperty(e, 'innerHTML', { get() { const r = rajat(body._h, id); return r ? body._h.slice(r.sisaAlku, r.sisaLoppu) : ''; }, set(v) { const r = rajat(body._h, id); if (r) body._h = body._h.slice(0, r.sisaAlku) + v + body._h.slice(r.sisaLoppu); } });
  else e.innerHTML = '';
  return e;
}
/** Näkymä ilman säiliökääreitä → vertailukelpoinen A:n kanssa (A:ssa sama sisältö suoraan). */
function nakyma(t) { let h = t.body.innerHTML; SAILIOT.forEach((id) => { const r = rajat(h, id); if (r) h = h.slice(0, r.alku) + h.slice(r.sisaAlku, r.sisaLoppu) + h.slice(r.loppu); }); return h; }

function luo(src, opts = {}) {
  const els = {}, lukuja = [], draws = { n: 0 };
  const tanaanDok = { tehty_D: true, lahde: 'pelaaja' };
  const dokRef = (polku) => ({ get: () => { lukuja.push(polku); const p = polku.split('/').pop(); return Promise.resolve({ exists: p === PVM, data: () => (p === PVM ? tanaanDok : {}), id: p }); } });
  const kirjKokoelma = { doc: (pvm) => dokRef('kirjaukset/' + pvm), orderBy: () => ({ limit: () => ({ get: () => { lukuja.push('kirjaukset?kysely'); return Promise.resolve({ size: 2, docs: [{ id: PVM, data: () => tanaanDok }, { id: '2026-12-05', data: () => ({ tehty_D: true }) }] }); } }) }) };
  const db = { collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ({ collection: (k) => (k === 'kirjaukset' ? kirjKokoelma : { orderBy: () => ({ limit: () => ({ get: () => Promise.resolve({ forEach() {}, docs: [], size: 0 }) }) }) }) }) }) }) }) };
  /* body = merkkijono; #id-elementit ovat näkymiä siihen: säiliön innerHTML lukee/kirjoittaa body-merkkijonon oikeaa kohtaa (kuten selain), joten lopputila = body._h. */
  const body = { set innerHTML(h) { draws.n++; this._h = h; Object.keys(els).forEach((k) => delete els[k]); (h.match(/id="[^"]+"/g) || []).forEach((m) => { const id = m.slice(4, -1); els[id] = elementti(id, this); }); }, get innerHTML() { return this._h || ''; }, querySelectorAll: () => [], querySelector: () => null };
  const ctx = { console: { warn() {}, log() {}, error() {} }, Promise, setTimeout, clearInterval() {}, Object, Date, Array, JSON, Math, String, Set, Number, RegExp,
    _isDemoUser: false, _ladattu: {}, _tab: opts.tab || 'tanaan', _sc: 'main', _ttimer: null, _htimer: null, T: (k) => k, t: (k) => k, _thEsc: (s) => s, _p7K1T: (x) => x, localStorage: {}, firebase: { firestore: { FieldValue: {} } },
    _pelaaja: { id: 'p1', seuraId: 's1', syntymaVuosi: 2012 }, _seuraId: 's1', _streak: 0, _streakLastDate: null, _kirjausOnTreeni: () => true, _kompleksisuusTaso: 1, _kirjauksiaYhteensa: 0,
    rA1: () => '<button id="dKirjausBtn"></button><button id="sKirjausBtn"></button><button id="tKirjausBtn"></button>' + ctx._p7NotifHTML() + ctx._p7AikatauluHTML(), rMina: () => '<div id="minaSisalto"></div>', rMeista: () => '<div id="meistaSisalto"></div>', rTabs: () => '<nav id="tabs"></nav>',
    bind() {}, _p7KaavioPiirra() {}, _p7KenttaKaytossa: () => false, _p7AikatauluKortti: (ev) => '<k>' + ev.id + '</k>', _p7Vkopv: () => '', _p7DemoNotif: () => [], _p7DemoKalenteri: () => [],
    _laskeFlei: () => 1, _laskeStage: () => 1, _paivitaEXHarjoitelogiikasta() {}, _haePerhekehu: () => Promise.resolve(), _lataaTekniikka() {}, _tekniikkaData: null, _p6KaynnistakuuntelIja() {}, _tmPwaKehote() {}, tmKieliInitSeura() {}, _goPin() {}, _naytaTervetulo() {},
    _flei: 0, _stage: 0, window: null, _db: db, _auth: { currentUser: {} }, _lataaCStreak() {}, _p7K1NaytaKuittaus() {} };
  ctx.window = ctx; ctx._p7Pelaaja = null;
  ctx.document = { getElementById: (id) => (id === 'phBody' ? body : els[id] || null), querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}), body };
  ctx._fbApp = { functions: () => ({ httpsCallable: (n) => () => Promise.resolve({ data: n === 'haePelaajanKalenteri' ? { tapahtumat: [{ id: 'e1' }] } : { k: 1 } }) }) };
  ctx.TM_KALENTERI_ILM = { tmKalenteriTalleta() {}, tmKalenteriKoosta: (d) => d.tapahtumat || [], tmKalenteriMuistista: () => null, tmIlmoitusKuitatut: () => [], tmIlmoitusRivi: (n) => ({ nakyvissa: true, runko: n.id, paiva: null }) };
  ctx.TM_ILMOITUS_LISTA = { tmIlmoitusRyhmat: (a) => a.map((x) => ({ x })), tmIlmoitusRiviHTML: (x) => '<i>' + x.n.id + '</i>', tmIlmoitusRyhmaHTML: () => '', tmIlmoitusKaikkiNakyy: () => false, tmIlmoitusKuittaaKaikkiHTML: () => '' };
  ctx.TM_HARJOITUSKERTYMA = { tmKertymaLueCallable: (fn, a) => Promise.resolve(fn(a)).then((v) => (v && v.data) || null).catch(() => null) };
  ctx.TM_HARJOITUSKERTYMA_NAKYMA = { tmKertymaCSS: () => '', tmKertymaKevytHTML: (k) => '<kert>' + JSON.stringify(k) + '</kert>' };
  ctx.body = body;   // draw() käyttää moduulitason const body = #phBody
  ctx.go = (s) => { ctx._sc = s; ctx.draw(); };
  vm.createContext(ctx);
  const nimet = KAIKKI.concat(VALINNAISET.filter((n) => new RegExp('^function ' + n + '\\(', 'm').test(src)));
  vm.runInContext('var _ennakko = { id: null, p: Object.create(null) };\n' + nimet.map((n) => funktio(src, n)).join('\n'), ctx);
  ctx._hakuNotif = () => Promise.resolve({ forEach: (f) => [{ id: 'n1' }].forEach((d) => f({ id: d.id, data: () => d })) });
  return { ctx, els, body, lukuja, draws, aja: (s) => vm.runInContext(s, ctx) };
}

/** Ensipiirto: sama järjestys kuin tuotannossa — go('a1') (ensipiirto) + _kaynnistaAppUI (lataajat, omatoimi) → odota että kaikki vastaukset ovat käsitelty. */
async function kaynnista(src) { const t = luo(src); t.aja('_kaynnistaAppUI()'); await odota(30); return t; }
const lueTanaan = (t) => t.lukuja.filter((x) => x === 'kirjaukset/' + PVM).length;
const PAIVAT = (t) => Array.from(new Set(t.lukuja.filter((x) => /^kirjaukset\/\d{4}-/.test(x))));

describe('ensipiirto · B (kalenteri-PR) kirjaushaut ja näkymä', () => {
  it('ensipiirron jälkeen kaikki säiliöt ja napit ovat DOMissa ja täytetty (kalenteri, ilmoitus, kertymä-säiliö, aikataulu)', async () => {
    const t = await kaynnista(B_SRC);
    expect(t.body.innerHTML).toContain('id="p7Ilm"'); expect(t.body.innerHTML).toContain('id="p7Aik"'); expect(t.body.innerHTML).toContain('id="p7Kert"');
    expect(t.els.p7Aik.innerHTML).toContain('<k>e1</k>'); expect(t.els.p7Ilm.innerHTML).toContain('<i>n1</i>');
  });
  it('jokainen tarvittu päivä haetaan: tämän päivän doc luetaan (Tehty jo -napit) ja haku vastaa piirtojen määrää — ei yhtään piirtoa ilman hakua', async () => {
    const t = await kaynnista(B_SRC);
    expect(PAIVAT(t)).toEqual(['kirjaukset/' + PVM]);   // ei muita päiviä — ainoa päiväkohtainen haku on _paivitaTehtyNapit (tänään)
    expect(lueTanaan(t)).toBe(t.draws.n);                // 1 haku per koko piirto (napit nollautuvat innerHTML:ssä → luku tarvitaan joka piirrolla)
    expect(t.lukuja.filter((x) => x === 'kirjaukset?kysely').length).toBe(1);   // putki/kompleksisuus: yksi kysely (ennakko/_alustaOmatoimi)
    expect(t.els.dKirjausBtn.disabled).toBe(true);       // ✓ Tehty jo -tila palautuu viimeisenkin piirron jälkeen
  });
  it('B:n ensipiirto tekee enintään 2 koko piirtoa (go + omatoimi) eikä enää kalenteri-/ilmoitus-/kertymäpiirtoja', async () => {
    const t = await kaynnista(B_SRC);
    expect(t.draws.n).toBeLessThanOrEqual(2);
  });
  it('välilehden vaihto: Meistä ei hae päiväkirjausta (ei nappeja), paluu Tänään hakee tämän päivän uudelleen ja palauttaa Tehty jo -tilan', async () => {
    const t = await kaynnista(B_SRC); const ennen = lueTanaan(t);
    t.aja("_tab = 'meista'; draw();"); await odota(10); expect(lueTanaan(t)).toBe(ennen);
    t.aja("_tab = 'tanaan'; draw();"); await odota(10); expect(lueTanaan(t)).toBe(ennen + 1);
    expect(t.els.dKirjausBtn.disabled).toBe(true);
    expect(t.els.p7Ilm).toBeTruthy(); expect(t.els.p7Aik.innerHTML).toContain('<k>e1</k>');   // säiliöt täyttyvät uudelleen heti piirrossa muistista (ei uutta kalenterihakua)
    expect(t.lukuja.filter((x) => x === 'kirjaukset?kysely').length).toBe(1);
  });
  it('lopputila = täysi piirto: ensipiirron jälkeen uusi draw() tuottaa saman body-HTML:n (säiliöpäivitys ei jätä näkymää eri tilaan)', async () => {
    const t = await kaynnista(B_SRC); const ennen = nakyma(t);
    t.aja('draw()'); await odota(10);
    expect(nakyma(t)).toBe(ennen);
  });
});

describe.skipIf(!A_KAYTETTAVISSA)('ensipiirto · A (main) vs B', () => {
  it('lopullinen näkymä on sama: A:n ja B:n body-HTML ensipiirron jälkeen identtinen, samat napit Tehty jo -tilassa', async () => {
    const a = await kaynnista(A_SRC), b = await kaynnista(B_SRC);
    expect(nakyma(b)).toBe(nakyma(a));
    expect(nakyma(b)).toContain('<kert>'); expect(nakyma(b)).toContain('<k>e1</k>'); expect(nakyma(b)).toContain('<i>n1</i>');
    expect(b.els.dKirjausBtn.disabled).toBe(a.els.dKirjausBtn.disabled);
  });
  it('samat päivät haetaan: A:n ja B:n päiväkohtaisten hakujen joukko on sama; B ei hae mitään A:ssa hakemattoman lisäksi', async () => {
    const a = await kaynnista(A_SRC), b = await kaynnista(B_SRC);
    expect(PAIVAT(b)).toEqual(PAIVAT(a));
    expect(b.lukuja.filter((x) => x === 'kirjaukset?kysely').length).toBe(a.lukuja.filter((x) => x === 'kirjaukset?kysely').length);
  });
  it('pois jääneet haut = pois jääneet piirrot: ero tämän päivän luvuissa = ero koko piirroissa (kaikki saman päivän tuplahakuja)', async () => {
    const a = await kaynnista(A_SRC), b = await kaynnista(B_SRC);
    expect(lueTanaan(a)).toBe(a.draws.n); expect(lueTanaan(b)).toBe(b.draws.n);
    expect(lueTanaan(a) - lueTanaan(b)).toBe(a.draws.n - b.draws.n);
    expect(b.draws.n).toBeLessThan(a.draws.n);
    console.log('[ensipiirto A→B] koko piirrot ' + a.draws.n + ' → ' + b.draws.n + ' · kirjaukset/' + PVM + '-haut ' + lueTanaan(a) + ' → ' + lueTanaan(b));
  });
});
