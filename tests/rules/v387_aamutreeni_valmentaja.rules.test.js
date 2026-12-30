/**
 * TalentMaster™ — Rules v3.87 (PR 1f-2): valmentaja muokkaa, siirtää ja peruu oman joukkueensa aamutreeniä (harjoitus poimituille pelaajille) luojasta riippumatta.
 * Aamutreeni: joukkue null, joukkueet [], kohde.tyyppi 'pelaajat', pelaajat_id[], uusi kenttä vastuujoukkue (tunniste). Testit valmentajan ja VP:n rooleilla. Ajo: npm run test:rules (Java ≥ 21).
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

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'talentmaster-v387', firestore: { rules: RULES, host: HOST, port: Number(PORT) } }); });
afterAll(async () => { if (env) await env.cleanup(); });

/* Aamutreeni kuten Master/VP tallentaa (tmKenelleDoc 'pelaajat' + tmAamuOsa + vastuujoukkue). */
const AAMU = (x) => Object.assign({ tyyppi: 'harjoitus', alalaji: 'aamutreeni', nimi: 'Aamutreeni', joukkue: null, joukkue_nimi: null, joukkueet: [], pelaajat_id: ['p1', 'p2'], kohde: { tyyppi: 'pelaajat' }, nakyvyys: 'kaikki', vastuujoukkue: 'fcl_p13', luoja_uid: 'vp-1', poistettu: false }, x || {});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const s of [A, B]) await setDoc(doc(db, 'seurat', s), { nimi: s });
    await setDoc(doc(db, 'seurat', A, 'kayttajat', 'val-1'), { rooli: 'valmentaja', joukkueet: ['fcl_p13'] });
    await setDoc(doc(db, 'seurat', A, 'kayttajat', 'val-2'), { rooli: 'valmentaja', joukkueet: ['fcl_p12'] });
    await setDoc(doc(db, 'seurat', A, 'kayttajat', 'val-3'), { rooli: 'valmentaja', joukkueet: [] });
    const k = (id, d) => setDoc(doc(db, 'seurat', A, 'kalenteri', id), d);
    await k('aamu-vp', AAMU());
    await k('aamu-oma', AAMU({ luoja_uid: 'val-1' }));
    { const vanha = AAMU(); delete vanha.vastuujoukkue; await k('aamu-vanha', vanha); }   // vanha tapahtuma ilman vastuujoukkuetta
    await k('aamu-toinen', AAMU({ vastuujoukkue: 'fcl_p12' }));
    await k('aamu-tyhja', AAMU({ vastuujoukkue: '' }));
    await k('ryhma', AAMU({ kohde: { tyyppi: 'ryhma', ryhma_id: 'r1' } }));
    await k('ottelu', AAMU({ tyyppi: 'ottelu' }));
    await k('joukkue-harj', { tyyppi: 'harjoitus', joukkue: 'fcl_p13', joukkueet: ['fcl_p13'], kohde: { tyyppi: 'joukkue' }, luoja_uid: 'vp-1', poistettu: false });
  });
});
const kayt = (uid, rooli, seura) => env.authenticatedContext(uid, { rooli, seuraId: seura || A }).firestore();
const val = () => kayt('val-1', 'valmentaja'), vp = () => kayt('vp-1', 'vp');
const ev = (db, id, s = A) => doc(db, 'seurat', s, 'kalenteri', id);
const MUOK = { muokkaaja_uid: 'val-1', muokkaaja_nimi: 'Matti Valmentaja', muokattu_pvm: new Date() };

describe('v3.87 · valmentaja muokkaa oman joukkueensa aamutreeniä luojasta riippumatta', () => {
  it('valmentaja: VP:n luoma oman joukkueen aamutreeni — muokkaus, siirto, pelaajavalinta ja peruminen onnistuvat', async () => {
    await assertSucceeds(updateDoc(ev(val(), 'aamu-vp'), { nimi: 'Uusi', paikka: 'Halli', ...MUOK }));
    await assertSucceeds(updateDoc(ev(val(), 'aamu-vp'), { pvm: '2027-01-12', alkaa: '06:45', ...MUOK }));
    await assertSucceeds(updateDoc(ev(val(), 'aamu-vp'), { pelaajat_id: ['p1', 'p3'], ...MUOK }));   // pelaajavalintaa saa muuttaa
    await assertSucceeds(updateDoc(ev(val(), 'aamu-vp'), { poistettu: true, poistettu_uid: 'val-1', ...MUOK }));
  });
  it('valmentaja: oma luoma aamutreeni toimii kuten ennen (luoja-haara)', async () => { await assertSucceeds(updateDoc(ev(val(), 'aamu-oma'), { nimi: 'X' })); });
  it('VP: aamutreeni ja muu toimii ennallaan (johto-haara)', async () => {
    await assertSucceeds(updateDoc(ev(vp(), 'aamu-vp'), { nimi: 'VP muokkasi' }));
    await assertSucceeds(updateDoc(ev(vp(), 'aamu-toinen'), { nimi: 'VP muokkasi' }));
    await assertSucceeds(updateDoc(ev(vp(), 'aamu-vanha'), { nimi: 'VP muokkasi' }));
  });
  it('muokkaaja_uid puuttuu tai on toisen → hylätään', async () => {
    await assertFails(updateDoc(ev(val(), 'aamu-vp'), { nimi: 'X' }));
    await assertFails(updateDoc(ev(val(), 'aamu-vp'), { nimi: 'X', muokkaaja_uid: 'vp-1' }));
  });
  it('toisen joukkueen aamutreeni ✗; toisen joukkueen valmentaja ✗; valmentaja ilman joukkueita ✗', async () => {
    await assertFails(updateDoc(ev(val(), 'aamu-toinen'), { nimi: 'X', ...MUOK }));
    await assertFails(updateDoc(ev(kayt('val-2', 'valmentaja'), 'aamu-vp'), { nimi: 'X', muokkaaja_uid: 'val-2' }));
    await assertFails(updateDoc(ev(kayt('val-3', 'valmentaja'), 'aamu-vp'), { nimi: 'X', muokkaaja_uid: 'val-3' }));
  });
  it('vanha aamutreeni ilman vastuujoukkuetta ✗ (vain luoja ja johto); tyhjä vastuujoukkue ✗', async () => {
    await assertFails(updateDoc(ev(val(), 'aamu-vanha'), { nimi: 'X', ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'aamu-tyhja'), { nimi: 'X', ...MUOK }));
  });
  it('vastuujoukkueen vaihto ✗ (omaksi, toiseksi, poisto); lisääminen vanhalle ✗', async () => {
    await assertFails(updateDoc(ev(val(), 'aamu-toinen'), { vastuujoukkue: 'fcl_p13', ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'aamu-vp'), { vastuujoukkue: 'fcl_p12', ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'aamu-vp'), { vastuujoukkue: '', ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'aamu-vanha'), { vastuujoukkue: 'fcl_p13', ...MUOK }));
  });
  it('joukkue/joukkueet/kohde/tyyppi/luoja_uid eivät muutu ✗', async () => {
    await assertFails(updateDoc(ev(val(), 'aamu-vp'), { joukkue: 'fcl_p13', ...MUOK }));   // joukkue asetettu → näkyisi koko joukkueelle
    await assertFails(updateDoc(ev(val(), 'aamu-vp'), { joukkueet: ['fcl_p13'], ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'aamu-vp'), { kohde: { tyyppi: 'joukkue' }, joukkue: 'fcl_p13', joukkueet: ['fcl_p13'], ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'aamu-vp'), { tyyppi: 'ottelu', ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'aamu-vp'), { tyyppi: 'seuran_tauko', ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'aamu-vp'), { luoja_uid: 'val-1', ...MUOK }));
  });
  it('ryhmä-, ottelu- ja joukkuekohteiset eivät kulje tämän haaran kautta', async () => {
    await assertFails(updateDoc(ev(val(), 'ryhma'), { nimi: 'X', ...MUOK }));
    await assertFails(updateDoc(ev(val(), 'ottelu'), { nimi: 'X', ...MUOK }));
    await assertSucceeds(updateDoc(ev(val(), 'joukkue-harj'), { nimi: 'X', ...MUOK }));   // v3.86-haara ennallaan
  });
  it('toinen seura ✗; poisto (delete) ✗; pelaaja ✗', async () => {
    await assertFails(updateDoc(ev(kayt('val-1', 'valmentaja', B), 'aamu-vp'), { nimi: 'X', ...MUOK }));
    await assertFails(deleteDoc(ev(val(), 'aamu-vp')));
    await assertFails(updateDoc(ev(kayt('p1', 'pelaaja'), 'aamu-vp'), { nimi: 'X', muokkaaja_uid: 'p1' }));
  });
});
