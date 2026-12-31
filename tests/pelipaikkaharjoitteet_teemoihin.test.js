/**
 * Pelipaikkaharjoitteet oikeisiin teemoihin (PM 31.12.2026, kaista: Tero).
 * Excelin teemanumerointi (P1–P8) oli vanhempi kuin OMA_VERSIO:n → harjoite liitettiin väärään teemaan tai ei mihinkään.
 * Korjaus: siirtotaulukko parseriin (docs/data/parse_oma_versio.py, EXCEL_SIIRTO) + sv-avaimet samalla taulukolla.
 * Uutta sisältöä ei kirjoiteta: vain paikka muuttuu.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, mkdtempSync } from 'fs';
import { execFileSync } from 'child_process';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const juuri = join(dirname(fileURLToPath(import.meta.url)), '..');
const T = require('../lib/tm_teknistaktiset.js');
const { TM_TT_SV } = require('../lib/tm_teknistaktiset_sv.js');
const lueJson = (f) => JSON.parse(readFileSync(join(juuri, f), 'utf8'));

const TEEMAT = [];
for (const p of Object.keys(T.TM_TT_FUNDAMENTIT)) for (const t of T.TM_TT_FUNDAMENTIT[p]) TEEMAT.push(t.koodi);

// Teema → odotetut harjoitteiden teema-tekstit (Excelin Kehityskohde) järjestyksessä. Ensimmäinen näkyy pelaajalle.
const SIIRTO = {
  'MV-P1': ['Puolustustasapaino (syvyyssijainti)', 'Selustan puolustaminen (sweeper)'],
  'MV-P2': ['Pelin ohjaaminen'],
  'MV-P3': ['Maalinteon estäminen'],
  'MV-P4': ['Keskitysten hallinta'],
  'MV-P5': ['Jatkotilanteiden ennakointi'],
  'LP-P5': ['Keskityksen puolustaminen', 'Vaara-alueet', 'Rangaistusalueen vapauttaminen'],
  'LP-P6': ['Ennakointi'],
  'T-P5': ['Keskityksen puolustaminen', 'Vaara-alueet', 'Boksin vapauttaminen'],
  'T-P6': ['Ennakointi'],
  'KK-P5': ['Rangaistusalueen vapauttaminen & keskitykset', 'Puolustaminen vaara-alueilla'],
  'KK-P6': ['Ennakointi & tilanteenvaihto'],
  'KY-P1': ['Puolustustasapaino', 'Puolustettavan tunnistaminen'],
  'KY-P2': ['Tilan puolustaminen'],
  'KY-P3': ['Pallollisen puolustaminen & vastaprässi'],
  'KY-P4': ['Vastahyökkäyksiin valmistautuminen'],
  'KY-P5': ['Jatkotilanteiden ennakointi'],
  'LA-P4': ['Pallollisen puolustaminen & vastaprässi', 'Jatkotilanteiden ennakointi (puolustus)'],
  'LA-H4': ['Edun hyödyntäminen (1v1)'],
  'LA-H5': ['Laitapallot ja keskitykset'],
  'LA-H6': ['Hyökkääminen rangaistusalueella', 'Jatkotilanteet'],
  'KH-P4': ['Pallollisen puolustaminen & vastaprässi', 'Jatkotilanteiden ennakointi (puolustus)'],
  'KH-H4': ['Laitapallot ja keskitykset', 'Hyökkääminen rangaistusalueella'],
  'KH-H5': ['Edun hyödyntäminen', 'Jatkotilanteet'],
};

describe('1 · jokaisella pelipaikkateemalla on harjoite, ei teematonta avainta', () => {
  it('79 teemaa', () => { expect(TEEMAT.length).toBe(79); });
  it('jokaisella teemalla vähintään yksi harjoite', () => {
    const puuttuu = TEEMAT.filter((k) => !T.tmTtHarjoitteet(k).length);
    expect(puuttuu).toEqual([]);
  });
  it('TM_TT_HARJOITTEET:ssa ei ole avainta ilman teemaa (Y-konseptit pois lukien)', () => {
    const vieraat = Object.keys(T.TM_TT_HARJOITTEET).filter((k) => !/^Y-/.test(k) && !TEEMAT.includes(k));
    expect(vieraat).toEqual([]);
  });
});

describe('2 · siirtotaulukon 23 teemaa oikeassa järjestyksessä; loput 56 ennallaan', () => {
  it('23 teemaa taulukossa', () => { expect(Object.keys(SIIRTO).length).toBe(23); });
  for (const [teema, odotus] of Object.entries(SIIRTO)) {
    it(teema + ': ' + odotus.length + ' harjoitetta, teemat järjestyksessä', () => {
      expect(T.tmTtHarjoitteet(teema).map((h) => h.teema)).toEqual(odotus);
    });
  }
  it('loput 56 teemaa: yksi harjoite, joka on Excelin samakoodinen rivi (ennallaan)', () => {
    const loput = TEEMAT.filter((k) => !SIIRTO[k]);
    expect(loput.length).toBe(56);
    for (const k of loput) expect(T.tmTtHarjoitteet(k).length, k).toBe(1);
  });
});

// Parseri lukee Excelin openpyxl:llä; ilman sitä se vain varoittaa eikä liitä harjoitteita (CI-ajossa kirjastoa ei ole).
let OPENPYXL = true;
try { execFileSync('python3', ['-I', '-c', 'import openpyxl'], { stdio: 'pipe' }); } catch (e) { OPENPYXL = false; }

describe.skipIf(!OPENPYXL)('3 · parseri pysähtyy väärään odotettuun teemaan eikä kirjoita tiedostoa', () => {
  const aja = (koodi) => {
    const tmp = join(mkdtempSync(join(tmpdir(), 'ttp-')), 'ulos.js');
    let virhe = null;
    try {
      execFileSync('python3', ['-I', '-c', koodi.replace('__OUT__', JSON.stringify(tmp))], { cwd: join(juuri, 'docs', 'data'), stdio: 'pipe', env: Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' }) });
    } catch (e) { virhe = String(e.stderr || e.message); }
    return { virhe, kirjoitettu: existsSync(tmp) };
  };
  const PRE = 'import sys; sys.path.insert(0, "."); sys.argv=["x"]; import parse_oma_versio as P; P.OUT = __OUT__; ';
  it('väärä odotettu teema → virhe, ei tiedostoa', () => {
    const r = aja(PRE + 'P.EXCEL_SIIRTO["T-P5"][0] = ("T-P6", "Jokin muu teema"); P.main()');
    expect(r.virhe).toMatch(/VIRHE: Excel-rivin T-P6 teema/);
    expect(r.kirjoitettu).toBe(false);
  });
  it('olematon kohdeteema → virhe, ei tiedostoa', () => {
    const r = aja(PRE + 'P.EXCEL_SIIRTO["T-P99"] = [("T-P5", "Boksin vapauttaminen")]; P.main()');
    expect(r.virhe).toMatch(/kohdeteemaa T-P99/);
    expect(r.kirjoitettu).toBe(false);
  });
  it('teema ilman harjoitetta → virhe, ei tiedostoa', () => {
    const r = aja(PRE + 'del P.EXCEL_SIIRTO["MV-P5"]; P.EXCEL_POISTETTU["MV-P6"] = "MV-P6"; P.main()');
    expect(r.virhe).toBeTruthy();
    expect(r.kirjoitettu).toBe(false);
  });
  it('taulukon puuttuessa oleva Excel-rivi ei jää teemattomaksi → virhe', () => {
    const r = aja(PRE + 'del P.EXCEL_SIIRTO["T-P6"]; P.main()');
    expect(r.virhe).toMatch(/VIRHE/);
    expect(r.kirjoitettu).toBe(false);
  });
  it('oikea taulukko → tiedosto kirjoitetaan ja on sama kuin lib/tm_teknistaktiset.js', () => {
    const tmp = join(mkdtempSync(join(tmpdir(), 'ttp-')), 'ulos.js');
    execFileSync('python3', ['-I', '-c', PRE.replace('__OUT__', JSON.stringify(tmp)) + 'P.main()'], { cwd: join(juuri, 'docs', 'data'), stdio: 'pipe', env: Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' }) });
    expect(readFileSync(tmp, 'utf8')).toBe(readFileSync(join(juuri, 'lib', 'tm_teknistaktiset.js'), 'utf8'));
  });
});

describe('4 · ruotsi: sama avain kuin suomi, arvot ennallaan', () => {
  const P = require('../scripts/i18n_curriculum.cjs');
  const FI = P.irrota().avaimet;
  const harjAvaimet = Object.keys(FI).filter((k) => k.startsWith('harjoite.'));
  it('jokaisella harjoitteen tekstillä on sv samalla avaimella (lib-sidecar, MASTER, fi-lähde)', () => {
    expect(harjAvaimet.length).toBeGreaterThan(200);
    expect(harjAvaimet.filter((k) => !(k in TM_TT_SV))).toEqual([]);
    const M = lueJson('docs/i18n/curriculum_kaannettava.sv.MASTER.json');
    expect(harjAvaimet.filter((k) => !(k in M))).toEqual([]);
    const F = lueJson('docs/i18n/curriculum_kaannettava.sv.json');
    expect(harjAvaimet.filter((k) => !(k in F))).toEqual([]);
  });
  it('ei vanhoja avaimia: sv-avaimet = suomen avaimet (harjoite.*)', () => {
    const svH = (o) => Object.keys(o).filter((k) => k.startsWith('harjoite.')).sort();
    const odotus = harjAvaimet.slice().sort();
    expect(svH(TM_TT_SV)).toEqual(odotus);
    expect(svH(lueJson('docs/i18n/curriculum_kaannettava.sv.MASTER.json'))).toEqual(odotus);
    expect(svH(lueJson('docs/i18n/curriculum_kaannettava.sv.json'))).toEqual(odotus);
  });
  it('LA-H4:n sv-teema on "Edun hyödyntäminen (1v1)" ruotsiksi, ei laitapalloja', () => {
    expect(TM_TT_SV['harjoite.LA-H4.0.teema']).toBe(TM_TT_SV['harjoite.LA-H4.0.teema'] && 'Utnyttja övertag (1v1)');
    expect(TM_TT_SV['harjoite.LA-H5.0.teema']).not.toBe(TM_TT_SV['harjoite.LA-H4.0.teema']);
  });
  it('arvojen joukko ennallaan origin/mainiin verrattuna, pois lukien KK-P6 (kolme avainta)', () => {
    let vanha = null;
    try {
      vanha = JSON.parse(execFileSync('git', ['show', 'origin/main:docs/i18n/curriculum_kaannettava.sv.MASTER.json'], { cwd: juuri, stdio: 'pipe', maxBuffer: 1 << 26 }).toString());
    } catch (e) { return; }                       // matala klooni / ei originia → ohitetaan
    if (!('harjoite.KK-P6.0.teema' in vanha)) return;   // main on jo migroitu → vertailu ei enää ajankohtainen
    const arvot = (o, pois) => Object.keys(o).filter((k) => k.startsWith('harjoite.') && !(pois && k.startsWith('harjoite.KK-P6.'))).map((k) => o[k]).sort();
    const uusi = lueJson('docs/i18n/curriculum_kaannettava.sv.MASTER.json');
    expect(arvot(uusi)).toEqual(arvot(vanha, true));
    expect(Object.keys(vanha).filter((k) => k.startsWith('harjoite.KK-P6.')).length).toBe(3);
    // KK-P6 oli KK-P5:n kaksoiskappale → sen arvot löytyvät yhä KK-P5:stä
    expect(uusi['harjoite.KK-P5.0.teema']).toBe(vanha['harjoite.KK-P6.0.teema']);
  });
});

describe('5 · tmTtPelaaja koe ja ruotsinkielinen nimi', () => {
  it('tmTtPelaaja("la_h4").koe = "Edun hyödyntäminen (1v1)"', () => {
    expect(T.tmTtPelaaja('la_h4').koe).toBe('Edun hyödyntäminen (1v1)');
  });
  it('Pelaaja_v7 _p7KonseptiLokalisoi hakee pelipaikkateeman nimen .0-avaimella (sv)', () => {
    const html = readFileSync(join(juuri, 'TalentMaster_Pelaaja_v7.html'), 'utf8');
    const m = html.match(/function _p7KonseptiLokalisoi[\s\S]*?\n}\n/);
    expect(m && m[0]).toMatch(/'harjoite\.' \+ koodi \+ '\.0'/);
    // ajetaan oikeaa funktiota: sv-kieli, sidecar-haku
    const vm = require('vm');
    const apu = html.match(/function _p7KonseptipeliNimi[\s\S]*?\n}\n/)[0];
    const ctx = { _p7Kieli: () => 'sv', _p7TtSv: (a, f) => TM_TT_SV[a + '.' + f] || '' };
    vm.createContext(ctx);
    vm.runInContext(apu + m[0], ctx);
    const k = ctx._p7KonseptiLokalisoi('la_h4', T.tmTtPelaaja('la_h4'));
    expect(k.koe).toBe(TM_TT_SV['harjoite.LA-H4.0.teema']);
    expect(k.koe).not.toBe('Edun hyödyntäminen (1v1)');
    expect(k.koe).toMatch(/övertag/i);
  });
});

describe('D · kaksi kirjoitusvirhettä lähteissä', () => {
  const md = (f) => readFileSync(join(juuri, 'docs', 'data', f), 'utf8');
  it('Laituri: pelitilanteen jälkeen', () => {
    expect(md('OMA_VERSIO_Laituri.md')).toContain('alkaa jokaisen pelitilanteen jälkeen uudelleen');
    expect(md('OMA_VERSIO_Laituri.md')).not.toContain('jokaisen peliasennon jälkeen');
  });
  it('Yksilövaihe: mene ohi omasta vauhdistasi', () => {
    expect(md('OMA_VERSIO_Yksilovaihe_ja_silta.md')).toContain('älä mene ohi omasta vauhdistasi');
    expect(md('OMA_VERSIO_Yksilovaihe_ja_silta.md')).not.toContain('älä ohi omasta vauhdistasi');
  });
  it('käännösmuisto: uudet suomenkieliset avaimet, sv-arvot ennallaan', () => {
    const m = lueJson('docs/LIB_SV_KAANNOSMUISTI.json');
    const a1 = 'Palauta hyökkäysleveys ensimmäisen toiminnon jälkeen: leveys ei ole pysyvä paikka, vaan jatkuva tehtävä, joka alkaa jokaisen pelitilanteen jälkeen uudelleen';
    const a2 = 'Lähesty nopeasti, pysähdy ajoissa (~1 m): pienennä vastustajan aika ja tila – älä mene ohi omasta vauhdistasi';
    expect(m[a1]).toMatch(/^Återställ anfallsbredden/);
    expect(m[a2]).toBe('Närma dig snabbt, stanna i tid (~1 m): minska motståndarens tid och yta – spring inte förbi i egen fart');
    expect(Object.keys(m).filter((k) => /jokaisen peliasennon jälkeen uudelleen|älä ohi omasta vauhdistasi/.test(k))).toEqual([]);
  });
  it('lib ja fi-lähde päivittyneet', () => {
    expect(readFileSync(join(juuri, 'lib', 'tm_teknistaktiset.js'), 'utf8')).not.toMatch(/peliasennon jälkeen uudelleen|älä ohi omasta vauhdistasi/);
    expect(JSON.stringify(lueJson('docs/i18n/curriculum_kaannettava.sv.json'))).not.toMatch(/peliasennon jälkeen uudelleen|älä ohi omasta vauhdistasi/);
  });
});
