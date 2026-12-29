/**
 * TalentMaster™ — Firestore Security Rules -yksikkötestit
 * @firebase/rules-unit-testing v3 + Vitest
 *
 * Testaa kriittiset turvallisuusinvariantit:
 *   1. Tenant isolation — seura A ei lue seura B:n dataa
 *   2. Super Admin — pääsy kaikkeen (admins/{uid} exists TAI token.rooli)
 *   3. Anonymous PIN — lukuoikeus pelaajat + havainnot, ei kirjoitusta muualle
 *   4. Roolipohjainen kirjoitus — valmentaja vs johto vs seurasihteeri
 *   5. Huoltaja — lukee lapsen datan huoltajaEmail-matchilla
 *   6. Viestit — lähettäjä/vastaanottaja-isolaatio
 *   7. Kehut — perheen yksityisyys (valmentaja EI lue)
 *
 * Ajo: npx firebase emulators:exec --only firestore "npx vitest run tests/rules"
 */

import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { setDoc, getDoc, doc, collection, addDoc, updateDoc, deleteDoc, query, where, limit, getDocs, serverTimestamp, runTransaction, deleteField, orderBy, documentId } from 'firebase/firestore';
import * as FS_MOD from 'firebase/firestore';
import { createRequire } from 'module';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RULES_PATH = resolve(__dirname, '../../tm_admin/firestore.rules');

const PROJECT_ID = 'talentmaster-rules-test';
/* Review 1: Rules-testi rakentaa payloadin SAMALLA funktiolla kuin sovellus. Jos ne rakennetaan
   erikseen, testi voi olla vihreä samalla kun tuotanto hylkää kirjoituksen — juuri niin kävi. */
const AH = createRequire(import.meta.url)('../../lib/tm_arviointi_historia.js');

// ── Vakiot ────────────────────────────────────────────────────────────────
const SEURA_A = 'fcl';
const SEURA_B = 'kpv';
const SA_UID = 'sa-uid-001';
const VP_A_UID = 'vp-fcl-001';
const VALM_A_UID = 'valm-fcl-001';
const VALM_B_UID = 'valm-kpv-001';
const ANON_UID = 'anon-pin-001';
const HUOLTAJA_UID = 'huoltaja-001';
const PELAAJA_UID = 'pelaaja-001';
const PELAAJA_B_UID = 'pelaaja-kpv-001';
const PELAAJA_A2_UID = 'pelaaja-fcl-002';   // seura A, ERI joukkue kuin PELAAJA_UID (permissio-joukkulukko L2)
const JOUKKUE_A1 = 'fcl_u12';               // VALM_A_UID + PELAAJA_UID kuuluvat tähän
const JOUKKUE_A2 = 'fcl_u14';               // PELAAJA_A2_UID kuuluu tähän (muu joukkue)
const SIHTEERI_UID = 'sihteeri-fcl-001';
const TESTI_UID = 'testi-fcl-001';
const RANDOM_UID = 'random-user-001';

let testEnv;

// ── Setup / Teardown ──────────────────────────────────────────────────────

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(RULES_PATH, 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

// ── Helper: seed data ─────────────────────────────────────────────────────

async function seedAdminDoc() {
  // SA:n admins-dokumentti (onSuperAdmin exists-tarkistus)
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'admins', SA_UID), { email: 'sa@test.fi', rooli: 'super_admin', luotu: new Date().toISOString() });
  });
}

async function seedSeuraAndPelaaja() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    // Seurat
    await setDoc(doc(db, 'seurat', SEURA_A), { nimi: 'FC Lahti', aktiivinen: true });
    await setDoc(doc(db, 'seurat', SEURA_B), { nimi: 'KPV', aktiivinen: true });
    // Pelaaja seura A:ssa — huoltajaEmail matchaa. joukkueet[] = ID-täsmäys (§18, permissio-joukkulukko)
    await setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), {
      etunimi: 'Testi', sukunimi: 'Pelaaja', syntymaVuosi: 2014,
      joukkue: 'FCL U12', joukkueet: [JOUKKUE_A1], huoltajaEmail: 'Huoltaja@Test.fi',
      pin: '1234', sukupuoli: 'M',
    });
    // Pelaaja seura A:ssa mutta ERI joukkueessa (JOUKKUE_A2) — VALM_A ei saa kirjoittaa tähän
    await setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID), {
      etunimi: 'Muu', sukunimi: 'Joukkue', syntymaVuosi: 2012,
      joukkue: 'FCL U14', joukkueet: [JOUKKUE_A2], huoltajaEmail: 'muu@test.fi',
      pin: '4321', sukupuoli: 'M',
    });
    // Pelaaja seura B:ssä
    await setDoc(doc(db, 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID), {
      etunimi: 'Toinen', sukunimi: 'Pelaaja', syntymaVuosi: 2013,
      joukkue: 'KPV U13', joukkueet: ['kpv_u13'], huoltajaEmail: 'other@test.fi',
      pin: '5678', sukupuoli: 'M',
    });
    // Valmentajien kayttaja-dokumentit — permissio-joukkulukko lukee joukkueet[]:n säännöissä
    // (valmentajanJoukkueet → get(kayttajat/{uid})). VALM_A + talval kuuluvat JOUKKUE_A1:een.
    await setDoc(doc(db, 'seurat', SEURA_A, 'kayttajat', VALM_A_UID), {
      email: 'valm@fcl.fi', rooli: 'valmentaja', seuraId: SEURA_A, joukkueet: [JOUKKUE_A1], aktiivinen: true,
    });
    await setDoc(doc(db, 'seurat', SEURA_A, 'kayttajat', 'talval-fcl-001'), {
      email: 'talval@fcl.fi', rooli: 'talenttivalmentaja', seuraId: SEURA_A, joukkueet: [JOUKKUE_A1], aktiivinen: true,
    });
    // Valmentaja B (seura B) — tenant-eristys estää jo ilman joukkuetta, mutta doc olemassa realismin vuoksi
    await setDoc(doc(db, 'seurat', SEURA_B, 'kayttajat', VALM_B_UID), {
      email: 'valm@kpv.fi', rooli: 'valmentaja', seuraId: SEURA_B, joukkueet: ['kpv_u13'], aktiivinen: true,
    });
  });
}

async function seedHavainto() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1'), {
      tyyppi: 'adar', tila: 'valmis', pelaaja_lukenut: false,
      valmentajaUid: VALM_A_UID, narratiivi: 'Hyvä liike',
      // Rules v3.22: pelaajalle näkyvä havainto on `nakyvyys:'pelaaja'`. Vanhoille
      // havainnoille kenttä asetetaan migraatiossa (scripts/migroi_havainto_nakyvyys.js)
      // ENNEN Rules-deployta, joten tuotannossa kenttä on olemassa — fixtuuri vastaa sitä.
      // Fail-closed-puoli (kenttä puuttuu → ei lukuoikeutta) testataan erikseen
      // "Havainnon näkyvyys (v3.22)" -ryhmässä omalla seedillään.
      nakyvyys: 'pelaaja',
    });
  });
}

async function seedKehu() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kehut', 'kehu1'), {
      emoji: '💪', teksti: 'Hyvä peli!', lahettaja: 'Vanhempi',
      luotu: new Date().toISOString(), nahty: false,
    });
  });
}

async function seedMentorointi() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    // Sisäinen muistiinpano — EI jaettu valmentajalle (ei viestit-kopiota).
    await setDoc(doc(db, 'seurat', SEURA_A, 'mentoroinnit', 'ment_sisainen'), {
      coachId: VALM_A_UID, vpUid: VP_A_UID, tyyppi: 'mentorointi',
      teksti: 'Sisäinen arvio valmentajasta', nakyvyys: 'sisainen', aika: new Date(),
    });
    // Jakamaton SPL-kenttäkäynti — menee samaan kokoelmaan.
    await setDoc(doc(db, 'seurat', SEURA_A, 'mentoroinnit', 'ment_spl'), {
      coachId: VALM_A_UID, vpUid: VP_A_UID, tyyppi: 'kenttäkäynti',
      teksti: 'SPL-arviointi · ka 6.5', nakyvyys: 'sisainen', aika: new Date(),
    });
  });
}

async function seedViesti() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'seurat', SEURA_A, 'viestit', 'viesti1'), {
      lahettajaUid: VP_A_UID, vastaanottajaUid: VALM_A_UID,
      teksti: 'Huomenta', aika: new Date(), luettu: false,
      fromRole: 'vp',
    });
  });
}

// ── Token builders ────────────────────────────────────────────────────────

function saContext() {
  return testEnv.authenticatedContext(SA_UID, {
    rooli: 'super_admin',
  });
}

function vpContext(seuraId) {
  return testEnv.authenticatedContext(VP_A_UID, {
    rooli: 'vp', seuraId,
  });
}

function valmentajaContext(uid, seuraId) {
  return testEnv.authenticatedContext(uid, {
    rooli: 'valmentaja', seuraId,
  });
}

function talenttivalmentajaContext(uid, seuraId) {
  return testEnv.authenticatedContext(uid, {
    rooli: 'talenttivalmentaja', seuraId,
  });
}

function fysioterapeuttiContext(uid, seuraId) {
  return testEnv.authenticatedContext(uid, {
    rooli: 'fysioterapeutti', seuraId,
  });
}

function fysiikkavalmentajaContext(uid, seuraId) {
  return testEnv.authenticatedContext(uid, {
    rooli: 'fysiikkavalmentaja', seuraId,
  });
}

function sihteeriContext(seuraId) {
  return testEnv.authenticatedContext(SIHTEERI_UID, {
    rooli: 'seurasihteeri', seuraId,
  });
}

function testivastaavaContext(seuraId) {
  return testEnv.authenticatedContext(TESTI_UID, {
    rooli: 'testivastaava', seuraId,
  });
}

function anonContext() {
  return testEnv.authenticatedContext(ANON_UID, {
    firebase: { sign_in_provider: 'anonymous' },
  });
}

/* v3.28: pelaajan oma istunto = palvelintoken (pelaajaKirjaudu). Korvaa entisen anonyymin
   PIN-istunnon testeissä, jotka kohdistuvat SEURA_A / PELAAJA_UID -polkuihin. */
function pelaajaItseContext() {
  return pelaajaContext(SEURA_A, PELAAJA_UID);
}

function huoltajaContext() {
  return testEnv.authenticatedContext(HUOLTAJA_UID, {
    email: 'huoltaja@test.fi',  // lowercase — Rules vertaa .lower()
    email_verified: true,       // v3.81: huoltajan pääsy vaatii vahvistetun sähköpostin
  });
}

function randomContext() {
  return testEnv.authenticatedContext(RANDOM_UID, {
    rooli: 'valmentaja', seuraId: 'random-seura',
  });
}

function unauthContext() {
  return testEnv.unauthenticatedContext();
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. SUPER ADMIN
// ═══════════════════════════════════════════════════════════════════════════

describe('Super Admin', () => {
  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });

  it('SA (admins/{uid} exists) lukee minkä tahansa seuran', async () => {
    // SA ilman token.rooli — pelkkä admins-dokumentti riittää
    const ctx = testEnv.authenticatedContext(SA_UID, {});
    const db = ctx.firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A)));
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_B)));
  });

  it('SA (token.rooli=super_admin) lukee minkä tahansa seuran', async () => {
    const db = saContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A)));
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_B)));
  });

  it('SA (legacy rooli=superadmin) lukee seuran', async () => {
    const ctx = testEnv.authenticatedContext('legacy-sa', { rooli: 'superadmin' });
    const db = ctx.firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A)));
  });

  it('SA kirjoittaa admins-kokoelmaan', async () => {
    const db = saContext().firestore();
    await assertSucceeds(setDoc(doc(db, 'admins', 'new-admin'), { email: 'new@test.fi' }));
  });

  it('SA lukee + kirjoittaa pelaajaan minkä tahansa seuran', async () => {
    const db = saContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID)));
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID), { flei_viimeisin: 55 }));
  });

  it('SA poistaa pelaajan', async () => {
    const db = saContext().firestore();
    await assertSucceeds(deleteDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 2. TENANT ISOLATION — kriittisin invariantti
// ═══════════════════════════════════════════════════════════════════════════

describe('Tenant isolation', () => {
  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });

  it('VP seura A EI lue seura B:n seuradokumenttia', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A)));
    await assertFails(getDoc(doc(db, 'seurat', SEURA_B)));
  });

  it('VP seura A EI lue seura B:n pelaajia', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID)));
  });

  it('Valmentaja seura A EI kirjoita seura B:n pelaajaan', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID), { flei: 50 }));
  });

  it('Valmentaja seura B EI kirjoita seura A:n havaintoa', async () => {
    await seedHavainto();
    const db = valmentajaContext(VALM_B_UID, SEURA_B).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav-inject'),
      { tyyppi: 'adar', tila: 'valmis', narratiivi: 'injektoitu' }
    ));
  });

  it('Kirjautumaton ei lue mitään', async () => {
    const db = unauthContext().firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A)));
    await assertFails(getDoc(doc(db, 'admins', SA_UID)));
  });

  it('Muu seura ei lue testitapahtumia', async () => {
    // Lisää testitapahtuma seura A:lle
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'seurat', SEURA_A, 'testitapahtumat', 'tt1'), {
        nimi: 'Syyskoe', protokolla: 'hh_laaja',
      });
    });
    const db = valmentajaContext(VALM_B_UID, SEURA_B).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'testitapahtumat', 'tt1')));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 3. ANONYMOUS PIN — pelaajan lukuoikeus
// ═══════════════════════════════════════════════════════════════════════════

describe('Pelaaja itse (palvelintoken, v3.28)', () => {
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await seedHavainto();
    await seedKehu();
  });

  it('Pelaaja lukee pelaajat (PIN-haku)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });

  it('Pelaaja lukee havainnot', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1')));
  });

  it('Pelaaja lukee kehut', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kehut', 'kehu1')));
  });

  it('Pelaaja päivittää pelaaja_lukenut havaintoon', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1'),
      { pelaaja_lukenut: true }
    ));
  });

  it('Pelaaja kuittaa kehun nahty-kentän', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kehut', 'kehu1'),
      { nahty: true, nahtyKlo: new Date().toISOString() }
    ));
  });

  it('Pelaaja EI muokkaa kehun muita kenttiä', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kehut', 'kehu1'),
      { teksti: 'hakkeroitu' }
    ));
  });

  it('Pelaaja luo kirjauksen (pelaajan oma kirjaus)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kirjaukset', '2026-06-07'),
      { tyyppi: 'T', tehty: true, kesto_min: 30, fiilinki: 4, rpe: 6, lahde: 'pelaaja', luotu: new Date() }
    ));
  });

  /* LIVE-BUGI 2026-09-28: päivän ENSIMMÄINEN kirjaus oli fiilis tai kuormitus, jolloin
     `_tmKirjaa` teki createn ilman `luotu`-kenttää → hylätty. Se toimi vain, jos
     Tänään-harjoite oli jo luonut päivän dokumentin — mistä syntyi "toimii joskus".
     Nämä kaksi lukitsevat SYYN: kenttä on pakollinen, ei muu kirjauksen sisältö. */
  it('Pelaaja luo MINIMIkirjauksen (vain fiilinki) kun `luotu` on mukana', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kirjaukset', '2026-09-28'),
      { fiilinki: 4, lahde: 'pelaaja', paivitetty: new Date(), luotu: new Date('2026-09-28') }
    ));
  });

  it('Pelaaja EI luo minimikirjausta ilman `luotu`-kenttää (tämä oli bugin syy)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kirjaukset', '2026-09-28'),
      { fiilinki: 4, lahde: 'pelaaja', paivitetty: new Date() }
    ));
  });

  it('Pelaaja päivittää xp/streak pelaajadokumentissa (rajattu affectedKeys)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID),
      { xp: 150, streak: 3, streak_paivitetty: new Date().toISOString() }
    ));
  });

  it('v3.67: pelaaja EI enää kirjoita vanhoja D3-pikakenttiä (d3_viimeisin/d3_taso/d3_pvm/d3_varmuus) — vain d3_itsearvio (sisainen.rules.test.js)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID),
      {
        d3_viimeisin: { pisteet: { inner_drive: { pelaaja: 4, avg: 4 } }, pvm: '2026-06-15', lahteet: ['pelaaja'] },
        d3_taso: 4,
        d3_pvm: '2026-06-15',
        d3_varmuus: 'itsearvio'
      }
    ));
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID),
      { d3_itsearvio: { pisteet: { inner_drive: 4 }, pvm: '2026-06-15' } }
    ));
  });

  it('Pelaaja EI päivitä d3:n ohella muuta kenttää', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID),
      { d3_taso: 4, hh_taso: 5 }
    ));
  });

  it('Pelaaja EI päivitä pelaajan muita kenttiä', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID),
      { etunimi: 'Hakkeri' }
    ));
  });

  it('Pelaaja EI lue seuradokumenttia', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A)));
  });

  it('Pelaaja EI luo havaintoa', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav-fake'),
      { tyyppi: 'adar', narratiivi: 'injektoitu' }
    ));
  });

  it('Pelaaja EI poista havaintoa', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(deleteDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1')
    ));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 4. ROOLIPOHJAINEN KIRJOITUS
// ═══════════════════════════════════════════════════════════════════════════

describe('Roolipohjainen kirjoitus', () => {
  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });

  // VP (johtorooli) — laaja kirjoitusoikeus
  it('VP kirjoittaa seuradokumentin', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A), { nimi: 'FC Lahti Juniorit' }));
  });

  it('VP luo joukkueen', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'joukkueet', 'u14'), { nimi: 'FCL U14' }));
  });

  // Valmentaja — pelaajadata, mutta ei seurahallinto
  it('Valmentaja lukee pelaajan', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });

  it('Valmentaja luo havainnon', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'new-hav'),
      { tyyppi: 'adar', tila: 'luonnos', narratiivi: 'Näppärä tekniikka', luotu: new Date() }
    ));
  });

  // ── P1 — Pelihavainto: uudet kentät (tilanne/taksonomia/linkki_yksilo) hyväksytään (ei hasOnly-estoa) ──
  it('Valmentaja luo pelihavainnon P1-kentillä (tilanne/taksonomia/pisteet 1–5)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'ph1'),
      { tyyppi: 'adar', malli: 'tm_pelihavainto', tila: 'valmis', pisteet: { A: 2, D: 3, Act: 4, R: 2 },
        tilanne: 'peli', vastustaja: 'VPS', taksonomia_valittu: 'anticipation', taksonomia: ['anticipation', 'vision'],
        vapaa_havainto: 'luki pelin hyvin', linkki_yksilo: null, pelaajaId: PELAAJA_UID, seuraId: SEURA_A, valmentajaUid: VALM_A_UID, luotu: new Date() }
    ));
  });
  it('Valmentaja asettaa yksilö-jaksofokuksen pelihavainnosta (domeeni teknis_taktinen)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID),
      { jaksofokus: { konsepti_avain: 'y_h0', konsepti_nimi: 'Havainnointi', domeeni: 'teknis_taktinen', lahde: 'pelihavainto', kesto_vk: 4, alkoi: '2026-07-10' } }
    ));
  });
  it('Toisen seuran valmentaja EI luo pelihavaintoa (tenant-eristys)', async () => {
    const db = randomContext().firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'ph-bad'),
      { tyyppi: 'adar', tila: 'valmis', pisteet: { A: 3 }, tilanne: 'peli', luotu: new Date() }
    ));
  });

  it('Valmentaja EI kirjoita seuradokumenttia', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A), { nimi: 'Hakkeroitu' }));
  });

  it('Valmentaja EI poista pelaajaa', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(deleteDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });

  // Seurasihteeri — johtorooli lukuun, mutta EI valmennusdata-kirjoitusta
  it('Seurasihteeri lukee pelaajan', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });

  it('Seurasihteeri EI luo havaintoa (valmennusdata)', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'sih-hav'),
      { tyyppi: 'adar', narratiivi: 'Ei pitäisi onnistua', luotu: new Date() }
    ));
  });

  it('Seurasihteeri luo joukkueen (johtorooli)', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'joukkueet', 'u15'), { nimi: 'FCL U15' }));
  });

  // Testivastaava — vain testitapahtumat + testitulokset + pelaaja-update
  it('Testivastaava luo testitapahtuman', async () => {
    const db = testivastaavaContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'testitapahtumat', 'tt-new'),
      { nimi: 'Kevättesti', protokolla: 'hh_laaja' }
    ));
  });

  it('Testivastaava päivittää pelaajan pikakenttiä', async () => {
    const db = testivastaavaContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID),
      { hh_taso: 3, hh_viimeisin: { lin30m: 4.82, cmj: 28, mas: 14.2 } }
    ));
  });

  it('Testivastaava EI luo havaintoa', async () => {
    const db = testivastaavaContext(SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'tv-hav'),
      { tyyppi: 'adar', narratiivi: 'Ei saa', luotu: new Date() }
    ));
  });

  it('Testivastaava luo testituloksen', async () => {
    // Tarvitsee ensin testitapahtuman
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'seurat', SEURA_A, 'testitapahtumat', 'tt1'), { nimi: 'Koe' });
    });
    const db = testivastaavaContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'testitapahtumat', 'tt1', 'tulokset', PELAAJA_UID),
      { testit: { lin_30m: 4.92 }, kausi: '2026-kevat' }
    ));
  });

  it('Testivastaava luo historiapohja-testituloksen', async () => {
    const db = testivastaavaContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'testitulokset', '2026-05-13_hh_laaja'),
      { testit: { lin_30m: 4.92 }, lahde: 'historiapohja' }
    ));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 4c. PERMISSIO-JOUKKULUKKO (L2, turvakorjaus) — valmentaja kirjoittaa VAIN oman
//     joukkueensa pelaajiin; johto (VP/UTJ) + SA ohittavat; toinen seura estetty.
//     Vahvistaa: pelaaja.joukkueet[] ∩ valmentaja.joukkueet[] (get kayttajat/{uid}).
//     Kohteet: havainnot (ADAR) · arviointi · palautteet · pelaajadok ADAR-pikakenttä-update.
// ═══════════════════════════════════════════════════════════════════════════

describe('Permissio-joukkulukko (L2 — turvakorjaus)', () => {
  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });

  const HAV = { tyyppi: 'adar', tila: 'valmis', narratiivi: 'ADAR-havainto', luotu: new Date() };
  const ARV = { kehys: 'palloliitto', havaittu: { anticipation: 4 }, luotu: new Date() };
  const PAL = { nakyvyys: 'pelaaja', teksti: 'Hyvä kehitys', pvm: '2026-07-15' };
  const ADAR_PIKA = { adar_viimeisin: { a: 3, d: 2, ac: 2, r: 2, yht: 2.3, pvm: '2026-07-15' } };

  // (a) OMA joukkue → sallittu
  it('(a) Valmentaja luo ADAR-havainnon OMAN joukkueen pelaajaan → sallittu', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav-oma'), HAV));
  });
  it('(a) Valmentaja päivittää OMAN joukkueen pelaajan ADAR-pikakentät → sallittu', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), ADAR_PIKA));
  });
  it('(a) Valmentaja luo arvioinnin + palautteen OMAN joukkueen pelaajaan → sallittu', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointi', '2026-27'), ARV));
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'palautteet', '2026-07-15_tki'), PAL));
  });

  // (b) MUU joukkue (sama seura) → estetty
  it('(b) Valmentaja EI luo ADAR-havaintoa MUUN joukkueen pelaajaan → estetty', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'havainnot', 'hav-muu'), HAV));
  });
  it('(b) Valmentaja EI päivitä MUUN joukkueen pelaajan ADAR-pikakenttiä → estetty', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID), ADAR_PIKA));
  });
  it('(b) Valmentaja EI luo arviointia/palautetta MUUN joukkueen pelaajaan → estetty', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'arviointi', '2026-27'), ARV));
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'palautteet', '2026-07-15_tki'), PAL));
  });

  // (c) Johto (VP) ohittaa joukkuerajauksen → mikä tahansa seuran pelaaja sallittu
  it('(c) VP luo havainnon + arvioinnin MUUN joukkueen pelaajaan (johto-ohitus) → sallittu', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'havainnot', 'hav-vp'), HAV));
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'arviointi', '2026-27'), ARV));
  });
  it('(c) VP päivittää MUUN joukkueen pelaajan ADAR-pikakentät (johto-ohitus) → sallittu', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID), ADAR_PIKA));
  });

  // (d) SA → sallittu (mihin tahansa)
  it('(d) SA luo havainnon MUUN joukkueen pelaajaan → sallittu', async () => {
    const db = saContext().firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'havainnot', 'hav-sa'), HAV));
  });

  // (e) Toisen seuran valmentaja → estetty (seura-lukko ennallaan)
  it('(e) Toisen seuran valmentaja EI luo havaintoa seura A:n pelaajaan → estetty', async () => {
    const db = valmentajaContext(VALM_B_UID, SEURA_B).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav-crossclub'), HAV));
  });

  // (f) LUKU ennallaan — joukkuerajaus EI koske lukua
  it('(f) Valmentaja LUKEE MUUN joukkueen pelaajan (luku ennallaan) → sallittu', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID)));
  });
  it('(f) Valmentaja LUKEE MUUN joukkueen pelaajan havainnot (luku ennallaan) → sallittu', async () => {
    await seedHavainto();  // hav1 PELAAJA_UID:lle; luku sallittu myös eri joukkue
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1')));
  });

  // ── Talenttivalmentaja: joukkuerajauksen ohitus (PR #270) — koko oma seura, seura-lukko ennallaan ──
  // Talval EI ole onJohtoRooli:ssa, mutta ohittaa joukkulukon (vastuu ulottuu kaikkiin talentteihin/joukkueisiin).
  it('Talenttivalmentaja luo havainnon OMAN joukkueen pelaajaan → sallittu', async () => {
    const db = talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav-talval-oma'), HAV));
  });
  it('Talenttivalmentaja luo havainnon MUUN joukkueen (saman seuran) pelaajaan → sallittu', async () => {
    const db = talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'havainnot', 'hav-talval-muu'), HAV));
  });
  it('Talenttivalmentaja päivittää MUUN joukkueen pelaajan ADAR-pikakentät + arviointi/palaute → sallittu', async () => {
    const db = talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID), ADAR_PIKA));
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'arviointi', '2026-27'), ARV));
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'palautteet', '2026-07-15_tki'), PAL));
  });
  it('Toisen seuran talenttivalmentaja EI kirjoita seura A:n pelaajaan (seura-lukko) → estetty', async () => {
    const db = talenttivalmentajaContext('talval-kpv-001', SEURA_B).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav-talval-crossclub'), HAV));
  });
  it('Regressio #269: tavallinen valmentaja EI kirjoita MUUN joukkueen pelaajaan (ei ohitusta) → estetty', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'havainnot', 'hav-valm-muu-regr'), HAV));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 4b. VAIHE 4a — jaksofokus + tt_positio_aktiivinen (roolimalli §4, operatiivinen pelitavoite)
// ═══════════════════════════════════════════════════════════════════════════

describe('A13 jatko 3 — viikkohavainto: dot-polku jaksofokus.osa_arviot.<konsepti> (Masterin valmentaja + VP; Rules ennallaan)', () => {
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => {
      for (const uid of [PELAAJA_UID, PELAAJA_A2_UID]) await updateDoc(doc(c.firestore(), 'seurat', SEURA_A, 'pelaajat', uid), { jaksofokus: { konsepti_avain: 'y_h2', konsepti_nimi: 'Syöttäminen', alkoi: '2026-10-05', kesto_vk: 6 } });
    });
  });
  const ref = (db, uid) => doc(db, 'seurat', SEURA_A, 'pelaajat', uid);
  const OSA = { 'jaksofokus.osa_arviot.y_h2': { a: 2, b: 3 } };
  it('oman joukkueen valmentaja ✓ (sama kuin Aloita jakso); toisen joukkueen pelaaja samassa seurassa: Rules sallii (rajaus UI:ssa); VP ✓; toisen seuran valmentaja ✗', async () => {
    const valm = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(ref(valm, PELAAJA_UID), OSA));
    await assertSucceeds(updateDoc(ref(valm, PELAAJA_A2_UID), OSA));   // HAVAINTO: Rules (roolimalli §4, jaksofokus-allowlist) sallii valmentajalle jaksofokus-kentän koko oman seuran pelaajille → joukkuerajaus on UI:n (tmPelaajaOikeus) ja pidetään siellä; Rules ei muutu
    await assertSucceeds(updateDoc(ref(vpContext(SEURA_A).firestore(), PELAAJA_A2_UID), OSA));
    await assertFails(updateDoc(ref(valmentajaContext(VALM_B_UID, SEURA_B).firestore(), PELAAJA_UID), OSA));
    await testEnv.withSecurityRulesDisabled(async (c) => { expect((await getDoc(ref(c.firestore(), PELAAJA_UID))).data().jaksofokus.osa_arviot.y_h2).toEqual({ a: 2, b: 3 }); });
  });
});

describe('A13 jatko 4 (D108) — osa_havainnot.<konsepti>.<koodi>.<uid> (v3.79: vain sisainen/tiedot.jaksofokus_sisainen; pelaajadokumentin jaksofokus.<A> hylätään kaikilta)', () => {
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { await updateDoc(doc(c.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: { konsepti_avain: 'y_h2', konsepti_nimi: 'Syöttäminen', alkoi: '2026-10-05', kesto_vk: 6 } }); });
  });
  const ref = (db) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID);
  const sis = (db) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'sisainen', 'tiedot');
  const H = (uid, rooli) => ({ arvo: 2, pvm: '2026-10-09', rooli: rooli || 'valmentaja' });
  const sisRivi = (uid, rooli) => ({ seuraId: SEURA_A, paivitetty: '2026-10-09T10:00:00.000Z', jaksofokus_sisainen: { osa_havainnot: { y_h2: { a: { [uid]: H(uid, rooli) } } } } });
  it('henkilökunta kirjoittaa OMAN uid:nsä alle sisainen/tiedot:iin: oman joukkueen valmentaja ✓, VP ✓; pelaaja ✗, toisen seuran valmentaja ✗; pelaajadokumentin dot-polku hylätään kaikilta (v3.79)', async () => {
    await assertSucceeds(setDoc(sis(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), sisRivi(VALM_A_UID), { merge: true }));
    await assertSucceeds(setDoc(sis(vpContext(SEURA_A).firestore()), sisRivi('vp-uid', 'vp'), { merge: true }));
    await assertFails(setDoc(sis(pelaajaItseContext().firestore()), sisRivi(PELAAJA_UID), { merge: true }));
    await assertFails(setDoc(sis(valmentajaContext(VALM_B_UID, SEURA_B).firestore()), sisRivi(VALM_B_UID), { merge: true }));
    await testEnv.withSecurityRulesDisabled(async (c) => { const jf = (await getDoc(sis(c.firestore()))).data().jaksofokus_sisainen; expect(Object.keys(jf.osa_havainnot.y_h2.a).sort()).toEqual(['vp-uid', VALM_A_UID].sort()); });
    // v3.79: sama A-osa pelaajadokumenttiin hylätään (myös VP ja SA); B-osa (osa_arviot) toimii kuten ennen
    await assertFails(updateDoc(ref(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), { ['jaksofokus.osa_havainnot.y_h2.a.' + VALM_A_UID]: H(VALM_A_UID) }));
    await assertFails(updateDoc(ref(vpContext(SEURA_A).firestore()), { 'jaksofokus.osa_havainnot.y_h2.a.vp-uid': H('vp-uid', 'vp') }));
    await assertFails(updateDoc(ref(saContext().firestore()), { 'jaksofokus.osa_havainnot.y_h2.a.sa': H('sa', 'vp') }));
    await assertSucceeds(updateDoc(ref(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), { 'jaksofokus.osa_arviot.y_h2': { a: 2 } }));
  });
  it('B2c: viikkohistoria jaksofokus_sisainen.osa_havainnot_vk.<konsepti>.<koodi>.<vvvv-Www>.<uid>.{arvo,pvm,rooli}: sama kirjoittajajoukko kuin osa_havainnot — valmentaja ✓, VP ✓, pelaaja ✗, toisen seuran valmentaja ✗; pelaajadokumenttiin ✗ (v3.79)', async () => {
    const vk = (uid, rooli) => ({ seuraId: SEURA_A, jaksofokus_sisainen: { osa_havainnot_vk: { y_h2: { a: { '2026-W43': { [uid]: { arvo: 2, pvm: '2026-10-19', rooli } } } } }, osa_havainnot: { y_h2: { a: { [uid]: { arvo: 2 } } } } } });
    await assertSucceeds(setDoc(sis(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), vk(VALM_A_UID, 'valmentaja'), { merge: true }));
    await assertSucceeds(setDoc(sis(vpContext(SEURA_A).firestore()), vk('vp-uid', 'vp'), { merge: true }));
    await assertFails(setDoc(sis(pelaajaItseContext().firestore()), vk(PELAAJA_UID, 'valmentaja'), { merge: true }));
    await assertFails(setDoc(sis(valmentajaContext(VALM_B_UID, SEURA_B).firestore()), vk(VALM_B_UID, 'valmentaja'), { merge: true }));
    await testEnv.withSecurityRulesDisabled(async (c) => { const jf = (await getDoc(sis(c.firestore()))).data().jaksofokus_sisainen; expect(Object.keys(jf.osa_havainnot_vk.y_h2.a['2026-W43']).sort()).toEqual(['vp-uid', VALM_A_UID].sort()); expect(jf.osa_havainnot_vk.y_h2.a['2026-W43'][VALM_A_UID]).toEqual({ arvo: 2, pvm: '2026-10-19', rooli: 'valmentaja' }); });
    await assertFails(updateDoc(ref(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), { ['jaksofokus.osa_havainnot_vk.y_h2.a.2026-W43.' + VALM_A_UID + '.arvo']: 2 }));
  });
  it('HAVAINTO: toisen uid:n rivin kirjoitusta ei voi estää Rulesissa kohtuudella (sisäkkäiset avaimet tuntemattomia: konsepti × koodi × uid; Rules ei silmukoi) → rajaus on kirjoitusytimessä (tmKtTallennaOsaArvio kirjoittaa vain auth.uid:n alle, testattu libissä); sisainen/tiedot:ssa sama nykytila', async () => {
    const valm = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(sis(valm), sisRivi('jonkun-toisen-uid', 'vp'), { merge: true }));   // dokumentoi nykytila
  });
});

describe('Vaihe 4a — jaksofokus / tt_positio_aktiivinen (§4 roolimalli)', () => {
  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });
  const JF = { konsepti_avain: 'y_h2', konsepti_nimi: 'SYÖTTÄMINEN', kesto_vk: 4, lahde: 'valmentaja', alkoi: '2026-07-07' };

  it('Valmentaja (oma seura) asettaa jaksofokuksen', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF }));
  });
  it('Talenttivalmentaja (oma seura) asettaa jaksofokuksen', async () => {
    const db = talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF }));
  });
  // Piirrokset Vaihe 1 · B2 (v3.14) — TOISSIJAINEN pelipaikka: sama portti kuin ensisijaisella.
  it('Valmentaja asettaa tt_positio_toissijainen (sama kenttäomistajuus kuin 1°)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID),
      { tt_positio_aktiivinen: 'KY', tt_positio_toissijainen: 'KK' }));
  });
  it('VP asettaa tt_positio_toissijainen', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { tt_positio_toissijainen: 'LA' }));
  });
  it('fysioterapeutti EI saa tt_positio_toissijainen-kenttää (allowlist = jaksofokus + historia)', async () => {
    const db = testEnv.authenticatedContext('fysio-fcl-001', { rooli: 'fysioterapeutti', seuraId: SEURA_A }).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF }));
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { tt_positio_toissijainen: 'KK' }));
  });
  it('toisen seuran valmentaja EI aseta tt_positio_toissijainen (tenant-eristys)', async () => {
    const db = valmentajaContext('valm-kpv-001', SEURA_B).firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { tt_positio_toissijainen: 'KK' }));
  });

  it('VP (oma seura) asettaa jaksofokuksen + tt_positio_aktiivinen (talenttihallinta)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF, tt_positio_aktiivinen: 'T' }));
  });
  it('Seurasihteeri (johto) asettaa VAIN jaksofokus/tt_positio (field-level-klausuuli)', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { tt_positio_aktiivinen: 'KK' }));
  });
  it('Seurasihteeri EI pääse muihin kenttiin jaksofokuksen ohella (hasOnly-rajaus)', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF, flei_viimeisin: 99 }));
  });
  it('Toisen seuran valmentaja EI aseta jaksofokusta (tenant-eristys)', async () => {
    const db = randomContext().firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF }));
  });
  it('Pelaaja EI aseta jaksofokusta (ei sallituissa avaimissa)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF }));
  });
  it('Huoltaja EI aseta jaksofokusta', async () => {
    const db = huoltajaContext().firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF }));
  });

  // ── Vaihe 6 — jakson sulku: jaksofokus_historia append (sama kenttäomistajuus) ──
  const HIST = [{ domeeni: 'teknis_taktinen', konsepti_avain: 'y_h2', konsepti_nimi: 'SYÖTTÄMINEN', harjoituksia: 3, tulos: 'parani', media: [] }];
  it('Valmentaja sulkee jakson: jaksofokus + jaksofokus_historia yhdessä (field-level)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF, jaksofokus_historia: HIST }));
  });
  it('Talenttivalmentaja kirjoittaa jaksofokus_historian', async () => {
    const db = talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus_historia: HIST }));
  });
  it('VP sulkee jakson (oversight)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF, jaksofokus_historia: HIST }));
  });
  // HUOM: valmentajalla on jo koko-dokin update (onOmanSeuranValmentaja) → hasOnly-rajaus ei
  // koske häntä; yhdistelmäkirjoitus onnistuu designin mukaan. Field-level-klausuulin lisäarvo
  // on seurasihteerille (johtorooli ILMAN broad valmennusdata-writeä) — sama kuvio kuin
  // PR #115:n "Seurasihteeri EI pääse muihin kenttiin jaksofokuksen ohella" -testissä.
  it('Seurasihteeri kirjoittaa jaksofokus_historian field-level (hasOnly sallii)', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF, jaksofokus_historia: HIST }));
  });
  it('Seurasihteeri EI kirjoita jaksofokus_historiaa + kiellettyä kenttää yhdessä (hasOnly)', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus_historia: HIST, flei_viimeisin: 88 }));
  });
  it('Toisen seuran valmentaja EI kirjoita jaksofokus_historiaa (tenant-eristys)', async () => {
    const db = randomContext().firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus_historia: HIST }));
  });

  // ── R6.0b — jaksofokuksen vaihto Master_v16:ssa: YKSI update(): jaksofokus (korvaa) + jaksofokus_historia arrayUnion(ISO-rivi, sulkutapa:'korvattu') ──
  const ARKISTORIVI = { domeeni: 'teknis_taktinen', konsepti_avain: 'y_edellinen', konsepti_nimi: 'Edellinen', alkoi: '2026-09-01T08:00:00.000Z', paattyi: '2026-10-05T12:00:00.000Z',
    harjoituksia: 0, tulos: null, media: [], lahde_seuraava: 'valmentaja', suljettu: '2026-10-05T12:00:00.000Z', sulkutapa: 'korvattu' };
  it('R6.0b: valmentaja (oma seura) päivittää jaksofokus + jaksofokus_historia (arrayUnion) update():lla', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF, jaksofokus_historia: FS_MOD.arrayUnion(ARKISTORIVI) }));
  });
  it('R6.0b: toinen arrayUnion ei ylikirjoita aiempia rivejä (additiivinen); jaksofokus korvautuu kokonaan', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const ref = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID);
    await assertFails(updateDoc(ref, { jaksofokus: Object.assign({}, JF, { poikkeama: true }) }));   // v3.79: poikkeama on A-osa → vain sisainen/tiedot.jaksofokus_sisainen
    await assertSucceeds(updateDoc(ref, { jaksofokus: Object.assign({}, JF, { domeeni: 'teknis_taktinen' }), jaksofokus_historia: FS_MOD.arrayUnion(ARKISTORIVI) }));
    await assertSucceeds(updateDoc(ref, { jaksofokus: JF, jaksofokus_historia: FS_MOD.arrayUnion(Object.assign({}, ARKISTORIVI, { konsepti_avain: 'y_toinen', alkoi: '2026-10-05T12:00:00.000Z' })) }));
    const d = (await getDoc(ref)).data();
    expect(d.jaksofokus_historia.map((r) => r.konsepti_avain)).toEqual(['y_edellinen', 'y_toinen']);
    expect(d.jaksofokus.domeeni).toBeUndefined();   // update() korvasi kartan (set-merge olisi jättänyt jäänteen)
  });
  it('R6.0b: VP päivittää samalla tavalla; toisen seuran valmentaja EI saa (tenant-eristys) — fokus + historia', async () => {
    await assertSucceeds(updateDoc(doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF, jaksofokus_historia: FS_MOD.arrayUnion(ARKISTORIVI) }));
    const muu = randomContext().firestore();
    await assertFails(updateDoc(doc(muu, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF, jaksofokus_historia: FS_MOD.arrayUnion(ARKISTORIVI) }));
  });
  it('R6.0b: pelaaja/huoltaja EI kirjoita jaksofokus_historiaa arrayUnionilla', async () => {
    await assertFails(updateDoc(doc(pelaajaItseContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus_historia: FS_MOD.arrayUnion(ARKISTORIVI) }));
    await assertFails(updateDoc(doc(huoltajaContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus_historia: FS_MOD.arrayUnion(ARKISTORIVI) }));
  });
  it('R6.0b: seurasihteeri (hasOnly): jaksofokus + historia sallittu, mutta + kielletty kenttä ei', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF, jaksofokus_historia: FS_MOD.arrayUnion(ARKISTORIVI) }));
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF, jaksofokus_historia: FS_MOD.arrayUnion(ARKISTORIVI), flei_viimeisin: 1 }));
  });

  // ── R6.1c — VP:n osapäivitykset dot-poluilla (jaksofokus.osa_arviot.<konsepti> / jaksofokus.linkitetyt + FieldValue.delete) + V8 arrayUnion ──
  it('R6.1c: VP + valmentaja päivittävät jaksofokus.osa_arviot.<konsepti> dot-polulla (muu jaksofokus koskematon); A-osat (linkitetyt, onnistumiskriteeri) sisainen/tiedot.jaksofokus_sisainen:iin, poisto FieldValue.delete():llä; pelaajadokumenttiin A-osa ✗ (v3.79)', async () => {
    for (const ctx of [vpContext(SEURA_A), valmentajaContext(VALM_A_UID, SEURA_A)]) {
      const db = ctx.firestore(), ref = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), sis = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'sisainen', 'tiedot');
      await assertSucceeds(updateDoc(ref, { jaksofokus: Object.assign({}, JF, { osa_arviot: { y_h2: { a: 2 } } }) }));
      await assertSucceeds(setDoc(sis, { seuraId: SEURA_A, jaksofokus_sisainen: { linkitetyt: [{ domeeni: 'fyysinen', konsepti_avain: 'fy_nopeus' }] } }, { merge: true }));
      await assertSucceeds(updateDoc(ref, { 'jaksofokus.osa_arviot.y_h2': { a: 2, b: 3 } }));
      await assertSucceeds(updateDoc(sis, { 'jaksofokus_sisainen.linkitetyt': FS_MOD.deleteField(), 'jaksofokus_sisainen.onnistumiskriteeri': 'uusi', seuraId: SEURA_A }));
      await assertFails(updateDoc(ref, { 'jaksofokus.onnistumiskriteeri': 'uusi' }));
      await assertFails(updateDoc(ref, { 'jaksofokus.linkitetyt': [{ domeeni: 'fyysinen', konsepti_avain: 'fy_nopeus' }] }));
      const d = (await getDoc(ref)).data(), ds = (await getDoc(sis)).data();
      expect(d.jaksofokus.osa_arviot.y_h2).toEqual({ a: 2, b: 3 }); expect(d.jaksofokus.konsepti_avain).toBe('y_h2');
      expect(ds.jaksofokus_sisainen.linkitetyt).toBeUndefined();   // poisto onnistui (set-merge ei olisi poistanut)
      expect(ds.jaksofokus_sisainen.onnistumiskriteeri).toBe('uusi');
      expect(d.jaksofokus.onnistumiskriteeri).toBeUndefined();
    }
  });
  it('R6.1c: toisen seuran valmentaja, pelaaja ja huoltaja EIVÄT päivitä jaksofokuksen dot-polkuja; seurasihteeri hasOnly: sallittu, mutta + kielletty kenttä ei', async () => {
    await assertFails(updateDoc(doc(randomContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { 'jaksofokus.osa_arviot.y_h2': { a: 1 } }));
    await assertFails(updateDoc(doc(pelaajaItseContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { 'jaksofokus.osa_arviot.y_h2': { a: 1 } }));
    await assertFails(updateDoc(doc(huoltajaContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { 'jaksofokus.osa_arviot.y_h2': { a: 1 } }));
    const sih = sihteeriContext(SEURA_A).firestore(), r = doc(sih, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID);
    await assertSucceeds(updateDoc(r, { 'jaksofokus.osa_arviot.y_h2': { a: 1 } }));
    await assertFails(updateDoc(r, { 'jaksofokus.osa_arviot.y_h2': { a: 1 }, flei_viimeisin: 1 }));
  });
  it('R6.1c V8: jakson sulku — jaksofokus null + jaksofokus_historia arrayUnion(sulkurivi sulkutapa suljettu) update():lla; aiemmat rivit säilyvät', async () => {
    const db = vpContext(SEURA_A).firestore(), ref = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID);
    await assertSucceeds(updateDoc(ref, { jaksofokus: JF, jaksofokus_historia: FS_MOD.arrayUnion(ARKISTORIVI) }));
    await assertSucceeds(updateDoc(ref, { jaksofokus: null, jaksofokus_historia: FS_MOD.arrayUnion(Object.assign({}, ARKISTORIVI, { konsepti_avain: 'y_h2', sulkutapa: 'suljettu', tulos: 'parani', arvio_vp: 3, arvioija_rooli: 'vp' })) }));
    const d = (await getDoc(ref)).data();
    expect(d.jaksofokus).toBeNull(); expect(d.jaksofokus_historia.map((r2) => r2.sulkutapa)).toEqual(['korvattu', 'suljettu']);
  });
  // ── Vaihe 7 (v3.11) — fysioterapeutti: fyysisen jakson sulku (jaksofokus + jaksofokus_historia, EI tt_positio) ──
  const JF_FYYS = { konsepti_avain: 'fy_nopeus', konsepti_nimi: 'Nopeus', domeeni: 'fyysinen', lahde: 'silta_d1', kesto_vk: 4, alkoi: '2026-07-09' };
  it('Fysioterapeutti (oma seura) sulkee fyysisen jakson: jaksofokus + jaksofokus_historia', async () => {
    const db = fysioterapeuttiContext('fysio-fcl-001', SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF_FYYS, jaksofokus_historia: HIST }));
  });
  it('Fysioterapeutti + kielletty kenttä (flei_viimeisin) yhdessä → estetty (hasOnly)', async () => {
    const db = fysioterapeuttiContext('fysio-fcl-001', SEURA_A).firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF_FYYS, flei_viimeisin: 42 }));
  });
  it('Fysioterapeutti EI kirjoita tt_positio_aktiivinen (ei kuulu roolille)', async () => {
    const db = fysioterapeuttiContext('fysio-fcl-001', SEURA_A).firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { tt_positio_aktiivinen: 'T' }));
  });
  it('Toisen seuran fysioterapeutti EI kirjoita jaksofokusta (tenant-eristys)', async () => {
    const db = fysioterapeuttiContext('fysio-kpv-001', 'kpv').firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { jaksofokus: JF_FYYS, jaksofokus_historia: HIST }));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 5. HUOLTAJA — lukee lapsen datan huoltajaEmail-matchilla
// ═══════════════════════════════════════════════════════════════════════════

describe('Huoltaja (vanhempi)', () => {
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await seedHavainto();
    await seedKehu();
  });

  it('Huoltaja lukee oman lapsen pelaajadokumentin', async () => {
    const db = huoltajaContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });

  it('Huoltaja lukee oman lapsen havainnot', async () => {
    const db = huoltajaContext().firestore();
    await assertSucceeds(getDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1')
    ));
  });

  it('Huoltaja lukee oman lapsen kehut', async () => {
    const db = huoltajaContext().firestore();
    await assertSucceeds(getDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kehut', 'kehu1')
    ));
  });

  it('Huoltaja luo kehun lapselle', async () => {
    const db = huoltajaContext().firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kehut', 'kehu-new'),
      { emoji: '⭐', teksti: 'Hienoa!', lahettaja: 'Vanhempi', luotu: new Date(), nahty: false }
    ));
  });

  it('Huoltaja EI lue toisen lapsen dataa', async () => {
    const db = huoltajaContext().firestore();
    await assertFails(getDoc(
      doc(db, 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID)
    ));
  });

  it('Huoltaja EI luo havaintoa (valmennusdata)', async () => {
    const db = huoltajaContext().firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav-huolt'),
      { tyyppi: 'adar', narratiivi: 'Vanhemman injektio', luotu: new Date() }
    ));
  });

  // U12-huoltaja kirjaa lapselle (PÄÄTÖS 2)
  it('Huoltaja kirjaa U12-lapselle kun lahde=vanhempi', async () => {
    const db = huoltajaContext().firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kirjaukset', '2026-06-07'),
      { tyyppi: 'T', tehty: true, kesto_min: 20, lahde: 'vanhempi', luotu: new Date() }
    ));
  });

  it('Huoltaja EI kirjaa U12-lapselle kun lahde != vanhempi', async () => {
    const db = huoltajaContext().firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kirjaukset', '2026-06-07'),
      { tyyppi: 'T', tehty: true, kesto_min: 20, lahde: 'valmentaja', luotu: new Date() }
    ));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 6. VIESTIT — lähettäjä/vastaanottaja-isolaatio
// ═══════════════════════════════════════════════════════════════════════════

describe('Viestit', () => {
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await seedViesti();
  });

  it('Vastaanottaja (valmentaja) lukee viestin', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'viestit', 'viesti1')));
  });

  it('Lähettäjä (VP) lukee viestin', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'viestit', 'viesti1')));
  });

  it('Muu valmentaja samasta seurasta EI lue viestiä (ei johtorooli)', async () => {
    const otherValm = testEnv.authenticatedContext('valm-other', {
      rooli: 'valmentaja', seuraId: SEURA_A,
    });
    const db = otherValm.firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'viestit', 'viesti1')));
  });

  it('VP luo viestin omalla lahettajaUid:lla', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'viestit', 'viesti-new'),
      { lahettajaUid: VP_A_UID, vastaanottajaUid: VALM_A_UID, teksti: 'Uusi', aika: new Date(), luettu: false }
    ));
  });

  it('A5-jälki: VP EI luo viestiä ISO-string-aika:lla (vartija)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'viestit', 'aika-iso'),
      { lahettajaUid: VP_A_UID, vastaanottajaUid: VALM_A_UID, teksti: 'x', aika: new Date().toISOString(), luettu: false }
    ));
  });

  it('A5-jälki: VP luo viestin Timestamp-aika:lla', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'viestit', 'aika-ts'),
      { lahettajaUid: VP_A_UID, vastaanottajaUid: VALM_A_UID, teksti: 'x', aika: new Date(), luettu: false }
    ));
  });

  it('EI luo viestiä toisen nimiin (lahettajaUid != uid)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'viestit', 'viesti-spoof'),
      { lahettajaUid: 'someone-else', vastaanottajaUid: VALM_A_UID, teksti: 'Huijaus', aika: new Date() }
    ));
  });

  it('Vastaanottaja päivittää viestin (luettu-merkintä)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'viestit', 'viesti1'),
      { luettu: true }
    ));
  });

  it('Lähettäjä EI päivitä viestiä (vain vastaanottaja)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'viestit', 'viesti1'),
      { luettu: true }
    ));
  });

  it('Vain SA poistaa viestin', async () => {
    await seedAdminDoc();
    const vpDb = vpContext(SEURA_A).firestore();
    await assertFails(deleteDoc(doc(vpDb, 'seurat', SEURA_A, 'viestit', 'viesti1')));

    const saDb = saContext().firestore();
    await assertSucceeds(deleteDoc(doc(saDb, 'seurat', SEURA_A, 'viestit', 'viesti1')));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 7. KEHUT — perheen yksityisyys
// ═══════════════════════════════════════════════════════════════════════════

describe('Kehut — perheen yksityisyys', () => {
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await seedKehu();
  });

  it('Valmentaja EI lue kehuja (pedagoginen suoja)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(getDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kehut', 'kehu1')
    ));
  });

  it('VP EI lue kehuja', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertFails(getDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kehut', 'kehu1')
    ));
  });

  it('SA lukee kehun', async () => {
    await seedAdminDoc();
    const db = saContext().firestore();
    await assertSucceeds(getDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kehut', 'kehu1')
    ));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 8. KALENTERI — field-level update rajoitus valmentajalle (v3.4)
// ═══════════════════════════════════════════════════════════════════════════

describe('Kalenteri (v3.5 — omistajuus + läsnäolo)', () => {
  // kal1 = MUIDEN tapahtuma (ei luoja_uid:tä VALM_A:lle) · kal_own = VALM_A:n OMA tapahtuma
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1'), {
        tyyppi: 'testi', nimi: 'Syyskoe', pvm: '2026-09-15',
        joukkue: 'FCL U12', tila: 'suunniteltu', poistettu: false,
      });
      await setDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal_own'), {
        tyyppi: 'harjoitus', nimi: 'Oma treeni', pvm: '2026-09-16',
        joukkue: 'FCL U12', tila: 'suunniteltu', poistettu: false,
        luoja_uid: VALM_A_UID,
      });
    });
  });

  // ── P7-c.1: anon-luku (PIN-pelaaja/vanhempi näkee seuran aikataulun) ──
  // ── v3.55 (B4): pelaaja ja huoltaja EIVÄT lue kalenteria suoraan — vain callable haePelaajanKalenteri ──
  it('v3.55: pelaaja EI lue kalenteridokumenttia (get) eikä kokoelmaa (list)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1')));
    await assertFails(getDocs(collection(db, 'seurat', SEURA_A, 'kalenteri')));
    await assertFails(getDocs(query(collection(db, 'seurat', SEURA_A, 'kalenteri'), where('joukkue', '==', 'FCL U12'))));
  });
  it('v3.55: huoltaja (vahvistettu email) EI lue kalenteria; toisen seuran pelaaja ei myöskään', async () => {
    const h = testEnv.authenticatedContext(HUOLTAJA_UID, { email: 'huoltaja@test.fi', email_verified: true }).firestore();
    await assertFails(getDoc(doc(h, 'seurat', SEURA_A, 'kalenteri', 'kal1'))); await assertFails(getDocs(collection(h, 'seurat', SEURA_A, 'kalenteri')));
    await assertFails(getDoc(doc(pelaajaContext(SEURA_B, PELAAJA_B_UID).firestore(), 'seurat', SEURA_A, 'kalenteri', 'kal1')));
  });
  it('v3.55: henkilökunta (valmentaja, VP) ja SA lukevat kalenterin ennallaan; toisen seuran henkilökunta ei', async () => {
    await assertSucceeds(getDoc(doc(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'seurat', SEURA_A, 'kalenteri', 'kal1')));
    await assertSucceeds(getDocs(collection(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'seurat', SEURA_A, 'kalenteri')));
    await assertFails(getDoc(doc(valmentajaContext(VALM_B_UID, SEURA_B).firestore(), 'seurat', SEURA_A, 'kalenteri', 'kal1')));
  });
  it('v3.55: pelaaja kirjoittaa OMAN saatavuutensa ennallaan, ei toisen; lukee vain oman lasnaolijat-dokumentin', async () => {
    const db = pelaajaItseContext().firestore();
    const oma = doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID);
    await assertSucceeds(setDoc(oma, { saatavuus: 'tulossa', rooli: 'pelaaja', paivitetty: new Date().toISOString() }, { merge: true }));
    await assertSucceeds(getDoc(oma));
    await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_A2_UID), { saatavuus: 'tulossa', rooli: 'pelaaja', paivitetty: 'x' }, { merge: true }));
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_A2_UID)));
  });

  // ── v3.55 (B4): huoltajan saatavuusvastaus ──
  describe('huoltajan RSVP (lasnaolijat)', () => {
    const HUOLT = (x) => testEnv.authenticatedContext(HUOLTAJA_UID, Object.assign({ email: 'huoltaja@test.fi', email_verified: true }, x || {})).firestore();
    const LAPSI = (db) => doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID);
    const RSVP = (x) => Object.assign({ saatavuus: 'tulossa', rooli: 'huoltaja', paivitetty: new Date().toISOString() }, x || {});
    const suostumus = async (tila) => testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { suostumusTila: tila }, { merge: true }); });
    beforeEach(async () => { await suostumus('annettu'); });
    it('vahvistettu huoltaja + suostumus annettu: create ✓, päivitys (merge) ✓ ja lukee lapsen dokumentin', async () => {
      const db = HUOLT();
      await assertSucceeds(setDoc(LAPSI(db), RSVP(), { merge: true }));
      await assertSucceeds(setDoc(LAPSI(db), RSVP({ saatavuus: 'estynyt' }), { merge: true }));
      await assertSucceeds(getDoc(LAPSI(db)));
    });
    it('päivitys ei koske henkilökunnan `tila`-kenttää (se säilyy), mutta huoltaja ei voi muuttaa sitä', async () => {
      await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(LAPSI(c.firestore()), { tila: 'paikalla', saatavuus: 'estynyt', rooli: 'huoltaja' }); });
      const db = HUOLT();
      await assertSucceeds(setDoc(LAPSI(db), RSVP(), { merge: true }));   // diff = vain saatavuus/paivitetty
      await assertFails(setDoc(LAPSI(db), RSVP({ tila: 'poissa' }), { merge: true }));
    });
    it('rooli pakotetaan: "pelaaja" / "vanhempi" / puuttuva rooli → hylkäys', async () => {
      const db = HUOLT();
      await assertFails(setDoc(LAPSI(db), RSVP({ rooli: 'pelaaja' }), { merge: true }));
      await assertFails(setDoc(LAPSI(db), RSVP({ rooli: 'vanhempi' }), { merge: true }));
      const { rooli, ...ilman } = RSVP(); await assertFails(setDoc(LAPSI(db), ilman, { merge: true }));
    });
    it('suostumus: ei annettu / odottaa / pilotti / puuttuu → hylkäys', async () => {
      for (const t of ['odottaa', 'pilotti']) { await suostumus(t); await assertFails(setDoc(LAPSI(HUOLT()), RSVP(), { merge: true })); }
      await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { suostumusTila: deleteField() }, { merge: true }); });
      await assertFails(setDoc(LAPSI(HUOLT()), RSVP(), { merge: true }));
    });
    it('vahvistamaton sähköposti (email_verified false / puuttuu) → hylkäys', async () => {
      await assertFails(setDoc(LAPSI(HUOLT({ email_verified: false })), RSVP(), { merge: true }));
      await assertFails(setDoc(LAPSI(testEnv.authenticatedContext(HUOLTAJA_UID, { email: 'huoltaja@test.fi' }).firestore()), RSVP(), { merge: true }));
    });
    it('väärä huoltaja (toinen sähköposti, toisen lapsen huoltaja) → hylkäys; ei toisen lapsen dokumenttiin', async () => {
      await assertFails(setDoc(LAPSI(HUOLT({ email: 'muu@test.fi' })), RSVP(), { merge: true }));
      await assertFails(setDoc(doc(HUOLT(), 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_A2_UID), RSVP(), { merge: true }));   // PELAAJA_A2:n huoltaja on muu@test.fi
    });
    it('kenttärajaus ja arvot: ylimääräinen kenttä (create), tuntematon saatavuus, tyhjä → hylkäys', async () => {
      const db = HUOLT();
      await assertFails(setDoc(LAPSI(db), RSVP({ tila: 'paikalla' })));   // create ylimääräisellä kentällä
      await assertFails(setDoc(LAPSI(db), RSVP({ saatavuus: 'ehkä' }), { merge: true }));
      await assertFails(setDoc(LAPSI(db), RSVP({ saatavuus: '' }), { merge: true }));
    });
    it('huoltaja ei voi poistaa eikä lukea kalenteria; anonyymi ei kirjoita', async () => {
      const db = HUOLT();
      await assertSucceeds(setDoc(LAPSI(db), RSVP(), { merge: true }));
      await assertFails(deleteDoc(LAPSI(db)));
      await assertFails(setDoc(LAPSI(unauthContext().firestore()), RSVP(), { merge: true }));
    });
  });

  it('Pelaaja lukee kalenterin läsnäolijat (P7-c.1)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID)));
  });

  // ── Field-level MUIDEN tapahtumaan ──
  it('Valmentaja EI voi kirjoittaa muistiinpanot-kenttää muiden tapahtumaan (v3.52; muistiinpanot vain henkilokunta-alikokoelmaan)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1'),
      { muistiinpanot: 'Hyvin meni', paivitetty: new Date().toISOString(), muokkaaja_uid: VALM_A_UID }
    ));
  });

  it('Valmentaja päivittää läsnäolo-koosteen muiden tapahtumaan (field-level, sallittu)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1'),
      { lasnaolo_kooste: { paikalla: 8, myohassa: 1, poissa: 2 }, paivitetty: new Date().toISOString(), muokkaaja_uid: VALM_A_UID }
    ));
  });

  it('Valmentaja kirjaa session-RPE:n muiden tapahtumaan (field-level v3.6, sallittu)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1'),
      { valmentaja_rpe: 7, valmentaja_rpe_pvm: new Date().toISOString(), paivitetty: new Date().toISOString(), muokkaaja_uid: VALM_A_UID }
    ));
  });

  it('Valmentaja EI päivitä muiden tapahtuman nimeä (kielletty kenttä)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1'),
      { nimi: 'Muutettu nimi' }
    ));
  });

  it('Valmentaja EI soft-deletoi MUIDEN tapahtumaa', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1'),
      { poistettu: true, poistettu_uid: VALM_A_UID, poistettu_pvm: new Date().toISOString() }
    ));
  });

  // ── Täysi muokkaus OMAAN tapahtumaan ──
  it('Valmentaja muokkaa OMAN tapahtuman nimen + ajan (täysi, sallittu)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal_own'),
      { nimi: 'Päivitetty treeni', alkaa: '18:00', paikka: 'Halli 2' }
    ));
  });

  it('Valmentaja soft-deletoi OMAN tapahtuman (poistettu=true)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal_own'),
      { poistettu: true, poistettu_uid: VALM_A_UID, poistettu_pvm: new Date().toISOString() }
    ));
  });

  it('Toinen valmentaja EI muokkaa muiden tapahtuman nimeä (vain field-level)', async () => {
    const db = valmentajaContext('valm-fcl-002', SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal_own'),
      { nimi: 'Kaapattu' }
    ));
  });

  // ── Johto ──
  it('VP päivittää minkä tahansa kentän', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1'),
      { nimi: 'Uusi nimi', joukkue: 'FCL U13' }
    ));
  });

  // ── Luonti (luoja_uid pakollinen valmentajalta) ──
  it('Valmentaja luo tapahtuman luoja_uid == oma uid (sallittu)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal-new'),
      { tyyppi: 'harjoitus', nimi: 'Aamu', pvm: '2026-09-16', luoja_uid: VALM_A_UID, poistettu: false }
    ));
  });

  it('Valmentaja EI luo tapahtumaa toisen luoja_uid:llä', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal-bad'),
      { tyyppi: 'harjoitus', nimi: 'Väärä', pvm: '2026-09-16', luoja_uid: 'joku-muu' }
    ));
  });

  it('Talenttivalmentaja luo talenttileirin (luoja_uid == oma uid)', async () => {
    const db = talenttivalmentajaContext('talentti-fcl-001', SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal-tal'),
      { tyyppi: 'talenttileiri', nimi: 'Talenttitreeni', pvm: '2026-09-20', luoja_uid: 'talentti-fcl-001', poistettu: false }
    ));
  });

  it('Valmentaja EI hard-deletoi tapahtumaa', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(deleteDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1')));
  });

  // ── Vaihe 4d — treeniteema (additiivinen kenttä harjoitustapahtumassa) ──
  it('Valmentaja luo harjoituksen treeniteemalla (luonti, luoja_uid == oma uid)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal-teema'),
      { tyyppi: 'harjoitus', nimi: 'Kuljetusteema', pvm: '2026-09-18', luoja_uid: VALM_A_UID, poistettu: false,
        treeniteema: { tyyppi: 'yksilo_konsepti', avain: 'y_h0', nimi: 'Kuljetus ahtaassa', koodi: 'Y-H0', lahde: 'teemakeskittyma', pelaajat_id: [PELAAJA_UID] } }
    ));
  });

  it('Valmentaja muokkaa OMAN tapahtuman treeniteeman (täysi, sallittu)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal_own'),
      { treeniteema: { tyyppi: 'joukkue_teema', avain: 'j_h1', nimi: 'Rakentaminen', koodi: 'J-H1', lahde: 'manuaalinen', pelaajat_id: [] } }
    ));
  });

  it('Valmentaja EI aseta treeniteemaa MUIDEN tapahtumaan (field-level ei salli)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1'),
      { treeniteema: { tyyppi: 'yksilo_konsepti', avain: 'y_h0', nimi: 'X', koodi: 'Y-H0', lahde: 'manuaalinen', pelaajat_id: [] } }
    ));
  });

  it('VP asettaa treeniteeman mihin tahansa tapahtumaan (oversight)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1'),
      { treeniteema: { tyyppi: 'yksilo_konsepti', avain: 'y_h1', nimi: 'Syöttö', koodi: 'Y-H1', lahde: 'jaksofokus', pelaajat_id: [] } }
    ));
  });

  // ── Läsnäolijat ──
  it('Valmentaja merkitsee pelaajan läsnäolon (osallistujaId = pelaaja)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID),
      { tila: 'paikalla', merkitsija_uid: VALM_A_UID, merkitty: new Date().toISOString() }
    ));
  });

  it('Toisen seuran valmentaja EI merkitse läsnäoloa', async () => {
    const db = valmentajaContext(VALM_B_UID, 'kpv').firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID),
      { tila: 'paikalla', merkitsija_uid: VALM_B_UID }
    ));
  });

  // ── P7-c.3 + RSVP-erotus: anon (PIN-pelaaja/vanhempi) ilmoittaa oman SAATAVUUTENSA — vain saatavuus/rooli/paivitetty ──
  it('Pelaaja luo oman saatavuuden (vain saatavuus/rooli/paivitetty)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID),
      { saatavuus: 'estynyt', rooli: 'pelaaja', paivitetty: new Date().toISOString() }
    ));
  });

  it('Pelaaja EI voi kirjoittaa tila:aa (valmentajan toteutunut läsnäolo — väärennössuoja)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID),
      { tila: 'paikalla', rooli: 'pelaaja', paivitetty: new Date().toISOString() }
    ));
  });

  it('Pelaaja EI saa kirjoittaa syytä saatavuuteen (GDPR)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID),
      { saatavuus: 'estynyt', rooli: 'pelaaja', paivitetty: new Date().toISOString(), syy: 'sairaus' }
    ));
  });

  it('Pelaaja päivittää oman saatavuuden (coach-luotu doc, tila säilyy)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID),
        { tila: 'paikalla', merkitsija_uid: VALM_A_UID, nimi: 'Pelaaja' });
    });
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID),
      { saatavuus: 'tulossa', rooli: 'pelaaja', paivitetty: new Date().toISOString() }
    ));
  });

  it('Pelaaja EI muuta läsnäolon tila:aa update:ssa (väärennössuoja)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID),
        { tila: 'poissa', nimi: 'Pelaaja' });
    });
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID),
      { tila: 'paikalla' }
    ));
  });

  it('Valmentaja kirjoittaa toteutuneen tila:n (ennallaan)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal1', 'lasnaolijat', PELAAJA_UID),
      { tila: 'paikalla', merkitsija_uid: VALM_A_UID }
    ));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// P7-c.4a — KULUTTAJA-NOTIFIKAATIOT (pelaajat/{pid}/notifikaatiot) + opt-out
// ═══════════════════════════════════════════════════════════════════════════
describe('P7-c.4a kuluttaja-notifikaatiot', () => {
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'notifikaatiot', 'n1'),
        { tyyppi: 'peruttu', teksti: 'Peruttu: ottelu', luettu: false, luotu: new Date().toISOString() });
    });
  });

  it('Pelaaja lukee oman notifin', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'notifikaatiot', 'n1')));
  });

  it('Pelaaja EI voi LUODA notifia (väärennössuoja — vain CF/SA)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'notifikaatiot', 'vaara'),
      { tyyppi: 'muistutus', teksti: 'väärennös', luettu: false }));
  });

  it('Pelaaja merkitsee oman notifin luetuksi (vain luettu)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'notifikaatiot', 'n1'),
      { luettu: true, luettu_pvm: new Date().toISOString() }));
  });

  it('Pelaaja EI muuta notifin tekstiä', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'notifikaatiot', 'n1'),
      { teksti: 'hakkeroitu' }));
  });

  it('Pelaaja kirjoittaa oman notif_asetuksen (opt-out)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID),
      { notif_asetukset: { inapp: { enabled: false } } }));
  });

  // V2 P0.4 PR 2 — CF kirjoittaa kiinteillä tunnisteilla (muistutus_/muutos_/peruttu_<evId>) + tapahtuma_alkaa. Wildcard {notifId}
  // kattaa ne: luku/kuittaus toimii, luonti pysyy vain CF:llä (admin-SDK) eikä client voi muuttaa tapahtuma_alkaa:ta/tekstiä.
  describe('kiinteät dokumenttitunnisteet + tapahtuma_alkaa', () => {
    const TUNNISTEET = ['muistutus_ev1', 'muutos_ev1', 'peruttu_ev1'];
    beforeEach(async () => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        for (const id of TUNNISTEET) {
          await setDoc(doc(ctx.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'notifikaatiot', id),
            { tyyppi: id.split('_')[0], teksti: 'x', linkki: 'kalenteri:ev1', dedupe: id, tapahtuma_alkaa: new Date('2026-10-05T15:00:00Z'), luettu: false, luotu: new Date().toISOString() });
        }
      });
    });
    it('Pelaaja lukee ja kuittaa luetuksi kiinteällä tunnisteella (tapahtuma_alkaa mukana)', async () => {
      const db = pelaajaItseContext().firestore();
      for (const id of TUNNISTEET) {
        const ref = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'notifikaatiot', id);
        await assertSucceeds(getDoc(ref));
        await assertSucceeds(updateDoc(ref, { luettu: true, luettu_pvm: new Date().toISOString() }));
      }
    });
    it('Huoltaja lukee lapsen ilmoituksen kiinteällä tunnisteella', async () => {
      const db = huoltajaContext().firestore();
      await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'notifikaatiot', 'muutos_ev1')));
    });
    it('Pelaaja EI voi muuttaa tapahtuma_alkaa/linkki/dedupe (vain luettu + luettu_pvm)', async () => {
      const db = pelaajaItseContext().firestore();
      const ref = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'notifikaatiot', 'muutos_ev1');
      await assertFails(updateDoc(ref, { tapahtuma_alkaa: new Date('2030-01-01T00:00:00Z') }));
      await assertFails(updateDoc(ref, { linkki: 'kalenteri:muu' }));
      await assertFails(updateDoc(ref, { dedupe: 'muutos_muu' }));
    });
    it('Pelaaja EI voi luoda kiinteällä tunnisteella (vain CF/SA — väärennössuoja ennallaan)', async () => {
      const db = pelaajaItseContext().firestore();
      await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'notifikaatiot', 'muutos_ev2'),
        { tyyppi: 'muutos', teksti: 'väärennös', dedupe: 'muutos_ev2', tapahtuma_alkaa: new Date(), luettu: false }));
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 9. SUOSTUMUKSET — julkinen lomake
// ═══════════════════════════════════════════════════════════════════════════

describe('Seurakerros TIER 1 — seurat/{sid}/konseptit (v3.13)', () => {
  const OVR = { nimi: 'PELINLUKU', lahde: 'seura', paivitetty: '2026-09-16', muokkaaja_uid: VP_A_UID };

  beforeEach(async () => {
    await seedAdminDoc();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'seurat', SEURA_A, 'konseptit', 'y_h0'), OVR);
    });
  });

  // ── LUKU: koko seura (valmentaja tarvitsee konseptit renderiin) ──
  it('VP lukee oman seuran konseptin', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h0')));
  });
  it('valmentaja LUKEE oman seuran konseptin (TIER 2 tarvitsee resolvoidun konseptin)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h0')));
  });

  // ── KIRJOITUS: vain VP / urheilutoimenjohtaja ──
  it('VP kirjoittaa overriden', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h1'), OVR));
  });
  it('urheilutoimenjohtaja (Head of Talent) kirjoittaa overriden', async () => {
    const db = testEnv.authenticatedContext('utj-fcl-001', { rooli: 'urheilutoimenjohtaja', seuraId: SEURA_A }).firestore();
    await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h2'), OVR));
  });
  it('VALMENTAJA EI kirjoita — seuran konseptikieli ei saa hajota joukkueittain (§37)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h3'), OVR));
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h0'), { nimi: 'X' }));
    await assertFails(deleteDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h0')));
  });
  it('talenttivalmentaja EI kirjoita', async () => {
    const db = talenttivalmentajaContext('tal-fcl-001', SEURA_A).firestore();
    await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h4'), OVR));
  });
  it('seurasihteeri EI kirjoita (hallinnollinen rooli, ei pedagoginen)', async () => {
    const db = testEnv.authenticatedContext('sihteeri-fcl', { rooli: 'seurasihteeri', seuraId: SEURA_A }).firestore();
    await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h5'), OVR));
  });
  it('"palauta kaanoniin" = VP poistaa override-dokumentin', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(deleteDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h0')));
  });

  // ── MONIVUOKRALAIS-ERISTYS ──
  it('seuran A VP EI lue eikä kirjoita seuran B konsepteja', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_B, 'konseptit', 'y_h0')));
    await assertFails(setDoc(doc(db, 'seurat', SEURA_B, 'konseptit', 'y_h0'), OVR));
  });
  it('kirjautumaton EI lue konsepteja', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y_h0')));
  });

  // ── Seuran OMA konsepti (seura_*-namespace) ──
  it('VP luo seuran oman seura_*-konseptin', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'seura_kaannos'),
      { oma: true, lahde: 'seura', nimi: 'KÄÄNNÖS PAINEESSA', muokkaaja_uid: VP_A_UID }));
  });
});

describe('Suostumukset (ylätaso, v3.33: ei käytössä)', () => {
  it('kirjautumaton EI luo suostumusta (oli create: if true)', async () => {
    await assertFails(setDoc(doc(unauthContext().firestore(), 'suostumukset', 'suost-1'), { suostumusTila: 'odottaa', seuraId: SEURA_A }));
  });
  it('VP ja SA eivät kirjoita; SA lukee; kirjautumaton ei päivitä odottaa-tilaista', async () => {
    await seedAdminDoc();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'suostumukset', 'suost-odottaa'), { suostumusTila: 'odottaa' });
    });
    await assertFails(setDoc(doc(vpContext(SEURA_A).firestore(), 'suostumukset', 'suost-2'), { suostumusTila: 'odottaa' }));
    await assertFails(setDoc(doc(saContext().firestore(), 'suostumukset', 'suost-3'), { suostumusTila: 'odottaa' }));
    await assertFails(updateDoc(doc(unauthContext().firestore(), 'suostumukset', 'suost-odottaa'), { suostumusTila: 'annettu' }));
    await assertFails(getDoc(doc(unauthContext().firestore(), 'suostumukset', 'suost-odottaa')));
    await assertSucceeds(getDoc(doc(saContext().firestore(), 'suostumukset', 'suost-odottaa')));
  });

  it('Kirjautumaton EI lue toisen suostumusta (ei odottaa-tilassa)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'suostumukset', 'suost-valmis'), { suostumusTila: 'annettu' });
    });
    const db = unauthContext().firestore();
    await assertFails(getDoc(doc(db, 'suostumukset', 'suost-valmis')));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 10. IDP-JONO — valmentajan oma ehdotus muokattavissa vain oikeassa tilassa
// ═══════════════════════════════════════════════════════════════════════════

describe('IDP-jono', () => {
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'seurat', SEURA_A, 'idp_jono', 'idp1'), {
        tila: 'ehdotettu', valmentajaUid: VALM_A_UID,
        pelaajaId: PELAAJA_UID, ehdotus: 'Painopiste nopeus',
      });
      await setDoc(doc(db, 'seurat', SEURA_A, 'idp_jono', 'idp-approved'), {
        tila: 'hyvaksytty', valmentajaUid: VALM_A_UID,
        pelaajaId: PELAAJA_UID, ehdotus: 'Hyväksytty',
      });
    });
  });

  it('Valmentaja muokkaa omaa ehdotustaan (tila=ehdotettu)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'idp_jono', 'idp1'),
      { ehdotus: 'Päivitetty painopiste' }
    ));
  });

  it('Valmentaja EI muokkaa hyväksyttyä ehdotusta', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'idp_jono', 'idp-approved'),
      { ehdotus: 'Muutettu' }
    ));
  });

  it('Toinen valmentaja EI muokkaa toisen ehdotusta', async () => {
    const other = testEnv.authenticatedContext('valm-other', { rooli: 'valmentaja', seuraId: SEURA_A });
    const db = other.firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'idp_jono', 'idp1'),
      { ehdotus: 'Vaihdettu' }
    ));
  });

  it('VP muokkaa minkä tahansa IDP-ehdotuksen', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'idp_jono', 'idp-approved'),
      { tila: 'hyvaksytty', arvio: 'VP kommentti' }
    ));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// 11. AIKALEIMA-VARTIJA (A5) — luotu pakollinen + timestamp
//     Estää orderBy/where-näkymättömyyden: puuttuva luotu → poissuljettu,
//     ISO-string-luotu → eri tyyppiblokki kuin Timestampit.
// ═══════════════════════════════════════════════════════════════════════════

describe('Aikaleima-vartija (A5)', () => {
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
  });

  it('Valmentaja EI luo havaintoa ilman luotu-kenttää', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'no-luotu'),
      { tyyppi: 'adar', narratiivi: 'puuttuu luotu' }
    ));
  });

  it('Valmentaja EI luo havaintoa ISO-string-luotu:lla (bugi torjuttu)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'iso-luotu'),
      { tyyppi: 'adar', narratiivi: 'ISO-string', luotu: new Date().toISOString() }
    ));
  });

  it('Valmentaja luo havainnon Timestamp-luotu:lla', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'ts-luotu'),
      { tyyppi: 'adar', narratiivi: 'Timestamp', luotu: new Date() }
    ));
  });

  it('Huoltaja EI luo kehua ISO-string-luotu:lla', async () => {
    const db = huoltajaContext().firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kehut', 'iso-kehu'),
      { emoji: '⭐', teksti: 'x', lahettaja: 'Vanhempi', luotu: new Date().toISOString(), nahty: false }
    ));
  });

  it('Huoltaja EI kirjaa ilman luotu-kenttää', async () => {
    const db = huoltajaContext().firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kirjaukset', '2026-06-08'),
      { tyyppi: 'T', tehty: true, kesto_min: 20, lahde: 'vanhempi' }
    ));
  });

  it('Lukukuittaus (token) toimii vaikka luotu puuttuu — affectedKeys ohittaa vartijan', async () => {
    // Regressiosuoja: update-vartija ei saa estää lukukuittausta luotu-puuttuvassa
    // (vanhassa) dokumentissa. seedHavainto luo hav1:n ILMAN luotu-kenttää.
    await seedHavainto();
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1'),
      { pelaaja_lukenut: true }
    ));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// P6 — ANON HAVAINNOT LISTEN (bugi-diagnoosi 2026-06-16)
// Erottaa: rikkooko havainnot read-ehdon get()-haara (onLapsenHuoltaja →
// pelaajaData()=get) LIST-kyselyn, vaikka onAnonymous() on OR:ssa sitä ENNEN?
// Vrt. pelaajat-LIST (where pin==) toimii anonyyminä — sen viimeinen OR-haara
// käyttää resource.data:aa (sallittu list:ssä), EI get():iä.
// ═══════════════════════════════════════════════════════════════════════════
describe('P6 pelaaja havainnot LISTEN (bugi-diagnoosi)', () => {
  it('pelaaja GET yksittäinen havainto → sallittu (baseline)', async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja(); await seedHavainto();
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(getDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1')
    ));
  });

  it('pelaaja LIST-query where(tila==valmis).limit(50) → RATKAISEVA (P6-bugi)', async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja(); await seedHavainto();
    const db = pelaajaItseContext().firestore();
    // Kysely on SAMA kuin Pelaaja_v7 `_p6KaynnistakuuntelIja`:ssa. v3.22 lisäsi
    // `nakyvyys=='pelaaja'` -ehdon sekä sääntöön että kyselyyn — jos tämä ja
    // tuotantokysely eriävät, testi ei enää mittaa oikeaa kyselyä.
    const q = query(
      collection(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot'),
      where('tila', '==', 'valmis'), where('nakyvyys', '==', 'pelaaja'), limit(50)
    );
    // assertFails → get()-haara rikkoo LIST-kyselyn → rule-korjaus (allow get/list -jako).
    // assertSucceeds → rule OK → bugi on ajoitus/client (Pelaaja_v7 P6-listener).
    await assertSucceeds(getDocs(q));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// TAVOITTEET (IDP-tavoitteet, Vaihe 2 — docs/MDT_RAPORTTI_SPEC §0)
//   oman seuran valmentaja RW · toisen seuran ei · SA RW · anon ei · luotu A5
// ═══════════════════════════════════════════════════════════════════════════
describe('Tavoitteet (IDP, Vaihe 2)', () => {
  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
    // Seed yksi olemassa oleva tavoite (read/update-testeille)
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(
        doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-a1'),
        { teksti: '1v1-puolustaminen', tavoitepvm: '2026-08-01', tila: 'kaynnissa', valmentajaUid: VALM_A_UID, valmentajaNimi: 'Valm A', luotu: new Date() }
      );
    });
  });

  it('Oman seuran valmentaja LUO tavoitteen (create + luotu A5)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-new'),
      { teksti: 'uusi tavoite', tila: 'kaynnissa', valmentajaUid: VALM_A_UID, luotu: new Date() }
    ));
  });

  it('Oman seuran valmentaja LUKEE tavoitteen', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-a1')));
  });

  it('Oman seuran valmentaja PÄIVITTÄÄ tilan (luotu muuttumaton, A5)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-a1'), { tila: 'saavutettu' }));
  });

  it('Toisen seuran valmentaja EI luo tavoitetta seura A:han', async () => {
    const db = valmentajaContext(VALM_B_UID, SEURA_B).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-x'),
      { teksti: 'ei saa', tila: 'kaynnissa', luotu: new Date() }
    ));
  });

  it('Toisen seuran valmentaja EI lue seura A:n tavoitetta', async () => {
    const db = valmentajaContext(VALM_B_UID, SEURA_B).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-a1')));
  });

  it('SA luo + lukee tavoitteen', async () => {
    const db = saContext().firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-sa'),
      { teksti: 'SA tavoite', tila: 'kaynnissa', luotu: new Date() }
    ));
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-sa')));
  });

  it('Create ILMAN luotu-kenttää hylätään (A5)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-noluotu'),
      { teksti: 'ei luotu-kenttää', tila: 'kaynnissa' }
    ));
  });

  it('Pelaaja EI luo eikä lue tavoitetta', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-anon'),
      { teksti: 'anon', tila: 'kaynnissa', luotu: new Date() }
    ));
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-a1')));
  });

  // K4e vaihe A (PM_VASTAUS_K4E #2, 23.10.): yhteinen Pelaajaraportti kirjoittaa tavoitteita myös VP:n tunnuksella. Tarkistus: onOmanSeuranValmentaja = onOmaSeura && onValmentajaRooli,
  // ja onValmentajaRooli sisältää vp + urheilutoimenjohtaja → sääntö kattaa VP:n jo nyt; Rules EI muutu (ei deployta). Nämä testit dokumentoivat ja lukitsevat sen.
  it('K4e: oman seuran VP LUO ja PÄIVITTÄÄ tavoitteen + lukee sen (ja pikakenttä tavoite_aktiivinen_kpl pelaajadokumenttiin)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-vp'), { teksti: 'VP:n tavoite', tila: 'kaynnissa', valmentajaUid: 'vp-uid', luotu: new Date() }));
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-a1')));
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-a1'), { tila: 'saavutettu' }));
    await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { tavoite_aktiivinen_kpl: 1 }, { merge: true }));
  });
  it('K4e: toisen seuran VP EI luo, päivitä eikä lue seura A:n tavoitetta', async () => {
    const db = vpContext(SEURA_B).firestore();
    await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-vp-b'), { teksti: 'ei saa', tila: 'kaynnissa', luotu: new Date() }));
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-a1'), { tila: 'saavutettu' }));
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-a1')));
  });
  it('K4e: pelaaja EI päivitä tavoitteen tilaa', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'tavoitteet', 'tav-a1'), { tila: 'saavutettu' }));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SOLO PLAYER™ P0 — parents / players / playerCodes (v3.7, erillinen seurat/:sta)
// ═══════════════════════════════════════════════════════════════════════════
describe('Solo Player (v3.7)', () => {
  const P1 = 'parent-1', P2 = 'parent-2';
  const pc = (uid) => testEnv.authenticatedContext(uid);
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'players', 'pl1'), { parent_uid: P1, nimi: 'Lapsi', playerCode: 'TMP-ABCDEF', seuraId: null });
      await setDoc(doc(db, 'players', 'pl1', 'suostumukset', 'perus'), { ok: true, tyyppi: 'perus', antaja_uid: P1 });
      await setDoc(doc(db, 'parents', P1), { email: 'p1@test.fi' });
      await setDoc(doc(db, 'playerCodes', 'TMP-ABCDEF'), { playerId: 'pl1', parent_uid: P1 });
    });
  });

  it('Vanhempi lukee + kirjoittaa OMAN parents-dokin', async () => {
    const db = pc(P1).firestore();
    await assertSucceeds(getDoc(doc(db, 'parents', P1)));
    await assertSucceeds(setDoc(doc(db, 'parents', P1), { nimi: 'Äiti' }, { merge: true }));
  });

  it('Vanhempi EI lue toisen vanhemman dokia', async () => {
    await assertFails(getDoc(doc(pc(P2).firestore(), 'parents', P1)));
  });

  it('Vanhempi lukee OMAN lapsen, EI toisen', async () => {
    await assertSucceeds(getDoc(doc(pc(P1).firestore(), 'players', 'pl1')));
    await assertFails(getDoc(doc(pc(P2).firestore(), 'players', 'pl1')));
  });

  it('Vanhempi luo lapsen OMALLA parent_uid:lla; EI toisen uid:lla', async () => {
    await assertSucceeds(setDoc(doc(pc(P1).firestore(), 'players', 'pl-new'), { parent_uid: P1, nimi: 'Uusi' }));
    await assertFails(setDoc(doc(pc(P2).firestore(), 'players', 'pl-bad'), { parent_uid: P1, nimi: 'Väärä' }));
  });

  it('Vanhempi pääsee oman lapsen alikokoelmaan (suostumukset); toinen ei', async () => {
    await assertSucceeds(getDoc(doc(pc(P1).firestore(), 'players', 'pl1', 'suostumukset', 'perus')));
    await assertFails(getDoc(doc(pc(P2).firestore(), 'players', 'pl1', 'suostumukset', 'perus')));
  });

  it('PlayerCode: luo omalla parent_uid:lla · luku kirjautuneelle · ei muokkaa toisen', async () => {
    await assertSucceeds(setDoc(doc(pc(P1).firestore(), 'playerCodes', 'TMP-NEWXYZ'), { playerId: 'pl1', parent_uid: P1 }));
    await assertSucceeds(getDoc(doc(pc(P2).firestore(), 'playerCodes', 'TMP-ABCDEF')));
    await assertFails(updateDoc(doc(pc(P2).firestore(), 'playerCodes', 'TMP-ABCDEF'), { parent_uid: P2 }));
  });

  it('v3.29 · PlayerCode: get kirjautuneelle (myös puuttuva koodi = törmäystarkistus), list EI kenellekään', async () => {
    await assertSucceeds(getDoc(doc(pc(P2).firestore(), 'playerCodes', 'TMP-ABCDEF')));
    await assertSucceeds(getDoc(doc(pc(P2).firestore(), 'playerCodes', 'TMP-EIOLE1')));
    await assertFails(getDocs(collection(pc(P2).firestore(), 'playerCodes')));
    await assertFails(getDocs(query(collection(pc(P1).firestore(), 'playerCodes'), where('parent_uid', '==', P1))));
    await assertFails(getDocs(collection(anonContext().firestore(), 'playerCodes')));
    await assertFails(getDoc(doc(unauthContext().firestore(), 'playerCodes', 'TMP-ABCDEF')));
  });

  it('Kirjautumaton EI pääse Solo-dataan', async () => {
    const db = unauthContext().firestore();
    await assertFails(getDoc(doc(db, 'players', 'pl1')));
    await assertFails(getDoc(doc(db, 'parents', P1)));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SOLO POLKU B — lupapyynnot + lapsi-PIN (v3.8)
// ═══════════════════════════════════════════════════════════════════════════
describe('Solo Polku B (v3.8)', () => {
  const P1 = 'parent-1';
  const pc = (uid) => testEnv.authenticatedContext(uid);
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'players', 'pl-pin'), { parent_uid: P1, nimi: 'Lapsi', playerCode: 'TMP-ABCDEF', seuraId: null, child_pin: '1234' });
      await setDoc(doc(db, 'lupapyynnot', 'req-1'), { status: 'odottaa', parent_email: 'p@test.fi', token: 'tok', child_etunimi: 'Lapsi' });
    });
  });

  it('Lupapyyntö: kuka tahansa (anon) luo statuksella odottaa', async () => {
    await assertSucceeds(setDoc(doc(anonContext().firestore(), 'lupapyynnot', 'req-new'),
      { status: 'odottaa', parent_email: 'x@test.fi', token: 't' }));
  });
  it('Lupapyyntö: create ilman status=odottaa hylätään', async () => {
    await assertFails(setDoc(doc(anonContext().firestore(), 'lupapyynnot', 'req-bad'),
      { status: 'hyvaksytty', parent_email: 'x@test.fi' }));
  });
  it('Lupapyyntö: get omalla requestId:llä sallittu', async () => {
    await assertSucceeds(getDoc(doc(anonContext().firestore(), 'lupapyynnot', 'req-1')));
  });
  it('Lupapyyntö: client EI päivitä eikä poista (vain CF)', async () => {
    await assertFails(updateDoc(doc(anonContext().firestore(), 'lupapyynnot', 'req-1'), { status: 'hyvaksytty' }));
    await assertFails(updateDoc(doc(pc(P1).firestore(), 'lupapyynnot', 'req-1'), { status: 'hyvaksytty' }));
    await assertFails(deleteDoc(doc(pc(P1).firestore(), 'lupapyynnot', 'req-1')));
  });
  it('v3.28: anonyymi EI enää GET pelaajaa, jolla child_pin (lapsi = soloLapsiKirjaudu-token)', async () => {
    await assertFails(getDoc(doc(anonContext().firestore(), 'players', 'pl-pin')));
  });
  it('Lapsi-PIN: anonyymi EI saa listata players-kokoelmaa', async () => {
    const db = anonContext().firestore();
    await assertFails(getDocs(query(collection(db, 'players'), where('child_pin', '==', '1234'))));
  });
  it('v3.28: anonyymi EI päivitä profiilikenttää eikä parent_uid/child_pin', async () => {
    const db = anonContext().firestore();
    await assertFails(updateDoc(doc(db, 'players', 'pl-pin'), { nimi: 'Uusi nimi' }));
    await assertFails(updateDoc(doc(db, 'players', 'pl-pin'), { parent_uid: 'hax' }));
    await assertFails(updateDoc(doc(db, 'players', 'pl-pin'), { child_pin: '0000' }));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GDPR RTBF -poistoportti (#96) — pelaajan pääDocin client-delete VAIN SA.
// Johto/valmentaja/anon EI saa poistaa clientillä → orpojen esto (poisto kulkee RTBF-CF:n kautta,
// joka tekee täyden recursiveDelete-siivouksen Admin SDK:lla). Subcollections: SA||johto (valmentaja/anon ei).
// ═══════════════════════════════════════════════════════════════════════════
describe('GDPR RTBF delete-gate (#96)', () => {
  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
    await seedHavainto();
  });

  it('SA poistaa pelaajan pääDocin (ainoa client-reitti)', async () => {
    const db = saContext().firestore();
    await assertSucceeds(deleteDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });

  it('VP (johto) EI POISTA pelaajan pääDocia clientillä — orpojen esto, käytä RTBF-CF:ää', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertFails(deleteDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });

  it('Seurasihteeri (johto) EI POISTA pelaajan pääDocia clientillä', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertFails(deleteDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });

  it('Valmentaja EI POISTA pelaajan pääDocia clientillä', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(deleteDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });

  it('Pelaaja EI POISTA pelaajan pääDocia', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(deleteDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });

  it('Valmentaja EI POISTA havaintoa (alikokoelma)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(deleteDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1')));
  });

  it('Pelaaja EI POISTA havaintoa (alikokoelma)', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(deleteDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1')));
  });
});

describe('IDP-kausitavoite (idp_kausi) — Vaihe 3a', () => {
  const KAUSITAVOITE = {
    tavoitteet: [{ fokus: { alue: 'short_passing', dim: 'D2', nimi: 'Lyhyt syöttö' }, status: 'aktiivinen',
      lahto: { arvo: 20, pvm: '2026-04-05' }, tavoitearvo: 18, luotu: '2026-07-04T00:00:00.000Z', arviot: [] }],
    paivitetty: '2026-07-04T00:00:00.000Z'
  };
  const idpRef = (db, seura) => doc(db, 'seurat', seura, 'pelaajat', PELAAJA_UID, 'idp_kausi', '2026');

  it('Johto (VP) kirjoittaa oman seuran pelaajan kausitavoitteen', async () => {
    await assertSucceeds(setDoc(idpRef(vpContext(SEURA_A).firestore(), SEURA_A), KAUSITAVOITE));
  });
  it('Oman seuran valmentaja kirjoittaa kausitavoitteen (§15-pattern)', async () => {
    await assertSucceeds(setDoc(idpRef(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), SEURA_A), KAUSITAVOITE));
  });
  it('Toisen seuran valmentaja EI kirjoita (tenant-eristys)', async () => {
    await assertFails(setDoc(idpRef(randomContext().firestore(), SEURA_A), KAUSITAVOITE));
  });
  it('Pelaaja (token) LUKEE oman kausitavoitteen (3c-peili)', async () => {
    await assertSucceeds(getDoc(idpRef(pelaajaItseContext().firestore(), SEURA_A)));
  });
  it('Pelaaja (token) EI kirjoita kausitavoitetta', async () => {
    await assertFails(setDoc(idpRef(pelaajaItseContext().firestore(), SEURA_A), KAUSITAVOITE));
  });
  it('Huoltaja EI lue kausitavoitetta (VP-työkalu; §7.22-peili erikseen)', async () => {
    await assertFails(getDoc(idpRef(huoltajaContext().firestore(), SEURA_A)));
  });
  it('Pelaaja/valmentaja EI POISTA (vain SA)', async () => {
    await assertFails(deleteDoc(idpRef(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), SEURA_A)));
  });
  // IDP-kortti v2 §4 — pelaajan sitoumus (field-level anon-write)
  const SIT = { pelaaja_sitoumus: { itsearvio: { q1: 'a', q2: 'b', q3: 'c' }, rekisteri: 'showcase', sitoumus_pvm: '2026-07-09T10:00:00.000Z', vahvistettu_pvm: null } };
  it('Pelaaja (token) LUO oman sitoumuksensa (vain pelaaja_sitoumus)', async () => {
    await assertSucceeds(setDoc(idpRef(pelaajaItseContext().firestore(), SEURA_A), SIT));
  });
  it('Pelaaja (token) PÄIVITTÄÄ sitoumuksen olemassa olevaan dokkiin (merge, ei koske tavoitteita)', async () => {
    await setDoc(idpRef(vpContext(SEURA_A).firestore(), SEURA_A), KAUSITAVOITE);
    await assertSucceeds(setDoc(idpRef(pelaajaItseContext().firestore(), SEURA_A), SIT, { merge: true }));
  });
  it('Pelaaja (token) EI voi asettaa vahvistettu_pvm (vain VP vahvistaa)', async () => {
    await assertFails(setDoc(idpRef(pelaajaItseContext().firestore(), SEURA_A), { pelaaja_sitoumus: { itsearvio: {}, sitoumus_pvm: 'x', vahvistettu_pvm: '2026-07-09T00:00:00.000Z' } }));
  });
  it('Pelaaja (token) EI voi lisätä tavoitteita sitoumuksen ohella', async () => {
    await assertFails(setDoc(idpRef(pelaajaItseContext().firestore(), SEURA_A), Object.assign({ tavoitteet: [] }, SIT)));
  });
});

describe('IDP pelaajalle (idp_pelaaja) — Vaihe 1 · PR 1f-1 (v3.71)', () => {
  const PUHDAS = { tavoitteet: [{ status: 'aktiivinen', fokus: { nimi: 'Lyhyt syöttö' }, kuvaus: '', pelaajan_tavoite: '', perustelu: { pelilause: '' }, mitattava: true, arviot: [{ win: true, pelaajan_note: '' }] }], paivitetty: '2026-10-26T00:00:00.000Z' };
  const ipRef = (db) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'idp_pelaaja', '2026');
  beforeEach(async () => { await seedSeuraAndPelaaja(); });   // pelaajadokumentti (huoltajaEmail) tarvitaan onLapsenHuoltaja-haaraan
  const SIT = (v) => ({ pelaaja_sitoumus: { itsearvio: { q1: 'a' }, rekisteri: 'showcase', sitoumus_pvm: '2026-10-01', vahvistettu_pvm: v === undefined ? null : v }, paivitetty: '2026-10-01T00:00:00.000Z' });

  it('Johto ja oman seuran valmentaja kirjoittavat; toisen seuran ei (tenant-eristys)', async () => {
    await assertSucceeds(setDoc(ipRef(vpContext(SEURA_A).firestore()), PUHDAS));
    await assertSucceeds(setDoc(ipRef(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), PUHDAS));
    await assertFails(setDoc(ipRef(randomContext().firestore()), PUHDAS));
  });
  it('Pelaaja (token) ja huoltaja LUKEVAT; vieras ei', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await setDoc(ipRef(ctx.firestore()), PUHDAS); });
    await assertSucceeds(getDoc(ipRef(pelaajaItseContext().firestore())));
    await assertSucceeds(getDoc(ipRef(huoltajaContext().firestore())));
    await assertSucceeds(getDoc(ipRef(vpContext(SEURA_A).firestore())));
    await assertFails(getDoc(ipRef(randomContext().firestore())));
  });
  it('Pelaaja EI kirjoita tavoitteita; huoltaja EI kirjoita mitään', async () => {
    await assertFails(setDoc(ipRef(pelaajaItseContext().firestore()), PUHDAS));
    await assertFails(setDoc(ipRef(pelaajaItseContext().firestore()), Object.assign({ tavoitteet: [] }, SIT())));
    await assertFails(setDoc(ipRef(huoltajaContext().firestore()), SIT()));
  });
  it('Pelaaja LUO ja PÄIVITTÄÄ oman sitoumuksensa; ei voi asettaa eikä muuttaa vahvistettu_pvm:ää', async () => {
    await assertSucceeds(setDoc(ipRef(pelaajaItseContext().firestore()), SIT()));
    await assertFails(setDoc(ipRef(pelaajaItseContext().firestore()), SIT('2026-10-02T00:00:00.000Z'), { merge: true }));
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await setDoc(ipRef(ctx.firestore()), Object.assign({}, PUHDAS, SIT('2026-09-01T00:00:00.000Z'))); });
    await assertSucceeds(setDoc(ipRef(pelaajaItseContext().firestore()), SIT('2026-09-01T00:00:00.000Z'), { merge: true }));   // vahvistus ennallaan
    await assertFails(setDoc(ipRef(pelaajaItseContext().firestore()), SIT('2026-09-02T00:00:00.000Z'), { merge: true }));
    await assertFails(setDoc(ipRef(pelaajaItseContext().firestore()), SIT(null), { merge: true }));   // vahvistuksen nollaus
  });
  it('Henkilökunta vahvistaa sitoumuksen (vahvistettu_pvm)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await setDoc(ipRef(ctx.firestore()), Object.assign({}, PUHDAS, SIT())); });
    await assertSucceeds(setDoc(ipRef(vpContext(SEURA_A).firestore()), SIT('2026-10-03T00:00:00.000Z'), { merge: true }));
  });
  it('Poisto vain SA', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await setDoc(ipRef(ctx.firestore()), PUHDAS); });
    await assertFails(deleteDoc(ipRef(valmentajaContext(VALM_A_UID, SEURA_A).firestore())));
    await assertFails(deleteDoc(ipRef(pelaajaItseContext().firestore())));
  });
  it('idp_kausi ENNALLAAN (v3.71 ei kavenna): pelaaja lukee ja kirjoittaa sitoumuksensa vielä', async () => {
    const kRef = (db) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'idp_kausi', '2026');
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await setDoc(kRef(ctx.firestore()), { tavoitteet: [] }); });
    await assertSucceeds(getDoc(kRef(pelaajaItseContext().firestore())));
    await assertSucceeds(setDoc(kRef(pelaajaItseContext().firestore()), { pelaaja_sitoumus: SIT().pelaaja_sitoumus }, { merge: true }));
    await assertFails(getDoc(kRef(huoltajaContext().firestore())));
  });
});

describe('Sitoumus vuodenvaihteessa (idp_kausi + idp_pelaaja) — PM 25.12.2026', () => {
  /* Kirjoitus samaan vuoteen josta luettiin: 2.1.2027 pelaaja muokkaa 2026-dokumenttia (vahvistus säilyy); uusi jakso → 2027-dokumentti ILMAN vahvistusta (luonti vain kun vahvistettu_pvm == null → vanhan vahvistuksen kopiointi uuteen vuoteen = permission-denied). */
  const dok = (kokoelma, v, db) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, kokoelma, v);
  const SIT = (vahv) => ({ itsearvio: { q1: 'a' }, rekisteri: 'showcase', jakso_alkoi: '2026-11-02', sitoumus_pvm: '2026-12-15T10:00:00.000Z', vahvistettu_pvm: vahv || null, vahvistettu_jakso_alkoi: vahv ? '2026-11-02' : null, vahvistaja_rooli: vahv ? 'valmentaja' : null });
  const VAHV = '2026-12-20T10:00:00.000Z';
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (ctx) => { const f = ctx.firestore(); await setDoc(dok('idp_kausi', '2026', f), { pelaaja_sitoumus: SIT(VAHV), paivitetty: 'x' }); await setDoc(dok('idp_pelaaja', '2026', f), { pelaaja_sitoumus: SIT(VAHV), paivitetty: 'x' }); });
  });
  for (const [kokoelma, lisa] of [['idp_kausi', {}], ['idp_pelaaja', { paivitetty: 'y' }]]) {
    it(kokoelma + ': pelaaja muokkaa 2026-sitoumustaan tammikuussa (vahvistus ennallaan) → sallittu', async () => {
      await assertSucceeds(setDoc(dok(kokoelma, '2026', pelaajaItseContext().firestore()), Object.assign({ pelaaja_sitoumus: Object.assign(SIT(VAHV), { itsearvio: { q1: 'uusi' } }) }, lisa), { merge: true }));
    });
    it(kokoelma + ': pelaaja LUO 2027-sitoumuksen uudelle jaksolle ilman vahvistusta → sallittu; kopioitu vahvistus → estetty', async () => {
      await assertSucceeds(setDoc(dok(kokoelma, '2027', pelaajaItseContext().firestore()), Object.assign({ pelaaja_sitoumus: SIT(null) }, lisa)));
      await assertFails(setDoc(dok(kokoelma, '2027', pelaajaItseContext().firestore()), Object.assign({ pelaaja_sitoumus: SIT(VAHV) }, lisa)));
    });
    it(kokoelma + ': vahvistuksen väärentäminen estetty — pelaaja ei muuta 2026-vahvistusta eikä aseta sitä 2027-dokumenttiin päivityksellä', async () => {
      await assertFails(setDoc(dok(kokoelma, '2026', pelaajaItseContext().firestore()), Object.assign({ pelaaja_sitoumus: { vahvistettu_pvm: '2027-01-02T00:00:00.000Z' } }, lisa), { merge: true }));
      await testEnv.withSecurityRulesDisabled(async (ctx) => { await setDoc(dok(kokoelma, '2027', ctx.firestore()), Object.assign({ pelaaja_sitoumus: SIT(null) }, lisa)); });
      await assertFails(setDoc(dok(kokoelma, '2027', pelaajaItseContext().firestore()), Object.assign({ pelaaja_sitoumus: { vahvistettu_pvm: VAHV } }, lisa), { merge: true }));
    });
    it(kokoelma + ': johto vahvistaa tammikuussa 2026-dokumenttiin (nested merge) → sallittu', async () => {
      await assertSucceeds(setDoc(dok(kokoelma, '2026', vpContext(SEURA_A).firestore()), Object.assign({ pelaaja_sitoumus: { vahvistettu_pvm: '2027-01-02T10:00:00.000Z', vahvistettu_jakso_alkoi: '2026-11-02', vahvistaja_rooli: 'vp' } }, lisa), { merge: true }));
    });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// Vaihe 7.2a (v3.12) — ohjelmakirjasto seurat/{sid}/ohjelmat/{id}
// ═══════════════════════════════════════════════════════════════════════════
describe('Ohjelmakirjasto (v3.12 — seurat/{sid}/ohjelmat)', () => {
  const OHJ = { nimi: 'Nopeus-voima A', tyyppi: 'nopeus_voima', kuvaus: 'plyo', kesto_vk: 6, vaiheet: [{ vaihe: 'V1', nimi: 'Loikat', intensiteetti: '60–70 %' }], versio: 1, arkistoitu: false, laatija_uid: 'fys-fcl-001', laatija_rooli: 'fysiikkavalmentaja' };
  const ohjRef = (db, seuraId, id) => doc(db, 'seurat', seuraId, 'ohjelmat', id);

  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(ohjRef(ctx.firestore(), SEURA_A, 'ohj1'), OHJ);
    });
  });

  it('Fysiikkavalmentaja (oma seura) luo ohjelman', async () => {
    const db = fysiikkavalmentajaContext('fys-fcl-001', SEURA_A).firestore();
    await assertSucceeds(setDoc(ohjRef(db, SEURA_A, 'ohj-uusi'), OHJ));
  });
  it('Fysioterapeutti (oma seura) luo ohjelman', async () => {
    const db = fysioterapeuttiContext('fysio-fcl-001', SEURA_A).firestore();
    await assertSucceeds(setDoc(ohjRef(db, SEURA_A, 'ohj-fysio'), OHJ));
  });
  it('Johto (VP) päivittää ohjelman (arkistoi)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(ohjRef(db, SEURA_A, 'ohj1'), { arkistoitu: true }));
  });
  it('Toisen seuran valmentaja EI kirjoita (tenant-eristys)', async () => {
    const db = fysiikkavalmentajaContext('fys-kpv-001', 'kpv').firestore();
    await assertFails(setDoc(ohjRef(db, SEURA_A, 'ohj-bad'), OHJ));
  });
  it('Pelaaja (token) EI kirjoita', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(setDoc(ohjRef(db, SEURA_A, 'ohj-anon'), OHJ));
  });
  it('Oman seuran jäsen lukee kirjaston', async () => {
    const db = fysiikkavalmentajaContext('fys-fcl-001', SEURA_A).firestore();
    await assertSucceeds(getDoc(ohjRef(db, SEURA_A, 'ohj1')));
  });
  it('KOVA DELETE estetty valmentajalta (vain arkistointi update)', async () => {
    const db = fysiikkavalmentajaContext('fys-fcl-001', SEURA_A).firestore();
    await assertFails(deleteDoc(ohjRef(db, SEURA_A, 'ohj1')));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// SEURANTA_KUITTAUKSET (Vaihe C) — VP-hälytyskuittaus: johto kirjoittaa, valmentaja ei,
// oman seuran jäsen lukee, EI hard-deletea (vain SA). seurat/{sid}/seuranta_kuittaukset/{id}
// ═══════════════════════════════════════════════════════════════════════════
describe('Seuranta-kuittaukset (Vaihe C)', () => {
  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });
  const kRef = (db, sid, id) => doc(db, 'seurat', sid, 'seuranta_kuittaukset', id);
  const KUITTAUS = { tyyppi: 'Ei havaintoja 30pv', valmentaja_uid: VALM_A_UID, kuittaaja_uid: VP_A_UID, pvm: '2026-07-28' };

  it('VP (johto) kuittaa hälytyksen → sallittu', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(kRef(db, SEURA_A, VALM_A_UID + '__ei_havaintoja_30pv'), KUITTAUS));
  });
  it('Seurasihteeri (johto) kuittaa → sallittu', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(kRef(db, SEURA_A, 'k-siht'), KUITTAUS));
  });
  it('Valmentaja EI kuittaa (ei johtoa) → estetty', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(kRef(db, SEURA_A, 'k-valm'), KUITTAUS));
  });
  it('Toisen seuran johto EI kuittaa seura A:han (tenant-eristys) → estetty', async () => {
    const db = vpContext('kpv').firestore();   // vpContext käyttää VP_A_UID:ta mutta seuraId kpv → onOmaSeura(fcl) false
    await assertFails(setDoc(kRef(db, SEURA_A, 'k-cross'), KUITTAUS));
  });
  it('Oman seuran jäsen lukee kuittaukset (oversight) → sallittu', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(kRef(ctx.firestore(), SEURA_A, 'k-luku'), KUITTAUS);
    });
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(kRef(db, SEURA_A, 'k-luku')));
  });
  it('KOVA DELETE estetty VP:ltä (audit — vain SA) → estetty', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(kRef(ctx.firestore(), SEURA_A, 'k-del'), KUITTAUS);
    });
    const db = vpContext(SEURA_A).firestore();
    await assertFails(deleteDoc(kRef(db, SEURA_A, 'k-del')));
  });
  it('SA poistaa kuittauksen → sallittu', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(kRef(ctx.firestore(), SEURA_A, 'k-sa-del'), KUITTAUS);
    });
    const db = saContext().firestore();
    await assertSucceeds(deleteDoc(kRef(db, SEURA_A, 'k-sa-del')));
  });
});

/* ── ROSTERIN JAKO (VP) ──────────────────────────────────────────────────────────────
 * Briefi väitti: "rules sallivat VP:n jo — ei sääntömuutosta". Väite on oikea, mutta se
 * nojaa kahteen erilliseen ehtoon jotka on helppo lukea väärin:
 *   pelaajan update vaatii onOmanJoukkueenValmentaja = onOmanSeuranValmentaja(seuraId)
 *   JA (onJohtoRooli() || talenttivalmentaja || oma joukkue).
 * 'vp' on MOLEMMISSA listoissa (onValmentajaRooli sisältää vp:n) → läpi.
 * 'seurasihteeri' on vain onJohtoRooli:ssa → sen kirjoitus EI mene läpi, vaikka se saa
 * luoda joukkueita. Juuri siksi VP_v25:n bulk-siirtopalkki piilotetaan sihteeriltä:
 * nappi joka aina failaa on huonompi kuin ei nappia.
 * Nämä testit lukitsevat molemmat puolet AJAMALLA, ei lukemalla.
 */
describe('rosterin jako — kuka saa siirtää pelaajan joukkueeseen', () => {
  beforeEach(async () => { await seedSeuraAndPelaaja(); });

  const SIIRTO = {
    joukkueet: ['fcl_p14_musta'],
    joukkueetNimet: ['P14 Musta'],
    joukkue: 'P14 Musta',
    joukkueNimi: 'P14 Musta',
  };

  it('VP saa siirtää oman seuran pelaajan toiseen joukkueeseen', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), SIIRTO));
  });

  it('VP saa luoda joukkueen (siirron kohde voi olla uusi tyhjä joukkue)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'joukkueet', 'fcl_p14_musta'), { nimi: 'P14 Musta' }));
  });

  it('VP EI saa siirtää toisen seuran pelaajaa (tenant-eristys)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID), SIIRTO));
  });

  it('seurasihteeri saa luoda joukkueen MUTTA EI siirtää pelaajaa (siksi UI piilotettu)', async () => {
    const db = sihteeriContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'joukkueet', 'fcl_sihteeri_test'), { nimi: 'Testi' }));
    await assertFails(updateDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), SIIRTO));
  });
});

/**
 * MENTOROINNIT — VP:n sisäinen historia.
 *
 * `mentoroinnit` sai KAIKKI mentorointikirjaukset, myös sisäiset muistiinpanot ja
 * jakamattomat SPL-kenttäkäynnit, ja luku oli `onOmaSeura(seuraId)` → kuka tahansa
 * saman seuran valmentaja saattoi lukea mitä hänestä kirjoitettiin. `nakyvyys:
 * 'sisainen'` oli vain client-suodatin. Sama luokka kuin #563.
 *
 * Jakaminen valmentajalle tapahtuu ERI kokoelman kautta (`viestit`), joten kiristys
 * ei vie valmentajalta mitään — se todistetaan viimeisellä testillä, ei väitetä.
 */
describe('Mentoroinnit — VP:n sisäinen historia (valmentaja EI lue)', () => {
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await seedMentorointi();
  });

  it('Valmentaja EI lue sisäistä muistiinpanoa itsestään', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'mentoroinnit', 'ment_sisainen')));
  });

  it('Valmentaja EI lue jakamatonta SPL-kenttäkäyntiä', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'mentoroinnit', 'ment_spl')));
  });

  it('Valmentaja EI listaa koko kokoelmaa (client-suodatin ei ole suoja)', async () => {
    /* VP hakee "KAIKKI mentoroinnit kerran ja ryhmittelee clientissa". Jos vain
       yksittäishaku olisi estetty, sama data tulisi listauksella. */
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(getDocs(collection(db, 'seurat', SEURA_A, 'mentoroinnit')));
  });

  it('Talenttivalmentaja EI lue (valmentajarooli, ei johto)', async () => {
    const db = talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'mentoroinnit', 'ment_sisainen')));
  });

  it('Seurasihteeri EI lue — onJohtoRooli() olisi ollut liian laaja', async () => {
    /* Portti nimenomaan tälle: onJohtoRooli() kattaa seurasihteerin, joten sen
       käyttö olisi antanut luvun laajemmin kuin kirjoitusoikeus. Luku ja kirjoitus
       peilaavat toisiaan — tämä testi punertuu jos joku vaihtaa helpperiin. */
    const db = sihteeriContext(SEURA_A).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'mentoroinnit', 'ment_sisainen')));
  });

  it('VP lukee oman seuransa mentoroinnit (historia säilyy)', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'mentoroinnit', 'ment_sisainen')));
    await assertSucceeds(getDocs(collection(db, 'seurat', SEURA_A, 'mentoroinnit')));
  });

  it('Super admin lukee', async () => {
    const db = saContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'mentoroinnit', 'ment_sisainen')));
  });

  it('Toisen seuran VP EI lue (tenant-eristys)', async () => {
    const db = vpContext(SEURA_B).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'mentoroinnit', 'ment_sisainen')));
  });

  it('EI KATVETTA: valmentaja lukee yhä JAETUN viestin (viestit-kokoelma)', async () => {
    /* Kiristyksen koko turvallisuus lepää tämän varassa: jakokanava on eri
       kokoelma, joten valmentaja ei menetä mitään. Todistetaan, ei väitetä. */
    await seedViesti();
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'viestit', 'viesti1')));
  });
});

/* ══════════════════════════════════════════════════════════════════════════
   H1 — ARVIOINTIKERRAT (append-only + nakyvyys)
   Brief: docs/CODE_BRIEF_ARVIOINTI_HISTORIA_MONIARVIOIJA.md §3
   Ydin: kerta kuuluu ARVIOIJALLE. Toinen arvioija ei muokkaa, 24 h jalkeen ei muokkaa kukaan,
   poisto vain CF:lla, eika seura nae Palloliiton sisaisia kertoja.
══════════════════════════════════════════════════════════════════════════ */
describe('Arviointikerrat — append-only, arvio kuuluu arvioijalle (H1)', () => {
  const PL_UID = 'palloliitto-001';

  const kerta = (uid, lisa) => Object.assign({
    kehys: 'palloliitto', kausi: '2026', pvm: '2026-09-20',
    palloId: '12345678', seuraId_arviohetkella: SEURA_A,
    nakyvyys: 'seuralle', arvioija_uid: uid, arvioija_org: 'seura',
    arvioija_rooli: 'valmentaja', arvioija_nimi: 'Testi Arvioija',
    konteksti: { tyyppi: 'ottelu', pelipaikka: 'KP', minuutit: 60, vastustajataso: 'oma', kuvaus: null, taso_ottelu_id: null },
    tilannekuva: { ika: 13, phv_tila: 'PRE', rae_kvartaali: 'Q2', kehitysvaihe_kaista: 'pre', joukkue: 'FCL U12' },
    kohteet: { pelin_lukeminen: { arvo: 4, pvm: '2026-09-20' } },
    luotu: new Date(), paivitetty: new Date(),
  }, lisa || {});

  async function seedKerta(id, data) {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', id), data);
    });
  }

  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });

  // ── LUONTI ──────────────────────────────────────────────────────────────
  it('oman joukkueen valmentaja luo kerran omalla uid:lla → sallittu', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', '2026-09-20_valm_ottelu'),
      kerta(VALM_A_UID)));
  });

  it('kerta TOISEN arvioijan nimissa → estetty (arvio kuuluu tekijalleen)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', '2026-09-20_vaara'),
      kerta(VP_A_UID)));
  });

  it('valmentaja EI luo kertaa MUUN joukkueen pelaajaan → estetty', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'arviointikerrat', '2026-09-20_muu'),
      kerta(VALM_A_UID)));
  });

  it('tenant-eristys: seuran B valmentaja ei kirjoita seuran A pelaajaan', async () => {
    const db = valmentajaContext(VALM_B_UID, SEURA_B).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', '2026-09-20_tenant'),
      kerta(VALM_B_UID)));
  });

  it('seuran kayttaja EI voi luoda kertaa arvioija_org:palloliitto → estetty', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', '2026-09-20_vaaraorg'),
      kerta(VALM_A_UID, { arvioija_org: 'palloliitto' })));
  });

  it('seuran kayttaja EI voi luoda sisaista kertaa (seuran arviot ovat jaettuja)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', '2026-09-20_sis'),
      kerta(VALM_A_UID, { nakyvyys: 'sisainen' })));
  });

  // ── MUOKKAUS ────────────────────────────────────────────────────────────
  it('arvioija korjaa omaa kertaansa 24 h sisalla → sallittu', async () => {
    await seedKerta('k-oma', kerta(VALM_A_UID, { luotu: new Date() }));
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-oma'),
      { kohteet: { pelin_lukeminen: { arvo: 3, pvm: '2026-09-20' } }, paivitetty: new Date() }));
  });

  it('25 h vanhan kerran muokkaus → estetty (korjausikkuna umpeutui)', async () => {
    const vanha = new Date(Date.now() - 25 * 3600 * 1000);
    await seedKerta('k-vanha', kerta(VALM_A_UID, { luotu: vanha }));
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-vanha'),
      { kohteet: { pelin_lukeminen: { arvo: 1, pvm: '2026-09-20' } }, paivitetty: new Date() }));
  });

  it('TOINEN arvioija ei muokkaa kertaa vaikka olisi johtoa → estetty', async () => {
    await seedKerta('k-toisen', kerta(VALM_A_UID, { luotu: new Date() }));
    const db = vpContext(SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-toisen'),
      { kohteet: { pelin_lukeminen: { arvo: 1, pvm: '2026-09-20' } } }));
  });

  it('arvioijan vaihtaminen omassa kerrassa → estetty', async () => {
    await seedKerta('k-uid', kerta(VALM_A_UID, { luotu: new Date() }));
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(
      doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-uid'),
      { arvioija_uid: VP_A_UID }));
  });

  // ── POISTO ──────────────────────────────────────────────────────────────
  it('poisto on estetty kaikilta, myos SA:lta (GDPR-poisto kulkee CF:n kautta)', async () => {
    await seedKerta('k-del', kerta(VALM_A_UID, { luotu: new Date() }));
    await assertFails(deleteDoc(
      doc(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-del')));
    await assertFails(deleteDoc(
      doc(saContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-del')));
  });

  // ── LUKU + NAKYVYYS ─────────────────────────────────────────────────────
  it('seuran valmentaja lukee JAETUN kerran', async () => {
    await seedKerta('k-jaettu', kerta(VALM_A_UID));
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-jaettu')));
  });

  it('seuran valmentaja EI lue SISAISTA kertaa (Palloliiton oma arvio)', async () => {
    await seedKerta('k-sisainen', kerta(PL_UID, { arvioija_org: 'palloliitto', arvioija_rooli: 'palloliitto', nakyvyys: 'sisainen' }));
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-sisainen')));
  });

  it('seuran kysely ILMAN nakyvyys-rajausta → estetty (Rules ei suodata kyselya)', async () => {
    await seedKerta('k-jaettu', kerta(VALM_A_UID));
    await seedKerta('k-sisainen', kerta(PL_UID, { arvioija_org: 'palloliitto', nakyvyys: 'sisainen' }));
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const kaikki = query(collection(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat'));
    await assertFails(getDocs(kaikki));
    const rajattu = query(collection(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat'),
      where('nakyvyys', '==', 'seuralle'));
    await assertSucceeds(getDocs(rajattu));
  });

  it('§7.22: pelaaja (pelaajan PIN) ei lue arviointikertoja', async () => {
    await seedKerta('k-jaettu', kerta(VALM_A_UID));
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-jaettu')));
  });

  it('§7.22: huoltaja ei lue arviointikertoja', async () => {
    await seedKerta('k-jaettu', kerta(VALM_A_UID));
    const db = testEnv.authenticatedContext(HUOLTAJA_UID, { email: 'Huoltaja@Test.fi', email_verified: true }).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-jaettu')));
  });

  it('onPalloliitto() on false ilman palloliitto/kayttajat-dokia → ei lue sisaista', async () => {
    await seedKerta('k-sisainen', kerta(PL_UID, { arvioija_org: 'palloliitto', nakyvyys: 'sisainen' }));
    const db = testEnv.authenticatedContext(PL_UID, {}).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-sisainen')));
  });
});

/* ══════════════════════════════════════════════════════════════════════════
   Review 1 — SOVELLUKSEN OIKEA PAYLOAD Rulesia vasten.
   Vanha koodi lähetti `luotu: serverTimestamp()` joka kirjoituksella, ja update-sääntö vaatii
   `request.resource.data.luotu == resource.data.luotu` → toinen klikkaus samaan kertaan
   hylättiin. Tynkätesti ei voinut nähdä sitä, eivätkä aiemmat Rules-testit, koska ne käyttivät
   updateDoc:ia joka ei koske luotu-kenttään.
══════════════════════════════════════════════════════════════════════════ */
describe('Arviointikerrat — sovelluksen payload Rulesia vasten (H1, review 1)', () => {
  const payload = (uid, lisa) => Object.assign(AH.tmAhKertaPayload({
    kehys: 'palloliitto', kausi: '2026', pvm: '2026-09-20', palloId: '12345678', seuraId: SEURA_A,
    nakyvyys: 'seuralle',
    arvioija: { uid: uid, nimi: 'Testi Arvioija', rooli: 'valmentaja', org: 'seura' },
    konteksti: { tyyppi: 'ottelu', pelipaikka: 'KP', minuutit: 60, vastustajataso: 'oma' },
    tilannekuva: { ika: 13, phv_tila: 'PRE', rae_kvartaali: 'Q2', kehitysvaihe_kaista: 'pre', joukkue: 'FCL U12' },
    kohteet: { pelin_lukeminen: { arvo: 4, pvm: '2026-09-20' } },
    aikaleima: serverTimestamp(),
  }), lisa || {});

  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });

  it('1. klikkaus (luonti, luotu mukana) → sallittu', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const r = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-app');
    await assertSucceeds(setDoc(r, Object.assign(payload(VALM_A_UID), { luotu: serverTimestamp() }), { merge: true }));
  });

  it('2. klikkaus ILMAN luotu-kenttää → sallittu (korjattu kirjoituspolku)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const r = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-app2');
    await assertSucceeds(setDoc(r, Object.assign(payload(VALM_A_UID), { luotu: serverTimestamp() }), { merge: true }));
    const toinen = payload(VALM_A_UID, { kohteet: { pressing: { arvo: 3, pvm: '2026-09-20' } } });
    await assertSucceeds(setDoc(r, toinen, { merge: true }));   // ei luotu-kenttää
  });

  it('2. klikkaus luotu-kentän kanssa → HYLÄTÄÄN (tämä oli tuotantobugi)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const r = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-app3');
    await assertSucceeds(setDoc(r, Object.assign(payload(VALM_A_UID), { luotu: serverTimestamp() }), { merge: true }));
    await assertFails(setDoc(r, Object.assign(
      payload(VALM_A_UID, { kohteet: { pressing: { arvo: 3, pvm: '2026-09-20' } } }),
      { luotu: serverTimestamp() }), { merge: true }));
  });

  it('jaettu payload ei sisällä luotu-kenttää (kirjoituspolku lisää sen vain luonnissa)', () => {
    expect(Object.keys(payload(VALM_A_UID))).not.toContain('luotu');
  });

  /* Review-kierros 2, löydös A: kirjoitus alkaa tx.get():lla, ja päivän ensimmäisellä
     klikkauksella dokumenttia EI OLE. Jos lukusääntö evaluoi `resource.data.nakyvyys`
     olemattomalle dokumentille, luku hylätään ja koko transaktio kaatuu ennen kirjoitusta —
     jokaisella seuran käyttäjällä, mutta EI super-adminilla (onSuperAdmin osuu ketjussa ensin),
     joten pelkkä SA-testaus näyttäisi toimivalta. */
  it('valmentaja saa lukea OLEMATTOMAN kerran (muuten tx.get kaataa 1. klikkauksen)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'ei-ole-olemassa')));
  });

  it('SOVELLUKSEN TRANSAKTIO valmentajana: 1. klikkaus läpi (get + kerta + pikakenttä)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const kertaRef = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-tx1');
    const pelaajaRef = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID);
    const sisRef = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'sisainen', 'tiedot');
    await assertSucceeds(runTransaction(db, async (tx) => {
      const snap = await tx.get(kertaRef);
      const data = Object.assign({}, payload(VALM_A_UID));
      if (!snap.exists()) data.luotu = serverTimestamp();
      tx.set(kertaRef, data, { merge: true });
      tx.set(sisRef, { seuraId: SEURA_A, arviointi_havaittu: { pelin_lukeminen: 4 }, arviointi_pvm: '2026-09-20' }, { merge: true });   // v3.79: A-pikakentät sisainen/tiedot:iin
    }));
    // v3.79: sama transaktio pelaajadokumentin pikakentillä hylätään kokonaan
    await assertFails(runTransaction(db, async (tx) => {
      await tx.get(kertaRef);
      tx.set(kertaRef, payload(VALM_A_UID), { merge: true });
      tx.set(pelaajaRef, { arviointi_havaittu: { pelin_lukeminen: 4 }, arviointi_pvm: '2026-09-20' }, { merge: true });
    }));
  });

  it('SOVELLUKSEN TRANSAKTIO valmentajana: 2. klikkaus samaan kertaan läpi', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const kertaRef = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-tx2');
    const sisRef = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'sisainen', 'tiedot');
    const kirjoita = (avain, arvo) => runTransaction(db, async (tx) => {
      const snap = await tx.get(kertaRef);
      const kohteet = {}; kohteet[avain] = { arvo: arvo, pvm: '2026-09-20' };
      const data = Object.assign({}, payload(VALM_A_UID, { kohteet: kohteet }));
      if (!snap.exists()) data.luotu = serverTimestamp();
      tx.set(kertaRef, data, { merge: true });
      tx.set(sisRef, { seuraId: SEURA_A, arviointi_pvm: '2026-09-20' }, { merge: true });   // v3.79
    });
    await assertSucceeds(kirjoita('pelin_lukeminen', 4));
    await assertSucceeds(kirjoita('pressing', 3));
  });

  it('kohteen poisto (Ei nähty) omasta kerrasta 24 h sisällä → sallittu', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const r = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'arviointikerrat', 'k-del-kohde');
    await assertSucceeds(setDoc(r, Object.assign(payload(VALM_A_UID), { luotu: serverTimestamp() }), { merge: true }));
    await assertSucceeds(updateDoc(r, { 'kohteet.pelin_lukeminen': deleteField(), paivitetty: serverTimestamp() }));
  });
});

/* ══ KENTTÄTARKKAILUT — kohdennettu pelihavainto (v3.20) ══════════════════
   Oma kokoelma, EI `havainnot`. Ratkaiseva ero: `havainnot`-lukusääntö sisältää
   onAnonymous()-ehdon (pelaajan PIN-istunto) eikä sitä ole rajattu omaan pelaajaan.
   Kenttätarkkailu on valmentajan havainto alaikäisestä, eikä sitä näytetä pelaajalle. */
describe('Kenttätarkkailut — valmentajan havainto, EI pelaajalle (v3.20)', () => {
  const tarkkailu = (uid, lisa2) => Object.assign({
    tyyppi: 'kenttatarkkailu',
    palloId: '12345678', pelaajaId: PELAAJA_UID, seuraId: SEURA_A, valmentajaUid: uid,
    tila: 'valmis',
    ottelu: { kalenteriId: null, vastustaja: 'FC X', pvm: '2026-09-28', pelimuoto: '11v11' },
    puoliaika: 1, suunta: { hyokkaysOikealle: true, seisoo: 'lahi' },
    ikataso: 'u1315', pelipaikka: 'LA', kirjattavat: ['syotto', 'laukaus'], jaksofokus: null,
    malli: { xt: 'singh_12x8_v1', xg: 'xg_geom_v0_esimerkki', boksi: 'boksi_v0_esimerkki' },
    merkinnat: [{ id: 1, t: 250, tyyppi: 'laukaus', piste: { len: 88, wid: 50 }, tulos: 'torjuttu' }],
    lahde: 'live',
    luotu: new Date(),
  }, lisa2 || {});

  const polku = (db, pid, id) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid || PELAAJA_UID, 'kenttatarkkailut', id);
  /* v3.20 id-lukko: doc-id on paatyttava KIRJOITTAJAN uid:hen. Jos assertFails-testi kayttaisi
     muuta id:ta, se kaatuisi id-lukkoon eika siihen saantoon jota se vaittaa testaavansa —
     eli olisi vihrea vaarasta syysta. Siksi jokainen luontitesti rakentaa id:n tekijan uid:sta. */
  const idOma = (uid, etuliite) => (etuliite || '2026-09-28_1000') + '_' + uid;

  async function seedTarkkailu(id, data) {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kenttatarkkailut', id), data);
    });
  }

  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });

  // ── LUKU ────────────────────────────────────────────────────────────────
  /* VP-POLKU (2026-09-28): "vp pääsi nyt sisään mutta tallennus epäonnistui". Tämä pari
     erottaa kaksi mahdollista syytä: onko säännössä vika vai tunnuksessa. Jos tämä on
     vihreä, sääntö sallii VP:n luonnin — ja jos tallennus silti epäonnistuu tuotannossa,
     syy on claimissa (rooli ei ole 'vp') tai datassa, ei säännössä.
     Pelaaja ILMAN joukkuetta on tarkoituksellinen: se on tiukin tapaus, koska pelkkä
     valmentaja ei pääse siihen käsiksi lainkaan. */
  async function seedJoukkueetonPelaaja() {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'seurat', SEURA_A, 'pelaajat', 'p-ei-joukkuetta'), {
        etunimi: 'Ei', sukunimi: 'Joukkuetta', seuraId: SEURA_A, joukkueet: [], aktiivinen: true,
      });
    });
  }

  it('VP luo kenttätarkkailun myös pelaajalle jolla EI ole joukkuetta', async () => {
    await seedJoukkueetonPelaaja();
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(polku(db, 'p-ei-joukkuetta', idOma(VP_A_UID)), tarkkailu(VP_A_UID)));
  });

  it('EI VACUOUS: pelkkä valmentaja EI luo joukkueettomalle pelaajalle', async () => {
    await seedJoukkueetonPelaaja();
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(polku(db, 'p-ei-joukkuetta', idOma(VALM_A_UID)), tarkkailu(VALM_A_UID)));
  });

  it('TIETOSUOJA: anonyymi PIN-istunto EI lue kenttätarkkailua', async () => {
    await seedTarkkailu('t1', tarkkailu(VALM_A_UID));
    await assertFails(getDoc(polku(anonContext().firestore(), null, 't1')));
  });

  it('TIETOSUOJA: huoltaja EI lue kenttätarkkailua', async () => {
    await seedTarkkailu('t1', tarkkailu(VALM_A_UID));
    await assertFails(getDoc(polku(huoltajaContext().firestore(), null, 't1')));
  });

  it('toisen seuran valmentaja EI lue (tenant-eristys)', async () => {
    await seedTarkkailu('t1', tarkkailu(VALM_A_UID));
    await assertFails(getDoc(polku(valmentajaContext(VALM_B_UID, SEURA_B).firestore(), null, 't1')));
  });

  it('EI VACUOUS: oman seuran valmentaja, johto ja SA lukevat', async () => {
    await seedTarkkailu('t1', tarkkailu(VALM_A_UID));
    await assertSucceeds(getDoc(polku(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), null, 't1')));
    await assertSucceeds(getDoc(polku(vpContext(SEURA_A).firestore(), null, 't1')));
    await assertSucceeds(getDoc(polku(saContext().firestore(), null, 't1')));
  });

  it('toisen valmentajan tarkkailu on luettavissa omassa seurassa (yhteinen työkalu)', async () => {
    await seedTarkkailu('t1', tarkkailu(VP_A_UID));
    await assertSucceeds(getDoc(polku(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), null, 't1')));
  });

  // ── LUONTI ──────────────────────────────────────────────────────────────
  it('oman joukkueen valmentaja luo tarkkailun omalla uid:lla → sallittu', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(polku(db, null, idOma(VALM_A_UID)), tarkkailu(VALM_A_UID)));
  });

  it('tarkkailu TOISEN valmentajan nimissä → estetty', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(polku(db, null, idOma(VALM_A_UID)), tarkkailu(VP_A_UID)));
  });

  it('valmentaja EI luo MUUN joukkueen pelaajaan → estetty', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(polku(db, PELAAJA_A2_UID, idOma(VALM_A_UID)), tarkkailu(VALM_A_UID)));
  });

  it('tenant-eristys: seuran B valmentaja ei kirjoita seuran A pelaajaan', async () => {
    const db = valmentajaContext(VALM_B_UID, SEURA_B).firestore();
    await assertFails(setDoc(polku(db, null, idOma(VALM_B_UID)), tarkkailu(VALM_B_UID)));
  });

  it('anonyymi EI luo tarkkailua', async () => {
    await assertFails(setDoc(polku(anonContext().firestore(), null, idOma(ANON_UID)), tarkkailu(ANON_UID)));
  });

  it('luotu-vartija: ilman kelvollista luotu-kenttää luonti estyy (A5)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const ilman = tarkkailu(VALM_A_UID);
    delete ilman.luotu;
    await assertFails(setDoc(polku(db, null, idOma(VALM_A_UID, 'eiluotua')), ilman));
    await assertFails(setDoc(polku(db, null, idOma(VALM_A_UID, 'strluotu')),
      Object.assign({}, tarkkailu(VALM_A_UID), { luotu: '2026-09-28' })));
  });

  // ── KIELLETYT KENTÄT ────────────────────────────────────────────────────
  /* Nämä kääntäisivät toisen näkymän tulkitsemaan dokumentin väärin: Masterin
     paivitaAdarPikakentat lukisi `pisteet`:n ADAR-pisteinä, ja Pelaaja_v7 näyttäisi
     `narratiivi`/`teksti`/`oppimisnakokohta`-kentän lapselle. */
  it.each(['pisteet', 'narratiivi', 'teksti', 'oppimisnakokohta'])(
    'kielletty kenttä %s estää luonnin', async (kentta) => {
      const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
      const data = tarkkailu(VALM_A_UID);
      data[kentta] = kentta === 'pisteet' ? { a: 3 } : 'tekstiä lapselle';
      await assertFails(setDoc(polku(db, null, idOma(VALM_A_UID, 'kielletty')), data));
    });

  it.each(['pisteet', 'narratiivi', 'teksti', 'oppimisnakokohta'])(
    'kielletty kenttä %s estää myös päivityksen', async (kentta) => {
      await seedTarkkailu('t1', tarkkailu(VALM_A_UID));
      const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
      const data = tarkkailu(VALM_A_UID);
      data[kentta] = kentta === 'pisteet' ? { a: 3 } : 'tekstiä lapselle';
      await assertFails(setDoc(polku(db, null, 't1'), data));
    });

  // ── ID-LUKKO JA TEKIJÄN MUUTTUMATTOMUUS (review 3) ──────────────────────
  /* Ilman id-lukkoa valmentaja voisi varata dokumentin TOISEN uid:llä päättyvällä id:llä. Kun
     tämä toinen sitten tallentaisi omansa, kirjoitus olisi update eikä create — ja update-sääntö
     torjuisi sen, koska resource.data.valmentajaUid ei ole hän. Hiljainen lukko. */
  it('id ei saa päättyä TOISEN valmentajan uid:hen', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(polku(db, null, idOma(VP_A_UID)), tarkkailu(VALM_A_UID)));
  });

  it('EI VACUOUS: omalla uid:llä päättyvä id kelpaa', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(polku(db, null, idOma(VALM_A_UID)), tarkkailu(VALM_A_UID)));
  });

  it('tekijää ei voi vaihtaa päivityksessä (dokumenttia ei siirretä toisen nimiin)', async () => {
    await seedTarkkailu('t1', tarkkailu(VALM_A_UID));
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(polku(db, null, 't1'),
      Object.assign({}, tarkkailu(VALM_A_UID), { valmentajaUid: VP_A_UID })));
  });

  // ── PÄIVITYS ────────────────────────────────────────────────────────────
  it('sama valmentaja päivittää oman tarkkailunsa (2. puoliaika samaan dokumenttiin)', async () => {
    await seedTarkkailu('t1', tarkkailu(VALM_A_UID));
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(polku(db, null, 't1'),
      Object.assign({}, tarkkailu(VALM_A_UID), { puoliaika: 2 })));
  });

  it('TOISEN valmentajan tarkkailua ei muokata', async () => {
    await seedTarkkailu('t1', tarkkailu(VP_A_UID));
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(polku(db, null, 't1'),
      Object.assign({}, tarkkailu(VP_A_UID), { puoliaika: 2 })));
  });

  it('anonyymi ei päivitä (toisin kuin havainnot-kokoelmassa)', async () => {
    await seedTarkkailu('t1', tarkkailu(VALM_A_UID));
    await assertFails(setDoc(polku(anonContext().firestore(), null, 't1'),
      Object.assign({}, tarkkailu(VALM_A_UID), { puoliaika: 2 })));
  });

  // ── POISTO ──────────────────────────────────────────────────────────────
  it('valmentaja ei poista, johto ja SA poistavat', async () => {
    await seedTarkkailu('t1', tarkkailu(VALM_A_UID));
    await assertFails(deleteDoc(polku(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), null, 't1')));
    await assertSucceeds(deleteDoc(polku(vpContext(SEURA_A).firestore(), null, 't1')));
    await seedTarkkailu('t2', tarkkailu(VALM_A_UID));
    await assertSucceeds(deleteDoc(polku(saContext().firestore(), null, 't2')));
  });
});

/* ══ HAVAINNON KUMOAMINEN (v3.21) ═════════════════════════════════════════
   Kumoaminen on tilamuutos eikä poisto. Vain TEKIJÄ saa perua oman havaintonsa — muuten toinen
   valmentaja voisi pyyhkiä kollegan arvion peliälystä pois. */
describe('Havainnon kumoaminen — vain tekijä (v3.21)', () => {
  const polkuH = (db, id) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', id || 'hav-kumo');

  async function seedKumottava(tekija) {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(polkuH(context.firestore()), {
        tyyppi: 'adar_pikakortti', tila: 'valmis', pelaaja_lukenut: false,
        tekija_uid: tekija, pisteet: { A: 2, D: 1 },
        luotu: new Date(), pvm: '2026-09-28',
        nakyvyys: 'pelaaja',   // v3.22: P6-kuittaustesti vaatii pelaajalle näkyvän havainnon
      });
    });
  }

  const peru = { tila: 'peruttu', peruttu: new Date(), peruttu_uid: VALM_A_UID };

  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });

  it('tekijä voi perua oman havaintonsa', async () => {
    await seedKumottava(VALM_A_UID);
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(polkuH(db), peru));
  });

  it('toinen saman joukkueen valmentaja EI voi perua', async () => {
    await seedKumottava(VP_A_UID);
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(polkuH(db), Object.assign({}, peru, { peruttu_uid: VALM_A_UID })));
  });

  it('pelaaja (PIN) EI voi perua', async () => {
    await seedKumottava(VALM_A_UID);
    await assertFails(updateDoc(polkuH(pelaajaItseContext().firestore()), peru));
  });

  it('pisteitä ei voi muuttaa samassa kirjoituksessa (peruttua ei "korjata" hiljaa)', async () => {
    await seedKumottava(VALM_A_UID);
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(polkuH(db), Object.assign({}, peru, { pisteet: { A: 3, D: 3 } })));
  });

  it('SA voi perua kenen tahansa havainnon', async () => {
    await seedKumottava(VP_A_UID);
    await assertSucceeds(updateDoc(polkuH(saContext().firestore()), peru));
  });

  /* Sääntö saa koskea VAIN peruutukseen — tavallinen päivitys ei saa kiristyä. */
  it('EI VACUOUS: tavallinen päivitys toimii yhä toisen havaintoon', async () => {
    await seedKumottava(VP_A_UID);
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(polkuH(db), { narratiivi: 'täydennys' }));
  });

  it('pelaaja saa yhä merkitä luetuksi (P6-kuittaus ennallaan)', async () => {
    await seedKumottava(VALM_A_UID);
    await assertSucceeds(updateDoc(polkuH(pelaajaItseContext().firestore()), { pelaaja_lukenut: true }));
  });

  /* Peruutus ei saa olla kumottavissa: ilman lukkoa kuka tahansa joukkueen valmentaja voisi
     palauttaa perutun havainnon 'valmis'-tilaan tai muuttaa sen pisteitä. */
  describe('jo peruttu havainto on lukittu', () => {
    async function seedPeruttu() {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(polkuH(context.firestore(), 'hav-jo-peruttu'), {
          tyyppi: 'adar_pikakortti', tila: 'peruttu', tekija_uid: VALM_A_UID,
          pisteet: { A: 2 }, luotu: new Date(), peruttu_uid: VALM_A_UID,
        });
      });
    }

    it('tekijä EI voi palauttaa sitä valmis-tilaan', async () => {
      await seedPeruttu();
      const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
      await assertFails(updateDoc(polkuH(db, 'hav-jo-peruttu'), { tila: 'valmis' }));
    });

    it('toinen valmentaja EI voi muuttaa sen pisteitä', async () => {
      await seedPeruttu();
      const db = valmentajaContext(VP_A_UID, SEURA_A).firestore();
      await assertFails(updateDoc(polkuH(db, 'hav-jo-peruttu'), { pisteet: { A: 3 } }));
    });

    it('pelaaja EI voi koskea siihen', async () => {
      await seedPeruttu();
      await assertFails(updateDoc(polkuH(pelaajaItseContext().firestore(), 'hav-jo-peruttu'), { pelaaja_lukenut: true }));
    });

    it('SA voi korjata (hallintatoimi)', async () => {
      await seedPeruttu();
      await assertSucceeds(updateDoc(polkuH(saContext().firestore(), 'hav-jo-peruttu'), { tila: 'valmis' }));
    });
  });

  /* v3.23 — PERUMISEN OIKEUS LAAJENI. Juurisyy: `valmentaja_viesti`-dokumenteilla ei ole
     `tekija_uid`-kenttää vaan `valmentajaUid`, joten viestin kirjoittaja EI voinut perua
     omaa viestiään — vain SA pystyi. Lisäksi seuran johdon on voitava poistaa asiaton
     teksti lapsen näkymistä. */
  async function seedViestiDoc(lahettaja) {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(polkuH(context.firestore()), {
        tyyppi: 'valmentaja_viesti', tila: 'valmis', nakyvyys: 'pelaaja',
        teksti: 'Hyvä treeni', valmentajaUid: lahettaja,
        pelaaja_lukenut: false, luotu: new Date(), pvm: '2026-09-28',
      });
    });
  }

  it('viestin kirjoittaja voi perua OMAN viestinsä (valmentajaUid)', async () => {
    await seedViestiDoc(VALM_A_UID);
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(polkuH(db), peru));
  });

  it('toinen valmentaja EI voi perua kollegan viestiä', async () => {
    await seedViestiDoc(VALM_A_UID);
    const db = valmentajaContext(VALM_B_UID, SEURA_A).firestore();
    await assertFails(updateDoc(polkuH(db), { ...peru, peruttu_uid: VALM_B_UID }));
  });

  it('VP voi perua toisen valmentajan havainnon (asiaton teksti)', async () => {
    await seedKumottava(VALM_A_UID);
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(polkuH(db), { ...peru, peruttu_uid: VP_A_UID }));
  });

  it('VP EI voi perua TOISEN SEURAN merkintää', async () => {
    await seedKumottava(VALM_A_UID);
    const db = vpContext(SEURA_B).firestore();
    await assertFails(updateDoc(polkuH(db), { ...peru, peruttu_uid: VP_A_UID }));
  });

  it('VP ei voi muuttaa pisteitä samassa kirjoituksessa', async () => {
    await seedKumottava(VALM_A_UID);
    const db = vpContext(SEURA_A).firestore();
    await assertFails(updateDoc(polkuH(db), { ...peru, pisteet: { A: 3 } }));
  });
});

/* ══ NÄKYVYYS (v3.22) ═════════════════════════════════════════════════════
   Anonyymi pelaajaistunto ja huoltaja näkivät kaikki valmiit havainnot, joten Taso 1:n
   "Valmentajan muistiinpano" meni 8–12-vuotiaalle sellaisenaan. Nyt kumpikin näkee vain
   havainnot, jotka valmentaja on merkinnyt pelaajalle. */
describe('Havainnon näkyvyys — vain merkityt pelaajalle (v3.22)', () => {
  const polkuN = (db, id) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', id);

  async function seedNak(id, nakyvyys) {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const data = {
        tyyppi: 'adar_pikakortti', tila: 'valmis', pelaaja_lukenut: false,
        tekija_uid: VALM_A_UID, narratiivi: 'Hyvä liike', pisteet: { A: 2 }, luotu: new Date(),
      };
      if (nakyvyys !== undefined) data.nakyvyys = nakyvyys;
      await setDoc(polkuN(context.firestore(), id), data);
    });
  }

  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });

  // ── LUKU ────────────────────────────────────────────────────────────────
  it('pelaaja lukee pelaajalle merkityn', async () => {
    await seedNak('n-pelaaja', 'pelaaja');
    await assertSucceeds(getDoc(polkuN(pelaajaItseContext().firestore(), 'n-pelaaja')));
  });

  it('pelaaja EI lue valmentajille merkittyä', async () => {
    await seedNak('n-valm', 'valmentajat');
    await assertFails(getDoc(polkuN(pelaajaItseContext().firestore(), 'n-valm')));
  });

  /* Migraatio asettaa vanhoille 'pelaaja'. Puuttuva arvo tarkoittaa siis kirjoitusta, joka ei
     ole käynyt kytkimen läpi — fail-closed. */
  it('pelaaja EI lue havaintoa jolta kenttä puuttuu (fail-closed)', async () => {
    await seedNak('n-puuttuu', undefined);
    await assertFails(getDoc(polkuN(pelaajaItseContext().firestore(), 'n-puuttuu')));
  });

  it.each([['pelaaja', true], ['valmentajat', false]])(
    'huoltaja ja nakyvyys=%s → sallittu=%s', async (arvo, sallittu) => {
      await seedNak('n-h-' + arvo, arvo);
      const p = getDoc(polkuN(huoltajaContext().firestore(), 'n-h-' + arvo));
      if (sallittu) await assertSucceeds(p); else await assertFails(p);
    });

  it('valmentaja lukee kaikki (näkyvyys ei rajaa henkilöstöä)', async () => {
    await seedNak('n-valm2', 'valmentajat');
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(getDoc(polkuN(db, 'n-valm2')));
  });

  // ── ANONYYMIN KIRJOITUS ─────────────────────────────────────────────────
  it('pelaaja voi merkitä luetuksi', async () => {
    await seedNak('n-luku', 'pelaaja');
    await assertSucceeds(updateDoc(polkuN(pelaajaItseContext().firestore(), 'n-luku'), { pelaaja_lukenut: true }));
  });

  /* Anonyymi sai aiemmin muuttaa MITÄ TAHANSA kenttää — myös omia pisteitään ja näkyvyyttään. */
  it.each([
    ['pisteet', { pisteet: { A: 3 } }],
    ['narratiivi', { narratiivi: 'muutettu' }],
    ['tila', { tila: 'luonnos' }],
    ['nakyvyys', { nakyvyys: 'valmentajat' }],
  ])('anonyymi EI voi muuttaa kenttää %s', async (_n, muutos) => {
    await seedNak('n-kirj', 'pelaaja');
    await assertFails(updateDoc(polkuN(pelaajaItseContext().firestore(), 'n-kirj'), muutos));
  });

  it('pelaaja ei voi liittää lukukuittaukseen muuta kenttää', async () => {
    await seedNak('n-yhd', 'pelaaja');
    await assertFails(updateDoc(polkuN(pelaajaItseContext().firestore(), 'n-yhd'),
      { pelaaja_lukenut: true, pisteet: { A: 3 } }));
  });

  it('pelaaja ei voi kuitata valmentajille merkittyä', async () => {
    await seedNak('n-valm3', 'valmentajat');
    await assertFails(updateDoc(polkuN(pelaajaItseContext().firestore(), 'n-valm3'), { pelaaja_lukenut: true }));
  });

  // ── LIST-KYSELY ─────────────────────────────────────────────────────────
  /* Firestore hyväksyy LIST-kyselyn vain jos sääntö toteutuu KAIKILLE mahdollisille
     osumille. Siksi `nakyvyys`-ehto on pakko olla itse kyselyssä — ei vain suodattimena
     clientissä. Tämä pari pitää Pelaaja_v7:n kyselyn ja säännön synkassa: jos
     `_p6KaynnistakuuntelIja`:sta poistaisi ehdon, alempi testi kertoo että listener
     lakkaisi toimimasta kokonaan (ei siis "vuotaisi" vaan hylkäisi kyselyn). */
  const listKysely = (db, ehdot) => query(
    collection(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot'), ...ehdot);

  it('pelaaja LIST nakyvyys-ehdolla → sallittu', async () => {
    await seedNak('n-list', 'pelaaja');
    await assertSucceeds(getDocs(listKysely(pelaajaItseContext().firestore(),
      [where('tila', '==', 'valmis'), where('nakyvyys', '==', 'pelaaja'), limit(50)])));
  });

  it('pelaaja LIST ILMAN nakyvyys-ehtoa → hylätty', async () => {
    await seedNak('n-list2', 'pelaaja');
    await assertFails(getDocs(listKysely(pelaajaItseContext().firestore(),
      [where('tila', '==', 'valmis'), limit(50)])));
  });

  /* Vanhempi_v2 lukee saman kokoelman ERI kyselyllä (tyyppi:'valmentaja_viesti') ja
     anonyymina (r.1443). Se rikkoutui katselmoinnissa juuri tästä: ilman nakyvyys-ehtoa
     koko kysely hylätään, jolloin Viestit-välilehti tyhjenee myös vanhoista viesteistä
     — ei siis vuoda vaan katoaa. */
  async function seedViesti(id) {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(polkuN(context.firestore(), id), {
        tyyppi: 'valmentaja_viesti', tila: 'valmis', nakyvyys: 'pelaaja',
        teksti: 'Hienoa työtä!', valmentajaUid: VALM_A_UID,
        pelaaja_lukenut: false, vanhempi_lukenut: false, luotu: new Date(),
      });
    });
  }

  it('Vanhempi_v2:n kysely (tyyppi + nakyvyys) → sallittu', async () => {
    await seedViesti('n-viesti');
    await assertSucceeds(getDocs(listKysely(huoltajaContext().firestore(),
      [where('tyyppi', '==', 'valmentaja_viesti'), where('nakyvyys', '==', 'pelaaja'), limit(20)])));
  });

  it('Vanhempi_v2:n kysely ILMAN nakyvyys-ehtoa → hylätty', async () => {
    await seedViesti('n-viesti2');
    await assertFails(getDocs(listKysely(huoltajaContext().firestore(),
      [where('tyyppi', '==', 'valmentaja_viesti'), limit(20)])));
  });
});

/* ══════════════════════════════════════════════════════════════════════════════════════════
   VAIHE 0 · TAVOITETILA (CODE_BRIEF_PELAAJAN_TUNNISTUS v2) — VIHREÄ v3.28:sta (PR 3)
   PR 0 kirjasi nämä punaisina (`it.fails`) NYKYTILA-parien kanssa; PR 3 sulki anonyymin pääsyn,
   joten `.fails` ja NYKYTILA-parit on poistettu. Anonyymi istunto on yhä mahdollinen julkisella
   avaimella (kunnes provider suljetaan), joten nämä pysyvät regressiovartijoina.
══════════════════════════════════════════════════════════════════════════════════════════ */
describe('Vaihe 0 · tavoitetila (v3.28: anonyymi suljettu)', () => {
  beforeEach(async () => { await seedSeuraAndPelaaja(); });

  const kirjaus = () => ({ tyyppi: 'T', tehty: true, kesto_min: 30, fiilinki: 4, rpe: 6, lahde: 'pelaaja', luotu: new Date() });

  /* EI VACUOUS: jokainen evätty operaatio ajetaan ensin oikealla identiteetillä (assertSucceeds),
     joten assertFails ei voi mennä läpi kirjoitusvirheestä (väärä polku / puuttuva seed). */
  it('anonyymi listaa toisen seuran pelaajat → evätty (seuran VP listaa)', async () => {
    await assertSucceeds(getDocs(collection(vpContext(SEURA_B).firestore(), 'seurat', SEURA_B, 'pelaajat')));
    await assertFails(getDocs(collection(anonContext().firestore(), 'seurat', SEURA_B, 'pelaajat')));
  });
  it('anonyymi hakee yksittäisen toisen seuran pelaajan → evätty (pelaaja itse hakee)', async () => {
    await assertSucceeds(getDoc(doc(pelaajaContext(SEURA_B, PELAAJA_B_UID).firestore(), 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID)));
    await assertFails(getDoc(doc(anonContext().firestore(), 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID)));
  });
  it('anonyymi luo kirjaukset-merkinnän → evätty (pelaaja itse luo)', async () => {
    await assertFails(setDoc(
      doc(anonContext().firestore(), 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID, 'kirjaukset', '2026-09-29'), kirjaus()));
    await assertSucceeds(setDoc(
      doc(pelaajaContext(SEURA_B, PELAAJA_B_UID).firestore(), 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID, 'kirjaukset', '2026-09-29'), kirjaus()));
  });
  /* Pelaaja A = PELAAJA_UID (seura A), pelaaja B = PELAAJA_A2_UID (sama seura). Ennen v3.28:aa
     anonyymi PIN-istunto ei kantanut pelaajan identiteettiä, joten A:n istunto luki B:n dokumentin. */
  it('pelaajatunnus A lukee pelaajan B samassa seurassa → evätty (B itse lukee)', async () => {
    await assertSucceeds(getDoc(doc(pelaajaContext(SEURA_A, PELAAJA_A2_UID).firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID)));
    await assertFails(getDoc(doc(anonContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID)));
    await assertFails(getDoc(doc(pelaajaItseContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID)));
  });
});

/* ══════════════════════════════════════════════════════════════════════════════════════════
   v3.28 · ANONYYMI EVÄTTY KAIKILLA ENTISILLÄ PELAAJAPOLUILLA (Vaihe 0 / PR 3)
   Jokainen rivi on operaatio, joka ennen v3.28:aa ONNISTUI anonyymina. Sama operaatio ajetaan
   pelaajatokenilla (assertSucceeds = positiivinen kontrolli) ja anonyymina (assertFails).
══════════════════════════════════════════════════════════════════════════════════════════ */
describe('v3.28 · anonyymi evätty (positiivinen kontrolli pelaajatokenilla)', () => {
  const P = (...seg) => ['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, ...seg];
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await seedHavainto();
    await seedKehu();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const f = ctx.firestore();
      await setDoc(doc(f, 'seurat', SEURA_A, 'kalenteri', 'kal-anon'), { otsikko: 'Treeni', luoja_uid: VALM_A_UID });
      await setDoc(doc(f, ...P('notifikaatiot', 'n-anon')), { tyyppi: 'peruttu', teksti: 'x', luettu: false });
      await setDoc(doc(f, ...P('havainnot', 'n-anon')), { tila: 'valmis', nakyvyys: 'pelaaja', pelaaja_lukenut: false });
      await setDoc(doc(f, ...P('havainnot', 'v-anon')), { tyyppi: 'valmentaja_viesti', tila: 'valmis', nakyvyys: 'pelaaja', teksti: 'x', valmentajaUid: VALM_A_UID, luotu: new Date() });
      await setDoc(doc(f, ...P('idp_kausi', '2026')), { tavoitteet: [] });
      await setDoc(doc(f, ...P('idp', 'idp-anon')), { teksti: 'x' });
      await setDoc(doc(f, 'seurat', SEURA_A, 'kalenteri', 'kal-anon', 'lasnaolijat', PELAAJA_UID), { tila: 'paikalla' });
    });
  });
  const OPS = [
    ['pelaajadokumentin get', (db) => getDoc(doc(db, ...P()))],
    ['xp/streak-päivitys', (db) => updateDoc(doc(db, ...P()), { xp: 10, streak: 1 })],
    ['havainnon luku (nakyvyys=pelaaja)', (db) => getDoc(doc(db, ...P('havainnot', 'n-anon')))],
    ['havaintojen list nakyvyys-ehdolla', (db) => getDocs(query(collection(db, ...P('havainnot')), where('nakyvyys', '==', 'pelaaja'), limit(50)))],
    ['havainnon lukukuittaus', (db) => updateDoc(doc(db, ...P('havainnot', 'n-anon')), { pelaaja_lukenut: true })],
    ['kehun luku', (db) => getDoc(doc(db, ...P('kehut', 'kehu1')))],
    ['kirjauksen luonti', (db) => setDoc(doc(db, ...P('kirjaukset', '2026-10-01')), { fiilinki: 4, lahde: 'pelaaja', luotu: new Date() })],
    ['notifikaation luku', (db) => getDoc(doc(db, ...P('notifikaatiot', 'n-anon')))],
    ['viestit (valmentaja_viesti, Vanhempi/Pelaaja-kysely)', (db) => getDocs(query(collection(db, ...P('havainnot')),
      where('tyyppi', '==', 'valmentaja_viesti'), where('nakyvyys', '==', 'pelaaja'), limit(20)))],
    ['kausitavoitteen luku (idp_kausi)', (db) => getDoc(doc(db, ...P('idp_kausi', '2026')))],
    ['kausitavoitteen sitoumus (idp_kausi write)', (db) => setDoc(doc(db, ...P('idp_kausi', '2026')),
      { pelaaja_sitoumus: { itsearvio: { q1: 'a' }, sitoumus_pvm: '2026-10-01T10:00:00.000Z', vahvistettu_pvm: null } }, { merge: true })],
    ['läsnäolon luku', (db) => getDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal-anon', 'lasnaolijat', PELAAJA_UID))],
    ['oma saatavuus (RSVP, olemassa oleva rivi)', (db) => updateDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'kal-anon', 'lasnaolijat', PELAAJA_UID),
      { saatavuus: 'tulossa', rooli: 'pelaaja', paivitetty: new Date().toISOString() })],
  ];
  for (const [nimi, op] of OPS) {
    it(nimi + ': pelaajatoken sallittu, anonyymi evätty', async () => {
      await assertSucceeds(op(pelaajaItseContext().firestore()));
      await assertFails(op(anonContext().firestore()));
    });
  }
  it('kalenterin luku: v3.55 (B4) pelaajatoken EI lue (callable haePelaajanKalenteri), anonyymi ei', async () => {
    await assertFails(getDoc(doc(pelaajaItseContext().firestore(), 'seurat', SEURA_A, 'kalenteri', 'kal-anon')));
    await assertFails(getDoc(doc(anonContext().firestore(), 'seurat', SEURA_A, 'kalenteri', 'kal-anon')));
  });
  it('IDP (idp/{id}): v3.79 (2e) kokoelma suljettu — huoltaja, anonyymi ja SA eivät lue eivätkä kirjoita', async () => {
    for (const ctx of [huoltajaContext(), anonContext(), saContext()]) {
      await assertFails(getDoc(doc(ctx.firestore(), ...P('idp', 'idp-anon'))));
      await assertFails(setDoc(doc(ctx.firestore(), ...P('idp', 'idp-uusi')), { teksti: 'x' }));
    }
  });
  it('VARTIJA: pelaajatoken (seura) EI pääse Solon players-kokoelmaan', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'players', 'solo-v328'), { parent_uid: 'p-v328', child_pin: '1234', playerCode: 'TMP-V328AA', seuraId: null, nimi: 'L' });
    });
    const pel = pelaajaItseContext().firestore();
    await assertFails(getDoc(doc(pel, 'players', 'solo-v328')));
    await assertFails(updateDoc(doc(pel, 'players', 'solo-v328'), { nimi: 'X' }));
    await assertFails(getDocs(collection(pel, 'players')));
  });
  it('VARTIJA: Rules-tiedostossa ei ole onAnonymous-sanaa eikä anonymous-provider-ehtoa (ei palaa kopioimalla)', () => {
    const rules = readFileSync(RULES_PATH, 'utf8');
    expect(rules).not.toMatch(/onAnonymous/);
    expect(rules).not.toMatch(/sign_in_provider\s*==\s*'anonymous'/);
  });
  /* PR 1:n token: claim on `pelaajaSeuraId`, EI `seuraId` — `onOmaSeura()` lukee pelkän
     `token.seuraId`:n, joten `seuraId`-claim avaisi pelaajalle koko seuran (myös valmentajien
     havainnot). Tämä vartija on vihreä jo nyt ja pysyy vihreänä. */
  it('VARTIJA: pelaajatoken (pelaajaSeuraId) EI läpäise onOmaSeura-haaroja — ei lue toista pelaajaa', async () => {
    const pel = testEnv.authenticatedContext('pel_' + SEURA_A + '_' + PELAAJA_UID, {
      rooli: 'pelaaja', pelaajaSeuraId: SEURA_A, pelaajaId: PELAAJA_UID,
      firebase: { sign_in_provider: 'custom' },
    }).firestore();
    await assertFails(getDoc(doc(pel, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID)));
    await assertFails(getDocs(collection(pel, 'seurat', SEURA_A, 'pelaajat')));
  });
});

describe('admins (v3.24): vain SA ja käyttäjä itse', () => {
  beforeEach(async () => {
    await seedAdminDoc();
    await seedSeuraAndPelaaja();
  });

  it('SA lukee admins-dokumentin', async () => {
    await assertSucceeds(getDoc(doc(saContext().firestore(), 'admins', SA_UID)));
  });
  it('käyttäjä lukee OMAN admins-dokumenttinsa (SA-fallback roolintunnistuksessa; ei olemassa → silti sallittu)', async () => {
    await assertSucceeds(getDoc(doc(vpContext(SEURA_A).firestore(), 'admins', VP_A_UID)));
    await assertSucceeds(getDoc(doc(anonContext().firestore(), 'admins', ANON_UID)));
  });
  it('VP EI lue SA:n admins-dokumenttia', async () => {
    await assertFails(getDoc(doc(vpContext(SEURA_A).firestore(), 'admins', SA_UID)));
  });
  it('anonyymi EI lue SA:n admins-dokumenttia', async () => {
    await assertFails(getDoc(doc(anonContext().firestore(), 'admins', SA_UID)));
  });
  it('kirjautunut EI listaa admins-kokoelmaa', async () => {
    await assertFails(getDocs(collection(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'admins')));
  });
  it('SA kirjoittaa edelleen, muut eivät', async () => {
    await assertSucceeds(setDoc(doc(saContext().firestore(), 'admins', 'uusi-admin'), { email: 'x@test.fi' }));
    await assertFails(setDoc(doc(vpContext(SEURA_A).firestore(), 'admins', VP_A_UID), { email: 'x@test.fi' }));
  });
});

/* ══════════════════════════════════════════════════════════════════════════════════════════
   v3.25 · PELAAJATOKEN (onPelaajaItse) — Vaihe 0 / PR 1
   Token `pelaajaKirjaudu`-funktiolta: { rooli:'pelaaja', pelaajaSeuraId, pelaajaId }.
══════════════════════════════════════════════════════════════════════════════════════════ */
function pelaajaContext(seuraId, pelaajaId) {
  return testEnv.authenticatedContext('pel_' + seuraId + '_' + pelaajaId, {
    rooli: 'pelaaja', pelaajaSeuraId: seuraId, pelaajaId: pelaajaId,
    firebase: { sign_in_provider: 'custom' },
  });
}

describe('v3.25 · pelaajatoken (onPelaajaItse)', () => {
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await seedHavainto();
    await testEnv.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      // Valmentajan sisäinen havainto (ei nakyvyys:'pelaaja') — pelaaja EI saa nähdä.
      await setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'sisainen'), {
        tyyppi: 'adar', tila: 'valmis', valmentajaUid: VALM_A_UID, narratiivi: 'vain valmentajille',
      });
      await setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'havainnot', 'toisen'), {
        tyyppi: 'adar', tila: 'valmis', nakyvyys: 'pelaaja', narratiivi: 'toisen pelaajan',
      });
      await setDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'k1'), { otsikko: 'Treeni', poistettu: false });
      await setDoc(doc(db, 'seurat', SEURA_B, 'kalenteri', 'k2'), { otsikko: 'Muu seura', poistettu: false });
      await setDoc(doc(db, 'seurat', SEURA_A, 'konseptit', 'y1'), { nimi: 'Linja' });
      await setDoc(doc(db, 'seurat', SEURA_B, 'konseptit', 'y1'), { nimi: 'Muun seuran linja' });
    });
  });
  const pel = () => pelaajaContext(SEURA_A, PELAAJA_UID).firestore();

  it('lukee OMAN pelaajadokumenttinsa', async () => {
    await assertSucceeds(getDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });
  it('EI lue toisen pelaajan dokumenttia (sama seura) eikä listaa pelaajia', async () => {
    await assertFails(getDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID)));
    await assertFails(getDocs(collection(pel(), 'seurat', SEURA_A, 'pelaajat')));
    await assertFails(getDoc(doc(pel(), 'seurat', SEURA_B, 'pelaajat', PELAAJA_B_UID)));
  });
  it('lukee omat havainnot, joissa nakyvyys==pelaaja — EI sisäisiä eikä toisen', async () => {
    await assertSucceeds(getDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hav1')));
    await assertFails(getDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'sisainen')));
    await assertFails(getDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'havainnot', 'toisen')));
  });
  it('pelaajatoken EI läpäise onOmaSeura-haaroja (seuradokumentti, käyttäjät)', async () => {
    await assertFails(getDoc(doc(pel(), 'seurat', SEURA_A)));
    await assertFails(getDoc(doc(pel(), 'seurat', SEURA_A, 'kayttajat', VALM_A_UID)));
  });
  it('päivittää omasta dokumentistaan VAIN samat kentät kuin pelaaja (xp/streak) — ei muuta', async () => {
    await assertSucceeds(updateDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { xp: 10, streak: 2 }));
    await assertFails(updateDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { pin: '0000' }));
    await assertFails(updateDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID), { xp: 10 }));
  });
  it('luo oman kirjauksen — EI toisen pelaajan kirjausta', async () => {
    const k = { tyyppi: 'T', tehty: true, kesto_min: 30, fiilinki: 4, rpe: 6, lahde: 'pelaaja', luotu: new Date() };
    await assertSucceeds(setDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kirjaukset', '2026-09-29'), k));
    await assertFails(setDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'kirjaukset', '2026-09-29'), k));
  });
  it('kalenteri: oman seuran luku, ei muun seuran', async () => {
    /* v3.55 (B4): pelaaja ei lue kalenteria suoraan (callable haePelaajanKalenteri) — kumpikaan seura */
    await assertFails(getDoc(doc(pel(), 'seurat', SEURA_A, 'kalenteri', 'k1')));
    await assertFails(getDoc(doc(pel(), 'seurat', SEURA_B, 'kalenteri', 'k2')));
  });
  it('läsnäolo: RSVP vain OMAAN riviin (saatavuus-kentät), ei toisen puolesta', async () => {
    const r = { saatavuus: 'tulossa', paivitetty: new Date().toISOString(), rooli: 'pelaaja' };
    await assertSucceeds(setDoc(doc(pel(), 'seurat', SEURA_A, 'kalenteri', 'k1', 'lasnaolijat', PELAAJA_UID), r));
    await assertFails(setDoc(doc(pel(), 'seurat', SEURA_A, 'kalenteri', 'k1', 'lasnaolijat', PELAAJA_A2_UID), r));
    await assertFails(setDoc(doc(pel(), 'seurat', SEURA_A, 'kalenteri', 'k1', 'lasnaolijat', PELAAJA_UID + 'x'), { tila: 'paikalla' }));
  });
  it('konseptit: oman seuran linja luetaan, muun seuran ei', async () => {
    await assertSucceeds(getDoc(doc(pel(), 'seurat', SEURA_A, 'konseptit', 'y1')));
    await assertFails(getDoc(doc(pel(), 'seurat', SEURA_B, 'konseptit', 'y1')));
  });
  it('kirjautumislaskurit ja PIN-hajautukset: ei kenellekään clientille (myös SA:lle vain Admin SDK)', async () => {
    await assertFails(getDoc(doc(pel(), '_kirjautumisyritykset', 'x')));
    await assertFails(getDoc(doc(saContext().firestore(), '_pelaajaPin', 'fcl_' + PELAAJA_UID)));
    await assertFails(setDoc(doc(anonContext().firestore(), '_pelaajaPin', 'x'), { hash: 'h' }));
  });
  it('väärennetty token ilman rooli:pelaaja (pelkät pelaajaSeuraId/pelaajaId) EI saa pääsyä', async () => {
    const vaara = testEnv.authenticatedContext('x', { pelaajaSeuraId: SEURA_A, pelaajaId: PELAAJA_UID }).firestore();
    await assertFails(getDoc(doc(vaara, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
  });
});

/* ══════════════════════════════════════════════════════════════════════════════════════════
   PELAAJA_V7:N OIKEAT KYSELYT PELAAJATOKENILLA (30.9.2026)
   Aiemmat pelaajatoken-testit kattoivat vain getDoc-haut. Nämä ajavat sivun TODELLISET kyselyt
   (sama muoto: where/orderBy/limit/documentId), koska Firestore hylkää list-kyselyn, jonka säännön
   se ei pysty todistamaan KAIKILLE tuloksille — getDoc voi toimia, vaikka sivun kysely ei.
══════════════════════════════════════════════════════════════════════════════════════════ */
describe('Pelaaja_v7 · oikeat kyselyt pelaajatokenilla', () => {
  const pel = () => pelaajaContext(SEURA_A, PELAAJA_UID).firestore();
  const P = (db, ...polku) => collection(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, ...polku);
  beforeEach(async () => {
    await seedSeuraAndPelaaja();
    await seedHavainto();
    await seedKehu();
    await testEnv.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      const pp = (...x) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, ...x);
      await setDoc(pp('kirjaukset', '2026-09-29'), { tyyppi: 'T', lahde: 'pelaaja', paivitetty: new Date(), luotu: new Date('2026-09-29') });
      await setDoc(pp('notifikaatiot', 'n1'), { tyyppi: 'palaute', luotu: new Date(), luettu: false });
      await setDoc(pp('idp_kausi', '2026'), { tavoitteet: [] });
      await setDoc(pp('testitulokset', '2026-06-01_tekniikkakilpailu'), { protokolla: 'tekniikkakilpailu', testit: {} });
      await setDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'k1'), { otsikko: 'Treeni', poistettu: false });
      await setDoc(doc(db, 'seurat', SEURA_A, 'kalenteri', 'k1', 'lasnaolijat', PELAAJA_UID), { saatavuus: 'tulossa' });
      await setDoc(doc(db, 'seurat', SEURA_A, 'kaaviot', 'kv1'), { review: { status: 'hyvaksytty' }, nakyvyys: 'seura' });
      await setDoc(doc(db, 'kaaviot', 'kan1'), { spec: { avain: 'x' } });
    });
  });

  it('P6: havainnot where(tila==valmis) where(nakyvyys==pelaaja) limit(50)', async () => {
    await assertSucceeds(getDocs(query(P(pel(), 'havainnot'), where('tila', '==', 'valmis'), where('nakyvyys', '==', 'pelaaja'), limit(50))));
  });
  it('EI VACUOUS: sama havaintokysely ILMAN nakyvyys-ehtoa hylätään (sisäiset havainnot)', async () => {
    await assertFails(getDocs(query(P(pel(), 'havainnot'), where('tila', '==', 'valmis'), limit(50))));
  });
  it('kirjaukset: päivän doc, orderBy(paivitetty desc) limit(30), documentId >= raja, oma set(merge)', async () => {
    await assertSucceeds(getDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kirjaukset', '2026-09-29')));
    await assertSucceeds(getDocs(query(P(pel(), 'kirjaukset'), orderBy('paivitetty', 'desc'), limit(30))));
    await assertSucceeds(getDocs(query(P(pel(), 'kirjaukset'), where(documentId(), '>=', '2026-09-01'))));
    await assertSucceeds(setDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kirjaukset', '2026-09-30'),
      { fiilinki: 4, lahde: 'pelaaja', paivitetty: serverTimestamp(), luotu: new Date('2026-09-30') }, { merge: true }));
  });
  it('kehut: orderBy(luotu desc) limit(10)', async () => {
    await assertSucceeds(getDocs(query(P(pel(), 'kehut'), orderBy('luotu', 'desc'), limit(10))));
  });
  it('notifikaatiot: orderBy(luotu desc) limit(20)', async () => {
    await assertSucceeds(getDocs(query(P(pel(), 'notifikaatiot'), orderBy('luotu', 'desc'), limit(20))));
  });
  it('idp_kausi: vuoden doc + pelaaja_sitoumus set(merge)', async () => {
    await assertSucceeds(getDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'idp_kausi', '2026')));
    await assertSucceeds(setDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'idp_kausi', '2026'),
      { pelaaja_sitoumus: {           // sama muoto kuin Pelaaja_v7 (vahvistettu_* säilytetään, Rules-vartija)
        itsearvio: { q1: 'a', q2: 'b', q3: 'c' }, sitoumus_pvm: '2026-09-30', jakso_alkoi: '2026-09-01',
        vahvistettu_pvm: null, vahvistettu_jakso_alkoi: null, vahvistaja_rooli: null,
      } }, { merge: true }));
  });
  it('testitulokset: koko kokoelma (tekniikkaprofiili)', async () => {
    await assertSucceeds(getDocs(P(pel(), 'testitulokset')));
  });
  it('kalenteri: koko seuran kokoelma EI enää (v3.55, B4: callable) + oma läsnäolorivi ennallaan', async () => {
    await assertFails(getDocs(collection(pel(), 'seurat', SEURA_A, 'kalenteri')));
    await assertSucceeds(getDoc(doc(pel(), 'seurat', SEURA_A, 'kalenteri', 'k1', 'lasnaolijat', PELAAJA_UID)));
  });
  it('kaaviot: seuran hyväksytyt (where review.status) + kanoniset', async () => {
    await assertSucceeds(getDocs(query(collection(pel(), 'seurat', SEURA_A, 'kaaviot'), where('review.status', '==', 'hyvaksytty'))));
    await assertSucceeds(getDocs(collection(pel(), 'kaaviot')));
  });
  it('pelaajadokumentin idp_sitoumus_pvm-pikakenttä set(merge)', async () => {
    await assertSucceeds(setDoc(doc(pel(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { idp_sitoumus_pvm: '2026-09-30' }, { merge: true }));
  });
});

/* ══════════════════════════════════════════════════════════════════════════════════════════
   v3.26 · SOLO-LAPSEN TOKEN (onSoloLapsiItse) — Vaihe 0 / PR 2b
   Token `soloLapsiKirjaudu`-funktiolta: { rooli:'solo_lapsi', soloPlayerId }.
   Kyselyt = Player_Homen (lapsiKirjaudu) ja Solo_Kodin (_haeFirestore, kirjaus) oikeat kyselyt.
══════════════════════════════════════════════════════════════════════════════════════════ */
const SOLO_PID = 'solo-p-001';
const SOLO_PID_2 = 'solo-p-002';
const SOLO_PARENT = 'solo-parent-001';
function soloContext(playerId) {
  return testEnv.authenticatedContext('solo_' + playerId, {
    rooli: 'solo_lapsi', soloPlayerId: playerId,
    firebase: { sign_in_provider: 'custom' },
  });
}
async function seedSolo() {
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    const pelaaja = (pid, code) => ({
      playerId: pid, parent_uid: SOLO_PARENT, playerCode: code, child_pin: '4821',
      seuraId: null, nimi: 'Solo', synVuosi: 2016, lahde: 'polku_b',
    });
    await setDoc(doc(db, 'players', SOLO_PID), pelaaja(SOLO_PID, 'TMP-AAAAAA'));
    await setDoc(doc(db, 'players', SOLO_PID_2), pelaaja(SOLO_PID_2, 'TMP-BBBBBB'));
    await setDoc(doc(db, 'playerCodes', 'TMP-AAAAAA'), { playerId: SOLO_PID, parent_uid: SOLO_PARENT });
    await setDoc(doc(db, '_soloPin', SOLO_PID), { hash: 'scrypt$x$y' });
    await setDoc(doc(db, 'players', SOLO_PID, 'kirjaukset', '2026-09-30'), { tyyppi: 'T', tehty: true });
  });
}

describe('v3.26 · Solo-lapsen token (onSoloLapsiItse)', () => {
  beforeEach(async () => { await seedSolo(); await seedSeuraAndPelaaja(); });
  const solo = () => soloContext(SOLO_PID).firestore();

  it('Player_Home lapsiKirjaudu / Solo_Koti _haeFirestore: players/{oma}.get() onnistuu', async () => {
    await assertSucceeds(getDoc(doc(solo(), 'players', SOLO_PID)));
  });
  it('EI lue toisen Solo-pelaajan dokumenttia eikä listaa players-kokoelmaa', async () => {
    await assertFails(getDoc(doc(solo(), 'players', SOLO_PID_2)));
    await assertFails(getDocs(collection(solo(), 'players')));
    await assertFails(getDocs(query(collection(solo(), 'players'), where('parent_uid', '==', SOLO_PARENT))));
  });
  it('update omaan dokkiin: sallittu kun parent_uid/child_pin/playerCode/seuraId pysyvät', async () => {
    await assertSucceeds(updateDoc(doc(solo(), 'players', SOLO_PID), { kortti_taso: 'sharp', pp: 'KH' }));
  });
  it('update EI saa muuttaa suojattuja kenttiä eikä toisen dokkia', async () => {
    await assertFails(updateDoc(doc(solo(), 'players', SOLO_PID), { parent_uid: 'hyokkaaja' }));
    await assertFails(updateDoc(doc(solo(), 'players', SOLO_PID), { child_pin: '0000' }));
    await assertFails(updateDoc(doc(solo(), 'players', SOLO_PID), { playerCode: 'TMP-ZZZZZZ' }));
    await assertFails(updateDoc(doc(solo(), 'players', SOLO_PID), { seuraId: SEURA_A }));
    await assertFails(updateDoc(doc(solo(), 'players', SOLO_PID_2), { kortti_taso: 'elite' }));
  });
  it('EI create toisen vanhemman nimiin eikä delete omaa players-dokkia', async () => {
    // (create omalla uid:lla parent_uid:nä on nykyinen yleissääntö kaikille kirjautuneille — ei PR 2b:n muutos.)
    await assertFails(setDoc(doc(solo(), 'players', 'uusi'), { parent_uid: SOLO_PARENT }));
    await assertFails(deleteDoc(doc(solo(), 'players', SOLO_PID)));
  });
  it('NYKYTILA (ei muutosta PR 2b:ssä): Solo_Kodin kirjaus players/{oma}/kirjaukset on vain vanhemmalle → evätty myös Solo-tokenilla', async () => {
    await assertFails(setDoc(doc(solo(), 'players', SOLO_PID, 'kirjaukset', '2026-09-30'),
      { tyyppi: 'T', tehty: true, lahde: 'solo', paivitetty: serverTimestamp() }, { merge: true }));
    await assertFails(getDoc(doc(solo(), 'players', SOLO_PID, 'kirjaukset', '2026-09-30')));
  });
  it('_soloPin ja _pelaajaPin: ei luku- eikä kirjoitusoikeutta Solo-tokenilla eikä vanhemmalla', async () => {
    await assertFails(getDoc(doc(solo(), '_soloPin', SOLO_PID)));
    await assertFails(setDoc(doc(solo(), '_soloPin', SOLO_PID), { hash: 'x' }));
    const vanh = testEnv.authenticatedContext(SOLO_PARENT).firestore();
    await assertFails(getDoc(doc(vanh, '_soloPin', SOLO_PID)));
    await assertFails(getDoc(doc(solo(), '_pelaajaPin', SEURA_A + '_' + PELAAJA_UID)));
  });
  it('VARTIJA: Solo-token EI läpäise seura- eikä pelaajahaaroja (onOmaSeura / onPelaajaItse)', async () => {
    await assertFails(getDoc(doc(solo(), 'seurat', SEURA_A)));
    await assertFails(getDoc(doc(solo(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID)));
    await assertFails(getDocs(collection(solo(), 'seurat', SEURA_A, 'pelaajat')));
    await assertFails(getDoc(doc(solo(), 'seurat', SEURA_A, 'kayttajat', VALM_A_UID)));
  });
  it('VARTIJA: väärennetty Solo-token, jossa soloPlayerId puuttuu tai rooli on pelaaja → evätty', async () => {
    const ilmanId = testEnv.authenticatedContext('solo_x', { rooli: 'solo_lapsi', firebase: { sign_in_provider: 'custom' } }).firestore();
    await assertFails(getDoc(doc(ilmanId, 'players', SOLO_PID)));
    const vaaraRooli = testEnv.authenticatedContext('solo_y', { rooli: 'pelaaja', soloPlayerId: SOLO_PID, firebase: { sign_in_provider: 'custom' } }).firestore();
    await assertFails(getDoc(doc(vaaraRooli, 'players', SOLO_PID)));
  });
  it('vanhempi (parent_uid) toimii ennallaan: get, list omat, kirjaukset', async () => {
    const vanh = testEnv.authenticatedContext(SOLO_PARENT).firestore();
    await assertSucceeds(getDoc(doc(vanh, 'players', SOLO_PID)));
    await assertSucceeds(getDocs(query(collection(vanh, 'players'), where('parent_uid', '==', SOLO_PARENT))));
    await assertSucceeds(getDoc(doc(vanh, 'players', SOLO_PID, 'kirjaukset', '2026-09-30')));
  });
  it('v3.28: anonyymi haara suljettu — players/{id} get ja update evätään', async () => {
    const anon = testEnv.authenticatedContext(ANON_UID, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
    await assertFails(getDoc(doc(anon, 'players', SOLO_PID)));
    await assertFails(updateDoc(doc(anon, 'players', SOLO_PID), { nimi: 'X' }));
  });
});

/* ══════════════════════════════════════════════════════════════════════════════════════════
   v3.27 · SOLO POLKU A — profiilierä + alikokoelmakirjoitus getAfter():lla
   Juurisyy: Player_Homen erä (parents + players + suostumukset/perus) loi pelaajan samassa erässä;
   alikokoelman get() näki tilan ennen erää → koko erä PERMISSION_DENIED → playerCodes-varaus orvoksi.
   Ajetaan OIKEA lib/tm_solo_data.js (tmLuoSoloProfiili / tmMigroiLocalStorage) emulaattoria vasten.
══════════════════════════════════════════════════════════════════════════════════════════ */
const TM_SOLO = createRequire(import.meta.url)('../../lib/tm_solo_data.js');
const POLKU_A_UID = 'polku-a-vanhempi';
const VIERAS_UID = 'polku-a-vieras';
function compatFb() {
  // lib käyttää compat-muotoa fb.firestore.FieldValue.serverTimestamp()/arrayUnion()
  const { serverTimestamp: st, arrayUnion: au } = FS_MOD;
  return { firestore: { FieldValue: { serverTimestamp: st, arrayUnion: au } } };
}
function lsTynka(alku) {
  const m = new Map(Object.entries(alku || {}));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m };
}
async function laske(db, uid) {
  const pl = await getDocs(query(collection(db, 'players'), where('parent_uid', '==', uid)));
  // v3.29: playerCodes list on suljettu clientilta → lasketaan säännöt ohittaen (tarkistus, ei käyttäjän kysely).
  let koodit = [];
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const pc = await getDocs(query(collection(c.firestore(), 'playerCodes'), where('parent_uid', '==', uid)));
    koodit = pc.docs.map((d) => ({ id: d.id, playerId: d.data().playerId }));
  });
  return { pelaajat: pl.docs.map((d) => d.id), koodit };
}
const EHDOT = { tos: true, privacy: true };

describe('v3.27 · Solo Polku A -profiilierä (getAfter)', () => {
  it('vanhemman erä parents + players + suostumukset menee läpi (oikea tmLuoSoloProfiili)', async () => {
    const db = testEnv.authenticatedContext(POLKU_A_UID).firestore();
    const r = await assertSucceeds(TM_SOLO.tmLuoSoloProfiili(db, compatFb(), {
      uid: POLKU_A_UID, email: 'a@example.test', ehdot: EHDOT, benchmark: true, profiili: { nimi: 'Testi' },
    }));
    const t = await laske(db, POLKU_A_UID);
    expect(t.pelaajat).toEqual([r.playerId]);
    expect(t.koodit).toEqual([{ id: r.playerCode, playerId: r.playerId }]);
    await assertSucceeds(getDoc(doc(db, 'players', r.playerId, 'suostumukset', 'perus')));
    await assertSucceeds(getDoc(doc(db, 'players', r.playerId, 'suostumukset', 'benchmark')));
  });

  it('vieraan kirjoitus toisen pelaajan alikokoelmaan hylätään edelleen', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'players', 'uhri'), { parent_uid: POLKU_A_UID, playerCode: 'TMP-UHRI01', seuraId: null });
    });
    const vieras = testEnv.authenticatedContext(VIERAS_UID).firestore();
    await assertFails(setDoc(doc(vieras, 'players', 'uhri', 'suostumukset', 'perus'), { ok: true }));
    await assertFails(setDoc(doc(vieras, 'players', 'uhri', 'tkk_historia', 'x'), { a: 1 }));
    await assertFails(getDoc(doc(vieras, 'players', 'uhri', 'suostumukset', 'perus')));
  });

  it('erä, jossa vieras vaihtaa samalla pelaajan parent_uid:n itselleen, hylätään', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'players', 'uhri'), { parent_uid: POLKU_A_UID, playerCode: 'TMP-UHRI01', seuraId: null });
    });
    const vieras = testEnv.authenticatedContext(VIERAS_UID).firestore();
    const b = FS_MOD.writeBatch(vieras);
    b.update(doc(vieras, 'players', 'uhri'), { parent_uid: VIERAS_UID });
    b.set(doc(vieras, 'players', 'uhri', 'suostumukset', 'perus'), { ok: true });
    await assertFails(b.commit());
    // Pelkkä parent_uid-päivitys ilman alikokoelmaa (regressio: {sub=**} täsmäsi myös pelaajadokkiin).
    await assertFails(updateDoc(doc(vieras, 'players', 'uhri'), { parent_uid: VIERAS_UID }));
    await assertFails(setDoc(doc(vieras, 'players', 'uhri'), { parent_uid: VIERAS_UID }));
    let tila;
    await testEnv.withSecurityRulesDisabled(async (c) => { tila = (await getDoc(doc(c.firestore(), 'players', 'uhri'))).data(); });
    expect(tila.parent_uid).toBe(POLKU_A_UID);
    // Myös anonyymi ja Solo-lapsi: parent_uid:n vaihto ei ole sallittu → erä hylätään.
    const anon = testEnv.authenticatedContext('anon-x', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
    const b2 = FS_MOD.writeBatch(anon);
    b2.update(doc(anon, 'players', 'uhri'), { parent_uid: 'anon-x' });
    b2.set(doc(anon, 'players', 'uhri', 'suostumukset', 'perus'), { ok: true });
    await assertFails(b2.commit());
  });

  it('laitteelle jäänyt profiili (epäonnistunut tallennus, ei koodia laitteella) siirtyy: 1 pelaaja + 1 indeksi, uusinta ei tuplaa', async () => {
    const db = testEnv.authenticatedContext(POLKU_A_UID).firestore();
    const ls = lsTynka({ tm_solo_profiili: JSON.stringify({ nimi: 'Laite', synVuosi: 2013 }) });
    const opts = { uid: POLKU_A_UID, email: 'a@example.test', ehdot: EHDOT };
    const pid = await TM_SOLO.tmMigroiLocalStorage(db, compatFb(), ls, opts);
    expect(pid).toBeTruthy();
    expect(ls.getItem('tm_migrated')).toBe(pid);
    const pid2 = await TM_SOLO.tmMigroiLocalStorage(db, compatFb(), ls, opts);
    expect(pid2).toBe(pid);
    const t = await laske(db, POLKU_A_UID);
    expect(t.pelaajat).toEqual([pid]);
    expect(t.koodit.filter((k) => k.playerId === pid)).toHaveLength(1);
    expect(t.koodit).toHaveLength(1);
  });

  it('laitteella orpo koodi (oma varaus, pelaajaa ei ole) → käytetään sitä: 1 pelaaja + indeksi osoittaa siihen', async () => {
    const ORPO = 'TMP-QRST23';
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'playerCodes', ORPO), { playerId: 'eiOleOlemassa', parent_uid: POLKU_A_UID });
    });
    expect(TM_SOLO.tmPlayerCodeKelpaa(ORPO)).toBe(true);
    const db = testEnv.authenticatedContext(POLKU_A_UID).firestore();
    const ls = lsTynka({ tm_solo_profiili: JSON.stringify({ nimi: 'Laite' }), tm_player_code: ORPO });
    const pid = await TM_SOLO.tmMigroiLocalStorage(db, compatFb(), ls, { uid: POLKU_A_UID, email: 'a@example.test', ehdot: EHDOT });
    const t = await laske(db, POLKU_A_UID);
    expect(t.pelaajat).toEqual([pid]);
    expect(t.koodit).toEqual([{ id: ORPO, playerId: pid }]);
    const p = await getDoc(doc(db, 'players', pid));
    expect(p.data().playerCode).toBe(ORPO);
  });
});

/* ══════════════════════════════════════════════════════════════════════════════════════════
   v3.30 · PIN VAIN PALVELIMELLA (Vaihe 0 / PR 4)
   Selain ei aseta eikä muuta pin-kenttää (hajautus _pelaajaPin ja selväkielinen kopio pysyvät samana).
   Solo: child_pin vain palvelimella. Lupapyynnön tulos alidokumentissa tulos/{token}.
══════════════════════════════════════════════════════════════════════════════════════════ */
describe('v3.30 · PIN vain palvelimella', () => {
  beforeEach(async () => { await seedSeuraAndPelaaja(); await seedAdminDoc(); });
  const pel = (db) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID);

  it('henkilökunta (VP, oman joukkueen valmentaja) EI päivitä pin-kenttää — muut kentät ennallaan', async () => {
    for (const db of [vpContext(SEURA_A).firestore(), valmentajaContext(VALM_A_UID, SEURA_A).firestore()]) {
      await assertFails(updateDoc(pel(db), { pin: '482915' }));
      await assertFails(updateDoc(pel(db), { pin_asetettu: new Date() }));
      await assertFails(updateDoc(pel(db), { pelipaikka: 'KH', pin: '482915' }));
      await assertSucceeds(updateDoc(pel(db), { pelipaikka: 'KH' }));
    }
  });
  it('SA:kaan EI päivitä pin-kenttää selaimesta (Admin SDK ohittaa säännöt)', async () => {
    await assertFails(updateDoc(pel(saContext().firestore()), { pin: '482915' }));
    await assertSucceeds(updateDoc(pel(saContext().firestore()), { pelipaikka: 'OP' }));
  });
  it('create ilman pin-kenttää onnistuu, pin-kentän kanssa hylätään', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', 'uusi-ok'), { etunimi: 'Uusi', joukkueet: [JOUKKUE_A1] }));
    await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', 'uusi-pin'), { etunimi: 'Uusi', joukkueet: [JOUKKUE_A1], pin: '482915' }));
  });
  it('pelaajatoken EI muuta omaa pin-kenttäänsä', async () => {
    await assertFails(updateDoc(pel(pelaajaItseContext().firestore()), { pin: '482915' }));
  });

  it('Solo: vanhempi EI aseta (create) eikä muuta child_pin-kenttää; muu profiili ennallaan', async () => {
    const P = 'solo-pin-vanhempi';
    const v = testEnv.authenticatedContext(P).firestore();
    await assertFails(setDoc(doc(v, 'players', 'sp-1'), { parent_uid: P, nimi: 'L', child_pin: '482915' }));
    await assertSucceeds(setDoc(doc(v, 'players', 'sp-2'), { parent_uid: P, nimi: 'L' }));
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'players', 'sp-3'), { parent_uid: P, nimi: 'L', child_pin: '482915', playerCode: 'TMP-ABCDEF' });
    });
    await assertFails(updateDoc(doc(v, 'players', 'sp-3'), { child_pin: '000111' }));
    await assertSucceeds(updateDoc(doc(v, 'players', 'sp-3'), { nimi: 'Uusi nimi' }));
    await assertSucceeds(setDoc(doc(v, 'players', 'sp-3'), { pp: 'oikea' }, { merge: true }));   // Solo_Profiilin tallennus
  });

  it('lupapyynnot/{rid}/tulos/{token}: get tunnetulla tokenilla, EI list, EI kirjoitusta; väärä token → ei löydy', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'lupapyynnot', 'rq-1'), { status: 'hyvaksytty', token_hash: 'h', playerId: 'p1' });
      await setDoc(doc(c.firestore(), 'lupapyynnot', 'rq-1', 'tulos', 'tok-oikea'), { child_pin: '482915', playerCode: 'TMP-ABCDEF', playerId: 'p1' });
    });
    const anon = unauthContext().firestore();
    const s = await assertSucceeds(getDoc(doc(anon, 'lupapyynnot', 'rq-1', 'tulos', 'tok-oikea')));
    expect(s.data().child_pin).toBe('482915');
    const vaara = await assertSucceeds(getDoc(doc(anon, 'lupapyynnot', 'rq-1', 'tulos', 'tok-vaara')));
    expect(vaara.exists()).toBe(false);
    await assertFails(getDocs(collection(anon, 'lupapyynnot', 'rq-1', 'tulos')));
    await assertFails(setDoc(doc(anon, 'lupapyynnot', 'rq-1', 'tulos', 'tok-x'), { child_pin: '1' }));
    const kirj = testEnv.authenticatedContext('joku').firestore();
    await assertFails(getDocs(collection(kirj, 'lupapyynnot', 'rq-1', 'tulos')));
    // Päädokumentissa ei ole PIN:iä eikä koodia (uusi malli)
    const paa = await assertSucceeds(getDoc(doc(anon, 'lupapyynnot', 'rq-1')));
    expect(paa.data()).not.toHaveProperty('child_pin');
    expect(paa.data()).not.toHaveProperty('playerCode');
  });
});

/* ══════════════════════════════════════════════════════════════════════════════════════════
   v3.31 · P0 — deaktivointi ei estänyt pääsyä (1.10.2026)
   kayttajat-dokumentin pääsykentät (rooli, seuraId, aktiivinen + jälki, claimsAsetettu) vain palvelimella,
   myös SA:lta ja käyttäjältä itseltään. Poisto vain palvelimella (poistaKayttaja).
══════════════════════════════════════════════════════════════════════════════════════════ */
describe('v3.31 · kayttajat-pääsykentät vain palvelimella', () => {
  const K = 'valm-p0-001';
  beforeEach(async () => {
    await seedSeuraAndPelaaja(); await seedAdminDoc();
    await testEnv.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'seurat', SEURA_A, 'kayttajat', K), { rooli: 'valmentaja', seuraId: SEURA_A, aktiivinen: true, etunimi: 'V', email: 'v@x.fi' });
    });
  });
  const kd = (db) => doc(db, 'seurat', SEURA_A, 'kayttajat', K);

  it('SA EI kirjoita aktiivinen-, rooli- eikä seuraId-kenttää selaimesta; muut kentät onnistuvat', async () => {
    const db = saContext().firestore();
    await assertFails(updateDoc(kd(db), { aktiivinen: false }));
    await assertFails(updateDoc(kd(db), { aktiivinen: false, deaktivoitu: new Date(), deaktivoija_uid: SA_UID }));
    await assertFails(updateDoc(kd(db), { rooli: 'vp' }));
    await assertFails(updateDoc(kd(db), { seuraId: SEURA_B }));
    await assertFails(updateDoc(kd(db), { claimsAsetettu: true }));
    await assertSucceeds(updateDoc(kd(db), { puhelin: '0401234567' }));
  });
  it('johto (VP) EI kirjoita aktiivinen-kenttää; yhteystiedot onnistuvat', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertFails(updateDoc(kd(db), { aktiivinen: false }));
    await assertFails(setDoc(kd(db), { aktiivinen: false }, { merge: true }));
    await assertSucceeds(setDoc(kd(db), { puhelin: '0401234567' }, { merge: true }));
  });
  it('käyttäjä itse EI muuta omaa aktiivinen- tai rooli-kenttäänsä', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await updateDoc(kd(c.firestore()), { aktiivinen: false }); });
    const db = valmentajaContext(K, SEURA_A).firestore();
    await assertFails(updateDoc(kd(db), { aktiivinen: true }));   // deaktivoitu ei aktivoi itseään
    await assertFails(updateDoc(kd(db), { rooli: 'vp' }));
    await assertSucceeds(updateDoc(kd(db), { lisenssitaso: 'c' }));
  });
  it('kayttajat-dokumenttia EI poisteta selaimesta (SA eikä johto) — vain poistaKayttaja-palvelinfunktio', async () => {
    await assertFails(deleteDoc(kd(saContext().firestore())));
    await assertFails(deleteDoc(kd(vpContext(SEURA_A).firestore())));
  });
  it('v3.32: kayttajat-dokumentin luonti selaimesta hylätään (SA, johto, käyttäjä itse) — vain luoKayttaja', async () => {
    const data = { rooli: 'valmentaja', seuraId: SEURA_A, aktiivinen: true, claimsAsetettu: true };
    await assertFails(setDoc(doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'kayttajat', 'uusi-k'), data));
    await assertFails(setDoc(doc(saContext().firestore(), 'seurat', SEURA_A, 'kayttajat', 'uusi-k2'), data));
    await assertFails(setDoc(doc(saContext().firestore(), 'seurat', SEURA_A, 'kayttajat', SA_UID), { notif_asetukset: {} }, { merge: true }));
    await assertFails(setDoc(doc(valmentajaContext('itse-uusi', SEURA_A).firestore(), 'seurat', SEURA_A, 'kayttajat', 'itse-uusi'), { lisenssitaso: 'c' }, { merge: true }));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// v3.33 — suostumus-kovennus: suostumusTila / huoltajaEmail vain palvelimella, kutsut, audit
// ═══════════════════════════════════════════════════════════════════════════
describe('v3.33 · suostumuskentät ja huoltajaEmail vain palvelimella', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const pel = (ctx) => doc(ctx.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID);

  it('VP ei merkitse suostumusta annetuksi eikä muuta suostumusTilaa, suostumus-objektia tai huoltajaEmailia', async () => {
    const vp = vpContext(SEURA_A);
    await assertFails(updateDoc(pel(vp), { suostumusTila: 'annettu' }));
    await assertFails(updateDoc(pel(vp), { suostumusTila: 'odottaa' }));
    await assertFails(updateDoc(pel(vp), { suostumus: { annettu: true } }));
    await assertFails(updateDoc(pel(vp), { suostumusAnnettu: serverTimestamp() }));
    await assertFails(updateDoc(pel(vp), { huoltajaEmail: 'uusi@test.fi' }));
    await assertFails(setDoc(pel(vp), { huoltajaEmail: 'uusi@test.fi' }, { merge: true }));
  });
  it('myös SA ja oman joukkueen valmentaja estetty', async () => {
    await assertFails(updateDoc(pel(saContext()), { suostumusTila: 'annettu' }));
    await assertFails(updateDoc(pel(saContext()), { huoltajaEmail: 'sa@test.fi' }));
    await assertFails(updateDoc(pel(valmentajaContext(VALM_A_UID, SEURA_A)), { suostumusTila: 'annettu' }));
  });
  it('muut kentät päivittyvät edelleen (myös kun huoltajaEmail on mukana muuttumattomana)', async () => {
    const vp = vpContext(SEURA_A);
    await assertSucceeds(updateDoc(pel(vp), { etunimi: 'Uusi', joukkueet: [JOUKKUE_A1] }));
    await assertSucceeds(setDoc(pel(vp), { etunimi: 'Uusi2', huoltajaEmail: 'Huoltaja@Test.fi' }, { merge: true }));
  });
  it('luonti: huoltajaEmail + pilotti/odottaa sallittu; annettu / suostumus / suostumusAnnettu / suostumukset estetty', async () => {
    const vp = vpContext(SEURA_A).firestore();
    const uusi = (id) => doc(vp, 'seurat', SEURA_A, 'pelaajat', id);
    const pohja = { etunimi: 'U', sukunimi: 'P', joukkueet: [JOUKKUE_A1], huoltajaEmail: 'h@test.fi' };
    await assertSucceeds(setDoc(uusi('n1'), { ...pohja, suostumusTila: 'odottaa' }));
    await assertSucceeds(setDoc(uusi('n2'), { ...pohja, suostumusTila: 'pilotti' }));
    await assertSucceeds(setDoc(uusi('n3'), pohja));
    await assertFails(setDoc(uusi('n4'), { ...pohja, suostumusTila: 'annettu' }));
    await assertFails(setDoc(uusi('n5'), { ...pohja, suostumus: { annettu: true } }));
    await assertFails(setDoc(uusi('n6'), { ...pohja, suostumusAnnettu: serverTimestamp() }));
    await assertFails(setDoc(uusi('n7'), { ...pohja, suostumukset: ['rekisteri'] }));
  });
  it('kirjautumaton ei luo pelaajaa suostumus annettuna (suostumuslomakkeen vanha reitti)', async () => {
    await assertFails(setDoc(doc(unauthContext().firestore(), 'seurat', SEURA_A, 'pelaajat', 'lomake-uusi'),
      { etunimi: 'X', suostumusTila: 'annettu' }));
  });
});

describe('v3.33 · kutsut: ei kirjautumatonta päivitystä', () => {
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'seurat', SEURA_A, 'kutsut', 'k-odottaa'), { tila: 'odottaa', pelaajaId: PELAAJA_UID });
    });
  });
  const kutsu = (ctx) => doc(ctx.firestore(), 'seurat', SEURA_A, 'kutsut', 'k-odottaa');
  it('kirjautumaton ei hyväksy odottaa-kutsua (oli sallittu)', async () => {
    await assertFails(updateDoc(kutsu(unauthContext()), { tila: 'hyvaksytty', pelaajaId: 'muu' }));
  });
  it('toisen seuran valmentaja ei päivitä; oman seuran VP päivittää', async () => {
    await assertFails(updateDoc(kutsu(valmentajaContext(VALM_B_UID, SEURA_B)), { tila: 'lahetetty' }));
    await assertSucceeds(updateDoc(kutsu(vpContext(SEURA_A)), { tila: 'lahetetty' }));
  });
});

describe('v3.33 · audit: selain ei lue eikä kirjoita (myös SA)', () => {
  beforeEach(async () => {
    await seedAdminDoc();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'audit', 'a1'), { toiminto: 'pin_asetettu', severity: 'info' });
    });
  });
  it('SA, VP, valmentaja ja kirjautumaton: ei getiä, listaa, luontia, päivitystä eikä poistoa', async () => {
    for (const ctx of [saContext(), vpContext(SEURA_A), valmentajaContext(VALM_A_UID, SEURA_A), unauthContext()]) {
      const db = ctx.firestore();
      await assertFails(getDoc(doc(db, 'audit', 'a1')));
      await assertFails(getDocs(collection(db, 'audit')));
      await assertFails(setDoc(doc(db, 'audit', 'uusi'), { toiminto: 'x' }));
      await assertFails(updateDoc(doc(db, 'audit', 'a1'), { severity: 'warn' }));
      await assertFails(deleteDoc(doc(db, 'audit', 'a1')));
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// v3.34 — Kehitystilanne v0: kehitysasetukset, seuratuki, kausikuvat
// ═══════════════════════════════════════════════════════════════════════════
describe('v3.34 · kehitysasetukset ja seuratuki', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const utj = () => testEnv.authenticatedContext('utj-fcl-001', { rooli: 'urheilutoimenjohtaja', seuraId: SEURA_A });
  for (const kok of ['kehitysasetukset', 'seuratuki']) {
    it(kok + ': VP ja urheilutoimenjohtaja kirjoittavat; sihteeri lukee mutta ei kirjoita; valmentaja ei kirjoita eikä lue', async () => {
      const ref = (ctx) => doc(ctx.firestore(), 'seurat', SEURA_A, kok, '2026');
      await assertSucceeds(setDoc(ref(vpContext(SEURA_A)), { vuosi: 2026 }));
      await assertSucceeds(setDoc(ref(utj()), { vuosi: 2026, paivitetty: 1 }, { merge: true }));
      await assertSucceeds(getDoc(ref(sihteeriContext(SEURA_A))));
      await assertFails(setDoc(ref(sihteeriContext(SEURA_A)), { vuosi: 2026 }));
      await assertFails(setDoc(ref(valmentajaContext(VALM_A_UID, SEURA_A)), { vuosi: 2026 }));
      await assertFails(getDoc(ref(valmentajaContext(VALM_A_UID, SEURA_A))));
      await assertFails(deleteDoc(ref(vpContext(SEURA_A))));
    });
    it(kok + ': toisen seuran VP ei lue eikä kirjoita', async () => {
      const toinen = testEnv.authenticatedContext('vp-kpv-001', { rooli: 'vp', seuraId: SEURA_B });
      await assertFails(setDoc(doc(toinen.firestore(), 'seurat', SEURA_A, kok, '2026'), { vuosi: 2026 }));
      await assertFails(getDoc(doc(toinen.firestore(), 'seurat', SEURA_A, kok, '2026')));
    });
  }
});

describe('v3.34/v3.35 · kausikuvat (vain luonti; v3.35: demorajaus purettu, GDPR-poisto kattaa kausikuvat)', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const kuva = { kausi: '2026', luotu: 1, pelaajat: [{ id: 'p1' }] };
  it('v3.35: oikea (ei-demo) seura: VP ja UTJ voivat luoda; valmentaja ja sihteeri eivät; toinen seura ei', async () => {
    await assertSucceeds(setDoc(doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'kausikuvat', '2026'), kuva));
    const utj = testEnv.authenticatedContext('utj-fcl-001', { rooli: 'urheilutoimenjohtaja', seuraId: SEURA_A });
    await assertSucceeds(setDoc(doc(utj.firestore(), 'seurat', SEURA_A, 'kausikuvat', '2025'), Object.assign({}, kuva, { kausi: '2025' })));
    await assertFails(setDoc(doc(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'seurat', SEURA_A, 'kausikuvat', '2024'), Object.assign({}, kuva, { kausi: '2024' })));
    await assertFails(setDoc(doc(sihteeriContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'kausikuvat', '2024'), Object.assign({}, kuva, { kausi: '2024' })));
    const toinen = testEnv.authenticatedContext('vp-kpv-001', { rooli: 'vp', seuraId: SEURA_B });
    await assertFails(setDoc(doc(toinen.firestore(), 'seurat', SEURA_A, 'kausikuvat', '2024'), Object.assign({}, kuva, { kausi: '2024' })));
  });
  it('demoseura: VP luo kerran; päivitys ja poisto estetty; toinen tallennus samalle kaudelle estetty', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'seurat', SEURA_A), { nimi: 'FC Lahti', demo: true }, { merge: true }); });
    const ref = doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'kausikuvat', '2026');
    await assertSucceeds(setDoc(ref, kuva));
    await assertFails(setDoc(ref, kuva));                       // olemassa → update → estetty
    await assertFails(updateDoc(ref, { pelaajat: [] }));
    await assertFails(deleteDoc(ref));
    await assertSucceeds(getDoc(doc(sihteeriContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'kausikuvat', '2026')));
    await assertFails(setDoc(doc(sihteeriContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'kausikuvat', '2027'), Object.assign({}, kuva, { kausi: '2027' })));
    await assertFails(setDoc(doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'kausikuvat', '2027'), { kausi: '2027', luotu: 1 }));   // pelaajat puuttuu
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// v3.35 — Kehitystilanne v0.1: seuran omat vapaat tavoitteet + kirjaukset
// ═══════════════════════════════════════════════════════════════════════════
describe('v3.35 · omat_tavoitteet ja kirjaukset', () => {
  const UTJ_UID = 'utj-fcl-001';
  const utj = () => testEnv.authenticatedContext(UTJ_UID, { rooli: 'urheilutoimenjohtaja', seuraId: SEURA_A });
  const tav = (tyyppi, uid, extra) => Object.assign({ nimi: 'Omat kasvatit edustukseen', tyyppi, tavoite: tyyppi === 'kylla_ei' ? true : 3, yksikko: 'kpl',
    suunta: 'suurempi', alkaa: '2026-01-01', aikaraja: '2028-12-31', tekija: 'seura', luotu: serverTimestamp(), luoja_uid: uid, arkistoitu: false }, extra || {});
  const tRef = (ctx, id) => doc(ctx.firestore(), 'seurat', SEURA_A, 'omat_tavoitteet', id);
  const kCol = (ctx, id) => collection(ctx.firestore(), 'seurat', SEURA_A, 'omat_tavoitteet', id, 'kirjaukset');
  const kirjaus = (uid, extra) => Object.assign({ pvm: '2026-03-15', arvo: 1, pelaajaId: null, huomio: '', luoja_uid: uid, luotu: serverTimestamp(), mitatoi: null }, extra || {});
  async function seedTavoite(id, tyyppi, extra) {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'seurat', SEURA_A, 'omat_tavoitteet', id), Object.assign({ nimi: 'X', tyyppi, tavoite: tyyppi === 'kylla_ei' ? true : 3, aikaraja: '2028-12-31', tekija: 'seura', luoja_uid: VP_A_UID, arkistoitu: false }, extra || {}));
    });
  }
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });

  it('tavoite: VP ja UTJ luovat; sihteeri lukee mutta ei luo; valmentaja ei luo eikä lue; toisen seuran VP ei pääse', async () => {
    await assertSucceeds(setDoc(tRef(vpContext(SEURA_A), 't1'), tav('maara', VP_A_UID)));
    await assertSucceeds(setDoc(tRef(utj(), 't2'), tav('summa', UTJ_UID, { yksikko: '€', tekija: 'pelaajat' })));
    await assertSucceeds(getDoc(tRef(sihteeriContext(SEURA_A), 't1')));
    await assertFails(setDoc(tRef(sihteeriContext(SEURA_A), 't3'), tav('maara', 'sihteeri-fcl-001')));
    await assertFails(setDoc(tRef(valmentajaContext(VALM_A_UID, SEURA_A), 't3'), tav('maara', VALM_A_UID)));
    await assertFails(getDoc(tRef(valmentajaContext(VALM_A_UID, SEURA_A), 't1')));
    const toinen = testEnv.authenticatedContext('vp-kpv-001', { rooli: 'vp', seuraId: SEURA_B });
    await assertFails(getDoc(tRef(toinen, 't1')));
    await assertFails(setDoc(tRef(toinen, 't4'), tav('maara', 'vp-kpv-001')));
  });
  it('tavoite: kenttien tarkistus (tyyppi, tekijä, aikaraja, suunta, luoja_uid, ylimääräinen kenttä, kylla_ei-tavoite)', async () => {
    const vp = vpContext(SEURA_A);
    await assertFails(setDoc(tRef(vp, 'a'), tav('keskiarvo', VP_A_UID)));
    await assertFails(setDoc(tRef(vp, 'b'), tav('maara', VP_A_UID, { tekija: 'talous' })));
    await assertFails(setDoc(tRef(vp, 'c'), tav('maara', VP_A_UID, { aikaraja: '31.12.2028' })));
    await assertFails(setDoc(tRef(vp, 'd'), tav('maara', VP_A_UID, { suunta: 'pienempi' })));          // pienempi vain viimeisin
    await assertSucceeds(setDoc(tRef(vp, 'e'), tav('viimeisin', VP_A_UID, { suunta: 'pienempi', tavoite: 25 })));
    await assertFails(setDoc(tRef(vp, 'f'), tav('maara', 'joku-muu')));
    await assertFails(setDoc(tRef(vp, 'g'), tav('maara', VP_A_UID, { pelaajaId: 'pelaaja-001' })));
    await assertFails(setDoc(tRef(vp, 'h'), tav('kylla_ei', VP_A_UID, { tavoite: 1 })));
    await assertFails(setDoc(tRef(vp, 'i'), tav('maara', VP_A_UID, { arkistoitu: true })));
    await assertFails(setDoc(tRef(vp, 'j'), tav('maara', VP_A_UID, { alkaa: '2029-01-01' })));       // alku aikarajan jälkeen
  });
  it('tavoite: päivitys vain arkistointi; poisto estetty myös VP:ltä', async () => {
    await seedTavoite('t1', 'maara');
    const vp = vpContext(SEURA_A);
    await assertSucceeds(updateDoc(tRef(vp, 't1'), { arkistoitu: true, paivitetty: serverTimestamp(), paivittaja_uid: VP_A_UID }));
    await assertFails(updateDoc(tRef(vp, 't1'), { tavoite: 1 }));
    await assertFails(updateDoc(tRef(vp, 't1'), { nimi: 'Muu' }));
    await assertFails(deleteDoc(tRef(vp, 't1')));
  });
  it('kirjaus: VP ja UTJ luovat; sihteeri lukee; valmentaja ja sihteeri eivät kirjoita; päivitys ja poisto estetty', async () => {
    await seedTavoite('t1', 'maara');
    const vp = vpContext(SEURA_A);
    const ref = await addDoc(kCol(vp, 't1'), kirjaus(VP_A_UID));
    await assertSucceeds(addDoc(kCol(utj(), 't1'), kirjaus(UTJ_UID, { pelaajaId: PELAAJA_UID })));
    await assertSucceeds(getDoc(doc(kCol(sihteeriContext(SEURA_A), 't1'), ref.id)));
    await assertFails(addDoc(kCol(sihteeriContext(SEURA_A), 't1'), kirjaus('sihteeri-fcl-001')));
    await assertFails(addDoc(kCol(valmentajaContext(VALM_A_UID, SEURA_A), 't1'), kirjaus(VALM_A_UID)));
    await assertFails(getDoc(doc(kCol(valmentajaContext(VALM_A_UID, SEURA_A), 't1'), ref.id)));
    await assertFails(updateDoc(doc(kCol(vp, 't1'), ref.id), { arvo: 2 }));
    await assertFails(deleteDoc(doc(kCol(vp, 't1'), ref.id)));
  });
  it('kirjaus: arvo tyypin mukaan; summa ilman pelaajalinkkiä; pelaajan oltava seuran pelaaja; vieras luoja_uid ja ylimääräinen kenttä torjutaan', async () => {
    await seedTavoite('m', 'maara'); await seedTavoite('s', 'summa'); await seedTavoite('v', 'viimeisin'); await seedTavoite('k', 'kylla_ei');
    const vp = vpContext(SEURA_A);
    await assertFails(addDoc(kCol(vp, 'm'), kirjaus(VP_A_UID, { arvo: 2 })));                 // määrä = +1
    await assertSucceeds(addDoc(kCol(vp, 's'), kirjaus(VP_A_UID, { arvo: 6000 })));
    await assertFails(addDoc(kCol(vp, 's'), kirjaus(VP_A_UID, { arvo: 6000, pelaajaId: PELAAJA_UID })));   // ei pelaajakohtaisia summia
    await assertSucceeds(addDoc(kCol(vp, 'v'), kirjaus(VP_A_UID, { arvo: 31.5 })));
    await assertFails(addDoc(kCol(vp, 'v'), kirjaus(VP_A_UID, { arvo: 'paljon' })));
    await assertSucceeds(addDoc(kCol(vp, 'k'), kirjaus(VP_A_UID, { arvo: true })));
    await assertFails(addDoc(kCol(vp, 'k'), kirjaus(VP_A_UID, { arvo: 1 })));
    await assertFails(addDoc(kCol(vp, 'm'), kirjaus(VP_A_UID, { pelaajaId: 'ei-ole-olemassa' })));
    await assertFails(addDoc(kCol(vp, 'm'), kirjaus('joku-muu')));
    await assertFails(addDoc(kCol(vp, 'm'), kirjaus(VP_A_UID, { pvm: '15.3.2026' })));
    await assertFails(addDoc(kCol(vp, 'm'), kirjaus(VP_A_UID, { huomio: 'x'.repeat(281) })));
    await assertFails(addDoc(kCol(vp, 'm'), kirjaus(VP_A_UID, { diagnoosi: 'polvi' })));
  });
  it('kirjaus: kumoava kirjaus (mitatoi) viittaa olemassa olevaan, arvo null; arkistoituun tavoitteeseen ei kirjata', async () => {
    await seedTavoite('s', 'summa'); await seedTavoite('a', 'maara', { arkistoitu: true });
    const vp = vpContext(SEURA_A);
    const alkup = await addDoc(kCol(vp, 's'), kirjaus(VP_A_UID, { arvo: 5000 }));
    await assertSucceeds(addDoc(kCol(vp, 's'), kirjaus(VP_A_UID, { arvo: null, mitatoi: alkup.id, huomio: 'Korjaus' })));
    await assertFails(addDoc(kCol(vp, 's'), kirjaus(VP_A_UID, { arvo: 100, mitatoi: alkup.id })));   // kumoavalla ei arvoa
    await assertFails(addDoc(kCol(vp, 's'), kirjaus(VP_A_UID, { arvo: null, mitatoi: 'ei-ole' })));
    await assertFails(addDoc(kCol(vp, 'a'), kirjaus(VP_A_UID)));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// v3.36 — oman joukkueen valmentaja kirjoittaa testitulokset (Masterin Pikakirjaus, Teron päätös A)
// ═══════════════════════════════════════════════════════════════════════════
describe('v3.36 · testitulokset: oman joukkueen valmentaja', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const tt = (db, sid, pid, id) => doc(db, 'seurat', sid, 'pelaajat', pid, 'testitulokset', id || '2026-10-03_vapaa');
  const tulos = { testit: { lin30m: 4.6 }, testauspvm: '2026-10-03', protokolla: 'vapaa' };

  it('oman joukkueen valmentaja: create + update sallittu, delete ei', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(setDoc(tt(db, SEURA_A, PELAAJA_UID), tulos));
    await assertSucceeds(setDoc(tt(db, SEURA_A, PELAAJA_UID), { testit: { lin30m: 4.55 } }, { merge: true }));
    await assertSucceeds(updateDoc(tt(db, SEURA_A, PELAAJA_UID), { alusta: 'tekonurmi' }));
    await assertFails(deleteDoc(tt(db, SEURA_A, PELAAJA_UID)));
  });
  it('toisen joukkueen valmentaja (sama seura) EI; toisen seuran valmentaja EI', async () => {
    await assertFails(setDoc(tt(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), SEURA_A, PELAAJA_A2_UID), tulos));
    await assertFails(setDoc(tt(valmentajaContext(VALM_B_UID, SEURA_B).firestore(), SEURA_A, PELAAJA_UID), tulos));
  });
  it('seurasihteeri, pelaaja itse ja huoltaja EIVÄT kirjoita', async () => {
    await assertFails(setDoc(tt(sihteeriContext(SEURA_A).firestore(), SEURA_A, PELAAJA_UID), tulos));
    await assertFails(setDoc(tt(pelaajaItseContext().firestore(), SEURA_A, PELAAJA_UID), tulos));
    await assertFails(setDoc(tt(huoltajaContext().firestore(), SEURA_A, PELAAJA_UID), tulos));
  });
  it('VP ja testivastaava ennallaan (sallittu)', async () => {
    await assertSucceeds(setDoc(tt(vpContext(SEURA_A).firestore(), SEURA_A, PELAAJA_UID, '2026-10-03_vp'), tulos));
    await assertSucceeds(setDoc(tt(testivastaavaContext(SEURA_A).firestore(), SEURA_A, PELAAJA_UID, '2026-10-03_tv'), tulos));
  });
  it('batch (testitulos + pikakenttäpari) oman joukkueen valmentajalla menee läpi kokonaan; muun joukkueen hylätään kokonaan', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const kirjaa = (pid) => { const b = FS_MOD.writeBatch(db);
      b.set(tt(db, SEURA_A, pid), tulos, { merge: true });
      b.update(doc(db, 'seurat', SEURA_A, 'pelaajat', pid), { hh_viimeisin: { lin30m: 4.6 }, hh_pvm: '2026-10-03' });
      return b.commit(); };
    await assertSucceeds(kirjaa(PELAAJA_UID));
    await assertFails(kirjaa(PELAAJA_A2_UID));
    await testEnv.withSecurityRulesDisabled(async (c) => {
      const f = c.firestore();
      expect((await getDoc(doc(f, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID))).data().hh_pvm).toBe('2026-10-03');
      expect((await getDoc(tt(f, SEURA_A, PELAAJA_UID))).exists()).toBe(true);
      expect((await getDoc(doc(f, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID))).data().hh_pvm).toBeUndefined();
      expect((await getDoc(tt(f, SEURA_A, PELAAJA_A2_UID))).exists()).toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// §26 pari-invariantti: lähdedokumentti + pelaajan pikakentät YHDESSÄ batchissa (tm_pikakirjaus, VP review).
// Ei Rules-muutosta: batchin jokainen kirjoitus arvioidaan kuten ennen erikseen → kaikki tai ei mitään.
// ═══════════════════════════════════════════════════════════════════════════
describe('§26 atomiset batchit: testitulos/review + pikakentät', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const pel = (db, sid, pid) => doc(db, 'seurat', sid, 'pelaajat', pid);
  const sis = (db, sid, pid) => doc(db, 'seurat', sid, 'pelaajat', pid, 'sisainen', 'tiedot');   // v3.79: review_* ovat A-kenttiä
  const lue = async (polku) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), ...polku))).data(); }); return d; };

  it('VP: testitulos + hh-pikakenttäpari samassa batchissa onnistuu (create + update)', async () => {
    const db = vpContext(SEURA_A).firestore();
    const b = FS_MOD.writeBatch(db);
    b.set(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'testitulokset', '2026-10-03_vapaa'), { testit: { lin30m: 4.6 }, testauspvm: '2026-10-03' }, { merge: true });
    b.update(pel(db, SEURA_A, PELAAJA_UID), { hh_viimeisin: { lin30m: 4.6 }, hh_pvm: '2026-10-03' });
    await assertSucceeds(b.commit());
    expect((await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID])).hh_pvm).toBe('2026-10-03');
    expect(await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'testitulokset', '2026-10-03_vapaa'])).toBeTruthy();
  });
  it('valmentaja MUUN joukkueen pelaajaan (ei oikeutta): koko batch hylätään → EI pikakenttiä ilman tulosta', async () => {
    // Muun joukkueen pelaaja: hylätään sekä ennen v3.36:ta että sen jälkeen (v3.36 sallii vain OMAN joukkueen).
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const b = FS_MOD.writeBatch(db);
    b.set(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'testitulokset', '2026-10-03_vapaa'), { testit: { lin30m: 4.6 } }, { merge: true });
    b.update(pel(db, SEURA_A, PELAAJA_A2_UID), { hh_viimeisin: { lin30m: 4.6 }, hh_pvm: '2026-10-03' });
    await assertFails(b.commit());
    expect((await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID])).hh_pvm).toBeUndefined();
    expect(await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'testitulokset', '2026-10-03_vapaa'])).toBeUndefined();
  });
  it('review: VP ja oman joukkueen valmentaja kirjaavat reviewit/{pvm} + review_viimeisin_pvm samassa batchissa', async () => {
    for (const [ctx, pvm] of [[vpContext(SEURA_A), '2026-10-03'], [valmentajaContext(VALM_A_UID, SEURA_A), '2026-10-04']]) {
      const db = ctx.firestore(), b = FS_MOD.writeBatch(db);
      b.set(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', pvm), { tyyppi: 'mdr', pvm, paatos: '', idp_paivitetty: false });
      b.set(sis(db, SEURA_A, PELAAJA_UID), { seuraId: SEURA_A, review_viimeisin_pvm: pvm, review_viimeisin_tyyppi: 'mdr' }, { merge: true });
      await assertSucceeds(b.commit());
      expect((await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'sisainen', 'tiedot'])).review_viimeisin_pvm).toBe(pvm);
      // v3.79: sama batch pelaajadokumentin pikakentillä hylätään kokonaan
      const b2 = FS_MOD.writeBatch(db);
      b2.set(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', pvm + 'x'), { tyyppi: 'mdr', pvm, paatos: '', idp_paivitetty: false });
      b2.set(pel(db, SEURA_A, PELAAJA_UID), { review_viimeisin_pvm: pvm, review_viimeisin_tyyppi: 'mdr' }, { merge: true });
      await assertFails(b2.commit());
      expect((await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID])).review_viimeisin_pvm).toBeUndefined();
    }
  });
  // R6.2a — cockpitin "Kirjaa kehityskeskustelu" kirjoittaa saman tietueen kuin MDT: reviewit/{pvm} (merge) + review_viimeisin_pvm/-tyyppi + review_tagit
  const KK_REVIEW = (pvm) => ({ tyyppi: 'kehityskeskustelu', pvm, tekija_uid: 'vp-uid', tekija_rooli: 'vp', idp_paivitetty: true, arvio: { arvo: 4.5, pelaajan_arvio: 4 }, tagit: ['oikea-jalka'] });
  it('R6.2a cockpit-katselmus: VP ja oman joukkueen valmentaja kirjaavat reviewit/{pvm} (merge) + pikakentät (review_tagit mukana) yhdessä batchissa', async () => {
    for (const [ctx, pvm] of [[vpContext(SEURA_A), '2026-10-05'], [valmentajaContext(VALM_A_UID, SEURA_A), '2026-10-06']]) {
      const db = ctx.firestore(), b = FS_MOD.writeBatch(db);
      b.set(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', pvm), KK_REVIEW(pvm), { merge: true });
      b.set(sis(db, SEURA_A, PELAAJA_UID), { seuraId: SEURA_A, review_viimeisin_pvm: pvm, review_viimeisin_tyyppi: 'kehityskeskustelu', review_tagit: ['oikea-jalka'] }, { merge: true });
      await assertSucceeds(b.commit());
      await assertFails(FS_MOD.setDoc(pel(db, SEURA_A, PELAAJA_UID), { review_tagit: ['oikea-jalka'] }, { merge: true }));   // v3.79
      const d = await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'sisainen', 'tiedot']);
      expect(d.review_viimeisin_pvm).toBe(pvm); expect(d.review_viimeisin_tyyppi).toBe('kehityskeskustelu'); expect(d.review_tagit).toEqual(['oikea-jalka']);
    }
  });
  it('R6.2a: saman päivän toinen katselmus (merge) päivittää olemassa olevaa reviewit/{pvm}-dokkia: MDT-kentät säilyvät', async () => {
    const db = vpContext(SEURA_A).firestore(), pvm = '2026-10-05';
    const r = doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', pvm);
    await assertSucceeds(FS_MOD.setDoc(r, { tyyppi: 'mdr', pvm, paatos: 'MDT-päätös', idp_paivitetty: false }, { merge: true }));
    await assertSucceeds(FS_MOD.setDoc(r, { tyyppi: 'kehityskeskustelu', arvio: { arvo: 4.5, pelaajan_arvio: 4 }, tagit: ['oikea-jalka'] }, { merge: true }));
    const d = await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', pvm]);
    expect(d.paatos).toBe('MDT-päätös'); expect(d.arvio).toEqual({ arvo: 4.5, pelaajan_arvio: 4 }); expect(d.tyyppi).toBe('kehityskeskustelu');
  });
  it('R6.2a: muun joukkueen valmentaja, toisen seuran VP ja pelaaja EIVÄT kirjaa cockpit-katselmusta (koko batch hylätään)', async () => {
    const yrita = (ctx, pid) => { const db = ctx.firestore(), b = FS_MOD.writeBatch(db);
      b.set(doc(db, 'seurat', SEURA_A, 'pelaajat', pid, 'reviewit', '2026-10-05'), KK_REVIEW('2026-10-05'), { merge: true });
      b.set(sis(db, SEURA_A, pid), { seuraId: SEURA_A, review_viimeisin_pvm: '2026-10-05', review_viimeisin_tyyppi: 'kehityskeskustelu', review_tagit: ['oikea-jalka'] }, { merge: true });
      return b.commit(); };
    await assertFails(yrita(valmentajaContext(VALM_A_UID, SEURA_A), PELAAJA_A2_UID));
    await assertFails(yrita(testEnv.authenticatedContext('vp-kpv-001', { rooli: 'vp', seuraId: SEURA_B }), PELAAJA_UID));
    await assertFails(yrita(pelaajaItseContext(), PELAAJA_UID));
    expect(await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'sisainen', 'tiedot'])).toBeUndefined();
    expect(await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', '2026-10-05'])).toBeUndefined();
  });
  it('PHV: oman joukkueen valmentaja kirjaa biologinen_ika/{pvm} + phv-pikakentät samassa batchissa; muun joukkueen → hylätään kokonaan', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    const kirjaa = (pid) => { const b = FS_MOD.writeBatch(db); b.set(doc(db, 'seurat', SEURA_A, 'pelaajat', pid, 'biologinen_ika', '2026-10-03'), { mittauspaiva: '2026-10-03', phv_tila_koodi: 'PRE' }); b.update(pel(db, SEURA_A, pid), { biologinenIka_viimeisin: { mittauspaiva: '2026-10-03' }, phv_tila: 'PRE' }); return b.commit(); };
    await assertSucceeds(kirjaa(PELAAJA_UID));
    expect((await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID])).phv_tila).toBe('PRE');
    await assertFails(kirjaa(PELAAJA_A2_UID));
    expect((await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID])).phv_tila).toBeUndefined();
    expect(await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'biologinen_ika', '2026-10-03'])).toBeUndefined();
  });
  it('v3.77 (B10, 4b): biologinen_ika/{pvm} — pelaaja eikä huoltaja lue; oman seuran henkilökunta lukee; toinen seura ei', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'biologinen_ika', '2026-10-03'), { mittauspaiva: '2026-10-03', maturity_offset: -1.2 }); });
    const bio = (db) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'biologinen_ika', '2026-10-03');
    await assertFails(getDoc(bio(pelaajaItseContext().firestore())));
    await assertFails(getDocs(collection(pelaajaItseContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'biologinen_ika')));
    await assertFails(getDoc(bio(huoltajaContext().firestore())));
    await assertFails(getDocs(collection(huoltajaContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'biologinen_ika')));
    await assertSucceeds(getDoc(bio(valmentajaContext(VALM_A_UID, SEURA_A).firestore())));
    await assertFails(getDoc(bio(testEnv.authenticatedContext('vp-kpv-001', { rooli: 'vp', seuraId: SEURA_B }).firestore())));
    await assertSucceeds(getDoc(pel(pelaajaItseContext().firestore(), SEURA_A, PELAAJA_UID)));   // B-muoto pelaajadokumentissa luettavissa ennallaan
    await assertSucceeds(getDoc(pel(huoltajaContext().firestore(), SEURA_A, PELAAJA_UID)));
  });
  it('review: toisen seuran VP → koko batch hylätään, kumpikaan ei tallennu', async () => {
    const db = testEnv.authenticatedContext('vp-kpv-001', { rooli: 'vp', seuraId: SEURA_B }).firestore();
    const b = FS_MOD.writeBatch(db);
    b.set(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', '2026-10-03'), { tyyppi: 'mdr', pvm: '2026-10-03' });
    b.set(sis(db, SEURA_A, PELAAJA_UID), { seuraId: SEURA_A, review_viimeisin_pvm: '2026-10-03', review_viimeisin_tyyppi: 'mdr' }, { merge: true });
    await assertFails(b.commit());
    expect(await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'sisainen', 'tiedot'])).toBeUndefined();
    expect(await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', '2026-10-03'])).toBeUndefined();
  });
});

/* ══ havainto + havainto_viimeisin_pvm samassa batchissa (§26) — ADAR-pikakortin _phKirjoitaHavaintoJaPikakentat ══
   Rules EI muutu (v3.36 pysyy): havainnot.create = super_admin | onOmanJoukkueenValmentaja; pelaajadokin update sallii täsmälleen nämä roolit
   (+ testivastaava ym. jotka eivät luo havaintoja) ilman kenttälistaa → havainto_viimeisin_pvm on sallittu samoille rooleille, jotka saavat kirjoittaa havaintoja. */
describe('havainto + havainto_viimeisin_pvm samassa batchissa', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const pelDoc = (db, pid) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid);
  const sisDoc = (db, pid) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid, 'sisainen', 'tiedot');   // v3.79: havainto_viimeisin_pvm on A-kenttä
  const lue = async (...polku) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), ...polku))).data(); }); return d; };
  const lueSis = async (pid) => (await lue('seurat', SEURA_A, 'pelaajat', pid, 'sisainen', 'tiedot')) || {};
  const HAV = (pid) => ({ tyyppi: 'adar_pikakortti', tila: 'valmis', pisteet: { A: 2 }, pvm: '2026-10-05', pelaaja_id: pid, seura_id: SEURA_A, luotu: new Date() });
  const batchKirjaus = (db, pid, hid) => {
    const b = FS_MOD.writeBatch(db);
    b.set(doc(db, 'seurat', SEURA_A, 'pelaajat', pid, 'havainnot', hid), HAV(pid));
    b.set(sisDoc(db, pid), { seuraId: SEURA_A, havainto_viimeisin_pvm: '2026-10-05' }, { merge: true });
    return b;
  };

  it('oman joukkueen valmentaja, talenttivalmentaja, VP ja super_admin: havainto + havainto_viimeisin_pvm yhdessä batchissa onnistuu; kenttä ja havainto tallessa', async () => {
    const tapaukset = [[valmentajaContext(VALM_A_UID, SEURA_A), 'h-valm'], [talenttivalmentajaContext('talval-fcl-001', SEURA_A), 'h-talval'], [vpContext(SEURA_A), 'h-vp'], [saContext(), 'h-sa']];
    for (const [ctx, hid] of tapaukset) {
      await assertSucceeds(batchKirjaus(ctx.firestore(), PELAAJA_UID, hid).commit());
      expect((await lueSis(PELAAJA_UID)).havainto_viimeisin_pvm, hid).toBe('2026-10-05');
      expect(await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', hid), hid).toBeTruthy();
      // v3.79: sama kenttä pelaajadokumenttiin hylätään kaikilta (myös SA)
      await assertFails(setDoc(pelDoc(ctx.firestore(), PELAAJA_UID), { havainto_viimeisin_pvm: '2026-10-05' }, { merge: true }));
    }
    expect((await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID)).havainto_viimeisin_pvm).toBeUndefined();
  });
  it('myöhempi päivämäärä säilyy: päivitys uudemmalla päivällä menee läpi (merge), kentän lukeminen ennen kirjoitusta on clientin max-logiikkaa (ADAR-testit)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(batchKirjaus(db, PELAAJA_UID, 'h1x').commit());
    const b = FS_MOD.writeBatch(db);
    b.set(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'h2x'), Object.assign(HAV(PELAAJA_UID), { pvm: '2026-10-09' }));
    b.set(sisDoc(db, PELAAJA_UID), { seuraId: SEURA_A, havainto_viimeisin_pvm: '2026-10-09' }, { merge: true });
    await assertSucceeds(b.commit());
    expect((await lueSis(PELAAJA_UID)).havainto_viimeisin_pvm).toBe('2026-10-09');
  });
  it('ATOMISUUS: valmentaja MUUN joukkueen pelaajaan → koko batch hylätään (ei havaintoa, ei rytmikenttää)', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(batchKirjaus(db, PELAAJA_A2_UID, 'h-muu').commit());
    expect((await lueSis(PELAAJA_A2_UID)).havainto_viimeisin_pvm).toBeUndefined();
    expect(await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_A2_UID, 'havainnot', 'h-muu')).toBeUndefined();
  });
  it('PARITEETTI: kaikki roolit joille havainnot.create on sallittu saavat myös päivittää havainto_viimeisin_pvm (kenttä ⊇ havaintojen kirjoittajat); batch onnistuu täsmälleen heille', async () => {
    const roolit = {
      valmentaja: valmentajaContext(VALM_A_UID, SEURA_A), talenttivalmentaja: talenttivalmentajaContext('talval-fcl-001', SEURA_A), vp: vpContext(SEURA_A), sa: saContext(),
      fysioterapeutti: fysioterapeuttiContext('fysio-1', SEURA_A), fysiikkavalmentaja: fysiikkavalmentajaContext('fysiikka-1', SEURA_A), seurasihteeri: sihteeriContext(SEURA_A),
      testivastaava: testivastaavaContext(SEURA_A), pelaajaItse: pelaajaItseContext(), huoltaja: huoltajaContext(), vieras: randomContext(), kirjautumaton: unauthContext(),
    };
    let i = 0, luojia = 0;
    for (const [nimi, ctx] of Object.entries(roolit)) {
      const db = ctx.firestore(); i++;
      let luo = false, kentta = false;
      try { await assertSucceeds(setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'p-' + i), HAV(PELAAJA_UID))); luo = true; } catch (e) { luo = false; }
      try { await assertSucceeds(setDoc(sisDoc(db, PELAAJA_UID), { seuraId: SEURA_A, havainto_viimeisin_pvm: '2026-10-05' }, { merge: true })); kentta = true; } catch (e) { kentta = false; }
      let batch = false;
      try { await assertSucceeds(batchKirjaus(db, PELAAJA_UID, 'b-' + i).commit()); batch = true; } catch (e) { batch = false; }
      if (luo) { luojia++; expect(kentta, nimi + ': saa luoda havainnon mutta ei päivittää kenttää → batch hylkäytyisi').toBe(true); }
      expect(batch, nimi + ': batch onnistuu täsmälleen kun molemmat sallittu').toBe(luo && kentta);
    }
    expect(luojia, 'ei vacuous: vähintään valmentaja, talenttivalmentaja, VP, SA luovat').toBeGreaterThanOrEqual(4);
  });
  it('ulkopuoliset: toisen seuran käyttäjä, pelaaja, huoltaja ja seurasihteeri EIVÄT kirjoita havaintoa + kenttää', async () => {
    for (const ctx of [randomContext(), pelaajaItseContext(), huoltajaContext(), sihteeriContext(SEURA_A), unauthContext()]) {
      await assertFails(batchKirjaus(ctx.firestore(), PELAAJA_UID, 'h-ei').commit());
    }
    expect((await lueSis(PELAAJA_UID)).havainto_viimeisin_pvm).toBeUndefined();
  });
});

/* ══ Rules v3.37 · R6.3-B — pelaajan reitinvalinta (ydinvahvuus_valinta), joukkueen jakso, huoltajan jakso_kuittaus ══ */
describe('v3.37 · ydinvahvuus_valinta (D8): pelaaja valitsee, ei voi kirjoittaa jaksofokusta; muoto rajattu', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const pel = (db, pid = PELAAJA_UID) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid);
  const lue = async (...polku) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), ...polku))).data(); }); return d; };
  const VALINTA = { vaihtoehto: 'A', valittu_pvm: '2026-10-05' };

  it('PIN-pelaaja kirjoittaa OMAAN dokkiinsa VAIN ydinvahvuus_valinta (map) → onnistuu, muu data säilyy', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(updateDoc(pel(db), { ydinvahvuus_valinta: VALINTA }));
    const d = await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID); expect(d.ydinvahvuus_valinta).toEqual(VALINTA); expect(d.etunimi).toBe('Testi');
    await assertSucceeds(setDoc(pel(db), { ydinvahvuus_valinta: Object.assign({}, VALINTA, { vaihtoehto: 'B' }) }, { merge: true }));
    await assertSucceeds(updateDoc(pel(db), { ydinvahvuus_valinta: { vaihtoehto: 'omaehdotus' } }));   // valittu_pvm valinnainen
  });
  it('pelaaja EI voi kirjoittaa jaksofokus-kenttää (eikä jaksofokus_historiaa) — ei yksin eikä ase_valinnan kanssa', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(pel(db), { jaksofokus: { konsepti_avain: 'y_h2', konsepti_nimi: 'Syöttö', alkoi: '2026-10-05T10:00:00.000Z' } }));
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: VALINTA, jaksofokus: { konsepti_avain: 'y_h2' } }));
    await assertFails(updateDoc(pel(db), { jaksofokus_historia: [{ konsepti_avain: 'x' }] }));
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: VALINTA, tukitarve: { alue: 'voima' } }));
    await assertFails(updateDoc(pel(db), { 'jaksofokus.konsepti_avain': 'y_h3' }));
  });
  it('ydinvahvuus_valinta pitää olla map (merkkijono/lista/null hylätään); toisen pelaajan istunto, huoltaja, vieras ja kirjautumaton eivät voi kirjoittaa', async () => {
    const db = pelaajaItseContext().firestore();
    for (const v of ['A', ['A'], null, 5, true]) await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: v }));
    await assertFails(updateDoc(pel(pelaajaContext(SEURA_A, PELAAJA_A2_UID).firestore()), { ydinvahvuus_valinta: VALINTA }));
    for (const ctx of [huoltajaContext(), randomContext(), unauthContext()]) await assertFails(updateDoc(pel(ctx.firestore()), { ydinvahvuus_valinta: VALINTA }));
    expect((await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID)).ydinvahvuus_valinta).toBeUndefined();
  });
  it('MUOTO RAJATTU: ylimääräinen avain hylätään; liian pitkä (61 merkkiä) hylätään, 60 sallitaan; tyhjä / ei-merkkijono / puuttuva vaihtoehto hylätään; vanha muoto hylätään', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: Object.assign({}, VALINTA, { ylimaarainen: 'x' }) }));
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: Object.assign({}, VALINTA, { oma_ehdotus: 'x' }) }));
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: { vaihtoehto: 'x'.repeat(61), valittu_pvm: '2026-10-05' } }));
    await assertSucceeds(updateDoc(pel(db), { ydinvahvuus_valinta: { vaihtoehto: 'x'.repeat(60), valittu_pvm: '2026-10-05' } }));
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: { vaihtoehto: '' } }));
    for (const v of [5, true, null, ['A'], { a: 1 }]) await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: { vaihtoehto: v } }));
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: { valittu_pvm: '2026-10-05' } }));                       // vaihtoehto puuttuu
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: { vaihtoehto: 'A', valittu_pvm: '5.10.2026' } }));        // pvm ei 10 merkkiä
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: { vaihtoehto: 'A', valittu_pvm: 20261005 } }));
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: { valittu: 'A', vaihtoehdot: ['A', 'B'], pvm: '2026-10-05' } }));   // aiempi (hylätty) muoto
    await assertFails(updateDoc(pel(db), { 'ydinvahvuus_valinta.ylimaarainen': 'x' }));
  });
  it('SANATESTI: "ase" ei esiinny Firestore-kenttänimissä (säännöt, testit) — neutraalit kenttänimet, näkyvä sana tulee käännöksistä', () => {
    const rules = readFileSync(RULES_PATH, 'utf8');
    expect(rules).not.toMatch(/ase_valinta/);
    // kenttänimi-ilmaisut: hasOnly/hasAll/affectedKeys-listat ja .kenttä-viittaukset eivät sisällä segmenttiä "ase"
    const nimet = [...rules.matchAll(/\b(?:hasOnly|hasAll|hasAny)\(\[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]));
    expect(nimet.length).toBeGreaterThan(50);   // ei vacuous
    expect(nimet.filter((n) => /(^|_)ase(_|$)/i.test(n))).toEqual([]);
    expect(rules).not.toMatch(/\.ase\b|data\.ase_|'ase'/);
  });
  it('valmentaja/VP kirjoittavat jaksofokuksen kuten ennenkin (aktivointi valmentajan sovelluksessa, D14 A) — ei regressiota', async () => {
    for (const ctx of [valmentajaContext(VALM_A_UID, SEURA_A), vpContext(SEURA_A)]) await assertSucceeds(updateDoc(pel(ctx.firestore()), { jaksofokus: { konsepti_avain: 'y_h2', konsepti_nimi: 'Syöttö', alkoi: '2026-10-05T10:00:00.000Z' } }));
  });
});

/* ══ V1 · jakson aloitus (liput.kentta): adapterin luvut + YKSI kirjoitus pelaajadokkiin — EI Rules-muutosta ══ */
describe('V1 · jakson aloituksen luvut ja kirjoitus (valmentaja = oman joukkueen, VP): Rules riittää sellaisenaan', () => {
  const AJ = createRequire(import.meta.url)('../../lib/tm_aloita_jakso.js'), JMV = createRequire(import.meta.url)('../../lib/tm_jakso_malli.js');
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
      await setDoc(doc(db, 'seurat', SEURA_A), { nimi: 'FC Lahti', aktiivinen: true, liput: { kentta: true } });
      await setDoc(doc(db, 'seurat', SEURA_A, 'joukkueet', JOUKKUE_A1), { nimi: 'FCL U12', jaksofokus: { alku: '2026-11-10', kesto_vk: 6 } });
      await setDoc(doc(db, 'seurat', SEURA_A, 'konfiguraatio', 'arviointi'), { kehys: 'palloliitto' });
      await setDoc(doc(db, 'seurat', SEURA_A, 'harjoitepankki', 'h1'), { nimi: 'Seinäsyöttö', tyyppi: 'T', tila: 'hyvaksytty', kaytto: 'koti', lahde: 'seura' });
      await setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', 'hv1'), { tyyppi: 'adar_pikakortti', pvm: '2026-11-03', pisteet: { A: 1 }, nakyvyys: false, tila: 'valmis' }); });
  });
  const lukuPolut = (db) => [doc(db, 'seurat', SEURA_A), doc(db, 'seurat', SEURA_A, 'joukkueet', JOUKKUE_A1), doc(db, 'seurat', SEURA_A, 'konfiguraatio', 'arviointi'), doc(db, 'seurat', SEURA_A, 'konfiguraatio', 'prosessiprofiili')];
  it('luvut rinnakkain: seura (liput), joukkueet/{jid}, konfiguraatio/arviointi + prosessiprofiili (puuttuva dokumentti on sallittu luku), harjoitepankki, pelaajan havainnot where tyyppi==adar_pikakortti', async () => {
    for (const ctx of [valmentajaContext(VALM_A_UID, SEURA_A), vpContext(SEURA_A)]) {
      const db = ctx.firestore();
      for (const r of lukuPolut(db)) await assertSucceeds(getDoc(r));
      await assertSucceeds(getDocs(collection(db, 'seurat', SEURA_A, 'harjoitepankki')));
      const hav = await assertSucceeds(getDocs(query(collection(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot'), where('tyyppi', '==', 'adar_pikakortti')))); expect(hav.size).toBe(1);
    }
  });
  it('J4 C: joukkoaloituksen Hyväksy-payload (tmJoukkoHyvaksy → tmAloitaJaksoKirjoitus) kulkee oman joukkueen valmentajalla ja VP:llä, ei muun joukkueen valmentajalla; Hyväksy kaikki = peräkkäiset update-kutsut, yksi hylätty ei estä muita', async () => {
    const JAL = createRequire(import.meta.url)('../../lib/tm_joukkoaloitus.js');
    const p = { id: PELAAJA_UID, joukkue: 'FCL U12', syntymaVuosi: 2012, ydinvahvuus: { kuvaus: 'Tempokuljetus', havaittu_pvm: '2026-10-01', rooli: 'vp' }, hh_viimeisin: { lin30m: 5.8 }, hh_pvm: '2026-10-30', biologinenIka_viimeisin: { phv_tila_koodi: 'LAH' } };
    const rivi = JAL.tmJoukkoRivi(p, { tanaan: '2026-11-10', ika: 13, sp: 'P', nimi: 'Testi Pelaaja', items: [{ avain: 'y_h2', nimi: 'Syöttö' }], ehdotusAvain: 'y_h2', nyt: new Date('2026-11-10T09:00:00'),
      haetut: { joukkue: { jid: JOUKKUE_A1, data: { jaksofokus: { alku: '2026-11-10', kesto_vk: 6, osa_alueet: { tekninen_taktinen: { teema_avain: 't', nimi: 'S', lahde: 'seura' }, fyysinen: { avain: 'fy_ketteryys', nimi: 'K', lahde: 'tm' } } } } }, havainnot: [], kehys: null, profiili: null, seuranPankki: [], seuranOhjelmat: [] } });
    expect(rivi.hyvaksyttavissa).toBe(true);
    const hy = JAL.tmJoukkoHyvaksy(p, rivi, { tanaan: '2026-11-10', rooli: 'valmentaja', ika: 13, nytISO: '2026-11-10T09:00:00.000Z' });
    const upd = AJ.tmAloitaJaksoKirjoitus({ jaksofokus: hy.jaksofokus, historiaLisays: [] }, hy, null, { arrayUnion: (...a) => FS_MOD.arrayUnion(...a) }); expect(Object.keys(upd).sort()).toEqual(['jaksofokus', 'ydinvahvuus']); expect(upd.jaksofokus.joukkuejakso_viite.jid).toBe(JOUKKUE_A1);
    const pel = (db, id) => doc(db, 'seurat', SEURA_A, 'pelaajat', id);
    await assertSucceeds(updateDoc(pel(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), PELAAJA_UID), upd));
    await assertSucceeds(updateDoc(pel(vpContext(SEURA_A).firestore(), PELAAJA_UID), upd));
    await assertFails(updateDoc(pel(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), PELAAJA_A2_UID), upd));
    // peräkkäin: muun joukkueen pelaaja hylätään, sen jälkeinen oman joukkueen kirjoitus onnistuu (ei batchia → ei kaadu yhteen)
    const vdb = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(pel(vdb, PELAAJA_A2_UID), upd)); await assertSucceeds(updateDoc(pel(vdb, PELAAJA_UID), upd));
  });
  it('toisen seuran valmentaja ei lue näitä (eristys)', async () => {
    const db = valmentajaContext(VALM_B_UID, SEURA_B).firestore();
    await assertFails(getDoc(doc(db, 'seurat', SEURA_A, 'joukkueet', JOUKKUE_A1))); await assertFails(getDocs(collection(db, 'seurat', SEURA_A, 'harjoitepankki')));
  });
  it('kirjoitus: tmAloitaJaksoV2:n jaksofokus (tukitavoitteet + tukiosa + joukkuejakso_viite) + ydinvahvuus YHDELLÄ updatella: oman joukkueen valmentaja ✓, VP ✓; muun joukkueen valmentaja ✗', async () => {
    const x = AJ.tmAloitaJaksoTiedot({ id: PELAAJA_UID }, { items: [{ avain: 'y_h2', nimi: 'Syöttö' }], ika: 13, tuki: { nayta: true, maksimi: 1, kortit: [], omaHarjoitteet: { tekninen_taktinen: [], fyysinen: [], henkinen: [], sosiaalinen: [] }, alku: '2026-11-10', alkuLahde: 'joukkuejakso', kesto: 6, viite: { jid: JOUKKUE_A1, alku: '2026-11-10' }, tanaan: '2026-11-10' } });
    const arvo = (id) => ({ _ajTaito: 'y_h2', _ajYv: 'Tempokuljetus', _ajKesto: '6', _ajVh: '', _ajAlku: '2026-11-10', _ajTtV_oma: '1', _ajTtOA: 'henkinen', _ajTtOK: 'Seuraava suoritus virheen jälkeen', _ajTtP_oma: 'Jotta pysyt mukana pelissä myös virheen jälkeen' })[id] || '';
    const r = AJ.tmAloitaJaksoV2({ id: PELAAJA_UID, syntymaVuosi: 2012 }, Object.assign({}, AJ.tmAloitaJaksoSyoteV2(arvo, x), { konsepti_nimi: 'Syöttö' }), x, { tanaan: '2026-11-10', rooli: 'valmentaja', ika: 13, nytISO: '2026-11-10T10:00:00.000Z' });
    const upd = AJ.tmAloitaJaksoKirjoitus({ jaksofokus: r.jaksofokus, historiaLisays: [] }, r, null, { arrayUnion: (...a) => FS_MOD.arrayUnion(...a) });   // vastuuhenkilö: ennallaan (v3.38-testit)
    expect(Object.keys(upd).sort()).toEqual(['jaksofokus', 'ydinvahvuus']); expect(upd.jaksofokus.joukkuejakso_viite).toEqual({ jid: JOUKKUE_A1, alku: '2026-11-10' }); expect(upd.jaksofokus.tukitavoitteet).toHaveLength(1); expect(JMV.tmTarkistaJaksoData(upd.jaksofokus)).toEqual([]);
    const pel = (db, id) => doc(db, 'seurat', SEURA_A, 'pelaajat', id);
    await assertSucceeds(updateDoc(pel(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), PELAAJA_UID), upd));
    await assertSucceeds(updateDoc(pel(vpContext(SEURA_A).firestore(), PELAAJA_UID), upd));
    await assertFails(updateDoc(pel(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), PELAAJA_A2_UID), upd));
  });
  it('K1/A · J2-propagointi: dot-path-päivitys jaksofokus.joukkuejakso_viite (snapshot) — oman joukkueen valmentaja ✓, talenttivalmentaja ✓, VP ✓; toisen seuran VP ✗, pelaaja itse ✗ (myös dot-pathilla); muun joukkueen valmentaja ✓ (nykyinen kenttätason haara, dokumentoitu); pelaajan token ei lue joukkuedokumenttia (siksi snapshot)', async () => {
    const JJ = createRequire(import.meta.url)('../../lib/tm_joukkuejakso.js');
    const snap = JJ.tmJoukkuejaksoSnapshot({ jaksofokus: { osa_alueet: { tekninen_taktinen: { nimi: 'Syöttö' } }, alku: '2026-11-10', kesto_vk: 6, viikot: [{ vk: 1, tavoite: 'Kaksi kosketusta' }] } }, JOUKKUE_A1);
    const plan = JJ.tmJoukkuejaksoSynkka({ alku: '2026-11-10', kesto_vk: 6, sama: true }, { jaksofokus: { osa_alueet: { tekninen_taktinen: { nimi: 'Syöttö' } }, alku: '2026-11-10', kesto_vk: 6, viikot: [{ vk: 1, tavoite: 'Kaksi kosketusta' }] } }, JOUKKUE_A1, [{ id: PELAAJA_UID, jaksofokus: { joukkuejakso_viite: { jid: JOUKKUE_A1, alku: '2026-11-10' } } }]);
    expect(plan.paivitykset).toHaveLength(1); const upd = plan.paivitykset[0].update; expect(upd['jaksofokus.joukkuejakso_viite']).toEqual(snap);
    const pel = (db, id) => doc(db, 'seurat', SEURA_A, 'pelaajat', id);
    await assertSucceeds(updateDoc(pel(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), PELAAJA_UID), upd));
    await assertSucceeds(updateDoc(pel(talenttivalmentajaContext('talval-a', SEURA_A).firestore(), PELAAJA_UID), upd));
    await assertSucceeds(updateDoc(pel(vpContext(SEURA_A).firestore(), PELAAJA_UID), upd));
    // HUOM nollaus ennen jokaista: identtinen toistokirjoitus on no-op (affectedKeys tyhjä → hasOnly kelpaa kenelle tahansa) eikä kerro mitään säännöistä
    const nollaa = (id) => testEnv.withSecurityRulesDisabled(async (x) => { await updateDoc(pel(x.firestore(), id), { jaksofokus: FS_MOD.deleteField() }); });
    await nollaa(PELAAJA_UID); await assertFails(updateDoc(pel(vpContext(SEURA_B).firestore(), PELAAJA_UID), upd));   // toisen seuran VP
    await nollaa(PELAAJA_UID); await assertFails(updateDoc(pel(pelaajaContext(SEURA_A, PELAAJA_UID).firestore(), PELAAJA_UID), upd));   // pelaaja itse EI voi kirjoittaa jaksofokus-kenttää (myös dot-pathilla)
    await nollaa(PELAAJA_UID); await assertFails(updateDoc(pel(pelaajaContext(SEURA_A, PELAAJA_A2_UID).firestore(), PELAAJA_UID), upd));   // toinen pelaaja
    // dokumentoitu nykytila (ei muutu tässä PR:ssä): v3.x field-level -haara sallii seuran valmentaja-/johtoroolille KENTÄN jaksofokus kirjoituksen myös muun joukkueen pelaajaan ("talenttirajaus = UI-taso")
    await nollaa(PELAAJA_A2_UID); await assertSucceeds(updateDoc(pel(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), PELAAJA_A2_UID), upd));
    // pelaaja lukee OMAN dokumenttinsa (snapshot tulee sieltä), mutta ei joukkuedokumenttia
    await assertSucceeds(getDoc(pel(pelaajaContext(SEURA_A, PELAAJA_UID).firestore(), PELAAJA_UID)));
    await assertFails(getDoc(doc(pelaajaContext(SEURA_A, PELAAJA_UID).firestore(), 'seurat', SEURA_A, 'joukkueet', JOUKKUE_A1)));
  });
});

describe('v3.37 · joukkueen jakso (joukkueet/{id}): valmentaja vain jaksokentät, johto luo', () => {
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
      await setDoc(doc(db, 'seurat', SEURA_A, 'joukkueet', JOUKKUE_A1), { nimi: 'FCL U12' });
      await setDoc(doc(db, 'seurat', SEURA_A, 'joukkueet', JOUKKUE_A2), { nimi: 'FCL U14' }); });
  });
  const jk = (db, id) => doc(db, 'seurat', SEURA_A, 'joukkueet', id);
  const JF = { konsepti_avain: 'y_h2', konsepti_nimi: 'Syöttö', domeeni: 'teknis_taktinen', alkoi: '2026-10-05T10:00:00.000Z' };
  const lue = async (id) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(jk(c.firestore(), id))).data(); }); return d; };

  it('oman joukkueen valmentaja: jaksofokus + jaksofokus_historia (arrayUnion) onnistuvat samassa updatessa; nimi säilyy', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(jk(db, JOUKKUE_A1), { jaksofokus: JF, jaksofokus_historia: FS_MOD.arrayUnion({ konsepti_avain: 'y_h1', sulkutapa: 'korvattu', paattyi: '2026-10-05T10:00:00.000Z' }) }));
    const d = await lue(JOUKKUE_A1); expect(d.jaksofokus.konsepti_avain).toBe('y_h2'); expect(d.jaksofokus_historia.length).toBe(1); expect(d.nimi).toBe('FCL U12');
  });
  it('valmentaja EI kirjoita muita kenttiä (nimi, jaksofokus + nimi), EI muun joukkueen dokkia, EI luo eikä poista joukkuedokumenttia', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(jk(db, JOUKKUE_A1), { nimi: 'Hakkeroitu' }));
    await assertFails(updateDoc(jk(db, JOUKKUE_A1), { jaksofokus: JF, nimi: 'Hakkeroitu' }));
    await assertFails(updateDoc(jk(db, JOUKKUE_A2), { jaksofokus: JF }));                       // muu joukkue
    await assertFails(setDoc(jk(db, 'fcl_uusi'), { jaksofokus: JF }));                          // valmentaja ei luo (puuttuva dokumentti: johto luo)
    await assertFails(deleteDoc(jk(db, JOUKKUE_A1)));
    expect((await lue(JOUKKUE_A1)).nimi).toBe('FCL U12'); expect((await lue(JOUKKUE_A2)).jaksofokus).toBeUndefined();
  });
  it('TALENTTIVALMENTAJA (ei ollut oikeutta ennen v3.37:ää) VAIN jaksokentät: jaksofokus + historia kaikkiin joukkueisiin onnistuu, mutta nimi / koko dokumentin muutos / luonti / poisto hylätään', async () => {
    const db = talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore();
    await assertSucceeds(updateDoc(jk(db, JOUKKUE_A1), { jaksofokus: JF, jaksofokus_historia: FS_MOD.arrayUnion({ konsepti_avain: 'y_h1', sulkutapa: 'korvattu' }) }));
    await assertSucceeds(updateDoc(jk(db, JOUKKUE_A2), { jaksofokus: JF }));
    for (const id of [JOUKKUE_A1, JOUKKUE_A2]) { await assertFails(updateDoc(jk(db, id), { nimi: 'Hakkeroitu' })); await assertFails(updateDoc(jk(db, id), { jaksofokus: JF, nimi: 'Hakkeroitu' })); await assertFails(setDoc(jk(db, id), { nimi: 'Korvattu' })); await assertFails(deleteDoc(jk(db, id))); }
    await assertFails(setDoc(jk(db, 'fcl_uusi'), { jaksofokus: JF }));
    expect((await lue(JOUKKUE_A1)).nimi).toBe('FCL U12'); expect((await lue(JOUKKUE_A2)).nimi).toBe('FCL U14');
  });
  it('J2: Masterin joukkuejakso-payload (tmJoukkuejaksoKirjoitus: jaksofokus.osa_alueet + katselmusikkuna + historia) menee läpi oman joukkueen valmentajalta, VP:ltä ja talenttivalmentajalta — EI Rules-muutosta', async () => {
    const JJ = createRequire(import.meta.url)('../../lib/tm_joukkuejakso.js');
    const jf = (nimi) => ({ konsepti_avain: 'teema_45_1', konsepti_nimi: nimi, domeeni: 'teknis_taktinen', laji: 'joukkue', lahde: 'joukkuejakso', alku: '2026-10-13', kesto_vk: 6, katselmus_alku: '2026-11-24', katselmus_loppu: '2026-12-08', asetti: { rooli: 'valmentaja', pvm: '2026-10-13' },
      osa_alueet: { tekninen_taktinen: { teema_avain: 'teema_45_1', nimi, lahde: 'seura' }, fyysinen: { avain: 'fy_ketteryys', nimi: 'Ketteryys & suunnanmuutos', lahde: 'tm' }, henkinen: { kuvaus: 'Seuraava suoritus virheen jälkeen' }, sosiaalinen: null } });
    // ensimmäinen jakso (ei historiaa) JA vaihto toiseen jaksoon (historiarivi arrayUnionina) — täsmälleen adapterin kirjoittama muoto
    const eka = JJ.tmJoukkuejaksoKirjoitus({ id: JOUKKUE_A1, nimi: 'FCL U12' }, jf('Syöttö'), { arrayUnion: (...r) => FS_MOD.arrayUnion(...r), nytISO: '2026-10-13T08:00:00.000Z' });
    expect(Object.keys(eka.update)).toEqual(['jaksofokus']);
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(jk(db, JOUKKUE_A1), eka.update));
    const toka = JJ.tmJoukkuejaksoKirjoitus({ id: JOUKKUE_A1, jaksofokus: eka.paikallinen.jaksofokus }, Object.assign(jf('Kuljetus'), { konsepti_avain: 'teema_46_1' }), { arrayUnion: (...r) => FS_MOD.arrayUnion(...r), nytISO: '2026-11-24T08:00:00.000Z' });
    expect(Object.keys(toka.update).sort()).toEqual(['jaksofokus', 'jaksofokus_historia']);
    await assertSucceeds(updateDoc(jk(db, JOUKKUE_A1), toka.update));
    const d = await lue(JOUKKUE_A1); expect(d.jaksofokus.osa_alueet.fyysinen.avain).toBe('fy_ketteryys'); expect(d.jaksofokus.katselmus_alku).toBe('2026-11-24'); expect(d.jaksofokus_historia.length).toBe(1); expect(d.nimi).toBe('FCL U12');
    for (const ctx of [vpContext(SEURA_A), talenttivalmentajaContext('talval-fcl-001', SEURA_A)]) await assertSucceeds(updateDoc(jk(ctx.firestore(), JOUKKUE_A2), eka.update));
    await assertFails(updateDoc(jk(db, JOUKKUE_A2), eka.update));                                   // valmentaja EI muun joukkueen jaksoa
    await assertFails(updateDoc(jk(db, 'fcl_ei_ole'), eka.update));                                 // puuttuva dokumentti: update ei luo — adapteri näyttää ohjeen eikä yritä
  });
  it('KOKO dokumentin saavat päivittää vain johto (VP, urheilutoimenjohtaja, seurasihteeri) ja SA', async () => {
    for (const ctx of [vpContext(SEURA_A), sihteeriContext(SEURA_A), saContext(), testEnv.authenticatedContext('utj-1', { rooli: 'urheilutoimenjohtaja', seuraId: SEURA_A })]) await assertSucceeds(updateDoc(jk(ctx.firestore(), JOUKKUE_A1), { nimi: 'FCL U12 (uusi)' }));
    for (const ctx of [valmentajaContext(VALM_A_UID, SEURA_A), talenttivalmentajaContext('talval-fcl-001', SEURA_A)]) await assertFails(updateDoc(jk(ctx.firestore(), JOUKKUE_A1), { nimi: 'X' }));
  });
  it('talenttivalmentaja, VP ja SA: kaikkien joukkueiden jaksokentät; johto (VP, seurasihteeri) luo ja poistaa joukkuedokumentin (ennallaan)', async () => {
    for (const ctx of [talenttivalmentajaContext('talval-fcl-001', SEURA_A), vpContext(SEURA_A), saContext()]) {
      await assertSucceeds(updateDoc(jk(ctx.firestore(), JOUKKUE_A2), { jaksofokus: JF }));
    }
    await assertSucceeds(setDoc(jk(vpContext(SEURA_A).firestore(), 'fcl_u15'), { nimi: 'FCL U15', jaksofokus: JF }));       // puuttuva dokumentti luodaan jaksoa asetettaessa
    await assertSucceeds(setDoc(jk(sihteeriContext(SEURA_A).firestore(), 'fcl_u16'), { nimi: 'FCL U16' }));
    await assertSucceeds(deleteDoc(jk(vpContext(SEURA_A).firestore(), 'fcl_u15')));
  });
  it('fysioterapeutti, fysiikkavalmentaja (ei omaa joukkuetta), testivastaava, pelaaja, huoltaja, toisen seuran käyttäjä ja kirjautumaton EIVÄT kirjoita', async () => {
    for (const ctx of [fysioterapeuttiContext('fysio-1', SEURA_A), fysiikkavalmentajaContext('fysiikka-1', SEURA_A), testivastaavaContext(SEURA_A), pelaajaItseContext(), huoltajaContext(), randomContext(), unauthContext()]) {
      await assertFails(updateDoc(jk(ctx.firestore(), JOUKKUE_A1), { jaksofokus: JF }));
    }
    expect((await lue(JOUKKUE_A1)).jaksofokus).toBeUndefined();
  });
});

describe('v3.37 · kirjaukset/{pvm}.jakso_kuittaus: U12-huoltaja kuittaa omaan kenttäänsä, päivän kirjaus ei riko', () => {
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
      const kir = (pid) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid, 'kirjaukset', '2026-10-05');
      await setDoc(kir(PELAAJA_UID), { tehty: true, tyyppi: 'D', lahde: 'pelaaja', xp: 20, luotu: new Date() });
      await setDoc(kir(PELAAJA_A2_UID), { tehty: true, tyyppi: 'D', lahde: 'pelaaja', luotu: new Date() }); });
  });
  const kir = (db, pid = PELAAJA_UID) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid, 'kirjaukset', '2026-10-05');
  const KUIT = (lahde) => ({ jakso_kuittaus: { kuitattu: true, lahde, aika: '2026-10-05T17:00:00.000Z' } });
  const lue = async (pid) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(kir(c.firestore(), pid))).data(); }); return d; };

  it('U12-huoltaja (lapsi s. 2014): update VAIN jakso_kuittaus (lahde "vanhempi") → onnistuu; tehty/tyyppi/lahde/xp säilyvät (päivän kirjaus ei riko)', async () => {
    await assertSucceeds(updateDoc(kir(huoltajaContext().firestore()), KUIT('vanhempi')));
    const d = await lue(PELAAJA_UID); expect(d).toMatchObject({ tehty: true, tyyppi: 'D', lahde: 'pelaaja', xp: 20 }); expect(d.jakso_kuittaus).toMatchObject({ kuitattu: true, lahde: 'vanhempi' });
    await assertSucceeds(setDoc(kir(huoltajaContext().firestore()), KUIT('vanhempi'), { merge: true }));   // merge-set sama kenttä
  });
  it('huoltaja EI koske tehty/tyyppi/lahde/xp-kenttiin kuittauksen mukana, eikä väärällä map-lahteella tai ei-mapilla', async () => {
    const db = huoltajaContext().firestore();
    await assertFails(updateDoc(kir(db), Object.assign({ tehty: false }, KUIT('vanhempi'))));
    // HUOM (olemassa oleva v3.3-polku, ei muutu): huoltaja saa kirjata U12-lapselle kun KOKO dokin lahde=='vanhempi' (kirjaus huoltajan nimissä). Uusi jakso_kuittaus-polku EI vaadi eikä salli lahteen ylikirjoitusta.
    await assertFails(updateDoc(kir(db), Object.assign({ xp: 999 }, KUIT('vanhempi'))));
    await assertFails(updateDoc(kir(db), KUIT('pelaaja'))); await assertFails(updateDoc(kir(db), { jakso_kuittaus: true })); await assertFails(updateDoc(kir(db), { jakso_kuittaus: { kuitattu: true } }));
    await assertFails(updateDoc(kir(db), { tehty: false }));
    expect((await lue(PELAAJA_UID)).jakso_kuittaus).toBeUndefined();
  });
  it('U13+-lapsen huoltaja (s. 2012), toisen lapsen huoltaja ja vieras EIVÄT kuittaa; pelaaja itse kuittaa nykyisillä oikeuksilla', async () => {
    const muuHuoltaja = testEnv.authenticatedContext('huolt-muu', { email: 'muu@test.fi', email_verified: true });
    await assertFails(updateDoc(kir(muuHuoltaja.firestore(), PELAAJA_A2_UID), KUIT('vanhempi')));   // 2012 → yli U12
    await assertFails(updateDoc(kir(muuHuoltaja.firestore(), PELAAJA_UID), KUIT('vanhempi')));      // väärä lapsi
    await assertFails(updateDoc(kir(randomContext().firestore()), KUIT('vanhempi')));
    await assertSucceeds(updateDoc(kir(pelaajaItseContext().firestore()), KUIT('pelaaja')));
    expect((await lue(PELAAJA_UID)).jakso_kuittaus.lahde).toBe('pelaaja');
  });
  it('vanha polku ennallaan: U12-huoltaja luo uuden päivän kirjauksen lahde "vanhempi" + luotu (onU12Huoltaja); ilman lahdetta hylätään', async () => {
    const uusi = (pvm) => doc(huoltajaContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'kirjaukset', pvm);
    await assertSucceeds(setDoc(uusi('2026-10-06'), Object.assign({ tehty: true, tyyppi: 'D', lahde: 'vanhempi', luotu: new Date() }, KUIT('vanhempi'))));
    await assertFails(setDoc(uusi('2026-10-07'), { tehty: true, tyyppi: 'D', lahde: 'pelaaja', luotu: new Date() }));
  });
});

/* ══ Rules v3.38 · vastuuhenkilö per pelaaja (Tero 5.10.2026) — KPV:n VP-tunnus × KPV U13 -testipelaaja ══
   vastuuhenkilo {uid, rooli, asetettu_pvm}: asettajat SA/VP/UTJ/talenttivalmentaja/joukkueen valmentaja; ei rajaa oikeuksia. */
describe('v3.38 · vastuuhenkilo', () => {
  const KPV = 'kpv', TOPIAS = 'm93GBdOaGCUuenMiCL0I';
  const ctx = (uid, rooli) => testEnv.authenticatedContext(uid, { rooli, seuraId: KPV });
  const VPK = () => ctx('vp-kpv-001', 'vp'), UTJ = () => ctx('utj-kpv-001', 'urheilutoimenjohtaja'), TALVAL = () => ctx('talval-kpv-001', 'talenttivalmentaja');
  const VALM13 = () => ctx('valm-kpv-u13', 'valmentaja'), VALM15 = () => ctx('valm-kpv-u15', 'valmentaja'), FYSIIKKA = () => ctx('fysiikka-kpv-001', 'fysiikkavalmentaja');
  const FYSIO = () => ctx('fysio-kpv-001', 'fysioterapeutti'), SIHTEERI = () => ctx('sihteeri-kpv-001', 'seurasihteeri');
  const VAARA_SEURA_VP = () => testEnv.authenticatedContext('vp-sjk-001', { rooli: 'vp', seuraId: 'sjk' });
  const VH = (o) => Object.assign({ uid: 'valm-kpv-u13', rooli: 'valmentaja', asetettu_pvm: '2026-10-05' }, o);
  beforeEach(async () => {
    await seedAdminDoc();
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
      await setDoc(doc(db, 'seurat', KPV), { nimi: 'KPV', aktiivinen: true, vp_uid: 'vp-kpv-001' });
      await setDoc(doc(db, 'seurat', KPV, 'pelaajat', TOPIAS), { etunimi: 'Topias', sukunimi: 'K.', syntymaVuosi: 2013, joukkue: 'KPV U13', joukkueet: ['kpv_u13'], sukupuoli: 'M', huoltajaEmail: 'huoltaja@test.fi' });
      for (const [uid, rooli, jk] of [['valm-kpv-u13', 'valmentaja', ['kpv_u13']], ['valm-kpv-u15', 'valmentaja', ['kpv_u15']], ['talval-kpv-001', 'talenttivalmentaja', []], ['utj-kpv-001', 'urheilutoimenjohtaja', []],
        ['fysiikka-kpv-001', 'fysiikkavalmentaja', ['kpv_u13']], ['fysio-kpv-001', 'fysioterapeutti', ['kpv_u13']], ['sihteeri-kpv-001', 'seurasihteeri', []]]) await setDoc(doc(db, 'seurat', KPV, 'kayttajat', uid), { rooli, seuraId: KPV, joukkueet: jk, aktiivinen: true }); });
  });
  const pel = (c) => doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS);
  // v3.79 (2e): vastuuhenkilo on A-kenttä → kirjoitetaan VAIN sisainen/tiedot:iin (sisainenVastuuKelpaa: sama asettaja- ja muototarkistus)
  const sis = (c) => doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS, 'sisainen', 'tiedot');
  const lue = async () => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS, 'sisainen', 'tiedot'))).data(); }); return d; };
  const luePel = async () => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS))).data(); }); return d; };
  beforeEach(async () => { await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS, 'sisainen', 'tiedot'), { seuraId: KPV, paivitetty: '2026-10-01T10:00:00.000Z' }); }); });

  it('ASETTAJAT: VP (KPV:n VP-tunnus, ei kayttajat-dokkia), UTJ, talenttivalmentaja, KPV U13 -valmentaja ja SA asettavat vastuuhenkilön KPV U13 -testipelaajalle (sisainen/tiedot); pelaajadokumenttiin ✗ kaikilta (v3.79)', async () => {
    for (const c of [VPK(), UTJ(), TALVAL(), VALM13(), saContext()]) {
      await assertSucceeds(updateDoc(sis(c), { vastuuhenkilo: VH() }));
      const d = await lue(); expect(d.vastuuhenkilo).toEqual(VH()); expect(d.seuraId).toBe(KPV);   // muu data säilyy
      await assertFails(updateDoc(pel(c), { vastuuhenkilo: VH() }));
    }
    expect((await luePel()).vastuuhenkilo).toBeUndefined();
  });
  it('EI-ASETTAJAT: toisen joukkueen (U15) valmentaja HYLÄTÄÄN; fysiikkavalmentaja, fysioterapeutti, seurasihteeri, pelaaja itse, huoltaja, toisen seuran VP, vieras, kirjautumaton hylätään', async () => {
    for (const c of [VALM15(), FYSIIKKA(), FYSIO(), SIHTEERI(), pelaajaContext(KPV, TOPIAS), huoltajaContext(), VAARA_SEURA_VP(), randomContext(), unauthContext()]) await assertFails(updateDoc(sis(c), { vastuuhenkilo: VH() }));
    expect((await lue()).vastuuhenkilo).toBeUndefined();
  });
  it('MUOTO: ylimääräinen avain, puuttuva avain, väärä rooli (UTJ/fysiikka/pelaaja), ei-map, tyhjä/liian pitkä uid, väärä päivämäärän pituus, uid joka ei ole seuran käyttäjä → hylätään', async () => {
    const huono = [VH({ ylim: 'x' }), { uid: 'valm-kpv-u13', rooli: 'valmentaja' }, { uid: 'valm-kpv-u13', asetettu_pvm: '2026-10-05' }, VH({ rooli: 'urheilutoimenjohtaja' }), VH({ rooli: 'fysiikkavalmentaja' }), VH({ rooli: 'pelaaja' }), VH({ rooli: 'VP' }),
      'valm-kpv-u13', ['valm-kpv-u13'], null, 5, true, VH({ uid: '' }), VH({ uid: 'x'.repeat(129) }), VH({ uid: 5 }), VH({ asetettu_pvm: '5.10.2026' }), VH({ asetettu_pvm: '2026-10-5' }), VH({ asetettu_pvm: 20261005 }),
      VH({ uid: 'tuntematon-uid' }), VH({ uid: 'vieraan-seuran-vp' })];
    for (const v of huono) await assertFails(updateDoc(sis(VPK()), { vastuuhenkilo: v }));
    await assertFails(updateDoc(sis(VPK()), { 'vastuuhenkilo.uid': 'valm-kpv-u13' }));   // pistepolku kenttään jota ei vielä ole
    expect((await lue()).vastuuhenkilo).toBeUndefined();
  });
  it('uid-tarkistus: seuran kayttajat-dokumentti TAI seura.vp_uid (VP ilman dokkia kelpaa vastuuhenkilöksi, rooli vp); talenttivalmentaja- ja apuvalmentaja-rooli kelpaavat', async () => {
    await assertSucceeds(updateDoc(sis(TALVAL()), { vastuuhenkilo: VH({ uid: 'vp-kpv-001', rooli: 'vp' }) }));            // vp_uid, ei dokkia
    await assertSucceeds(updateDoc(sis(VPK()), { vastuuhenkilo: VH({ uid: 'talval-kpv-001', rooli: 'talenttivalmentaja' }) }));
    await assertSucceeds(updateDoc(sis(VALM13()), { vastuuhenkilo: VH({ rooli: 'apuvalmentaja' }) }));                    // apuvalmentaja = valmentaja-tilin rooli
    expect((await lue()).vastuuhenkilo.rooli).toBe('apuvalmentaja');
  });
  it('POISTO (kenttä pois) sallittu asettajille, hylätty muille; poisto ei vaadi muotoa', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await updateDoc(doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS, 'sisainen', 'tiedot'), { vastuuhenkilo: VH() }); });
    for (const c of [VALM15(), FYSIIKKA(), SIHTEERI(), pelaajaContext(KPV, TOPIAS), huoltajaContext()]) await assertFails(updateDoc(sis(c), { vastuuhenkilo: FS_MOD.deleteField() }));
    expect((await lue()).vastuuhenkilo).toEqual(VH());
    await assertSucceeds(updateDoc(sis(VALM13()), { vastuuhenkilo: FS_MOD.deleteField() })); expect((await lue()).vastuuhenkilo).toBeUndefined();
  });
  it('EI RAJAA OIKEUKSIA: vastuuhenkilöksi nimetty ei saa lisäoikeuksia (U15-valmentaja vastuuhenkilönä ei kirjoita U13-pelaajaan), eikä muut menetä: VP ja talenttivalmentaja kirjoittavat kaikkeen kuten ennen', async () => {
    await assertSucceeds(updateDoc(sis(VPK()), { vastuuhenkilo: VH({ uid: 'valm-kpv-u15' }) }));    // U15-valmentaja nimetään vastuuhenkilöksi
    // HUOM: jaksofokus-kenttä (B-osat) on seurataso-sallittu kaikille valmentajille jo v3.x (Vaihe 4a, joukkuerajaus vain UI:ssa; backlog) — ei vastuuhenkilön asia. Joukkuerajatut kentät:
    await assertFails(updateDoc(sis(VALM15()), { review_viimeisin_pvm: '2026-10-05' }));      // ei oikeuksia vaikka vastuuhenkilö (v3.79: A-kenttä sisainen/tiedot:ssa)
    await assertFails(updateDoc(pel(VALM15()), { hh_pvm: '2026-10-05', hh_viimeisin: { lin30m: 4.6 } }));
    for (const c of [VPK(), TALVAL(), VALM13()]) await assertSucceeds(updateDoc(pel(c), { jaksofokus: { konsepti_avain: 'y_h3', alkoi: '2026-10-06T10:00:00.000Z' } }));
    for (const c of [VPK(), TALVAL(), VALM13()]) await assertSucceeds(updateDoc(sis(c), { review_viimeisin_pvm: '2026-10-05' }));
    await assertSucceeds(updateDoc(sis(VPK()), { vastuuhenkilo: VH({ uid: 'valm-kpv-u13' }) }));   // vaihto toiseen
  });
  it('REGRESSIO: muut kentät ennallaan — valmentaja päivittää pikakenttiä ilman vastuuhenkilö-kenttää (ei vaadi asettajaa/muotoa); fysiikkavalmentaja ei saa vastuuhenkilöä mutta muu käytös ennallaan', async () => {
    await assertSucceeds(updateDoc(pel(VALM13()), { hh_pvm: '2026-10-05', hh_viimeisin: { lin30m: 4.6 } }));
    await assertSucceeds(updateDoc(sis(VALM13()), { review_viimeisin_pvm: '2026-10-05' }));   // sisainen ilman vastuuhenkilöä: ei asettaja-/muototarkistusta
    await assertFails(updateDoc(sis(VALM13()), { review_viimeisin_pvm: '2026-10-06', vastuuhenkilo: VH({ ylim: 1 }) }));   // yhdessä: muoto hylkää koko päivityksen
    await assertFails(updateDoc(sis(FYSIIKKA()), { review_viimeisin_pvm: '2026-10-06', vastuuhenkilo: VH() }));
    expect((await luePel()).hh_pvm).toBe('2026-10-05');
    expect((await lue()).review_viimeisin_pvm).toBe('2026-10-05');
  });
});

/* ══ VP-periaate (5.10.2026) · KPV:n VP-tunnus × KPV U13 -testipelaaja: katselmus, havainto, testitulos ══
   Todistaa Rules-tasolla: VP voi samat kirjoitukset kuin valmentaja (ja ohittaa joukkuerajauksen) — myös ilman kayttajat-dokumenttia ja kun dokissa on MUU joukkue. */
describe('VP-periaate · KPV:n VP kirjaa KPV U13 -testipelaajalle', () => {
  const KPV = 'kpv', TOPIAS = 'm93GBdOaGCUuenMiCL0I', VP_UID = 'vp-kpv-001', VALM_UID = 'valm-kpv-u15';
  const vpKpv = () => testEnv.authenticatedContext(VP_UID, { rooli: 'vp', seuraId: KPV });
  const valmKpv = () => testEnv.authenticatedContext(VALM_UID, { rooli: 'valmentaja', seuraId: KPV });
  beforeEach(async () => {
    await seedAdminDoc();
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
      await setDoc(doc(db, 'seurat', KPV), { nimi: 'KPV', aktiivinen: true });
      await setDoc(doc(db, 'seurat', KPV, 'pelaajat', TOPIAS), { etunimi: 'Topias', sukunimi: 'K.', syntymaVuosi: 2013, joukkue: 'KPV U13', joukkueet: ['kpv_u13'], sukupuoli: 'M' });
      // valmentaja on KPV U15:ssä (ei U13:ssa); VP:llä on kayttajat-dokki MUUSTA joukkueesta (UI-1-tilanne) tai ei dokkia lainkaan
      await setDoc(doc(db, 'seurat', KPV, 'kayttajat', VALM_UID), { rooli: 'valmentaja', seuraId: KPV, joukkueet: ['kpv_u15'], aktiivinen: true }); });
  });
  const pel = (db) => doc(db, 'seurat', KPV, 'pelaajat', TOPIAS);
  const sisK = (db) => doc(db, 'seurat', KPV, 'pelaajat', TOPIAS, 'sisainen', 'tiedot');
  const lue = async (...p) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), ...p))).data(); }); return d; };
  const nyt = () => new Date();

  it('KATSELMUS: reviewit/{pvm} + review_viimeisin_pvm/-tyyppi samassa batchissa; VP ilman kayttajat-dokkia JA VP jonka dokissa on muu joukkue; valmentaja (U15) EI', async () => {
    const kirjaa = (ctx, pvm) => { const db = ctx.firestore(), b = FS_MOD.writeBatch(db); b.set(doc(db, 'seurat', KPV, 'pelaajat', TOPIAS, 'reviewit', pvm), { tyyppi: 'kehityskeskustelu', pvm, tekija_uid: VP_UID, tekija_rooli: 'vp', idp_paivitetty: true }, { merge: true });
      b.set(sisK(db), { seuraId: KPV, review_viimeisin_pvm: pvm, review_viimeisin_tyyppi: 'kehityskeskustelu' }, { merge: true }); return b.commit(); };   // v3.79: A-pikakentät sisainen/tiedot:iin
    await assertSucceeds(kirjaa(vpKpv(), '2026-10-05'));                                                    // ei kayttajat-dokkia
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', KPV, 'kayttajat', VP_UID), { rooli: 'vp', seuraId: KPV, joukkueet: ['kpv_u15'], joukkue: 'KPV U15', aktiivinen: true }); });
    await assertSucceeds(kirjaa(vpKpv(), '2026-10-06'));                                                    // dokissa MUU joukkue
    expect((await lue('seurat', KPV, 'pelaajat', TOPIAS, 'sisainen', 'tiedot')).review_viimeisin_pvm).toBe('2026-10-06');
    await assertFails(kirjaa(valmKpv(), '2026-10-07'));                                                     // U15-valmentaja ei U13-pelaajaan
    await assertFails(setDoc(pel(vpKpv().firestore()), { review_viimeisin_pvm: '2026-10-08' }, { merge: true }));   // v3.79: pelaajadokumenttiin ✗
  });
  it('HAVAINTO: ADAR-batch (havainto + havainto_viimeisin_pvm) VP:ltä onnistuu U13-pelaajalle; U15-valmentajalta hylätään', async () => {
    const kirjaa = (ctx, id) => { const db = ctx.firestore(), b = FS_MOD.writeBatch(db); b.set(doc(db, 'seurat', KPV, 'pelaajat', TOPIAS, 'havainnot', id), { tyyppi: 'adar_pikakortti', tila: 'valmis', pisteet: { A: 2 }, pvm: '2026-10-05', luotu: nyt() });
      b.set(sisK(db), { seuraId: KPV, havainto_viimeisin_pvm: '2026-10-05' }, { merge: true }); return b.commit(); };   // v3.79
    await assertSucceeds(kirjaa(vpKpv(), 'h-vp')); expect((await lue('seurat', KPV, 'pelaajat', TOPIAS, 'sisainen', 'tiedot')).havainto_viimeisin_pvm).toBe('2026-10-05');
    await assertFails(setDoc(pel(vpKpv().firestore()), { havainto_viimeisin_pvm: '2026-10-05' }, { merge: true }));   // v3.79: pelaajadokumenttiin ✗
    await assertFails(kirjaa(valmKpv(), 'h-valm')); expect(await lue('seurat', KPV, 'pelaajat', TOPIAS, 'havainnot', 'h-valm')).toBeUndefined();
  });
  it('TESTITULOS: testitulos + hh-pikakentät samassa batchissa VP:ltä onnistuu; U15-valmentajalta hylätään (koko batch)', async () => {
    const kirjaa = (ctx, id) => { const db = ctx.firestore(), b = FS_MOD.writeBatch(db); b.set(doc(db, 'seurat', KPV, 'pelaajat', TOPIAS, 'testitulokset', id), { testit: { lin30m: 4.6 }, testauspvm: '2026-10-05' }, { merge: true });
      b.update(pel(db), { hh_viimeisin: { lin30m: 4.6 }, hh_pvm: '2026-10-05' }); return b.commit(); };
    await assertSucceeds(kirjaa(vpKpv(), '2026-10-05_vapaa')); expect((await lue('seurat', KPV, 'pelaajat', TOPIAS)).hh_pvm).toBe('2026-10-05');
    await assertFails(kirjaa(valmKpv(), '2026-10-06_vapaa')); expect(await lue('seurat', KPV, 'pelaajat', TOPIAS, 'testitulokset', '2026-10-06_vapaa')).toBeUndefined();
  });
  it('JOUKKUEEN JAKSO (v3.37): VP päivittää KPV U13 -joukkueen jaksofokuksen ja luo puuttuvan joukkuedokumentin; valmentaja ei luo', async () => {
    const jk = (ctx, id) => doc(ctx.firestore(), 'seurat', KPV, 'joukkueet', id);
    await assertSucceeds(setDoc(jk(vpKpv(), 'kpv_u13'), { nimi: 'KPV U13', jaksofokus: { konsepti_avain: 'y_h2', alkoi: '2026-10-05T10:00:00.000Z' } }));   // luonti (johto)
    await assertSucceeds(updateDoc(jk(vpKpv(), 'kpv_u13'), { jaksofokus: { konsepti_avain: 'y_h3', alkoi: '2026-10-06T10:00:00.000Z' }, jaksofokus_historia: FS_MOD.arrayUnion({ konsepti_avain: 'y_h2', sulkutapa: 'korvattu' }) }));
    await assertFails(setDoc(jk(valmKpv(), 'kpv_u99'), { nimi: 'X' }));
  });
});

/* ══ Rules v3.39 · viestit.nakyvyys (D-2 + R6.4:n pohja, Tero 6.10.2026) — KPV:n VP-tunnus × KPV U13 -testipelaaja ══
   'henkilokunta' (oletus) | 'pelaaja' (pelaaja + huoltaja + henkilökunta) | 'huoltaja' (huoltaja + henkilökunta, pelaaja EI). Sama sanasto kuin havainnot.nakyvyys. */
describe('v3.39 · viestit.nakyvyys', () => {
  const KPV = 'kpv', TOPIAS = 'm93GBdOaGCUuenMiCL0I', MUU = 'muu-pelaaja-id';
  const ctx = (uid, rooli) => testEnv.authenticatedContext(uid, { rooli, seuraId: KPV });
  const VPK = () => ctx('vp-kpv-001', 'vp'), UTJ = () => ctx('utj-kpv-001', 'urheilutoimenjohtaja'), VALM13 = () => ctx('valm-kpv-u13', 'valmentaja'), VALM15 = () => ctx('valm-kpv-u15', 'valmentaja');
  const SIHT = () => ctx('sihteeri-kpv-001', 'seurasihteeri');
  const PEL = () => pelaajaContext(KPV, TOPIAS), MUU_PEL = () => pelaajaContext(KPV, MUU), HUOLT = () => huoltajaContext();
  const VAARA_SEURA_VP = () => testEnv.authenticatedContext('vp-sjk-001', { rooli: 'vp', seuraId: 'sjk' });
  const ref = (c, id) => doc(c.firestore(), 'seurat', KPV, 'viestit', id);
  beforeEach(async () => {
    await seedAdminDoc();
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
      await setDoc(doc(db, 'seurat', KPV), { nimi: 'KPV', aktiivinen: true, vp_uid: 'vp-kpv-001' });
      await setDoc(doc(db, 'seurat', KPV, 'pelaajat', TOPIAS), { etunimi: 'Topias', syntymaVuosi: 2013, joukkue: 'KPV U13', joukkueet: ['kpv_u13'], huoltajaEmail: 'huoltaja@test.fi', suostumusTila: 'annettu' });   // v3.51: huoltajan viestiluku vaatii suostumuksen
      await setDoc(doc(db, 'seurat', KPV, 'pelaajat', MUU), { etunimi: 'Muu', syntymaVuosi: 2013, joukkue: 'KPV U13', joukkueet: ['kpv_u13'], huoltajaEmail: 'toinen@test.fi', suostumusTila: 'annettu' });
      const v = (id, nakyvyys, vast) => setDoc(doc(db, 'seurat', KPV, 'viestit', id), Object.assign({ tyyppi: 'valinta', pelaajaId: TOPIAS, jakso: 'y_h2', osa: null, luettu: false, lahettajaUid: 'jarjestelma', teksti: 'x', aika: new Date() }, vast ? { vastaanottajaUid: vast } : {}, nakyvyys ? { nakyvyys } : {}));
      await v('v_henk', 'henkilokunta', 'vp-kpv-001'); await v('v_henk_utj', 'henkilokunta', 'utj-kpv-001'); await v('v_vanha', null, 'vp-kpv-001');
      await v('v_pel', 'pelaaja', 'valm-kpv-u13'); await v('v_huolt', 'huoltaja', 'valm-kpv-u13'); });
  });

  it('henkilokunta (D-2:n kirjoittama): VP ja UTJ lukevat OMALLE uid:lleen osoitetun; johto (VP/UTJ/seurasihteeri) lukee muutkin kuten ennen v3.39:ää; tavallinen valmentaja ei lue toisen viestiä', async () => {
    await assertSucceeds(getDoc(ref(VPK(), 'v_henk'))); await assertSucceeds(getDoc(ref(UTJ(), 'v_henk_utj')));
    await assertSucceeds(getDoc(ref(UTJ(), 'v_henk'))); await assertSucceeds(getDoc(ref(SIHT(), 'v_henk')));   // onJohtoRooli lukee kaikki seuran viestit (ennallaan, ei v3.39:n muutos)
    await assertFails(getDoc(ref(VALM13(), 'v_henk'))); await assertFails(getDoc(ref(VALM13(), 'v_henk_utj'))); await assertFails(getDoc(ref(VALM15(), 'v_henk')));
    await assertSucceeds(getDoc(ref(saContext(), 'v_henk')));
  });
  it('henkilokunta: pelaaja, huoltaja, toisen seuran VP ja kirjautumaton EIVÄT lue; puuttuva nakyvyys (vanhat viestit) = henkilokunta', async () => {
    for (const c of [PEL(), HUOLT(), VAARA_SEURA_VP(), randomContext(), unauthContext()]) { await assertFails(getDoc(ref(c, 'v_henk'))); await assertFails(getDoc(ref(c, 'v_vanha'))); }
    await assertSucceeds(getDoc(ref(VPK(), 'v_vanha')));   // vanha viesti toimii ennallaan
  });
  it("'pelaaja': pelaaja (oma), huoltaja (lapsen) ja KAIKKI oman seuran henkilökunta lukevat; toisen pelaaja/huoltaja, toisen seuran VP ja vieras eivät", async () => {
    for (const c of [PEL(), HUOLT(), VPK(), UTJ(), VALM13(), VALM15(), saContext()]) await assertSucceeds(getDoc(ref(c, 'v_pel')));
    for (const c of [MUU_PEL(), VAARA_SEURA_VP(), randomContext(), unauthContext()]) await assertFails(getDoc(ref(c, 'v_pel')));
    const toinenHuoltaja = testEnv.authenticatedContext('toinen-huoltaja', { email: 'toinen@test.fi', email_verified: true }); await assertFails(getDoc(ref(toinenHuoltaja, 'v_pel')));
  });
  it("'huoltaja': huoltaja ja henkilökunta lukevat; PELAAJA EI; toisen huoltaja ei", async () => {
    for (const c of [HUOLT(), VPK(), UTJ(), VALM13(), VALM15()]) await assertSucceeds(getDoc(ref(c, 'v_huolt')));
    for (const c of [PEL(), MUU_PEL(), VAARA_SEURA_VP(), randomContext(), unauthContext()]) await assertFails(getDoc(ref(c, 'v_huolt')));
    const toinenHuoltaja = testEnv.authenticatedContext('toinen-huoltaja', { email: 'toinen@test.fi', email_verified: true }); await assertFails(getDoc(ref(toinenHuoltaja, 'v_huolt')));
  });
  const uusi = (lisa) => Object.assign({ tyyppi: 'keskustelu', pelaajaId: TOPIAS, luettu: false, lahettajaUid: 'pel_kpv_' + TOPIAS, teksti: 'Moi valmentaja', nakyvyys: 'pelaaja', aika: new Date() }, lisa || {});
  it("pelaajan LUOMA viesti: nakyvyys pakotettu 'pelaaja', ei video_url, avainjoukko rajattu, lähettäjä = auth.uid, luettu:false, vain OMAAN pelaajaId:hen → muuten hylätään", async () => {
    await assertSucceeds(setDoc(ref(PEL(), 'p_ok'), uusi()));
    await assertFails(setDoc(ref(PEL(), 'p1'), uusi({ nakyvyys: 'huoltaja' }))); await assertFails(setDoc(ref(PEL(), 'p2'), uusi({ nakyvyys: 'henkilokunta' })));
    await assertFails(setDoc(ref(PEL(), 'p3'), uusi({ video_url: 'https://veo.co/x' }))); await assertFails(setDoc(ref(PEL(), 'p4'), uusi({ ylim: 1 })));
    await assertFails(setDoc(ref(PEL(), 'p5'), uusi({ lahettajaUid: 'joku-muu' }))); await assertFails(setDoc(ref(PEL(), 'p6'), uusi({ luettu: true })));
    await assertFails(setDoc(ref(PEL(), 'p7'), uusi({ pelaajaId: MUU }))); await assertFails(setDoc(ref(PEL(), 'p8'), uusi({ teksti: '' }))); await assertFails(setDoc(ref(PEL(), 'p9'), uusi({ teksti: 'x'.repeat(2001) })));
    const { nakyvyys, ...ilman } = uusi(); await assertFails(setDoc(ref(PEL(), 'p10'), ilman));
    await assertFails(setDoc(ref(MUU_PEL(), 'p11'), uusi()));   // toisen pelaajan nimissä
  });
  it("huoltajan LUOMA viesti: nakyvyys 'pelaaja', ei video_url; toisen lapsen nimissä / kirjautumaton hylätään; pelaaja/huoltaja eivät muokkaa eivätkä poista", async () => {
    await assertSucceeds(setDoc(ref(HUOLT(), 'h_ok'), uusi({ lahettajaUid: HUOLTAJA_UID })));
    await assertFails(setDoc(ref(HUOLT(), 'h1'), uusi({ lahettajaUid: HUOLTAJA_UID, video_url: 'https://x' }))); await assertFails(setDoc(ref(HUOLT(), 'h2'), uusi({ lahettajaUid: HUOLTAJA_UID, nakyvyys: 'huoltaja' })));
    await assertFails(setDoc(ref(HUOLT(), 'h3'), uusi({ lahettajaUid: HUOLTAJA_UID, pelaajaId: MUU }))); await assertFails(setDoc(ref(unauthContext(), 'h4'), uusi()));
    await assertFails(updateDoc(ref(PEL(), 'v_pel'), { luettu: true })); await assertFails(updateDoc(ref(HUOLT(), 'v_huolt'), { teksti: 'muokattu' }));
    await assertFails(deleteDoc(ref(PEL(), 'v_pel'))); await assertFails(deleteDoc(ref(HUOLT(), 'v_huolt')));
  });
  it('henkilökunnan luoma viesti: nakyvyys saa olla henkilokunta/pelaaja/huoltaja (+ video_url), muu arvo hylätään; lähettäjä oltava itse; vanha muoto (ilman nakyvyys) toimii', async () => {
    const h = (lisa) => Object.assign({ tyyppi: 'keskustelu', pelaajaId: TOPIAS, luettu: false, lahettajaUid: 'vp-kpv-001', vastaanottajaUid: 'valm-kpv-u13', teksti: 'moi', aika: new Date() }, lisa || {});
    for (const [i, n] of ['henkilokunta', 'pelaaja', 'huoltaja'].entries()) await assertSucceeds(setDoc(ref(VPK(), 'h_' + i), h({ nakyvyys: n, video_url: 'https://veo.co/x' })));
    await assertFails(setDoc(ref(VPK(), 'h_x'), h({ nakyvyys: 'kaikille' }))); await assertFails(setDoc(ref(VPK(), 'h_y'), h({ lahettajaUid: 'joku-muu' })));
    await assertSucceeds(setDoc(ref(VPK(), 'h_vanha'), h()));
  });
  it('KOVENNUS: vastaanottaja-valmentaja EI voi muuttaa nakyvyys henkilokunta→pelaaja/huoltaja, EIKÄ teksti/lahettajaUid/video_url/pelaajaId/vastaanottajaUid/aika; vastaanottaja VOI merkitä luetuksi (myös takaisin lukemattomaksi)', async () => {
    const v = () => ref(VALM13(), 'v_pel');   // vastaanottaja valm-kpv-u13 (nakyvyys 'pelaaja')
    await assertFails(updateDoc(v(), { nakyvyys: 'huoltaja' })); await assertFails(updateDoc(v(), { nakyvyys: 'henkilokunta' }));
    await assertFails(updateDoc(v(), { luettu: true, nakyvyys: 'huoltaja' }));   // luettu + muu kenttä yhdessä hylätään
    await assertFails(updateDoc(v(), { teksti: 'muokattu' })); await assertFails(updateDoc(v(), { lahettajaUid: 'valm-kpv-u13' })); await assertFails(updateDoc(v(), { video_url: 'https://veo.co/x' }));
    await assertFails(updateDoc(v(), { pelaajaId: 'muu-pelaaja-id' })); await assertFails(updateDoc(v(), { vastaanottajaUid: 'valm-kpv-u15' })); await assertFails(updateDoc(v(), { aika: new Date() }));
    await assertFails(updateDoc(v(), { luettu: 'kyllä' }));   // ei-bool
    // VP:n yksityinen henkilokunta-viesti: vastaanottaja-VP ei voi paljastaa sitä pelaajalle/huoltajalle
    await assertFails(updateDoc(ref(VPK(), 'v_henk'), { nakyvyys: 'pelaaja' })); await assertFails(updateDoc(ref(VPK(), 'v_henk'), { nakyvyys: 'huoltaja' }));
    await assertSucceeds(updateDoc(v(), { luettu: true })); await assertSucceeds(updateDoc(v(), { luettu: false })); await assertSucceeds(updateDoc(ref(UTJ(), 'v_henk_utj'), { luettu: true }));
    await assertSucceeds(updateDoc(ref(saContext(), 'v_henk'), { nakyvyys: 'pelaaja' }));   // SA vapaa
    await assertFails(getDoc(ref(PEL(), 'v_henk_utj')));
  });
  it('pelaaja ja huoltaja EIVÄT voi päivittää viestejä lainkaan (myös omaa luontiaan tai lukua) — R6.4 päättää lukukuittauksen', async () => {
    await assertFails(updateDoc(ref(PEL(), 'v_pel'), { luettu: true })); await assertFails(updateDoc(ref(HUOLT(), 'v_pel'), { luettu: true })); await assertFails(updateDoc(ref(HUOLT(), 'v_huolt'), { nakyvyys: 'pelaaja' }));
    await assertSucceeds(setDoc(ref(PEL(), 'p_oma'), uusi())); await assertFails(updateDoc(ref(PEL(), 'p_oma'), { nakyvyys: 'huoltaja' })); await assertFails(updateDoc(ref(PEL(), 'p_oma'), { video_url: 'https://x' })); await assertFails(updateDoc(ref(PEL(), 'p_oma'), { teksti: 'muokattu' }));
  });
  it('regressio: vastaanottaja merkitsee omansa luetuksi (update), muu henkilökunta ei; kirjoitus ilman aika-kenttää hylätään (A5)', async () => {
    await assertSucceeds(updateDoc(ref(VPK(), 'v_henk'), { luettu: true })); await assertFails(updateDoc(ref(UTJ(), 'v_henk'), { luettu: true }));
    await assertFails(setDoc(ref(VPK(), 'ei_aikaa'), { tyyppi: 'x', pelaajaId: TOPIAS, lahettajaUid: 'vp-kpv-001', teksti: 'y' }));
  });
});

/* ══ v3.43 · seurat/{sid}/liput/julkiset (K1 osa 2): pelaajalle luettavat liput — luku oma seura (henkilökunta + pelaaja); kirjoitus v3.78 (D1) alkaen VAIN SA ══ */
describe('v3.43 · liput/julkiset', () => {
  const liput = (db, sid) => doc(db, 'seurat', sid || SEURA_A, 'liput', 'julkiset');
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(liput(c.firestore(), SEURA_A), { kentta: true }); await setDoc(liput(c.firestore(), SEURA_B), { kentta: false }); });
  });
  it('LUKU: oman seuran pelaaja ✓ ja henkilökunta (valmentaja, VP, sihteeri, fysiikka, talenttivalmentaja) ✓, SA ✓ — palauttaa {kentta}', async () => {
    const pel = await assertSucceeds(getDoc(liput(pelaajaContext(SEURA_A, PELAAJA_UID).firestore()))); expect(pel.data()).toEqual({ kentta: true });
    for (const c of [valmentajaContext(VALM_A_UID, SEURA_A), vpContext(SEURA_A), sihteeriContext(SEURA_A), fysiikkavalmentajaContext('fys-a', SEURA_A), talenttivalmentajaContext('talval-a', SEURA_A), saContext()]) await assertSucceeds(getDoc(liput(c.firestore())));
  });
  it('ERISTYS: toisen seuran pelaaja ja henkilökunta (myös VP) eivät lue; kirjautumaton ja anonyymi eivät; huoltaja ei vielä (K5 lisää onLiputLuku:on)', async () => {
    await assertFails(getDoc(liput(pelaajaContext(SEURA_B, 'p-b').firestore()))); await assertFails(getDoc(liput(vpContext(SEURA_B).firestore())));
    await assertFails(getDoc(liput(valmentajaContext(VALM_B_UID, SEURA_B).firestore()))); await assertFails(getDoc(liput(unauthContext().firestore())));
    await assertFails(getDoc(liput(huoltajaContext().firestore()))); await assertFails(getDoc(liput(randomContext().firestore())));
    await assertFails(getDoc(liput(pelaajaContext(SEURA_A, PELAAJA_UID).firestore(), SEURA_B)));   // oma pelaaja ei lue TOISEN seuran lippuja
  });
  it('v3.78 (D1) KIRJOITUS VAIN SA: johto (VP, UTJ, sihteeri) ✗, pelaaja ✗, valmentaja ✗, talenttivalmentaja ✗, fysiikkavalmentaja ✗, huoltaja ✗, toisen seuran VP ✗; poisto vain SA', async () => {
    const utj = () => testEnv.authenticatedContext('utj-a', { rooli: 'urheilutoimenjohtaja', seuraId: SEURA_A });
    await assertSucceeds(setDoc(liput(saContext().firestore()), { kentta: true })); await assertSucceeds(updateDoc(liput(saContext().firestore()), { kentta: false }));
    for (const c of [vpContext(SEURA_A), utj(), sihteeriContext(SEURA_A), pelaajaContext(SEURA_A, PELAAJA_UID), valmentajaContext(VALM_A_UID, SEURA_A), talenttivalmentajaContext('talval-a', SEURA_A), fysiikkavalmentajaContext('fys-a', SEURA_A), huoltajaContext(), vpContext(SEURA_B), unauthContext()]) {
      await assertFails(setDoc(liput(c.firestore()), { kentta: true })); await assertFails(updateDoc(liput(c.firestore()), { kentta: true })); await assertFails(deleteDoc(liput(c.firestore())));
    }
    await assertFails(setDoc(doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'liput', 'uusi'), { kentta: true }));   // uusikaan lippudokumentti ei johdolle
    await assertSucceeds(deleteDoc(liput(saContext().firestore())));
  });
  it('v3.78 (D1) seura-dokin vanha liput-kenttä: johto ✗ (update + create), muut kentät johdolle ennallaan ✓, SA ✓', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', SEURA_A), { nimi: 'FC Lahti', liput: { kentta: false } }); });
    const utj = () => testEnv.authenticatedContext('utj-a', { rooli: 'urheilutoimenjohtaja', seuraId: SEURA_A });
    for (const c of [vpContext(SEURA_A), utj(), sihteeriContext(SEURA_A)]) {
      await assertFails(updateDoc(doc(c.firestore(), 'seurat', SEURA_A), { liput: { kentta: true } })); await assertFails(updateDoc(doc(c.firestore(), 'seurat', SEURA_A), { 'liput.klippi_oma_video': true }));
      await assertSucceeds(updateDoc(doc(c.firestore(), 'seurat', SEURA_A), { nimi: 'FC Lahti' }));
    }
    await assertFails(setDoc(doc(vpContext('seura-uusi-d1').firestore(), 'seurat', 'seura-uusi-d1'), { nimi: 'Uusi', liput: { kentta: true } }));
    await assertSucceeds(setDoc(doc(vpContext('seura-uusi-d1').firestore(), 'seurat', 'seura-uusi-d1'), { nimi: 'Uusi' }));
    await assertSucceeds(updateDoc(doc(saContext().firestore(), 'seurat', SEURA_A), { liput: { kentta: true } }));
  });
  it('seurat/{id}-dokumentti ei avaudu pelaajalle tämän myötä (vanha sääntö ennallaan) — siksi erillinen liput-dokumentti', async () => {
    await assertFails(getDoc(doc(pelaajaContext(SEURA_A, PELAAJA_UID).firestore(), 'seurat', SEURA_A)));
  });
});

/* ══ T1 · harjoitepankin uudet kentät (D29) eivät riko v3.40–42-sääntöjä: tuontiskriptin normalisoitu dokumentti kirjoitetaan VP:llä/SA:lla; pelaaja lukee yhä vain hyväksytty + koti ══ */
describe('T1 · harjoitepankki: uudet kentät (pelikonteksti, alue_m, tasot, vuosikello, kuva_url …) + v3.40–42', () => {
  const HP = createRequire(import.meta.url)('../../lib/tm_harjoitepankki.js');
  const KPV = (lisa) => HP.tmHarjoiteNormalisoi(Object.assign({ id: 'kpvh_t1', nimi: 'Keksitty harjoite', pankki: '5v5 Vuosi 1', teema: 'Kuljettaminen', tyyppi: 'Tekniikka', ika: ['alle 8', '8–9'], jaksot: [{ vuosi: '1', jaksot: [1, 4, 9] }], pelaajat: '6 pelaajaa', kesto: '20 min', kentta: '10 x 20',
    tavoite: 't', kulku: 'k', valmennuspisteet: 'v', vaikeuta: 'vk', tasot: [{ taso: 'Taso 1', ohje: 'o', mittari: '3 × 5' }], tags: ['a'], huom: 'h', lahde: 'Keksitty lähde' }, lisa || {}), 'kpv', { tarkistaja: 'Testaaja', pvm: '2026-10-07' }).data;
  const hp = (db, id) => doc(db, 'seurat', SEURA_A, 'harjoitepankki', id);
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  it('VP ja SA kirjoittavat normalisoidun dokumentin (hyväksytty ja luonnos+kolmas_osapuoli, kuva_url Storage-polku); valmentaja ei; päivitys lisää uudet kentät vanhaan riviin; arkistointi (arkistoitu: true) onnistuu', async () => {
    const vp = vpContext(SEURA_A).firestore(), d = KPV({ kuvat: ['x.jpg'] }); d.kuva_url = 'seurat/fcl/harjoitepankki/kpvh_t1.jpg';
    await assertSucceeds(setDoc(hp(vp, 'kpvh_t1'), d)); await assertSucceeds(setDoc(hp(vp, 'kpvh_t2'), KPV({ id: 'kpvh_t2', huom: 'SoccerTutor-kortti (2020)' })));
    await assertSucceeds(setDoc(hp(saContext().firestore(), 'kpvh_t3'), KPV({ id: 'kpvh_t3' })));
    await assertFails(setDoc(hp(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'kpvh_t4'), KPV({ id: 'kpvh_t4' })));
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(hp(c.firestore(), 'vanha'), { nimi: 'Vanha', tyyppi: 'T', lahde: 'seura', tila: 'hyvaksytty', kaytto: 'koti', versio: 1 }); });
    await assertSucceeds(setDoc(hp(vp, 'vanha'), { pelikonteksti: 'Kuljettaminen', alue_m: { pituus: 20, leveys: 10 }, alue_tyyppi: 'mitta', tasot: [], vuosikello: [{ vuosi: 1, jaksot: [1] }], kuva_url: null, versio: 2 }, { merge: true }));
    await assertSucceeds(setDoc(hp(vp, 'vanha'), { arkistoitu: true }, { merge: true }));
    const luettu = (await getDoc(hp(saContext().firestore(), 'kpvh_t2'))).data(); expect(luettu.tila).toBe('luonnos'); expect(luettu.kolmas_osapuoli).toBe(true);
  });
  it('säännön invariantit pysyvät uusilla kentillä: lahde pitää olla seura, tyyppi T, tila luonnos|hyvaksytty, nimi merkkijono', async () => {
    const vp = vpContext(SEURA_A).firestore();
    await assertFails(setDoc(hp(vp, 'x1'), Object.assign({}, KPV(), { lahde: 'tm' }))); await assertFails(setDoc(hp(vp, 'x2'), Object.assign({}, KPV(), { tyyppi: 'D' }))); await assertFails(setDoc(hp(vp, 'x3'), Object.assign({}, KPV(), { tila: 'arkistoitu' }))); await assertFails(setDoc(hp(vp, 'x4'), Object.assign({}, KPV(), { nimi: '' })));
  });
  it('PELAAJA lukee vain hyväksytyn + koti-käyttöisen: joukkue-rivi (T1:n oletus), luonnos ja tilaton hylätään vaikka uusia kenttiä on; seuran henkilökunta lukee kaikki', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); await setDoc(hp(db, 'p_joukkue'), KPV()); await setDoc(hp(db, 'p_koti'), Object.assign({}, KPV(), { kaytto: 'koti' })); await setDoc(hp(db, 'p_luonnos'), Object.assign({}, KPV(), { kaytto: 'koti', tila: 'luonnos' })); });
    const pel = pelaajaContext(SEURA_A, PELAAJA_UID).firestore();
    await assertSucceeds(getDoc(hp(pel, 'p_koti'))); await assertFails(getDoc(hp(pel, 'p_joukkue'))); await assertFails(getDoc(hp(pel, 'p_luonnos')));
    for (const c of [vpContext(SEURA_A), valmentajaContext(VALM_A_UID, SEURA_A)]) { await assertSucceeds(getDoc(hp(c.firestore(), 'p_joukkue'))); await assertSucceeds(getDoc(hp(c.firestore(), 'p_luonnos'))); }
  });
  it('B3/B4 "+ Lisää video": video_url + paivitetty -osapäivitys seuran harjoitteeseen: VP ✓, SA ✓, valmentaja ✗, talenttivalmentaja ✗, toisen seuran VP ✗ (Rules ennallaan; valmentajalle ei löysennetä)', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', SEURA_A, 'harjoitepankki', 'vh1'), { nimi: 'Seinäsyöttö', tyyppi: 'T', tila: 'hyvaksytty', kaytto: 'joukkue', lahde: 'seura', konsepti: 'y_h1' }); });
    const osa = { video_url: 'https://www.youtube.com/watch?v=abc', paivitetty: '2026-10-14T10:00:00.000Z' };
    await assertSucceeds(updateDoc(hp(vpContext(SEURA_A).firestore(), 'vh1'), osa)); await assertSucceeds(updateDoc(hp(saContext().firestore(), 'vh1'), Object.assign({}, osa, { video_url: 'https://youtu.be/x' })));
    await assertFails(updateDoc(hp(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'vh1'), osa)); await assertFails(updateDoc(hp(talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore(), 'vh1'), osa));
    await assertFails(updateDoc(hp(vpContext(SEURA_B).firestore(), 'vh1'), osa));
    await testEnv.withSecurityRulesDisabled(async (c) => { const d = (await getDoc(hp(c.firestore(), 'vh1'))).data(); expect(d.video_url).toBe('https://youtu.be/x'); expect(d.nimi).toBe('Seinäsyöttö'); });
  });
});

/* ══ Rules v3.40 · Seuran linja (B PR1, Tero 6.10.2026): valmennuslinja/{ikavaiheet,teemat}, harjoitepankki, arviointikehys, ohjelmat — ERISTYS seurojen välillä ══
   Parametrisoitu (seuraA, seuraB) molempiin suuntiin: SJK ↔ Sibbo (sibbovargarna). Seuran sisältö on vain seuran omaa; toinen seura ei lue eikä kirjoita. */
describe.each([['sjk', 'sibbovargarna'], ['sibbovargarna', 'sjk']])('v3.40 · seuran linja: %s ↔ %s', (A, B) => {
  const ctx = (seura, uid, rooli) => testEnv.authenticatedContext(uid + '-' + seura, { rooli, seuraId: seura });
  const VP = (s) => ctx(s, 'vp', 'vp'), UTJ = (s) => ctx(s, 'utj', 'urheilutoimenjohtaja'), VALM = (s) => ctx(s, 'valm', 'valmentaja'), TALVAL = (s) => ctx(s, 'talval', 'talenttivalmentaja');
  const FYS = (s) => ctx(s, 'fys', 'fysiikkavalmentaja'), SIHT = (s) => ctx(s, 'siht', 'seurasihteeri'), PEL = (s) => pelaajaContext(s, 'p1');
  const HUOLT = () => huoltajaContext();
  const POLUT = {
    ikavaiheet: (s) => ['seurat', s, 'valmennuslinja', 'ikavaiheet'], teemat: (s) => ['seurat', s, 'valmennuslinja', 'teemat'],
    harjoitepankki: (s) => ['seurat', s, 'harjoitepankki', 'h1'], arviointikehys: (s) => ['seurat', s, 'arviointikehys', 'seura'], ohjelmat: (s) => ['seurat', s, 'ohjelmat', 'o1'],
  };
  const DATA = {
    ikavaiheet: { rivit: [{ ika_min: 8, ika_max: 9, dimensio: 'D1', sisalto: ['x'], lahde_viite: 'dia 3' }] }, teemat: { jaksot: [{ joukkue: 'P12', alkaa: '2026-11-01', paattyy: '2026-11-30', teema: 'Pallonhallinta', konsepti: 'y_h2' }] },
    harjoitepankki: { nimi: 'Rondo 4v2', tyyppi: 'T', ika_min: 8, ika_max: 10, kehityskohde: 'pallonhallinta', ohje: 'x', kesto_min: 15, lahde: 'seura', tila: 'hyvaksytty', kaytto: 'koti', versio: 1 },
    arviointikehys: { profiilit: [{ avain: 'k1', nimi: 'Keskuspuolustaja', dimensio: 'tekninen', pelipaikka: 'KP', lahde_viite: 'dia 9' }] }, ohjelmat: { nimi: 'Voima 1', tyyppi: 'perusvoima', teema_avain: 'fy_voima', ika_min: 12, ika_max: 14, versio: 1, arkistoitu: false },
  };
  const ref = (c, k, s) => doc(c.firestore(), ...POLUT[k](s));
  beforeEach(async () => {
    await seedAdminDoc();
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); for (const s of [A, B]) for (const k of Object.keys(POLUT)) await setDoc(doc(db, ...POLUT[k](s)), DATA[k]); });
  });
  const KAIKKI = Object.keys(POLUT);

  it('ERISTYS: toisen seuran VP, UTJ, valmentaja, talenttivalmentaja, pelaaja ja vieras eivät LUE yhtäkään polkua', async () => {
    for (const k of KAIKKI) for (const c of [VP(B), UTJ(B), VALM(B), TALVAL(B), SIHT(B), PEL(B), randomContext(), unauthContext()]) await assertFails(getDoc(ref(c, k, A)));
  });
  it('ERISTYS: toisen seuran VP/UTJ/valmentaja/pelaaja eivät KIRJOITA (create/update/delete) yhtään polkua', async () => {
    for (const k of KAIKKI) for (const c of [VP(B), UTJ(B), VALM(B), PEL(B)]) {
      await assertFails(setDoc(ref(c, k, A), DATA[k])); await assertFails(updateDoc(ref(c, k, A), { versio: 9 })); await assertFails(deleteDoc(ref(c, k, A)));
    }
    for (const k of KAIKKI) expect((await (async () => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(ref(c, k, A))).data(); }); return d; })())).toEqual(DATA[k]);   // data koskematon
  });
  it('OMA SEURA — kirjoitus: VP ja UTJ luovat/päivittävät/poistavat; valmentaja, talenttivalmentaja, fysiikkavalmentaja, seurasihteeri, pelaaja, huoltaja eivät (ohjelmat: vain pelaaja/huoltaja kielletty)', async () => {
    for (const k of KAIKKI) {
      for (const c of [VP(A), UTJ(A)]) { await assertSucceeds(setDoc(ref(c, k, A), Object.assign({}, DATA[k], { versio: 2 }))); await assertSucceeds(updateDoc(ref(c, k, A), { versio: 3 })); }
      // ohjelmat (fysiikkaohjelmakirjasto, v3.12): valmentaja/fysio/johto kirjoittavat vanhastaan → vain pelaaja ja huoltaja kielletty
      for (const c of (k === 'ohjelmat' ? [PEL(A), HUOLT()] : [VALM(A), TALVAL(A), FYS(A), SIHT(A), PEL(A), HUOLT()])) { await assertFails(setDoc(ref(c, k, A), DATA[k])); await assertFails(updateDoc(ref(c, k, A), { versio: 9 })); await assertFails(deleteDoc(ref(c, k, A))); }
      if (k === 'ohjelmat') await assertFails(deleteDoc(ref(VP(A), k, A)));   // ohjelmat: poisto vain SA (arkistointi päivityksenä, v3.12)
      else await assertSucceeds(deleteDoc(ref(VP(A), k, A)));
    }
  });
  // ohjelmat: kirjoitus on vanhastaan valmentajille/johdolle (kirjastoa muokkaa myös valmentaja) → tässä vain luku-/eristys-säännöt; yllä oleva kirjoitustesti kattaa VP/UTJ, ei kiellä valmentajaa → erillinen alla
  it('OMA SEURA — luku: henkilökunta lukee kaiken; pelaaja lukee VAIN teemat + harjoitepankin (EI ikavaiheet, arviointikehys, ohjelmat); huoltaja ei lue mitään', async () => {
    for (const k of KAIKKI) for (const c of [VP(A), UTJ(A), VALM(A), TALVAL(A), FYS(A), SIHT(A), saContext()]) await assertSucceeds(getDoc(ref(c, k, A)));
    for (const k of ['teemat', 'harjoitepankki']) await assertSucceeds(getDoc(ref(PEL(A), k, A)));
    for (const k of ['ikavaiheet', 'arviointikehys', 'ohjelmat']) await assertFails(getDoc(ref(PEL(A), k, A)));
    for (const k of KAIKKI) await assertFails(getDoc(ref(HUOLT(), k, A)));
  });
  it('SA lukee ja kirjoittaa kaikkialla', async () => { for (const k of KAIKKI) { await assertSucceeds(getDoc(ref(saContext(), k, A))); await assertSucceeds(setDoc(ref(saContext(), k, B), Object.assign({}, DATA[k], { versio: 5 }))); } });
  it('v3.41 TILA: pelaaja lukee harjoitepankista VAIN hyväksytyn; luonnos/tilaton → hylätään (henkilökunta lukee kaikki); tila pakollinen kirjoituksessa ja vain luonnos|hyvaksytty; toisen seuran pelaaja ei kumpaakaan', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
      await setDoc(doc(db, 'seurat', A, 'harjoitepankki', 'luonnos1'), Object.assign({}, DATA.harjoitepankki, { tila: 'luonnos' }));
      await setDoc(doc(db, 'seurat', A, 'harjoitepankki', 'tilaton'), (({ tila, ...muu }) => muu)(DATA.harjoitepankki)); });
    const r = (c, id) => doc(c.firestore(), 'seurat', A, 'harjoitepankki', id);
    await assertSucceeds(getDoc(r(PEL(A), 'h1'))); await assertFails(getDoc(r(PEL(A), 'luonnos1'))); await assertFails(getDoc(r(PEL(A), 'tilaton')));
    for (const c of [VP(A), UTJ(A), VALM(A), TALVAL(A), saContext()]) { await assertSucceeds(getDoc(r(c, 'luonnos1'))); await assertSucceeds(getDoc(r(c, 'tilaton'))); }
    for (const id of ['h1', 'luonnos1']) await assertFails(getDoc(r(PEL(B), id)));
    for (const tila of ['luonnos', 'hyvaksytty']) await assertSucceeds(setDoc(r(VP(A), 'uusi_' + tila), Object.assign({}, DATA.harjoitepankki, { tila })));
    for (const huono of ['odottaa', '', 5, undefined]) { const d = Object.assign({}, DATA.harjoitepankki, { tila: huono }); if (huono === undefined) delete d.tila; await assertFails(setDoc(r(VP(A), 'huono'), d)); }
    await assertFails(updateDoc(r(VP(A), 'h1'), { tila: 'valmis' }));
  });
  it('v3.42 KAYTTO: pelaaja lukee VAIN tila hyväksytty + kaytto koti; EI joukkue-riviä (hyväksyttyäkään), ei kaytto-kentätöntä; henkilökunta lukee kaikki; KYSELY ilman kaytto-ehtoa hylätään (get-oletus-aukko testattu), tila+kaytto==koti palauttaa vain koti-rivit', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); const base = Object.assign({}, DATA.harjoitepankki);
      await setDoc(doc(db, 'seurat', A, 'harjoitepankki', 'jk_hyv'), Object.assign({}, base, { tila: 'hyvaksytty', kaytto: 'joukkue' }));
      await setDoc(doc(db, 'seurat', A, 'harjoitepankki', 'jk_luonnos'), Object.assign({}, base, { tila: 'luonnos', kaytto: 'joukkue' }));
      await setDoc(doc(db, 'seurat', A, 'harjoitepankki', 'koti_hyv'), Object.assign({}, base, { tila: 'hyvaksytty', kaytto: 'koti' }));
      await setDoc(doc(db, 'seurat', A, 'harjoitepankki', 'koti_luonnos'), Object.assign({}, base, { tila: 'luonnos', kaytto: 'koti' }));
      const { kaytto, ...ilmanKayttoa } = base; await setDoc(doc(db, 'seurat', A, 'harjoitepankki', 'ei_kayttoa'), Object.assign({}, ilmanKayttoa, { tila: 'hyvaksytty' })); });
    const r = (c, id) => doc(c.firestore(), 'seurat', A, 'harjoitepankki', id);
    for (const id of ['jk_hyv', 'jk_luonnos', 'koti_luonnos', 'ei_kayttoa']) await assertFails(getDoc(r(PEL(A), id)));
    await assertSucceeds(getDoc(r(PEL(A), 'koti_hyv'))); await assertSucceeds(getDoc(r(PEL(A), 'h1')));   // h1 = hyväksytty + koti (DATA)
    for (const c of [VP(A), UTJ(A), VALM(A), TALVAL(A), saContext()]) for (const id of ['jk_hyv', 'jk_luonnos', 'koti_hyv', 'koti_luonnos', 'ei_kayttoa']) await assertSucceeds(getDoc(r(c, id)));
    for (const id of ['jk_hyv', 'koti_hyv']) await assertFails(getDoc(r(PEL(B), id)));   // toisen seuran pelaaja ei kumpaakaan
    const kol = (c) => collection(c.firestore(), 'seurat', A, 'harjoitepankki');
    await assertFails(getDocs(query(kol(PEL(A)), where('tila', '==', 'hyvaksytty'))));                       // vain tila → hylätään (ei vuoda joukkue-riviä)
    await assertFails(getDocs(kol(PEL(A))));                                                                  // rajaamaton lista hylätään
    await assertFails(getDocs(query(kol(PEL(A)), where('kaytto', '==', 'koti'))));                            // vain kaytto → hylätään (tila puuttuu)
    const ok = await assertSucceeds(getDocs(query(kol(PEL(A)), where('tila', '==', 'hyvaksytty'), where('kaytto', '==', 'koti')))); expect(ok.docs.map((d) => d.id).sort()).toEqual(['h1', 'koti_hyv']);
    await assertFails(getDocs(query(kol(PEL(A)), where('tila', '==', 'hyvaksytty'), where('kaytto', '==', 'joukkue'))));   // joukkue-kysely pelaajalta hylätään
  });
  it('harjoitepankki muoto: lahde pakko "seura" (ei "tm"), tyyppi "T", nimi merkkijono → muuten hylätään; ohjelmat-kirjoitus ennallaan (valmentaja kirjoittaa, kuten ennen v3.40:tä)', async () => {
    const h = (lisa) => Object.assign({}, DATA.harjoitepankki, lisa);
    await assertSucceeds(setDoc(doc(VP(A).firestore(), 'seurat', A, 'harjoitepankki', 'uusi1'), h()));
    for (const huono of [{ lahde: 'tm' }, { lahde: undefined }, { tyyppi: 'S' }, { tyyppi: undefined }, { nimi: '' }, { nimi: 5 }, { nimi: undefined }]) {
      const d = h(huono); Object.keys(d).forEach((k) => d[k] === undefined && delete d[k]); await assertFails(setDoc(doc(VP(A).firestore(), 'seurat', A, 'harjoitepankki', 'huono'), d));
    }
    await assertFails(updateDoc(ref(VP(A), 'harjoitepankki', A), { lahde: 'tm' }));
    await assertSucceeds(setDoc(doc(VALM(A).firestore(), 'seurat', A, 'ohjelmat', 'o2'), DATA.ohjelmat));   // ohjelmakirjasto: valmentaja kirjoittaa edelleen
  });
});

/* ══ D-3 · jakson aloitus Masterissa (VP / joukkueen valmentaja) — YKSI update {jaksofokus (tukiosa), jaksofokus_historia, ydinvahvuus, vastuuhenkilo} KPV U13 -testipelaajalle (Rules ennallaan) ══ */
describe('D-3 · jakson aloituksen yhdistelmäkirjoitus (KPV U13)', () => {
  const KPV = 'kpv', TOPIAS = 'm93GBdOaGCUuenMiCL0I';
  const ctx = (uid, rooli) => testEnv.authenticatedContext(uid, { rooli, seuraId: KPV });
  const pel = (c) => doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS);
  beforeEach(async () => {
    await seedAdminDoc();
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
      await setDoc(doc(db, 'seurat', KPV), { nimi: 'KPV', aktiivinen: true, vp_uid: 'vp-kpv-001' });
      await setDoc(doc(db, 'seurat', KPV, 'pelaajat', TOPIAS), { etunimi: 'Topias', syntymaVuosi: 2013, joukkue: 'KPV U13', joukkueet: ['kpv_u13'], huoltajaEmail: 'huoltaja@test.fi', ydinvahvuus_valinta: { vaihtoehto: 'saattaen vaihtaminen' }, jaksofokus: { konsepti_avain: 'y_h2', alkoi: '2026-10-05T10:00:00.000Z', tila: 'valittavana' } });
      for (const [uid, rooli, jk] of [['valm-kpv-u13', 'valmentaja', ['kpv_u13']], ['valm-kpv-u15', 'valmentaja', ['kpv_u15']], ['fysiikka-kpv-001', 'fysiikkavalmentaja', ['kpv_u13']]]) await setDoc(doc(db, 'seurat', KPV, 'kayttajat', uid), { rooli, seuraId: KPV, joukkueet: jk, aktiivinen: true }); });
  });
  const PAKETTI = (vh) => Object.assign({ jaksofokus: { konsepti_avain: 'y_h2', konsepti_nimi: 'Saattaen vaihtaminen', alkoi: '2026-10-05T10:00:00.000Z', kesto_vk: 6, lahde: 'valmentaja', tukiosa: { alue: 'kestävyys', perustelu: 'Jaksaminen tukee pelin lukemista', harjoitteet: [] } },
    ydinvahvuus: { kuvaus: 'Näkee pelin hyvin', havaittu_pvm: '2026-10-07', rooli: 'valmentaja' }, jaksofokus_historia: FS_MOD.arrayUnion({ konsepti_avain: 'y_h9', sulkutapa: 'korvattu' }) }, vh ? { vastuuhenkilo: vh } : {});
  const VH = { uid: 'valm-kpv-u13', rooli: 'valmentaja', asetettu_pvm: '2026-10-07' };
  // v3.79 (2e): vastuuhenkilo on A-kenttä → paketti = YKSI batch: pelaajadokumentti (jakso + ydinvahvuus + historia) + sisainen/tiedot (vastuuhenkilo). Kaikki tai ei mitään.
  const sisT = (c) => doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS, 'sisainen', 'tiedot');
  const PAKETTI_BATCH = (cf, vh) => { const c = cf(), b = FS_MOD.writeBatch(c.firestore()); b.update(pel(c), PAKETTI()); if (vh) b.set(sisT(c), { seuraId: KPV, vastuuhenkilo: vh }, { merge: true }); return b.commit(); };
  it.each([['VP', () => ctx('vp-kpv-001', 'vp')], ['KPV U13 -valmentaja', () => ctx('valm-kpv-u13', 'valmentaja')]])('%s kirjoittaa koko paketin (myös vastuuhenkilön) yhdellä updatella', async (nimi, c) => {
    await assertFails(updateDoc(pel(c()), PAKETTI(VH)));   // v3.79: vastuuhenkilo pelaajadokumenttiin ✗
    await assertSucceeds(PAKETTI_BATCH(c, VH));
    let s2; await testEnv.withSecurityRulesDisabled(async (x) => { s2 = (await getDoc(doc(x.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS, 'sisainen', 'tiedot'))).data(); });
    expect(s2.vastuuhenkilo).toEqual(VH);
  });
  // Jokainen kieltäytyvä toimija omalla tuoreella tilalla (peräkkäiset onnistuneet kirjoitukset tekisivät "samat arvot" → ei muutosta → läpi). Vastuuhenkilön asettajat rajaavat: U15-valmentaja ja fysiikkavalmentaja eivät aseta.
  it.each([['toisen joukkueen (U15) valmentaja', () => ctx('valm-kpv-u15', 'valmentaja')], ['fysiikkavalmentaja', () => ctx('fysiikka-kpv-001', 'fysiikkavalmentaja')], ['pelaaja itse', () => pelaajaContext(KPV, TOPIAS)], ['huoltaja', () => huoltajaContext()]])('%s EI saa kirjoittaa pakettia vastuuhenkilön kanssa', async (nimi, c) => { await assertFails(PAKETTI_BATCH(c, VH)); });
  it('toisen joukkueen (U15) valmentaja EI saa kirjoittaa jaksoa+ydinvahvuutta Topiakselle edes ilman vastuuhenkilöä (tuore tila) — joukkuerajaus on Rules-tasolla; VP ja oman joukkueen valmentaja saavat', async () => { await assertFails(updateDoc(pel(ctx('valm-kpv-u15', 'valmentaja')), PAKETTI())); await assertSucceeds(updateDoc(pel(ctx('valm-kpv-u13', 'valmentaja')), PAKETTI())); });
  it('paketti ilman vastuuhenkilöä onnistuu; virheellinen vastuuhenkilö (vieras uid) kaataa KOKO päivityksen (atomisuus — jakso ei jää puoliksi kirjoitetuksi)', async () => {
    await assertSucceeds(updateDoc(pel(ctx('valm-kpv-u13', 'valmentaja')), PAKETTI()));
    await testEnv.withSecurityRulesDisabled(async (c) => { await updateDoc(doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS), { 'jaksofokus.tukiosa.alue': 'nopeus' }); });   // erotetaan epäkelvon batchin vaikutus
    await assertFails(PAKETTI_BATCH(() => ctx('valm-kpv-u13', 'valmentaja'), { uid: 'tuntematon', rooli: 'valmentaja', asetettu_pvm: '2026-10-07' }));
    let d, s2; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS))).data(); s2 = (await getDoc(doc(c.firestore(), 'seurat', KPV, 'pelaajat', TOPIAS, 'sisainen', 'tiedot'))).data(); });
    expect(s2).toBeUndefined(); expect(d.vastuuhenkilo).toBeUndefined(); expect(d.jaksofokus.tukiosa.alue).toBe('nopeus');   // epäkelpo batch ei muuttanut mitään (jakso ei jäänyt puoliksi kirjoitetuksi)   // ensimmäinen (validi) kirjoitus on voimassa, epäkelpo ei muuttanut mitään
  });
});

/* ══ v3.44 · seurat/{sid}/pelaajat/{pid}/viikkokatsaukset/{pvm} (K4): luku SA + oman seuran henkilökunta + pelaaja itse; create vain pelaaja itse; ei update/delete ══ */
describe('v3.44 · viikkokatsaukset', () => {
  const vk = (db, pid, sid, pvm) => doc(db, 'seurat', sid || SEURA_A, 'pelaajat', pid || PELAAJA_UID, 'viikkokatsaukset', pvm || '2026-10-04');
  const hyva = (yli) => Object.assign({ vk: 2, jakso_alkoi: '2026-09-28', vastaukset: [{ osa: 'A', teksti: 'Laukaus vauhdista', arvo: 'usein' }, { osa: 'B', teksti: 'Heikompi jalka', arvo: 'ei_viela' }], lause: 'Hienoa menoa', luotu: serverTimestamp() }, yli || {});
  const omaDb = () => pelaajaContext(SEURA_A, PELAAJA_UID).firestore();
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  it('CREATE: pelaaja kirjoittaa OMAN katsauksensa ✓ (lause valinnainen); toisen pelaajan ✗ (sama seura), toisen seuran pelaaja ✗', async () => {
    await assertSucceeds(setDoc(vk(omaDb()), hyva()));
    const ilman = hyva(); delete ilman.lause; await assertSucceeds(setDoc(vk(omaDb(), PELAAJA_UID, SEURA_A, '2026-10-11'), ilman));
    await assertFails(setDoc(vk(omaDb(), PELAAJA_A2_UID), hyva()));
    await assertFails(setDoc(vk(pelaajaContext(SEURA_B, 'p-b').firestore(), PELAAJA_UID), hyva()));
  });
  it('CREATE: henkilökunta (valmentaja, VP, SA, toisen seuran) ja huoltaja ja kirjautumaton EIVÄT kirjoita', async () => {
    for (const c of [valmentajaContext(VALM_A_UID, SEURA_A), vpContext(SEURA_A), saContext(), valmentajaContext(VALM_B_UID, SEURA_B), vpContext(SEURA_B), huoltajaContext(), unauthContext()]) await assertFails(setDoc(vk(c.firestore()), hyva()));
  });
  it('KIELLETYT: ylimääräinen kenttä (tyyppi/tehty/lahde/paivitetty) ✗, vastauksessa ylimääräinen kenttä ✗, väärä arvo ✗, 4 vastausta ✗, tyhjä vastaukset ✗, lause 141 ✗ (140 ✓), luotu ≠ request.time ✗, puuttuva kenttä ✗, väärä päivä-id ✗', async () => {
    for (const k of ['tyyppi', 'tehty', 'lahde', 'paivitetty', 'pvm']) await assertFails(setDoc(vk(omaDb()), hyva({ [k]: k === 'tehty' ? true : 'x' })));
    await assertFails(setDoc(vk(omaDb()), hyva({ vastaukset: [{ osa: 'A', teksti: 't', arvo: 'usein', pisteet: 5 }] })));
    await assertFails(setDoc(vk(omaDb()), hyva({ vastaukset: [{ osa: 'A', teksti: 't', arvo: 'erinomainen' }] })));
    await assertFails(setDoc(vk(omaDb()), hyva({ vastaukset: [{ osa: 'A', teksti: 't', arvo: 4 }] })));
    const v = (o) => ({ osa: o, teksti: 't', arvo: 'joskus' });
    await assertFails(setDoc(vk(omaDb()), hyva({ vastaukset: [v('A'), v('B'), v('C'), v('D')] })));
    await assertFails(setDoc(vk(omaDb()), hyva({ vastaukset: [] })));
    await assertFails(setDoc(vk(omaDb()), hyva({ lause: 'x'.repeat(141) })));
    await assertSucceeds(setDoc(vk(omaDb()), hyva({ lause: 'x'.repeat(140) })));
    await assertFails(setDoc(vk(omaDb(), PELAAJA_UID, SEURA_A, '2026-10-11'), hyva({ luotu: new Date('2026-10-04') })));
    for (const k of ['vk', 'jakso_alkoi', 'vastaukset', 'luotu']) { const x = hyva(); delete x[k]; await assertFails(setDoc(vk(omaDb(), PELAAJA_UID, SEURA_A, '2026-10-18'), x)); }
    await assertFails(setDoc(vk(omaDb(), PELAAJA_UID, SEURA_A, 'huomenna'), hyva()));
    await assertFails(setDoc(vk(omaDb(), PELAAJA_UID, SEURA_A, '2026-10-25'), hyva({ vk: '2' })));
  });
  it('UPDATE / DELETE: ei koskaan (pelaaja itse, SA, johto) — kaksoispainallus (toinen set samalle päivälle) hylätään', async () => {
    await assertSucceeds(setDoc(vk(omaDb()), hyva()));
    await assertFails(setDoc(vk(omaDb()), hyva({ lause: 'Korjaus' })));
    await assertFails(updateDoc(vk(omaDb()), { lause: 'Korjaus' }));
    await assertFails(deleteDoc(vk(omaDb())));
    await assertFails(updateDoc(vk(saContext().firestore()), { lause: 'x' })); await assertFails(deleteDoc(vk(vpContext(SEURA_A).firestore())));
  });
  it('LUKU: pelaaja itse ✓, oman seuran henkilökunta ✓ (valmentaja, VP), SA ✓; toinen pelaaja ✗, toisen seuran henkilökunta ✗, huoltaja ✗, kirjautumaton ✗; kysely where jakso_alkoi == … onnistuu henkilökunnalle', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(vk(c.firestore()), { vk: 2, jakso_alkoi: '2026-09-28', vastaukset: [{ osa: 'A', teksti: 't', arvo: 'usein' }], luotu: new Date('2026-10-04') }); });
    for (const c of [pelaajaContext(SEURA_A, PELAAJA_UID), valmentajaContext(VALM_A_UID, SEURA_A), vpContext(SEURA_A), saContext()]) await assertSucceeds(getDoc(vk(c.firestore())));
    for (const c of [pelaajaContext(SEURA_A, PELAAJA_A2_UID), pelaajaContext(SEURA_B, PELAAJA_UID), valmentajaContext(VALM_B_UID, SEURA_B), vpContext(SEURA_B), huoltajaContext(), unauthContext()]) await assertFails(getDoc(vk(c.firestore())));
    const q = (c) => getDocs(query(collection(c.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'viikkokatsaukset'), where('jakso_alkoi', '==', '2026-09-28')));
    const r = await assertSucceeds(q(vpContext(SEURA_A))); expect(r.size).toBe(1);
    await assertFails(q(valmentajaContext(VALM_B_UID, SEURA_B)));
  });
});

/* ══ K3 — pelaaja valitsee seuraavan reitin (docs/CODE_BRIEF_K3_REITIN_VALINTA.md): EI Rules-muutosta — v3.37 riittää. Tarjous = valmentajan kirjoitus jaksofokus-kenttään; valinta = pelaajan ydinvahvuus_valinta. ══ */
describe('K3 · tarjous (valmentaja) ja valinta (pelaaja) — Rules v3.37 riittää sellaisenaan', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const pel = (db, pid = PELAAJA_UID) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid);
  const lue = async (...polku) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), ...polku))).data(); }); return d; };
  const TARJOUS = { tila: 'valittavana', vaihtoehdot: [{ konsepti_avain: 'y_h1', nimi: 'Haltuunotto', perustelu: 'Pidät pallon lähellä.', vahvistettu: true }, { konsepti_avain: 'seura_kierto_2', nimi: 'Kierto', perustelu: 'Käännyt nopeasti.', vahvistettu: true }] };
  const SULKU = { konsepti_avain: 'y_h2', konsepti_nimi: 'Kuljettaminen', alkoi: '2026-10-01T10:00:00.000Z', paattyi: '2026-11-01T10:00:00.000Z', sulkutapa: 'suljettu' };

  it('oman joukkueen valmentaja kirjoittaa tarjouksen SAMASSA updatessa kuin sulun (jaksofokus + historia) ja poistaa vanhan ydinvahvuus_valinnan; muu data säilyy', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await updateDoc(pel(c.firestore()), { ydinvahvuus_valinta: { vaihtoehto: 'vanha', valittu_pvm: '2026-09-01' }, jaksofokus: { konsepti_avain: 'y_h2' } }); });
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(pel(db), { jaksofokus: TARJOUS, jaksofokus_historia: [SULKU], ydinvahvuus_valinta: deleteField() }));
    const d = await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID);
    expect(d.jaksofokus).toEqual(TARJOUS); expect(d.ydinvahvuus_valinta).toBeUndefined(); expect(d.etunimi).toBe('Testi');
  });
  it('toisen seuran henkilökunta ja huoltaja eivät kirjoita tarjousta (jaksofokus-kenttä on seuran sisäinen: oman seuran muun joukkueen valmentaja sallitaan nykyisen kenttätason haaran mukaan, kuten V1/K1)', async () => {
    await assertFails(updateDoc(pel(valmentajaContext(VALM_B_UID, SEURA_B).firestore()), { jaksofokus: TARJOUS }));
    await assertFails(updateDoc(pel(huoltajaContext().firestore()), { jaksofokus: TARJOUS }));
    expect((await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID)).jaksofokus).toBeUndefined();
  });
  it('tarjouksen jälkeen: pelaaja kirjoittaa vain ydinvahvuus_valinta (konsepti_avain tai oma teksti ≤ 60) ✓; jaksofokus-kenttää ei (✗) — jakso ei ala ennen valmentajan vahvistusta', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await updateDoc(pel(c.firestore()), { jaksofokus: TARJOUS }); });
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(updateDoc(pel(db), { ydinvahvuus_valinta: { vaihtoehto: 'y_h1', valittu_pvm: '2026-11-17' } }));
    await assertSucceeds(updateDoc(pel(db), { ydinvahvuus_valinta: { vaihtoehto: 'Haluan harjoitella vasenta jalkaa', valittu_pvm: '2026-11-17' } }));   // oma ehdotus
    await assertFails(updateDoc(pel(db), { jaksofokus: { konsepti_avain: 'y_h1', konsepti_nimi: 'Haltuunotto', alkoi: '2026-11-17T10:00:00.000Z' } }));
    await assertFails(updateDoc(pel(db), { 'jaksofokus.tila': deleteField() }));
    await assertFails(updateDoc(pel(db), { ydinvahvuus_valinta: { vaihtoehto: 'y_h1', valittu_pvm: '2026-11-17' }, 'jaksofokus.vaihtoehdot': [] }));
    expect((await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID)).jaksofokus).toEqual(TARJOUS);
  });
  it('valmentaja vahvistaa: jaksofokus korvautuu aktiivisella jaksolla (tila poistuu) — pelaajan valinta ei estä', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await updateDoc(pel(c.firestore()), { jaksofokus: TARJOUS, ydinvahvuus_valinta: { vaihtoehto: 'y_h1', valittu_pvm: '2026-11-17' } }); });
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(pel(db), { jaksofokus: { konsepti_avain: 'y_h1', konsepti_nimi: 'Haltuunotto', alkoi: '2026-11-18T10:00:00.000Z', kesto_vk: 4 } }));
    expect((await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID)).jaksofokus.tila).toBeUndefined();
  });
});

/* ══ v3.45 · pelaajadokumentin ennatys_nahty (ennätysjuhlan nähty-merkki): PIN-pelaaja kirjoittaa VAIN tämän kentän (map, ≤ 200 avainta) ══ */
describe('v3.45 · ennatys_nahty: pelaaja päivittää vain nähty-merkin; ei muita kenttiä', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const pel = (db, pid = PELAAJA_UID) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid);
  const lue = async (...polku) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), ...polku))).data(); }); return d; };
  const NAHTY = { 'lin30m@keinonurmi_3g': '2026-10-03', cmj: '2026-09-01' };

  it('PIN-pelaaja kirjoittaa OMAAN dokkiinsa VAIN ennatys_nahty (map): koko map, yksittäinen avain FieldPath:illa (avain voi sisältää @), set+merge → onnistuu; muu data säilyy', async () => {
    const db = pelaajaItseContext().firestore();
    await assertSucceeds(updateDoc(pel(db), { ennatys_nahty: NAHTY }));
    await assertSucceeds(updateDoc(pel(db), new FS_MOD.FieldPath('ennatys_nahty', 'lin30m@tekonurmi'), '2026-10-05'));
    await assertSucceeds(setDoc(pel(db), { ennatys_nahty: { cmj: '2026-10-06' } }, { merge: true }));
    const d = await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID);
    expect(d.ennatys_nahty).toEqual({ 'lin30m@keinonurmi_3g': '2026-10-03', cmj: '2026-10-06', 'lin30m@tekonurmi': '2026-10-05' }); expect(d.etunimi).toBe('Testi');
  });
  it('pelaaja EI kirjoita muita kenttiä nähty-merkin kanssa: ennatykset (väärennetty ennätys), jaksofokus, xp, tukitarve ✗; pelkkä ennatykset ✗', async () => {
    const db = pelaajaItseContext().firestore();
    await assertFails(updateDoc(pel(db), { ennatys_nahty: NAHTY, ennatykset: { lin30m: { paras: 1.0, pvm: '2026-10-05' } } }));
    await assertFails(updateDoc(pel(db), { ennatykset: { lin30m: { paras: 1.0, pvm: '2026-10-05' } } }));
    await assertFails(updateDoc(pel(db), { ennatys_nahty: NAHTY, jaksofokus: { konsepti_avain: 'y_h1' } }));
    await assertFails(updateDoc(pel(db), { ennatys_nahty: NAHTY, xp: 99 }));
    await assertFails(updateDoc(pel(db), { ennatys_nahty: NAHTY, tukitarve: { alue: 'voima' } }));
    expect((await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID)).ennatys_nahty).toBeUndefined();
  });
  it('ennatys_nahty pitää olla map: merkkijono / lista / null / luku hylätään; 200 avainta ✓, 201 ✗', async () => {
    const db = pelaajaItseContext().firestore();
    for (const v of ['2026-10-03', ['cmj'], null, 5, true]) await assertFails(updateDoc(pel(db), { ennatys_nahty: v }));
    const map = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['k' + i, '2026-10-03']));
    await assertSucceeds(updateDoc(pel(db), { ennatys_nahty: map(200) })); await assertFails(updateDoc(pel(db), { ennatys_nahty: map(201) }));
  });
  it('toisen pelaajan istunto, huoltaja, vieras ja kirjautumaton eivät kirjoita; toisen seuran valmentaja ei (valmentajan oma kirjoitus on eri polku)', async () => {
    await assertFails(updateDoc(pel(pelaajaContext(SEURA_A, PELAAJA_A2_UID).firestore()), { ennatys_nahty: NAHTY }));
    for (const ctx of [huoltajaContext(), randomContext(), unauthContext()]) await assertFails(updateDoc(pel(ctx.firestore()), { ennatys_nahty: NAHTY }));
    await assertFails(updateDoc(pel(valmentajaContext(VALM_B_UID, SEURA_B).firestore()), { ennatys_nahty: NAHTY }));
    expect((await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID)).ennatys_nahty).toBeUndefined();
  });
});

/* ══ v3.46 · V4b-2: kevyt katselmus (reviewit/{pvm}.kevyt) + joukkueet/{jid}.valmentajaprofiili ══ */
describe('v3.46 · reviewit.kevyt: valmentaja kirjoittaa sanoina (enum); pelaaja ei lue; kevyt + täysi katselmus samassa dokumentissa', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const rev = (db, pvm = '2026-11-10') => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', pvm);
  const KEVYT = { nakyi: 'ohjatusti', treeni: 'usein', mukana: 'jonkin_verran' };
  const lue = async (...polku) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), ...polku))).data(); }); return d; };

  it('oman seuran valmentaja ja VP kirjoittavat kevyt-kentän (set+merge: vain kevyt + kevyt_tallennettu); olemassa oleva täysi katselmus säilyy ja sen tyyppi EI muutu', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(rev(c.firestore()), { tyyppi: 'kehityskeskustelu', pvm: '2026-11-10', tekija_rooli: 'vp', arvio: { arvo: 3 } }); });
    await assertSucceeds(setDoc(rev(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), { kevyt: KEVYT, kevyt_tallennettu: '2026-11-10T10:00:00.000Z' }, { merge: true }));
    const d = await lue('seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', '2026-11-10'); expect(d.kevyt).toEqual(KEVYT); expect(d.tyyppi).toBe('kehityskeskustelu'); expect(d.arvio).toEqual({ arvo: 3 });
    await assertSucceeds(setDoc(rev(vpContext(SEURA_A).firestore(), '2026-11-17'), { kevyt: { nakyi: 'ei_viela', treeni: 'harvoin', mukana: 'vahan' } }, { merge: true }));
  });
  it('KEVYT-ENUM: väärä arvo / numero / puuttuva avain / ylimääräinen avain / ei-map hylätään; kevyt_tallennettu pitää olla merkkijono', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    for (const k of [{ ...KEVYT, nakyi: 'hyvin' }, { ...KEVYT, treeni: 3 }, { nakyi: 'ohjatusti', treeni: 'usein' }, { ...KEVYT, ylimaarainen: 'x' }, 'ohjatusti', null, ['a'], { ...KEVYT, mukana: 2 }, { ...KEVYT, nakyi: 0 }]) await assertFails(setDoc(rev(db), { kevyt: k }, { merge: true }));
    await assertFails(setDoc(rev(db), { kevyt: KEVYT, kevyt_tallennettu: 12345 }, { merge: true }));
    await assertSucceeds(setDoc(rev(db), { kevyt: KEVYT }, { merge: true }));
  });
  it('muut reviewit-kirjoitukset ennallaan (MDT-katselmus ilman kevyt-kenttää ✓); pelaaja ei lue eikä kirjoita; toisen seuran valmentaja ei kirjoita; huoltaja ei lue', async () => {
    await assertSucceeds(setDoc(rev(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), '2026-11-11'), { tyyppi: 'mdr', pvm: '2026-11-11', paatos: 'ok' }, { merge: true }));
    const pel = pelaajaItseContext().firestore(); await assertFails(getDoc(rev(pel))); await assertFails(setDoc(rev(pel), { kevyt: KEVYT }, { merge: true }));
    await assertFails(setDoc(rev(valmentajaContext(VALM_B_UID, SEURA_B).firestore()), { kevyt: KEVYT }, { merge: true })); await assertFails(getDoc(rev(huoltajaContext().firestore())));
  });
});
/* ══ Palaute-näkyvyys 0b (19.10.2026) — EI Rules-muutosta: sisäinen katselmuslause reviewit/{pvm}.lause_sisainen (pelaaja/huoltaja eivät lue) ja pikakortin pelaajakopio havainnot (nakyvyys 'pelaaja', vain teksti) ══ */
describe('0b · sisäinen katselmuslause: reviewit/{pvm}.lause_sisainen — valmentaja ja VP kirjoittavat, pelaaja ja huoltaja EIVÄT lue; pelaajan luettavassa historiarivissä ei lausetta ei vaadita Rulesilta', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const rev = (db, pvm = '2026-11-10') => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', pvm);
  const LS = { teksti: 'Hyvä jakso, jatka näin.', lahde: 'valmentaja', uid: VALM_A_UID, tallennettu: '2026-11-10T10:00:00.000Z' };
  it('oman seuran valmentaja ja VP kirjoittavat lause_sisainen (set+merge, kevyt mukana); toisen seuran valmentaja ei; pelaaja ja huoltaja eivät kirjoita eivätkä LUE', async () => {
    await assertSucceeds(setDoc(rev(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), { kevyt: { nakyi: 'ohjatusti', treeni: 'usein', mukana: 'hyvin' }, kevyt_tallennettu: '2026-11-10T10:00:00.000Z', lause_sisainen: LS }, { merge: true }));
    await assertSucceeds(setDoc(rev(vpContext(SEURA_A).firestore(), '2026-11-17'), { lause_sisainen: { ...LS, lahde: 'vp' } }, { merge: true }));
    await assertSucceeds(getDoc(rev(valmentajaContext(VALM_A_UID, SEURA_A).firestore())));
    await assertFails(getDoc(rev(pelaajaItseContext().firestore()))); await assertFails(getDoc(rev(huoltajaContext().firestore())));
    await assertFails(setDoc(rev(pelaajaItseContext().firestore(), '2026-11-18'), { lause_sisainen: LS }, { merge: true }));
    await assertFails(setDoc(rev(valmentajaContext(VALM_B_UID, SEURA_B).firestore(), '2026-11-19'), { lause_sisainen: LS }, { merge: true }));
  });
});
describe('0b-jatko · Historian lataus: reviewit-kokoelman LISTAUS (getDocs) onnistuu henkilökunnalle, ei pelaajalle eikä huoltajalle', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', '2026-11-10'), { lause_sisainen: { teksti: 'Sisäinen', lahde: 'valmentaja', uid: 'u', tallennettu: '2026-11-10T10:00:00.000Z' } }); }); });
  const kok = (db) => collection(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit');
  it('valmentaja ja VP listaavat; pelaaja, huoltaja ja toisen seuran valmentaja eivät', async () => {
    const r = await assertSucceeds(getDocs(kok(valmentajaContext(VALM_A_UID, SEURA_A).firestore()))); expect(r.docs.map((d) => d.data().lause_sisainen.teksti)).toEqual(['Sisäinen']);
    await assertSucceeds(getDocs(kok(vpContext(SEURA_A).firestore())));
    await assertFails(getDocs(kok(pelaajaItseContext().firestore()))); await assertFails(getDocs(kok(huoltajaContext().firestore()))); await assertFails(getDocs(kok(valmentajaContext(VALM_B_UID, SEURA_B).firestore())));
  });
});
describe('0b · pikakortin pelaajakopio: havainnot (tyyppi havainto_pelaajalle, nakyvyys pelaaja, vain teksti) — pelaaja ja huoltaja lukevat; sisäinen dokumentti (nakyvyys valmentajat, pisteet) ei ole heidän luettavissaan', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const hav = (db, id) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'havainnot', id);
  it('valmentaja luo molemmat samassa batchissa; pelaaja/huoltaja lukevat vain kopion, eivät sisäistä', async () => {
    const vdb = valmentajaContext(VALM_A_UID, SEURA_A).firestore(), luotu = new Date();
    const b = FS_MOD.writeBatch(vdb);
    b.set(hav(vdb, 'sis1'), { tyyppi: 'adar_pikakortti', pisteet: { A: 2 }, havaitut: ['A:Katsoo ylös'], narratiivi: 'Hyvä!', nakyvyys: 'valmentajat', nayta_pelaajalle: true, pelaajan_havainto_id: 'kop1', tila: 'valmis', tekija_uid: VALM_A_UID, tekija_nimi: 'Vesa Valmentaja', luotu });
    b.set(hav(vdb, 'kop1'), { tyyppi: 'havainto_pelaajalle', teksti: 'Hyvä!', nakyvyys: 'pelaaja', tila: 'valmis', pelaaja_lukenut: false, valmentajaUid: VALM_A_UID, luotu });
    await assertSucceeds(b.commit());
    for (const ctx of [pelaajaItseContext(), huoltajaContext()]) { await assertSucceeds(getDoc(hav(ctx.firestore(), 'kop1'))); await assertFails(getDoc(hav(ctx.firestore(), 'sis1'))); }
    await assertSucceeds(updateDoc(hav(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'kop1'), { tila: 'peruttu', peruttu_uid: VALM_A_UID }));   // tekijä (valmentajaUid) voi perua kopion (Kumoa)
  });
});
describe('v3.56 · joukkueet.tyyppi (S2, D70): vain SA/johto asettaa (kilpa|harraste); valmentaja ei; puuttuva sallittu', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', SEURA_A, 'joukkueet', JOUKKUE_A1), { nimi: 'FCL U12' }); }); });
  const jd = (db) => doc(db, 'seurat', SEURA_A, 'joukkueet', JOUKKUE_A1);
  const lueT = async () => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(jd(c.firestore()))).data(); }); return d; };
  it('VP, sihteeri ja SA kirjoittavat tyypin ("kilpa"/"harraste") ✓ (update ja create); väärä arvo ✗; tyyppi + profiili yhdessä ✓', async () => {
    await assertSucceeds(updateDoc(jd(vpContext(SEURA_A).firestore()), { tyyppi: 'harraste' })); await assertSucceeds(updateDoc(jd(sihteeriContext(SEURA_A).firestore()), { tyyppi: 'kilpa' })); await assertSucceeds(updateDoc(jd(saContext().firestore()), { tyyppi: 'harraste' }));
    for (const v of ['muu', 'Kilpa', '', 1, null, ['kilpa']]) await assertFails(updateDoc(jd(vpContext(SEURA_A).firestore()), { tyyppi: v }));
    await assertSucceeds(updateDoc(jd(vpContext(SEURA_A).firestore()), { tyyppi: 'kilpa', valmentajaprofiili: 'oto' }));
    await assertFails(updateDoc(jd(vpContext(SEURA_A).firestore()), { tyyppi: 'harraste', valmentajaprofiili: 'x' }));
    await assertSucceeds(setDoc(doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'joukkueet', 'uusi_u13'), { nimi: 'Uusi', tyyppi: 'harraste' })); await assertSucceeds(setDoc(doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'joukkueet', 'ilman_tyyppia'), { nimi: 'Ilman' }));
    await assertFails(setDoc(doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'joukkueet', 'uusi_u14'), { nimi: 'Uusi', tyyppi: 'x' }));
    expect((await lueT()).tyyppi).toBe('kilpa');
  });
  it('VALMENTAJA, talenttivalmentaja, toisen seuran VP ja pelaaja eivät kirjoita tyyppiä; jaksokentät kirjoittuvat edelleen (J2 ennallaan)', async () => {
    const valm = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(jd(valm), { tyyppi: 'harraste' })); await assertFails(updateDoc(jd(valm), { jaksofokus: { alku: '2026-11-10' }, tyyppi: 'harraste' }));
    await assertFails(updateDoc(jd(talenttivalmentajaContext('talval-001', SEURA_A).firestore()), { tyyppi: 'harraste' })); await assertFails(updateDoc(jd(vpContext(SEURA_B).firestore()), { tyyppi: 'harraste' })); await assertFails(updateDoc(jd(pelaajaItseContext().firestore()), { tyyppi: 'harraste' }));
    await assertSucceeds(updateDoc(jd(valm), { jaksofokus: { alku: '2026-11-10', kesto_vk: 6 } }));
    expect((await lueT()).tyyppi).toBeUndefined();
  });
});

describe('v3.46 · joukkueet.valmentajaprofiili: vain SA/johto asettaa (ammatti|oto); valmentaja ei', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', SEURA_A, 'joukkueet', JOUKKUE_A1), { nimi: 'FCL U12' }); }); });
  const jd = (db) => doc(db, 'seurat', SEURA_A, 'joukkueet', JOUKKUE_A1);
  it('VP, sihteeri ja SA kirjoittavat profiilin ("ammatti"/"oto") ✓ (update ja create); väärä arvo ✗', async () => {
    await assertSucceeds(updateDoc(jd(vpContext(SEURA_A).firestore()), { valmentajaprofiili: 'ammatti' })); await assertSucceeds(updateDoc(jd(sihteeriContext(SEURA_A).firestore()), { valmentajaprofiili: 'oto' })); await assertSucceeds(updateDoc(jd(saContext().firestore()), { valmentajaprofiili: 'ammatti' }));
    for (const v of ['muu', 'Oto', '', 1, null, ['oto']]) await assertFails(updateDoc(jd(vpContext(SEURA_A).firestore()), { valmentajaprofiili: v }));
    await assertSucceeds(setDoc(doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'joukkueet', 'uusi_u13'), { nimi: 'Uusi', valmentajaprofiili: 'oto' })); await assertFails(setDoc(doc(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'joukkueet', 'uusi_u14'), { nimi: 'Uusi', valmentajaprofiili: 'x' }));
    expect((await lue2()).valmentajaprofiili).toBe('ammatti');
  });
  const lue2 = async () => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(jd(c.firestore()))).data(); }); return d; };
  it('VALMENTAJA ei kirjoita profiilia: oman joukkueen valmentaja ✗ (myös yhdessä jaksokentän kanssa), talenttivalmentaja ✗, toisen seuran VP ✗, pelaaja ✗; jaksokentät kirjoittuvat edelleen (J2 ennallaan)', async () => {
    const valm = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(jd(valm), { valmentajaprofiili: 'oto' })); await assertFails(updateDoc(jd(valm), { jaksofokus: { alku: '2026-11-10' }, valmentajaprofiili: 'ammatti' }));
    await assertFails(updateDoc(jd(talenttivalmentajaContext('talval-001', SEURA_A).firestore()), { valmentajaprofiili: 'oto' })); await assertFails(updateDoc(jd(vpContext(SEURA_B).firestore()), { valmentajaprofiili: 'oto' })); await assertFails(updateDoc(jd(pelaajaItseContext().firestore()), { valmentajaprofiili: 'oto' }));
    await assertSucceeds(updateDoc(jd(valm), { jaksofokus: { alku: '2026-11-10', kesto_vk: 6 } }));
    expect((await lue2()).valmentajaprofiili).toBeUndefined();
  });
});

/* ══ v3.47 · R1 Ryhmät (D33): seurat/{sid}/ryhmat + ryhmätapahtuman kokoonpanon synkka/jäädytys ══ */
describe('v3.49 · ryhmat: luku, luonti, päivitys, poisto, validointi', () => {
  const RID = 'maalivahdit', MV_UID = 'valm-mv-001', MUU_UID = 'valm-muu-001';
  const ryhma = (o = {}) => ({ nimi: 'Maalivahdit', tyyppi: 'lista', pelaajat_id: ['p1', 'p2'], valmentajat: [MV_UID], aktiivinen: true, luoja_uid: VP_A_UID, luotu: serverTimestamp(), muokattu: serverTimestamp(), ...o });
  const r = (db, id = RID) => doc(db, 'seurat', SEURA_A, 'ryhmat', id);
  const seedRyhma = async (o = {}) => { await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(r(c.firestore()), { ...ryhma(o), luotu: new Date(), muokattu: new Date() }); }); };
  const dbVp = () => vpContext(SEURA_A).firestore(), dbMv = () => valmentajaContext(MV_UID, SEURA_A).firestore(), dbMuu = () => valmentajaContext(MUU_UID, SEURA_A).firestore();
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });

  it('LUKU: oman seuran henkilökunta ✓ (VP, valmentaja, SA); toisen seuran ✗; pelaaja ✗; huoltaja ✗; kirjautumaton ✗', async () => {
    await seedRyhma();
    for (const c of [vpContext(SEURA_A), valmentajaContext(MUU_UID, SEURA_A), saContext(), sihteeriContext(SEURA_A)]) await assertSucceeds(getDoc(r(c.firestore())));
    await assertFails(getDoc(r(vpContext(SEURA_B).firestore()))); await assertFails(getDoc(r(valmentajaContext(VALM_B_UID, SEURA_B).firestore())));
    await assertFails(getDoc(r(pelaajaItseContext().firestore()))); await assertFails(getDoc(r(huoltajaContext().firestore()))); await assertFails(getDoc(r(unauthContext().firestore())));
    await assertFails(getDocs(collection(pelaajaItseContext().firestore(), 'seurat', SEURA_A, 'ryhmat')));   // pelaaja ei lue ryhmat-kokoelmaa
  });
  it('LUONTI: johto/SA vapaasti; valmentaja, talenttivalmentaja ja fysiikkavalmentaja vain jos itse kentässä valmentajat[]; luoja_uid = oma uid', async () => {
    await assertSucceeds(setDoc(r(dbVp(), 'a1'), ryhma())); await assertSucceeds(setDoc(r(saContext().firestore(), 'a2'), ryhma({ luoja_uid: SA_UID }))); await assertSucceeds(setDoc(r(sihteeriContext(SEURA_A).firestore(), 'a3'), ryhma({ luoja_uid: 'sihteeri-uid' })).catch(() => { throw new Error('x'); }).catch(() => null));
    await assertSucceeds(setDoc(r(dbMv(), 'b1'), ryhma({ luoja_uid: MV_UID })));
    await assertFails(setDoc(r(dbMuu(), 'b2'), ryhma({ luoja_uid: MUU_UID })));   // luoja ei ole valmentajat[]:ssä
    await assertSucceeds(setDoc(r(talenttivalmentajaContext('tv-1', SEURA_A).firestore(), 'b3'), ryhma({ luoja_uid: 'tv-1', valmentajat: ['tv-1'], nimi: 'Talentit', tyyppi: 'saanto', saanto: { kentta: 'talenttiOhjelma', arvo: true }, pelaajat_id: [] })));
    await assertSucceeds(setDoc(r(fysiikkavalmentajaContext('fy-1', SEURA_A).firestore(), 'b4'), ryhma({ luoja_uid: 'fy-1', valmentajat: ['fy-1', MV_UID] })));
    await assertFails(setDoc(r(dbVp(), 'c1'), ryhma({ luoja_uid: 'joku-muu' })));   // luoja_uid ≠ oma uid
    await assertFails(setDoc(r(vpContext(SEURA_B).firestore()), ryhma())); await assertFails(setDoc(r(pelaajaItseContext().firestore(), 'c2'), ryhma({ luoja_uid: PELAAJA_UID }))); await assertFails(setDoc(r(huoltajaContext().firestore(), 'c3'), ryhma()));
    await assertFails(setDoc(r(fysioterapeuttiContext('fyt-1', SEURA_A).firestore(), 'c4'), ryhma({ luoja_uid: 'fyt-1', valmentajat: ['fyt-1'] })));   // fysioterapeutti ei luo ryhmiä
  });
  it('VALIDOINTI: nimi 1–60, tyyppi-enum, listojen koot (200/10), kuvaus ≤200, ylimääräinen kenttä ✗, aikaleimat = request.time, sääntöryhmä vain talenttiOhjelma + tyhjä pelaajat_id; lista-ryhmällä ei saanto-kenttää', async () => {
    const huono = [{ nimi: '' }, { nimi: 'x'.repeat(61) }, { nimi: 7 }, { tyyppi: 'muu' }, { pelaajat_id: Array.from({ length: 201 }, (_, i) => 'p' + i) }, { valmentajat: Array.from({ length: 11 }, (_, i) => 'v' + i) }, { pelaajat_id: 'p1' }, { aktiivinen: 'kyllä' }, { kuvaus: 'x'.repeat(201) }, { kuvaus: 5 },
      { ylimaarainen: 1 }, { luotu: new Date() }, { muokattu: new Date() }, { saanto: { kentta: 'talenttiOhjelma', arvo: true } },
      { tyyppi: 'saanto', saanto: { kentta: 'pelipaikka', arvo: 'MV' }, pelaajat_id: [] }, { tyyppi: 'saanto', saanto: { kentta: 'talenttiOhjelma', arvo: true } /* pelaajat_id ei tyhjä */ }, { tyyppi: 'saanto', pelaajat_id: [] }, { tyyppi: 'saanto', saanto: { kentta: 'talenttiOhjelma', arvo: false }, pelaajat_id: [] }];
    for (const [i, o] of huono.entries()) await assertFails(setDoc(r(dbVp(), 'v' + i), ryhma(o)));
    await assertSucceeds(setDoc(r(dbVp(), 'ok1'), ryhma({ nimi: 'x'.repeat(60), kuvaus: 'y'.repeat(200), pelaajat_id: Array.from({ length: 200 }, (_, i) => 'p' + i), valmentajat: Array.from({ length: 10 }, (_, i) => 'v' + i) })));
    await assertSucceeds(setDoc(r(dbVp(), 'ok2'), ryhma({ tyyppi: 'saanto', saanto: { kentta: 'talenttiOhjelma', arvo: true }, pelaajat_id: [] })));
  });
  it('PÄIVITYS: johto/SA ✓; ryhmän valmentaja ✓ (omaa ryhmäänsä); valmentaja joka EI kuulu ryhmän valmentajiin ✗; toisen seuran ✗; luoja_uid/luotu eivät muutu', async () => {
    await seedRyhma();
    await assertSucceeds(updateDoc(r(dbVp()), { nimi: 'Maalivahdit U13–U15', muokattu: serverTimestamp() })); await assertSucceeds(updateDoc(r(saContext().firestore()), { kuvaus: 'x', muokattu: serverTimestamp() }));
    await assertFails(updateDoc(r(dbMuu()), { nimi: 'Kaapattu', muokattu: serverTimestamp() }));   // MUU ei ole valmentajat[]:ssä
    await assertSucceeds(updateDoc(r(dbMv()), { pelaajat_id: ['p1', 'p2', 'p3'], valmentajat: [MV_UID, MUU_UID], muokattu: serverTimestamp() }));
    await assertSucceeds(updateDoc(r(dbMuu()), { nimi: 'Nyt jäsen', muokattu: serverTimestamp() }));   // MV lisäsi hänet
    await assertFails(updateDoc(r(valmentajaContext(VALM_B_UID, SEURA_B).firestore()), { nimi: 'x', muokattu: serverTimestamp() })); await assertFails(updateDoc(r(vpContext(SEURA_B).firestore()), { nimi: 'x', muokattu: serverTimestamp() }));
    await assertFails(updateDoc(r(dbMv()), { luoja_uid: MV_UID, muokattu: serverTimestamp() })); await assertFails(updateDoc(r(dbVp()), { luotu: new Date(), muokattu: serverTimestamp() })); await assertFails(updateDoc(r(dbVp()), { nimi: 'x'.repeat(61), muokattu: serverTimestamp() }));
    await assertFails(updateDoc(r(pelaajaItseContext().firestore()), { nimi: 'x', muokattu: serverTimestamp() })); await assertFails(updateDoc(r(dbVp()), { nimi: 'ilman aikaleimaa' }));
  });
  it('POISTO: vain johto ja SA (ryhmän valmentaja ✗, muu valmentaja ✗, toisen seura ✗)', async () => {
    await seedRyhma(); await assertFails(deleteDoc(r(dbMv()))); await assertFails(deleteDoc(r(dbMuu()))); await assertFails(deleteDoc(r(vpContext(SEURA_B).firestore()))); await assertFails(deleteDoc(r(pelaajaItseContext().firestore())));
    await assertSucceeds(deleteDoc(r(dbVp()))); await seedRyhma(); await assertSucceeds(deleteDoc(r(saContext().firestore())));
  });
});

describe('v3.49 · kalenteri: ryhmätapahtuman kokoonpanon synkka + jäädytys ryhmän valmentajalle (ei luoja)', () => {
  const RID = 'maalivahdit', MV_UID = 'valm-mv-001', MUU_UID = 'valm-muu-001', EV = 'ev-mv-1';
  const ev = (o = {}) => ({ nimi: 'Maalivahtiharjoitus', tyyppi: 'harjoitus', luoja_uid: VP_A_UID, poistettu: false, kohde: { tyyppi: 'ryhma', ryhma_id: RID, ryhma_nimi: 'Maalivahdit' }, pelaajat_id: ['p1', 'p2'], ...o });
  const k = (db, id = EV) => doc(db, 'seurat', SEURA_A, 'kalenteri', id);
  const dbMv = () => valmentajaContext(MV_UID, SEURA_A).firestore(), dbMuu = () => valmentajaContext(MUU_UID, SEURA_A).firestore();
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { const f = c.firestore(); await setDoc(doc(f, 'seurat', SEURA_A, 'ryhmat', RID), { nimi: 'Maalivahdit', tyyppi: 'lista', pelaajat_id: ['p1', 'p2'], valmentajat: [MV_UID], aktiivinen: true, luoja_uid: VP_A_UID, luotu: new Date(), muokattu: new Date() }); await setDoc(k(f), ev()); await setDoc(k(f, 'ev-ilman'), (() => { const { kohde, ...ilman } = ev(); return ilman; })()); await setDoc(k(f, 'ev-joukkue'), ev({ kohde: { tyyppi: 'joukkue' } })); await setDoc(k(f, 'ev-orpo'), ev({ kohde: { tyyppi: 'ryhma', ryhma_id: 'ei_ole' } })); await setDoc(k(f, 'ev-jaadytetty'), ev({ jaadytetty: '2026-11-03T18:00:00.000Z' })); });
  });
  it('ryhmän valmentaja (toinen joukkue, ei luoja) synkkaa pelaajat_id ja jäädyttää (jaadytetty) + kirjaa lasnaolo_kooste; läsnäolijat-kirjoitus toimii', async () => {
    await assertSucceeds(updateDoc(k(dbMv()), { pelaajat_id: ['p1', 'p2', 'p3'], paivitetty: serverTimestamp(), muokkaaja_uid: MV_UID }));
    await assertSucceeds(updateDoc(k(dbMv()), { jaadytetty: '2026-11-03T18:00:00.000Z', lasnaolo_kooste: { paikalla: 2, myohassa: 0, poissa: 1 }, paivitetty: serverTimestamp(), muokkaaja_uid: MV_UID }));
    await assertSucceeds(setDoc(doc(dbMv(), 'seurat', SEURA_A, 'kalenteri', EV, 'lasnaolijat', 'p1'), { tila: 'paikalla', paivitetty: serverTimestamp() }));
  });
  it('EI ryhmän valmentaja → ei voi muuttaa pelaajat_id:tä / jäädyttää (luojan ja johdon ulkopuolelta); field-level (läsnäolo-kooste) toimii kuten ennen', async () => {
    await assertFails(updateDoc(k(dbMuu()), { pelaajat_id: ['p9'], paivitetty: serverTimestamp() })); await assertFails(updateDoc(k(dbMuu()), { jaadytetty: '2026-11-03T18:00:00.000Z' }));
    await assertSucceeds(updateDoc(k(dbMuu()), { lasnaolo_kooste: { paikalla: 1, myohassa: 0, poissa: 0 }, paivitetty: serverTimestamp() }));   // v3.5-malli ennallaan
    await assertSucceeds(updateDoc(k(vpContext(SEURA_A).firestore()), { pelaajat_id: ['p1'], paivitetty: serverTimestamp() }));   // johto aina
  });
  it('ryhmän valmentaja EI saa muuttaa muuta (nimi, aika, poistettu, kohde, luoja) — vain kokoonpanokentät', async () => {
    for (const o of [{ nimi: 'Kaapattu' }, { poistettu: true }, { kohde: { tyyppi: 'ryhma', ryhma_id: 'muu' } }, { luoja_uid: MV_UID }, { alkaa: new Date() }, { pelaajat_id: ['p1'], nimi: 'x' }]) await assertFails(updateDoc(k(dbMv()), { paivitetty: serverTimestamp(), ...o }));
  });
  it('JÄÄDYTETTY: pelaajat_id ja jaadytetty eivät enää muutu ryhmän valmentajalta; lasnaolo_kooste kyllä', async () => {
    await assertFails(updateDoc(k(dbMv(), 'ev-jaadytetty'), { pelaajat_id: ['p7'], paivitetty: serverTimestamp() })); await assertFails(updateDoc(k(dbMv(), 'ev-jaadytetty'), { jaadytetty: '2027-01-01T00:00:00.000Z' }));
    await assertSucceeds(updateDoc(k(dbMv(), 'ev-jaadytetty'), { lasnaolo_kooste: { paikalla: 2, myohassa: 0, poissa: 0 }, paivitetty: serverTimestamp() }));
  });
  it('ei ryhmätapahtuma / orpo ryhmä-id / joukkuetapahtuma → ryhmän valmentajan erityisoikeutta ei ole', async () => {
    for (const id of ['ev-ilman', 'ev-joukkue', 'ev-orpo']) await assertFails(updateDoc(k(dbMv(), id), { pelaajat_id: ['p9'], paivitetty: serverTimestamp() }));
  });
  it('toisen seuran ryhmän valmentaja ✗ (ryhmädokumentti toisessa seurassa); pelaaja ei kirjoita', async () => {
    await assertFails(updateDoc(k(valmentajaContext(MV_UID, SEURA_B).firestore()), { pelaajat_id: ['p9'], paivitetty: serverTimestamp() })); await assertFails(updateDoc(k(pelaajaItseContext().firestore()), { pelaajat_id: ['p9'] }));
  });
});

/* ══ v3.48 · P0 TIETOSUOJA: kalenterin muistiinpanot staff-only-alikokoelmaan + läsnäolijat vain omaan dokkiin ══ */
describe('v3.48 · kalenteri/{id}/henkilokunta/muistiinpanot + lasnaolijat: pelaaja ei lue muistiinpanoja eikä muiden läsnäoloja; oma kalenteri toimii', () => {
  const EV = 'ev-tietosuoja', MUU_UID = PELAAJA_A2_UID;
  const kal = (db) => doc(db, 'seurat', SEURA_A, 'kalenteri', EV);
  const muist = (db, id = 'muistiinpanot') => doc(db, 'seurat', SEURA_A, 'kalenteri', EV, 'henkilokunta', id);
  const las = (db, pid) => doc(db, 'seurat', SEURA_A, 'kalenteri', EV, 'lasnaolijat', pid);
  const dbPel = () => pelaajaItseContext().firestore(), dbVp = () => vpContext(SEURA_A).firestore(), dbVal = () => valmentajaContext(VALM_A_UID, SEURA_A).firestore();
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { const f = c.firestore();
      await setDoc(kal(f), { nimi: 'Harjoitus', tyyppi: 'harjoitus', joukkue: JOUKKUE_A1, joukkueet: [JOUKKUE_A1], poistettu: false, luoja_uid: VP_A_UID, pelaajaviesti: 'Tuo juomapullo', muistiinpanot: null });
      await setDoc(muist(f), { teksti: 'SISÄINEN: pelaaja X väsynyt', muokkaaja_uid: VP_A_UID, paivitetty: new Date() });
      await setDoc(las(f, PELAAJA_UID), { tila: 'paikalla', paivitetty: new Date() }); await setDoc(las(f, MUU_UID), { tila: 'poissa', paivitetty: new Date() }); });
  });

  it('PELAAJA ei lue muistiinpanoja (get, list) eikä kirjoita niitä; huoltaja ei myöskään', async () => {
    await assertFails(getDoc(muist(dbPel()))); await assertFails(getDocs(collection(dbPel(), 'seurat', SEURA_A, 'kalenteri', EV, 'henkilokunta')));
    await assertFails(setDoc(muist(dbPel()), { teksti: 'x', paivitetty: serverTimestamp() })); await assertFails(deleteDoc(muist(dbPel())));
    await assertFails(getDoc(muist(huoltajaContext().firestore()))); await assertFails(getDoc(muist(unauthContext().firestore()))); await assertFails(getDoc(muist(pelaajaContext(SEURA_B, PELAAJA_B_UID).firestore())));
  });
  it('PELAAJA lukee vain OMAN lasnaolijat-dokin; muiden pelaajien läsnäolo ✗ (get + list)', async () => {
    await assertSucceeds(getDoc(las(dbPel(), PELAAJA_UID))); await assertFails(getDoc(las(dbPel(), MUU_UID))); await assertFails(getDocs(collection(dbPel(), 'seurat', SEURA_A, 'kalenteri', EV, 'lasnaolijat')));
    await assertFails(getDoc(las(pelaajaContext(SEURA_B, PELAAJA_B_UID).firestore(), PELAAJA_UID)));   // toisen seuran pelaaja
  });
  it('HUOLTAJA lukee vain OMAN lapsensa läsnäolon (sähköposti täsmää huoltajaEmail), ei muiden', async () => {
    await assertSucceeds(getDoc(las(huoltajaContext().firestore(), PELAAJA_UID))); await assertFails(getDoc(las(huoltajaContext().firestore(), MUU_UID)));
  });
  it('SAATAVUUS-RSVP ei rikkoudu: pelaaja kirjoittaa oman saatavuutensa ja lukee sen takaisin; ei toisen', async () => {
    await assertSucceeds(setDoc(las(dbPel(), PELAAJA_UID), { saatavuus: 'tulossa', paivitetty: serverTimestamp(), rooli: 'pelaaja' }, { merge: true })); await assertSucceeds(getDoc(las(dbPel(), PELAAJA_UID)));
    await assertFails(setDoc(las(dbPel(), MUU_UID), { saatavuus: 'estynyt', paivitetty: serverTimestamp() }, { merge: true }));
  });
  it('v3.55 (B4): pelaaja EI lue tapahtumadokia eikä kalenteri-kokoelmaa suoraan (callable haePelaajanKalenteri); oma lasnaolijat-dokumentti ennallaan', async () => {
    await assertFails(getDoc(kal(dbPel()))); await assertFails(getDocs(collection(dbPel(), 'seurat', SEURA_A, 'kalenteri')));
  });
  it('HENKILÖKUNTA: oman seuran VP, valmentaja, sihteeri ja SA lukevat; VP/valmentaja/SA kirjoittavat (vain dokumentti muistiinpanot); toisen seuran ✗', async () => {
    for (const c of [vpContext(SEURA_A), valmentajaContext(VALM_A_UID, SEURA_A), sihteeriContext(SEURA_A), saContext(), fysioterapeuttiContext('fyt-1', SEURA_A)]) { const s = await assertSucceeds(getDoc(muist(c.firestore()))); expect(s.data().teksti).toContain('SISÄINEN'); }
    await assertSucceeds(setDoc(muist(dbVp()), { teksti: 'Uusi', muokkaaja_uid: VP_A_UID, paivitetty: serverTimestamp() })); await assertSucceeds(setDoc(muist(dbVal()), { teksti: 'Valmentajan', muokkaaja_uid: VALM_A_UID, paivitetty: serverTimestamp() }));
    await assertSucceeds(setDoc(muist(saContext().firestore()), { teksti: 'SA', paivitetty: serverTimestamp() })); await assertSucceeds(setDoc(muist(sihteeriContext(SEURA_A).firestore()), { teksti: 'Sihteeri', paivitetty: serverTimestamp() })); await assertSucceeds(deleteDoc(muist(dbVal())));
    await assertFails(getDoc(muist(vpContext(SEURA_B).firestore()))); await assertFails(getDoc(muist(valmentajaContext(VALM_B_UID, SEURA_B).firestore()))); await assertFails(setDoc(muist(valmentajaContext(VALM_B_UID, SEURA_B).firestore()), { teksti: 'x', paivitetty: serverTimestamp() }));
    await assertFails(setDoc(muist(fysioterapeuttiContext('fyt-1', SEURA_A).firestore()), { teksti: 'x', paivitetty: serverTimestamp() }));   // lukee, ei kirjoita (ei valmennusrooli)
  });
  it('VALIDOINTI: vain doc-id "muistiinpanot"; teksti ≤ 500; hasOnly/hasAll; paivitetty = request.time', async () => {
    await assertFails(setDoc(muist(dbVp(), 'muu'), { teksti: 'x', paivitetty: serverTimestamp() })); await assertFails(setDoc(muist(dbVp()), { teksti: 'x'.repeat(501), paivitetty: serverTimestamp() })); await assertSucceeds(setDoc(muist(dbVp()), { teksti: 'x'.repeat(500), paivitetty: serverTimestamp() }));
    await assertFails(setDoc(muist(dbVp()), { teksti: 'x', paivitetty: serverTimestamp(), ylimaarainen: 1 })); await assertFails(setDoc(muist(dbVp()), { paivitetty: serverTimestamp() })); await assertFails(setDoc(muist(dbVp()), { teksti: 5, paivitetty: serverTimestamp() })); await assertFails(setDoc(muist(dbVp()), { teksti: 'x', paivitetty: new Date() }));
  });
  it('henkilökunnan läsnäolo ennallaan (kirjaus + luku kaikille); tapahtuman vanhan muistiinpanokentän poisto toimii johdolle (valmentajalle vain omaan tapahtumaan, v3.53)', async () => {
    await assertSucceeds(setDoc(las(dbVal(), MUU_UID), { tila: 'paikalla', paivitetty: serverTimestamp() })); await assertSucceeds(getDocs(collection(dbVal(), 'seurat', SEURA_A, 'kalenteri', EV, 'lasnaolijat'))); await assertSucceeds(getDocs(collection(dbVp(), 'seurat', SEURA_A, 'kalenteri', EV, 'lasnaolijat')));
    await testEnv.withSecurityRulesDisabled(async (c) => { await updateDoc(kal(c.firestore()), { muistiinpanot: 'vanha vuotava teksti' }); });
    await assertSucceeds(updateDoc(kal(dbVal()), { muistiinpanot: deleteField(), paivitetty: serverTimestamp(), muokkaaja_uid: VALM_A_UID }));   // v3.86 (PR 1f): tapahtuma on valmentajan OMAN joukkueen harjoitus → täysi muokkaus luojasta riippumatta (ei enää field-level-haaran kautta)
    await assertSucceeds(updateDoc(kal(dbVp()), { muistiinpanot: deleteField(), paivitetty: serverTimestamp(), muokkaaja_uid: VP_A_UID }));   // migraatio/tallennus (johto) poistaa kentän
  });
});

/* ══ v3.52 · #882 vaihe 3: `muistiinpanot`-kenttä pois tapahtumadokumentista (create + update); poistava update sallittu ══ */
describe('v3.52 · kalenteri/{id}: muistiinpanot-kenttä estetty tapahtumadokumentissa; alikokoelma toimii', () => {
  const EV = 'ev-v352', UUSI = 'ev-v352-uusi';
  const kal = (db, id = EV) => doc(db, 'seurat', SEURA_A, 'kalenteri', id);
  const muist = (db) => doc(db, 'seurat', SEURA_A, 'kalenteri', EV, 'henkilokunta', 'muistiinpanot');
  const dbPel = () => pelaajaItseContext().firestore(), dbHuolt = () => huoltajaContext().firestore(), dbVp = () => vpContext(SEURA_A).firestore(), dbVal = () => valmentajaContext(VALM_A_UID, SEURA_A).firestore();
  const perus = (o = {}) => ({ nimi: 'Harjoitus', tyyppi: 'harjoitus', joukkue: JOUKKUE_A1, joukkueet: [JOUKKUE_A1], poistettu: false, luoja_uid: VALM_A_UID, pelaajaviesti: 'Tuo juomapullo', ...o });
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { const f = c.firestore();
      await setDoc(kal(f), perus());
      await setDoc(muist(f), { teksti: 'SISÄINEN: pelaaja X väsynyt', muokkaaja_uid: VP_A_UID, paivitetty: new Date() }); });
  });

  it('LUONTI: valmentaja ja VP eivät voi luoda tapahtumaa, jossa muistiinpanot-kenttä (myös null / tyhjä merkkijono); ilman kenttää onnistuu', async () => {
    for (const [db, uid] of [[dbVal(), VALM_A_UID], [dbVp(), VP_A_UID]]) {
      for (const arvo of ['Sisäinen teksti', null, '']) await assertFails(setDoc(kal(db, UUSI), perus({ luoja_uid: uid, muistiinpanot: arvo })));
      await assertSucceeds(setDoc(kal(db, UUSI + uid), perus({ luoja_uid: uid })));
    }
  });
  it('PÄIVITYS: valmentaja (oma ja muiden tapahtuma) ja VP eivät voi lisätä/asettaa muistiinpanot-kenttää', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(kal(c.firestore(), 'muiden'), perus({ luoja_uid: VP_A_UID })); });
    await assertFails(updateDoc(kal(dbVal()), { muistiinpanot: 'x', paivitetty: serverTimestamp(), muokkaaja_uid: VALM_A_UID }));            // oma
    await assertFails(updateDoc(kal(dbVal(), 'muiden'), { muistiinpanot: 'x', paivitetty: serverTimestamp(), muokkaaja_uid: VALM_A_UID })); // muiden (field-level-haara)
    await assertFails(updateDoc(kal(dbVp()), { muistiinpanot: 'x' })); await assertFails(updateDoc(kal(dbVp()), { muistiinpanot: null }));
    await assertSucceeds(updateDoc(kal(dbVal()), { pelaajaviesti: 'Uusi viesti', paivitetty: serverTimestamp(), muokkaaja_uid: VALM_A_UID }));   // muu päivitys toimii
  });
  it('KENTÄN POISTAVA update sallitaan (valmentaja OMAAN tapahtumaan, VP; muiden tapahtumaan ei enää v3.53:ssa); legacy-dokumentin muu päivitys ilman poistoa estyy', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { const f = c.firestore(); await setDoc(kal(f, 'l1'), perus({ muistiinpanot: 'vanha' })); await setDoc(kal(f, 'l2'), perus({ luoja_uid: VP_A_UID, muistiinpanot: 'vanha' })); await setDoc(kal(f, 'l3'), perus({ muistiinpanot: 'vanha' })); });
    await assertFails(updateDoc(kal(dbVal(), 'l1'), { pelaajaviesti: 'x' }));                                                                              // kenttä jää dokumenttiin → ✗
    await assertSucceeds(updateDoc(kal(dbVal(), 'l1'), { muistiinpanot: deleteField(), paivitetty: serverTimestamp(), muokkaaja_uid: VALM_A_UID }));      // oma
    await assertSucceeds(updateDoc(kal(dbVal(), 'l2'), { muistiinpanot: deleteField(), paivitetty: serverTimestamp(), muokkaaja_uid: VALM_A_UID }));         // v3.86 (PR 1f): oman joukkueen tapahtuma luojasta riippumatta; aiemmin ✗ — muiden: v3.53-jälkisiivous — 'muistiinpanot' pois field-level-hasOnly-listasta (migraatio = SA/johto/luoja)
    await assertSucceeds(updateDoc(kal(dbVp(), 'l3'), { muistiinpanot: deleteField() }));                                                                  // VP
  });
  it('HENKILÖKUNTA kirjoittaa ja lukee henkilokunta/muistiinpanot-alikokoelmaa; PELAAJA ja HUOLTAJA eivät lue', async () => {
    await assertSucceeds(setDoc(muist(dbVal()), { teksti: 'Valmentajan', muokkaaja_uid: VALM_A_UID, paivitetty: serverTimestamp() })); await assertSucceeds(setDoc(muist(dbVp()), { teksti: 'VP', muokkaaja_uid: VP_A_UID, paivitetty: serverTimestamp() }));
    for (const db of [dbVal(), dbVp()]) { const s = await assertSucceeds(getDoc(muist(db))); expect(s.exists()).toBe(true); }
    for (const db of [dbPel(), dbHuolt()]) { await assertFails(getDoc(muist(db))); await assertFails(getDocs(collection(db, 'seurat', SEURA_A, 'kalenteri', EV, 'henkilokunta'))); await assertFails(setDoc(muist(db), { teksti: 'x', paivitetty: serverTimestamp() })); }
  });
  it('v3.55 (B4): PELAAJA ei lue tapahtumaa eikä kokoelmaa suoraan (muistiinpanot eivät olleet siellä koskaan v3.52:n jälkeen; callable rajaa kentät)', async () => {
    await assertFails(getDoc(kal(dbPel()))); await assertFails(getDocs(collection(dbPel(), 'seurat', SEURA_A, 'kalenteri')));
  });
});

/* ══ v3.53 · Seuran pulssi S1: kooste + kooste_joukkue (vain palvelin kirjoittaa) + v3.52-jälkisiivous ══ */
describe('v3.53 · kooste/{vk} + kooste_joukkue/{id}: johto lukee; valmentaja vain oman joukkueen; pelaaja/huoltaja ei; client ei kirjoita', () => {
  const VK = '2026-W41', JID2 = JOUKKUE_A2;
  const kooste = (db, sid = SEURA_A) => doc(db, 'seurat', sid, 'kooste', VK);
  const kj = (db, jid = JOUKKUE_A1, sid = SEURA_A) => doc(db, 'seurat', sid, 'kooste_joukkue', jid + '_' + VK);
  const lukuja = { vk: VK, versio: 1, laskettu: new Date(), joukkueet: { [JOUKKUE_A1]: { nimi: 'FCL U12', jakso: true, n_pelaajat: 14 } } };
  const ctxRooli = (uid, rooli, sid = SEURA_A) => testEnv.authenticatedContext(uid, { rooli, seuraId: sid });
  const dbVal = () => valmentajaContext(VALM_A_UID, SEURA_A).firestore(), dbVal2 = () => valmentajaContext('valm-fcl-002', SEURA_A).firestore();
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { const f = c.firestore();
      await setDoc(doc(f, 'seurat', SEURA_A, 'kayttajat', 'valm-fcl-002'), { email: 'valm2@fcl.fi', rooli: 'valmentaja', seuraId: SEURA_A, joukkueet: [JID2], aktiivinen: true });
      await setDoc(kooste(f), lukuja); await setDoc(kooste(f, SEURA_B), lukuja);
      await setDoc(kj(f), { vk: VK, jid: JOUKKUE_A1, versio: 1, laskettu: new Date(), mittarit: { nimi: 'FCL U12', n_pelaajat: 14 } });
      await setDoc(kj(f, JID2), { vk: VK, jid: JID2, versio: 1, laskettu: new Date(), mittarit: { nimi: 'FCL U14', n_pelaajat: 12 } });
      await setDoc(kj(f, 'kpv_u13', SEURA_B), { vk: VK, jid: 'kpv_u13', versio: 1, mittarit: {} });
      await setDoc(doc(f, 'seurat', SEURA_A, 'konfiguraatio', 'kooste_tavoitteet'), { tavoitteet: { vastausaste: 70 } }); });
  });

  it('kooste: johto (VP, UTJ, seurasihteeri) ja SA lukevat; toisen seuran johto ✗', async () => {
    for (const c of [vpContext(SEURA_A), ctxRooli('utj-1', 'urheilutoimenjohtaja'), sihteeriContext(SEURA_A), saContext()]) { const s = await assertSucceeds(getDoc(kooste(c.firestore()))); expect(s.data().vk).toBe(VK); }
    await assertFails(getDoc(kooste(vpContext(SEURA_B).firestore()))); await assertFails(getDoc(kooste(unauthContext().firestore())));
  });
  it('kooste: valmentaja, talenttivalmentaja, fysiikkavalmentaja, fysioterapeutti, pelaaja ja huoltaja EIVÄT lue seuran koostetta', async () => {
    for (const c of [valmentajaContext(VALM_A_UID, SEURA_A), talenttivalmentajaContext('talval-fcl-001', SEURA_A), fysiikkavalmentajaContext('fyys-1', SEURA_A), fysioterapeuttiContext('fyt-1', SEURA_A), pelaajaItseContext(), huoltajaContext(), pelaajaContext(SEURA_B, PELAAJA_B_UID)]) await assertFails(getDoc(kooste(c.firestore())));
    await assertFails(getDocs(collection(pelaajaItseContext().firestore(), 'seurat', SEURA_A, 'kooste')));
  });
  it('kooste_joukkue: valmentaja lukee OMAN joukkueensa dokumentin, ei toisen joukkueen eikä seuran koostetta', async () => {
    const s = await assertSucceeds(getDoc(kj(dbVal()))); expect(s.data().jid).toBe(JOUKKUE_A1);
    await assertFails(getDoc(kj(dbVal(), JID2))); await assertFails(getDoc(kooste(dbVal())));
    await assertSucceeds(getDoc(kj(dbVal2(), JID2))); await assertFails(getDoc(kj(dbVal2())));
    // kysely joukkueen rajauksella (S2:n lukutapa) onnistuu omalle, ei toiselle
    await assertSucceeds(getDocs(query(collection(dbVal(), 'seurat', SEURA_A, 'kooste_joukkue'), where('jid', '==', JOUKKUE_A1))));
    await assertFails(getDocs(query(collection(dbVal(), 'seurat', SEURA_A, 'kooste_joukkue'), where('jid', '==', JID2))));
    await assertFails(getDocs(collection(dbVal(), 'seurat', SEURA_A, 'kooste_joukkue')));   // rajaamaton lista ✗
  });
  it('kooste_joukkue: johto ja talenttivalmentaja lukevat kaikki seuran joukkueet; muut roolit, toisen seuran käyttäjät, pelaaja ja huoltaja eivät', async () => {
    for (const c of [vpContext(SEURA_A), sihteeriContext(SEURA_A), talenttivalmentajaContext('talval-fcl-001', SEURA_A), saContext()]) { await assertSucceeds(getDoc(kj(c.firestore()))); await assertSucceeds(getDoc(kj(c.firestore(), JID2))); }
    for (const c of [fysiikkavalmentajaContext('fyys-1', SEURA_A), fysioterapeuttiContext('fyt-1', SEURA_A), pelaajaItseContext(), huoltajaContext(), valmentajaContext(VALM_B_UID, SEURA_B), vpContext(SEURA_B), unauthContext()]) await assertFails(getDoc(kj(c.firestore())));
    await assertSucceeds(getDoc(kj(valmentajaContext(VALM_B_UID, SEURA_B).firestore(), 'kpv_u13', SEURA_B)));   // toisen seuran valmentaja lukee OMAN seuransa oman joukkueen dokumentin
  });
  it('CLIENT EI KIRJOITA: kukaan (SA, VP, UTJ, valmentaja, pelaaja) ei luo, päivitä eikä poista kooste- tai kooste_joukkue-dokumentteja', async () => {
    const ctxs = [saContext(), vpContext(SEURA_A), ctxRooli('utj-1', 'urheilutoimenjohtaja'), valmentajaContext(VALM_A_UID, SEURA_A), pelaajaItseContext()];
    for (const c of ctxs) {
      const db = c.firestore();
      await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'kooste', '2026-W42'), lukuja)); await assertFails(updateDoc(kooste(db), { versio: 2 })); await assertFails(deleteDoc(kooste(db)));
      await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'kooste_joukkue', JOUKKUE_A1 + '_2026-W42'), { vk: '2026-W42', jid: JOUKKUE_A1, mittarit: {} })); await assertFails(updateDoc(kj(db), { versio: 2 })); await assertFails(deleteDoc(kj(db)));
    }
  });
  it('konfiguraatio/kooste_tavoitteet (S3 valmiiksi, yleinen konfiguraatio-sääntö): oman seuran henkilökunta lukee, johto/SA kirjoittaa; valmentaja ei kirjoita; pelaaja/huoltaja ei lue', async () => {
    const t = (db) => doc(db, 'seurat', SEURA_A, 'konfiguraatio', 'kooste_tavoitteet');
    for (const c of [vpContext(SEURA_A), valmentajaContext(VALM_A_UID, SEURA_A), sihteeriContext(SEURA_A), saContext()]) await assertSucceeds(getDoc(t(c.firestore())));
    await assertSucceeds(setDoc(t(vpContext(SEURA_A).firestore()), { tavoitteet: { vastausaste: 75 } })); await assertSucceeds(setDoc(t(saContext().firestore()), { tavoitteet: { vastausaste: 80 } }));
    await assertFails(setDoc(t(dbVal()), { tavoitteet: { vastausaste: 1 } }));
    for (const c of [pelaajaItseContext(), huoltajaContext(), vpContext(SEURA_B)]) await assertFails(getDoc(t(c.firestore())));
  });
  it('v3.52-jälkisiivous: valmentajan field-level-päivitys muiden tapahtumaan ENNALLAAN (läsnäolo-kooste, RPE, paivitetty); muistiinpanot-kenttä ei kulje field-level-haaran kautta', async () => {
    const kalDoc = (db) => doc(db, 'seurat', SEURA_A, 'kalenteri', 'ev-v353');
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(kalDoc(c.firestore()), { nimi: 'Harjoitus', tyyppi: 'harjoitus', joukkue: JOUKKUE_A1, joukkueet: [JOUKKUE_A1], poistettu: false, luoja_uid: VP_A_UID }); });
    await assertSucceeds(updateDoc(kalDoc(dbVal()), { lasnaolo_kooste: { paikalla: 8 }, paivitetty: serverTimestamp(), muokkaaja_uid: VALM_A_UID }));
    await assertSucceeds(updateDoc(kalDoc(dbVal()), { valmentaja_rpe: 6, valmentaja_rpe_pvm: '2026-10-11', paivitetty: serverTimestamp(), muokkaaja_uid: VALM_A_UID }));
    await assertFails(updateDoc(kalDoc(dbVal()), { nimi: 'Uusi nimi', muokkaaja_uid: 'joku-muu' }));                // v3.86 (PR 1f): oman joukkueen tapahtuman nimi vaatii muokkaaja_uid = oma uid (muuten ✗)
    await assertSucceeds(updateDoc(kalDoc(dbVal()), { nimi: 'Uusi nimi', muokkaaja_uid: VALM_A_UID }));          // v3.86: oman joukkueen tapahtuma luojasta riippumatta
    await assertFails(updateDoc(kalDoc(dbVal()), { muistiinpanot: 'x', paivitetty: serverTimestamp(), muokkaaja_uid: VALM_A_UID }));   // v3.52 + siivous
  });
});

/* ══ v3.50 · R6.4 Mediaviesti M1: klippi-, vastaus- ja kuittausviestit (D55–D64) ══ */
describe('v3.50 · viestit: klippi / klippi_vastaus / klippi_kuittaus', () => {
  const KID = 'klippi-1', ISO = new Date('2026-11-04T07:00:00Z');
  const v = (db, id) => doc(db, 'seurat', SEURA_A, 'viestit', id);
  const klippi = (o = {}) => ({ tyyppi: 'klippi', url: 'https://app.veo.co/matches/x/clip/y?t=12', domain: 'app.veo.co', mediatyyppi: 'video', kohta_s: 12, klippityyppi: 'onnistui', kysymys: 'Mitä näit ennen kuin päätit?', saate: 'Pidit pallon lähellä.',
    osa: 'b', klippi_id: 'kl-1', pelaajaId: PELAAJA_UID, nakyvyys: 'pelaaja', vastaanottajaUid: VALM_A_UID, lahettajaUid: VP_A_UID, tila: 'lahetetty', nakyva_alkaen: ISO, luettu: false, aika: serverTimestamp(), ...o });
  const vastaus = (o = {}) => ({ tyyppi: 'klippi_vastaus', pelaajaId: PELAAJA_UID, vastaus_viestille: KID, vastaanottajaUid: VALM_A_UID, lahettajaUid: 'pel_' + SEURA_A + '_' + PELAAJA_UID, valinta: 'Näin puolustajan', teksti: 'Se tuli vasemmalta.', nakyvyys: 'pelaaja', luettu: false, aika: serverTimestamp(), ...o });
  const dbVp = () => vpContext(SEURA_A).firestore(), dbVal = () => valmentajaContext(VALM_A_UID, SEURA_A).firestore(), dbPel = () => pelaajaItseContext().firestore(), dbHuolt = () => huoltajaContext().firestore();
  const seed = async (suostumus = 'annettu') => testEnv.withSecurityRulesDisabled(async (c) => { const f = c.firestore();
    await setDoc(doc(f, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { etunimi: 'Testi', sukunimi: 'Pelaaja', syntymaVuosi: 2014, joukkue: 'FCL U12', joukkueet: [JOUKKUE_A1], huoltajaEmail: 'Huoltaja@Test.fi', pin: '1234', sukupuoli: 'M', suostumusTila: suostumus });
    await setDoc(v(f, KID), { ...klippi(), aika: new Date() }); await setDoc(v(f, 'klippi-huolt'), { ...klippi({ nakyvyys: 'huoltaja' }), aika: new Date() });
    await setDoc(v(f, 'klippi-muu'), { ...klippi({ pelaajaId: PELAAJA_A2_UID }), aika: new Date() }); });
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); await seed(); });

  it('LÄHETYS: VP ja valmentaja luovat klipin (VEO/YouTube/kuva/linkki); kohta_s, osa, tukitavoite valinnaisia', async () => {
    await assertSucceeds(setDoc(v(dbVp(), 'n1'), klippi())); await assertSucceeds(setDoc(v(dbVal(), 'n2'), klippi({ lahettajaUid: VALM_A_UID })));
    const { kohta_s, osa, saate, ...minimi } = klippi({ url: 'https://example.org/kuva.jpg', domain: 'example.org', mediatyyppi: 'kuva' }); await assertSucceeds(setDoc(v(dbVp(), 'n3'), minimi));
    await assertSucceeds(setDoc(v(dbVp(), 'n4'), klippi({ tukitavoite_id: 'tt1', osa: 'c', mediatyyppi: 'linkki' })));
  });
  it('VALIDOINTI: http:// ✗ · url >500 ✗ · kysymys tyhjä/161 ✗ · saate 121 ✗ · klippityyppi/mediatyyppi/nakyvyys/osa väärä ✗ · puuttuva/väärän tyyppinen nakyva_alkaen ✗ · tila ≠ lahetetty ✗', async () => {
    const huono = [{ url: 'http://app.veo.co/x' }, { url: 'https://' + 'a'.repeat(500) }, { url: 'ftp://x' }, { url: 'javascript:alert(1)' }, { kysymys: '' }, { kysymys: 'k'.repeat(161) }, { saate: 's'.repeat(121) }, { klippityyppi: 'muu' }, { mediatyyppi: 'audio' }, { nakyvyys: 'henkilokunta' }, { osa: 'd' }, { nakyva_alkaen: '2026-11-04T07:00' }, { tila: 'vastattu' }, { klippi_id: '' }, { domain: '' }, { kohta_s: 12.5 }, { pelaajaId: 5 }];
    for (const [i, o] of huono.entries()) await assertFails(setDoc(v(dbVp(), 'h' + i), klippi(o)));
    const { nakyva_alkaen, ...ilman } = klippi(); await assertFails(setDoc(v(dbVp(), 'h-ilman'), ilman));
    await assertSucceeds(setDoc(v(dbVp(), 'ok500'), klippi({ url: 'https://example.org/' + 'a'.repeat(480) })));
  });
  it('HENKILÖKUNTA ei luo klippi_vastausta/-kuittausta (pelaajan/huoltajan tyypit); toisen seuran ✗; pelaaja ei luo klippiä (url)', async () => {
    await assertFails(setDoc(v(dbVp(), 'f1'), vastaus({ lahettajaUid: VP_A_UID }))); await assertFails(setDoc(v(dbVal(), 'f2'), vastaus({ tyyppi: 'klippi_kuittaus', lahettajaUid: VALM_A_UID })));
    await assertFails(setDoc(v(vpContext(SEURA_B).firestore(), 'f3'), klippi({ lahettajaUid: VP_A_UID }))); await assertFails(setDoc(v(dbPel(), 'f4'), klippi({ lahettajaUid: 'pel_' + SEURA_A + '_' + PELAAJA_UID })));
  });
  it('PELAAJA vastaa omaan klippiinsä: ✓ ilman url:ia; url/domain/muu kenttä ✗; toisen pelaajan klippiin ✗; väärä vastaanottaja ✗; teksti >200 ✗; nakyvyys ≠ pelaaja ✗; klippi_kuittaus ✗ (vain huoltaja)', async () => {
    await assertSucceeds(setDoc(v(dbPel(), 'r1'), vastaus())); await assertSucceeds(setDoc(v(dbPel(), 'r1b'), vastaus({ teksti: undefined, valinta: 'Arvasin' }).constructor === Object ? (({ teksti, ...x }) => x)(vastaus()) : {}));
    for (const [i, o] of [{ url: 'https://x.fi' }, { domain: 'x.fi' }, { vastaus_viestille: 'klippi-muu' }, { vastaanottajaUid: 'joku-muu' }, { teksti: 't'.repeat(201) }, { valinta: 'v'.repeat(61) }, { nakyvyys: 'huoltaja' }, { tyyppi: 'klippi_kuittaus', kuittaus: true }, { vastaus_viestille: 'ei-ole' }, { pelaajaId: PELAAJA_A2_UID }, { jaettu: true }].entries()) await assertFails(setDoc(v(dbPel(), 'x' + i), vastaus(o)));
  });
  it('HUOLTAJA (U8–12): kuittaa/vastaa omalle lapselleen ✓ (klippi_kuittaus + klippi_vastaus), ei url:ia; toisen lapsen klippiin ✗', async () => {
    const h = (o = {}) => vastaus({ lahettajaUid: HUOLTAJA_UID, ...o });
    await assertSucceeds(setDoc(v(dbHuolt(), 'h1'), h({ tyyppi: 'klippi_kuittaus', kuittaus: true, vastaus_viestille: 'klippi-huolt', teksti: undefined }.constructor === Object ? { tyyppi: 'klippi_kuittaus', kuittaus: true, vastaus_viestille: 'klippi-huolt' } : {}))); await assertSucceeds(setDoc(v(dbHuolt(), 'h2'), h({ vastaus_viestille: 'klippi-huolt' })));
    await assertFails(setDoc(v(dbHuolt(), 'h3'), h({ vastaus_viestille: 'klippi-muu', pelaajaId: PELAAJA_A2_UID }))); await assertFails(setDoc(v(dbHuolt(), 'h4'), h({ url: 'https://x.fi', vastaus_viestille: 'klippi-huolt' }))); await assertFails(setDoc(v(dbHuolt(), 'h5'), h({ pelaajaId: PELAAJA_A2_UID })));
    await assertFails(setDoc(v(huoltajaContext().firestore(), 'h6'), h({ lahettajaUid: 'muu-uid', vastaus_viestille: 'klippi-huolt' })));
  });
  it('LUKU: pelaaja lukee OMAN klippinsä (nakyvyys pelaaja), ei toisen pelaajan eikä huoltaja-näkyvyyttä; kysely pelaajaId+nakyvyys toimii', async () => {
    await assertSucceeds(getDoc(v(dbPel(), KID))); await assertFails(getDoc(v(dbPel(), 'klippi-muu'))); await assertFails(getDoc(v(dbPel(), 'klippi-huolt')));
    const q = await assertSucceeds(getDocs(query(collection(dbPel(), 'seurat', SEURA_A, 'viestit'), where('pelaajaId', '==', PELAAJA_UID), where('nakyvyys', '==', 'pelaaja')))); expect(q.docs.map((d) => d.id)).toContain(KID);
    await assertFails(getDoc(v(pelaajaContext(SEURA_B, PELAAJA_B_UID).firestore(), KID)));
  });
  it('SUOSTUMUS (D58): huoltaja lukee lapsen klipin VAIN kun suostumusTila == annettu; ilman → ✗; annettu → ✓ ilman uutta kirjoitusta; pelaajan oma luku ennallaan', async () => {
    await assertSucceeds(getDoc(v(dbHuolt(), 'klippi-huolt'))); await assertSucceeds(getDoc(v(dbHuolt(), KID)));
    for (const tila of ['odottaa', 'pilotti', 'kielletty']) { await seed(tila); await assertFails(getDoc(v(dbHuolt(), 'klippi-huolt'))); await assertFails(getDoc(v(dbHuolt(), KID))); }
    await seed('annettu'); await assertSucceeds(getDoc(v(dbHuolt(), 'klippi-huolt'))); await assertFails(getDoc(v(dbHuolt(), 'klippi-muu')));   // toisen lapsen klippi ✗ (eri huoltajaEmail)
  });
  it('KUITTAUS: lähettäjä, vastaanottaja (vastuuhenkilö) ja johto päivittävät VAIN kuittaus_lause + tila; muu kenttä ✗; lause 121 ✗; väärä tila ✗; muu valmentaja/pelaaja ✗; luettu ennallaan', async () => {
    const lause = { kuittaus_lause: 'Hyvä havainto – sama katse ennen jokaista kosketusta.', tila: 'suljettu' };
    await assertSucceeds(updateDoc(v(dbVp(), KID), lause)); await assertSucceeds(updateDoc(v(dbVal(), KID), { tila: 'suljettu', kuittaus_lause: 'Kiitos!' }));   // VALM_A = vastaanottaja
    await assertSucceeds(updateDoc(v(sihteeriContext(SEURA_A).firestore(), KID), { tila: 'vastattu' })); await assertSucceeds(updateDoc(v(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), KID), { luettu: true }));
    for (const o of [{ ...lause, url: 'https://x.fi' }, { ...lause, saate: 'muutettu' }, { ...lause, nakyvyys: 'henkilokunta' }, { kuittaus_lause: 'x'.repeat(121), tila: 'suljettu' }, { tila: 'lahetetty' }, { tila: 'tuntematon' }, { kuittaus_lause: 5, tila: 'suljettu' }]) await assertFails(updateDoc(v(dbVp(), KID), o));
    await testEnv.withSecurityRulesDisabled(async (c) => { await updateDoc(v(c.firestore(), KID), { vastaanottajaUid: 'vastuu-uid', lahettajaUid: VP_A_UID }); });
    await assertFails(updateDoc(v(valmentajaContext('toinen-valm', SEURA_A).firestore(), KID), lause)); await assertFails(updateDoc(v(dbPel(), KID), lause)); await assertFails(updateDoc(v(huoltajaContext().firestore(), KID), lause)); await assertFails(updateDoc(v(vpContext(SEURA_B).firestore(), KID), lause));
    await assertSucceeds(updateDoc(v(valmentajaContext('vastuu-uid', SEURA_A).firestore(), KID), lause));   // vastuuhenkilö (ei lähettäjä) voi kuitata
  });
  it('VP näkee ketjun (kysely pelaajaId + nakyvyys in [pelaaja,huoltaja]); toisen seuran VP ei; vanhat viestit (ei tyyppiä) toimivat ennallaan', async () => {
    const q = (db) => getDocs(query(collection(db, 'seurat', SEURA_A, 'viestit'), where('pelaajaId', '==', PELAAJA_UID), where('nakyvyys', 'in', ['pelaaja', 'huoltaja'])));
    const s = await assertSucceeds(q(dbVp())); expect(s.size).toBe(2); await assertSucceeds(q(dbVal())); await assertFails(q(vpContext(SEURA_B).firestore()));
    await assertSucceeds(setDoc(v(dbVp(), 'vanha'), { teksti: 'Moi', lahettajaUid: VP_A_UID, vastaanottajaUid: VALM_A_UID, nakyvyys: 'henkilokunta', luettu: false, aika: serverTimestamp() }));
    await assertSucceeds(setDoc(v(dbPel(), 'vanha-pelaaja'), { pelaajaId: PELAAJA_UID, teksti: 'Hei valmentaja', nakyvyys: 'pelaaja', lahettajaUid: 'pel_' + SEURA_A + '_' + PELAAJA_UID, luettu: false, aika: serverTimestamp() }));
  });
  /* ── R6.4 PR 2: pelaajan/huoltajan ketju (luku + vastauksen lukukuittaus) ── */
  it('PR2 · VASTAUKSEN pelaajaId = klipin pelaajaId (vastaus_viestille → get().pelaajaId): oma pelaajaId + toisen pelaajan klippi ✗; oma klippi + toisen pelaajaId ✗ (pelaajan oma token ei riitä)', async () => {
    await assertFails(setDoc(v(dbPel(), 'pa1'), vastaus({ vastaus_viestille: 'klippi-muu' })));                       // oma pelaajaId, toisen klippi
    await assertFails(setDoc(v(dbPel(), 'pa2'), vastaus({ vastaus_viestille: KID, pelaajaId: PELAAJA_A2_UID })));      // oma klippi, toisen pelaajaId (onPelaajaItse ✗ + klipin pelaajaId ≠)
    await assertSucceeds(setDoc(v(dbPel(), 'pa3'), vastaus({ vastaus_viestille: KID })));
  });
  it('PR2 · PELAAJA lukee oman vastauksensa (kysely pelaajaId + nakyvyys pelaaja palauttaa klipin + vastauksen); toisen pelaajan vastausta ei', async () => {
    await assertSucceeds(setDoc(v(dbPel(), 'pv1'), vastaus()));
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(v(c.firestore(), 'muu-vastaus'), { ...vastaus({ pelaajaId: PELAAJA_A2_UID, vastaus_viestille: 'klippi-muu', lahettajaUid: 'x' }), aika: new Date() }); });
    const q = await assertSucceeds(getDocs(query(collection(dbPel(), 'seurat', SEURA_A, 'viestit'), where('pelaajaId', '==', PELAAJA_UID), where('nakyvyys', '==', 'pelaaja')))); const idt = q.docs.map((d) => d.id);
    expect(idt).toContain(KID); expect(idt).toContain('pv1'); expect(idt).not.toContain('muu-vastaus'); await assertFails(getDoc(v(dbPel(), 'muu-vastaus')));
  });
  it('PR2 · HUOLTAJA lukee lapsensa ketjun kahdella yhtäsuuruuskyselyllä (nakyvyys pelaaja + huoltaja); ilman suostumusta ✗ (koko kysely)', async () => {
    const q = (n) => getDocs(query(collection(dbHuolt(), 'seurat', SEURA_A, 'viestit'), where('pelaajaId', '==', PELAAJA_UID), where('nakyvyys', '==', n)));
    const a = await assertSucceeds(q('pelaaja')), b = await assertSucceeds(q('huoltaja')); expect(a.docs.map((d) => d.id)).toContain(KID); expect(b.docs.map((d) => d.id)).toContain('klippi-huolt');
    for (const tila of ['odottaa', 'pilotti']) { await seed(tila); await assertFails(q('pelaaja')); await assertFails(q('huoltaja')); await assertFails(getDoc(v(dbHuolt(), KID))); }   // v3.51: ei suostumusta → kysely JA getDoc ✗ (v3.50:ssä kysely vuoti klipit)
    await seed('annettu'); await assertSucceeds(q('pelaaja'));
  });
  it('PR2 · LUKUKUITTAUS: vastaanottaja (valmentaja) merkitsee pelaajan vastauksen luetuksi (vain `luettu`); muu kenttä ✗; pelaaja/huoltaja/toinen valmentaja ✗; pelaaja näkee luettu:true', async () => {
    await assertSucceeds(setDoc(v(dbPel(), 'lk1'), vastaus()));
    await assertSucceeds(updateDoc(v(dbVal(), 'lk1'), { luettu: true })); await assertFails(updateDoc(v(dbVal(), 'lk1'), { luettu: true, teksti: 'muokattu' })); await assertFails(updateDoc(v(dbVal(), 'lk1'), { luettu: 'kyllä' }));
    await assertFails(updateDoc(v(dbPel(), 'lk1'), { luettu: true })); await assertFails(updateDoc(v(dbHuolt(), 'lk1'), { luettu: true })); await assertFails(updateDoc(v(valmentajaContext('toinen-valm', SEURA_A).firestore(), 'lk1'), { luettu: true }));
    expect((await assertSucceeds(getDoc(v(dbPel(), 'lk1')))).data().luettu).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// v3.54 — S1.1 Käyttöaste: viimeisinKirjautuminen / huoltajaViimeisinKaynti vain palvelimella
// ═══════════════════════════════════════════════════════════════════════════
describe('v3.54 · käyttöaste-aikaleimat pelaajadokumentissa vain palvelimella', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const pel = (ctx, id = PELAAJA_UID) => doc(ctx.firestore(), 'seurat', SEURA_A, 'pelaajat', id);
  const KENTAT = [{ viimeisinKirjautuminen: '2026-10-12' }, { huoltajaViimeisinKaynti: '2026-10-12' }];

  it('kukaan client ei aseta kenttiä: VP, SA, joukkueen valmentaja, pelaaja itse, huoltaja', async () => {
    for (const ctx of [vpContext(SEURA_A), saContext(), valmentajaContext(VALM_A_UID, SEURA_A), pelaajaItseContext(), huoltajaContext()]) {
      for (const k of KENTAT) {
        await assertFails(updateDoc(pel(ctx), k));
        await assertFails(setDoc(pel(ctx), k, { merge: true }));
      }
    }
  });
  it('olemassa olevaa arvoa ei voi muuttaa eikä poistaa (myöskään täydellä set-korvauksella)', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await updateDoc(pel(ctx), { viimeisinKirjautuminen: '2026-10-10', huoltajaViimeisinKaynti: '2026-10-09' }); });
    const vp = vpContext(SEURA_A);
    await assertFails(updateDoc(pel(vp), { viimeisinKirjautuminen: '2026-10-12' }));
    await assertFails(updateDoc(pel(vp), { huoltajaViimeisinKaynti: deleteField() }));
    await assertFails(updateDoc(pel(saContext()), { viimeisinKirjautuminen: deleteField() }));
    await assertFails(setDoc(pel(vp), { etunimi: 'Korvattu', joukkueet: [JOUKKUE_A1] }));   // korvaus pudottaisi kentät
  });
  it('muut kentät päivittyvät edelleen, myös kun aikaleimat ovat dokumentissa muuttumattomina', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await updateDoc(pel(ctx), { viimeisinKirjautuminen: '2026-10-10' }); });
    await assertSucceeds(updateDoc(pel(vpContext(SEURA_A)), { etunimi: 'Uusi' }));
    await assertSucceeds(setDoc(pel(vpContext(SEURA_A)), { etunimi: 'Uusi2' }, { merge: true }));
    await assertSucceeds(updateDoc(pel(pelaajaItseContext()), { xp: 5, streak: 2, streak_paivitetty: '2026-10-12' }));   // pelaajan oma pelillistys ennallaan
  });
  it('luonti: kentät kiellettyjä (VP ja SA); ilman kenttiä sallittu', async () => {
    const uusi = (ctx, id) => doc(ctx.firestore(), 'seurat', SEURA_A, 'pelaajat', id);
    const pohja = { etunimi: 'U', sukunimi: 'P', joukkueet: [JOUKKUE_A1] };
    await assertSucceeds(setDoc(uusi(vpContext(SEURA_A), 'k1'), pohja));
    await assertFails(setDoc(uusi(vpContext(SEURA_A), 'k2'), { ...pohja, viimeisinKirjautuminen: '2026-10-12' }));
    await assertFails(setDoc(uusi(saContext(), 'k3'), { ...pohja, huoltajaViimeisinKaynti: '2026-10-12' }));
  });
  it('koosteet: pelaaja ja huoltaja eivät lue käyttöastelukuja (kooste, kooste_joukkue); johto lukee', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'seurat', SEURA_A, 'kooste', '2026-W42'), { vk: '2026-W42', versio: 2, joukkueet: { [JOUKKUE_A1]: { n_aktiivinen_30: 3 } } });
    });
    const k = (ctx) => doc(ctx.firestore(), 'seurat', SEURA_A, 'kooste', '2026-W42');
    await assertFails(getDoc(k(pelaajaItseContext()))); await assertFails(getDoc(k(huoltajaContext())));
    await assertSucceeds(getDoc(k(vpContext(SEURA_A))));
  });
});

// ═══ Huoltajakutsu: huoltajakutsut + huoltajakutsu_rajat ovat VAIN Admin SDK:lle (ei Rules-match → oletus kielletty; ei client-pääsyä kenellekään, SA mukaan lukien) ═══
describe('Huoltajakutsu · huoltajakutsut / huoltajakutsu_rajat: ei client-pääsyä', () => {
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => { const db = ctx.firestore(); await setDoc(doc(db, 'huoltajakutsut', 'abc'), { seuraId: SEURA_A, pelaajaId: PELAAJA_UID, vanhenee: 1 }); await setDoc(doc(db, 'huoltajakutsu_rajat', 'abc'), { pyynnot: [1] }); });
  });
  it('kukaan client ei lue eikä kirjoita (SA, VP, valmentaja, pelaaja, huoltaja, anonyymi)', async () => {
    const kaikki = [saContext(), vpContext(SEURA_A), valmentajaContext(VALM_A_UID, SEURA_A), pelaajaItseContext(), huoltajaContext(), unauthContext()];
    for (const c of kaikki) {
      const db = c.firestore();
      for (const kol of ['huoltajakutsut', 'huoltajakutsu_rajat']) {
        await assertFails(getDoc(doc(db, kol, 'abc'))); await assertFails(getDocs(collection(db, kol)));
        await assertFails(setDoc(doc(db, kol, 'uusi'), { seuraId: SEURA_A })); await assertFails(updateDoc(doc(db, kol, 'abc'), { avauksia: 0 })); await assertFails(deleteDoc(doc(db, kol, 'abc')));
      }
    }
  });
});

describe('v3.57 · kalenteri_tilaukset (K35-7a, D190): vain palvelin — kukaan asiakas ei lue eikä kirjoita', () => {
  const T = (db, id) => doc(db, 'kalenteri_tilaukset', id || 'abc123');
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(T(c.firestore()), { seuraId: SEURA_A, pelaajaId: PELAAJA_UID, tilaajaUid: 'x', mitatoity: false }); }); });
  it('SA, VP, valmentaja, huoltaja, pelaaja ja anonyymi: get ✗ ja create/update/delete ✗; dokumentti säilyy', async () => {
    const kontekstit = [saContext(), vpContext(SEURA_A), valmentajaContext(VALM_A_UID, SEURA_A), huoltajaContext(), pelaajaContext(SEURA_A, PELAAJA_UID), anonContext()];
    for (const c of kontekstit) {
      const db = c.firestore();
      await assertFails(getDoc(T(db))); await assertFails(getDocs(collection(db, 'kalenteri_tilaukset'))); await assertFails(setDoc(T(db, 'uusi'), { seuraId: SEURA_A, mitatoity: false })); await assertFails(updateDoc(T(db), { mitatoity: true })); await assertFails(deleteDoc(T(db)));
    }
    let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(T(c.firestore()))).data(); }); expect(d.mitatoity).toBe(false);
  });
});

describe('v3.58 · kalenteri: seuran tauko vain johto; joukkueen vapaa / erikoisohjelma oma joukkue (K35-6d, D240/D241)', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const kal = (db, id) => doc(db, 'seurat', SEURA_A, 'kalenteri', id);
  const ev = (o) => Object.assign({ luoja_uid: VALM_A_UID, nimi: 'X', alkaa: new Date('2026-10-21T00:00:00+03:00'), paattyy: new Date('2026-10-23T23:59:00+03:00'), koko_paiva: true, poistettu: false }, o);
  const V = () => valmentajaContext(VALM_A_UID, SEURA_A).firestore(), JOHTO = () => vpContext(SEURA_A).firestore();
  it('valmentaja EI luo seuran taukoa (ilman joukkuetta eikä joukkueeseen rajattuna; myös aliakset tauko/loma ja kirjoitusasun variantit); johto ja SA luo', async () => {
    for (const t of ['seuran_tauko', 'tauko', 'loma', 'Seuran_Tauko', ' tauko ']) { await assertFails(setDoc(kal(V(), 'st_' + t.trim()), ev({ tyyppi: t }))); await assertFails(setDoc(kal(V(), 'st2_' + t.trim()), ev({ tyyppi: t, joukkue: null }))); await assertFails(setDoc(kal(V(), 'st3_' + t.trim()), ev({ tyyppi: t, joukkue: JOUKKUE_A1, joukkueet: [JOUKKUE_A1] }))); }
    await assertSucceeds(setDoc(kal(JOHTO(), 'st_johto'), ev({ tyyppi: 'seuran_tauko' }))); await assertSucceeds(setDoc(kal(saContext().firestore(), 'st_sa'), ev({ tyyppi: 'seuran_tauko' }))); await assertSucceeds(setDoc(kal(sihteeriContext(SEURA_A).firestore(), 'st_sih'), ev({ tyyppi: 'seuran_tauko' })));
  });
  it('valmentaja EI muokkaa eikä muuta vanhaa seuran taukoa (update tarkistaa vanhan ja uuden dokumentin)', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(kal(c.firestore(), 'tauko1'), ev({ tyyppi: 'seuran_tauko' })); await setDoc(kal(c.firestore(), 'harj1'), ev({ tyyppi: 'harjoitus', koko_paiva: false, joukkue: JOUKKUE_A1 })); await setDoc(kal(c.firestore(), 'harj_ilman'), ev({ tyyppi: 'harjoitus', koko_paiva: false })); await setDoc(kal(c.firestore(), 'harj_oma2'), ev({ tyyppi: 'harjoitus', koko_paiva: false, joukkue: JOUKKUE_A1 })); });
    await assertFails(updateDoc(kal(V(), 'tauko1'), { nimi: 'Muokattu' })); await assertFails(updateDoc(kal(V(), 'harj_ilman'), { tyyppi: 'seuran_tauko' })); await assertFails(updateDoc(kal(V(), 'harj1'), { tyyppi: 'seuran_tauko' }));   // seuran_tauko kokonaan vain johto (myös oman joukkueen rajaus); valmentajan joukkuetauko = joukkueen_vapaa
    await assertSucceeds(updateDoc(kal(JOHTO(), 'harj1'), { tyyppi: 'seuran_tauko' })); await assertFails(deleteDoc(kal(V(), 'tauko1')));
    await assertSucceeds(updateDoc(kal(JOHTO(), 'tauko1'), { nimi: 'Syysloma' })); await assertSucceeds(updateDoc(kal(V(), 'harj_oma2'), { nimi: 'Treeni' }));   // tavallinen tapahtuma ennallaan
  });
  it('valmentaja luo joukkueen vapaan ja erikoisohjelman OMALLE joukkueelle; ei toiselle joukkueelle; joukkue pakollinen', async () => {
    for (const t of ['joukkueen_vapaa', 'erikoisohjelma']) {
      await assertSucceeds(setDoc(kal(V(), 'oma_' + t), ev({ tyyppi: t, joukkue: JOUKKUE_A1, joukkue_nimi: 'FCL U12', joukkueet: [JOUKKUE_A1], laji: 'leiri' })));
      await assertFails(setDoc(kal(V(), 'toinen_' + t), ev({ tyyppi: t, joukkue: JOUKKUE_A2, joukkueet: [JOUKKUE_A2] }))); await assertFails(setDoc(kal(V(), 'ei_' + t), ev({ tyyppi: t }))); await assertFails(setDoc(kal(V(), 'null_' + t), ev({ tyyppi: t, joukkue: null }))); await assertFails(setDoc(kal(V(), 'tyhja_' + t), ev({ tyyppi: t, joukkue: '' })));
      await assertFails(setDoc(kal(JOHTO(), 'johto_ilman_' + t), ev({ tyyppi: t })));   // joukkue pakollinen johdollekin
    }
  });
  it('johto ja SA voivat kaikki: vapaa/erikoisohjelma mille tahansa joukkueelle; talenttivalmentaja kaikille joukkueille; seuran_tauko ei valmentajalle edes oman joukkueen rajauksella', async () => {
    for (const t of ['joukkueen_vapaa', 'erikoisohjelma']) { await assertSucceeds(setDoc(kal(JOHTO(), 'j2_' + t), ev({ tyyppi: t, joukkue: JOUKKUE_A2 }))); await assertSucceeds(setDoc(kal(saContext().firestore(), 'sa_' + t), ev({ tyyppi: t, joukkue: JOUKKUE_A2 }))); await assertSucceeds(setDoc(kal(talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore(), 'tv_' + t), ev({ tyyppi: t, joukkue: JOUKKUE_A2, luoja_uid: 'talval-fcl-001' }))); }
    await assertFails(setDoc(kal(V(), 'st_oma'), ev({ tyyppi: 'seuran_tauko', joukkue: JOUKKUE_A1 }))); await assertFails(setDoc(kal(V(), 'st_toinen'), ev({ tyyppi: 'seuran_tauko', joukkue: JOUKKUE_A2 }))); await assertFails(setDoc(kal(talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore(), 'st_tv'), ev({ tyyppi: 'seuran_tauko', joukkue: JOUKKUE_A1, luoja_uid: 'talval-fcl-001' })));
  });
  it('valmentaja ei siirrä omaa vapaata toiselle joukkueelle eikä muokkaa toisen joukkueen vapaata; oman muokkaus ✓; poisto vain johto (ennallaan)', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(kal(c.firestore(), 'oma'), ev({ tyyppi: 'joukkueen_vapaa', joukkue: JOUKKUE_A1 })); await setDoc(kal(c.firestore(), 'vieras'), ev({ tyyppi: 'joukkueen_vapaa', joukkue: JOUKKUE_A2 })); });
    await assertSucceeds(updateDoc(kal(V(), 'oma'), { paattyy: new Date('2026-10-25T23:59:00+03:00') })); await assertFails(updateDoc(kal(V(), 'oma'), { joukkue: JOUKKUE_A2 })); await assertFails(updateDoc(kal(V(), 'vieras'), { nimi: 'Y' })); await assertFails(deleteDoc(kal(V(), 'oma')));
  });
  it('muut tyypit ennallaan: valmentaja luo harjoituksen, ottelun ja palaverin kuten ennen; pelaaja/huoltaja ei kirjoita', async () => {
    for (const t of ['harjoitus', 'ottelu', 'valmentajapalaveri']) await assertSucceeds(setDoc(kal(V(), 'p_' + t), ev({ tyyppi: t, koko_paiva: false, joukkue: JOUKKUE_A1 })));
    await assertFails(setDoc(kal(pelaajaContext(SEURA_A, PELAAJA_UID).firestore(), 'p_x'), ev({ tyyppi: 'joukkueen_vapaa', joukkue: JOUKKUE_A1 }))); await assertFails(setDoc(kal(huoltajaContext().firestore(), 'h_x'), ev({ tyyppi: 'harjoitus' })));
  });
});

describe('v3.59 · pelaajat/{pid}/kooste (K35-6f harjoituskertymä): henkilökunta lukee, vain palvelin kirjoittaa', () => {
  const K = (db, pid) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid || PELAAJA_UID, 'kooste', 'kertyma_2026-27');
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); await testEnv.withSecurityRulesDisabled(async (c) => { for (const pid of [PELAAJA_UID, PELAAJA_A2_UID]) await setDoc(K(c.firestore(), pid), { kausi: '2026-27', versio: 1, viikot: { '2026-W42': { treeni: { paik: 1 } } } }); }); });
  it('lukee: SA ✓, VP/johto ✓, talenttivalmentaja ✓, oman joukkueen valmentaja ✓ (oma pelaaja); toisen joukkueen valmentaja ✗ (toisen joukkueen pelaaja)', async () => {
    await assertSucceeds(getDoc(K(saContext().firestore()))); await assertSucceeds(getDoc(K(vpContext(SEURA_A).firestore()))); await assertSucceeds(getDoc(K(vpContext(SEURA_A).firestore(), PELAAJA_A2_UID))); await assertSucceeds(getDoc(K(talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore(), PELAAJA_A2_UID)));
    await assertSucceeds(getDoc(K(valmentajaContext(VALM_A_UID, SEURA_A).firestore()))); await assertFails(getDoc(K(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), PELAAJA_A2_UID)));
  });
  it('pelaaja (itse), huoltaja, toisen seuran VP ja anonyymi eivät lue suoraan (callable haePelaajanKertyma)', async () => {
    await assertFails(getDoc(K(pelaajaContext(SEURA_A, PELAAJA_UID).firestore()))); await assertFails(getDoc(K(huoltajaContext().firestore()))); await assertFails(getDoc(K(vpContext(SEURA_B).firestore()))); await assertFails(getDoc(K(anonContext().firestore())));
  });
  it('kirjoitus ✗ kaikilta (SA, VP, valmentaja, pelaaja, huoltaja) — create, update, delete; dokumentti säilyy', async () => {
    for (const c of [saContext(), vpContext(SEURA_A), valmentajaContext(VALM_A_UID, SEURA_A), pelaajaContext(SEURA_A, PELAAJA_UID), huoltajaContext()]) { const db = c.firestore(); await assertFails(setDoc(K(db, 'uusi_p'), { viikot: {} })); await assertFails(updateDoc(K(db), { versio: 2 })); await assertFails(deleteDoc(K(db))); }
    let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(K(c.firestore()))).data(); }); expect(d.versio).toBe(1);
  });
});

describe('v3.60 · kooste/{id} read: talenttivalmentaja (oma seura) lukee kaikkien joukkueiden pelaajat; toisen joukkueen valmentaja ei; toisen seuran talenttivalmentaja ei', () => {
  const K = (db, pid) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid, 'kooste', 'kertyma_2026-27');
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); await testEnv.withSecurityRulesDisabled(async (c) => { for (const pid of [PELAAJA_UID, PELAAJA_A2_UID]) await setDoc(K(c.firestore(), pid), { versio: 1, viikot: {} }); }); });
  it('talenttivalmentaja ✓ molempien joukkueiden pelaajat; valmentaja ✗ toisen joukkueen pelaaja; toisen seuran talenttivalmentaja ✗', async () => {
    const tv = talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore();
    await assertSucceeds(getDoc(K(tv, PELAAJA_UID))); await assertSucceeds(getDoc(K(tv, PELAAJA_A2_UID)));
    await assertFails(getDoc(K(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), PELAAJA_A2_UID)));
    await assertFails(getDoc(K(talenttivalmentajaContext('talval-b-001', SEURA_B).firestore(), PELAAJA_UID)));
  });
});

describe('v3.61 · K35-6c (D196): ryhmän VASTAAVA (ryhmat.vastuu_uid) muokkaa ja poistaa ryhmän tapahtumia; ryhmäkenttä vastuu_uid', () => {
  const RID = 'maalivahdit', RID2 = 'talentit', VAST_UID = 'valm-vastaava-001', MUU_UID = 'valm-muu-001', LUOJA_UID = VP_A_UID, EV = 'ev-v-1';
  const ryhmaDokki = (o = {}) => ({ nimi: 'Maalivahdit', tyyppi: 'lista', pelaajat_id: ['p1', 'p2'], valmentajat: [VAST_UID, MUU_UID], vastuu_uid: VAST_UID, aktiivinen: true, luoja_uid: LUOJA_UID, luotu: new Date(), muokattu: new Date(), ...o });
  const ev = (o = {}) => ({ nimi: 'Maalivahtiharjoitus', tyyppi: 'harjoitus', luoja_uid: LUOJA_UID, poistettu: false, kohde: { tyyppi: 'ryhma', ryhma_id: RID, ryhma_nimi: 'Maalivahdit' }, pelaajat_id: ['p1', 'p2'], ...o });
  const k = (db, id = EV) => doc(db, 'seurat', SEURA_A, 'kalenteri', id);
  const dbV = () => valmentajaContext(VAST_UID, SEURA_A).firestore(), dbMuu = () => valmentajaContext(MUU_UID, SEURA_A).firestore();
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { const f = c.firestore();
      await setDoc(doc(f, 'seurat', SEURA_A, 'ryhmat', RID), ryhmaDokki()); await setDoc(doc(f, 'seurat', SEURA_A, 'ryhmat', RID2), ryhmaDokki({ nimi: 'Talentit', vastuu_uid: MUU_UID }));
      await setDoc(k(f), ev()); await setDoc(k(f, 'ev-talentit'), ev({ kohde: { tyyppi: 'ryhma', ryhma_id: RID2, ryhma_nimi: 'Talentit' } })); await setDoc(k(f, 'ev-joukkue'), ev({ kohde: { tyyppi: 'joukkue' } })); await setDoc(k(f, 'ev-ei-vastuuta'), ev({ kohde: { tyyppi: 'ryhma', ryhma_id: 'ei-vastuuta' } }));
      const { vastuu_uid, ...ilmanVastuuta } = ryhmaDokki({ valmentajat: [VAST_UID] }); await setDoc(doc(f, 'seurat', SEURA_A, 'ryhmat', 'ei-vastuuta'), ilmanVastuuta); });
  });
  it('vastaava (ei luoja) päivittää KOKONAAN omaa ryhmänsä tapahtumaa: nimi, aika, paikka, tila + soft-delete (poistettu)', async () => {
    await assertSucceeds(updateDoc(k(dbV()), { nimi: 'MV-treeni (muokattu)', paikka: 'Halli 2', tila: 'suunniteltu', alkaa: new Date(), paivitetty: serverTimestamp(), muokkaaja_uid: VAST_UID }));
    await assertSucceeds(updateDoc(k(dbV()), { poistettu: true, poistettu_uid: VAST_UID, paivitetty: serverTimestamp(), muokkaaja_uid: VAST_UID }));
    await assertSucceeds(updateDoc(k(dbV()), { pelaajat_id: ['p1'], jaadytetty: '2026-11-03T18:00:00.000Z', lasnaolo_kooste: { paikalla: 1, myohassa: 0, poissa: 0 }, paivitetty: serverTimestamp() }));   // v3.47-kentät yhä sallittuja
  });
  it('ryhmän MUU valmentaja (ei vastaava, ei luoja) EI saa nimeä/aikaa/poistoa — vain v3.47-kokoonpano- ja läsnäolokentät kuten ennen', async () => {
    for (const o of [{ nimi: 'Kaapattu' }, { poistettu: true }, { alkaa: new Date() }, { paikka: 'x' }]) await assertFails(updateDoc(k(dbMuu()), { paivitetty: serverTimestamp(), ...o }));
    await assertSucceeds(updateDoc(k(dbMuu()), { pelaajat_id: ['p1', 'p2', 'p3'], paivitetty: serverTimestamp(), muokkaaja_uid: MUU_UID }));
  });
  it('vastaava EI voi siirtää tapahtumaa toiseen ryhmään tai joukkueeseen eikä vaihtaa luojaa; toisen ryhmän / joukkue- / vastuuttoman ryhmän tapahtumaan ei oikeutta', async () => {
    for (const o of [{ kohde: { tyyppi: 'ryhma', ryhma_id: RID2 } }, { kohde: { tyyppi: 'joukkue' } }, { kohde: { tyyppi: 'ryhma', ryhma_id: 'ei-ole' } }, { luoja_uid: VAST_UID }]) await assertFails(updateDoc(k(dbV()), { paivitetty: serverTimestamp(), ...o }));
    for (const id of ['ev-talentit', 'ev-joukkue', 'ev-ei-vastuuta']) await assertFails(updateDoc(k(dbV(), id), { nimi: 'Kaapattu', paivitetty: serverTimestamp() }));   // vastaava on RID:n, ei RID2:n; joukkueeseen/vastuuttomaan ei erityisoikeutta
  });
  it('toinen vastaava (RID2) ei muokkaa RID:n tapahtumaa; toisen seuran valmentaja ✗; pelaaja ✗; johto ja luoja ennallaan ✓', async () => {
    await assertFails(updateDoc(k(valmentajaContext(MUU_UID, SEURA_A).firestore()), { nimi: 'x', paivitetty: serverTimestamp() })); await assertSucceeds(updateDoc(k(valmentajaContext(MUU_UID, SEURA_A).firestore(), 'ev-talentit'), { nimi: 'Talentit muokattu', paivitetty: serverTimestamp() }));
    await assertFails(updateDoc(k(valmentajaContext(VAST_UID, SEURA_B).firestore()), { nimi: 'x', paivitetty: serverTimestamp() })); await assertFails(updateDoc(k(pelaajaItseContext().firestore()), { nimi: 'x' }));
    await assertSucceeds(updateDoc(k(vpContext(SEURA_A).firestore()), { nimi: 'VP muokkasi', paivitetty: serverTimestamp() }));
  });
  it('fysioterapeutti/testivastaava (ei valmennusrooli) ei saa vastaavan oikeutta vaikka vastuu_uid täsmäisi', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', SEURA_A, 'ryhmat', RID), ryhmaDokki({ valmentajat: ['fyt-1', MUU_UID], vastuu_uid: 'fyt-1' })); });
    await assertFails(updateDoc(k(fysioterapeuttiContext('fyt-1', SEURA_A).firestore()), { nimi: 'x', paivitetty: serverTimestamp() }));
  });
  it('ryhmädokumentti: vastuu_uid valinnainen; jos annettu, pitää olla valmentajat[]:ssä; ei-merkkijono ✗; ilman kenttää kuten ennen', async () => {
    const r = (db, id) => doc(db, 'seurat', SEURA_A, 'ryhmat', id), uusi = (o = {}) => ({ nimi: 'Uusi', tyyppi: 'lista', pelaajat_id: [], valmentajat: [VAST_UID], aktiivinen: true, luoja_uid: VP_A_UID, luotu: serverTimestamp(), muokattu: serverTimestamp(), ...o });
    await assertSucceeds(setDoc(r(vpContext(SEURA_A).firestore(), 'n1'), uusi({ vastuu_uid: VAST_UID }))); await assertSucceeds(setDoc(r(vpContext(SEURA_A).firestore(), 'n2'), uusi()));
    await assertFails(setDoc(r(vpContext(SEURA_A).firestore(), 'n3'), uusi({ vastuu_uid: 'ei-valmentajissa' }))); await assertFails(setDoc(r(vpContext(SEURA_A).firestore(), 'n4'), uusi({ vastuu_uid: 7 }))); await assertFails(setDoc(r(vpContext(SEURA_A).firestore(), 'n5'), uusi({ vastuu_uid: null })));
    await assertSucceeds(updateDoc(r(vpContext(SEURA_A).firestore(), RID), { vastuu_uid: MUU_UID, muokattu: serverTimestamp() })); await assertFails(updateDoc(r(vpContext(SEURA_A).firestore(), RID), { vastuu_uid: 'ulkopuolinen', muokattu: serverTimestamp() }));
  });
});

describe('v3.62 · seurat/{sid}/salaiset/{dokId}: server-only — mikään selain ei lue eikä kirjoita (valmentaja, johto, SA, pelaaja, huoltaja)', () => {
  const polku = (db, sid = SEURA_A) => doc(db, 'seurat', sid, 'salaiset', 'integraatiot');
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(polku(c.firestore()), { taso_api_key: 'SALAINEN-AVAIN-123' }); });
  });
  it('LUKU: valmentaja ✗, talenttivalmentaja ✗, johto (VP) ✗, SA ✗, seurasihteeri ✗, pelaaja ✗, huoltaja ✗, toisen seuran VP ✗, kirjautumaton ✗ — dokumentti ei vuoda kenellekään', async () => {
    for (const [nimi, db] of [['valmentaja', valmentajaContext(VALM_A_UID, SEURA_A).firestore()], ['talenttivalmentaja', talenttivalmentajaContext('tv-1', SEURA_A).firestore()], ['VP', vpContext(SEURA_A).firestore()], ['SA', saContext().firestore()], ['sihteeri', sihteeriContext(SEURA_A).firestore()],
      ['pelaaja', pelaajaItseContext().firestore()], ['huoltaja', huoltajaContext().firestore()], ['toisen seuran VP', vpContext(SEURA_B).firestore()], ['kirjautumaton', unauthContext().firestore()]]) { await assertFails(getDoc(polku(db))); void nimi; }
  });
  it('KIRJOITUS: create/update/delete ✗ kaikilta (myös SA ja johto) — avain asetetaan vain callablella (Admin SDK)', async () => {
    for (const db of [valmentajaContext(VALM_A_UID, SEURA_A).firestore(), vpContext(SEURA_A).firestore(), saContext().firestore(), sihteeriContext(SEURA_A).firestore(), pelaajaItseContext().firestore()]) {
      await assertFails(setDoc(polku(db), { taso_api_key: 'x' })); await assertFails(updateDoc(polku(db), { taso_api_key: 'x' })); await assertFails(deleteDoc(polku(db)));
      await assertFails(setDoc(doc(db, 'seurat', SEURA_A, 'salaiset', 'muu'), { a: 1 }));   // mikä tahansa dokumentti salaiset-kokoelmassa
    }
  });
  it('LIST/kysely ✗ (koko kokoelma ja collectionGroup); seura-dokin lukeminen toimii ennallaan (taso_club_id + taso_avain_asetettu), mutta avain ei ole siellä', async () => {
    await assertFails(getDocs(collection(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'seurat', SEURA_A, 'salaiset'))); await assertFails(getDocs(collection(vpContext(SEURA_A).firestore(), 'seurat', SEURA_A, 'salaiset')));
    await assertSucceeds(getDoc(doc(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'seurat', SEURA_A)));
  });
  it('Admin SDK (rules disabled) lukee ja kirjoittaa edelleen — palvelin toimii', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { const s = await getDoc(polku(c.firestore())); expect(s.data().taso_api_key).toBe('SALAINEN-AVAIN-123'); await updateDoc(polku(c.firestore()), { taso_api_key: 'uusi' }); });
  });
});

describe('v3.63 · viestit klippi: kohde {tyyppi:ryhma} (klippi ryhmälle) + lahde (oma videoklippi -varaus)', () => {
  const RID = 'maalivahdit', RID_POIS = 'arkisto', VAST_UID = 'valm-vastaava-063', OMA_UID = 'valm-oma-063', MUU_UID = 'valm-muu-063', ISO = new Date('2026-11-04T07:00:00Z');
  const v = (db, id) => doc(db, 'seurat', SEURA_A, 'viestit', id);
  const klippi = (o = {}) => ({ tyyppi: 'klippi', url: 'https://app.veo.co/matches/x/clip/y?t=12', domain: 'app.veo.co', mediatyyppi: 'video', kohta_s: 12, klippityyppi: 'onnistui', kysymys: 'Mitä näit?', klippi_id: 'kl-r1', pelaajaId: PELAAJA_UID, nakyvyys: 'pelaaja',
    vastaanottajaUid: VAST_UID, lahettajaUid: VAST_UID, fromRole: 'valmentaja', tila: 'lahetetty', nakyva_alkaen: ISO, luettu: false, aika: serverTimestamp(), lahde: 'linkki', kohde: { tyyppi: 'ryhma', ryhma_id: RID, nimi: 'Maalivahdit' }, ...o });
  const ryhma = (o = {}) => ({ nimi: 'Maalivahdit', tyyppi: 'lista', pelaajat_id: [PELAAJA_UID], valmentajat: [VAST_UID, OMA_UID], vastuu_uid: VAST_UID, aktiivinen: true, luoja_uid: VP_A_UID, luotu: new Date(), muokattu: new Date(), ...o });
  const dbVast = () => valmentajaContext(VAST_UID, SEURA_A).firestore(), dbOma = () => valmentajaContext(OMA_UID, SEURA_A).firestore(), dbMuu = () => valmentajaContext(MUU_UID, SEURA_A).firestore(), dbVp = () => vpContext(SEURA_A).firestore();
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { const f = c.firestore();
      await setDoc(doc(f, 'seurat', SEURA_A, 'ryhmat', RID), ryhma()); await setDoc(doc(f, 'seurat', SEURA_A, 'ryhmat', RID_POIS), ryhma({ nimi: 'Arkisto', aktiivinen: false })); });
  });
  it('RYHMÄKLIPPI: ryhmän vastaava, ryhmän oma valmentaja, ryhmän ulkopuolinen valmentaja (UI rajaa joukkueen mukaan) ja VP luovat klipin kohde ryhmä; sama klippi_id monelle pelaajalle', async () => {
    await assertSucceeds(setDoc(v(dbVast(), 'r1'), klippi())); await assertSucceeds(setDoc(v(dbOma(), 'r2'), klippi({ vastaanottajaUid: OMA_UID, lahettajaUid: OMA_UID })));
    await assertSucceeds(setDoc(v(dbMuu(), 'r3'), klippi({ vastaanottajaUid: MUU_UID, lahettajaUid: MUU_UID }))); await assertSucceeds(setDoc(v(dbVp(), 'r4'), klippi({ vastaanottajaUid: VP_A_UID, lahettajaUid: VP_A_UID })));
    await assertSucceeds(setDoc(v(dbVast(), 'r5'), klippi({ pelaajaId: PELAAJA_A2_UID })));   // sama klippi_id, toinen pelaaja — oma ketju
  });
  it('KOHDE-VALIDOINTI: olematon ryhmä ✗ · arkistoitu (aktiivinen:false) ✗ · nimi ei täsmää ryhmädokumenttiin ✗ · ylimääräinen kenttä ✗ · puuttuva kenttä ✗ · tyyppi≠ryhma ✗ · ei map ✗', async () => {
    const k = (o) => klippi({ kohde: { tyyppi: 'ryhma', ryhma_id: RID, nimi: 'Maalivahdit', ...o } });
    await assertFails(setDoc(v(dbVast(), 'a1'), k({ ryhma_id: 'ei-ole' }))); await assertFails(setDoc(v(dbVast(), 'a2'), k({ ryhma_id: RID_POIS, nimi: 'Arkisto' }))); await assertFails(setDoc(v(dbVast(), 'a3'), k({ nimi: 'Kaapattu nimi' })));
    await assertFails(setDoc(v(dbVast(), 'a4'), k({ extra: 1 }))); await assertFails(setDoc(v(dbVast(), 'a5'), klippi({ kohde: { tyyppi: 'ryhma', ryhma_id: RID } }))); await assertFails(setDoc(v(dbVast(), 'a6'), k({ tyyppi: 'joukkue' })));
    await assertFails(setDoc(v(dbVast(), 'a7'), klippi({ kohde: 'maalivahdit' }))); await assertFails(setDoc(v(dbVast(), 'a8'), k({ nimi: 'x'.repeat(61) })));
  });
  it('ROOLI: ryhmäkohteella vain SA / johto / ryhmän valmentaja / valmentaja-rooli; testivastaava ja fysioterapeutti ✗ (yksittäinen klippi ilman kohdetta ennallaan); pelaaja ja huoltaja eivät luo klippiä', async () => {
    const tv = testivastaavaContext(SEURA_A).firestore(), fy = fysioterapeuttiContext('fysio-063', SEURA_A).firestore(), tal = talenttivalmentajaContext('tal-063', SEURA_A).firestore();
    await assertFails(setDoc(v(tv, 'o1'), klippi({ lahettajaUid: TESTI_UID })));
    await assertFails(setDoc(v(fy, 'o2'), klippi({ lahettajaUid: 'fysio-063' }))); await assertSucceeds(setDoc(v(tal, 'o3'), klippi({ lahettajaUid: 'tal-063' })));
    await assertFails(setDoc(v(pelaajaItseContext().firestore(), 'o4'), klippi())); await assertFails(setDoc(v(huoltajaContext().firestore(), 'o5'), klippi()));
    const { kohde, ...ilman } = klippi({ lahettajaUid: 'fysio-063' }); await assertSucceeds(setDoc(v(fy, 'o6'), ilman));   // ennallaan: ilman ryhmäkohdetta kuten v3.50
    await assertSucceeds(setDoc(v(saContext().firestore(), 'o7'), klippi({ lahettajaUid: SA_UID })));
  });
  it('TOISEN SEURAN ryhmä ✗: kohde viittaa ryhmään, jota ei ole OMASSA seurassa (ryhmädokumentti haetaan lähettäjän seurasta)', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'seurat', SEURA_B, 'ryhmat', 'vain-b'), ryhma({ nimi: 'B-ryhmä' })); });
    await assertFails(setDoc(v(dbVast(), 'x1'), klippi({ kohde: { tyyppi: 'ryhma', ryhma_id: 'vain-b', nimi: 'B-ryhmä' } })));
  });
  it('LAHDE: lahde "linkki" ✓ ja puuttuva ✓ (vanhat klipit); "oma_video" ✗ (klippilataus v2 ei vielä); muu arvo ✗', async () => {
    await assertSucceeds(setDoc(v(dbVast(), 'l1'), klippi({ lahde: 'linkki' }))); const { lahde, ...ilman } = klippi(); await assertSucceeds(setDoc(v(dbVast(), 'l2'), ilman));
    await assertFails(setDoc(v(dbVast(), 'l3'), klippi({ lahde: 'oma_video' }))); await assertFails(setDoc(v(dbVast(), 'l4'), klippi({ lahde: 'muu' }))); await assertFails(setDoc(v(dbVast(), 'l5'), klippi({ lahde: null })));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// v3.64 · kehitystyöpöytä 22 B1 (D98/D107): ydinvahvuus.alue, jaksofokus.reitti.loppu, joukkueet.pelimuodot
// ═══════════════════════════════════════════════════════════════════════════
describe('v3.64 · pelaajat: ydinvahvuus.alue {x,y,w,h} + asetti_uid + asetettu_pvm', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const ref = (db, pid = PELAAJA_UID) => doc(db, 'seurat', SEURA_A, 'pelaajat', pid);
  const ALUE = { x: 28, y: 44, w: 44, h: 32 };
  const kirj = (uid, alue = ALUE, lisa = {}) => Object.assign({ 'ydinvahvuus.alue': alue, 'ydinvahvuus.asetti_uid': uid, 'ydinvahvuus.asetettu_pvm': '2026-10-14' }, lisa);
  const lue = async (pid = PELAAJA_UID) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(ref(c.firestore(), pid))).data(); }); return d; };

  it('KIRJOITTAJAT: SA, VP, talenttivalmentaja ja oman joukkueen valmentaja asettavat alueen (asetti_uid = oma uid)', async () => {
    for (const [ctx, uid] of [[saContext(), SA_UID], [vpContext(SEURA_A), VP_A_UID], [talenttivalmentajaContext('talval-fcl-001', SEURA_A), 'talval-fcl-001'], [valmentajaContext(VALM_A_UID, SEURA_A), VALM_A_UID]]) {
      await assertSucceeds(updateDoc(ref(ctx.firestore()), kirj(uid)));
      expect((await lue()).ydinvahvuus).toMatchObject({ alue: ALUE, asetti_uid: uid, asetettu_pvm: '2026-10-14' });
    }
  });
  it('PR B (D172–D174): alue_avain ydinvahvuuden sisaruskenttänä — valmentaja ✓, VP ✓, pelaaja ✗ (alueen muutos); pelimuodot kirjoitetaan joukkuedokkiin (v3.64) samalla oikeudella; Rules ennallaan', async () => {
    for (const [ctx, uid] of [[vpContext(SEURA_A), VP_A_UID], [valmentajaContext(VALM_A_UID, SEURA_A), VALM_A_UID]]) {
      await assertSucceeds(updateDoc(ref(ctx.firestore()), kirj(uid, { x: 25, y: 35, w: 50, h: 61 }, { 'ydinvahvuus.alue_avain': 'keskusta' })));
      expect((await lue()).ydinvahvuus).toMatchObject({ alue: { x: 25, y: 35, w: 50, h: 61 }, alue_avain: 'keskusta', asetti_uid: uid });
    }
    await assertFails(updateDoc(ref(pelaajaItseContext().firestore()), kirj(PELAAJA_UID, ALUE, { 'ydinvahvuus.alue_avain': 'karki' })));
  });
  it('EI KIRJOITTAJAT: toisen joukkueen valmentaja ✗, seurasihteeri ✗, fysioterapeutti ✗, testivastaava ✗, toisen seuran valmentaja ✗', async () => {
    await assertFails(updateDoc(ref(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), PELAAJA_A2_UID), kirj(VALM_A_UID)));   // pelaaja eri joukkueessa (JOUKKUE_A2)
    await assertFails(updateDoc(ref(sihteeriContext(SEURA_A).firestore()), kirj(SIHTEERI_UID)));
    await assertFails(updateDoc(ref(fysioterapeuttiContext('fysio-fcl-001', SEURA_A).firestore()), kirj('fysio-fcl-001')));
    await assertFails(updateDoc(ref(testivastaavaContext(SEURA_A).firestore()), kirj(TESTI_UID)));
    await assertFails(updateDoc(ref(valmentajaContext(VALM_B_UID, SEURA_B).firestore()), kirj(VALM_B_UID)));
    expect((await lue()).ydinvahvuus).toBeUndefined();
  });
  it('PELAAJA ja HUOLTAJA vain luku: pelaaja ei kirjoita ydinvahvuus-kenttää (alue eikä koko kenttä), huoltaja ei mitään; pelaajan K3-valinta ei voi kantaa aluetta', async () => {
    const p = pelaajaItseContext().firestore();
    await assertFails(updateDoc(ref(p), kirj(PELAAJA_UID))); await assertFails(updateDoc(ref(p), { ydinvahvuus: { alue: ALUE, asetti_uid: PELAAJA_UID, asetettu_pvm: '2026-10-14' } }));
    await assertFails(updateDoc(ref(p), { ydinvahvuus_valinta: { vaihtoehto: 'Kierto', alue: ALUE } }));   // keys().hasOnly(vaihtoehto, valittu_pvm)
    await assertSucceeds(updateDoc(ref(p), { ydinvahvuus_valinta: { vaihtoehto: 'Kierto', valittu_pvm: '2026-10-14' } }));   // pelaajan oma valinta ennallaan
    await assertFails(updateDoc(ref(huoltajaContext().firestore()), kirj(HUOLTAJA_UID)));
    expect((await lue()).ydinvahvuus).toBeUndefined(); expect((await lue()).ydinvahvuus_valinta.alue).toBeUndefined();
  });
  it('MUOTO: täsmälleen x,y,w,h numeroina; 0–100 × 0–140; w,h ≥ 1; ei yli kentän reunan; raja-arvot sallittu; null = ei aluetta (poisto)', async () => {
    const db = vpContext(SEURA_A).firestore();
    for (const a of [{ x: 0, y: 0, w: 100, h: 140 }, { x: 60, y: 120, w: 40, h: 20 }, { x: 10.5, y: 20.25, w: 1, h: 1 }]) await assertSucceeds(updateDoc(ref(db), kirj(VP_A_UID, a)));
    for (const a of [{ x: 1, y: 1, w: 5 }, { x: 1, y: 1, w: 5, h: 5, z: 1 }, { x: '1', y: 1, w: 5, h: 5 }, { x: -1, y: 0, w: 5, h: 5 }, { x: 0, y: 141, w: 5, h: 5 }, { x: 60, y: 10, w: 41, h: 5 }, { x: 0, y: 130, w: 5, h: 11 }, { x: 10, y: 10, w: 0.5, h: 5 }, { x: 10, y: 10, w: 5, h: 0 }, 'koko kenttä', 5, [1, 2, 3, 4]])
      await assertFails(updateDoc(ref(db), kirj(VP_A_UID, a)));
    await assertSucceeds(updateDoc(ref(db), { 'ydinvahvuus.alue': null }));   // null → lib lukee "ei aluetta"
  });
  it('ASETTAJA: asetti_uid täsmää kirjautuneeseen (ei väärennettävissä), asetettu_pvm YYYY-MM-DD pakollinen kun alue muuttuu', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(updateDoc(ref(db), kirj(VP_A_UID)));   // toisen uid
    await assertFails(updateDoc(ref(db), { 'ydinvahvuus.alue': ALUE }));   // ei asettajaa
    await assertFails(updateDoc(ref(db), { 'ydinvahvuus.alue': ALUE, 'ydinvahvuus.asetti_uid': VALM_A_UID }));   // ei päivää
    await assertFails(updateDoc(ref(db), kirj(VALM_A_UID, ALUE, { 'ydinvahvuus.asetettu_pvm': '14.10.2026x' })));   // väärä pituus
    await assertFails(updateDoc(ref(db), kirj(VALM_A_UID, ALUE, { 'ydinvahvuus.asetettu_pvm': 20261014 })));
    await assertSucceeds(updateDoc(ref(db), kirj(VALM_A_UID)));
  });
  it('alue ei muutu → asettajaa ei vaadita (kuvauksen muutos); alueen poisto sallittu samoille kirjoittajille; epäkelpo jo olemassa oleva ei estä muuta kenttää', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(ref(db), kirj(VALM_A_UID)));
    await assertSucceeds(updateDoc(ref(db), { 'ydinvahvuus.kuvaus': 'Ensimmäinen kosketus' }));   // alue ennallaan
    expect((await lue()).ydinvahvuus).toMatchObject({ kuvaus: 'Ensimmäinen kosketus', alue: ALUE, asetti_uid: VALM_A_UID });
    await assertSucceeds(updateDoc(ref(db), { 'ydinvahvuus.alue': deleteField() })); expect((await lue()).ydinvahvuus.alue).toBeUndefined();
    await testEnv.withSecurityRulesDisabled(async (c) => { await updateDoc(ref(c.firestore()), { ydinvahvuus: { alue: { x: 1, y: 1, w: 0, h: 0 } } }); });   // vanha epäkelpo data
    await assertSucceeds(updateDoc(ref(db), { tt_positio_aktiivinen: 'KY' }));   // ei kosketa aluetta → ei estä
    await assertFails(updateDoc(ref(db), kirj(VALM_A_UID, { x: 2, y: 2, w: 0, h: 0 })));   // eri epäkelpo alue kuin tallessa oleva → muutos → validoidaan
  });
  it('koko ydinvahvuus-map kerralla (kuvaus + alue + asettaja) kelpaa samoin säännöin; väärä asettaja koko mapissa ✗', async () => {
    const db = vpContext(SEURA_A).firestore();
    await assertSucceeds(updateDoc(ref(db), { ydinvahvuus: { kuvaus: 'Laukaus', alue: ALUE, asetti_uid: VP_A_UID, asetettu_pvm: '2026-10-14' } }));
    await assertFails(updateDoc(ref(db), { ydinvahvuus: { kuvaus: 'Laukaus', alue: { x: 1, y: 1, w: 9, h: 9 }, asetti_uid: SA_UID, asetettu_pvm: '2026-10-14' } }));
  });
});

describe('v3.64 · pelaajat: jaksofokus.reitti.loppu (enum maali | kaveri | kausitavoite)', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const ref = (db) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID);
  const JF = (reitti) => Object.assign({ konsepti_avain: 'y_h1', konsepti_nimi: 'Haltuunotto', kesto_vk: 6, lahde: 'valmentaja', alkoi: '2026-10-05' }, reitti === undefined ? {} : { reitti });
  it('valmentaja, VP ja SA kirjoittavat jakson jokaisella kiinteällä päätepisteellä; puuttuva reitti (vanhat jaksot) sallittu', async () => {
    for (const ctx of [valmentajaContext(VALM_A_UID, SEURA_A), vpContext(SEURA_A), saContext()]) {
      for (const loppu of ['maali', 'kaveri', 'kausitavoite']) await assertSucceeds(updateDoc(ref(ctx.firestore()), { jaksofokus: JF({ loppu }) }));
      await assertSucceeds(updateDoc(ref(ctx.firestore()), { jaksofokus: JF() }));
      await assertSucceeds(updateDoc(ref(ctx.firestore()), { 'jaksofokus.reitti': { loppu: 'kaveri' } }));   // dot-polku
    }
  });
  it('EPÄKELPO: tuntematon loppu, tyhjä, väärä kirjainkoko, lisäavain, ei-map, puuttuva loppu ✗ — myös dot-polulla', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    for (const r of [{ loppu: 'vapaa' }, { loppu: '' }, { loppu: 'MAALI' }, { loppu: null }, { loppu: 'maali', x: 1 }, { x: 10, y: 20 }, 'maali', 3, [], { loppu: ['maali'] }]) { await assertFails(updateDoc(ref(db), { jaksofokus: JF(r) })); await assertFails(updateDoc(ref(db), { 'jaksofokus.reitti': r })); }
  });
  it('fysioterapeutti (jaksofokus-polku) ja talenttivalmentaja: sama enum-vartija; toisen seuran valmentaja ✗; pelaaja ja huoltaja eivät kirjoita jaksofokusta', async () => {
    const fy = fysioterapeuttiContext('fysio-fcl-001', SEURA_A).firestore();
    await assertSucceeds(updateDoc(ref(fy), { jaksofokus: JF({ loppu: 'maali' }) })); await assertFails(updateDoc(ref(fy), { jaksofokus: JF({ loppu: 'vapaa' }) }));
    await assertFails(updateDoc(ref(talenttivalmentajaContext('talval-fcl-001', SEURA_A).firestore()), { jaksofokus: JF({ loppu: 'vapaa' }) }));
    await assertFails(updateDoc(ref(valmentajaContext(VALM_B_UID, SEURA_B).firestore()), { jaksofokus: JF({ loppu: 'kaveri' }) }));
    await assertFails(updateDoc(ref(pelaajaItseContext().firestore()), { jaksofokus: JF({ loppu: 'kaveri' }) })); await assertFails(updateDoc(ref(huoltajaContext().firestore()), { jaksofokus: JF({ loppu: 'kaveri' }) }));   // eri arvo kuin tallessa (muuttumaton kirjoitus olisi no-op)
  });
  it('jakson sulku: jaksofokus (reitti pois) + jaksofokus_historia (arrayUnion, reitti.loppu mukana) yhdessä kirjoituksessa onnistuu; historian alkioita ei validoida (lista) — client + testit', async () => {
    const db = valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertSucceeds(updateDoc(ref(db), { jaksofokus: JF({ loppu: 'maali' }) }));
    await assertSucceeds(updateDoc(ref(db), { jaksofokus: deleteField(), jaksofokus_historia: [{ konsepti_avain: 'y_h1', paattyi: '2026-11-16', reitti: { loppu: 'maali' } }] }));
  });
});

describe('v3.64 · joukkueet: pelimuodot (lista 1–3 ∈ 5v5 | 8v8 | 11v11)', () => {
  const jref = (db, jid = JOUKKUE_A1) => doc(db, 'seurat', SEURA_A, 'joukkueet', jid);
  beforeEach(async () => {
    await seedAdminDoc(); await seedSeuraAndPelaaja();
    await testEnv.withSecurityRulesDisabled(async (c) => { for (const [id, nimi] of [[JOUKKUE_A1, 'FCL U12'], [JOUKKUE_A2, 'FCL U14']]) await setDoc(doc(c.firestore(), 'seurat', SEURA_A, 'joukkueet', id), { nimi, tyyppi: 'kilpa' }); });
  });
  it('ASETTAJAT: VP, SA ja sihteeri-johto (koko dokumentti) · oman joukkueen valmentaja ja talenttivalmentaja (vain pelimuodot ym. sallitut kentät)', async () => {
    for (const ctx of [vpContext(SEURA_A), saContext(), sihteeriContext(SEURA_A), valmentajaContext(VALM_A_UID, SEURA_A), talenttivalmentajaContext('talval-fcl-001', SEURA_A)]) {
      await assertSucceeds(updateDoc(jref(ctx.firestore()), { pelimuodot: ['11v11', '8v8'] })); await assertSucceeds(updateDoc(jref(ctx.firestore()), { pelimuodot: ['8v8'] }));
    }
    const d = await (async () => { let x; await testEnv.withSecurityRulesDisabled(async (c) => { x = (await getDoc(jref(c.firestore()))).data(); }); return x; })(); expect(d.pelimuodot).toEqual(['8v8']);
  });
  it('MUOTO: tyhjä ✗, yli 3 ✗, tuntematon pelimuoto ✗, ei-lista ✗, merkkijono ✗; kolme sallittu; puuttuva sallittu (oletus iästä)', async () => {
    for (const ctx of [vpContext(SEURA_A), valmentajaContext(VALM_A_UID, SEURA_A)]) {
      const db = ctx.firestore();
      for (const v of [[], ['5v5', '8v8', '11v11', '5v5'], ['9v9'], ['11v11', 'x'], '11v11', { a: '8v8' }, null, [8], ['11V11']]) await assertFails(updateDoc(jref(db), { pelimuodot: v }));
      await assertSucceeds(updateDoc(jref(db), { pelimuodot: ['5v5', '8v8', '11v11'] }));
    }
    await assertSucceeds(updateDoc(jref(vpContext(SEURA_A).firestore()), { tyyppi: 'harraste' }));   // ei pelimuotoja → ennallaan sallittu
  });
  it('RAJAUS: toisen joukkueen valmentaja ✗, toisen seuran valmentaja ✗, valmentaja ei muuta muuta kuin jakso- ja pelimuotokentät (nimi ✗), pelaaja ja huoltaja ✗', async () => {
    await assertFails(updateDoc(jref(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), JOUKKUE_A2), { pelimuodot: ['11v11'] }));   // valmentajan joukkue = JOUKKUE_A1
    await assertFails(updateDoc(jref(valmentajaContext(VALM_B_UID, SEURA_B).firestore()), { pelimuodot: ['11v11'] }));
    await assertFails(updateDoc(jref(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), { pelimuodot: ['11v11'], nimi: 'Uusi nimi' }));
    await assertSucceeds(updateDoc(jref(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), { pelimuodot: ['11v11'], jaksofokus: { osa_alueet: {} } }));   // v3.37-kentät ennallaan
    await assertFails(updateDoc(jref(pelaajaItseContext().firestore()), { pelimuodot: ['11v11'] })); await assertFails(updateDoc(jref(huoltajaContext().firestore()), { pelimuodot: ['11v11'] }));
  });
  it('LUONTI (SA / johto): pelimuodot validoidaan myös luonnissa; valmentaja ei luo joukkuetta', async () => {
    const vp = vpContext(SEURA_A).firestore(), uusi = (id) => doc(vp, 'seurat', SEURA_A, 'joukkueet', id);
    await assertSucceeds(setDoc(uusi('fcl_u10'), { nimi: 'FCL U10', pelimuodot: ['8v8'] })); await assertFails(setDoc(uusi('fcl_u11'), { nimi: 'FCL U11', pelimuodot: ['12v12'] })); await assertSucceeds(setDoc(uusi('fcl_u9'), { nimi: 'FCL U9' }));
    await assertFails(setDoc(doc(valmentajaContext(VALM_A_UID, SEURA_A).firestore(), 'seurat', SEURA_A, 'joukkueet', 'fcl_x'), { nimi: 'X', pelimuodot: ['8v8'] }));
  });
});

/* ══ v3.65 (K3a, Teron päätös 20.10.2026): reviewit/{pvm}.hylkays_sisainen — Hylkää valinta -perustelu sisäisenä ══ */
describe('v3.65 · reviewit.hylkays_sisainen: henkilökunta kirjoittaa ja lukee; pelaaja ja huoltaja EIVÄT lue; muoto validoidaan', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const rev = (db, pvm = '2026-11-10') => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', pvm);
  const HS = { teksti: 'Mietitään vielä yhdessä.', lahde: 'valmentaja', uid: VALM_A_UID, tallennettu: '2026-11-10T10:00:00.000Z' };
  it('valmentaja ja VP kirjoittavat (set+merge) ja lukevat; toisen seuran valmentaja, pelaaja ja huoltaja eivät kirjoita eivätkä lue', async () => {
    await assertSucceeds(setDoc(rev(valmentajaContext(VALM_A_UID, SEURA_A).firestore()), { hylkays_sisainen: HS }, { merge: true }));
    await assertSucceeds(setDoc(rev(vpContext(SEURA_A).firestore(), '2026-11-17'), { hylkays_sisainen: { ...HS, lahde: 'vp' } }, { merge: true }));
    await assertSucceeds(getDoc(rev(valmentajaContext(VALM_A_UID, SEURA_A).firestore()))); await assertSucceeds(getDoc(rev(vpContext(SEURA_A).firestore())));
    await assertFails(getDoc(rev(pelaajaItseContext().firestore()))); await assertFails(getDoc(rev(huoltajaContext().firestore()))); await assertFails(getDoc(rev(valmentajaContext(VALM_B_UID, SEURA_B).firestore())));
    await assertFails(setDoc(rev(pelaajaItseContext().firestore(), '2026-11-18'), { hylkays_sisainen: HS }, { merge: true }));
    await assertFails(setDoc(rev(huoltajaContext().firestore(), '2026-11-18'), { hylkays_sisainen: HS }, { merge: true }));
    await assertFails(setDoc(rev(valmentajaContext(VALM_B_UID, SEURA_B).firestore(), '2026-11-19'), { hylkays_sisainen: HS }, { merge: true }));
  });
  it('muoto: väärä lahde, tyhjä/liian pitkä teksti, ylimääräinen kenttä, ei-map hylätään; uid null sallittu; sama dokumentti kevyen katselmuksen kanssa (merge)', async () => {
    const db = () => valmentajaContext(VALM_A_UID, SEURA_A).firestore();
    await assertFails(setDoc(rev(db(), '2026-12-01'), { hylkays_sisainen: { ...HS, lahde: 'pelaaja' } }, { merge: true }));
    await assertFails(setDoc(rev(db(), '2026-12-02'), { hylkays_sisainen: { ...HS, teksti: '' } }, { merge: true }));
    await assertFails(setDoc(rev(db(), '2026-12-03'), { hylkays_sisainen: { ...HS, teksti: 'x'.repeat(201) } }, { merge: true }));
    await assertFails(setDoc(rev(db(), '2026-12-04'), { hylkays_sisainen: { ...HS, ylimaarainen: 1 } }, { merge: true }));
    await assertFails(setDoc(rev(db(), '2026-12-05'), { hylkays_sisainen: 'teksti' }, { merge: true }));
    await assertSucceeds(setDoc(rev(db(), '2026-12-06'), { hylkays_sisainen: { ...HS, uid: null } }, { merge: true }));
    await assertSucceeds(setDoc(rev(db(), '2026-12-06'), { kevyt: { nakyi: 'ohjatusti', treeni: 'usein', mukana: 'hyvin' }, kevyt_tallennettu: '2026-12-06T10:00:00.000Z' }, { merge: true }));
  });
});

/* ══ K4b (erä 84, 21.10.2026) — EI Rules-muutosta: Kehityskeskustelu kirjoittaa olemassa oleviin polkuihin. reviewit/{pvm}.sovitut_sisainen + kk_* ja pelaajadokumentin review_viimeisin_* samassa batchissa;
   pelaaja ja huoltaja EIVÄT lue sisäistä tekstiä; sama päivä kuin jakson yhteenveto (lause_sisainen, kevyt) → merge säilyttää molemmat ══ */
describe('K4b · kehityskeskustelu: reviewit/{pvm}.sovitut_sisainen + kk_* ja review_viimeisin_* samassa batchissa; sisäinen — pelaaja ja huoltaja eivät lue', () => {
  beforeEach(async () => { await seedAdminDoc(); await seedSeuraAndPelaaja(); });
  const pel = (db, sid, pid) => doc(db, 'seurat', sid, 'pelaajat', pid), lue = async (polku) => { let d; await testEnv.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), ...polku))).data(); }); return d; };
  const rev = (db, pvm = '2026-11-12') => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', pvm);
  const KK = (rooli, uid) => ({ tyyppi: 'kehityskeskustelu', pvm: '2026-11-12', sovitut_sisainen: { teksti: 'Sovittiin ensiaskelharjoitus.', lahde: rooli === 'vp' ? 'vp' : 'valmentaja', uid, tallennettu: '2026-11-12T10:00:00.000Z' }, kk_tallennettu: '2026-11-12T10:00:00.000Z', kk_kausitavoite: 'pidetaan', kk_tekija_uid: uid, kk_tekija_rooli: rooli });
  it('valmentaja ja VP kirjoittavat reviewit + pikakentät yhdessä batchissa ja lukevat tekstin; pelaaja ja huoltaja eivät lue eivätkä kirjoita; toisen seuran valmentaja ei kirjoita', async () => {
    for (const [ctx, pvm, rooli, uid] of [[valmentajaContext(VALM_A_UID, SEURA_A), '2026-11-12', 'valmentaja', VALM_A_UID], [vpContext(SEURA_A), '2026-11-13', 'vp', 'vp-uid']]) {
      const db = ctx.firestore(), b = FS_MOD.writeBatch(db);
      b.set(rev(db, pvm), { ...KK(rooli, uid), pvm }, { merge: true });
      b.set(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'sisainen', 'tiedot'), { seuraId: SEURA_A, review_viimeisin_pvm: pvm, review_viimeisin_tyyppi: 'kehityskeskustelu' }, { merge: true });   // v3.79: A-pikakentät sisainen/tiedot:iin
      await assertSucceeds(b.commit());
      const d = await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', pvm]); expect(d.sovitut_sisainen.teksti).toBe('Sovittiin ensiaskelharjoitus.'); expect(d.kk_tekija_rooli).toBe(rooli);
      expect((await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'sisainen', 'tiedot'])).review_viimeisin_tyyppi).toBe('kehityskeskustelu');
      await assertFails(setDoc(pel(db, SEURA_A, PELAAJA_UID), { review_viimeisin_pvm: pvm, review_viimeisin_tyyppi: 'kehityskeskustelu' }, { merge: true }));   // v3.79: pelaajadokumenttiin ✗
      await assertSucceeds(getDoc(rev(db, pvm)));
    }
    await assertFails(getDoc(rev(pelaajaItseContext().firestore()))); await assertFails(getDoc(rev(huoltajaContext().firestore()))); await assertFails(getDoc(rev(valmentajaContext(VALM_B_UID, SEURA_B).firestore())));
    await assertFails(setDoc(rev(pelaajaItseContext().firestore(), '2026-11-14'), KK('valmentaja', VALM_A_UID), { merge: true })); await assertFails(setDoc(rev(huoltajaContext().firestore(), '2026-11-14'), KK('valmentaja', VALM_A_UID), { merge: true }));
    await assertFails(setDoc(rev(valmentajaContext(VALM_B_UID, SEURA_B).firestore(), '2026-11-14'), KK('valmentaja', VALM_B_UID), { merge: true }));
    await assertFails(getDocs(collection(pelaajaItseContext().firestore(), 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit')));   // listaus (Historia) ei pelaajalle
  });
  it('sama päivä kuin jakson yhteenveto: lause_sisainen + kevyt ja sovitut_sisainen + kk_* elävät samassa dokumentissa (merge molempiin suuntiin)', async () => {
    const db = () => valmentajaContext(VALM_A_UID, SEURA_A).firestore(), LS = { teksti: 'Hyvä jakso.', lahde: 'valmentaja', uid: VALM_A_UID, tallennettu: '2026-11-12T09:00:00.000Z' };
    await assertSucceeds(setDoc(rev(db()), { kevyt: { nakyi: 'ohjatusti', treeni: 'usein', mukana: 'hyvin' }, kevyt_tallennettu: '2026-11-12T09:00:00.000Z', lause_sisainen: LS }, { merge: true }));
    await assertSucceeds(setDoc(rev(db()), KK('valmentaja', VALM_A_UID), { merge: true }));
    const d = await lue(['seurat', SEURA_A, 'pelaajat', PELAAJA_UID, 'reviewit', '2026-11-12']);
    expect(d.lause_sisainen).toEqual(LS); expect(d.kevyt.nakyi).toBe('ohjatusti'); expect(d.sovitut_sisainen.teksti).toBe('Sovittiin ensiaskelharjoitus.'); expect(d.kk_kausitavoite).toBe('pidetaan');
  });
});

describe('v3.81 · email_verified: huoltajan luku ja kirjoitus vaativat vahvistetun sähköpostin (PM 6.11.2026)', () => {
  const EMAIL = 'huoltaja@test.fi';
  const VAHVISTETTU = () => huoltajaContext().firestore();
  const VAHVISTAMATON = [
    ['email_verified false', () => testEnv.authenticatedContext(HUOLTAJA_UID, { email: EMAIL, email_verified: false }).firestore()],
    ['email_verified puuttuu', () => testEnv.authenticatedContext(HUOLTAJA_UID, { email: EMAIL }).firestore()],
  ];
  const P = (db, ...polku) => doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID, ...polku);
  beforeEach(async () => {
    await seedSeuraAndPelaaja(); await seedHavainto(); await seedKehu();
    await testEnv.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
      await setDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID), { suostumusTila: 'annettu' }, { merge: true });   // viestit vaativat suostumuksen (v3.51)
      await setDoc(P(db, 'kirjaukset', '2026-10-05'), { tehty: true, tyyppi: 'D', lahde: 'pelaaja', luotu: new Date() }); });
  });
  // Jokainen operaatio: vahvistettu huoltaja ONNISTUU (ei vacuous), vahvistamaton (false / puuttuu) HYLÄTÄÄN.
  const LUVUT = [
    ['pelaajadokumentti (inline-huoltajahaara)', (db) => getDoc(doc(db, 'seurat', SEURA_A, 'pelaajat', PELAAJA_UID))],
    ['havainnot (nakyvyys pelaaja)', (db) => getDoc(P(db, 'havainnot', 'hav1'))],
    ['kehut', (db) => getDoc(P(db, 'kehut', 'kehu1'))],
    ['kirjaukset', (db) => getDoc(P(db, 'kirjaukset', '2026-10-05'))],
  ];
  const KIRJOITUKSET = [
    ['kehut create', (db, id) => setDoc(P(db, 'kehut', 'k-' + id), { emoji: '⭐', teksti: 'Hienoa!', lahettaja: 'Vanhempi', luotu: new Date(), nahty: false })],
    ['U12-kirjaus create (lahde vanhempi)', (db, id) => setDoc(P(db, 'kirjaukset', '2026-10-1' + id), { tyyppi: 'T', tehty: true, kesto_min: 20, lahde: 'vanhempi', luotu: new Date() })],
    ['jakso_kuittaus update', (db) => updateDoc(P(db, 'kirjaukset', '2026-10-05'), { jakso_kuittaus: { kuitattu: true, lahde: 'vanhempi', aika: '2026-10-05T17:00:00.000Z' } })],
    ['viesti create (keskustelu)', (db, id) => setDoc(doc(db, 'seurat', SEURA_A, 'viestit', 'h-' + id), { tyyppi: 'keskustelu', pelaajaId: PELAAJA_UID, luettu: false, lahettajaUid: HUOLTAJA_UID, teksti: 'Moi', nakyvyys: 'pelaaja', aika: new Date() })],
  ];
  for (const [nimi, op] of LUVUT) {
    it('luku · ' + nimi + ': vahvistettu ✓, vahvistamaton ✗', async () => {
      await assertSucceeds(op(VAHVISTETTU()));
      for (const [, ctx] of VAHVISTAMATON) await assertFails(op(ctx()));
    });
  }
  for (const [nimi, op] of KIRJOITUKSET) {
    it('kirjoitus · ' + nimi + ': vahvistamaton ✗, vahvistettu ✓', async () => {
      for (const [i, [, ctx]] of VAHVISTAMATON.entries()) await assertFails(op(ctx(), String(i + 1)));
      await assertSucceeds(op(VAHVISTETTU(), '0'));
    });
  }
  it('Rules: ehto onLapsenHuoltaja():ssa ennen pelaajadokumentin get():iä ja inline-haarassa; huoltajaRsvp perii sen', () => {
    const r = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../tm_admin/firestore.rules'), 'utf8');
    const f = r.slice(r.indexOf('function onLapsenHuoltaja('), r.indexOf('function huoltajaRsvp('));
    expect(f.indexOf("request.auth.token.get('email_verified', false) == true")).toBeGreaterThan(0);
    expect(f.indexOf("request.auth.token.get('email_verified', false) == true")).toBeLessThan(f.indexOf('pelaajaData('));
    const pel = r.slice(r.indexOf('match /pelaajat/{pelaajaId} {'), r.indexOf('allow create:', r.indexOf('match /pelaajat/{pelaajaId} {')));
    expect(pel).toMatch(/request\.auth\.token\.email is string\s*\n\s*&& request\.auth\.token\.get\('email_verified', false\) == true/);
    expect(r.slice(r.indexOf('function huoltajaRsvp('), r.indexOf('function onU12HuoltajaIka(')).startsWith('function huoltajaRsvp(seuraId, pelaajaId) {\n      return onLapsenHuoltaja(seuraId, pelaajaId)')).toBe(true);
  });
});
