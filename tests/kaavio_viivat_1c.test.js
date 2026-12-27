/* PR 1c — viivojen merkitys: syöttö yhtenäinen, juoksu katkoviiva; kuljetus (aalto) ja laukaus (kaksoisviiva) ennallaan.
   Renderöijä ajetaan vm-hiekkalaatikossa pienellä DOM-tynkällä (createElementNS → olio jolla on attribuutit ja lapset). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import vm from 'vm';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ROOT = join(__dirname, '..');
const lue = (p) => readFileSync(join(ROOT, p), 'utf8');

function luoRender() {
  const solmu = (tag) => ({ tag, attrs: {}, lapset: [], setAttribute(k, v) { this.attrs[k] = String(v); }, append(...x) { this.lapset.push(...x); }, appendChild(x) { this.lapset.push(x); }, set textContent(v) { this.teksti = v; } });
  const sb = { Math, JSON, Object, Array, String, Number, document: { createElementNS: (ns, t) => solmu(t) }, module: { exports: {} } };
  sb.window = undefined;
  vm.createContext(sb);
  vm.runInContext(lue('lib/tm_kaavio_render.js'), sb);
  return sb.module.exports;
}
const R = luoRender();
const kaikki = (n, f, ulos = []) => { if (f(n)) ulos.push(n); (n.lapset || []).forEach((c) => kaikki(c, f, ulos)); return ulos; };
const spec = (tyyppi) => ({
  avain: 'y_h0', suunta: 'ylos', pelimuoto: '8v8', nimi: { fi: 'x' },
  pelaajat: [{ id: 'O1', joukkue: 'oma', rooli: 'tuki', x: 30, y: 70 }, { id: 'O2', joukkue: 'oma', rooli: 'tuki', x: 60, y: 40 }],
  liikkeet: [{ id: 'L1', tyyppi, from: { ref: 'O1' }, to: { ref: 'O2' } }]
});
const viivat = (svg) => kaikki(svg, (n) => (n.tag === 'line' || n.tag === 'path') && n.attrs.stroke === 'var(--accent)' && n.attrs['stroke-width'] !== undefined && !n.attrs.fill?.startsWith?.('var(--accent)'));

describe('kaavion viiva: merkitys', () => {
  it('syöttö: yhtenäinen viiva, ei stroke-dasharray', () => {
    const l = kaikki(R.drawSpec(spec('syotto'), 'fi'), (n) => n.tag === 'line' && n.attrs['marker-end']);
    expect(l.length).toBe(1); expect(l[0].attrs['stroke-dasharray']).toBeUndefined();
  });
  it('juoksu: katkoviiva (6 4)', () => {
    const l = kaikki(R.drawSpec(spec('juoksu'), 'fi'), (n) => n.tag === 'line' && n.attrs['marker-end']);
    expect(l.length).toBe(1); expect(l[0].attrs['stroke-dasharray']).toBe('6 4');
  });
  it('kuljetus ennallaan: aaltopolku ilman dasharrayta', () => {
    const p = kaikki(R.drawSpec(spec('kuljetus'), 'fi'), (n) => n.tag === 'path' && n.attrs['marker-end']);
    expect(p.length).toBe(1); expect(p[0].attrs['stroke-dasharray']).toBeUndefined(); expect(p[0].attrs.d).toMatch(/^M[\d.]+,[\d.]+( L[-\d.e]+,[-\d.e]+){10,}/);
  });
  it('laukaus ennallaan: kaksi rinnakkaista yhtenäistä viivaa', () => {
    const l = kaikki(R.drawSpec(spec('laukaus'), 'fi'), (n) => n.tag === 'line' && n.attrs['stroke-width'] === '1.5');
    expect(l.length).toBe(2); expect(l.every((x) => x.attrs['stroke-dasharray'] === undefined)).toBe(true);
  });
});

describe('viivanäyte = sama funktio kuin kaavion viiva', () => {
  const nayteViiva = (ty) => kaikki(R.viivaNayte(ty, 32), (n) => (n.tag === 'line' || n.tag === 'path') && n.attrs['marker-end'] !== undefined);
  it('syöttö yhtenäinen, juoksu katkoviiva samalla dasharraylla kuin kuvassa', () => {
    expect(nayteViiva('syotto')[0].attrs['stroke-dasharray']).toBeUndefined();
    expect(nayteViiva('juoksu')[0].attrs['stroke-dasharray']).toBe('6 4');
  });
  it('kuljetus aalto, laukaus kaksoisviiva', () => {
    expect(nayteViiva('kuljetus')[0].tag).toBe('path');
    const l = kaikki(R.viivaNayte('laukaus', 32), (n) => n.tag === 'line');
    expect(l.length).toBe(2);
  });
  it('näytteellä on omat markerit (ei riipu toisen SVG:n defs-lohkosta)', () => {
    const svg = R.viivaNayte('syotto', 32);
    const idt = kaikki(svg, (n) => n.tag === 'marker').map((m) => m.attrs.id);
    expect(idt).toContain('n-ah-teal');
    expect(nayteViiva('syotto')[0].attrs['marker-end']).toBe('url(#n-ah-teal)');
  });
  it('viivaa ei piirretä kahdessa paikassa: drawSpec kutsuu liikeViiva-funktiota', () => {
    expect(lue('lib/tm_kaavio_render.js')).toMatch(/liikeViiva\(g,li\.tyyppi,/);
    expect(lue('lib/tm_kaavio_render.js').match(/stroke-dasharray"\]="6 4"/g).length).toBe(1);
  });
});

describe('editori, pelaajan selite, dokumentaatio', () => {
  it('editorin neljä liikenappia saavat näytteen, tiedosto ei kasva (katto 2092)', () => {
    const ui = lue('lib/tm_kaavio_ui.js');
    expect(ui).toMatch(/_kaavioOnLiiketyokalu\(t\.k\) && typeof viivaNayte === 'function'[\s\S]*?viivaNayte\(t\.k, 32\)\.outerHTML/);
    expect(ui.split('\n').length).toBeLessThanOrEqual(2093);
  });
  it('pelaajan kaavionäkymä: selite vain kuvan viivoista, sanat kieliavaimina fi/en/sv', () => {
    const p7 = lue('TalentMaster_Pelaaja_v7.html');
    expect(p7).toMatch(/function _p7KaavioSelite\(spec\)/);
    expect(p7).toMatch(/kaytossa\[l\.tyyppi\] = 1/); expect(p7).toMatch(/if \(!kaytossa\[ty\]\) return;/);
    expect(p7).toMatch(/_p7KaavioSelite\(_p7KaavioValittu\.spec\)/);
    const L = { fi: lue('lib/tm_lang.js'), en: lue('lib/tm_lang_en.js'), sv: lue('lib/tm_lang_sv.js') };
    for (const k of Object.keys(L)) for (const a of ['viiva_syotto', 'viiva_juoksu', 'viiva_kuljetus', 'viiva_laukaus']) expect(L[k]).toContain(a + ':');
    expect(L.sv).toMatch(/viiva_syotto: 'Passning', viiva_juoksu: 'Löpning', viiva_kuljetus: 'Föring', viiva_laukaus: 'Skott'/);
  });
  it('skeeman notaatiotaulukko: juoksu katkonuoli, syöttö yhtenäinen nuoli', () => {
    const h = lue('docs/tm_kaavio_spec_skeema.html');
    expect(h).toMatch(/<b>juoksu<\/b><\/td><td>katkonuoli/); expect(h).toMatch(/<b>syotto<\/b><\/td><td>yhtenäinen nuoli/);
  });
  it('vain luku -skripti löytää viivasanat tekstikentistä', () => {
    const { loydaViivasanat } = require('../scripts/diag_kaavio_viivasanat.js');
    const o = loydaViivasanat({ nimi: { fi: 'Syöttö katkoviivalla' }, selitteet: [{ t: { sv: 'streckad linje' } }, { t: { fi: 'ei mitään' } }] });
    expect(o.map((x) => x.polku)).toEqual(['nimi.fi', 'selitteet[0].t.sv']);
  });
});
