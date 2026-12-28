/* VARTIJA: pelaajakohtaiset window._p7*-kentät nollataan uloskirjautuessa (lib/tm_p7_nakyma.js IKKUNA_OLETUKSET → nollaaIkkuna).
   Syy (PR #1417): window._p7Tr ja _p7TrH puuttuivat listalta → seuraava pelaaja samalla puhelimella peri edellisen "Treeni tehty" -tilan.
   Tarkistus johdetaan lähteistä: Pelaaja_v7.html:n ja sen lataamien libien kaikki `window._p7X = <arvo>` -asetukset, jotka eivät ole tapahtumakäsittelijöitä (funktio tai funktioviittaus),
   ovat tilaa → täytyy olla IKKUNA_KENTAT-listalla. Uusi pelaajakohtainen kenttä ilman nollausta kaataa tämän testin. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const lue = (f) => readFileSync(join(JUURI, f), 'utf8');
const NAKYMA = require('../lib/tm_p7_nakyma.js');
const POIS_KOMMENTIT = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
const HTML = lue('TalentMaster_Pelaaja_v7.html');
const LIBIT = [...HTML.matchAll(/<script[^>]+src="(lib\/[^"?]+\.js)/g)].map((m) => m[1]);
/* → tila-asetukset: nimi → ensimmäinen asetus (kentät, joita ei nollata, jos eivät ole listalla). Käsittelijä = funktio, nuoli tai funktioviittaus (`window._p7X = _p7X;`). */
function tilaKentat(src) {
  const ulos = new Set(), re = /\b(?:window|win|W)\.(_p7[A-Za-z0-9_]*)\s*=(?!=)\s*([^;\n]*)/g; let m;
  const s = POIS_KOMMENTIT(src);
  while ((m = re.exec(s))) {
    const rhs = m[2].trim();
    const kasittelija = /^(async\s+)?function\b/.test(rhs) || /^(async\s*)?(\([^)]*\)|\w+)\s*=>/.test(rhs) || /^_?[A-Za-z]\w*\s*(,|$)/.test(rhs) && !/^(null|undefined|true|false)\b/.test(rhs) && !/\|\|/.test(rhs);
    if (!kasittelija) ulos.add(m[1]);
  }
  return [...ulos];
}
const puuttuvat = (src, listalla) => tilaKentat(src).filter((k) => !listalla.includes(k));

describe('window._p7*-tilakentät nollataan uloskirjautuessa', () => {
  const LISTA = NAKYMA.IKKUNA_KENTAT;
  it('vartija löytää sivun ja libien tilakentät (ei tyhjä; C2 mukana)', () => {
    const kaikki = new Set([...tilaKentat(HTML), ...LIBIT.flatMap((f) => tilaKentat(lue(f)))]);
    expect(LIBIT.length).toBeGreaterThan(10);
    for (const k of ['_p7Tr', '_p7TrH', '_p7Jv', '_p7Notif']) expect(kaikki.has(k), k).toBe(true);
  });
  it('jokainen sivun tilakenttä on IKKUNA_KENTAT-listalla', () => { expect(puuttuvat(HTML, LISTA)).toEqual([]); });
  for (const f of LIBIT) it(f + ': tilakentät ovat IKKUNA_KENTAT-listalla', () => { expect(puuttuvat(lue(f), LISTA), f).toEqual([]); });
  it('NEGATIIVINEN: uusi pelaajakohtainen window._p7-kenttä ilman nollausta kaataa vartijan; käsittelijät eivät', () => {
    expect(puuttuvat('window._p7Uusi = { a: 1 };', LISTA)).toEqual(['_p7Uusi']);
    expect(puuttuvat('(window._p7Uusi2 = window._p7Uusi2 || {}).D = 1;', LISTA)).toEqual(['_p7Uusi2']);
    expect(puuttuvat('window._p7Uusi3 = null;', LISTA)).toEqual(['_p7Uusi3']);
    expect(puuttuvat('window._p7UusiK = _p7UusiK; window._p7UusiN = () => 1; window._p7UusiF = function () {};', LISTA)).toEqual([]);
    expect(puuttuvat('window._p7Tr = 1; // window._p7Piilo = {}', LISTA)).toEqual([]);   // lista kattaa _p7Tr; kommentti ohitetaan
  });
  it('nollaaIkkuna palauttaa jokaisen listatun kentän oletukseen (myös _p7Tr, _p7TrH, _p7Jv, _p7HarjoiteNimi)', () => {
    const w = { _p7Tr: { tehty: true }, _p7TrH: { nimi: 'x' }, _p7Jv: { valittu: 'a' }, _p7HarjoiteNimi: { D: 'x' } };
    NAKYMA.nollaaIkkuna(w);
    expect(w._p7Tr).toBeNull(); expect(w._p7TrH).toBeNull(); expect(w._p7HarjoiteNimi).toBeNull(); expect(w._p7Jv).toEqual({ valittu: null, oma: '', teko: '', vaihda: false, tallentaa: false, arvio: null, lTeksti: '', loppuAlkoi: null });
  });
});
