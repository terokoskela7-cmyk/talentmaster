/* PR 1d · Masterin kytkentä (TalentMaster_Master_v16.html): "Jakson teemat" -lista #seasonTeemat ilman Kenttä-lippua. Master-kytkentä puretaan lähteestä ja ajetaan vm-sandboxissa oikeilla libeillä
   (ReferenceError näkyisi tässä; new Function ei riitä). Ei oikeita seuroja eikä pelaajia. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import vm from 'vm';
const require = createRequire(import.meta.url);
const MA = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'TalentMaster_Master_v16.html'), 'utf8');
const V = require('../lib/tm_teemavalinta.js'), VL = require('../lib/tm_valmennuslinja.js'), KT = require('../lib/tm_kalenteri_taytto.js'), J = require('../lib/tm_joukkue.js');
const rivi = (id, o) => Object.assign({ id, joukkue: 'Demo U13', joukkue_id: 'demo_u13', teema: 'Syöttäminen', alkaa: '2026-11-02', paattyy: '2026-12-13', tila: 'hyvaksytty' }, o || {});
function ymp({ rooli = 'vp', sa = false, demo = false, rivit = [rivi('a', { konsepti: ['y_h2'] }), rivi('b'), rivi('c', { teema: 'Nopeus' })], pelimuoto = '11v11' } = {}) {
  const store = { 'valmennuslinja/teemat': { jaksot: JSON.parse(JSON.stringify(rivit)) }, 'valmennuslinja/teemat_luonnos': { jaksot: [] }, 'valmennuslinja/joukkueharjoittelu': { rivit: [{ joukkue: 'Demo U13', teema: 'Nopeus', taito_avainasiat: ['Nopea ensikosketus'] }] } };
  const log = { toast: [], luvut: [], kirj: 0, el: { seasonTeemat: { innerHTML: '', querySelector: () => null } } }, kentat = {};
  const dok = (p) => ({ get: async () => { log.luvut.push(p); return { exists: store[p] !== undefined, data: () => JSON.parse(JSON.stringify(store[p])) }; } });
  const db = { collection: () => ({ doc: () => ({ collection: () => ({ doc: (id) => { const r = 'valmennuslinja/' + id; return Object.assign(dok(r), { _p: r }); } }) }) }),
    runTransaction: async (fn) => { const tx = { get: async (ref) => dok(ref._p).get(), update: (ref, p) => { store[ref._p] = Object.assign({}, store[ref._p], JSON.parse(JSON.stringify(p))); log.kirj++; } }; return fn(tx); } };
  const sb = { _db: db, _seuraId: 'demo', _demo: demo, _joukkue: 'Demo U13', _mJoukkueDocs: [{ id: 'demo_u13', nimi: 'Demo U13', pelimuoto }], _rooli: rooli, _superAdmin: sa, masterT: (x) => x, toast: (t, k) => log.toast.push([t, k]),
    tmEtsiJoukkueDoc: J.tmEtsiJoukkueDoc, document: { getElementById: (id) => log.el[id] || null, querySelector: (s) => { const m = /data-tv-rivi="([^"]+)"/.exec(s); return m ? { querySelector: (q) => { const n = /data-tv-kentta="(\w+)"/.exec(q)[1]; return n in (kentat[m[1]] || {}) ? { value: kentat[m[1]][n] } : null; } } : null; } },
    window: { TM_TEEMAVALINTA: V, TM_VALMENNUSLINJA: VL, TM_KALENTERI_TAYTTO: KT } };
  sb._mLataaTeemat = async (uusi) => { if (sb.window._mTeemat !== undefined) return true; const t = store['valmennuslinja/teemat'], l = store['valmennuslinja/teemat_luonnos']; sb.window._mTeemat = VL.tmTeemaKerros(t, l); sb.window._mTeematSeura = sb._seuraId; return true; };
  sb.window.document = sb.document; vm.createContext(sb);
  const i = MA.indexOf('function _mTvEnv()'); expect(i, 'Master-kytkentä').toBeGreaterThan(-1);
  vm.runInContext(MA.slice(i, MA.indexOf('\n', MA.indexOf('window._mTvRender = function', i))), sb);
  return { sb, log, store, kentat };
}
describe('Masterin kytkentä', () => {
  it('lähde: kontti #seasonTeemat, skripti ladataan, _mTvRender kutsutaan _mJjRenderin alussa (ennen Kenttä-lippua), Master ei kasva rivikaton (11 700) yli', () => {
    expect(MA).toContain('<div id="seasonTeemat"></div>'); expect(MA).toContain('<script src="lib/tm_teemavalinta.js"></script>');
    const r = MA.indexOf('async function _mJjRender()'), l = MA.indexOf('_mJjLataaLiput()', r); expect(MA.indexOf('window._mTvRender()', r)).toBeGreaterThan(r); expect(MA.indexOf('window._mTvRender()', r)).toBeLessThan(l);
    expect(MA.split('\n').length - 1).toBeLessThanOrEqual(11700);
  });
  it('VP: lista piirtyy ilman lippua ("1/3 valittu", tallennusnapit, Seuran linjassa); valinta tallentuu transaktiolla, lista päivittyy "2/3 valittu"; muu rivi säilyy', async () => {
    const e = ymp(); await e.sb.window._mTvRender(); let h = e.log.el.seasonTeemat.innerHTML;
    expect(h).toContain('1/3 valittu'); expect((h.match(/data-tv-tallenna/g) || []).length).toBe(3); expect(h).toContain('Seuran linjassa: Nopea ensikosketus'); expect(h).toContain('Ehdotus: Syöttäminen');
    e.kentat.b = { t1: 'y_h2', t2: '', j1v: 'rakentelu', j1a: 'j_h2', j2v: '', j2a: '' };
    await e.sb.window._mTvTallenna('b'); expect(e.log.kirj).toBe(1); expect(e.store['valmennuslinja/teemat'].jaksot.map((r) => r.konsepti)).toEqual([['y_h2'], ['y_h2'], undefined]);
    expect(e.store['valmennuslinja/teemat'].jaksot[1].joukkuekonsepti).toEqual([{ vaihe: 'rakentelu', aihe: 'j_h2' }]); expect(e.log.toast[0][0]).toBe('Valinta tallennettu'); h = e.log.el.seasonTeemat.innerHTML; expect(h).toContain('2/3 valittu');
  });
  it('Käytä: ehdotus tallentuu vain napautuksella (ei ennen); tallentaa pelaajan taidon, joukkueen valinta säilyy', async () => {
    const e = ymp(); await e.sb.window._mTvRender(); expect(e.log.kirj).toBe(0); e.kentat.b = { j1v: 'avaaminen', j1a: '' }; await e.sb.window._mTvTallenna('b', 'y_h2');
    expect(e.store['valmennuslinja/teemat'].jaksot[1]).toMatchObject({ konsepti: ['y_h2'], joukkuekonsepti: [{ vaihe: 'avaaminen', aihe: null }] });
  });
  it('valmentaja ja seurasihteeri näkevät valinnat mutta ei tallennusnappeja; SA saa; demo ja puuttuva joukkue → ei listaa', async () => {
    for (const rooli of ['valmentaja', 'seurasihteeri']) { const e = ymp({ rooli }); await e.sb.window._mTvRender(); const h = e.log.el.seasonTeemat.innerHTML; expect(h, rooli).toContain('1/3 valittu'); expect(h, rooli).not.toContain('data-tv-tallenna'); }
    const sa = ymp({ rooli: 'valmentaja', sa: true }); await sa.sb.window._mTvRender(); expect(sa.log.el.seasonTeemat.innerHTML).toContain('data-tv-tallenna');
    const d = ymp({ demo: true }); await d.sb.window._mTvRender(); expect(d.log.el.seasonTeemat.innerHTML).toBe(''); expect(d.log.luvut).toEqual([]);
    const tyhja = ymp({ rivit: [] }); await tyhja.sb.window._mTvRender(); expect(tyhja.log.el.seasonTeemat.innerHTML).toBe('');
  });
  it('rivi poistunut tallennusten välissä → virhe-toast eikä kirjoitusta; 5v5-joukkue: vain kaksi vaihetta', async () => {
    const e = ymp(); await e.sb.window._mTvRender(); e.store['valmennuslinja/teemat'].jaksot = e.store['valmennuslinja/teemat'].jaksot.filter((r) => r.id !== 'b'); e.kentat.b = { t1: 'y_h2' };
    await e.sb.window._mTvTallenna('b'); expect(e.log.kirj).toBe(0); expect(e.log.toast.pop()).toEqual(['Teemariviä ei enää ole — päivitä sivu', 'error']);
    const p = ymp({ pelimuoto: '5v5' }); await p.sb.window._mTvRender(); const m = /data-tv-kentta="j1v"[^>]*>(.*?)<\/select>/.exec(p.log.el.seasonTeemat.innerHTML); expect((m[1].match(/<option/g) || []).length - 1).toBe(2);
  });
});
