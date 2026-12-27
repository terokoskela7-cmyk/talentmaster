/**
 * Taulun korjaukset (PR 1a): Kumoa peruu raahauksen, Tee uudelleen, uudet pelaajat vapaaseen
 * kohtaan, window.prompt pois selitteen lisäyksestä.
 *
 * Kumoa-testi ajaa TUOTANNON osoitinkäsittelijät (_kaavioPointerDown/Move/Up lib/tm_kaavio_ui.js:stä)
 * vm-hiekkalaatikossa — ei kopiota logiikasta. Virhe oli, että pointerup tallensi historiaan
 * raahauksen JÄLKEISEN tilan, jolloin Kumoa palautti saman paikan.
 * Testityngät nimetty kuten tuotannon muuttujat (drawSpec, _kuiToast…), jotta puuttuva viite
 * ei piiloudu.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
const require = createRequire(import.meta.url);
const E = require('../lib/tm_kaavio_editori.js');

const UI_SRC = fs.readFileSync(path.join(__dirname, '../lib/tm_kaavio_ui.js'), 'utf8');
const ED_SRC = fs.readFileSync(path.join(__dirname, '../lib/tm_kaavio_editori.js'), 'utf8');

function spec() {
  return {
    avain: 'y_h0', suunta: 'ylos', pelimuoto: '8v8',
    pelaajat: [
      { id: 'O1', joukkue: 'oma', rooli: 'tuki', x: 35, y: 74 },
      { id: 'O2', joukkue: 'oma', rooli: 'tuki', x: 70, y: 20 }
    ]
  };
}

/* Hiekkalaatikko: DOM-tynkät ovat tyhjiä (getElementById → null), joten piirtofunktiot palaavat
   ennen DOM-työtä. SVG-piste = clientX/clientY sellaisenaan (identtinen CTM). */
function luoUi(s, host) {
  const toastit = [];
  const sb = {
    console, Math, JSON, Object, Array, String, Number, Date, parseInt, parseFloat,
    document: { getElementById: () => null, createElementNS: () => ({ setAttribute() {}, addEventListener() {}, appendChild() {} }), body: { insertAdjacentHTML() {} } },
    drawSpec: () => ({}),
    setTimeout: () => 0,
    _kuiToast: (v) => toastit.push(v),
    toastit
  };
  sb.window = sb;
  if (host) sb.TM_KAAVIO_HOST = host;
  vm.createContext(sb);
  vm.runInContext(ED_SRC, sb);
  vm.runInContext(UI_SRC, sb);
  vm.runInContext('_kaavioTila.muokkaus = { spec: ' + JSON.stringify(s) + ' }; _kaavioTila.historia = [];', sb);
  return sb;
}
const ev = (x, y) => ({
  clientX: E.kaavioEdPX(x), clientY: E.kaavioEdPY(y), pointerId: 1,
  currentTarget: {
    createSVGPoint: () => ({ x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } }),
    getScreenCTM: () => ({ inverse: () => ({}) }),
    setPointerCapture() {}
  }
});
// matrixTransform palauttaa pisteen sellaisenaan
function osoitin(sb, tyyppi, x, y) {
  const e = ev(x, y);
  e.currentTarget.createSVGPoint = () => { const p = { x: 0, y: 0 }; p.matrixTransform = () => ({ x: p.x, y: p.y }); return p; };
  sb._e = e;
  vm.runInContext('_kaavio' + tyyppi + '(_e)', sb);
}
const pos = (sb, id) => {
  const p = vm.runInContext('_kaavioTila.muokkaus.spec', sb).pelaajat.find((q) => q.id === id);
  return [p.x, p.y];
};
const raahaa = (sb, x0, y0, x1, y1) => {
  osoitin(sb, 'PointerDown', x0, y0);
  osoitin(sb, 'PointerMove', (x0 + x1) / 2, (y0 + y1) / 2);
  osoitin(sb, 'PointerMove', x1, y1);
  osoitin(sb, 'PointerUp', x1, y1);
};

describe('Kumoa peruu raahauksen (virheen toisto)', () => {
  it('siirrä pelaaja (35,74) → (60,40), Kumoa kerran → (35,74)', () => {
    const sb = luoUi(spec());
    raahaa(sb, 35, 74, 60, 40);
    expect(pos(sb, 'O1')).toEqual([60, 40]);
    vm.runInContext('_kaavioKumoa()', sb);
    expect(pos(sb, 'O1')).toEqual([35, 74]);
  });
  it('raahaus luo täsmälleen yhden historiarivin, ja se on tila ENNEN raahausta', () => {
    const sb = luoUi(spec());
    raahaa(sb, 35, 74, 60, 40);
    const h = vm.runInContext('_kaavioTila.historia', sb);
    expect(h.length).toBe(1);
    expect(h[0].pelaajat.find((p) => p.id === 'O1')).toMatchObject({ x: 35, y: 74 });
  });
  it('pelkkä klikkaus (ei liikettä) ei luo historiariviä', () => {
    const sb = luoUi(spec());
    osoitin(sb, 'PointerDown', 35, 74);
    osoitin(sb, 'PointerUp', 35, 74);
    expect(vm.runInContext('_kaavioTila.historia.length', sb)).toBe(0);
  });
  it('kaksi raahausta, kaksi Kumoa → alkutila', () => {
    const sb = luoUi(spec());
    raahaa(sb, 35, 74, 60, 40);
    raahaa(sb, 60, 40, 20, 55);
    vm.runInContext('_kaavioKumoa()', sb);
    expect(pos(sb, 'O1')).toEqual([60, 40]);
    vm.runInContext('_kaavioKumoa()', sb);
    expect(pos(sb, 'O1')).toEqual([35, 74]);
  });
});

// Raahaus näyttöpikseleinä: pointerdown (x0,y0) → pointermove +dpx → pointerup. clientX/Y = näyttöpx.
function raahaaPx(sb, id, dpx) {
  const p = vm.runInContext('_kaavioTila.muokkaus.spec', sb).pelaajat.find((q) => q.id === id);
  const e0 = ev(p.x, p.y);
  const mk = (dx) => { const e = ev(p.x, p.y); e.clientX = e0.clientX + dx; e.currentTarget.createSVGPoint = () => { const q = { x: 0, y: 0 }; q.matrixTransform = () => ({ x: q.x, y: q.y }); return q; }; return e; };
  const aja = (nimi, e) => { sb._e = e; vm.runInContext('_kaavio' + nimi + '(_e)', sb); };
  aja('PointerDown', mk(0)); aja('PointerMove', mk(dpx)); aja('PointerUp', mk(dpx));
}
describe('Pieni raahaus: raja 6 näyttöpikseliä', () => {
  it('3 px → ei siirry, ei historiaa', () => {
    const sb = luoUi(spec());
    const ennen = pos(sb, 'O1');
    raahaaPx(sb, 'O1', 3);
    expect(pos(sb, 'O1')).toEqual(ennen);
    expect(vm.runInContext('_kaavioTila.historia.length', sb)).toBe(0);
  });
  it.each([8, 13])('%i px → siirtyy ja Kumoa palauttaa', (px) => {
    const sb = luoUi(spec());
    const ennen = pos(sb, 'O1');
    raahaaPx(sb, 'O1', px);
    expect(pos(sb, 'O1')).not.toEqual(ennen);
    expect(vm.runInContext('_kaavioTila.historia.length', sb)).toBe(1);
    vm.runInContext('_kaavioKumoa()', sb);
    expect(pos(sb, 'O1')).toEqual(ennen);
  });
  it('siirto → Kumoa → 13 px siirto → Tee uudelleen -pino on tyhjä', () => {
    const sb = luoUi(spec());
    raahaaPx(sb, 'O1', 8);
    vm.runInContext('_kaavioKumoa()', sb);
    expect(vm.runInContext('_kaavioTila.tulevat.length', sb)).toBe(1);
    raahaaPx(sb, 'O1', 13);
    expect(vm.runInContext('_kaavioTila.tulevat.length', sb)).toBe(0);
  });
});

describe('Suunta-työkalun lyhyt klikkaus', () => {
  it('ei historiariviä (mikään ei muutu)', () => {
    const sb = luoUi(spec());
    vm.runInContext("_kaavioTila.tyokalu = 'suunta'; _kaavioTila.veto = { pelaaja: 'O1', x: 0, y: 0 };", sb);
    osoitin(sb, 'PointerUp', 35, 74);
    expect(vm.runInContext('_kaavioTila.historia.length', sb)).toBe(0);
  });
});

describe('Selitekentän fokus', () => {
  it('focus() ajetaan setTimeoutilla (hiiren mousedown veisi sen muuten pois)', () => {
    expect(UI_SRC).toMatch(/setTimeout\(function \(\) \{ var _sk = document\.getElementById\('_kvSeliteTeksti'\)/);
  });
});

describe('Tee uudelleen', () => {
  it('Kumoa + Tee uudelleen palauttaa raahauksen', () => {
    const sb = luoUi(spec());
    raahaa(sb, 35, 74, 60, 40);
    vm.runInContext('_kaavioKumoa()', sb);
    vm.runInContext('_kaavioTeeUudelleen()', sb);
    expect(pos(sb, 'O1')).toEqual([60, 40]);
    vm.runInContext('_kaavioKumoa()', sb);
    expect(pos(sb, 'O1')).toEqual([35, 74]);
  });
  it('uusi muutos tyhjentää Tee uudelleen -pinon', () => {
    const sb = luoUi(spec());
    raahaa(sb, 35, 74, 60, 40);
    vm.runInContext('_kaavioKumoa()', sb);
    raahaa(sb, 35, 74, 10, 10);
    vm.runInContext('_kaavioTeeUudelleen()', sb);
    expect(pos(sb, 'O1')).toEqual([10, 10]);   // ei hypännyt vanhaan (60,40)
    expect(vm.runInContext('_kaavioTila.tulevat.length', sb)).toBe(0);
  });
  it('ilman tulevia muutoksia Tee uudelleen ei muuta mitään', () => {
    const sb = luoUi(spec());
    vm.runInContext('_kaavioTeeUudelleen()', sb);
    expect(pos(sb, 'O1')).toEqual([35, 74]);
  });
  it('puhtaat funktiot: kumoa/uudelleen eivät mutatoi syötettä', () => {
    const a = spec(), b = spec(); b.pelaajat[0].x = 99;
    const k = E.kaavioKumoaTila([a], [], b);
    expect(k.spec.pelaajat[0].x).toBe(35);
    expect(k.tulevat[0].pelaajat[0].x).toBe(99);
    const u = E.kaavioTeeUudelleenTila(k.historia, k.tulevat, k.spec);
    expect(u.spec.pelaajat[0].x).toBe(99);
    expect(u.historia[0].pelaajat[0].x).toBe(35);
  });
});

describe('Uudet pelaajat vapaaseen kohtaan', () => {
  const etaisyys = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  it('11 lisäystä: ei yhtään päällekkäistä (väli ≥ 8)', () => {
    let s = { avain: 'y_h0', suunta: 'ylos', pelimuoto: '11v11', pelaajat: [] };
    for (let i = 0; i < 11; i++) {
      const k = E.kaavioVapaaKohta(s, 'oma');
      s = E.kaavioLisaaPelaaja(s, { joukkue: 'oma', x: k.x, y: k.y }).spec;
    }
    expect(s.pelaajat.length).toBe(11);
    for (let i = 0; i < 11; i++) for (let j = i + 1; j < 11; j++) {
      expect(etaisyys(s.pelaajat[i], s.pelaajat[j])).toBeGreaterThanOrEqual(8);
    }
  });
  it('kenttä jo täynnä keskellä → lähin vapaa kohta, ei (50,50)', () => {
    const s = { pelimuoto: '8v8', pelaajat: [{ id: 'O1', joukkue: 'oma', x: 50, y: 50 }] };
    const k = E.kaavioVapaaKohta(s, 'oma');
    expect(etaisyys(k, { x: 50, y: 50 })).toBeGreaterThanOrEqual(8);
    expect(etaisyys(k, { x: 50, y: 50 })).toBeLessThan(12);   // lähin, ei kaukana
  });
  it('tyhjä kenttä → (50,50); molemmat joukkueet huomioidaan', () => {
    expect(E.kaavioVapaaKohta({ pelaajat: [] }, 'oma')).toEqual({ x: 50, y: 50 });
    const k = E.kaavioVapaaKohta({ pelaajat: [{ id: 'V1', joukkue: 'vastustaja', x: 50, y: 50 }] }, 'oma');
    expect(etaisyys(k, { x: 50, y: 50 })).toBeGreaterThanOrEqual(8);
  });
  it('UI: _kaavioLisaa ei jätä historiariviä, kun pelimuoto on täynnä', () => {
    const s = { avain: 'y_h0', suunta: 'ylos', pelimuoto: '1v1', pelaajat: [{ id: 'O1', joukkue: 'oma', x: 50, y: 50 }] };
    const sb = luoUi(s);
    vm.runInContext("_kaavioLisaa('pelaaja_oma')", sb);
    expect(vm.runInContext('_kaavioTila.historia.length', sb)).toBe(0);
  });
  it('UI: 11 × _kaavioLisaa ei tuota päällekkäisiä', () => {
    const sb = luoUi({ avain: 'y_h0', suunta: 'ylos', pelimuoto: '11v11', pelaajat: [] });
    for (let i = 0; i < 11; i++) vm.runInContext("_kaavioLisaa('pelaaja_oma')", sb);
    const ps = vm.runInContext('_kaavioTila.muokkaus.spec', sb).pelaajat;
    expect(ps.length).toBe(11);
    for (let i = 0; i < 11; i++) for (let j = i + 1; j < 11; j++) expect(etaisyys(ps[i], ps[j])).toBeGreaterThanOrEqual(8);
  });
});

describe('Selite ilman promptia', () => {
  const selitteet = (sb) => vm.runInContext('_kaavioTila.muokkaus.spec', sb).selitteet || [];
  it('klikkaus selite-työkalulla ei kutsu prompt():ia vaan avaa tekstikentän; vahvistus lisää selitteen', () => {
    const sb = luoUi(spec());
    sb.prompt = () => { throw new Error('prompt kutsuttu'); };
    vm.runInContext("_kaavioTila.tyokalu = 'selite'", sb);
    osoitin(sb, 'PointerDown', 40, 30);
    const od = vm.runInContext('_kaavioTila.seliteOdottaa', sb);
    expect(od.x).toBeCloseTo(40, 6); expect(od.y).toBeCloseTo(30, 6);
    expect(selitteet(sb).length).toBe(0);
    vm.runInContext("_kaavioSeliteVahvista('Syöttö väliin')", sb);
    expect(selitteet(sb).length).toBe(1);
    expect(vm.runInContext('_kaavioTila.historia.length', sb)).toBe(1);
    vm.runInContext('_kaavioKumoa()', sb);
    expect(selitteet(sb).length).toBe(0);
  });
  it('tyhjä teksti ei lisää, peruutus sulkee kentän', () => {
    const sb = luoUi(spec());
    vm.runInContext("_kaavioTila.tyokalu = 'selite'", sb);
    osoitin(sb, 'PointerDown', 40, 30);
    vm.runInContext("_kaavioSeliteVahvista('  ')", sb);
    expect(selitteet(sb).length).toBe(0);
    vm.runInContext('_kaavioSeliteVahvista(null)', sb);
    expect(vm.runInContext('_kaavioTila.seliteOdottaa', sb)).toBe(null);
  });
});

describe('Editorin napit ≥ 44 px, piirtoalue skaalautuu', () => {
  const edNapit = UI_SRC.slice(UI_SRC.indexOf('function _kaavioPiirraEditori'), UI_SRC.indexOf('// ── WRITE-PATH'));
  it('Kumoa, Tee uudelleen ja työkalupainikkeet ovat min-height 44', () => {
    expect(UI_SRC).toMatch(/_kaavioTeeUudelleen\(\)"[^>]*min-height:44px/);
    expect(UI_SRC).toMatch(/_kaavioKumoa\(\)"[^>]*min-height:44px/);
    expect(UI_SRC).not.toMatch(/min-height:28px/);
  });
  it('SVG ei ole kiinteä 300 px; säiliö enintään 560 px', () => {
    expect(UI_SRC).not.toMatch(/setAttribute\('style', 'width:300px/);
    expect(UI_SRC).toMatch(/id="_kvCanvas"[^>]*max-width:min\(560px,max\(240px,calc\(\(100vh - 200px\) \* \.667\)\)\)/);   // mahtuu näytön korkeuteen, 560 on yläraja
    expect(edNapit.length).toBeGreaterThan(0);
  });
});

describe('window.prompt pois', () => {
  it('lib/tm_kaavio_ui.js ei kutsu prompt():ia', () => {
    expect(UI_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')).not.toMatch(/\bprompt\s*\(/);
  });
});
