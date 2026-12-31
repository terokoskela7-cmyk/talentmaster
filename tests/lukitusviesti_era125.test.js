/* Erä 125: lukitusviestin teksti (fi/sv/en) merkki merkiltä palautuksesta; odotusaika 15 min kaikilla kolmella kielellä. */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
const require = createRequire(import.meta.url);
const V = require('../scripts/i18n_vie_sv_era125_lukitus.cjs');
const JUURI = join(__dirname, '..');
const lue = (f) => readFileSync(join(JUURI, f), 'utf8');
const SHA = '12d5574d36471a16fe6158701cca95c18d1334098274241080e5aebed8233387';
const palautus = () => JSON.parse(lue(V.PALAUTUS)).osiot.tekstit.rivit['pelaaja.' + V.AVAIN];
const arvo = (k) => require('../lib/tm_lang.js').TM_LANG[k].pelaaja[V.AVAIN];   // Node-haara: tm_lang.js yhdistää sv/en-paketit
describe('erä 125 · lukitusviesti', () => {
  it('palautustiedosto = PM:n versio (sha) ja yksi rivi, kolme kieltä', () => {
    expect(createHash('sha256').update(readFileSync(join(JUURI, V.PALAUTUS))).digest('hex')).toBe(SHA);
    expect(Object.keys(JSON.parse(lue(V.PALAUTUS)).osiot.tekstit.rivit)).toEqual(['pelaaja.' + V.AVAIN]);
  });
  for (const k of ['fi', 'sv', 'en']) it(k + ': koodin teksti = palautuksen teksti merkki merkiltä, ei vanhaa, sisältää 15', () => {
    const r = palautus()[k]; expect(arvo(k)).toBe(r); expect(r).toContain('15');
    expect(lue(V.TIEDOSTO[k])).not.toContain(V.q(V.VANHA[k]));
  });
  it('vienti idempotentti: ei muutettavaa', () => { const t = V.vie({ kuiva: true }); expect(t.virheet).toEqual([]); expect(t.tehty).toEqual([]); expect(t.ohitettu).toEqual(['fi', 'sv', 'en']); });
  it('vain tämä avain muuttui: functions/ ja Rules koskemattomat', () => {
    const { execSync } = require('child_process');
    let d = ''; try { d = execSync('git diff --name-only origin/main...HEAD', { cwd: JUURI, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { return; }   // ei origin/mainia (matala kloonaus CI:ssä) → ohitetaan
    d = d.split('\n').filter(Boolean);
    expect(d.filter((f) => /^functions\/|firestore\.rules|storage\.rules/.test(f))).toEqual([]);
  });
});
