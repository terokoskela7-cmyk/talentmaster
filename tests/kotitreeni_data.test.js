/* Kehon treenit PR A — data: lähde = generoitu lib, lista_id/kasvu täsmäävät tm_kasvupyrahdys.js:ään, kielletyt sanat, {n}-paikkamerkit (CODE_BRIEF_KEHON_TREENIT.md 1.1, 1.3). */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs'; import crypto from 'crypto'; import path from 'path';
const require = createRequire(import.meta.url);
const ROOT = path.join(__dirname, '..');
const LAHDE = fs.readFileSync(path.join(ROOT, 'docs/data/kotiharjoitteet_v1.json'), 'utf8'), J = JSON.parse(LAHDE);
const D = require('../lib/tm_kotitreeni_data.js'), KP = require('../lib/tm_kasvupyrahdys.js'), GEN = require('../scripts/generoi_kotiharjoitteet.cjs');
const muodot = (h) => h.muodot.concat(h.kasvu_muodot || []).concat(h.kevyt ? [Object.assign({ taso: 'kevyt' }, h.kevyt)] : []);
const tekstit = (h) => { const u = []; muodot(h).forEach((m) => ['fi', 'sv'].forEach((k) => Object.keys(m[k]).forEach((a) => u.push(m[k][a])))); ['fi', 'sv'].forEach((k) => u.push(h.nimi[k])); if (h.jakson_loppu) Object.values(h.jakson_loppu).forEach((x) => u.push(x.fi, x.sv)); return u; };

describe('kotiharjoitteet · data = lähde (sha) ja generaattori', () => {
  it('lib/tm_kotitreeni_data.js vastaa docs/data/kotiharjoitteet_v1.json:ia tavu tavulta (generaattori --tarkista) ja kantaa lähteen sha256:n', () => {
    expect(GEN.aja(true)).toBe(true);
    expect(D.sha).toBe(crypto.createHash('sha256').update(LAHDE).digest('hex'));
    expect(JSON.stringify(D.harjoitteet)).toBe(JSON.stringify(J.harjoitteet)); expect(JSON.stringify(D.parit)).toBe(JSON.stringify(J.parit));
  });
  it('22 harjoitetta, uniikit tunnisteet, pareissa vain olemassa olevia perustan liikkeitä oikeasta ikäryhmästä', () => {
    expect(D.harjoitteet).toHaveLength(22); expect(new Set(D.harjoitteet.map((h) => h.id)).size).toBe(22);
    Object.keys(D.parit).forEach((ry) => D.parit[ry].forEach((pari) => pari.forEach((id) => { const h = D.harjoitteet.find((x) => x.id === id); expect(h, id).toBeTruthy(); expect(h.ika).toBe(ry); expect(h.teema).toBe('perusta'); })));
  });
  it('lib/tm_kotitreeni.js enintään 500 riviä', () => { expect(fs.readFileSync(path.join(ROOT, 'lib/tm_kotitreeni.js'), 'utf8').split('\n').length).toBeLessThanOrEqual(500); });
});

describe('kotiharjoitteet · lista_id ja kasvumerkintä (1.1 kohta 3)', () => {
  const rivit = {}; KP.TAULU.concat(KP.UUDET).forEach((r) => { rivit[r.id] = r; });
  it('jokainen lista_id löytyy tm_kasvupyrahdys.js:stä; muodon kasvu k → listan n on k (poikkeus lista_kevennetty); null = uutena hyväksytty 31.12.', () => {
    let tarkistettu = 0, nulleja = 0;
    D.harjoitteet.forEach((h) => muodot(h).forEach((m) => {
      if (m.lista_id == null) { nulleja++; if (m.hyvaksytty_31_12 !== undefined) expect(m.hyvaksytty_31_12, h.id + ':' + m.taso).toBe(true); return; }
      const r = rivit[m.lista_id]; expect(r, h.id + ':' + m.taso + ' ' + m.lista_id).toBeTruthy(); tarkistettu++;
      if (m.kasvu === 'k' && !m.lista_kevennetty) expect(r.n, h.id + ':' + m.taso + ' ' + m.lista_id).toBe('k');
    }));
    expect(tarkistettu).toBeGreaterThan(30); expect(nulleja).toBeGreaterThan(0);
  });
  it('lista_kevennetty on vain muodolla, jonka lista on kevennetty (n = v) — ei muuten piilota ristiriitaa', () => {
    D.harjoitteet.forEach((h) => muodot(h).forEach((m) => { if (m.lista_kevennetty) { expect(rivit[m.lista_id].n).not.toBe('k'); expect(m.kasvu).toBe('k'); } }));
  });
});

describe('kotiharjoitteet · tekstit', () => {
  it('mikään fi- tai sv-teksti ei sisällä: taso, level, %, kasvu, tillväxt, heikko, svag', () => {
    const KIELLETTY = /taso|level|%|kasvu|tillväxt|heikko|svag/i;
    D.harjoitteet.forEach((h) => tekstit(h).forEach((t) => expect(t, h.id).not.toMatch(KIELLETTY)));
  });
  it('5-loikka, Lonkan 90/90 ja Avautuva kirja eivät esiinny missään (teksteissä eikä tunnisteissa)', () => {
    const koko = JSON.stringify(D.harjoitteet) + JSON.stringify(D.parit);
    expect(koko).not.toMatch(/5-loikka|5-loikk|90\/90|Avautuva kirja|avautuva kirja|Lonkan 90/i);
  });
  it('kaikissa muodoissa on kaikki tekstikentät fi ja sv, ei tyhjiä; {n} täyttyy aina kentistä portaat / n_oletus / paluu_n', () => {
    D.harjoitteet.forEach((h) => muodot(h).forEach((m) => {
      ['nimi', 'alku', 'tee', 'onnistut', 'pelissa', 'maara'].forEach((k) => { expect(String(m.fi[k] || '').trim(), h.id + m.taso + k).not.toBe(''); expect(String(m.sv[k] || '').trim(), h.id + m.taso + k + ' sv').not.toBe(''); });
      expect(!!String(m.fi.huomaa || '').trim(), h.id + m.taso + ' huomaa (tyhjä vain molemmilla kielillä: Lantionnosto)').toBe(!!String(m.sv.huomaa || '').trim());   // huomaa-rivi voi puuttua → PR B jättää rivin pois
      const onN = ['fi', 'sv'].some((l) => Object.values(m[l]).some((t) => /\{n\}/.test(t)));
      if (onN) expect(!!(m.portaat || m.n_oletus != null || m.paluu_n), h.id + ':' + m.taso).toBe(true);
      if (m.portaat) expect(onN).toBe(true);
    }));
  });
});
