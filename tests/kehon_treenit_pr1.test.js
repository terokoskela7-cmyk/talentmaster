/* KEHON TREENIT PR 1 (PM 31.12.2026, CODE_BRIEF_KEHON_TREENIT kohta 1):
   1) profiilin nimi (Maestro, Railgun, Shadowstep, Titan) pois treenin NÄYTETYSTÄ otsikosta kaikilla kielillä; tunniste (pankin nimi / käännöskartan avain) ennallaan.
   2) viikon osa = pelaajan valinta → yksi rivi "Tällä viikolla · sinun valintasi"; eri osa → kaksi riviä kuten ennen. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const H = require('../harjoitelogiikka_v4.js'), C = require('../lib/tm_tanaan_c3.js'), JV = require('../lib/tm_jakson_valinta.js'), UI = require('../lib/tm_jakson_valinta_ui.js'), KH = require('../lib/tm_kotiharjoitteet.js');
const PROFIILI = /^(Maestro|Railgun|Shadowstep|Titan)\s+[—–-]\s/;
function withLang(lang, fn) { const e = global.tmNykyinenKieli; global.tmNykyinenKieli = () => lang; try { return fn(); } finally { if (e === undefined) delete global.tmNykyinenKieli; else global.tmNykyinenKieli = e; } }
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

describe('1 · profiilin nimi pois näytetystä otsikosta', () => {
  it('_hNayto: neljä profiilinimeä, ajatusviivat, ei muuta', () => {
    expect(H._hNayto('Maestro — Mittaa ensikosketuksesi')).toBe('Mittaa ensikosketuksesi');
    expect(H._hNayto('Railgun – Nopea')).toBe('Nopea'); expect(H._hNayto('Shadowstep - Dribbeli')).toBe('Dribbeli'); expect(H._hNayto('Titan — Voima')).toBe('Voima');
    expect(H._hNayto('Sisäteräsyöttö — tarkka ja toistettava')).toBe('Sisäteräsyöttö — tarkka ja toistettava');   // muu ajatusviivallinen nimi ei muutu
    expect(H._hNayto('Maestro')).toBe('Maestro'); expect(H._hNayto('Maestro — ')).toBe('Maestro — '); expect(H._hNayto('Maestron sääntö')).toBe('Maestron sääntö');
    expect(H._hNayto(null)).toBe(null); expect(H._hNayto(undefined)).toBe(undefined);
  });
  it('tunniste ennallaan: pankin T-nimet ja sv-käännöskartan avaimet säilyvät profiilinimellä', () => {
    const nimet = []; Object.values(H.PANKKI.T).forEach((sarja) => Object.values(sarja).forEach((h) => { if (h && h.nimi) nimet.push(h.nimi); }));
    expect(nimet.filter((n) => PROFIILI.test(n)).length).toBeGreaterThan(0);   // pankissa nimi on yhä "Maestro — …" (avain)
    expect(H.HARJOITE_I18N.sv.sisalto['Maestro — Pysäytys sisäterällä']).toBe('Maestro — Stopp med insidan');
    withLang('sv', () => { expect(H._hT('Maestro — Pysäytys sisäterällä')).toBe('Maestro — Stopp med insidan'); expect(H._hNayto(H._hT('Maestro — Pysäytys sisäterällä'))).toBe('Stopp med insidan'); });
  });
  it('pelaajan päivän harjoite: ei profiilinimeä missään kuukaudessa, ikävaiheessa tai kielessä (fi/sv); nimi ei tyhjene', () => {
    let n = 0, maestro = 0;
    for (const kieli of ['fi', 'sv']) withLang(kieli, () => {
      for (const vuosi of [2018, 2015, 2012, 2009, 2007]) for (let kk = 1; kk <= 12; kk++) for (const pv of ['03', '10', '17', '24']) {
        const d = H.valitsePaivanHarjoite({ syntymaVuosi: vuosi, luotu: '2026-01-01', seuraId: 'kpv' }, H.PANKKI, '2026-' + String(kk).padStart(2, '0') + '-' + pv);
        if (!d || typeof d.nimi !== 'string') continue; n++;
        expect(d.nimi, kieli + ' ' + vuosi + ' ' + kk).not.toMatch(PROFIILI); expect(d.nimi.length).toBeGreaterThan(2);
        if (d.nimi === 'Mittaa ensikosketuksesi' || d.nimi === 'Mät din första touch' || /ensikosketu|första touch/.test(d.nimi)) maestro++;
      }
    });
    expect(n).toBeGreaterThan(100);
  });
  it('TM:n oletuskotiharjoite (tm_koti_oletus): profiilinimi pois pelaajan näkymästä; seuran oma nimi ei muutu; valmentajan (ilman sisaltoT) nimi ennallaan', () => {
    const rivit = [{ lahde: 'tm', nimi: 'Maestro — Mittaa ensikosketuksesi', kesto_min: 5 }, { lahde: 'seura', nimi: 'Maestro — seuran oma', kesto_min: 5 }];
    const pelaaja = KH.tmKotiharjoitteetHTML(rivit, { esc, sisaltoT: (s) => s }), valmentaja = KH.tmKotiharjoitteetHTML(rivit, { esc });
    expect(pelaaja).toContain('>Mittaa ensikosketuksesi'); expect(pelaaja).not.toContain('Maestro — Mittaa'); expect(pelaaja).toContain('Maestro — seuran oma');
    expect(valmentaja).toContain('Maestro — Mittaa ensikosketuksesi');
  });
  it('vanhat kirjaukset: kirjattava nimi tulee samasta valinnasta (nimi), tunniste tehty_D ei riipu nimestä', () => {
    const fs = require('fs'), html = fs.readFileSync(require('path').join(__dirname, '..', 'TalentMaster_Pelaaja_v7.html'), 'utf8');
    expect(html).toMatch(/onJoKirjattu: \(pvm\) => _onkoKirjattuTanaan\('D', pvm\)/); expect(html).toContain("kirjausData['tehty_' + tyyppi] = true;");
  });
});

describe('2 · viikon osa = pelaajan valinta → yksi rivi', () => {
  const osat = [{ k: 'a', koodi: 'ydin1', teksti: 'Ensikosketus' }, { k: 'b', koodi: 'ydin2', teksti: 'Katse ylös' }, { k: 'c', koodi: 'ydin3', teksti: 'Kääntyminen' }];
  const x = (osa) => ({ tila: 'jakso', viikko: { n: 3, k: 6 }, kesto_vk: 6, nimi: 'Aihe', vahvuus: 'Vahva', osat, viikonOsa: osa, kaikki: osat.map((o) => ({ k: o.k, teksti: o.teksti, tila: o.k === osa ? 'nyt' : 'harjoittelet' })) });
  const jvF = (valinta, teko) => (sama) => UI.tmJvViikollaHTML({ esc, t: (k) => k, teksti: valinta.oma || (osat.filter((o) => o.koodi === valinta.koodi)[0] || {}).teksti, teko: teko || '', sama: sama || false });
  const sivu = (osa, valinta, ika, teko) => C.tmC3HTML({ t: (k) => k, esc, x: x(osa), nimi: 'Aino', paiva: '2026-12-29', ika, kentta: () => '<div class="kt"></div>', jvValinta: valinta, frag: { treeni: '<section data-tr-kortti></section>', jvViikolla: valinta ? jvF(valinta, teko) : '' } });
  const lkm = (h, s) => h.split(s).length - 1;
  it('tmJvSamaOsa: koodi, kirjain, sama oma teksti → true; muu osa, oma eri teksti, ei valintaa → false', () => {
    expect(JV.tmJvSamaOsa({ koodi: 'ydin1', oma: null, teksti: '' }, osat[0])).toBe(true); expect(JV.tmJvSamaOsa({ koodi: 'a', oma: null, teksti: '' }, osat[0])).toBe(true);
    expect(JV.tmJvSamaOsa({ koodi: null, oma: 'Ensikosketus', teksti: '' }, osat[0])).toBe(true);
    expect(JV.tmJvSamaOsa({ koodi: 'ydin2', oma: null, teksti: '' }, osat[0])).toBe(false); expect(JV.tmJvSamaOsa({ koodi: null, oma: 'Jotain muuta', teksti: '' }, osat[0])).toBe(false);
    expect(JV.tmJvSamaOsa(null, osat[0])).toBe(false); expect(JV.tmJvSamaOsa({ koodi: 'a' }, null)).toBe(false);
  });
  it('Rakentaja, sama osa: yksi rivi "Tällä viikolla · sinun valintasi", osan lause kerran, ei erillistä "tällä viikolla" -lohkoa', () => {
    const h = sivu('a', { koodi: 'ydin1', oma: null, teksti: '' }, 'rakentaja');
    expect(lkm(h, 'Tällä viikolla · sinun valintasi')).toBe(1); expect(lkm(h, 'Ensikosketus')).toBe(1); expect(h).not.toContain('data-c3-viikolla'); expect(h).not.toContain('Sinun valintasi tässä jaksossa'); expect(h).toContain('data-jv-sama');
  });
  it('Rakentaja, eri osa: kaksi riviä kuten ennen (viikon osa + "Sinun valintasi")', () => {
    const h = sivu('a', { koodi: 'ydin2', oma: null, teksti: '' }, 'rakentaja');
    expect(h).toContain('data-c3-viikolla'); expect(h).toContain('Ensikosketus'); expect(h).toContain('Sinun valintasi tässä jaksossa'); expect(h).toContain('Katse ylös'); expect(h).not.toMatch(/ällä viikolla · sinun valintasi/); expect(h).not.toContain('data-jv-sama');
  });
  it('ei valintaa: vain viikon osa kuten ennen', () => {
    const h = sivu('a', null, 'rakentaja'); expect(h).toContain('data-c3-viikolla'); expect(h).not.toContain('valintasi'); 
  });
  it('Showcase, sama osa: osalistan "nyt"-merkki kantaa rivin, valintalaatikko vain viikkoteolle; eri osa: kuten ennen', () => {
    const sama = sivu('a', { koodi: 'ydin1', oma: null, teksti: '' }, 'showcase', 'Kaksi treeniä viikossa');
    expect(sama).toContain('data-c4-osalista'); expect(lkm(sama, 'tällä viikolla · sinun valintasi')).toBe(1); expect(sama).not.toContain('Sinun valintasi tässä jaksossa'); expect(lkm(sama, 'Ensikosketus')).toBe(1); expect(sama).toContain('Kaksi treeniä viikossa');
    expect(sivu('a', { koodi: 'ydin1', oma: null, teksti: '' }, 'showcase')).not.toContain('data-jv-viikolla');   // ei viikkotekoa → ei laatikkoa
    const eri = sivu('a', { koodi: 'ydin2', oma: null, teksti: '' }, 'showcase'); expect(eri).toContain('Sinun valintasi tässä jaksossa'); expect(eri).toContain('tällä viikolla');
  });
  it('Leikkija: ei valintariviä lainkaan (K5), ei muutosta', () => {
    const h = sivu('a', { koodi: 'ydin1', oma: null, teksti: '' }, 'leikkija'); expect(h).not.toContain('data-jv-viikolla'); expect(h).not.toMatch(/ällä viikolla · sinun valintasi/);
  });
  it('vanha kutsutapa (jvViikolla merkkijono): ennallaan', () => {
    const h = C.tmC3HTML({ t: (k) => k, esc, x: x('a'), nimi: 'Aino', paiva: '2026-12-29', kentta: () => '', frag: { jvViikolla: '<i>jv</i>' } }); expect(h).toContain('<i>jv</i>'); expect(h).toContain('data-c3-viikolla');
  });
  it('tekstit kolmella kielellä (erä 126): fi / sv (PM) / en', () => {
    const L = require('../lib/tm_lang.js').TM_LANG; expect(L.fi.pelaaja.valinta_talla_viikolla_sinun).toBe('Tällä viikolla · sinun valintasi'); expect(L.sv.pelaaja.valinta_talla_viikolla_sinun).toBe('Den här veckan · ditt val'); expect(L.en.pelaaja.valinta_talla_viikolla_sinun).toBe('This week · your choice');
  });
});
