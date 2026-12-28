/**
 * PR 1e-A — joukkueen tunnistetta EI johdeta nimestä.
 * Briiffin virheet (CODE_BRIEF_HARJOITEPANKKI…, PR 1e, "Korjattava ennen kuin yhtään nimeä vaihdetaan", A):
 *   1. Sibbo vaihdon jälkeen: sibbovargarna_p10 saa nimen "Sibbo-Vargarna P11" → nimestä johdettu tunniste sibbovargarna_p11
 *      on TOISEN joukkueen tunniste → tiedot menisivät väärälle joukkueelle.
 *   2. KPV jo nyt: "KPV P13" → kpv_p13, jota ei ole; joukkueen id on kpv_u13.
 * Sääntö: tunniste = joukkuedokumentin id (jäsenyys joukkueet[]:stä, nimi vain docista haettuna). Ei osumaa → null, ei slugia.
 * Fixturet ovat keksittyjä (repo on julkinen). Roolit: valmentaja ja valmennuspäällikkö (vp).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import vm from 'vm';
const require = createRequire(import.meta.url);
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const lue = (p) => readFileSync(join(JUURI, p), 'utf8');
const MA = lue('TalentMaster_Master_v16.html');
const J = require('../lib/tm_joukkue.js');
const AJ = require('../lib/tm_aloita_jakso.js');
const AJ_F = require('../functions/tm_aloita_jakso.js');
function pura(src, t) { const i = src.indexOf(t); expect(i, t).toBeGreaterThan(-1); let d = 0; for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && !--d) return src.slice(i, k + 1); } throw new Error('sulkeet'); }

// Sibbo-tilanne vaihdon jälkeen (oikea rakenne, keksityt nimet): vanhin ryhmä on jo siirretty ylös, nuorempi odottaa omaa vuoroaan.
const SIBBO = [{ id: 'sibbovargarna_p10', nimi: 'Sibbo-Vargarna P11' }, { id: 'sibbovargarna_p11', nimi: 'Sibbo-Vargarna P12' }];
const KPV = [{ id: 'kpv_u13', nimi: 'KPV P14' }, { id: 'kpv_t18', nimi: 'KPV T18' }];
const ROOLIT = ['valmentaja', 'vp'];

describe('lib/tm_joukkue.js — tmJoukkueId ja tmPelaajanJoukkueId', () => {
  it('Sibbo: nimi "Sibbo-Vargarna P11" → sibbovargarna_p10 (docin id), EI nimestä johdettu sibbovargarna_p11', () => {
    expect(J.tmJoukkueId('Sibbo-Vargarna P11', SIBBO)).toBe('sibbovargarna_p10');
    expect(J.tmJoukkueId('Sibbo-Vargarna P12', SIBBO)).toBe('sibbovargarna_p11');
  });
  it('KPV: "KPV P14" → kpv_u13; vanha nimi "KPV P13" ei osu mihinkään (null, ei kpv_p13)', () => {
    expect(J.tmJoukkueId('KPV P14', KPV)).toBe('kpv_u13');
    expect(J.tmJoukkueId('KPV P13', KPV)).toBeNull();
  });
  it('id annettuna osuu suoraan; tyhjä, tuntematon ja puuttuva docs-lista → null', () => {
    expect(J.tmJoukkueId('kpv_u13', KPV)).toBe('kpv_u13');
    expect(J.tmJoukkueId('', KPV)).toBeNull();
    expect(J.tmJoukkueId(null, KPV)).toBeNull();
    expect(J.tmJoukkueId('KPV P14', [])).toBeNull();
    expect(J.tmJoukkueId('KPV P14', undefined)).toBeNull();
  });
  it('pelaaja: jäsenyys joukkueet[]:stä, ei `joukkue`-nimestä (P10 → P11 -tilanne)', () => {
    const p = { joukkue: 'Sibbo-Vargarna P11', joukkueet: ['sibbovargarna_p10'] };
    expect(J.tmPelaajanJoukkueId(p, SIBBO)).toBe('sibbovargarna_p10');
  });
  it('pelaaja ilman joukkueet[]:ia: nimi ratkaistaan docia vasten; vanhentunut nimi → null', () => {
    expect(J.tmPelaajanJoukkueId({ joukkue: 'KPV P14' }, KPV)).toBe('kpv_u13');
    expect(J.tmPelaajanJoukkueId({ joukkue: 'KPV P13' }, KPV)).toBeNull();
    expect(J.tmPelaajanJoukkueId({}, KPV)).toBeNull();
    expect(J.tmPelaajanJoukkueId(null, KPV)).toBeNull();
  });
  it('functions-kopio on identtinen lib-version kanssa', () => {
    expect(lue('functions/tm_joukkue.js')).toBe(lue('lib/tm_joukkue.js'));
    expect(lue('functions/tm_aloita_jakso.js')).toBe(lue('lib/tm_aloita_jakso.js'));
  });
});

describe('tmAjJoukkueId (jakson aloitus, kt_jakso, kt_arviointi, Master, VP, Kehitystyöpöytä)', () => {
  [['lib', AJ], ['functions-kopio', AJ_F]].forEach(([nimi, M]) => {
    it(nimi + ': Sibbo-pelaaja → oman joukkueen id, ei toisen joukkueen tunnistetta', () => {
      expect(M.tmAjJoukkueId({ joukkue: 'Sibbo-Vargarna P11', joukkueet: ['sibbovargarna_p10'] }, SIBBO)).toBe('sibbovargarna_p10');
    });
    it(nimi + ': KPV-pelaaja jolla vanha nimi "KPV P13" ja joukkueet[] = [kpv_u13] → kpv_u13 (ei kpv_p13)', () => {
      expect(M.tmAjJoukkueId({ joukkue: 'KPV P13', joukkueet: ['kpv_u13'] }, KPV)).toBe('kpv_u13');
    });
    it(nimi + ': pelkkä vanhentunut nimi eikä docia → null (ei slugia kpv_p13)', () => {
      expect(M.tmAjJoukkueId({ joukkue: 'KPV P13' }, KPV)).toBeNull();
      expect(M.tmAjJoukkueId({ joukkue: 'KPV P13' }, [])).toBeNull();
    });
    it(nimi + ': merkkijono (nimi) ratkaistaan docia vasten', () => {
      expect(M.tmAjJoukkueId('KPV P14', KPV)).toBe('kpv_u13');
      expect(M.tmAjJoukkueId('KPV P13', KPV)).toBeNull();
    });
  });
});

describe('Master — tunnisteen ratkaisu nimestä (vm, oikea lähdekoodi)', () => {
  function ymp({ joukkue, docs, rooli }) {
    const sb = { _joukkue: joukkue, _mJoukkueDocs: docs, _rooli: rooli, _seuraId: 'kpv', tmJoukkueId: J.tmJoukkueId, tmPelaajanJoukkueId: J.tmPelaajanJoukkueId, tmEtsiJoukkueDoc: J.tmEtsiJoukkueDoc, window: { _kvkProfiilit: {}, TM_ALOITA_JAKSO: AJ }, console };
    vm.createContext(sb);
    vm.runInContext(['function _joukkueTunniste(', 'function _mKaavioJoukkueId(', 'function _kvkJid('].map((t) => pura(MA, t)).join('\n'), sb);
    return sb;
  }
  ROOLIT.forEach((rooli) => {
    describe('rooli ' + rooli, () => {
      it('_joukkueTunniste: "KPV P14" → kpv_u13 (harjoitusprioriteetti kirjoitus ja luku)', () => {
        expect(ymp({ joukkue: 'KPV P14', docs: KPV, rooli })._joukkueTunniste()).toBe('kpv_u13');
      });
      it('_joukkueTunniste: Sibbo P11 → sibbovargarna_p10, ei P11-tunnistetta', () => {
        expect(ymp({ joukkue: 'Sibbo-Vargarna P11', docs: SIBBO, rooli })._joukkueTunniste()).toBe('sibbovargarna_p10');
      });
      it('_joukkueTunniste: vanhentunut nimi "KPV P13" → null (kirjoitus estyy, ei kpv_p13-dokumenttia)', () => {
        expect(ymp({ joukkue: 'KPV P13', docs: KPV, rooli })._joukkueTunniste()).toBeNull();
      });
      it('_joukkueTunniste: docit ei ladattu → null, ei slugia', () => {
        expect(ymp({ joukkue: 'KPV U13', docs: [], rooli })._joukkueTunniste()).toBeNull();
        expect(ymp({ joukkue: null, docs: KPV, rooli })._joukkueTunniste()).toBeNull();
      });
      it('_mKaavioJoukkueId: nimi → docin id, ei osumaa → null', () => {
        const y = ymp({ joukkue: 'KPV P14', docs: KPV, rooli });
        expect(y._mKaavioJoukkueId('KPV P14')).toBe('kpv_u13');
        expect(y._mKaavioJoukkueId('KPV P13')).toBeNull();
      });
      it('_kvkJid (kevyt katselmus -profiili): pelaajan joukkueet[] ratkaisee, ei `joukkue`-nimen slug', () => {
        const y = ymp({ joukkue: 'KPV P14', docs: KPV, rooli });
        expect(y._kvkJid({ joukkue: 'KPV P13', joukkueet: ['kpv_u13'] })).toBe('kpv_u13');
        expect(y._kvkJid({ joukkue: 'KPV P13' })).toBeNull();
      });
    });
  });
});

describe('vartija: nimestä johdettua joukkuetunnistetta ei saa palata', () => {
  const SKANNATTAVAT = ['TalentMaster_Master_v16.html', 'TalentMaster_VP_v25.html', 'TalentMaster_Kehitystyopoyta.html', 'functions/index.js']
    .concat(readdirSync(join(JUURI, 'lib')).filter((f) => f.endsWith('.js')).map((f) => 'lib/' + f))
    .concat(readdirSync(join(JUURI, 'functions')).filter((f) => /^tm_.*\.js$/.test(f)).map((f) => 'functions/' + f))
    .concat(readdirSync(join(JUURI, 'seura')).filter((f) => f.endsWith('.js')).map((f) => 'seura/' + f));
  it('ei `.toLowerCase().replace(/\\s+/g, \'_\')` -slugia joukkueen nimestä (poikkeus: teemojen avaimet)', () => {
    const osumat = [];
    SKANNATTAVAT.forEach((f) => lue(f).split('\n').forEach((rivi, i) => {
      if (/toLowerCase\(\)\.replace\(\/\\s\+\/g, *'_'\)/.test(rivi) && !/teema/.test(rivi)) osumat.push(f + ':' + (i + 1));
    }));
    expect(osumat).toEqual([]);
  });
  it('Master pysyy katon alla (11 700 riviä)', () => { expect(MA.split('\n').length).toBeLessThanOrEqual(11700); });
  it('kaikki kutsujat antavat tmAjJoukkueId:lle pelaajan ja joukkuedocit', () => {
    const odotus = [['TalentMaster_Master_v16.html', /tmAjJoukkueId\(p, _mJoukkueDocs\)/], ['TalentMaster_VP_v25.html', /tmAjJoukkueId\(p, _vpJoukkueDocs\)/],
      ['lib/tm_kt_jakso.js', /tmAjJoukkueId\(p, env\.joukkueDocs\)/], ['lib/tm_kt_arviointi.js', /tmAjJoukkueId\(p, env\.joukkueDocs\)/]];
    odotus.forEach(([f, re]) => expect(re.test(lue(f)), f).toBe(true));
  });
});

describe('lib/tm_kt_sivu.js — tmKtSivuJoukkueAvaimet ei johda tunnistetta nimestä', () => {
  it('tuntematon arvo säilyy sellaisenaan (ei slugia, joka voisi osua toiseen joukkueeseen)', () => {
    const KS = require('../lib/tm_kt_sivu.js');
    const r = KS.tmKtSivuJoukkueAvaimet(['KPV P13', 'kpv_u13'], KPV);
    expect(r.idt).toEqual(['KPV P13', 'kpv_u13']);
  });
});
