/**
 * TalentMaster™ — Rules v3.86 (PR 1f): valmentaja muokkaa, siirtää ja peruu (soft-delete) oman joukkueensa harjoituksia ja pelejä luojasta riippumatta.
 * Testit valmentajan ja VP:n rooleilla (ei SA:lla). Ajo: npm run test:rules (Java ≥ 21).
 */
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { setDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RULES = readFileSync(resolve(__dirname, '../../tm_admin/firestore.rules'), 'utf8');
const [HOST, PORT] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const A = 'fcl', B = 'toinen';
let env;

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'talentmaster-v386', firestore: { rules: RULES, host: HOST, port: Number(PORT) } }); });
afterAll(async () => { if (env) await env.cleanup(); });

/* Oikean muotoinen tapahtuma kuten Täytä viikko tallentaa: joukkue + joukkueet[] + kohde.tyyppi 'joukkue'. */
const T = (x) => Object.assign({ tyyppi: 'harjoitus', nimi: 'Harjoitus', joukkue: 'fcl_p13', joukkueet: ['fcl_p13'], kohde: { tyyppi: 'joukkue' }, luoja_uid: 'vp-1', poistettu: false }, x || {});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const s of [A, B]) await setDoc(doc(db, 'seurat', s), { nimi: s });
    await setDoc(doc(db, 'seurat', A, 'kayttajat', 'val-1'), { rooli: 'valmentaja', joukkueet: ['fcl_p13'] });
    await setDoc(doc(db, 'seurat', A, 'kayttajat', 'val-2'), { rooli: 'valmentaja', joukkueet: ['fcl_p12'] });
    await setDoc(doc(db, 'seurat', A, 'kayttajat', 'val-3'), { rooli: 'valmentaja', joukkueet: [] });
    const k = (id, d) => setDoc(doc(db, 'seurat', A, 'kalenteri', id), d);
    await k('harj-vp', T());
    await k('harj-oma', T({ luoja_uid: 'val-1' }));
    await k('harj-toinen', T({ joukkue: 'fcl_p12', joukkueet: ['fcl_p12'] }));
    await k('ottelu', T({ tyyppi: 'ottelu' }));
    await k('tauko', { tyyppi: 'seuran_tauko', nimi: 'Tauko', luoja_uid: 'vp-1' });
    await k('jaksopalaveri', T({ tyyppi: 'jaksopalaveri' }));
    await k('testi', T({ tyyppi: 'testitapahtuma' }));
    await k('ryhma', T({ kohde: { tyyppi: 'ryhma', ryhma_id: 'r1' } }));
    await k('monta', T({ joukkueet: ['fcl_p13', 'fcl_p12'] }));
    await k('ilman-joukkuetta', T({ joukkue: null, joukkueet: [] }));
  });
});
const kayt = (uid, rooli, seura) => env.authenticatedContext(uid, { rooli, seuraId: seura || A }).firestore();
const val = () => kayt('val-1', 'valmentaja'), vp = () => kayt('vp-1', 'vp');
const ev = (db, id, s = A) => doc(db, 'seurat', s, 'kalenteri', id);
const MUOK = { muokkaaja_uid: 'val-1', muokkaaja_nimi: 'Matti Valmentaja', muokattu_pvm: new Date() };

describe('v3.86 · valmentaja muokkaa oman joukkueensa harjoituksia luojasta riippumatta', () => {
  it('valmentaja: VP:n luoma oman joukkueen harjoitus — muokkaus, siirto ja peruminen (soft-delete) onnistuvat', async () => {
    await assertSucceeds(updateDoc(ev(val(), 'harj-vp'), { nimi: 'Uusi', paikka: 'Kenttä 2', ...MUOK }));
    await assertSucceeds(updateDoc(ev(val(), 'harj-vp'), { pvm: '2027-01-12', alkaa: '18:00', ...MUOK }));
    await assertSucceeds(updateDoc(ev(val(), 'harj-vp'), { poistettu: true, poistettu_uid: 'val-1', ...MUOK }));
  });
  it('valmentaja: oman joukkueen ottelu onnistuu myös', async () => { await assertSucceeds(updateDoc(ev(val(), 'ottelu'), { nimi: 'Peli', ...MUOK })); });
  it('valmentaja: oma luoma tapahtuma toimii kuten ennen (luoja-haara)', async () => { await assertSucceeds(updateDoc(ev(val(), 'harj-oma'), { nimi: 'X' })); });
  it('muokkaaja_uid puuttuu tai on toisen → hylätään', async () => {
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { nimi: 'X' }));
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { nimi: 'X', muokkaaja_uid: 'vp-1' }));
  });
  it('toisen joukkueen tapahtuma ✗; valmentaja ilman joukkueita ✗; toisen joukkueen valmentaja ✗', async () => {
    await assertFails(updateDoc(ev(val(), 'harj-toinen'), { nimi: 'X', ...MUOK }));
    await assertFails(updateDoc(ev(kayt('val-3', 'valmentaja'), 'harj-vp'), { nimi: 'X', muokkaaja_uid: 'val-3' }));
    await assertFails(updateDoc(ev(kayt('val-2', 'valmentaja'), 'harj-vp'), { nimi: 'X', muokkaaja_uid: 'val-2' }));
  });
  it('toinen seura ✗ (sama uid ja joukkuetunniste, toisen seuran claim)', async () => {
    await assertFails(updateDoc(ev(kayt('val-1', 'valmentaja', B), 'harj-vp'), { nimi: 'X', ...MUOK }));
  });
  it('seuran tauko, jaksopalaveri, testitapahtuma, ryhmätapahtuma, usean joukkueen tapahtuma ja tapahtuma ilman joukkuetta ✗', async () => {
    for (const id of ['tauko', 'jaksopalaveri', 'testi', 'ryhma', 'monta', 'ilman-joukkuetta']) await assertFails(updateDoc(ev(val(), id), { nimi: 'X', ...MUOK }));
  });
  it('luoja_uid:n vaihto ✗ (myös omaksi)', async () => {
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { luoja_uid: 'val-1', ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { luoja_uid: 'joku', ...MUOK }));
  });
  it('joukkueen vaihto toisen joukkueen tapahtumaksi ✗ (joukkue, joukkueet, tyhjennys)', async () => {
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { joukkue: 'fcl_p12', joukkueet: ['fcl_p12'], ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { joukkue: 'fcl_p12', ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { joukkueet: ['fcl_p13', 'fcl_p12'], ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { joukkue: null, ...MUOK }));
  });
  it('tyypin vaihto tauoksi tai palaveriksi ✗; harjoitus → ottelu ✓', async () => {
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { tyyppi: 'seuran_tauko', ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { tyyppi: 'jaksopalaveri', ...MUOK }));
    await assertSucceeds(updateDoc(ev(val(), 'harj-vp'), { tyyppi: 'ottelu', ...MUOK }));
  });
  it('läsnäolon tallennus omaan joukkueeseen kulkee field-level-haaran kautta (toinen valmentaja, VP:n luoma harjoitus)', async () => {
    await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', A, 'kayttajat', 'val-4'), { rooli: 'valmentaja', joukkueet: [] }); });
    await assertSucceeds(updateDoc(ev(kayt('val-4', 'valmentaja'), 'harj-vp'), { lasnaolo_kooste: { paikalla: 9 }, paivitetty: new Date(), muokkaaja_uid: 'val-4' }));
  });
  it('muistiinpanot-kenttä tapahtumadokumenttiin ✗; hard-delete ✗', async () => {
    await assertFails(updateDoc(ev(val(), 'harj-vp'), { muistiinpanot: 'x', ...MUOK }));
    await assertFails(deleteDoc(ev(val(), 'harj-vp')));
  });
  it('pelaaja ja huoltaja ✗', async () => {
    const pelaaja = env.authenticatedContext('p-1', { rooli: 'pelaaja', pelaajaSeuraId: A, pelaajaId: 'p-1' }).firestore();
    await assertFails(updateDoc(ev(pelaaja, 'harj-vp'), { nimi: 'X', muokkaaja_uid: 'p-1' }));
  });
});

describe('v3.86 · VP (johto) ennallaan', () => {
  it('VP muokkaa ja peruu minkä tahansa oman seuran tapahtuman, myös valmentajan luoman ja tauon', async () => {
    for (const id of ['harj-vp', 'harj-oma', 'harj-toinen', 'tauko', 'ryhma', 'monta']) await assertSucceeds(updateDoc(ev(vp(), id), { nimi: 'VP', muokkaaja_uid: 'vp-1' }));
    await assertSucceeds(updateDoc(ev(vp(), 'harj-oma'), { poistettu: true, muokkaaja_uid: 'vp-1' }));
  });
  it('toisen seuran VP ✗', async () => { await assertFails(updateDoc(ev(kayt('vp-b', 'vp', B), 'harj-vp'), { nimi: 'X', muokkaaja_uid: 'vp-b' })); });
});
