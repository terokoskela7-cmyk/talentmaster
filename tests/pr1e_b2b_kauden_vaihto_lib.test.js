import { describe, test, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const K = require('../lib/tm_kauden_vaihto.js');

describe('PR 1e-B2b · kolmen tapauksen sääntö', () => {
  test('nimen ikä = vanha ikä → ehdotus; kirjain säilyy', () => {
    expect(K.tmKvArvioiTeksti('Sibbo-Vargarna P13', 13, 14)).toEqual({ tila: 'ehdotus', uusi: 'Sibbo-Vargarna P14' });
    expect(K.tmKvArvioiTeksti('KPV U8', 8, 9).uusi).toBe('KPV U9');
    expect(K.tmKvArvioiTeksti('KPV T 12', 12, 13).uusi).toBe('KPV T 13');
  });
  test('nimen ikä = uusi ikä → valmis (uusi ajo, ei P15)', () => {
    expect(K.tmKvArvioiTeksti('Sibbo-Vargarna P14', 13, 14)).toEqual({ tila: 'valmis' });
  });
  test('muu ikä → tarkista käsin, ei ehdotusta (KPV T18, vuosi 2010)', () => {
    const r = K.tmKvJoukkueRivi({ id: 'kpv_t18', nimi: 'KPV T18', vuosi: 2010 }, 2027);
    expect(r.tila).toBe('tarkista'); expect(r.nimi.uusi).toBeUndefined();
  });
  test('nimi ilman ikää jää ennalleen; vuosiluku nimessä ei ole ikä', () => {
    expect(K.tmKvArvioiTeksti('2014 Blå', 13, 14).tila).toBe('ei_ikaa');
    expect(K.tmKvArvioiTeksti('Edustus', 13, 14).tila).toBe('ei_ikaa');
  });
  test('vuosi puuttuu ja nimessä ikä → tarkista', () => {
    expect(K.tmKvJoukkueRivi({ id: 'x', nimi: 'KPV P13' }, 2027).tila).toBe('tarkista');
  });
  test('vuosi tekstinä ja numerona antaa saman tuloksen; ikaryhma erikseen (2014 Blå: nimi ei muutu, ikaryhma P12 → P13)', () => {
    const a = K.tmKvJoukkueRivi({ id: 's', nimi: 'Sibbo-Vargarna 2014 Blå', ikaryhma: 'P12', vuosi: '2014' }, 2027);
    const b = K.tmKvJoukkueRivi({ id: 's', nimi: 'Sibbo-Vargarna 2014 Blå', ikaryhma: 'P12', vuosi: 2014 }, 2027);
    expect(a).toEqual(b); expect(a.nimi.tila).toBe('ei_ikaa'); expect(a.ikaryhma).toEqual({ tila: 'ehdotus', uusi: 'P13' }); expect(a.tila).toBe('ehdotus');
  });
  test('toinen ajo ei nosta uudelleen: kohdekausi 2027, nimi jo P14', () => {
    const r = K.tmKvJoukkueRivi({ id: 'x', nimi: 'KPV P14', ikaryhma: 'P14', vuosi: 2013 }, 2027);
    expect(r.tila).toBe('valmis');
  });
});

describe('PR 1e-B2b · laskutusesto', () => {
  const sop = (alku) => ({ laskutettava: true, sopimus_alkaen: alku });
  test('estää vain: laskutettava, sopimus alkanut viimeistään edellisenä joulukuuna, raportti puuttuu', () => {
    expect(K.tmKvLaskutusEsto(sop('2026-11'), false, 2027)).toMatchObject({ estetty: true, syy: 'raportti_puuttuu', kk: '2026-12' });
    expect(K.tmKvLaskutusEsto(sop('2026-12'), false, 2027).estetty).toBe(true);
  });
  test('seura, jonka sopimus alkaa 2027-01: sallittu ilman raporttia', () => {
    expect(K.tmKvLaskutusEsto(sop('2027-01'), false, 2027).estetty).toBe(false);
  });
  test('raportti olemassa tai ei laskutettava → ei estoa', () => {
    expect(K.tmKvLaskutusEsto(sop('2026-11'), true, 2027).estetty).toBe(false);
    expect(K.tmKvLaskutusEsto({ laskutettava: false, sopimus_alkaen: '2026-01' }, false, 2027).estetty).toBe(false);
    expect(K.tmKvLaskutusEsto(null, false, 2027).estetty).toBe(false);
  });
  test('aktiivinen joukkue ei riitä ehdoksi (asetuksissa vain laskutettava ratkaisee)', () => {
    expect(K.tmKvLaskutusEsto({ laskutettava: false }, false, 2027).estetty).toBe(false);
  });
});

describe('PR 1e-B2b · nimikopiot tunnisteen mukaan', () => {
  const vanhat = { a: 'X P12', b: 'X P13' }, uudet = { a: 'X P13', b: 'X P14' };
  test('pelaaja kahdessa peräkkäisessä ikäluokassa: joukkueetNimet ei nouse kahdesti', () => {
    const p = { joukkue: 'X P13', joukkueNimi: 'X P13', joukkueet: ['a', 'b'], joukkueetNimet: ['X P12', 'X P13'] };
    const u = K.tmKvNimikopiot(p, { vanhat, uudet });
    expect(u.joukkueetNimet).toEqual(['X P13', 'X P14']);   // nimikorvaus olisi antanut ['X P14','X P14']
    expect(u.joukkue).toBe('X P14'); expect(u.joukkueNimi).toBe('X P14');   // ensisijainen = b (nimi X P13), uusi X P14
  });
  test('yksi jäsenyys → nimi asetetaan tunnisteen mukaan, vaikka vanha arvo olisi outo (katselmointi #1423 kohta 3)', () => {
    expect(K.tmKvNimikopiot({ joukkue: 'Outo', joukkueet: ['a'], joukkueetNimet: ['X P12'] }, { vanhat, uudet })).toEqual({ joukkue: 'X P13', joukkueetNimet: ['X P13'] });
  });
  test('useita jäsenyyksiä eikä nimi vastaa mitään → nimikenttiä ei arvata; tunnisteiden mukaiset listat päivittyvät', () => {
    const u2 = Object.assign({}, uudet, { b: 'X P14' }), v2 = Object.assign({}, vanhat, { b: 'X P13' });
    expect(K.tmKvNimikopiot({ joukkue: 'Outo', joukkueet: ['a', 'b'], joukkueetNimet: ['X P12', 'X P13'] }, { vanhat: v2, uudet: u2 })).toEqual({ joukkueetNimet: ['X P13', 'X P14'] });
  });
  test('käyttäjä: joukkueNimi, joukkueetNimet ja joukkueNimet', () => {
    const u = K.tmKvNimikopiot({ joukkueNimi: 'X P12', joukkueet: ['a'], joukkueetNimet: ['X P12'], joukkueNimet: ['X P12'] }, { vanhat, uudet });
    expect(u).toEqual({ joukkueNimi: 'X P13', joukkueetNimet: ['X P13'], joukkueNimet: ['X P13'] });
  });
  test('ei tunnisteita → ei muutosta; ei muutosta → tyhjä', () => {
    expect(K.tmKvNimikopiot({ joukkue: 'X P12' }, { vanhat, uudet })).toEqual({});
    expect(K.tmKvNimikopiot({ joukkueet: ['a'], joukkueetNimet: ['X P13'], joukkue: 'X P13' }, { vanhat, uudet: { a: 'X P13' } })).toEqual({});
  });
});

describe('PR 1e-B2b · tuplat ja nimi tunnisteen paikalla', () => {
  test('tuplat lopputuloksessa', () => {
    expect(K.tmKvTuplat([{ id: 'a', nimi: 'X P12' }, { id: 'b', nimi: 'X P13' }], { a: 'X P13' })).toEqual(['X P13']);
    expect(K.tmKvTuplat([{ id: 'a', nimi: 'X P12' }, { id: 'b', nimi: 'X P13' }], { a: 'X P13', b: 'X P14' })).toEqual([]);
  });
  test('nimi tunnisteen paikalla vs tuntematon', () => {
    const docs = [{ id: 'kpv_u13', nimi: 'KPV P13' }];
    expect(K.tmKvNimiTunnisteenPaikalla(['kpv_u13', 'KPV P13', 'roska'], docs)).toEqual({ nimia: ['KPV P13'], tuntemattomia: ['roska'] });
  });
});

describe('PR 1e-B2b · Excel-tuonnin syntymävuosivaroitus', () => {
  const docs = [{ id: 'kpv_u13', nimi: 'KPV P13', vuosi: 2014 }, { id: 'kpv_u14', nimi: 'KPV P14', vuosi: '2013' }, { id: 'edustus', nimi: 'Edustus' }];
  const r = (sv, j, rivi) => ({ syntymaVuosi: sv, _joukkueId: j, _rivi: rivi });
  test('vanha tiedosto: "KPV P13" + 2013 syntyneitä → yleinen varoitus suunta −1 ja ehdotus (joukkue, jonka vuosi = syntymävuosi)', () => {
    const t = K.tmKvTuontiVuosiTarkistus([r(2013, 'kpv_u13', 2), r(2013, 'kpv_u13', 3), r(2013, 'kpv_u13', 4), r(2014, 'kpv_u13', 5)], docs);
    expect(t.vertailtavia).toBe(4); expect(t.eroja.length).toBe(3);
    expect(t.yleinen).toMatchObject({ suunta: -1, maara: 3 }); expect(t.eroja[0].ehdotus).toEqual({ id: 'kpv_u14', nimi: 'KPV P14' });
  });
  test('yksittäinen poikkeama: rivivaroitus mutta ei yleistä varoitusta; oikeat vuodet → ei mitään', () => {
    const t = K.tmKvTuontiVuosiTarkistus([r(2014, 'kpv_u13', 2), r(2014, 'kpv_u13', 3), r(2014, 'kpv_u13', 4), r(2012, 'kpv_u13', 5)], docs);
    expect(t.eroja.length).toBe(1); expect(t.yleinen).toBeNull();
    expect(K.tmKvTuontiVuosiTarkistus([r(2014, 'kpv_u13', 2), r(2013, 'kpv_u14', 3)], docs)).toMatchObject({ eroja: [], yleinen: null });
  });
  test('ei vertailtavaa: joukkueella ei vuotta / rivillä ei tunnistetta tai syntymävuotta; alle 3 vertailtavaa ei anna yleistä varoitusta', () => {
    const t = K.tmKvTuontiVuosiTarkistus([r(2013, 'edustus', 2), r(2013, null, 3), r(null, 'kpv_u13', 4), r(2013, 'kpv_u13', 5), r(2013, 'kpv_u13', 6)], docs);
    expect(t.vertailtavia).toBe(2); expect(t.yleinen).toBeNull(); expect(t.eroja.length).toBe(2);
  });
  test('erisuuntaiset poikkeamat eivät muodosta enemmistöä', () => {
    const t = K.tmKvTuontiVuosiTarkistus([r(2013, 'kpv_u13', 2), r(2015, 'kpv_u13', 3), r(2013, 'kpv_u13', 4), r(2015, 'kpv_u13', 5)], docs);
    expect(t.yleinen).toBeNull();
  });
});
