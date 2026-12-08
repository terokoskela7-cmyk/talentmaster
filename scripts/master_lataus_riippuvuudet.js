'use strict';
/* Staattinen ylätaso-analyysi (acorn): mitä globaaleja skripti LUKEE latauksessaan (ylätaso + heti ajettavat IIFE-rungot; muut funktiot ovat myöhässä ajettavia).
   Käyttö: scripts/master_vaihe2.js:n VAIHE1_LIB-listan todennus (tests/master_vaihe2.test.js) ja vaiheistuslistan teko (docs/VAIHE0_MASTER_PUHELIN_ANALYYSI.md §5).
   Rajoitus: nimet tunnistetaan ylätason function/var/let/const/class-määrittelyistä ja `window|root|g|self.X =` -sijoituksista; dynaamiset nimet (window[x]) jäävät huomaamatta → selaintesti on toinen verkko. */
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');

const FUNKTIO = /Function/;
function jasenna(koodi) { try { return acorn.parse(koodi, { ecmaVersion: 'latest', allowReturnOutsideFunction: true }); } catch (e) { return null; } }

/** tiedostot: { polku: koodi } → { maarit: Map nimi→Set(polku), ast: { polku: AST } } */
function indeksoi(tiedostot) {
  const maarit = new Map(), ast = {};
  const lisaa = (n, f) => { if (!maarit.has(n)) maarit.set(n, new Set()); maarit.get(n).add(f); };
  for (const f of Object.keys(tiedostot)) {
    const a = jasenna(tiedostot[f]); if (!a) continue; ast[f] = a;
    for (const s of a.body) {
      if (s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') lisaa(s.id.name, f);
      if (s.type === 'VariableDeclaration') for (const d of s.declarations) if (d.id.type === 'Identifier') lisaa(d.id.name, f);
    }
    for (const m of tiedostot[f].matchAll(/\b(?:window|root|g|self|global|globalThis|ns|w|G)\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)) lisaa(m[1], f);
    for (const m of tiedostot[f].matchAll(/Object\.defineProperty\((?:window|root|g|self),\s*'([A-Za-z_$][\w$]*)'/g)) lisaa(m[1], f);
  }
  return { maarit, ast };
}

/** Funktion (tai ohjelman) OMAT deklaraatiot (var/let/const/function/class + parametrit), ei sisäfunktioiden: varjostavat saman nimisen globaalin kirjaston nimen (esim. IIFE:n `var D3_DIMS`). */
function omat(fn) {
  const n = new Set();
  const nimet = (p) => { if (!p) return; if (p.type === 'Identifier') n.add(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach((x) => nimet(x.value || x.argument)); else if (p.type === 'ArrayPattern') p.elements.forEach(nimet); else if (p.type === 'AssignmentPattern') nimet(p.left); else if (p.type === 'RestElement') nimet(p.argument); };
  (fn.params || []).forEach(nimet);
  (function k(x, juuri) {
    if (!x || typeof x.type !== 'string') return;
    if (!juuri && FUNKTIO.test(x.type)) { if (x.type === 'FunctionDeclaration' && x.id) n.add(x.id.name); return; }
    if (x.type === 'VariableDeclarator') nimet(x.id);
    if (x.type === 'ClassDeclaration' && x.id) n.add(x.id.name);
    for (const key in x) { if (key === 'loc' || key === 'start' || key === 'end') continue; const c = x[key]; if (Array.isArray(c)) c.forEach((y) => k(y, false)); else if (c && typeof c.type === 'string') k(c, false); }
  })(fn.body || fn, true);
  return n;
}

/** Tiedoston lataushetken viittaukset toisten tiedostojen nimiin: Map nimi → [rivit]. */
function latausViittaukset(f, idx) {
  const ulos = new Map(), a = idx.ast[f]; if (!a) return ulos;
  const talleta = (nimi, rivi) => { if (!ulos.has(nimi)) ulos.set(nimi, []); ulos.get(nimi).push(rivi); };
  const skoopit = [];   // heti ajettavien funktioiden (IIFE) omat nimet — varjostavat globaalit
  (function kavele(n, anc, myohassa) {
    if (!n || typeof n.type !== 'string') return;
    let m = myohassa, sisaan = false;
    if (FUNKTIO.test(n.type)) {
      const p = anc[anc.length - 1], pp = anc[anc.length - 2];
      const heti = p && ((p.type === 'CallExpression' && p.callee === n) || (p.type === 'MemberExpression' && /^(call|apply)$/.test(p.property.name) && pp && pp.type === 'CallExpression' && pp.callee === p) || (p.type === 'UnaryExpression' && pp && pp.type === 'CallExpression'));
      if (!heti) m = true; else { skoopit.push(omat(n)); sisaan = true; }
    }
    if (!m) {
      const p = anc[anc.length - 1];
      if (n.type === 'Identifier') {
        const ohita = p && ((p.type === 'MemberExpression' && p.property === n && !p.computed) || (p.type === 'Property' && p.key === n && !p.computed && !p.shorthand) || (/Function|Class/.test(p.type) && p.id === n) || (p.type === 'VariableDeclarator' && p.id === n));
        const mm = idx.maarit.get(n.name);
        if (!ohita && mm && !mm.has(f) && !skoopit.some((x) => x.has(n.name))) talleta(n.name, n.loc ? n.loc.start.line : 0);
      }
      if (n.type === 'MemberExpression' && !n.computed && n.object.type === 'Identifier' && /^(window|self|root|g|global|globalThis|G)$/.test(n.object.name)) {
        const mm = idx.maarit.get(n.property.name);
        if (mm && !mm.has(f) && !(p && p.type === 'AssignmentExpression' && p.left === n)) talleta(n.property.name, 0);
      }
    }
    anc.push(n);
    for (const k in n) { if (k === 'loc' || k === 'start' || k === 'end') continue; const c = n[k]; if (Array.isArray(c)) c.forEach((x) => kavele(x, anc, m)); else if (c && typeof c.type === 'string') kavele(c, anc, m); }
    anc.pop(); if (sisaan) skoopit.pop();
  })(a, [], false);
  return ulos;
}

/** → { tiedosto: [polut joihin lataushetkellä viitataan] } kaikille tiedostoille. */
function riippuvuudet(tiedostot) {
  const idx = indeksoi(tiedostot), ulos = {};
  for (const f of Object.keys(tiedostot)) {
    const d = {}; for (const [nimi] of latausViittaukset(f, idx)) for (const g of idx.maarit.get(nimi)) if (g !== f) (d[g] = d[g] || new Set()).add(nimi);
    ulos[f] = d;
  }
  return ulos;
}

/** Lukee juuresta lib/*.js + tm-bus.js (+ harjoitelogiikka_v4) ja annetun pääskriptin. */
function lueTiedostot(juuri, paaNimi, paaJs) {
  const t = {};
  for (const f of fs.readdirSync(path.join(juuri, 'lib')).filter((x) => x.endsWith('.js') && x !== 'tm_pelaaja_sdk.js')) t['lib/' + f] = fs.readFileSync(path.join(juuri, 'lib', f), 'utf8');
  for (const f of ['tm-bus.js', 'harjoitelogiikka_v4.js']) if (fs.existsSync(path.join(juuri, f))) t[f] = fs.readFileSync(path.join(juuri, f), 'utf8');
  t[paaNimi] = paaJs; return t;
}

module.exports = { indeksoi, latausViittaukset, riippuvuudet, lueTiedostot };
