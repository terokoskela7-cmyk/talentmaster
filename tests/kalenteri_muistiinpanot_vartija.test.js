/**
 * Vartija (#882 vaihe 3, Rules v3.52): `muistiinpanot`-kenttää EI kirjoiteta kalenteritapahtuman dokumenttiin (pelaaja lukee kalenterin).
 * Sallittu ainoastaan: poisto (`muistiinpanot = FieldValue.delete()`) ja henkilokunta/muistiinpanot-alikokoelma.
 * Poikkeus: Excel_Tuonti (SA-siirtotyökalu, idempotentti; poistetaan R0-poiston yhteydessä 1.12.2026).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire as _kuoriReq } from 'module';
const { lueKuori } = _kuoriReq(import.meta.url)('../scripts/kuoren_lahde.js');   // Seura.html + seura/-osat (rivikattojen purku)
const lue = (f) => lueKuori(f);
const SOVELLUKSET = ['TalentMaster_VP_v25.html', 'TalentMaster_Master_v16.html', 'TalentMaster_Seura.html', 'TalentMaster_Pelaaja_v7.html', 'TalentMaster_Vanhempi_v2.html'];

// Koodirivit ilman //-kommentteja; palauttaa [rivinro, rivi] -parit joissa kenttä kirjoitetaan (avain `muistiinpanot:` tai sijoitus `.muistiinpanot =`)
function kirjoitukset(src) {
  const l = [];
  src.split('\n').forEach((rivi, i) => {
    const koodi = rivi.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
    if (/\bmuistiinpanot\s*:/.test(koodi) || /\.muistiinpanot\s*=(?!=)/.test(koodi)) l.push([i + 1, rivi.trim()]);
  });
  return l;
}

describe('vartija: tapahtumadokumentin muistiinpanot-kenttää ei kirjoiteta', () => {
  for (const f of SOVELLUKSET) {
    it(f + ': ei `muistiinpanot:`-avainta eikä muuta sijoitusta kuin FieldValue.delete()', () => {
      const huonot = kirjoitukset(lue(f)).filter(([, r]) => !/\.muistiinpanot\s*=\s*firebase\.firestore\.FieldValue\.delete\(\)/.test(r));
      expect(huonot).toEqual([]);
    });
  }
  it('vartija oikeasti nappaa: kirjoitus-avain ja sijoitus havaitaan, delete ei', () => {
    expect(kirjoitukset('const d = { muistiinpanot: null };').length).toBe(1);
    expect(kirjoitukset("upd.muistiinpanot = 'teksti';").length).toBe(1);
    expect(kirjoitukset('const muistiinpanot = await lataa(); // muistiinpanot: kommentti').length).toBe(0);
    expect(kirjoitukset('upd.muistiinpanot = firebase.firestore.FieldValue.delete();').length).toBe(1);   // havaitaan, mutta suodatetaan pois vartijassa
  });
  it('Rules v3.52: create ja update kieltävät kentän; poistava update mahdollinen (kielto request.resource.data-puolella)', () => {
    const r = (lue('tm_admin/firestore.rules') + lue('docs/RULES_CHANGELOG.md'));
    expect(r).toMatch(/firestore.rules v3\.(5[23456789]|60|61|62|63|64|65|66|67|68|69|70|71|72|73|74|75|76|77|78|79|80|81|82|83|84|85|86|87)/); expect(r).toContain('Muutokset v3.51 → v3.52');
    expect(r).toMatch(/allow create: if !\('muistiinpanot' in request\.resource\.data\)/);
    expect(r).toMatch(/allow update: if !\('muistiinpanot' in request\.resource\.data\)/);
    expect(r).toContain('match /henkilokunta/{dokId}');
  });
});
