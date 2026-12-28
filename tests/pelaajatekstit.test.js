/* Pelaajatekstit (CODE_BRIEF_ALOITUSSIVU_JA_VALINTA osa A): data = sv-erä 115 merkki merkiltä; osa tunnistetaan koodilla; vain pelaaja; seuran oma voittaa; tallennus ennallaan; ohje ≤ 3 vaiheeseen. */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { createRequire } from 'module';
import vm from 'vm';
const require = createRequire(import.meta.url);
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const PT = require('../lib/tm_pelaajatekstit.js'), D = require('../lib/tm_pelaajatekstit_data.js'), TK = require('../lib/tm_tanaan_kentta.js'), VK = require('../lib/tm_viikkokatsaus.js');
const ctxTT = vm.createContext({}); vm.runInContext(lue('lib/tm_teknistaktiset.js') + '\nthis.Y = TM_TT_YOUTH;', ctxTT); const YOUTH = ctxTT.Y;
const kaanon = (a) => YOUTH.find((k) => k.avain === a) || null;
const ERA = [process.env.HOME + '/talentmaster/.sv_palautukset/sv_kaannoserae_115_palautus.json', new URL('../.sv_palautukset/sv_kaannoserae_115_palautus.json', import.meta.url).pathname].find(existsSync);

describe('data = erä 115', () => {
  it('14 aihetta; jokaisella kanonin ydinasialla (koodi) molemmat ikäversiot fi + sv, ja miksi', () => {
    expect(Object.keys(D).sort()).toEqual(YOUTH.map((k) => k.avain).sort());
    for (const k of YOUTH) {
      expect(D[k.avain].miksi.fi && D[k.avain].miksi.sv, k.avain).toBeTruthy();
      expect(Object.keys(D[k.avain]).filter((x) => x !== 'miksi').sort(), k.avain).toEqual(k.kpi.map((o) => o.koodi).sort());
      for (const o of k.kpi) for (const ika of ['13_19', '8_12']) { const r = D[k.avain][o.koodi][ika]; expect(r && r.fi && r.sv, k.avain + '.' + o.koodi + '.' + ika).toBeTruthy(); }
    }
  });
  it.skipIf(!ERA)('merkki merkiltä erän 115 JSONin kanssa (152 riviä)', () => {
    const rivit = JSON.parse(readFileSync(ERA, 'utf8')).osiot.pelaajatekstit.rivit; let n = 0;
    for (const [avain, r] of Object.entries(rivit)) { const p = avain.split('.'), x = p[1] === 'miksi' ? D[p[0]].miksi : D[p[0]][p[1]][p[2]]; expect(x, avain).toEqual({ fi: r.fi, sv: r.sv }); n++; }
    expect(n).toBe(152);
  });
  it('pelaajatekstit eivät sisällä kiellettyjä sanoja eikä lukuja (§7.22 vartija)', () => {
    const JM = require('../lib/tm_kielletyt.js');
    for (const a of Object.keys(D)) for (const o of Object.values(D[a])) for (const r of (o.fi ? [o] : Object.values(o))) { expect(JM.tmJaksoTekstiKelpaa(r.fi).ok, r.fi).toBe(true); }
  });
});

describe('tmPelaajaTeksti / tmPelaajaMiksi', () => {
  it('ikäversio ja kieli; en ja tuntematon → null (nykyinen teksti)', () => {
    expect(PT.tmPelaajaTeksti('y_h1', 'a', '13_19', 'fi')).toBe('Katso ympärillesi, ennen kuin pallo tulee.');
    expect(PT.tmPelaajaTeksti('y_h1', 'a', '8_12', 'fi')).toBe('Katso ympärillesi ennen palloa.');
    expect(PT.tmPelaajaTeksti('y_h1', 'a', '13_19', 'sv')).toBe('Titta dig omkring innan bollen kommer.');
    expect(PT.tmPelaajaTeksti('y_h1', 'a', '8_12', 'sv')).toBe('Titta dig omkring före bollen.');
    expect(PT.tmPelaajaTeksti('Y-H1', 'A', '8_12', 'fi')).toBe('Katso ympärillesi ennen palloa.');
    expect(PT.tmPelaajaTeksti('y_h1', 'a', '13_19', 'en')).toBeNull(); expect(PT.tmPelaajaTeksti('y_h1', 'z', '13_19', 'fi')).toBeNull(); expect(PT.tmPelaajaTeksti('seura_oma', 'a', '13_19', 'fi')).toBeNull(); expect(PT.tmPelaajaTeksti('y_h1', 'miksi', '13_19', 'fi')).toBeNull();
    expect(PT.tmPelaajaMiksi('y_h1', 'sv')).toBe('När första touchen går åt rätt håll är du ett steg före försvararen.'); expect(PT.tmPelaajaMiksi('y_h1', 'en')).toBeNull(); expect(PT.tmPelaajaMiksi('x', 'fi')).toBeNull();
  });
  it('ikäryhmä: leikkijä (_laskeStage 1_leikkija) = 8_12, muut 13_19', () => {
    expect(PT.tmPelaajaIkaryhma('1_leikkija')).toBe('8_12'); expect(PT.tmPelaajaIkaryhma('2_rakentaja')).toBe('13_19'); expect(PT.tmPelaajaIkaryhma('3_showcase')).toBe('13_19'); expect(PT.tmPelaajaIkaryhma(undefined)).toBe('13_19');
  });
});

describe('tmTanaanOsat: pelaajaTeksti', () => {
  const jf = { konsepti_avain: 'y_h1', konsepti_nimi: 'X', alku: '2026-12-01', kesto_vk: 6 };
  const fn = (ika, kieli) => PT.tmPelaajaTekstiFn({ ikaryhma: ika, kieli });
  it('korvaa tekstin, säilyttää kirjaimen ja koodin (tunnistus koodilla)', () => {
    const nyt = TK.tmTanaanOsat(jf, { kaanon, max: 26 }), uusi = TK.tmTanaanOsat(jf, { kaanon, max: 26, pelaajaTeksti: fn('13_19', 'fi') });
    expect(uusi.map((o) => [o.k, o.koodi])).toEqual(nyt.map((o) => [o.k, o.koodi])); expect(uusi[0].teksti).toBe('Katso ympärillesi, ennen kuin pallo tulee.'); expect(nyt[0].teksti).toMatch(/^Käännä pää/);
    expect(TK.tmTanaanOsat(jf, { kaanon, pelaajaTeksti: fn('8_12', 'sv') })[1].teksti).toBe('Möt bollen.');
  });
  it('ilman funktiota, en-kielellä ja tuntemattomalla aiheella nykyinen teksti', () => {
    const nyt = TK.tmTanaanOsat(jf, { kaanon, max: 26 });
    expect(TK.tmTanaanOsat(jf, { kaanon, max: 26, pelaajaTeksti: fn('13_19', 'en') })).toEqual(nyt);
    expect(TK.tmTanaanOsat(jf, { kaanon, max: 26, pelaajaTeksti: () => null })).toEqual(nyt);
    expect(TK.tmTanaanOsat(Object.assign({}, jf, { konsepti_avain: 'seura_oma' }), { kaanon: () => ({ kpi: [{ koodi: 'a', teksti: 'Oma' }] }), pelaajaTeksti: fn('13_19', 'fi') })[0].teksti).toBe('Oma');
  });
  it('seuran oma tai muokattu ydinasia ja jakson omat osat voittavat pelaajatekstin', () => {
    const muokattu = (a) => Object.assign({}, kaanon(a), { lahde: 'seura', _seura_kentat: ['kpi'], kpi: [{ koodi: 'a', teksti: 'Seuran oma osa' }] }), ei = TK.tmTanaanOsat(jf, { kaanon: muokattu, pelaajaTeksti: fn('13_19', 'fi') });
    expect(ei[0].teksti).toBe('Seuran oma osa');
    expect(TK.tmTanaanOsat(Object.assign({}, jf, { osat: ['Valmentajan osa'] }), { kaanon, pelaajaTeksti: fn('13_19', 'fi') })[0].teksti).toBe('Valmentajan osa');
    const vainNimi = Object.assign({}, kaanon('y_h1'), { lahde: 'seura', _seura_kentat: ['nimi'] });   // seura muokkasi vain nimeä → ydinasiat kanonin → pelaajateksti
    expect(TK.tmTanaanOsat(jf, { kaanon: () => vainNimi, pelaajaTeksti: fn('13_19', 'fi') })[0].teksti).toBe('Katso ympärillesi, ennen kuin pallo tulee.');
  });
  it('sunnuntain kysymykset: näyttö pelaajatekstillä, TALLENNUS raakalla kanonin tekstillä (valmentaja lukee nykyiset)', () => {
    const p = { id: 'p1', jaksofokus: Object.assign({}, jf, { alku: '2026-12-01' }) }, tanaan = '2026-12-13';
    const nayt = VK.tmVkKysymykset(p.jaksofokus, { kaanon, tanaan, pelaajaTeksti: fn('13_19', 'fi') }), raaka = VK.tmVkKysymykset(p.jaksofokus, { kaanon, tanaan });
    expect(nayt.map((q) => q.osa)).toEqual(raaka.map((q) => q.osa)); expect(nayt[0].teksti).toBe('Katso ympärillesi, ennen kuin pallo tulee.'); expect(raaka[0].teksti).toMatch(/^Käännä pää/);
    const olio = VK.tmVkTallennusolio(p, { A: 'usein', B: 'joskus', C: 'ei_viela' }, '', { tanaan, kaanon }); expect(olio && olio.data.vastaukset[0].teksti).toMatch(/^Käännä pää/); expect(olio.data.vastaukset.map((v) => v.osa)).toEqual(['A', 'B', 'C']);
  });
});

describe('tmOhjeVaiheet ja päivän treenin ohje', () => {
  const OHJEET = ['Naruhypyt 3×15s päkiäkontaktilla (ei kantapää maahan). Sitten tolpan reunalla: pohjeeksentrinen 3×10 — nosta varpailla ylös, laske kantapää hitaasti alas tolpan reunan ali.', 'Yksi lause vain.', 'Tee n. 5 min. Sitten lepo. Toista. Lopuksi venyttele. Valmis.', 'Ensin. Sitten. Vielä. Lopuksi. Valmis. Hyvä.', ''];
  it('enintään 3 vaihetta; sanat ja järjestys ennallaan; lyhenteen piste ei jaa', () => {
    for (const o of OHJEET) { const v = PT.tmOhjeVaiheet(o); expect(v.length).toBeLessThanOrEqual(3); expect(v.join(' ')).toBe(o.replace(/\s+/g, ' ').trim()); }
    expect(PT.tmOhjeVaiheet(OHJEET[0]).length).toBe(2); expect(PT.tmOhjeVaiheet(OHJEET[1]).length).toBe(1); expect(PT.tmOhjeVaiheet(OHJEET[2])[0]).toBe('Tee n. 5 min. Sitten lepo.');
  });
  it('tmPaivanTreeniHTML: 13_19 → vaiheet; 8_12 ja ilman ikäryhmää → yksi kappale kuten ennen', () => {
    const h = { nimi: 'Treeni', ohje: OHJEET[0], kesto: '15 min' };
    const a = TK.tmPaivanTreeniHTML(h, { ikaryhma: '13_19' }), b = TK.tmPaivanTreeniHTML(h, { ikaryhma: '8_12' }), c = TK.tmPaivanTreeniHTML(h, {});
    expect((a.match(/class="k1-vaihe"/g) || []).length).toBe(2); expect(b).not.toContain('k1-vaihe'); expect(c).toBe(b); expect(a).toContain('Sitten tolpan reunalla');
    expect(TK.tmPaivanTreeniHTML({ nimi: 'T', ohje: 'Yksi lause.' }, { ikaryhma: '13_19' })).not.toContain('k1-vaihe');
  });
});

describe('vain pelaajan sovellus', () => {
  it('Pelaaja_v7 lataa libit ja antaa funktion; muut sovellukset eivät', () => {
    const pel = lue('TalentMaster_Pelaaja_v7.html');
    expect(pel).toContain('lib/tm_pelaajatekstit_data.js'); expect(pel).toContain('lib/tm_pelaajatekstit.js'); expect(pel.indexOf('lib/tm_pelaajatekstit.js')).toBeLessThan(pel.indexOf('lib/tm_tanaan_kentta.js'));
    expect((pel.match(/pelaajaTeksti: _p7PtFn\(\)/g) || []).length).toBe(4);   // Tänään, sunnuntain kysymykset (näyttö), Minä, jakson valinta (osat pelaajan sanoin)
    expect(pel).toMatch(/tmVkTallennusolio\(_pelaaja, V\.valinnat, V\.lause, \{ tanaan: V\.pvm, kaanon: \(typeof tmKonseptiKaanon === 'function'\) \? tmKonseptiKaanon : null \}\)/);   // tallennus raaka: ei pelaajaTeksti
    for (const f of ['TalentMaster_Master_v16.html', 'TalentMaster_VP_v25.html', 'TalentMaster_Kehitystyopoyta.html', 'TalentMaster_Vanhempi_v2.html', 'lib/tm_kehitystyopoyta.js', 'lib/tm_kt_polku.js']) if (existsSync(new URL('../' + f, import.meta.url))) expect(lue(f), f).not.toMatch(/pelaajaTeksti|TM_PELAAJATEKSTIT/);
  });
  it('SW-allowlist sisältää molemmat libit', () => { const sw = lue('sw_pelaaja.js'); expect(sw).toContain("/lib/tm_pelaajatekstit'"); expect(/tm_pelaajatekstit/.test(sw)).toBe(true); });
});
