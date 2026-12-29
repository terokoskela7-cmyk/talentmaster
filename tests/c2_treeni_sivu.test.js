/* TÄNÄÄN C2 — treenin ohjesivu + Tehty: logiikka (lib/tm_treeni_sivu.js) ajetaan sellaisenaan; HTML-kytkentä lähdetekstistä; tekstit = PM:n erät 116 + 118 merkki merkiltä. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TR = require('../lib/tm_treeni_sivu.js'), L = require('../lib/tm_lang.js').TM_LANG, V = require('../scripts/i18n_vie_sv_era118_c2.cjs');
const HTML = lue('TalentMaster_Pelaaja_v7.html');
const pura = (t) => { const i = HTML.indexOf(t); expect(i, t).toBeGreaterThan(-1); let d = 0; for (let k = HTML.indexOf('{', i); k < HTML.length; k++) { if (HTML[k] === '{') d++; else if (HTML[k] === '}') { d--; if (!d) return HTML.slice(i, k + 1); } } };
const H = { nimi: 'Maestro — Vastaanota ja käännä', ohje: 'Syötä seinään. Käännä pallo uuteen suuntaan. Vaihda jalkaa.', kesto: '15 min', cue: 'Vastaanotto on jo hyökkäys.' };
const viive = (ms) => new Promise((r) => setTimeout(r, ms));
const avattu = (h = H) => { const S = TR.tmTrUusi('2026-12-28'); TR.tmTrAvaa(S, h, '2026-12-28'); return S; };

describe('C2 · ohjeen vaiheet ja kesto', () => {
  it('minuutit: "15 min" → 15; "15–20 min" → 15; ei tietoa → null', () => { expect(TR.tmTreeniMin('15 min')).toBe(15); expect(TR.tmTreeniMin('15–20 min')).toBe(15); expect(TR.tmTreeniMin(null)).toBeNull(); expect(TR.tmTreeniMin('')).toBeNull(); });
  it('sama lauseraja kaikille ikäryhmille: enintään 3 vaihetta, sanat ennallaan; yksi lause = yksi vaihe', () => {
    const pitka = 'Yksi lause. Kaksi lausetta. Kolme lausetta. Neljä lausetta. Viisi lausetta.';
    const v = TR.tmTreeniVaiheet(pitka); expect(v.length).toBeLessThanOrEqual(3); expect(v.join(' ')).toBe(pitka);
    expect(TR.tmTreeniVaiheet('Vain yksi lause.')).toEqual(['Vain yksi lause.']); expect(TR.tmTreeniVaiheet('')).toEqual([]);
  });
  it('"Miksi?": cue ei näy koskaan; jakson aiheesta tmPelaajaMiksi(aihe, kieli) fi/sv; muuten ei kohtaa (ei jaksoa, ei tekstiä, en)', () => {
    const PT = require('../lib/tm_pelaajatekstit.js'), A = 'y_h1', J = Object.assign({}, H, { jaksosta: true });
    const c = (h, aihe, kieli) => TR.tmTrOhjeHTML({ kieli, st: { h: TR.tmTreeniNaytto(h, aihe) }, fn: {} });
    expect(c(J, A, 'fi')).toContain('data-tr-miksi'); expect(c(J, A, 'fi')).toContain(PT.tmPelaajaMiksi(A, 'fi')); expect(c(J, A, 'sv')).toContain(PT.tmPelaajaMiksi(A, 'sv'));
    for (const [h, aihe, kieli] of [[J, A, 'fi'], [J, A, 'sv'], [J, A, 'en'], [H, A, 'fi'], [J, null, 'fi'], [J, 'tuntematon', 'fi']]) expect(c(h, aihe, kieli), JSON.stringify([!!h.jaksosta, aihe, kieli])).not.toContain('hyökkäys');   // cue: 'Vastaanotto on jo hyökkäys.'
    expect(c(H, A, 'fi')).not.toContain('data-tr-miksi');            // treeni ei tule jakson aiheesta (pankin yleinen harjoite)
    expect(c(J, null, 'fi')).not.toContain('data-tr-miksi');         // ei aihetta
    expect(c(J, 'tuntematon', 'fi')).not.toContain('data-tr-miksi'); // aiheella ei pelaajatekstiä
    expect(c(J, A, 'en')).not.toContain('data-tr-miksi');            // en: teksti puuttuu tarkoituksella
    expect(TR.tmTreeniNaytto(J, A)).not.toHaveProperty('cue'); expect(JSON.stringify(TR.tmTreeniNaytto(J, A))).not.toContain('hyökkäys');
  });
  it('otsikkorivillä vain minuutit (ei välineitä); ei minuutteja → ei riviä', () => {
    const o = TR.tmTrOhjeHTML({ st: { h: TR.tmTreeniNaytto(H) }, fn: {} }); expect(o).toContain('15 min'); expect(o).not.toMatch(/pallo ja seinä/);
    expect(TR.tmTrOhjeHTML({ st: { h: TR.tmTreeniNaytto(Object.assign({}, H, { kesto: null })) }, fn: {} })).not.toMatch(/\d+ min</);
  });
});

describe('C2 · tallennus heti napista', () => {
  it('kaksoisnapautus: yksi kirjaus; toinen kutsu → kesken', async () => {
    const S = avattu(); let kirjauksia = 0; const d = { onJoKirjattu: async () => false, kirjaa: async () => { kirjauksia++; await viive(20); return true; } };
    const [a, b] = await Promise.all([TR.tmTrTee(S, d), TR.tmTrTee(S, d)]); expect([a.tila, b.tila].sort()).toEqual(['kesken', 'ok']); expect(kirjauksia).toBe(1); expect(S.tehty).toBe(true); expect(S.sivu).toBe('tehty');
    expect((await TR.tmTrTee(S, d)).tila).toBe('jo'); expect(kirjauksia).toBe(1);
  });
  it('verkkovirhe: ei tehty, sivu jää ohjeeseen, nappi taas käytössä, virhe palautuu näytettäväksi', async () => {
    const S = avattu(); const e = new Error('ei yhteyttä'); const r = await TR.tmTrTee(S, { onJoKirjattu: async () => false, kirjaa: async () => { throw e; } });
    expect(r.tila).toBe('virhe'); expect(r.virhe).toBe(e); expect(S.tehty).toBe(false); expect(S.sivu).toBe('ohje'); expect(S.tallentaa).toBe(false);
    expect((await TR.tmTrTee(S, { onJoKirjattu: async () => false, kirjaa: async () => false })).tila).toBe('virhe'); expect(S.tehty).toBe(false);
    expect((await TR.tmTrTee(S, { onJoKirjattu: async () => false, kirjaa: async () => true })).tila).toBe('ok'); expect(S.tehty).toBe(true);
  });
  it('päiväkirjauksen luku epäonnistuu → kirjataan silti; löytyy jo → ei uutta kirjausta', async () => {
    let k = 0; const S = avattu(); expect((await TR.tmTrTee(S, { onJoKirjattu: async () => { throw new Error('x'); }, kirjaa: async () => { k++; return true; } })).tila).toBe('ok'); expect(k).toBe(1);
    const S2 = avattu(); expect((await TR.tmTrTee(S2, { onJoKirjattu: async () => true, kirjaa: async () => { k++; return true; } })).tila).toBe('jo'); expect(k).toBe(1); expect(S2.tehty).toBe(true);
  });
  it('sivu suljettu kesken tallennuksen: treeni säilyy kirjattuna, Tehty-sivu ei aukea itsestään', async () => {
    const S = avattu(); const p = TR.tmTrTee(S, { onJoKirjattu: async () => false, kirjaa: async () => { await viive(10); return true; } }); S.sivu = null; const r = await p;
    expect(r.tila).toBe('ok'); expect(S.tehty).toBe(true); expect(S.sivu).toBeNull();
  });
  it('päivä vaihtuu sivun ollessa auki: kirjaus menee avattuun päivään; sivun sulkemisen jälkeen tila nollataan uudelle päivälle', async () => {
    const S = avattu(); let pvm = null; await TR.tmTrTee(S, { onJoKirjattu: async (p) => { pvm = p; return false; }, kirjaa: async (p, nimi) => { expect(p).toBe('2026-12-28'); expect(nimi).toBe(H.nimi); return true; } }); expect(pvm).toBe('2026-12-28');
    expect(TR.tmTrPaiva(S, '2026-12-29')).toBe(false);   // sivu auki → ei nollata
    S.sivu = null; expect(TR.tmTrPaiva(S, '2026-12-29')).toBe(true); expect(S.tehty).toBe(false); expect(S.paiva).toBe('2026-12-29');
  });
  it('treeni jo tehty tänään: luettu kirjaus asettaa tehty + aiemmat valinnat; avaus menee Tehty-sivulle', () => {
    const S = TR.tmTrUusi('2026-12-28'); expect(TR.tmTrLueKirjaus(S, { tehty_D: true, fiilinki: 4, rpe: 5 })).toBe(true); expect([S.tehty, S.fiilis, S.raskaus]).toEqual([true, 4, 5]);
    expect(TR.tmTrLueKirjaus(S, { tehty_D: true, fiilinki: 4, rpe: 5 })).toBe(false); expect(TR.tmTrAvaa(S, H, '2026-12-28')).toBe('tehty');
    const T2 = TR.tmTrUusi('2026-12-28'); expect(TR.tmTrLueKirjaus(T2, { tehty_T: true, fiilinki: 4 })).toBe(false); expect(T2.tehty).toBe(false);   // pelkkä pallo ei ole päivän treeni
  });
});

describe('C2 · fiilis ja raskaus täydentävät samaa kirjausta', () => {
  it('ei pakollisia; ei ennen tehtyä; arvot ennallaan; valinta merkitään vasta onnistuneen tallennuksen jälkeen; virhe ei merkitse', async () => {
    const S = avattu(), kirj = []; const d = { kirjaaArvo: async (k, v, p) => { kirj.push([k, v, p]); return true; } };
    expect((await TR.tmTrArvo(S, 'fiilis', 4, d)).tila).toBe('ei_tehty'); S.tehty = true; S.sivu = 'tehty';
    expect((await TR.tmTrArvo(S, 'fiilis', 4, d)).tila).toBe('ok'); expect((await TR.tmTrArvo(S, 'raskaus', 8, d)).tila).toBe('ok'); expect((await TR.tmTrArvo(S, 'fiilis', 4, d)).tila).toBe('sama');
    expect(kirj).toEqual([['fiilinki', 4, '2026-12-28'], ['rpe', 8, '2026-12-28']]);
    expect((await TR.tmTrArvo(S, 'fiilis', 5, { kirjaaArvo: async () => false })).tila).toBe('virhe'); expect(S.fiilis).toBe(4); expect((await TR.tmTrArvo(S, 'raskaus', 2, { kirjaaArvo: async () => { throw new Error('x'); } })).tila).toBe('virhe'); expect(S.raskaus).toBe(8);
  });
  it('tallennetut arvot: fiilis 1,2,4,5 · leikkijä 1,3,5 · raskaus 2,5,8', () => {
    expect(TR.FIILIT.map((x) => x[0])).toEqual([1, 2, 4, 5]); expect(TR.FIILIT_LEIKKIJA.map((x) => x[0])).toEqual([1, 3, 5]); expect(TR.RASKAUDET.map((x) => x[0])).toEqual([2, 5, 8]);
    const S = avattu(); S.tehty = true; const h = (leik) => TR.tmTrTehtyHTML({ st: S, leikkija: leik, fn: { fiilis: 'f', raskaus: 'r', valmis: 'v' } });
    expect((h(false).match(/data-tr-arvo/g) || []).length).toBe(7); expect((h(true).match(/data-tr-arvo/g) || []).length).toBe(6);
  });
});

describe('C2 · näkymät: yksi täytetty nappi, tilat', () => {
  const ctx = (S) => ({ st: S, fn: { avaa: 'a', takaisin: 'b', tein: 'c', fiilis: 'd', raskaus: 'e', valmis: 'f' } });
  it('kortti: Aloita ennen, "Treeni tehty" jälkeen (ei Aloita-nappia); ei kuvausta → ei korttia', () => {
    const S = TR.tmTrUusi('x'); expect(TR.tmTrKorttiHTML(Object.assign(ctx(S), { h: H }))).toContain('data-tr-aloita'); S.tehty = true; const k = TR.tmTrKorttiHTML(Object.assign(ctx(S), { h: H })); expect(k).not.toContain('data-tr-aloita'); expect(k).toContain('Treeni tehty');
    expect(TR.tmTrKorttiHTML(Object.assign(ctx(S), { h: null }))).toBe('');
  });
  it('ohjesivulla yksi nappi ("Tein treenin"), tallennuksen aikana pois käytöstä', () => {
    const S = avattu(); const o = TR.tmTrOhjeHTML(ctx(S)); expect((o.match(/data-tr-tein/g) || []).length).toBe(1); expect(o).not.toContain('disabled'); S.tallentaa = true; expect(TR.tmTrOhjeHTML(ctx(S))).toContain('disabled');
  });
  it('ei tekstiä alle 12,5 px', () => { const S = avattu(); S.tehty = true; for (const h of [TR.tmTrOhjeHTML(ctx(S)), TR.tmTrTehtyHTML(ctx(S)), TR.tmTrKorttiHTML(Object.assign(ctx(S), { h: H }))]) for (const m of h.matchAll(/font-size:(\d+(?:\.\d+)?)px/g)) expect(+m[1]).toBeGreaterThanOrEqual(12.5); });
});

describe('C2 · kytkentä: lippu pois = vanha sivu ennallaan', () => {
  it('rA1() ei tunne uutta: ei C2-tunnisteita; uusi sivu vain Kenttä-haarassa; rTreeniSivu/avaus vartioitu lipulla', () => {
    const rA1 = pura('function rA1()'); expect(rA1).not.toMatch(/TM_TREENI_SIVU|_p7Tr|rTreeniSivu/); expect(rA1).toContain("_kirjaaHarjoite('D')");
    const draw = pura('function draw()'); expect(draw).toContain("_p7KenttaKaytossa()) ? (_trs ? rTreeniSivu() : rA1Kentta()) : rA1()");
    expect((pura('function _p7TrL()').match(/_p7KenttaKaytossa\(\)/g) || []).length).toBeGreaterThanOrEqual(2); expect(pura('function _p7TrSivu()')).toContain('TM_TREENI_SIVU'); expect(pura('function _p7TrLataa()')).toContain('TM_TREENI_SIVU');   // sivu ja luku: lipun ehto kulkee tmTrLiima:n env.kaytossa/lataaSaa:n kautta
  });
  it('vanha kirjausreitti ennallaan oletuksilla; eiNollaa vain pallo-rivillä', () => {
    expect(pura('async function _kirjaaHarjoite(')).toContain('eiNollaa: !!(valinnat && valinnat.eiNollaa)');
    expect(lue('lib/tm_tanaan_c3.js').match(/_kirjaaHarjoite\('T',\{eiNollaa:true\}\)/g).length).toBe(1);   // C3: pallo-rivi siirtyi linkkiriviin (lib)
  });
});

describe('C2 · tekstit: PM:n erät 116 + 118 merkki merkiltä (fi + sv); en Codelta', () => {
  it('jokainen rivi: fi + sv = palautus; en olemassa', () => {
    const e = (n) => JSON.parse(lue('docs/i18n/sv_kaannoserae_' + n + '_palautus.json')).osiot.tekstit.rivit;
    const P = { '116': e('116'), '118': e('118') }; expect(V.RIVIT.length).toBe(14);
    for (const [era, k] of V.RIVIT) { const a = V.avain(k); expect(L.fi.pelaaja[a], a).toBe(P[era][k].fi); expect(L.sv.pelaaja[a], a).toBe(P[era][k].sv); expect(L.en.pelaaja[a], a).toBeTruthy(); expect(TR.OLETUS[a], a).toBe(P[era][k].fi); }
  });
  it('vienti idempotentti', () => { const t = V.vie({ kirjoita: false }); expect(t.virheet).toEqual([]); expect(t.lisatty).toBe(0); expect(t.ohitettu.length).toBe(14); });
});

/* PR #1417: pelaajan vaihto (uloskirjaus tai toinen pelaaja samalla puhelimella). Tila kuuluu yhdelle pelaajalle; kesken oleva tallennus/luku ei saa päätyä uudelle pelaajalle. */
describe('C2 · tmTrLiima — pelaajan vaihto', () => {
  const A = { id: 'a1', seuraId: 's' }, B = { id: 'b1', seuraId: 's' };
  const odota = () => { let ok; const p = new Promise((r) => { ok = r; }); return { p, ok }; };
  function luo(o = {}) {
    const win = { _p7Tr: null, _p7TrH: { nimi: 'Treeni', ohje: 'Yksi. Kaksi.', kesto: '10 min' }, addEventListener() {} }, ymp = { pelaaja: A, piirrot: 0, kirjaukset: [], arvot: [], virheet: [], jo: 0, ok: 0 };
    const env = Object.assign({ win, hist: { pushState() {}, back() {} }, doc: { querySelector: () => null }, paiva: () => '2026-12-28', pelaaja: () => ymp.pelaaja, kaytossa: () => true, lataaSaa: () => true, aihe: () => null,
      ctx: () => ({}), yla: () => '', piirra: () => { ymp.piirrot++; }, onJoKirjattu: async () => false, kirjaaTehty: async (pvm, nimi) => { ymp.kirjaukset.push([ymp.pelaaja.id, pvm, nimi]); return true; },
      kirjaaArvo: async (k, v) => { ymp.arvot.push([ymp.pelaaja.id, k, v]); return true; }, lueKirjaus: async () => null, virhe: (a) => ymp.virheet.push(a), jo: () => { ymp.jo++; }, onnistui: () => { ymp.ok++; }, varoita() {} }, o);
    return { win, ymp, L: TR.tmTrLiima(env) };
  }
  const vaihda = (win, ymp, uusi, nollaa) => { ymp.pelaaja = uusi; if (nollaa) { win._p7Tr = null; win._p7TrH = null; } };
  it('A tekee treenin → uloskirjaus (nollaus) → B samana päivänä: ei "tehty", sivu kiinni, B:n kirjaus menee B:lle', async () => {
    const { win, ymp, L } = luo(); L.S(); L.avaa(); await L.tein(); expect(win._p7Tr.tehty).toBe(true); expect(ymp.kirjaukset).toEqual([['a1', '2026-12-28', 'Treeni']]);
    vaihda(win, ymp, B, true); win._p7TrH = { nimi: 'Treeni', ohje: 'Yksi. Kaksi.', kesto: '10 min' };
    const S = L.S(); expect(S.tehty).toBe(false); expect(S.sivu).toBeNull(); expect(S.ladattu).toBeNull(); expect(S.pid).toBe('s/b1');
    L.avaa(); expect(win._p7Tr.sivu).toBe('ohje'); await L.tein(); expect(ymp.kirjaukset[1]).toEqual(['b1', '2026-12-28', 'Treeni']);
  });
  it('sama, mutta nollaus jää tekemättä (pelaajaa vaihdetaan): S.pid erottaa pelaajat, A:n "tehty" ja "ladattu" eivät periydy', async () => {
    const { win, ymp, L } = luo(); L.S(); L.avaa(); await L.tein(); win._p7Tr.ladattu = '2026-12-28'; vaihda(win, ymp, B, false);
    expect(L.sivu()).toBeNull(); const S = L.S(); expect(S.tehty).toBe(false); expect(S.ladattu).toBeNull(); expect(S.pid).toBe('s/b1');
  });
  it('tallennus kesken vaihdon aikana: kirjausta ei tehdä uudelle pelaajalle, ei virhetoastia, B:n tila puhdas', async () => {
    const jo = odota(), { win, ymp, L } = luo({ onJoKirjattu: () => jo.p }); L.S(); L.avaa(); const p = L.tein();
    vaihda(win, ymp, B, true); jo.ok(false); await p;
    expect(ymp.kirjaukset).toEqual([]); expect(ymp.virheet).toEqual([]); expect(ymp.ok + ymp.jo).toBe(0); const S = L.S(); expect(S.tehty).toBe(false); expect(S.tallentaa).toBe(false);
  });
  it('kirjaus ehti alkaa, sitten pelaaja vaihtuu: tulos ei piirry eikä toastaa B:lle (virhe ei vuoda)', async () => {
    const k = odota(), { win, ymp, L } = luo({ kirjaaTehty: () => k.p }); L.S(); L.avaa(); const p = L.tein(); await Promise.resolve(); await Promise.resolve();
    const piirrot = ymp.piirrot; vaihda(win, ymp, B, true); k.ok(false); await p;
    expect(ymp.virheet).toEqual([]); expect(ymp.piirrot).toBe(piirrot); expect(L.S().tehty).toBe(false);
  });
  it('päivän luku kesken vaihdon aikana: A:n "tehty" ei päädy B:lle', async () => {
    const l = odota(), { win, ymp, L } = luo({ lueKirjaus: () => l.p }); L.S(); const p = L.lataa();
    vaihda(win, ymp, B, true); l.ok({ tehty_D: true, fiilinki: 4, rpe: 5 }); await p;
    const S = L.S(); expect(S.tehty).toBe(false); expect(S.fiilis).toBeNull(); expect(S.raskaus).toBeNull(); expect(ymp.piirrot).toBe(0);
  });
  it('B:n oma luku toimii A:n jälkeen (ladattu-merkintä ei estä): B:n kirjaus luetaan', async () => {
    const { win, ymp, L } = luo({ lueKirjaus: async () => ({ tehty_D: true, fiilinki: 2 }) }); L.S(); win._p7Tr.ladattu = '2026-12-28'; vaihda(win, ymp, B, true);
    await L.lataa(); expect(L.S().tehty).toBe(true); expect(L.S().fiilis).toBe(2);
  });
  it('fiilis kesken vaihdon aikana: arvoa ei kirjoiteta B:lle eikä toastata', async () => {
    const t = odota(), { win, ymp, L } = luo({ kirjaaArvo: () => t.p }); L.S(); win._p7Tr.tehty = true; win._p7Tr.sivu = 'tehty'; const p = L.arvo('fiilis', 4);
    vaihda(win, ymp, B, true); t.ok(false); await p; expect(ymp.virheet).toEqual([]); expect(L.S().fiilis).toBeNull();
    const { win: w2, ymp: y2, L: L2 } = luo(); L2.S(); w2._p7Tr.tehty = true; const q = L2.arvo('raskaus', 5); vaihda(w2, y2, B, true); await q; expect(y2.arvot).toEqual([['a1', 'rpe', 5]]);   // kirjoitus alkoi A:lle ennen vaihtoa
  });
  it('toinen laite / ei vaihtoa: oma tila säilyy (sama pelaaja, sivu auki) — S() ei nollaa', () => {
    const { win, L } = luo(); const S = L.S(); L.avaa(); expect(L.S()).toBe(S); expect(win._p7Tr.sivu).toBe('ohje');
  });
});
