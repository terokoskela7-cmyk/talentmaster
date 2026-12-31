/**
 * TalentMaster™ — OSA E2 (muu liikunta), testitilanne 9: Rules EI muutu — pelaaja luo, lisää ja poistaa OMAN merkintänsä päivän `sessiot`-listasta;
 * toinen pelaaja ei voi; dokumenttia ei voi poistaa (poisto = transaktio-update, joka vie merkinnän listalta). Käytetään oikeaa lib/tm_muu_liikunta.js:n tmMlLisaa/tmMlPoista
 * (transaktio) modulaarisen SDK:n adapterin kautta. Ajo: npm run test:rules (Java ≥ 21).
 */
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { setDoc, getDoc, doc, deleteDoc, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
import { describe, it, beforeAll, afterAll, beforeEach, expect } from 'vitest';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const ML = require('../../lib/tm_muu_liikunta.js');
const RULES = readFileSync(resolve(__dirname, '../../tm_admin/firestore.rules'), 'utf8');
const [HOST, PORT] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const S = 'fcl', P1 = 'pel1', P2 = 'pel2', PVM = '2026-12-28';
let env;
const pelaaja = (pid) => env.authenticatedContext('pel_' + S + '_' + pid, { rooli: 'pelaaja', pelaajaSeuraId: S, pelaajaId: pid, firebase: { sign_in_provider: 'custom' } }).firestore();
const valmentaja = () => env.authenticatedContext('valm-1', { rooli: 'valmentaja', seuraId: S }).firestore();
const polku = (pid) => (db) => doc(db, 'seurat', S, 'pelaajat', pid, 'kirjaukset', PVM);
/* modulaarinen SDK → lib odottaa compat-muotoa (snap.exists property) */
const adapteri = (db, pid) => ({ db: { runTransaction: (f) => runTransaction(db, (tx) => f({ get: (r) => tx.get(r).then((s) => ({ exists: s.exists(), data: () => s.data() })), set: (r, d) => tx.set(r, d), update: (r, d) => tx.update(r, d) })) },
  ref: () => polku(pid)(db), fv: { serverTimestamp }, ts: Timestamp });
const sess = (id, v) => ML.tmMlSessio(Object.assign({ pvm: PVM, laji: 'pallottelu', kesto: 30, raskaus: 'sopiva' }, v || {}), id, '2026-12-28T10:00:00.000Z', false);

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'talentmaster-e2', firestore: { rules: RULES, host: HOST, port: Number(PORT) } }); });
afterAll(async () => { if (env) await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); await setDoc(doc(db, 'seurat', S), { nimi: 'FCL' }); await setDoc(doc(db, 'seurat', S, 'pelaajat', P1), { etunimi: 'Yksi', suostumusTila: 'annettu' }); await setDoc(doc(db, 'seurat', S, 'pelaajat', P2), { etunimi: 'Kaksi', suostumusTila: 'annettu' }); });
});

describe('E2 · muu liikunta · Rules ennallaan (testi 9)', () => {
  it('pelaaja luo päivän dokumentin, lisää toisen merkinnän ja poistaa oman — kaikki transaktiolla', async () => {
    const db = pelaaja(P1), E = adapteri(db, P1);
    expect(await assertSucceeds(ML.tmMlLisaa(E, PVM, sess('a')))).toBe('lisatty');
    expect(await assertSucceeds(ML.tmMlLisaa(E, PVM, sess('b', { laji: 'lihaskunto' })))).toBe('lisatty');
    let d = (await getDoc(polku(P1)(db))).data(); expect(d.sessiot.map((s) => s.id)).toEqual(['a', 'b']); expect(Object.keys(d).sort()).toEqual(['luotu', 'paivitetty', 'pvm', 'sessiot']);
    expect(await assertSucceeds(ML.tmMlPoista(E, PVM, 'a'))).toBe('poistettu');
    d = (await getDoc(polku(P1)(db))).data(); expect(d.sessiot.map((s) => s.id)).toEqual(['b']);
  });
  it('toinen pelaaja ei voi luoda, lisätä eikä poistaa toisen merkintöjä', async () => {
    await assertSucceeds(ML.tmMlLisaa(adapteri(pelaaja(P1), P1), PVM, sess('a')));
    const muu = adapteri(pelaaja(P2), P1);   // P2 yrittää P1:n polkuun
    await assertFails(ML.tmMlLisaa(muu, PVM, sess('x')));
    await assertFails(ML.tmMlPoista(muu, PVM, 'a'));
    await assertFails(ML.tmMlLisaa(muu, '2026-12-27', sess('y', { pvm: '2026-12-27' })));
    expect((await getDoc(polku(P1)(pelaaja(P1)))).data().sessiot).toHaveLength(1);
  });
  it('dokumenttia ei voi poistaa (ei delete-sääntöä pelaajalle) → poisto on aina update; valmentajan samanaikainen sessio säilyy', async () => {
    const db = pelaaja(P1), E = adapteri(db, P1);
    await assertSucceeds(ML.tmMlLisaa(E, PVM, sess('a')));
    await assertFails(deleteDoc(polku(P1)(db)));
    await env.withSecurityRulesDisabled(async (c) => { const r = polku(P1)(c.firestore()); const d = (await getDoc(r)).data(); await setDoc(r, Object.assign({}, d, { sessiot: d.sessiot.concat([{ sk: 'valmentaja:1', lahde: 'valmentaja', tyyppi: 'T', kesto_min: 60 }]) })); });
    await assertSucceeds(ML.tmMlPoista(E, PVM, 'a'));
    expect((await getDoc(polku(P1)(db))).data().sessiot).toEqual([{ sk: 'valmentaja:1', lahde: 'valmentaja', tyyppi: 'T', kesto_min: 60 }]);
    await assertSucceeds(getDoc(polku(P1)(valmentaja())));
  });
});
