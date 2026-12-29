/**
 * PR 1e-B2b — Kauden vaihto: valmentajan oikeudet säilyvät (VALMENTAJAN ROOLILLA, ei SA:lla). Rules ei muutu.
 * Sama joukkue, samat pelaajat ja kalenteri ennen ja jälkeen: kaikki Rules-päätökset (lue/kirjoita oma joukkue, toisen joukkueen tapahtuma) täsmäävät.
 * Vaihto ajetaan callablen koodilla (Admin-tyyppinen kirjoitus: withSecurityRulesDisabled) emulaattoria vasten. Ajo: npm run test:rules (Java ≥ 21).
 */
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { setDoc, doc, getDoc, updateDoc } from 'firebase/firestore';
import { describe, it, beforeAll, afterAll, beforeEach, expect } from 'vitest';

const require = createRequire(import.meta.url);
const KV = require('../../functions/kauden_vaihto.js');
const __dirname = dirname(fileURLToPath(import.meta.url));
const RULES = readFileSync(resolve(__dirname, '../../tm_admin/firestore.rules'), 'utf8');
const [HOST, PORT] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const S = 'kpv', NYT = Date.parse('2026-12-29T12:00:00Z');
let env;

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'talentmaster-pr1e-b2b', firestore: { rules: RULES, host: HOST, port: Number(PORT) } }); });
afterAll(async () => { if (env) await env.cleanup(); });

async function beforeEachSeed() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore(), a = (...p) => doc(db, ...p);
    await setDoc(a('seurat', S), { nimi: 'KPV' });
    await setDoc(a('laskutus_asetukset', S), { laskutettava: true, sopimus_alkaen: '2027-01' });
    await setDoc(a('seurat', S, 'joukkueet', 'kpv_u12'), { nimi: 'KPV P12', ikaryhma: 'P12', vuosi: 2014 });
    await setDoc(a('seurat', S, 'joukkueet', 'kpv_u13'), { nimi: 'KPV P13', ikaryhma: 'P13', vuosi: 2013 });
    await setDoc(a('seurat', S, 'kayttajat', 'valm-1'), { rooli: 'valmentaja', joukkueet: ['kpv_u13'], joukkueNimi: 'KPV P13', joukkueetNimet: ['KPV P13'], seuraId: S });
    await setDoc(a('seurat', S, 'kayttajat', 'vp-1'), { rooli: 'vp', joukkueet: [], seuraId: S });
    await setDoc(a('seurat', S, 'pelaajat', 'p13'), { joukkue: 'KPV P13', joukkueNimi: 'KPV P13', joukkueet: ['kpv_u13'], joukkueetNimet: ['KPV P13'], etunimi: 'A' });
    await setDoc(a('seurat', S, 'pelaajat', 'p12'), { joukkue: 'KPV P12', joukkueNimi: 'KPV P12', joukkueet: ['kpv_u12'], joukkueetNimet: ['KPV P12'], etunimi: 'B' });
    await setDoc(a('seurat', S, 'kalenteri', 'omaVapaa'), { tyyppi: 'joukkueen_vapaa', joukkue: 'kpv_u13', joukkue_nimi: 'KPV P13', pvm: '2027-01-10', luoja_uid: 'valm-1' });
    await setDoc(a('seurat', S, 'kalenteri', 'toisenVapaa'), { tyyppi: 'joukkueen_vapaa', joukkue: 'kpv_u12', joukkue_nimi: 'KPV P12', pvm: '2027-01-11', luoja_uid: 'valm-1' });
  });
}
beforeEach(beforeEachSeed);

const valm = () => env.authenticatedContext('valm-1', { rooli: 'valmentaja', seuraId: S }).firestore();
const vp = () => env.authenticatedContext('vp-1', { rooli: 'vp', seuraId: S }).firestore();
const yrita = async (p) => { try { await p; return 'ok'; } catch (e) { return 'esto'; } };

async function matriisi(db) {
  return {
    lueOmaPelaaja: await yrita(getDoc(doc(db, 'seurat', S, 'pelaajat', 'p13'))),
    lueToisenPelaaja: await yrita(getDoc(doc(db, 'seurat', S, 'pelaajat', 'p12'))),
    lueJoukkue: await yrita(getDoc(doc(db, 'seurat', S, 'joukkueet', 'kpv_u13'))),
    lueKalenteri: await yrita(getDoc(doc(db, 'seurat', S, 'kalenteri', 'omaVapaa'))),
    muokkaaOmaaVapaata: await yrita(updateDoc(doc(db, 'seurat', S, 'kalenteri', 'omaVapaa'), { paikka: 'Halli', muokkaaja_uid: 'valm-1' })),
    muokkaaToisenVapaata: await yrita(updateDoc(doc(db, 'seurat', S, 'kalenteri', 'toisenVapaa'), { paikka: 'Halli', muokkaaja_uid: 'valm-1' })),
  };
}
const suorita = async () => { let r; await env.withSecurityRulesDisabled(async (c) => { r = await KV.suorita({ db: c.firestore(), FieldValue: { serverTimestamp: () => new Date() }, nyt: () => NYT }, S, 2027, undefined, NYT, {}); }); return r; };

describe('PR 1e-B2b · valmentajan oikeudet ennen ja jälkeen vaihdon', () => {
  it('valmentaja: kaikki Rules-päätökset samat; sama joukkue, samat pelaajat, sama kalenteri', async () => {
    const ennen = await matriisi(valm());
    expect(Object.values(ennen)).toContain('ok'); expect(Object.values(ennen)).toContain('esto');   // matriisi ei ole triviaali
  });
  it('vaihto ajettu: valmentajan matriisi identtinen', async () => {
    const ennen = await matriisi(valm());
    await beforeEachSeed();
    const r = await suorita();
    expect(r.joukkueita).toBe(2);
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      expect((await getDoc(doc(db, 'seurat', S, 'joukkueet', 'kpv_u13'))).data().nimi).toBe('KPV P14');
      expect((await getDoc(doc(db, 'seurat', S, 'pelaajat', 'p13'))).data().joukkueet).toEqual(['kpv_u13']);   // jäsenyys tunnisteella ennallaan
      expect((await getDoc(doc(db, 'seurat', S, 'kayttajat', 'valm-1'))).data().joukkueet).toEqual(['kpv_u13']);
      expect((await getDoc(doc(db, 'seurat', S, 'kalenteri', 'omaVapaa'))).data().joukkue).toBe('kpv_u13');
    });
    const jalkeen = await matriisi(valm());
    expect(jalkeen).toEqual(ennen);
  });
  it('vp: oikeudet samat (vp tekee kaiken minkä valmentaja + hallinnon)', async () => {
    const ennen = await matriisi(vp()); await suorita(); expect(await matriisi(vp())).toEqual(ennen);
  });
});
