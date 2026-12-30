// PR 1f-2: aamutreeni (harjoitus poimituille pelaajille, joukkue null) valmentajan muokattavaksi: vastuujoukkue (tunniste) + lib + Rules-peilaus + Master/VP-kytkennät.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
const vm = require('vm');
const KY = require('../lib/tm_kalenteri_kyselyt.js'), R = require('../lib/tm_ryhmat.js'), KP = require('../lib/tm_kalenteri_pelaajalle.js');
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const MASTER = lue('TalentMaster_Master_v16.html'), VP = lue('TalentMaster_VP_v25.html'), RULES = lue('tm_admin/firestore.rules');
const PEL = [{ id: 'p1', joukkueet: ['demo_u13'] }, { id: 'p2', joukkueet: ['demo_u13'] }, { id: 'p3', joukkueet: ['demo_u14'] }, { id: 'p4', joukkueet: ['demo_u13', 'demo_u14'] }, { id: 'p5', joukkueet: [] }, { id: 'p6', joukkueet: ['demo_u13', 'demo_u14'] }];
const normalisoi = (raaka) => {
  const m = MASTER.match(/function _kalNormalisoi\(d\) \{[\s\S]*?\n\}\n/); expect(m).toBeTruthy();
  const ctx = { tmPaivaIso: (d) => d.toISOString().slice(0, 10), String, Object }; vm.createContext(ctx);
  return vm.runInContext(m[0] + '; _kalNormalisoi', ctx)({ id: 'a1', data: () => raaka });
};
const AAMU = { tyyppi: 'harjoitus', alalaji: 'aamutreeni', nimi: 'Aamutreeni', joukkue: null, joukkue_nimi: null, joukkueet: [], pelaajat_id: ['p1', 'p2'], kohde: { tyyppi: 'pelaajat' }, nakyvyys: 'kaikki', vastuujoukkue: 'demo_u13', luoja_uid: 'vp-1' };
const VAL = { uid: 'val-1', rooli: 'valmentaja', joukkueet: ['demo_u13'] }, VAL2 = { uid: 'val-2', rooli: 'valmentaja', joukkueet: ['demo_u12'] }, VP_K = { uid: 'vp-9', rooli: 'vp', johto: true };

describe('PR 1f-2 · vastuujoukkue kirjoitetaan vain kun kaikki poimitut ovat samasta joukkueesta', () => {
  it('tmVastuujoukkue: yksi yhteinen joukkue → tunniste; muuten null', () => {
    expect(R.tmVastuujoukkue(['p1', 'p2'], PEL)).toBe('demo_u13');
    expect(R.tmVastuujoukkue(['p1', 'p4'], PEL)).toBe('demo_u13');   // p4 kuuluu kahteen, yhteinen vain u13
    expect(R.tmVastuujoukkue(['p1', 'p3'], PEL)).toBe(null);           // kaksi joukkuetta
    expect(R.tmVastuujoukkue(['p4', 'p6'], PEL)).toBe(null);           // kaksi yhteistä → ei arvausta
    expect(R.tmVastuujoukkue(['p1', 'p5'], PEL)).toBe(null); expect(R.tmVastuujoukkue(['p1', 'tuntematon'], PEL)).toBe(null); expect(R.tmVastuujoukkue([], PEL)).toBe(null); expect(R.tmVastuujoukkue(['p1'], undefined)).toBe(null);
  });
  it('tmKenelleDoc (pelaajat): vastuujoukkue mukana, `joukkue` tyhjä, kohde pelaajat; kahden joukkueen pelaajat → ei kenttää', () => {
    const d = R.tmKenelleDoc({ tapa: 'pelaajat', pelaajat_id: ['p1', 'p2'] }, { pelaajat: PEL, aamu: true, tyyppi: 'harjoitus' });
    expect(d.ok).toBe(true); expect(d.osa).toMatchObject({ joukkue: null, joukkueet: [], kohde: { tyyppi: 'pelaajat' }, vastuujoukkue: 'demo_u13', pelaajat_id: ['p1', 'p2'] });
    const e = R.tmKenelleDoc({ tapa: 'pelaajat', pelaajat_id: ['p1', 'p3'] }, { pelaajat: PEL }); expect(e.ok).toBe(true); expect('vastuujoukkue' in e.osa).toBe(false); expect(e.osa.joukkue).toBe(null);
    const f = R.tmKenelleDoc({ tapa: 'pelaajat', pelaajat_id: ['p1'] }, {}); expect('vastuujoukkue' in f.osa).toBe(false);   // ei pelaajalistaa → ei kenttää
    expect('vastuujoukkue' in R.tmKenelleDoc({ tapa: 'joukkue', joukkue: 'demo_u13' }, { pelaajat: PEL, tyyppi: 'harjoitus' }).osa).toBe(false);   // muut tavat ennallaan
  });
  it('Master ja VP_v25 välittävät pelaajalistan tmKenelleDoc:lle', () => {
    expect(MASTER).toMatch(/oletusPelaajat: doc\.pelaajat_id, pelaajat: _pelaajatData \}\)/); expect(VP).toMatch(/oletusPelaajat: doc\.pelaajat_id, pelaajat: _ryPelaajat\(\) \}\)/);
  });
});

describe('PR 1f-2 · oikeus normalisoidulle aamutreenille (lib peilaa Rules kalAamuMuokkaus)', () => {
  const N = (x) => normalisoi(Object.assign({}, AAMU, x || {}));
  it('oman joukkueen valmentaja: muokkaa, siirtää, poistaa VP:n luoman aamutreenin (normalisoidun tapahtuman läpi)', () => {
    const n = N(); expect(n.joukkue).toBe(''); expect(n.vastuujoukkue).toBe('demo_u13');
    expect(KY.tmKalSaaMuokataTapahtumaa(n, VAL)).toBe(true); expect(KY.tmPoistoEste(n, VAL)).toBe(null);
    expect(KY.tmKalMuokkausJoukkueenKautta(n, VAL)).toBe(true); expect(KY.tmKalMuokkausTyypit(n, VAL)).toEqual(['harjoitus']);   // tyyppi ei saa muuttua
  });
  it('toisen joukkueen valmentaja ei; vanha aamutreeni ilman vastuujoukkuetta ei; kahden joukkueen pelaajat (ei kenttää) ei', () => {
    expect(KY.tmKalSaaMuokataTapahtumaa(N(), VAL2)).toBe(false); expect(KY.tmPoistoEste(N(), VAL2)).toEqual({ syy: KY.POISTO_SYY });
    const vanha = Object.assign({}, AAMU); delete vanha.vastuujoukkue; expect(KY.tmKalSaaMuokataTapahtumaa(normalisoi(vanha), VAL)).toBe(false);
    expect(KY.tmKalSaaMuokataTapahtumaa(N({ vastuujoukkue: undefined, pelaajat_id: ['p1', 'p3'] }), VAL)).toBe(false);
    expect(KY.tmKalSaaMuokataTapahtumaa(N({ vastuujoukkue: '' }), VAL)).toBe(false);
  });
  it('luoja ja johto ennallaan; muu rooli kuin valmentaja ei; tyyppi/kohde rajaavat', () => {
    expect(KY.tmKalSaaMuokataTapahtumaa(N({ luoja_uid: 'val-2' }), VAL2)).toBe(true); expect(KY.tmKalMuokkausJoukkueenKautta(N({ luoja_uid: 'val-1' }), VAL)).toBe(false);   // luoja → ei rajausta
    expect(KY.tmKalSaaMuokataTapahtumaa(N({ vastuujoukkue: undefined }), VP_K)).toBe(true); expect(KY.tmKalMuokkausTyypit(N(), VP_K)).toBe(null);
    expect(KY.tmKalSaaMuokataTapahtumaa(N(), { uid: 'f', rooli: 'fysioterapeutti', joukkueet: ['demo_u13'] })).toBe(false);
    expect(KY.tmKalSaaMuokataTapahtumaa(N({ tyyppi: 'ottelu' }), VAL)).toBe(false); expect(KY.tmKalSaaMuokataTapahtumaa(N({ kohde: { tyyppi: 'ryhma', ryhma_id: 'r1' } }), VAL)).toBe(false);
    expect(KY.tmKalSaaMuokataTapahtumaa(N({ kohde: { tyyppi: 'joukkue' } }), VAL)).toBe(false);
  });
  it('tavallinen joukkueen harjoitus: tyyppirajaus ennallaan (harjoitus + ottelu)', () => {
    const t = normalisoi({ tyyppi: 'harjoitus', joukkue: 'demo_u13', joukkue_nimi: 'FC Demo U14', joukkueet: ['demo_u13'], kohde: { tyyppi: 'joukkue' }, luoja_uid: 'vp-1' });
    expect(KY.tmKalMuokkausTyypit(t, VAL)).toEqual(['harjoitus', 'ottelu']); expect(KY.tmKalSaaMuokataTapahtumaa(t, VAL)).toBe(true);
  });
  it('pelaaja, jota ei ole poimittu, ei näe aamutreeniä; poimittu näkee; `joukkue` pysyy tyhjänä (ei koko joukkueelle)', () => {
    const n = N(); expect(n.joukkue).toBe(''); expect(n._joukkueId).toBe(null);
    expect(KP.tmKuuluuPelaajalle(n, { id: 'p1', joukkueet: ['demo_u13'] }, [{ id: 'demo_u13', nimi: 'Demo U13' }])).toBe(true);
    expect(KP.tmKuuluuPelaajalle(n, { id: 'p9', joukkueet: ['demo_u13'] }, [{ id: 'demo_u13', nimi: 'Demo U13' }])).toBe(false);   // sama joukkue, ei poimittu
    expect(KP.tmKuuluuPelaajalle(n, { id: 'p9', joukkueet: ['demo_u13'] })).toBe(false);
  });
});

describe('PR 1f-2 · Rules v3.87 ja käyttöliittymä', () => {
  it('Rules: versio, uusi haara viimeisenä, muutosloki; kalAamuMuokkaus peilaa libin ehdot', () => {
    expect(RULES).toMatch(/firestore\.rules v3\.87/); expect(RULES).toMatch(/Muutokset v3\.86 → v3\.87/);
    for (const re of [/function kalAamuMuokkaus\(seuraId\)/, /kalTyyppi\(d\) == 'harjoitus'/, /get\('tyyppi', ''\) == 'pelaajat'/, /vastuujoukkue == resource\.data\.vastuujoukkue/, /valmentajanJoukkueet\(seuraId\)\.hasAny\(\[resource\.data\.vastuujoukkue\]\)/, /request\.resource\.data\.get\('muokkaaja_uid', ''\) == request\.auth\.uid/]) expect(RULES).toMatch(re);
    const upd = RULES.slice(RULES.indexOf("allow update: if !('muistiinpanot' in request.resource.data)"), RULES.indexOf('// Ei hard-deletea')); expect(upd.trim().endsWith('kalAamuMuokkaus(seuraId));')).toBe(true);
  });
  it('Master: muistiinpano-oikeus → nappi ja otsikko "Muistiinpanot", uusi ohjeteksti; tyyppivalinta rajataan libin funktiolla', () => {
    expect(MASTER).toMatch(/_calSaaMuokataTapahtuma\(t\) \? masterT\('✏️ Muokkaa'\) : '📝 ' \+ masterT\('Muistiinpanot'\)/);
    expect(MASTER).toContain("masterT(full ? 'Muokkaa tapahtumaa' : 'Muistiinpanot')"); expect(MASTER).toContain("masterT('Voit lisätä tähän muistiinpanoja. Muita tietoja muuttaa tapahtuman luoja tai seuran johto.')");
    expect(MASTER).not.toContain('Et ole tapahtuman luoja — voit muokata vain muistiinpanoja.'); expect(MASTER).toMatch(/tmKalMuokkausTyypit\(t, _calOik\(\)\)/);
  });
});
