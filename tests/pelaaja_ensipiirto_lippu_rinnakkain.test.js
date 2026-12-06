/* Pelaaja · ensipiirron häntä (docs/VAIHE0_PELAAJA_B_PROTOTYYPPI.md §6.13.2, PÄÄTÖS 6.12.2026): (1) _lataaTekniikka ei piirrä (go('a1') piirtää saman datan), (2) lippu (liput/julkiset) + pankki (ketjuna lippuun) luetaan
   RINNAKKAIN pelaajadokumentin kanssa — seuraId argumentista/tokenista (Rules: liput/{id} → onLiputLuku → onPelaajanSeura(seuraId)); ensipiirto on suoraan Kenttä (ei rA1 → rA1Kentta -vaihtoa = ei lisäpiirtoa),
   (3) päivän kirjaukset/<pvm> ennakkohaussa (_ennakkoKaynnista) ja _paivitaTehtyNapit kuluttaa sen: ei uutta lukua per piirto. Ei verkkoa: vm-hiekkalaatikko + tynkä-db, oikeat funktiot lähdekoodista. */
import { describe, it, expect } from 'vitest';
import vm from 'vm';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
const SRC = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'TalentMaster_Pelaaja_v7.html'), 'utf8');
const odota = (ms = 3) => new Promise((r) => setTimeout(r, ms));
function funktio(nimi) {
  const m = new RegExp('^(?:async )?function ' + nimi + '\\(', 'm').exec(SRC); if (!m) throw new Error('funktiota ei löydy: ' + nimi);
  const rivit = SRC.slice(m.index).split('\n'), eka = rivit[0];
  if ((eka.match(/\{/g) || []).length === (eka.match(/\}/g) || []).length && /\}\s*(\/\/.*|\/\*.*\*\/)?\s*$/.test(eka)) return eka;
  const ulos = [eka]; for (let i = 1; i < rivit.length; i++) { ulos.push(rivit[i]); if (rivit[i] === '}') break; } return ulos.join('\n');
}
const NIMET = ['_ennakkoId', '_ennakkoOta', '_ennakkoKenttaLippu', '_ennakkoAloita', '_hakuLiput', '_hakuPankki', '_hakuKirjausPaiva', '_paivaIso', '_p7KenttaKaytossa', '_p7LataaLiput', '_paivitaTehtyNapit', '_merkitseNappiTehdyksi'];
const KOODI = 'var _ennakko = { id: null, p: Object.create(null) }; var _ennakkoAlku = null;\nwindow._p7Liput = undefined;\n' + NIMET.map(funktio).join('\n');

/** viive = liput-lukun kesto ms (lukua EI ole pelaajadokumenttiin sidottu). */
function luo(opts = {}) {
  const haut = []; const draws = { n: 0 };
  const ketju = (polku) => ({ collection: (x) => ketju(polku.concat(x)), doc: (x) => ketju(polku.concat(x)), where: () => ketju(polku),
    get() { haut.push(polku.join('/')); const liput = polku.indexOf('liput') >= 0;
      return new Promise((r) => setTimeout(() => r(liput ? { exists: true, data: () => ({ kentta: opts.lippu !== false }) } : { exists: polku[polku.length - 1] === opts.tanaan, data: () => ({ tehty_D: true }), docs: [], forEach() {} }), liput ? (opts.viive || 0) : 0)); } });
  const ctx = { console: { warn() {}, log() {}, error() {} }, Promise, setTimeout, Object, Date, Array, JSON, String, Math, document: { getElementById: (id) => (id === 'dKirjausBtn' ? {} : null), querySelectorAll: () => [] },
    _isDemoUser: false, _ladattu: {}, _tab: 'tanaan', _sc: 'main', TM_LIPUT: require('../lib/tm_liput.js'), _pelaaja: opts.pelaaja === false ? null : { id: 'p1', seuraId: 's1' }, draw() { draws.n++; }, _ennakkoKaynnista() {}, _ennakkoVaihe2Valmis: () => true, _merkitseNappiTehdyksi() {}, window: null };
  ctx.window = ctx; ctx._db = { collection: (x) => ketju([x]) }; ctx._auth = { currentUser: {} };
  vm.createContext(ctx); vm.runInContext(KOODI, ctx);
  return { ctx, haut, draws, aja: (s) => vm.runInContext(s, ctx) };
}

describe('lippu + pankki rinnakkain pelaajadokumentin kanssa → ensipiirto suoraan Kenttä', () => {
  it('lippu luetaan ENNEN pelaajadokumenttia (_pelaaja vielä null), vain seuraId:llä; Kenttä-näkymä heti ilman piirtoa', async () => {
    const t = luo({ pelaaja: false }); t.aja("_ennakkoAloita('s1')");
    expect(t.haut).toEqual(['seurat/s1/liput/julkiset']);   // ei pelaajadokumenttia / pelaajaId:tä
    await odota();
    expect(t.aja('_p7KenttaKaytossa()')).toBe(true); expect(t.aja('_ladattu.k1liput')).toBe(true); expect(t.draws.n).toBe(0);
    expect(t.aja("(typeof _p7KenttaKaytossa==='function' && _p7KenttaKaytossa()) ? 'Kenttä' : 'rA1'")).toBe('Kenttä');   // draw():n valintalauseke: 1. piirto jo Kenttä
  });
  it('pankki ketjutettu lippuun ja lähtee samoin ennen dokumenttia; lippu pois → ei pankkilukua, ensipiirto rA1', async () => {
    const t = luo({ pelaaja: false }); t.aja("_ennakkoAloita('s1')"); await odota(); expect(t.haut).toEqual(['seurat/s1/liput/julkiset', 'seurat/s1/harjoitepankki']);
    const e = luo({ pelaaja: false, lippu: false }); e.aja("_ennakkoAloita('s1')"); await odota(); expect(e.haut).toEqual(['seurat/s1/liput/julkiset']); expect(e.aja('_p7KenttaKaytossa()')).toBe(false);
  });
  it('ENNEN (ilman aikaista aloitusta): ensipiirto on rA1 ja Kenttä tulee vasta lisäpiirrolla; NYT: ei lisäpiirtoa', async () => {
    const a = luo({ viive: 5 }); expect(a.aja('_p7KenttaKaytossa()')).toBe(false); await odota(15); expect(a.draws.n).toBe(1);   // vanha polku: _p7LataaLiput → draw()
    const b = luo({ pelaaja: false, viive: 5 }); b.aja("_ennakkoAloita('s1')"); await odota(15); b.aja("_pelaaja = { id: 'p1', seuraId: 's1' }");
    expect(b.aja('_p7KenttaKaytossa()')).toBe(true); await odota(10); expect(b.draws.n).toBe(0);
  });
  it('lippu ei ehdi ennen 1. piirtoa → varapolku kuten ennen (yksi lisäpiirto), lukuja ei tuplata', async () => {
    const t = luo({ pelaaja: false, viive: 20 }); t.aja("_ennakkoAloita('s1')"); t.aja("_pelaaja = { id: 'p1', seuraId: 's1' }; _ennakko.id = _ennakkoId(); _ennakko.p.liput = _ennakkoAlku.liput");   // = _ennakkoKaynnista:n rekisteröinti (_ea.liput)
    expect(t.aja('_p7KenttaKaytossa()')).toBe(false); await odota(40); expect(t.haut.filter((x) => /liput/.test(x)).length).toBe(1); expect(t.aja('window._p7Liput')).toBe(true);
  });
  it('lippuvirhe: kuluttajan catch kuten ennen (kentta=false), ei unhandled rejectionia', async () => {
    const k = []; const kuuntele = (r) => k.push(r); process.on('unhandledRejection', kuuntele);
    try { const t = luo({ pelaaja: false }); t.aja("_db = { collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ({ get: () => Promise.reject(new Error('verkko')) }) }) }) }) }"); t.aja("_ennakkoAloita('s1')"); await odota(); expect(k).toEqual([]); }
    finally { process.off('unhandledRejection', kuuntele); }
  });
  it('ei demossa / ilman authia / ilman seuraId:tä', () => {
    for (const a of ['_isDemoUser = true', '_auth = {}', '_db = null']) { const t = luo({ pelaaja: false }); t.aja(a); t.aja("_ennakkoAloita('s1')"); expect(t.haut, a).toEqual([]); }
    const t = luo({ pelaaja: false }); t.aja('_ennakkoAloita(null)'); expect(t.haut).toEqual([]);
  });
});

describe('päivän kirjaukset/<pvm> ennakkohaussa; piirto kuluttaa sen', () => {
  it('_paivitaTehtyNapit ottaa ennakkolupauksen (kerran), muuten lukee itse; ei lisälukua', async () => {
    const t = luo({ tanaan: '2026-12-06' }); const pvm = t.aja('_paivaIso()');
    t.ctx._paivaIso = () => '2026-12-06'; t.aja("_paivaIso = function () { return '2026-12-06'; }");
    t.aja("_ennakko.id = _ennakkoId(); _ennakko.p['kirjaus_2026-12-06'] = _hakuKirjausPaiva()"); expect(t.haut).toEqual(['seurat/s1/pelaajat/p1/kirjaukset/2026-12-06']); expect(pvm).toMatch(/^\d{4}-\d\d-\d\d$/);
    await t.aja('_paivitaTehtyNapit()'); expect(t.haut.length).toBe(1);   // ennakosta, ei uutta lukua
    await t.aja('_paivitaTehtyNapit()'); expect(t.haut.length).toBe(2);   // 2. piirto (esim. _alustaOmatoimi) lukee tuoreen (kirjauksen jälkeen ei vanhaa välimuistia)
  });
  it('staattiset vartijat: _ennakkoKaynnista tilaa päivän dokumentin; _lataaOmaPelaaja aloittaa lipun ennen pelaajadokumentin .get():iä; _lataaTekniikka ei piirrä; dedup-luku (_onkoKirjattuTanaan) pysyy tuoreena', () => {
    expect(funktio('_ennakkoKaynnista')).toMatch(/lisaa\('kirjaus_' \+ _paivaIso\(\), _hakuKirjausPaiva\)/);
    const f = funktio('_lataaOmaPelaaja'); expect(f.indexOf('_ennakkoAloita(seuraId)')).toBeGreaterThan(0); expect(f.indexOf('_ennakkoAloita(seuraId)')).toBeLessThan(f.indexOf('.get()'));
    expect(funktio('_lataaTekniikka').replace(/\/\/.*$/gm, '')).not.toMatch(/\bdraw\(/);
    expect(funktio('_onkoKirjattuTanaan')).not.toMatch(/_ennakkoOta/);   // kirjauksen dedup ei saa käyttää ennakkoa (kirjaus voi muuttua)
  });
});
