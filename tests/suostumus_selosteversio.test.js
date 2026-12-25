/* Selosteversio talteen (#1394 kohta D, PM hyväksyi 25.12.2026): lomake lähettää selosteVersio '2026-12-25', vahvistaSuostumus tallentaa suostumus.selosteVersio (vain YYYY-MM-DD, muu → null). Toiminta: functions/test/pelaaja_ika.test.js. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
describe('selosteversio', () => {
  it('lomake lähettää selosteVersio:n, ja versio täsmää selosteen tiedostoon', () => {
    const h = lue('TalentMaster_Rekisterointi_Suostumus.html'); expect(h).toMatch(/selosteVersio:\s+'2026-12-25'/);
    expect(() => lue('docs/tietosuoja/seloste_2026-12-25_fi.md')).not.toThrow();
  });
  it('funktio lukee selosteVersio:n, validoi päivämäärämuodon ja jättää versio \'2026-v1\' ja suostumuskohdat ennalleen', () => {
    const f = lue('functions/suostumus_vahvistus.js'); expect(f).toMatch(/aikaleima, etunimi, selosteVersio \} = data/); expect(f).toMatch(/selosteVersio: \(typeof selosteVersio === 'string' && \/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/\.test\(selosteVersio\)\) \? selosteVersio : null/);
    expect(f).toContain("versio:      '2026-v1'");
  });
});
