/**
 * PR 1e-A (B) — scripts/diag_joukkuenimet_tunnisteena.js: vain luku, tulosteessa vain määrät ja joukkueiden nimet/tunnisteet.
 * Fixturet keksittyjä (julkinen repo). Tero ajaa skriptin tuotantoa vasten; testi ajaa sen muistissa olevalla feikki-tietokannalla.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const D = require('../scripts/diag_joukkuenimet_tunnisteena.js');
const DOCS = [{ id: 'kpv_u13', nimi: 'KPV P14' }, { id: 'kpv_t18', nimi: 'KPV T18' }];

function feikki(seurat) {
  const kirjoitukset = [];
  const kielletty = (n) => () => { kirjoitukset.push(n); throw new Error('KIRJOITUS: ' + n); };
  const kok = (rivit) => ({ select: () => ({ get: async () => ({ forEach: (f) => rivit.forEach((r, i) => f({ id: 'doc' + i, data: () => r })) , docs: rivit.map((r, i) => ({ id: 'doc' + i, data: () => r })) }) }), get: async () => ({ forEach: (f) => rivit.forEach((r, i) => f({ id: r.id || 'doc' + i, data: () => r })) }), add: kielletty('add'), doc: kielletty('doc.set') });
  const db = { collection: (c) => c === 'seurat' ? ({ select: () => ({ get: async () => ({ docs: Object.keys(seurat).map((id) => ({ id })) }) }),
    doc: (sid) => ({ collection: (c2) => kok(seurat[sid][c2] || []), set: kielletty('set'), update: kielletty('update'), delete: kielletty('delete') }) }) : null,
    batch: kielletty('batch'), runTransaction: kielletty('runTransaction') };
  return { db, kirjoitukset };
}
const SEURAT = { kpv: { joukkueet: DOCS.map((d) => Object.assign({}, d)),
  kayttajat: [{ joukkueet: ['kpv_u13'], nimi: 'Keksitty Valmentaja', email: 'valmentaja@example.invalid' }, { joukkueet: ['KPV P14'], nimi: 'Toinen Keksitty' }],
  pelaajat: [{ joukkueet: ['kpv_u13'], etunimi: 'Keksitty', sukunimi: 'Pelaaja' }, { joukkueet: ['KPV P14', 'vanha_tuntematon'], etunimi: 'Toinen', sukunimi: 'Keksitty' }, { joukkueet: [], etunimi: 'Kolmas' }, {}] },
  sibbo: { joukkueet: [], kayttajat: [], pelaajat: [] } };

describe('luokitteleArvo', () => {
  it('tunniste, nimi, tuntematon ja tyhjä', () => {
    expect(D.luokitteleArvo('kpv_u13', DOCS)).toEqual({ luokka: 'tunniste', id: 'kpv_u13' });
    expect(D.luokitteleArvo('KPV P14', DOCS)).toEqual({ luokka: 'nimi', id: 'kpv_u13' });
    expect(D.luokitteleArvo('  kpv   p14 ', DOCS)).toEqual({ luokka: 'nimi', id: 'kpv_u13' });
    expect(D.luokitteleArvo('KPV P13', DOCS)).toEqual({ luokka: 'tuntematon', id: null });
    expect(D.luokitteleArvo('', DOCS)).toEqual({ luokka: 'tyhja', id: null });
    expect(D.luokitteleArvo(null, DOCS)).toEqual({ luokka: 'tyhja', id: null });
  });
  it('ei docia → kaikki nimet tuntemattomia, ei virhettä', () => { expect(D.luokitteleArvo('KPV P14', []).luokka).toBe('tuntematon'); });
});
describe('laske', () => {
  it('määrät: tunniste/nimi/tuntematon, dokumentit joissa nimi, joukkueittain', () => {
    const t = D.laske([{ joukkueet: ['kpv_u13'] }, { joukkueet: ['KPV P14', 'x'] }, { joukkueet: ['KPV P14'] }, {}], DOCS);
    expect(t).toMatchObject({ dokumentteja: 4, arvoja: 4, tunniste: 1, nimi: 2, tuntematon: 1, dokumenttejaJoissaNimi: 2 });
    expect(t.nimetJoukkueittain).toEqual({ 'KPV P14 → kpv_u13': 2 });
  });
});
describe('aja (vain luku)', () => {
  it('kaikki seurat: raportoi määrät, ei kirjoita mitään, ei henkilöiden nimiä eikä sähköposteja tulosteessa', async () => {
    const { db, kirjoitukset } = feikki(SEURAT), rivit = [];
    const yht = await D.aja({ db, loki: (s) => rivit.push(s) });
    expect(kirjoitukset).toEqual([]);
    expect(yht).toEqual({ kayttajat: 1, pelaajat: 1 });
    const ulos = rivit.join('\n');
    expect(ulos).toContain('Seura kpv · 2 joukkuetta  ← NIMIÄ TUNNISTEEN PAIKALLA');
    expect(ulos).toContain('Seura sibbo · 0 joukkuetta');
    expect(ulos).toContain('KPV P14 → kpv_u13  ×1');
    expect(ulos).toContain('NIMENÄ 1 (1 dokumentissa)');
    ['Keksitty', 'Pelaaja', 'Toinen', 'Kolmas', 'Valmentaja', 'example.invalid', 'doc0', 'doc1'].forEach((s) => expect(ulos, s).not.toContain(s));
  });
  it('--seura rajaa yhteen seuraan; argumenttivirhe', async () => {
    const { db } = feikki(SEURAT), rivit = [];
    await D.aja({ db, seura: 'sibbo', loki: (s) => rivit.push(s) });
    expect(rivit.join('\n')).not.toContain('Seura kpv');
    expect(D.lueArgit(['--seura', 'kpv'])).toEqual({ seura: 'kpv' });
    expect(D.lueArgit([])).toEqual({ seura: null });
    expect(() => D.lueArgit(['--seura'])).toThrow();
    expect(() => D.lueArgit(['--seura', '--kirjoita'])).toThrow();
  });
  it('lähdekoodissa ei kirjoituskutsuja', () => {
    const src = require('fs').readFileSync(require.resolve('../scripts/diag_joukkuenimet_tunnisteena.js'), 'utf8');
    expect(/\.(set|update|delete|add|create|commit|runTransaction|batch)\(/.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''))).toBe(false);
  });
});
