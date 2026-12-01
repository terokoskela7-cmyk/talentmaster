/**
 * Tuonnin erän koko vs. Rulesin dokumenttihakuraja (1.12.2026, CODE_BRIEF_TUONTI_ERAKOKO_RULES_GET).
 * Rules v3.80 eiUuttaPerutulle → get(pelaajat/{p}) jokaisesta luotavasta alikokoelmadokumentista; batched writessa max 20 hakua.
 * 25 eri pelaajan testitulokset yhdessä erässä → hylätään KOKONAAN (myös SA); lib/tm_era_jako.js:n ≤10 pelaajan erät läpi.
 * Demo-/testidata (fcl), ei tuotantodataa. Ajo: npm run test:rules (Java ≥ 21).
 */
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { setDoc, doc, writeBatch } from 'firebase/firestore';
import { describe, it, beforeAll, afterAll, beforeEach, expect } from 'vitest';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const ERA = require('../../lib/tm_era_jako.js');
const RULES = readFileSync(resolve(__dirname, '../../tm_admin/firestore.rules'), 'utf8');
const [HOST, PORT] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const A = 'fcl';
const PIDT = Array.from({ length: 25 }, (_, i) => 'p' + String(i + 1).padStart(2, '0'));
let env;

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'talentmaster-era-raja', firestore: { rules: RULES, host: HOST, port: Number(PORT) } }); });
afterAll(async () => { if (env) await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'admins', 'sa-1'), { rooli: 'super_admin' });
    await setDoc(doc(db, 'seurat', A), { nimi: 'FCL' });
    for (const p of PIDT) await setDoc(doc(db, 'seurat', A, 'pelaajat', p), { etunimi: p, suostumusTila: 'annettu', suostumus: { annettu: { aika: 'x' } } });
  });
});

const sa = () => env.authenticatedContext('sa-1', { rooli: 'super_admin' }).firestore();
const tulosRef = (db, pid) => doc(db, 'seurat', A, 'pelaajat', pid, 'testitulokset', '2026-10-06_tekniikkakilpailu_P12');
const kirjoita = (db, pelaajat) => { const b = writeBatch(db); pelaajat.forEach((p) => b.set(tulosRef(db, p), { protokolla: 'tekniikkakilpailu', testit: { syotto: 10 } }, { merge: true })); return b.commit(); };

describe('tuonnin erän koko vs. Rules get()-raja', () => {
  it('25 eri pelaajan testitulokset yhdessä erässä → hylätään (vanha BATCH_KOKO 400 -käytös), myös SA', async () => {
    await assertFails(kirjoita(sa(), PIDT));
  });
  it('lib/tm_era_jako.js: 25 pelaajaa → 3 erää (10+10+5), jokainen läpi', async () => {
    const erat = ERA.tmJaaPelaajaEriin(PIDT, (p) => p);
    expect(erat.map((e) => e.length)).toEqual([10, 10, 5]);
    for (const e of erat) await assertSucceeds(kirjoita(sa(), e));
  });
  it('raja on tarkka: 10 eri pelaajaa läpi (marginaali)', async () => {
    await assertSucceeds(kirjoita(sa(), PIDT.slice(0, ERA.TM_BATCH_PELAAJAT_RULES_GET)));
  });
});
