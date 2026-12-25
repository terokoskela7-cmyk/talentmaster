/* PELIHAVAINTO · KENTTÄTYÖKALU (tuotantosivu) — PR A.
 *
 * Kolme vartijakerrosta:
 *   1. KÄYTETTÄVYYS (§0.1): napautusvalikossa enintään 4 vaihtoehtoa kaikilla rastiyhdistelmillä
 *      ja kolmanneksilla; oman kolmanneksen laukaus on vastustajan laukaus; pelkkä kuljetus ei
 *      avaa valintaa. Nämä ajetaan OIKEALLA funktiolla, ei sen kuvauksella.
 *   2. EI KOPIOITA (§0.2): sivulla ei saa olla omaa xT-taulukkoa, xG-kaavaa, boksirajoja eikä
 *      valintaikkunan lukua. Kopio ajautuisi erilleen libistä, eikä kalibrointi enää näkyisi.
 *   3. DATAMUOTO (§5.6) + luonnos + konseptit.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';

const juuri = join(dirname(fileURLToPath(import.meta.url)), '..');
const vaadi = createRequire(import.meta.url);
const SIVU = readFileSync(join(juuri, 'TalentMaster_Pelihavainto_Kentta.html'), 'utf8');
const PH = vaadi('../lib/tm_pelihavainto.js');
const TT = vaadi('../lib/tm_teknistaktiset.js');

/* Kommentit pois ennen kieltovartijoita: sivun oma kommentti kertoo mitä EI saa olla, joten
   raaka haku osuisi siihen ja vartija punertaisi juuri siitä että sääntö on kirjattu. */
function ilmanKommentteja(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
}
const SIVU_KOODI = ilmanKommentteja(SIVU);

/** Poimii nimetyn funktion sivun lähteestä sulkeita laskien. */
function pura(tunniste) {
  const alku = SIVU.indexOf(tunniste);
  if (alku < 0) throw new Error('ei löydy: ' + tunniste);
  let syvyys = 0;
  for (let j = SIVU.indexOf('{', alku); j < SIVU.length; j++) {
    if (SIVU[j] === '{') syvyys++;
    else if (SIVU[j] === '}') { syvyys--; if (!syvyys) return SIVU.slice(alku, j + 1); }
  }
  throw new Error('sulkeet eivät täsmää: ' + tunniste);
}

/** Sama poiminta toisesta lähteestä (VP/Master). */
function pura2(lahde, tunniste) {
  const alku = lahde.indexOf(tunniste);
  if (alku < 0) throw new Error('ei löydy: ' + tunniste);
  let syvyys = 0;
  for (let j = lahde.indexOf('{', alku); j < lahde.length; j++) {
    if (lahde[j] === '{') syvyys++;
    else if (lahde[j] === '}') { syvyys--; if (!syvyys) return lahde.slice(alku, j + 1); }
  }
  throw new Error('sulkeet eivät täsmää: ' + tunniste);
}

/** Ajaa sivun funktion ympäristössä, jossa PH on oikea lib. */
function aja(tunnisteet, palauta, lisa) {
  const store = Object.assign({
    PH, console, Math, JSON, String, Number, Object, Array, Date, isFinite, parseInt,
    window: {}, localStorage: null,
  }, lisa || {});
  store.window.window = store.window;
  store.tmHT = store.tmHT || function (s) { return s; };
  const ymp = new Proxy(store, {
    has: (t, k) => (k in t) || !(k in globalThis),
    get: (t, k) => (k === Symbol.unscopables ? undefined : (k in t ? t[k] : undefined)),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const runko = tunnisteet.map(pura).join('\n');
  // eslint-disable-next-line no-new-func
  return new Function('__ymp', 'with(__ymp){' + runko + '\n' + palauta + '}')(ymp);
}

/* ── 1 · KÄYTETTÄVYYS ─────────────────────────────────────────────────── */

describe('(1) napautusvalikko — enintään neljä vaihtoehtoa', () => {
  const valikko = aja(
    ['function napautusvalikonAvaimet(piste, rastit) {'],
    'return napautusvalikonAvaimet;',
    { K: {}, PH },
  );

  const KOLMANNEKSET = [
    ['oma', { len: 15, wid: 50 }],
    ['keski', { len: 50, wid: 50 }],
    ['hyökkäys', { len: 85, wid: 50 }],
  ];
  const AVAIMET = PH.PH_KIRJATTAVAT;

  /* Kaikki 2^9 rastiyhdistelmää × 3 kolmannesta = 1536 ajoa. Tyhjentävä, koska valikon koko on
     käytettävyyssääntö eikä saa rikkoutua yhdelläkään yhdistelmällä. */
  it('yksikään rastiyhdistelmä ei tuota yli neljää vaihtoehtoa', () => {
    const ylitykset = [];
    for (let maski = 0; maski < (1 << AVAIMET.length); maski++) {
      const rastit = {};
      AVAIMET.forEach((a, i) => { if (maski & (1 << i)) rastit[a] = true; });
      KOLMANNEKSET.forEach(([nimi, piste]) => {
        const n = valikko(piste, rastit).length;
        if (n > 4) ylitykset.push(nimi + ' ' + JSON.stringify(Object.keys(rastit)) + ' → ' + n);
      });
    }
    expect(ylitykset.slice(0, 5), 'napautusvalikko ylitti 4 vaihtoehtoa').toEqual([]);
  });

  it('EI VACUOUS: täysillä rasteilla vaihtoehtoja on tasan neljä', () => {
    const kaikki = {};
    AVAIMET.forEach((a) => { kaikki[a] = true; });
    expect(valikko({ len: 50, wid: 50 }, kaikki).length).toBe(4);
    expect(valikko({ len: 15, wid: 50 }, kaikki).length).toBe(4);
  });

  it('omalla kolmanneksella laukaisu on VASTUSTAJAN laukaus', () => {
    const r = { laukaus: true, vastustajan_laukaus: true };
    expect(valikko({ len: 15, wid: 50 }, r)).toContain('vastustajan_laukaus');
    expect(valikko({ len: 15, wid: 50 }, r)).not.toContain('laukaus');
  });

  /* JÄRJESTYS ON TIETOINEN: puolustajan omassa päässä yleisimmät tilanteet ovat riisto, 1v1 ja
     menetys. Vastustajan laukaus oli ensimmäisenä, isoimmalla paikalla ja punaisena, mikä
     näyttäytyi kentällä siten että "omassa puolustuspäässä se ehdotti laukauksen blokkaamista".
     Kyse ei ollut suuntabugista vaan järjestyksestä. */
  it('OMALLA KOLMANNEKSELLA järjestys on Riisto · 1v1 · Menetys · Vastustaja laukoi', () => {
    const kaikki = {};
    PH.PH_KIRJATTAVAT.forEach((a2) => { kaikki[a2] = true; });
    expect(valikko({ len: 15, wid: 50 }, kaikki))
      .toEqual(['riisto', 'v1', 'menetys', 'vastustajan_laukaus']);
  });

  it('muualla kentällä järjestys säilyy ennallaan (laukaisu ensin)', () => {
    const kaikki = {};
    PH.PH_KIRJATTAVAT.forEach((a2) => { kaikki[a2] = true; });
    [{ len: 50, wid: 50 }, { len: 85, wid: 50 }].forEach((piste) => {
      expect(valikko(piste, kaikki)).toEqual(['laukaus', 'riisto', 'menetys', 'v1']);
    });
  });

  it('valikon teksti on "Vastustaja laukoi" (selkeämpi kuin "Vastustajan laukaus")', () => {
    const f = pura('function avaaNapautusvalikko(sp) {');
    expect(f).toContain("t: 'Vastustaja laukoi'");
  });

  it('ilman vastustaja-rastia omalla kolmanneksella on oma laukaisu', () => {
    expect(valikko({ len: 15, wid: 50 }, { laukaus: true })).toContain('laukaus');
  });

  it('keski- ja hyökkäyskolmanneksella laukaisu on aina oma', () => {
    const r = { laukaus: true, vastustajan_laukaus: true };
    [{ len: 50, wid: 50 }, { len: 85, wid: 50 }].forEach((p) => {
      expect(valikko(p, r)).toContain('laukaus');
      expect(valikko(p, r)).not.toContain('vastustajan_laukaus');
    });
  });

  it('ilman rasteja valikko on tyhjä (ei avata tyhjää ympyrää)', () => {
    expect(valikko({ len: 50, wid: 50 }, {})).toEqual([]);
  });

  /* Tyhjä lista ei riitä: valitsinta EI saa avata lainkaan, muuten kentälle ilmestyy tyhjä
     ympyrä jonka saa kiinni vain ✕:stä. Ajettu todiste — naytaValitsin-kutsut lasketaan. */
  it('avaaNapautusvalikko ei avaa valitsinta tyhjällä valikolla', () => {
    const avaukset = [];
    const avaa = aja(
      ['function napautusvalikonAvaimet(piste, rastit) {', 'function avaaNapautusvalikko(sp) {'],
      'return avaaNapautusvalikko;',
      {
        K: {}, PH,
        kentalle: () => ({ len: 50, wid: 50 }),
        naytaValitsin: (sp, items) => avaukset.push(items.length),
        lisaa: () => ({}), kysyLaukaus: () => {}, kysyVastustajanLaukaus: () => {},
        kysyRiistonJatko: () => {}, kysy1v1: () => {},
      },
    );
    avaa({ x: 0, y: 0 });
    expect(avaukset, 'tyhjää valitsinta ei saa avata').toEqual([]);
  });

  it('EI VACUOUS: rastien kanssa valitsin avataan ja siinä on oikea määrä', () => {
    const avaukset = [];
    const avaa = aja(
      ['function napautusvalikonAvaimet(piste, rastit) {', 'function avaaNapautusvalikko(sp) {'],
      'return avaaNapautusvalikko;',
      {
        K: { laukaus: true, riisto: true, menetys: true, v1: true }, PH,
        kentalle: () => ({ len: 50, wid: 50 }),
        naytaValitsin: (sp, items) => avaukset.push(items.length),
        lisaa: () => ({}), kysyLaukaus: () => {}, kysyVastustajanLaukaus: () => {},
        kysyRiistonJatko: () => {}, kysy1v1: () => {},
      },
    );
    avaa({ x: 0, y: 0 });
    expect(avaukset).toEqual([4]);
  });
});

describe('(2) pyyhkäisy — pelkkä kuljetus ei avaa valintaa', () => {
  /* Rastit vain KARSIVAT: jos syöttö on pois, siirron tyyppi on tiedossa eikä sitä kysytä. */
  const f = pura('function kysySiirronTyyppi(sp, alku, loppu) {');

  it('ilman syotto-rastia kirjataan suoraan kuljetus ilman valitsinta', () => {
    expect(f).toContain('if (!K.syotto) { var ek = lisaa({ tyyppi: \'kuljetus\'');
    const ennenValitsinta = f.slice(0, f.indexOf('naytaValitsin'));
    expect(ennenValitsinta, 'kuljetuspolku on ENNEN valitsinta').toContain('!K.syotto');
  });

  it('ilman kumpaakaan rastia ei kirjata mitään', () => {
    expect(f).toContain('if (!K.syotto && !K.kuljetus) return;');
  });

  it('kuljetus lisätään valintoihin vain rastin kanssa', () => {
    expect(f).toContain('if (K.kuljetus) items.push(');
  });
});

describe('(3) reaktiokysely seuraa rastia', () => {
  it('kysely avataan vain kun reaktio-rasti on päällä', () => {
    expect(pura('function lisaa(m) {')).toContain('if (vaatiiReaktion(m) && K.reaktio) kysyReaktio(m);');
  });

  it('jatkopyyhkäisyä ei pyydetä, jos lajin rasti on pois', () => {
    expect(pura('function odotaPyyhkaisya(piste, juuriId, laji) {')).toContain('if (!K[laji]) { piirra(); return; }');
  });
});

/* ── 2 · EI KOPIOITA ──────────────────────────────────────────────────── */

describe('(4) laskenta tulee VAIN libistä', () => {
  const SKRIPTIT = SIVU.split('<script').slice(1).map((s) => s.slice(s.indexOf('>') + 1));
  const koodi = SKRIPTIT.join('\n');

  it('ei omaa xT-ruudukkoa', () => {
    /* xT-solut ovat 0,00x–0,25 -desimaaleja; taulukko paljastuisi tiheänä desimaalirivistönä. */
    expect(koodi).not.toMatch(/0\.0063830/);
    expect(koodi).not.toMatch(/\[\s*0\.\d{6}\s*,\s*0\.\d{6}\s*,/);
  });

  it('ei omaa xG-kaavaa (kertoimet ovat libissä)', () => {
    expect(koodi).not.toContain('7.32');
    expect(koodi).not.toMatch(/1\.6\s*\*\s*a/);
    expect(koodi).not.toMatch(/Math\.exp\(-\(/);
  });

  it('ei omia boksirajoja', () => {
    expect(koodi).not.toMatch(/len\s*>=\s*84/);
    expect(koodi).not.toMatch(/wid\s*<=\s*79/);
  });

  it('ei omaa kolmannesrajaa (phVyohyke ratkaisee)', () => {
    expect(koodi).not.toMatch(/66\.7/);
    expect(koodi).not.toMatch(/33\.3/);
  });

  it('valintaikkunan luku tulee libistä, ei kovakoodattuna', () => {
    expect(koodi).not.toMatch(/\b6000\b/);
    expect(koodi).not.toMatch(/\b4000\b/);
    expect(koodi).toContain('PH.PH_VALINTA_IKKUNA_MS');
  });

  it('näytön kääntö tulee libistä (phNaytolle/phNaytolta), ei omaa peilausta', () => {
    expect(koodi).toContain('PH.phNaytolle(');
    expect(koodi).toContain('PH.phNaytolta(');
    expect(koodi).not.toMatch(/function\s+flipX/);
    expect(koodi).not.toMatch(/100\s*-\s*p\.len/);   // oma peilaus
  });

  it('arvot, ketjut ja yhteenveto tulevat libin funktioista', () => {
    ['PH.phArvo(', 'PH.phYhteenveto(', 'PH.phKetjut(', 'PH.phKetjuNimi(', 'PH.phVyohyke(',
      /* `PH.phNaytaLuvut(` POISTETTU listalta: se on PELAAJAN nayttosaanto, ei laskentaa.
         Kenttatyokalu (valmentaja/VP) ei saa kutsua sita — ks. ryhma (8). */
      'PH.phPohja(', 'PH.phIkataso(', 'PH.PH_KIRJATTAVAT'].forEach((s) => {
      expect(koodi, s + ' puuttuu → laskenta ei tule libistä').toContain(s);
    });
  });

  it('lib ladataan script-tagilla', () => {
    expect(SIVU).toMatch(/<script src="lib\/tm_pelihavainto\.js/);
    expect(SIVU).toMatch(/<script src="lib\/tm_xt\.js/);
  });
});

/* ── 3 · DATAMUOTO, LUONNOS, KONSEPTIT ────────────────────────────────── */

describe('(5) datamuoto on sama kuin tallennettava (§5.6)', () => {
  const koodi = SIVU;

  it('käytetään tyyppi/alku/loppu/piste, EI mockupin type/from/to/at', () => {
    ['tyyppi:', 'alku:', 'loppu:', 'piste:'].forEach((s) => expect(koodi).toContain(s));
    expect(koodi).not.toMatch(/\{\s*type:\s*'/);
    expect(koodi).not.toMatch(/\bfrom:\s*from\b/);
    expect(koodi).not.toMatch(/\bto:\s*to\b/);
    expect(koodi).not.toMatch(/\bat:\s*at\b/);
  });

  it('skannasi ja vastustajan_laukaus ovat kanonisilla nimillä', () => {
    expect(koodi).toContain("'skannasi'");
    expect(koodi).toContain('vastustajan_laukaus');
    expect(koodi).not.toMatch(/\bvlauk\b/);
    expect(koodi).not.toMatch(/'skan'/);
    /* Rastiavaimet ovat libin PH_KIRJATTAVAT, eivät sivun omia nimiä. */
    PH.PH_KIRJATTAVAT.forEach((a2) => expect(koodi, 'rastiavain ' + a2).toContain(a2));
  });

  it('dokumentti ei sisällä laskettuja arvoja', () => {
    const f = pura('function dokumentti() {');
    ['xg', 'uhka', 'pisteet', 'yhteenveto'].forEach((s) => {
      expect(f.toLowerCase(), 'laskettua arvoa ei tallenneta (§5.6)').not.toContain(s);
    });
    expect(f).toContain('merkinnat: S.merkinnat');
    expect(f).toContain('kirjattavat: rastitListaksi()');
  });

  it('kaikki MERKINTÖJEN tyypit ovat libin tuntemia', () => {
    /* Dokumentin oma `tyyppi: 'kenttatarkkailu'` on eri asia kuin merkinnän tyyppi — se rajataan
       pois, koska se ei kuulu merkintöjen enumiin. */
    const tyypit = [...SIVU.matchAll(/tyyppi:\s*'([a-z_]+)'/g)]
      .map((m) => m[1]).filter((x) => x !== 'kenttatarkkailu');
    const SALLITUT = ['syotto', 'kuljetus', 'etenee', 'juoksu', 'riisto', 'laukaus', 'menetys',
      'kaksinpeli', 'hetki', 'laukaus_vastaan'];
    expect(tyypit.length).toBeGreaterThan(5);
    expect([...new Set(tyypit)].filter((t) => SALLITUT.indexOf(t) < 0)).toEqual([]);
  });
});

describe('(6) luonnos — offline-first', () => {
  function luonnosApi(muisti) {
    const store = {};
    const ls = {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => {
        if (muisti === 'kaatuu') throw new Error('QuotaExceeded');
        store[k] = v;
      },
      removeItem: (k) => { delete store[k]; },
    };
    const S = {
      seuraId: 'sjk', pelaajaId: 'p1', merkinnat: [{ id: 1, tyyppi: 'laukaus', piste: { len: 88, wid: 50 }, t: 12 }],
      seq: 1, puoliaika: 1, seisoo: 'lahi', pelimuoto: '11v11', pelipaikka: 'LA',
      vastustaja: 'FC X', kalenteriId: null, alkoi: 1000, otteluAvain: '2026-09-28_1000',
    };
    const api = aja(
      ['function luonnosEtuliite() {', 'function luonnosAvain() {', 'function tallennaLuonnos() {',
        'function lataaLuonnos(avain) {', 'function poistaLuonnos() {'],
      'return { avain: luonnosAvain, tallenna: tallennaLuonnos, lataa: lataaLuonnos, poista: poistaLuonnos };',
      {
        S, K: { syotto: true }, PH, localStorage: ls, LUONNOS_ETULIITE: 'tm_ph_luonnos_',
        rastitListaksi: () => ['syotto'],
        asetaPohja: (pp) => { S.pelipaikka = pp; },
        q: () => ({ textContent: '' }),
        phT: (s) => s,
      },
    );
    return { api, S, store };
  }

  /* Avain erottelee seuran, pelaajan ja OTTELUN — ei puoliaikaa (§review 1). */
  it('avain erottelee seuran, pelaajan ja ottelun', () => {
    const { api } = luonnosApi();
    expect(api.avain()).toBe('tm_ph_luonnos_sjk_p1_2026-09-28_1000');
  });

  it('tallennus ja palautus säilyttävät merkinnät ja rastit', () => {
    const { api, S, store } = luonnosApi();
    api.tallenna();
    expect(Object.keys(store).length).toBe(1);
    S.merkinnat = [];
    S.seq = 0;
    expect(api.lataa()).toBe(true);
    expect(S.merkinnat.length).toBe(1);
    expect(S.merkinnat[0].tyyppi).toBe('laukaus');
    expect(S.vastustaja).toBe('FC X');
  });

  it('poisto tyhjentää luonnoksen', () => {
    const { api, store } = luonnosApi();
    api.tallenna();
    api.poista();
    expect(Object.keys(store).length).toBe(0);
  });

  /* Luonnos on koko offline-lupaus: jos sitä ei kirjoiteta JOKAISEN merkinnän jälkeen, kentällä
     kaatunut selain vie kirjaukset mukanaan. Ajettu todiste, ei grep. */
  it('jokainen merkintä tallentaa luonnoksen', () => {
    const kutsut = [];
    const lisaa = aja(
      ['function lisaa(m) {'],
      'return lisaa;',
      {
        S: { seq: 0, merkinnat: [], viimeisinId: null, alkoi: Date.now(), puoliaika: 1 },
        K: {}, PH,
        kelloSekunnit: () => 5,
        varise: () => {}, piirra: () => {}, naytaKumoa: () => {},
        tallennaLuonnos: () => kutsut.push(1),
        vaatiiReaktion: () => false, kysyReaktio: () => {},
      },
    );
    lisaa({ tyyppi: 'menetys', piste: { len: 20, wid: 50 } });
    lisaa({ tyyppi: 'laukaus', piste: { len: 88, wid: 50 } });
    expect(kutsut.length, 'luonnos on tallennettava joka merkinnästä').toBe(2);
  });

  it('localStorage-virhe EI kaada kirjaamista', () => {
    const { api } = luonnosApi('kaatuu');
    expect(() => api.tallenna()).not.toThrow();
  });

  it('tyhjä tai rikkinäinen luonnos palauttaa false eikä kaadu', () => {
    const { api, store } = luonnosApi();
    expect(api.lataa()).toBe(false);
    store[api.avain()] = '{rikki';
    expect(() => api.lataa()).not.toThrow();
    expect(api.lataa()).toBe(false);
  });
});

/* Konseptivalinta POISTETTU kenttätyökalusta (Tero 29.9.2026): toi kentälle hämmennystä ja
   tuotti vääriä konsepteja. Konsepti valitaan pikakortissa (P1-silta). */
describe('(7) konseptit — EI kenttätyökalussa', () => {
  it('sivulla ei ole konseptivalitsinta eikä konseptiryhmiä', () => {
    expect(SIVU_KOODI).not.toMatch(/select\.konsepti|className = 'konsepti'|class="konsepti"/);
    expect(SIVU_KOODI).not.toContain('konseptiRyhmat');
    expect(SIVU_KOODI).not.toContain('_phKonseptiRyhmat');
    expect(SIVU_KOODI).not.toContain('tmKonsepti');
  });

  it('uusille merkinnöille ei kirjoiteta konsepti-kenttää', () => {
    const f = pura('function lisaa(m) {');
    expect(f).not.toContain('konsepti');
  });

  it('konseptiresoluutio ei lataudu; teknistaktiset jää pelipaikkalistaa varten', () => {
    expect(SIVU).not.toMatch(/<script src="lib\/tm_konsepti_resolve\.js/);
    expect(SIVU).toMatch(/<script src="lib\/tm_teknistaktiset\.js/);
    expect(SIVU_KOODI).toContain('TM_TT_PELIPAIKAT');
  });
});

/* TUOTEPÄÄTÖS 28.9.2026 (Tero): kenttätyökalu on VALMENTAJAN ja VP:n työkalu, ja siellä luvut
   näkyvät aina. Aiemmin sivu kutsui libin `phNaytaLuvut(ikataso)`:a, jolloin alle 13-vuotiaalta
   — ja jokaiselta pelaajalta, jolta puuttuu `syntymaVuosi` → ikataso 'u812' — piiloutuivat
   uhka, xG ja koko yhteenveto. Laskenta toimi koko ajan; vain näyttö oli estetty.
   §7.22 EI kumoutunut: sääntö koskee pelaajaa ja perhettä, ja se elää libissä nimellä
   `phNaytaLuvutPelaajalle`. Tämä ryhmä vartioi molempia puolia. */
describe('(8) luvut valmentajalle — §7.22 säilyy pelaajan puolella', () => {
  it('kenttätyökalu EI kutsu pelaajan näyttösääntöä', () => {
    expect(SIVU_KOODI, 'pelaajan sääntö palasi valmentajan työkaluun')
      .not.toContain('phNaytaLuvut');
  });

  it('arvoa ei korvata pisteellä millään ikätasolla', () => {
    const f = pura('function tiedot(m) {');
    expect(f, '"ei lukuja" -haara jäi').not.toContain("o.arvo = '·'");
    /* Kommentit riisuttuna: sivun oma perustelu KERTOO mitä poistettiin, joten raaka haku
       osuisi siihen ja vartija punertaisi juuri siitä että syy on kirjattu. */
    expect(SIVU_KOODI, 'teksti jäi sivulle').not.toContain('ei lukuja');
  });

  it('yhteenvetoa ei piiloteta', () => {
    const f = pura('function piirraYhteenveto() {');
    expect(f, 'yhteenvedon esto jäi').not.toContain('if (!naytaLuvut()) {');
    expect(SIVU_KOODI).not.toContain('Alle 13-vuotiaille ei näytetä lukuja');
  });

  it('SÄÄNTÖ SÄILYY LIBISSÄ: pelaajalle ei näytetä lukuja U8–12-tasolla', () => {
    expect(PH.phNaytaLuvutPelaajalle('u812')).toBe(false);
    expect(PH.phNaytaLuvutPelaajalle('u1315')).toBe(true);
    expect(PH.phNaytaLuvutPelaajalle('u16')).toBe(true);
  });

  it('EI VACUOUS: merkinnän arvo on numero myös ilman ikää', () => {
    /* Ikä puuttuu → ikataso 'u812'. Tämä oli se hiljainen haara, joka piilotti luvut
       myös 17-vuotiaalta, jolta puuttui syntymävuosi. */
    const arvo = PH.phArvo({ tyyppi: 'laukaus', piste: { len: 90, wid: 50 }, tulos: 'maali' },
      { pelimuoto: '11v11' });
    expect(arvo).toBeTruthy();
    expect(typeof (arvo.arvo != null ? arvo.arvo : arvo.pisteet)).not.toBe('undefined');
  });

  it('PELAAJAN PUOLI: kenttätarkkailun dataa ei lueta pelaajan eikä perheen näkymässä', () => {
    ['TalentMaster_Pelaaja_v7.html', 'TalentMaster_Vanhempi_v2.html'].forEach((tiedosto) => {
      const s = readFileSync(join(juuri, tiedosto), 'utf8');
      expect(s, tiedosto + ' lukee kenttätarkkailuja — luvut vuotaisivat lapselle')
        .not.toContain('kenttatarkkailut');
    });
  });
});

describe('(9) tallennus — oma kokoelma, kielletyt kentät, idempotenssi', () => {
  /* Tallennus menee OMAAN `kenttatarkkailut`-kokoelmaan, EI `havainnot`-kokoelmaan. Syy on
     tietosuoja: `havainnot`-lukusääntö sisältää onAnonymous()-ehdon (pelaajan PIN-istunto)
     eikä sitä ole rajattu omaan pelaajaan. */
  it('kirjoitus menee kenttatarkkailut-kokoelmaan, EI havainnot-kokoelmaan', () => {
    const f = pura('async function tallennaFirestoreen(opts) {');
    expect(f).toContain("collection('kenttatarkkailut')");
    expect(f).not.toContain("collection('havainnot')");
    expect(SIVU_KOODI).not.toMatch(/collection\('havainnot'\)/);
  });

  it('payload EI sisällä kiellettyjä kenttiä (§5.6)', () => {
    const f = pura('function tarkkailuPayload() {');
    ['pisteet', 'narratiivi', 'teksti', 'oppimisnakokohta'].forEach((k) => {
      expect(f, 'kielletty kenttä ' + k).not.toMatch(new RegExp('\\b' + k + '\\s*:'));
    });
  });

  it('payload EI sisällä laskettuja arvoja — vain raakamerkinnät ja malli-id:t', () => {
    const f = pura('function tarkkailuPayload() {');
    expect(f).toContain('merkinnat: d.merkinnat');
    expect(f).toContain('malli:');
    ['xgSumma', 'uhka', 'yhteenveto', 'ketjut'].forEach((k) => {
      expect(f.toLowerCase(), 'laskettua arvoa ei tallenneta').not.toContain(k.toLowerCase());
    });
  });

  /* YKSI DOKUMENTTI PER OTTELU. Puoliaika EI saa olla osa id:tä: työkalu pitää molemmat
     puoliajat samassa istunnossa ja tallentaa kaikki merkinnät, joten puoliaikakohtainen id
     kahdentaisi 1. puoliajan ja ylikirjoittaisi luonnoksia. */
  it('dokumentti-id on ottelu + valmentaja, EI puoliaika', () => {
    const f = pura('function tarkkailuId() {');
    expect(f).toContain('S.otteluAvain');
    expect(f).toContain('S.uid');
    expect(f, 'puoliaika ei kuulu identiteettiin').not.toContain('S.puoliaika');
  });

  /* Rules (v3.20) vaatii id:n päättyvän RAAKAAN request.auth.uid:hen. Jos klientti muuntaisi
     uid:n (esim. siivoaisi merkkejä), luonti estyisi — ja virhe näkyisi vasta kentällä. */
  it('id päättyy muuntamattomaan uid:hen (Rules-lukko vertaa raakaan uid:hen)', () => {
    const f = pura('function tarkkailuId() {');
    expect(f, 'uid:tä ei saa siivota').not.toMatch(/S\.uid[^;]*replace\(/);
    const id = aja(['function tarkkailuId() {'], 'return tarkkailuId();',
      { S: { otteluAvain: '2026-09-28_1000', uid: 'AbC123xyz' } });
    expect(id).toBe('2026-09-28_1000_AbC123xyz');
    expect(id.endsWith('AbC123xyz'), 'Rules-regex .*_<uid> ei täsmäisi').toBe(true);
  });

  it('payload kantaa puoliajat JOHDETTUNA merkinnöistä', () => {
    const f = pura('function tarkkailuPayload() {');
    expect(f).toContain('puoliajat: puoliajatMerkinnoista(d.merkinnat)');
    expect(f, 'yksittäinen puoliaika kertoisi väärin').not.toMatch(/puoliaika:\s*S\.puoliaika/);
  });

  it('ottelun pvm on ALOITUSpäivä paikallisena, ei tallennushetki UTC:nä', () => {
    const f = pura('function tarkkailuPayload() {');
    expect(f).toContain('paikallinenPvm(S.alkoi)');
    expect(f).not.toContain('toISOString().slice(0, 10)');
  });

  it('luotu lähetetään VAIN luonnissa (A5 + Rules-vartija)', () => {
    const f = pura('async function tallennaFirestoreen(opts) {');
    expect(f).toContain('if (!snap.exists) data.luotu = firebase.firestore.FieldValue.serverTimestamp();');
    /* Ehdoton serverTimestamp nollaisi alkuperäisen aikaleiman uudelleentallennuksessa. */
    expect(f).not.toMatch(/^\s*data\.luotu = firebase/m);
  });

  it('tuore token ennen kirjoitusta (§7.2)', () => {
    expect(pura('async function tallennaFirestoreen(opts) {')).toContain('getIdToken(true)');
  });

  it('luonnos poistetaan VASTA onnistuneen kirjoituksen jälkeen', () => {
    const f = pura('async function tallennaFirestoreen(opts) {');
    const iSet = f.indexOf('await ref.set(');
    const iPoisto = f.indexOf('poistaLuonnos()');
    expect(iSet).toBeGreaterThan(0);
    expect(iPoisto, 'poisto ennen kirjoitusta hävittäisi kirjaukset').toBeGreaterThan(iSet);
    /* Virhehaarassa luonnosta EI poisteta. */
    const catchOsa = f.slice(f.indexOf('} catch'));
    expect(catchOsa).not.toContain('poistaLuonnos()');
    expect(catchOsa).toContain('tallessa laitteella');
  });

  it('lähde merkitään (live vs. myöhemmin video)', () => {
    expect(pura('function tarkkailuPayload() {')).toContain("lahde: 'live'");
  });

  it('EI VACUOUS: sivu lukee Firestoresta myös pelaajan', () => {
    expect(SIVU_KOODI).toMatch(/\.doc\(S\.pelaajaId\)\.get\(\)/);
  });

  it('Tallenna tallentaa ensin laitteelle ja vasta sitten verkkoon', () => {
    /* Tallennustila on ikoni: luonnos merkitään tilaan 'laitteella' (●), ei tekstinä palkkiin. */
    expect(pura('function tallennaLuonnos() {')).toContain("asetaTallennustila('laitteella')");
    const f = pura("    q('btnTallenna').onclick = function () {");
    expect(f.indexOf('tallennaLuonnos()')).toBeLessThan(f.indexOf('tallennaFirestoreen()'));
  });

  /* §18: jäsenyys on KAHDESSA kentässä ja yhden kentän kysely jättäisi puolet pelaajista pois.
     Ajettu todiste tyngällä: molemmat kyselyt on tehtävä ja tulokset yhdistettävä doc-ID:llä. */
  function ajaHaku(joukkueNimi, joukkueId) {
    const kyselyt = [];
    const doc = (id, data) => ({ id, data: () => data });
    const col = {
      where(kentta, op, arvo) {
        kyselyt.push(kentta + ' ' + op + ' ' + arvo);
        const osumat = kentta === 'joukkue'
          ? [doc('a', { sukunimi: 'A', joukkue: arvo }), doc('yhteinen', { sukunimi: 'Y' })]
          : [doc('b', { sukunimi: 'B' }), doc('yhteinen', { sukunimi: 'Y' })];
        return { get: async () => ({ docs: osumat }) };
      },
      limit() { kyselyt.push('limit'); return { get: async () => ({ docs: [] }) }; },
      get: async () => { kyselyt.push('get-kaikki'); return { docs: [doc('p1', { sukunimi: 'A' }), doc('p2', { sukunimi: 'B' })] }; },
    };
    const hae = aja(
      ['async function haeJoukkueenPelaajat(joukkueNimi, joukkueId) {'],
      'return haeJoukkueenPelaajat;',
      {
        S: { seuraId: 'sjk' }, Promise, Map,
        _db: { collection: () => ({ doc: () => ({ collection: () => col }) }) },
      },
    );
    return hae(joukkueNimi, joukkueId).then((r) => ({ kyselyt, tulos: r }));
  }

  it('pelaajahaku tekee MOLEMMAT §18-kyselyt', async () => {
    const { kyselyt } = await ajaHaku('SJK P13', 'sjk_p13');
    expect(kyselyt).toContain('joukkue == SJK P13');
    expect(kyselyt).toContain('joukkueet array-contains sjk_p13');
    expect(kyselyt.length, 'molemmat kyselyt, ei enempää').toBe(2);
  });

  it('tulokset yhdistetään doc-ID:llä — sama pelaaja ei tule kahdesti', async () => {
    const { tulos } = await ajaHaku('SJK P13', 'sjk_p13');
    const idt = tulos.map((p) => p.id).sort();
    expect(idt).toEqual(['a', 'b', 'yhteinen']);
  });

  it('kummankin kentän pelaaja löytyy (yhden kyselyn haku pudottaisi toisen)', async () => {
    const { tulos } = await ajaHaku('SJK P13', 'sjk_p13');
    expect(tulos.some((p) => p.id === 'a'), 'nimikentän pelaaja puuttuu').toBe(true);
    expect(tulos.some((p) => p.id === 'b'), 'joukkueet[]-pelaaja puuttuu').toBe(true);
  });

  it('ilman joukkuetietoa haetaan KAIKKI seuran pelaajat ilman limit()iä (projekti 06: limit(300) pudotti hiljaa pelaajia suurissa seuroissa)', async () => {
    const { kyselyt, tulos } = await ajaHaku(null, null);
    expect(kyselyt).toEqual(['get-kaikki']);
    expect(tulos.map((p) => p.id).sort()).toEqual(['p1', 'p2']);
    expect(SIVU.slice(SIVU.indexOf('async function haeJoukkueenPelaajat'), SIVU.indexOf('window._phHaeJoukkueenPelaajat'))).not.toMatch(/\.limit\(/);
  });
});

describe('(10) konventiot', () => {
  it('yksi @media(max-width:768px) -lohko (§6)', () => {
    /* Lasketaan vain aidot at-säännöt (perässä lohkon avaus) — kommentissa oleva maininta ei ole
       lohko eikä kumoa mitään. */
    const n = (ilmanKommentteja(SIVU).match(/@media\s*\(max-width:\s*768px\)\s*\{/g) || []).length;
    expect(n, 'kaksi lohkoa kumoaisi toisensa').toBe(1);
  });

  it('App Check aktivoidaan heti initin jälkeen (§38)', () => {
    const i = SIVU.indexOf('firebase.initializeApp');
    const a = SIVU.indexOf('tmAppCheckAktivoi()');
    const ensiKutsu = Math.min(
      ...[SIVU.indexOf('_db.collection'), SIVU.indexOf('_auth.onAuthStateChanged')].filter((x) => x > 0),
    );
    expect(i).toBeGreaterThan(0);
    expect(a, 'aktivointi ennen initiä').toBeGreaterThan(i);
    expect(a, 'aktivointi ENNEN ensimmäistä backend-kutsua').toBeLessThan(ensiKutsu);
  });

  it('kielletyt design-arvot eivät esiinny (§5)', () => {
    expect(SIVU_KOODI).not.toMatch(/#3EC9A7|#4A7ED9|#06090F/i);
    expect(SIVU_KOODI).not.toContain('Playfair Display');
    expect(SIVU_KOODI).toContain('#28B090');
    expect(SIVU_KOODI).toContain('Cormorant Garamond');
  });

  it('näyttötekstit kulkevat phT:n kautta', () => {
    expect(SIVU).toContain('function phT(fi)');
    expect(SIVU).toContain("tmHT(fi)");   // PR 4: phT → yhteinen tmHT-kartta (tmI18nResolve sen sisällä)
  });

  it('SA:lle seuravalitsin on pakollinen (§3: automaattihaku antaisi satunnaisen seuran)', () => {
    const f = pura('async function alusta() {');
    expect(f).toContain('if (!S.seuraId) { await naytaSeuraValitsin(); return; }');
  });
});

/* ── 4 · LUKU-TILA ────────────────────────────────────────────────────── */

describe('(11) luku-tila (?tarkkailuId=)', () => {
  it('luku-tilassa eleitä ei kytketä eikä keskeneräistä kysytä', () => {
    const f = pura('  async function kaynnista() {');
    expect(f).toContain('if (!S.lukutila) alustaEleet();');
    expect(f).toContain('if (!S.lukutila && !S.otteluAvain) {');
  });

  it('luku-tilassa kirjaus- ja tallennusnapit piilotetaan', () => {
    const f = pura('async function kaynnista() {');
    expect(f).toContain("['btnKumoa', 'btnHetki', 'btnTallenna']");
    /* Tallennustila kulkee nyt yhden funktion kautta (yläpalkin piste + lehden teksti),
       joten vartija seuraa sitä eikä yhtä textContent-sijoitusta. */
    expect(f).toContain("asetaTallennustila('luku')");
    const s = pura('function asetaTallennustila(tila) {');
    expect(s, 'luku-tila ei kerro käyttäjälle että kyse on vain luvusta').toContain("luku: 'vain luku'");
  });

  it('luku-tila käyttää SAMAA läpikäyntiä (ei erillistä katselunäkymää)', () => {
    /* Erillinen katselupolku ajautuisi erilleen ja näyttäisi eri luvut kuin työkalu. */
    const f = pura('async function lataaTarkkailu(id) {');
    expect(f).toContain('S.merkinnat =');
    expect(f).toContain('S.lukutila = true;');
    expect(SIVU_KOODI).not.toMatch(/function\s+piirraLukutila/);
  });
});

/* ── 5 · YKSI SISÄÄNKÄYNTI ────────────────────────────────────────────── */

describe('(12) yksi sisäänkäynti — kaikki reitit jaetun funktion kautta (§7)', () => {
  const VP = readFileSync(join(juuri, 'TalentMaster_VP_v25.html'), 'utf8');
  const MASTER = readFileSync(join(juuri, 'TalentMaster_Master_v16.html'), 'utf8');
  const VALINTA = vaadi('../lib/tm_pelihavainto_valinta.js');

  it('molemmat sovellukset lataavat jaetun kirjaston', () => {
    expect(VP).toMatch(/<script src="lib\/tm_pelihavainto_valinta\.js/);
    expect(MASTER).toMatch(/<script (?:type="text\/plain" data-tm-laiska(?: data-tm-ryhma="kaavio")? )?src="lib\/tm_pelihavainto_valinta\.js/);   // Master: laiska (Erä 1, #tynkä +tmPhAvaaValinta)
  });

  /* AJETTU todiste, ei grep: `if (false) tmPhAvaaValinta(...)` jättäisi merkkijonon paikalleen
     ja grep-vartija pysyisi vihreänä vaikka reitti ohittaisi valintaikkunan. */
  function ajaSisaankaynti(lahde, tunniste, kutsuNimi, lisa) {
    const kutsut = [];
    const avaukset = [];
    const store = Object.assign({
      console, Math, JSON, String, Number, Object, Array,
      tmPhAvaaValinta: (o) => { kutsut.push(o); return {}; },
      _seuraId: 'sjk',
      window: { open: (u) => avaukset.push(u) },
      document: { getElementById: () => null },
    }, lisa || {});
    store.window.window = store.window;
    store.tmHT = store.tmHT || function (s) { return s; };
  const ymp = new Proxy(store, {
      has: (t2, k) => (k in t2) || !(k in globalThis),
      get: (t2, k) => (k === Symbol.unscopables ? undefined : (k in t2 ? t2[k] : undefined)),
      set: (t2, k, v) => { t2[k] = v; return true; },
    });
    // eslint-disable-next-line no-new-func
    const fn = new Function('__ymp', 'with(__ymp){' + pura2(lahde, tunniste) + '\nreturn ' + kutsuNimi + ';}')(ymp);
    fn('p1', 'Testi Pelaaja');
    return { kutsut, avaukset };
  }

  it('VP:n sisäänkäynti KUTSUU jaettua funktiota eikä avaa työkalua suoraan', () => {
    const r = ajaSisaankaynti(
      VP,
      'window.avaaAdarKenttatyokalu = window.avaaAdarKenttatyokalu || function (pelaajaId, pelaajaNimi) {',
      'window.avaaAdarKenttatyokalu',
    );
    expect(r.kutsut.length, 'valintaikkunaa ei kutsuttu').toBe(1);
    expect(r.kutsut[0].pelaajaId).toBe('p1');
    expect(r.kutsut[0].seuraId).toBe('sjk');
    expect(r.avaukset, 'työkalu avattiin suoraan valintaikkunan ohi').toEqual([]);
  });

  it('Masterin sisäänkäynti KUTSUU jaettua funktiota', () => {
    const r = ajaSisaankaynti(
      MASTER,
      'function _avaaPikakorttiIframe(pid) {',
      '_avaaPikakorttiIframe',
      { _pelaajatData: [{ id: 'p1', etunimi: 'Testi', sukunimi: 'Pelaaja', joukkue: 'SJK P13' }],
        _avaaPikakorttiUpotettu: () => { throw new Error('upotettu avattiin valintaikkunan ohi'); } },
    );
    expect(r.kutsut.length, 'valintaikkunaa ei kutsuttu').toBe(1);
    expect(r.kutsut[0].pelaajaId).toBe('p1');
    expect(r.kutsut[0].joukkue).toBe('SJK P13');
  });

  it('Masterin valinta ohjaa ottelun omaan välilehteen ja yksittäisen upotukseen', () => {
    const avaukset = [];
    const upotetut = [];
    const r = ajaSisaankaynti(
      MASTER,
      'function _avaaPikakorttiIframe(pid) {',
      '_avaaPikakorttiIframe',
      { _pelaajatData: [{ id: 'p1' }],
        _avaaPikakorttiUpotettu: (pid) => upotetut.push(pid),
        tmPhAvaaValinta: (o) => { o.avaa('URL_OTTELU', 'ottelu'); o.avaa('URL_YKSI', 'yksi'); return {}; },
        window: { open: (u) => avaukset.push(u) } },
    );
    expect(avaukset, 'ottelu kuuluu omaan välilehteen').toEqual(['URL_OTTELU']);
    expect(upotetut, 'yksittäinen havainto upotetaan kuten ennen').toEqual(['p1']);
    expect(r.kutsut.length).toBe(0);   // stubattu tmPhAvaaValinta ei kirjaa kutsuja
  });

  it('pelaajakortin CTA ohjaa samaan sisäänkäyntiin (delegoitu, ei inline onclick)', () => {
    expect(VP).toContain('jsp-ph-cta');
    expect(VP).toContain("closest('.jsp-ph-cta')");
    expect(VP).toContain('avaaAdarKenttatyokalu(a.getAttribute');
  });

  it('VP:n datapolku käyttää samaa funktiota', () => {
    expect(VP).toContain("fn: 'avaaAdarKenttatyokalu()'");
  });

  /* Kopio kahdessa paikassa ajautuisi erilleen: käyttäjä näkisi eri vaihtoehdot riippuen
     siitä mistä hän tuli. Vartija vaatii, ettei valintaikkunaa rakenneta sovelluksissa. */
  it('valintaikkunaa EI rakenneta sovelluksissa (vain libissä)', () => {
    /* Kommentit riisutaan: sisäänkäynnin KUVAUS mainitsee vaihtoehtojen nimet, eikä vartija saa
       punertaa siitä että ratkaisu on dokumentoitu. */
    [VP, MASTER].forEach((src) => {
      const koodi = ilmanKommentteja(src);
      expect(koodi).not.toContain('data-ph-valinta');
      expect(koodi).not.toContain('Yksi havainto nyt');
      expect(koodi).not.toContain('Seuraan ottelua');
    });
  });

  it('EI VACUOUS: libissä vaihtoehdot ovat', () => {
    const lib = readFileSync(join(juuri, 'lib/tm_pelihavainto_valinta.js'), 'utf8');
    expect(lib).toContain('data-ph-valinta');
    expect(lib).toContain('Yksi havainto nyt');
    expect(lib).toContain('Seuraan ottelua');
  });

  it('kaksi vaihtoehtoa, oikeat kohteet ja pelaaja mukana', () => {
    const u = VALINTA.tmPhValintaUrlit({ seuraId: 'sjk', pelaajaId: 'p1' });
    expect(Object.keys(u).sort()).toEqual(['ottelu', 'yksi']);
    expect(u.yksi).toContain('TalentMaster_ADAR_Pikakortti.html');
    expect(u.ottelu).toContain('TalentMaster_Pelihavainto_Kentta.html');
    ['seuraId=sjk', 'pelaajaId=p1'].forEach((s) => {
      expect(u.yksi).toContain(s);
      expect(u.ottelu).toContain(s);
    });
  });

  it('ilman pelaajaa parametri jätetään pois (kenttätyökalu kysyy sen)', () => {
    const u = VALINTA.tmPhValintaUrlit({ seuraId: 'sjk' });
    expect(u.ottelu).not.toContain('pelaajaId=');
    expect(u.ottelu).toContain('seuraId=sjk');
  });

  it('joukkuekonteksti välitetään vain kenttätyökalulle', () => {
    const u = VALINTA.tmPhValintaUrlit({ seuraId: 'sjk', joukkue: 'SJK P13', joukkueId: 'sjk_p13' });
    expect(u.ottelu).toContain('joukkue=SJK%20P13');
    expect(u.ottelu).toContain('joukkueId=sjk_p13');
    expect(u.yksi).not.toContain('joukkue');
  });

  it('arvot enkoodataan (& tai välilyönti ei riko URLia)', () => {
    const u = VALINTA.tmPhValintaUrlit({ seuraId: 'a&b', pelaajaId: 'p 1', joukkue: 'SJK/P13' });
    expect(u.ottelu).toContain('seuraId=a%26b');
    expect(u.ottelu).toContain('pelaajaId=p%201');
    expect(u.ottelu).toContain('joukkue=SJK%2FP13');
  });
});

/* ── 6 · MASTERIN OTTELUTARKKAILUT ───────────────────────────────────── */

describe('(13) Masterin ottelutarkkailut', () => {
  const MASTER = readFileSync(join(juuri, 'TalentMaster_Master_v16.html'), 'utf8');

  it('lista luetaan VASTA avattaessa (§26: ei alikokoelmakyselyä renderöinnissä)', () => {
    const f = pura2(MASTER, 'async function _mkAvaaTarkkailut() {');
    expect(f).toContain("collection('kenttatarkkailut')");
    /* Kutsu tulee käyttäjän klikistä, ei renderöintifunktiosta. */
    expect(MASTER).toContain('onclick="_mkAvaaTarkkailut()"');
    const renderit = MASTER.split('_mkAvaaTarkkailut(').length - 1;
    expect(renderit, 'vain määrittely, window-vienti ja yksi klikkikutsu').toBeLessThanOrEqual(4);
  });

  it('käyttää Masterin Firestore-kahvaa `_db` (ei määrittelemätöntä `db`)', () => {
    /* #642–#668: `db.collection(...)` → ReferenceError, jonka catch muutti viestiksi
       "Tarkkailuja ei saatu haettua" — lista ei toiminut koskaan. */
    expect(MASTER).toMatch(/let _auth, _db;/);   // M2m: _db asetetaan _mAlustaFirebase():ssa (tmMasterAlusta → shimmin firestore())
    expect(MASTER).toContain('_db = r.db;');
    const f = pura2(MASTER, 'async function _mkAvaaTarkkailut() {');
    expect(f).toContain('await _db.collection(');
    expect(f).not.toMatch(/[^_\w]db\.collection\(/);
  });

  /* AJETTU todiste: `if (false) rivit.sort(...)` jättäisi merkkijonon paikalleen. Tyngältä
     tulee tarkoituksella väärässä järjestyksessä, ja tulos on luettava uusin ensin. */
  async function ajaTarkkailulista(docit) {
    let html = '';
    const el = { set innerHTML(v) { html = v; }, get innerHTML() { return html; } };
    const store = {
      console, Math, JSON, String, Number, Object, Array, Promise,
      _activePelaaja: 'p1', _seuraId: 'sjk',
      masterT: (s) => s, _mEsc: (s) => String(s == null ? '' : s),
      document: { getElementById: () => el },
      /* Ketju kuten tuotannossa: collection→doc→collection→doc→collection→limit→get.
         Nimi `_db` kuten Masterissa: tynkä nimellä `db` peitti ReferenceErrorin (lista ei toiminut). */
      _db: {
        collection: () => ({
          doc: () => ({
            collection: () => ({
              doc: () => ({
                collection: () => ({
                  orderBy: (kentta, suunta) => {
                    store.jarjestys = kentta + ' ' + suunta;
                    return { limit: () => ({ get: async () => ({ docs: docit }) }) };
                  },
                }),
              }),
            }),
          }),
        }),
      },
    };
    store.tmHT = store.tmHT || function (s) { return s; };
  const ymp = new Proxy(store, {
      has: (t2, k) => (k in t2) || !(k in globalThis),
      get: (t2, k) => (k === Symbol.unscopables ? undefined : (k in t2 ? t2[k] : undefined)),
      set: (t2, k, v) => { t2[k] = v; return true; },
    });
    // eslint-disable-next-line no-new-func
    const fn = new Function('__ymp', 'with(__ymp){' + pura2(MASTER, 'async function _mkAvaaTarkkailut() {')
      + '\nreturn _mkAvaaTarkkailut;}')(ymp);
    await fn();
    return html;
  }

  it('lista järjestyy uusin ensin (näyttöjärjestys ottelupäivän mukaan)', async () => {
    const html = await ajaTarkkailulista([
      { id: 'vanha', data: () => ({ ottelu: { pvm: '2026-09-01', vastustaja: 'VANHA' }, puoliaika: 1, merkinnat: [1] }) },
      { id: 'uusi', data: () => ({ ottelu: { pvm: '2026-09-28', vastustaja: 'UUSI' }, puoliaika: 2, merkinnat: [1, 2] }) },
    ]);
    expect(html.indexOf('UUSI'), 'uusin ei ollut ensimmäisenä').toBeLessThan(html.indexOf('VANHA'));
  });

  /* Kaksi eri asiaa: orderBy VALITSEE mitkä 20 haetaan (pelkkä limit palauttaisi mielivaltaiset
     20 ja uusimmat voisivat jäädä pois), client-sort järjestää NÄYTÖN ottelupäivän mukaan. */
  it('haku järjestää palvelimella ennen limitiä', () => {
    const f = pura2(MASTER, 'async function _mkAvaaTarkkailut() {');
    expect(f).toMatch(/orderBy\('luotu', 'desc'\)[\s\S]{0,20}limit\(20\)/);
  });

  it('järjestys on yhden kentän mukaan (ei komposiitti-indeksiä)', () => {
    const f = pura2(MASTER, 'async function _mkAvaaTarkkailut() {');
    expect((f.match(/orderBy\(/g) || []).length, 'kaksi orderBy:ta vaatisi indeksin').toBe(1);
    expect(f).not.toContain('where(');
  });

  it('tyhjä lista kerrotaan eikä jäädä lataustilaan', async () => {
    const html = await ajaTarkkailulista([]);
    expect(html).toContain('Ei ottelutarkkailuja vielä.');
  });

  it('tyhjä ja virhetila kerrotaan, ei jätetä lataustilaan', () => {
    const f = pura2(MASTER, 'async function _mkAvaaTarkkailut() {');
    expect(f).toContain('Ei ottelutarkkailuja vielä.');
    expect(f).toContain('Tarkkailuja ei saatu haettua.');
  });
});

/* ── 7 · PELAAJA- JA HUOLTAJANÄKYMÄT EIVÄT LUE ───────────────────────── */

describe('(14) kenttatarkkailut eivät näy pelaajalle eikä huoltajalle', () => {
  it.each(['TalentMaster_Pelaaja_v7.html', 'TalentMaster_Vanhempi_v2.html'])(
    '%s ei lue kenttatarkkailut-kokoelmaa', (tiedosto) => {
      const src = readFileSync(join(juuri, tiedosto), 'utf8');
      expect(src, 'alaikäisen havainto ei kuulu pelaajan näkymään (§7.22)').not.toContain('kenttatarkkailut');
    });

  it('EI VACUOUS: ne lukevat havainnot-kokoelmaa (eli haku toimii)', () => {
    const src = readFileSync(join(juuri, 'TalentMaster_Pelaaja_v7.html'), 'utf8');
    expect(src).toContain('havainnot');
  });
});

/* ── 8 · REVIEW-KORJAUKSET ────────────────────────────────────────────── */

describe('(15) yksi dokumentti per ottelu — ei puoliajan eikä päivän mukaan', () => {
  const apu = () => aja(
    ['function paikallinenPvm(ms) {', 'function otteluAvainNyt(alkoiMs, kalenteriId) {',
      'function puoliajatMerkinnoista(merkinnat) {'],
    'return { pvm: paikallinenPvm, avain: otteluAvainNyt, puoliajat: puoliajatMerkinnoista };',
    {},
  );

  /* Aikavyöhyke pakotetaan, koska CI ajaa UTC:ssä: siellä paikallinen ja UTC ovat sama päivä,
     eikä ero paljastuisi lainkaan. UTC+14:ssä aamupäivä on UTC:ssä vielä edellistä päivää —
     juuri se tilanne, jossa yön yli kestäneen verkkokatkon luonnos jäisi löytymättä. */
  it('päivämäärä on PAIKALLINEN eikä UTC (eilinen luonnos ei saa kadota)', () => {
    const vanhaTZ = process.env.TZ;
    try {
      process.env.TZ = 'Pacific/Kiritimati';        // UTC+14
      const { pvm } = apu();
      const d = new Date(2026, 8, 28, 10, 0);       // paikallinen 28.9., UTC 27.9.
      expect(d.toISOString().slice(0, 10), 'esiehto: vyöhyke-ero on olemassa').toBe('2026-09-27');
      expect(pvm(d.getTime()), 'UTC-pvm vie luonnoksen väärälle päivälle').toBe('2026-09-28');
    } finally {
      if (vanhaTZ === undefined) delete process.env.TZ; else process.env.TZ = vanhaTZ;
    }
  }, 20000);   // CI: 1. TZ-vaihto (Pacific/Kiritimati) lataa vyöhykedatan kylmänä — ylitti 5 s:n oletusrajan kuormitetulla koneella (paikallisesti ~3 ms)

  it('otteluavain käyttää samaa paikallista päivää', () => {
    const vanhaTZ = process.env.TZ;
    try {
      process.env.TZ = 'Pacific/Kiritimati';
      const { avain } = apu();
      expect(avain(new Date(2026, 8, 28, 10, 0).getTime())).toBe('2026-09-28_1000');
    } finally {
      if (vanhaTZ === undefined) delete process.env.TZ; else process.env.TZ = vanhaTZ;
    }
  }, 20000);   // CI: 1. TZ-vaihto (Pacific/Kiritimati) lataa vyöhykedatan kylmänä — ylitti 5 s:n oletusrajan kuormitetulla koneella (paikallisesti ~3 ms)

  it('kaksi ottelua samana päivänä saa ERI avaimen (turnaus)', () => {
    const { avain } = apu();
    const a1 = avain(new Date(2026, 8, 28, 10, 0).getTime());
    const a2 = avain(new Date(2026, 8, 28, 14, 30).getTime());
    expect(a1).not.toBe(a2);
    expect(a1).toContain('2026-09-28');
    expect(a2).toContain('2026-09-28');
  });

  it('kalenteritapahtuma voittaa kellonajan (sama ottelu, sama avain)', () => {
    const { avain } = apu();
    expect(avain(Date.now(), 'kal_123')).toBe('kal_123');
    expect(avain(Date.now(), 'kal/123 x')).toBe('kal_123_x');   // siivottu doc-id:ksi
  });

  it('puoliajat johdetaan merkinnöistä, molemmat mukana', () => {
    const { puoliajat } = apu();
    expect(puoliajat([{ puoliaika: 1 }, { puoliaika: 2 }, { puoliaika: 1 }])).toEqual([1, 2]);
    expect(puoliajat([{ puoliaika: 2 }])).toEqual([2]);
    expect(puoliajat([])).toEqual([]);
    expect(puoliajat(null)).toEqual([]);
  });

  it('luonnoksen avain EI sisällä puoliaikaa (sama ottelu = sama luonnos)', () => {
    const f = pura('function luonnosAvain() {');
    expect(f).toContain('S.otteluAvain');
    expect(f).not.toContain('S.puoliaika');
  });

  it('puoliajan vaihto tallentaa luonnoksen eikä vaihda dokumenttia', () => {
    const f = pura('    q(\'asetukset\').querySelectorAll(\'[data-puoliaika]\').forEach(function (b) {');
    expect(f).toContain('tallennaLuonnos()');
    expect(f, 'otteluAvain ei saa vaihtua puoliajan mukana').not.toContain('otteluAvain');
  });
});

describe('(16) keskeneräisen jatkaminen', () => {
  function ajaKesken(tallennetut) {
    const store = {};
    Object.keys(tallennetut || {}).forEach((k) => { store[k] = JSON.stringify(tallennetut[k]); });
    const ls = {
      get length() { return Object.keys(store).length; },
      key: (i) => Object.keys(store)[i],
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    };
    return aja(
      ['function luonnosEtuliite() {', 'function keskeneraisetLuonnokset() {'],
      'return keskeneraisetLuonnokset();',
      { S: { seuraId: 'sjk', pelaajaId: 'p1' }, localStorage: ls, LUONNOS_ETULIITE: 'tm_ph_luonnos_' },
    );
  }

  it('löytää myös EILISEN luonnoksen (verkkokatko yön yli)', () => {
    const r = ajaKesken({
      'tm_ph_luonnos_sjk_p1_2026-09-27_1830': { merkinnat: [{ id: 1 }], alkoi: 1000 },
    });
    expect(r.length).toBe(1);
    expect(r[0].otteluAvain).toBe('2026-09-27_1830');
  });

  it('järjestää uusin ensin', () => {
    const r = ajaKesken({
      'tm_ph_luonnos_sjk_p1_2026-09-27_1830': { merkinnat: [{ id: 1 }], alkoi: 1000 },
      'tm_ph_luonnos_sjk_p1_2026-09-28_1000': { merkinnat: [{ id: 2 }], alkoi: 9000 },
    });
    expect(r.map((x) => x.otteluAvain)).toEqual(['2026-09-28_1000', '2026-09-27_1830']);
  });

  it('toisen pelaajan tai seuran luonnos ei vuoda', () => {
    const r = ajaKesken({
      'tm_ph_luonnos_sjk_p9_2026-09-28_1000': { merkinnat: [{ id: 1 }], alkoi: 1 },
      'tm_ph_luonnos_kpv_p1_2026-09-28_1000': { merkinnat: [{ id: 1 }], alkoi: 1 },
    });
    expect(r).toEqual([]);
  });

  it('tyhjä luonnos ei tarjoa jatkamista', () => {
    expect(ajaKesken({ 'tm_ph_luonnos_sjk_p1_2026-09-28_1000': { merkinnat: [], alkoi: 1 } })).toEqual([]);
  });

  it('rikkinäinen luonnos ei kaada hakua', () => {
    const store = { 'tm_ph_luonnos_sjk_p1_x': '{rikki' };
    const ls = {
      get length() { return 1; }, key: () => 'tm_ph_luonnos_sjk_p1_x',
      getItem: (k) => store[k],
    };
    const r = aja(
      ['function luonnosEtuliite() {', 'function keskeneraisetLuonnokset() {'],
      'return keskeneraisetLuonnokset();',
      { S: { seuraId: 'sjk', pelaajaId: 'p1' }, localStorage: ls, LUONNOS_ETULIITE: 'tm_ph_luonnos_' },
    );
    expect(r).toEqual([]);
  });

  it('uusi ottelu nollaa merkinnät ja luo uuden avaimen', () => {
    const f = pura('function aloitaUusiOttelu() {');
    expect(f).toContain('S.merkinnat = []');
    expect(f).toContain('S.otteluAvain = otteluAvainNyt(S.alkoi, S.kalenteriId)');
    expect(f).toContain('S.puoliaika = 1');
  });

  it('valinta näytetään vain kun keskeneräinen on VANHA; tuore jatkuu suoraan', () => {
    const f = pura('  async function kaynnista() {');
    expect(f).toContain('if (kesken.length && luonnosOnTuore(kesken[0])) jatkaLuonnoksesta(kesken[0]);');
    expect(f).toContain('else if (kesken.length) await naytaJatkaValinta(kesken);');
    expect(f).toContain('else aloitaUusiOttelu();');
  });
});

/* ── LUONNOKSEN IKÄ (Teron kuva: kello 1267 min) ─────────────────────────
   21 h vanha luonnos jatkui ja kello laski siitä. Nyt: ≤ 3 h jatkuu suoraan, vanhempi kysytään.
   AJETTU: kaynnista-haara tyngillä — kumpi polku oikeasti valitaan. */
describe('(18) luonnoksen ikä: 3 h raja', () => {
  const H = 60 * 60 * 1000;
  async function ajaAlku(alkoiMsSitten) {
    const kutsut = [];
    const kesken = alkoiMsSitten == null ? [{ data: { merkinnat: [{}] } }]
      : [{ data: { alkoi: Date.now() - alkoiMsSitten, merkinnat: [{}] } }];
    const el = { style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, getAttribute() { return null; } };
    const store = {
      S: { lukutila: false, otteluAvain: null },
      keskeneraisetLuonnokset: () => kesken,
      jatkaLuonnoksesta: () => kutsut.push('jatka'),
      naytaJatkaValinta: async () => { kutsut.push('kysy'); },
      aloitaUusiOttelu: () => kutsut.push('uusi'),
      q: () => el,
      piirraKentta() {}, alustaEleet() {}, piirraAsetukset() {}, paivitaPalkki() {}, piirra() {},
      asetaTallennustila() {}, alustaKenttatila() {}, document: {},
    };
    const kaynnista = aja(['function luonnosOnTuore(l, nyt) {', '  async function kaynnista() {'],
      'return kaynnista;', Object.assign(store, { LUONNOS_TUORE_MS: 3 * H }));
    await kaynnista();
    return kutsut;
  }

  it('2 h vanha luonnos jatkuu suoraan ilman kysymystä', async () => {
    expect(await ajaAlku(2 * H)).toEqual(['jatka']);
  });
  it('yli 3 h vanha luonnos → kysymys', async () => {
    expect(await ajaAlku(3 * H + 60000)).toEqual(['kysy']);
  });
  it('21 h vanha (Teron tapaus) → kysymys', async () => {
    expect(await ajaAlku(21 * H)).toEqual(['kysy']);
  });
  it('alkoi puuttuu → kysytään (ei arvata tuoreeksi)', async () => {
    expect(await ajaAlku(null)).toEqual(['kysy']);
  });

  it('"Tallenna ja aloita uusi" aloittaa uuden VASTA onnistuneen tallennuksen jälkeen', () => {
    const f = ilmanKommentteja(pura('function naytaJatkaValinta(luonnokset) {'));
    const iTall = f.indexOf('await tallennaFirestoreen({ lopullinen: true })');
    const iEi = f.indexOf('if (!ok)');
    const iUusi = f.indexOf('aloitaUusiOttelu()');
    expect(iTall).toBeGreaterThan(0);
    expect(iEi).toBeGreaterThan(iTall);
    expect(iUusi, 'uusi ottelu vasta tallennuksen jälkeen').toBeGreaterThan(iEi);
    expect(f.slice(iEi, iUusi)).toContain('return;');
    expect(f).toContain("phT('Tallenna ja aloita uusi')");
  });

  it('kello: yli 120 min näytetään "120+"', () => {
    const kn = aja(['function kelloTeksti(s) {', 'function kelloNaytto(s) {'], 'return kelloNaytto;', { KELLO_MAX_S: 7200 });
    expect(kn(7200)).toBe('120:00');
    expect(kn(7201)).toBe('120+');
    expect(kn(1267 * 60)).toBe('120+');
    expect(kn(65)).toBe('01:05');
    expect(pura('function kaynnistaKello() {')).toContain('kelloNaytto(kelloSekunnit())');
  });
});

/* ── SYÖTÖN LAATU: avainsyöttö / murtava ──────────────────────────────────
   Kirjoitetaan VAIN arvolla true; poistossa `delete`. Tynkä hylkää undefinedin kuten Firestore
   compat (koko set() kaatuu) — ja kirjoittaja ajetaan ILMAN phPuhdista-varakaistaa. */
describe('(19) avainsyöttö ja murtava: kenttä vain arvolla true', () => {
  function firestoreTynka(v, polku) {
    if (v === undefined) throw new Error('Unsupported field value: undefined (' + polku + ')');
    if (v && typeof v === 'object') Object.keys(v).forEach((k) => firestoreTynka(v[k], polku + '.' + k));
  }
  function ajaKytkin() {
    const napit = [];
    const document = {
      createElement: () => {
        const b = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, textContent: '', onclick: null };
        napit.push(b); return b;
      },
    };
    const kytkin = aja(['function kytkin(parent, otsikko, m, avain) {'], 'return kytkin;', {
      document, phT: (x) => x, piirra() {}, tallennaLuonnos() {},
    });
    return { kytkin, napit };
  }

  it('päälle → true; pois → kenttä poistuu (ei false/null/undefined)', () => {
    const { kytkin, napit } = ajaKytkin();
    const m = { id: 1, tyyppi: 'syotto', perilla: true };
    kytkin({ appendChild() {} }, 'Avain', m, 'avain');
    napit[0].onclick();
    expect(m.avain).toBe(true);
    firestoreTynka(m, 'merkinta');
    napit[0].onclick();
    expect(Object.prototype.hasOwnProperty.call(m, 'avain'), 'kenttä jäi').toBe(false);
    firestoreTynka(m, 'merkinta');
    expect(JSON.stringify(m)).not.toContain('avain');
  });

  it('EI VACUOUS: tynkä oikeasti hylkää undefinedin', () => {
    expect(() => firestoreTynka({ merkinnat: [{ avain: undefined }] }, 'd')).toThrow(/undefined/);
  });

  it('kytkimet näkyvät vain perillä olevalla syötöllä, ja laukauksen tulos on korjattavissa', () => {
    const f = pura('function piirra() {');
    expect(f).toContain("if (m.tyyppi === 'syotto' && m.perilla !== false) {");
    expect(f).toContain("kytkin(laatu, '🔑 Avainsyöttö', m, 'avain');");
    expect(f).toContain("kytkin(laatu, '⇡ Murtava', m, 'murtava');");
    expect(f).toMatch(/if \(m\.tyyppi === 'laukaus'\) \{\s*vipu\(chips, 'Tulos', \[\['maali'/);
  });

  it('kytkimiä EI kysytä kesken pelin (valitsimet eivät sisällä niitä)', () => {
    ['function kysySiirronTyyppi(sp, alku, loppu) {', 'function kysySyotonTulos(sp, pohja) {'].forEach((t) => {
      const f = pura(t);
      expect(f).not.toContain('avain');
      expect(f).not.toContain('murtava');
    });
  });
});

/* ── TILASTONÄKYMÄ ────────────────────────────────────────────────────────
   AJETTU renderöijä oikealla libillä. Kirjaamaton lähde ei näy: ei riviä, ei saraketta, ei välilehteä. */
describe('(20) tilastonäkymä: pääluvut, kartta, lista', () => {
  const XT = vaadi('../lib/tm_xt.js');
  const FUNKTIOT = [
    'function xgTeksti(v) {', 'function luku(v) {', 'function tilastoPaaluvut(L) {',
    'function karttaValilehdet(kp) {', 'function karttaSvg(kp, tab, pelimuoto) {',
    'function karttaSelite(tab, kp) {', 'function tilastoLista(L) {',
    'function tilastoHuomio(pelimuoto) {', 'function tilastoHtml(dok, opts) {',
  ];
  function renderoi(dok, lisa) {
    return aja(FUNKTIOT.concat(['function esc(s) {']), 'return tilastoHtml(__dok, __opts);', Object.assign({
      __dok: dok, __opts: undefined, karttaTab: null, phT: (x) => x,
      uhkaTeksti: (p) => PH.phMuotoileUhka(p) || '—',
      window: { TM_XT: XT }, xtPelimuotoHuomio: XT.xtPelimuotoHuomio,
    }, lisa || {}));
  }
  const dok = (merkinnat, kirjattavat, pelimuoto) => ({
    ottelu: { pelimuoto: pelimuoto || '11v11' }, ikataso: 'u1315', kirjattavat, merkinnat,
  });
  const KAIKKI = ['syotto', 'kuljetus', 'v1', 'laukaus', 'riisto', 'menetys', 'reaktio', 'vastustajan_laukaus'];
  const OTTELU = [
    { id: 1, tyyppi: 'syotto', alku: { len: 45, wid: 50 }, loppu: { len: 80, wid: 45 }, perilla: true, avain: true, t: 10 },
    { id: 2, tyyppi: 'syotto', alku: { len: 50, wid: 20 }, loppu: { len: 75, wid: 30 }, perilla: true, murtava: true, t: 20 },
    { id: 3, tyyppi: 'syotto', alku: { len: 30, wid: 50 }, loppu: { len: 55, wid: 60 }, perilla: false, t: 30 },
    { id: 4, tyyppi: 'laukaus', piste: { len: 88, wid: 50 }, tulos: 'torjuttu', t: 40 },
    { id: 5, tyyppi: 'laukaus', piste: { len: 80, wid: 40 }, tulos: null, t: 50 },
    { id: 6, tyyppi: 'laukaus_vastaan', piste: { len: 15, wid: 50 }, tulos: 'ohi', t: 60 },
    { id: 7, tyyppi: 'menetys', piste: { len: 40, wid: 30 }, reaktio: 'heti', t: 70 },
    { id: 8, tyyppi: 'kaksinpeli', rooli: 'puolustus', tulos: 'ohitettiin', piste: { len: 30, wid: 50 }, t: 80 },
  ];

  it('laattaruudukko on poistettu', () => {
    expect(SIVU_KOODI).not.toContain('sumcell');
    expect(SIVU_KOODI).not.toMatch(/class="sum"/);
    expect(renderoi(dok(OTTELU, KAIKKI))).not.toContain('sumcell');
  });

  it('pääluvut: xG · xG vastaan · luotu uhka; xG vastaan pois kun vastustajaa ei kirjattu', () => {
    const kaikki = renderoi(dok(OTTELU, KAIKKI));
    expect(kaikki).toContain('--sarakkeet:3');
    expect(kaikki).toContain('xG vastaan');
    const ilman = renderoi(dok(OTTELU.filter((m) => m.tyyppi !== 'laukaus_vastaan'), KAIKKI.filter((k) => k !== 'vastustajan_laukaus')));
    expect(ilman).toContain('--sarakkeet:2');
    expect(ilman).not.toContain('xG vastaan');
  });

  it('kirjaamaton 1v1 → ei Kaksinkamppailut-riviä; kirjattu → rivi', () => {
    expect(renderoi(dok(OTTELU, KAIKKI.filter((k) => k !== 'v1')))).not.toContain('Kaksinkamppailut');
    expect(renderoi(dok(OTTELU, KAIKKI))).toContain('Kaksinkamppailut');
  });

  it('syöttörivi: avain · murtava · etenevä; nollat pois tarkennuksesta', () => {
    const h = renderoi(dok(OTTELU, KAIKKI));
    expect(h).toMatch(/Syötöt<span class="t">1 avainsyöttö · 1 murtava · \d+ etenevää?<\/span>/);
    const vanha = OTTELU.map((m) => { const c = Object.assign({}, m); delete c.avain; delete c.murtava; return c; });
    const hv = renderoi(dok(vanha, KAIKKI));
    expect(hv, 'vanha tarkkailu: avain puuttuu tarkennuksesta').not.toContain('avainsyöttö');
    expect(hv).not.toContain('murtava');
    expect(hv, 'etenevät lasketaan myös vanhoista').toMatch(/\d+ etenevää?/);
  });

  it('yksikkö ja monikko: "1 avainsyöttö" / "2 avainsyöttöä"', () => {
    const kaksi = OTTELU.map((m) => (m.id <= 2 ? Object.assign({}, m, { avain: true, murtava: true }) : m));
    const h = renderoi(dok(kaksi, KAIKKI));
    expect(h).toContain('2 avainsyöttöä');
    expect(h).toContain('2 murtavaa');
    const yksi = renderoi(dok(OTTELU, KAIKKI));
    expect(yksi).toContain('1 avainsyöttö ');
    expect(yksi).not.toContain('1 avainsyöttöä');
    expect(yksi).not.toContain('1 murtavaa');
  });

  it('reaktiot erikseen: 1 menetys (heti) + 1 ohitettiin (jäi) → "reagoi heti 1/1" ja "palautui heti 0/1"', () => {
    const m = [
      { id: 1, tyyppi: 'menetys', piste: { len: 40, wid: 30 }, reaktio: 'heti', t: 1 },
      { id: 2, tyyppi: 'kaksinpeli', rooli: 'puolustus', tulos: 'ohitettiin', piste: { len: 30, wid: 50 }, reaktio: 'jai', t: 2 },
    ];
    const h = renderoi(dok(m, ['menetys', 'v1', 'reaktio']));
    expect(h).toMatch(/Menetykset<span class="t">reagoi heti 1\/1<\/span>/);
    expect(h).toContain('palautui heti 0/1');
    expect(h, 'vanha yhdistetty luku 1/2 ei saa näkyä').not.toContain('reagoi heti 1/2');
  });

  it('kartan välilehdet vain datalle; laukaus ilman tulosta piirtyy himmeänä', () => {
    const h = renderoi(dok(OTTELU, KAIKKI));
    ['laukaukset', 'syotot', 'pallo'].forEach((t) => expect(h).toContain('data-kartta="' + t + '"'));
    expect(h).toContain('stroke-dasharray');
    const vain = renderoi(dok([OTTELU[0]], ['syotto']));
    expect(vain).toContain('data-kartta="syotot"');
    expect(vain).not.toContain('data-kartta="laukaukset"');
    expect(renderoi(dok([], ['syotto']))).not.toContain('<svg');
  });

  it('kartan viewBox pelimuodon mitoilla (8v8 = 40 × 60 m)', () => {
    const h = renderoi(dok(OTTELU, KAIKKI, '8v8'));
    expect(h).toMatch(/viewBox="-2\.00 -2\.00 44\.00 64\.00"/);
    expect(h).toContain('ⓘ 8v8: uhka ja xG ovat suuntaa-antavia.');
  });

  it('kaikki teksti escapataan', () => {
    const h = renderoi(dok(OTTELU, KAIKKI), { phT: (x) => x + '<i>' });
    expect(h).not.toContain('<i>');
    expect(h).toContain('&lt;i&gt;');
  });

  it('loppunäkymän jako: vainPaaluvut = pelkät pääluvut; ilmanPaalukuja = kartta + lista ilman päälukuja', () => {
    const vain = renderoi(dok(OTTELU, KAIKKI), { __opts: { vainPaaluvut: true } });
    expect(vain).toContain('tv-paa');
    expect(vain).not.toContain('<svg');
    expect(vain).not.toContain('tv-lista');
    const loput = renderoi(dok(OTTELU, KAIKKI), { __opts: { ilmanPaalukuja: true } });
    expect(loput).not.toContain('tv-paa');
    expect(loput).toContain('<svg');
    expect(loput).toContain('tv-lista');
  });

  it('värit CSS-muuttujista (molemmat teemat), ei kovakoodattuja heksoja kartassa', () => {
    const f = pura('function karttaSvg(kp, tab, pelimuoto) {');
    expect(f).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
    expect(f).toContain('var(--accent)');
  });
});

describe('(17) valintaikkunan teksti on oikeaa suomea', () => {
  const VALINTA = vaadi('../lib/tm_pelihavainto_valinta.js');

  /* "Mita olet tekemassa?" näkyi sisäänkäynnin ensimmäisenä näkymänä: vpT/masterT palauttaa
     tuntemattoman avaimen sellaisenaan, joten käyttäjä näki ä:ttömän tekstin. */
  it('otsikossa on ä (ei "Mita olet tekemassa?")', () => {
    expect(VALINTA.TM_PH_TEKSTIT.otsikko).toBe('Mitä olet tekemässä?');
  });

  it('otteluselitteessä on ä', () => {
    expect(VALINTA.TM_PH_TEKSTIT.otteluSelite).toContain('läpikäynti');
  });

  it('lib-lähteessä EI ole raakoja ä/ö-merkkejä (vartija voimassa)', () => {
    const src = readFileSync(join(juuri, 'lib/tm_pelihavainto_valinta.js'), 'utf8');
    const koodi = src.replace(/\/\*[\s\S]*?\*\//g, ' ');
    expect(koodi, 'escapet, ei raakoja umlautteja').not.toMatch(/[äöÄÖ]/);
  });

  it('kaikki tekstit kulkevat käännösfunktion läpi (ei kovakoodattua näyttöä)', () => {
    const src = readFileSync(join(juuri, 'lib/tm_pelihavainto_valinta.js'), 'utf8');
    expect(src).toContain('t(TM_PH_TEKSTIT.otsikko)');
    /* Korttien tekstit menevät _tmPhKortti:n läpi, joka kääntää ne t():llä. */
    expect(src).toMatch(/_tmPhEsc\(t\(otsikko\)\)/);
    expect(src).toMatch(/_tmPhEsc\(t\(selite\)\)/);
    expect(src).toContain("_tmPhKortti('yksi', TM_PH_TEKSTIT.yksi");
    expect(src).toContain("_tmPhKortti('ottelu', TM_PH_TEKSTIT.ottelu");
  });
});

/* ── 12 · KOKONÄYTTÖ (2A-ulkoasu) ─────────────────────────────────────────
   Kenttä oli pieni vaakalaatikko asetusten alla myös pystypuhelimessa: "ei tuohon pieneen
   kenttään sormet pääse kunnolla ja merkinnät leviää". Nämä vartijat mittaavat sitä, että
   kenttä saa koko näytön kummassakin asennossa ja että vanhat merkinnät häipyvät. */
describe('(12) kenttä täyttää näytön, kumpikin asento on käyttötila', () => {
  it('kaksi vaihetta: aloitusruutu ja kenttätila ovat eri näkymät', () => {
    expect(SIVU).toContain('id="aloitus"');
    expect(SIVU).toContain('id="kenttatila"');
    const f = pura('function avaaKenttatila() {');
    expect(f, 'aloitusruutu jää näkyviin').toContain("q('aloitus').style.display = 'none'");
    expect(f, 'kenttätila ei avaudu').toContain("q('kenttatila').style.display = ''");
    expect(f, 'kenttä on aseteltava uudelleen kun laatikko saa koon').toContain('asettele()');
  });

  it('"Aloita" pyytää koko näytön (käyttäjän ele) ja avaa kenttätilan', () => {
    const f = pura('function alustaKenttatila() {');
    expect(f).toContain('kokoNaytto()');
    expect(f).toContain('avaaKenttatila()');
  });

  it('koko näyttö ja wakeLock ovat MUKAVUUKSIA — hylkäys ei kaada kirjaamista', () => {
    const fs = pura('function kokoNaytto() {');
    expect(fs, 'requestFullscreen ilman suojausta kaataisi iOS:ssä').toContain('try {');
    expect(fs).toContain('.catch(');
    const wl = pura('function pyydaWakeLock() {');
    expect(wl).toContain('try {');
    expect(wl).toContain('.catch(');
  });

  it('EI orientaatiolukkoa eikä "käännä puhelin" -vihjettä', () => {
    /* Molemmat asennot ovat täysiarvoisia käyttötiloja. Lukko tai vihje tekisi
       pystyasennosta toisen luokan tilan. */
    expect(SIVU_KOODI, 'orientaatio lukittu').not.toContain('orientation.lock');
    expect(SIVU_KOODI, 'orientaatio lukittu').not.toContain('lockOrientation');
    /* Kommentit riisuttuna: sivun oma perustelu KERTOO ettei vihjettä saa olla, joten raaka
       haku osuisi juuri siihen ja vartija punertaisi siitä että sääntö on kirjattu. */
    expect(SIVU_KOODI, 'pystyasentoa ei saa kehottaa kääntämään').not.toMatch(/käännä puhelin/i);
  });

  it('kierto tulee LIBISTÄ myös pystyssä — sivulla ei omaa flip-laskentaa', () => {
    const k = pura('function kaantoOpts() {');
    expect(k, 'pysty-parametri puuttuu → lib ei voi kääntää').toContain('pysty: PYSTY');
    /* Oma peilaus (100 - len / 100 - wid) olisi toinen totuus tallennetulle pisteelle. */
    expect(SIVU_KOODI).not.toMatch(/100\s*-\s*p\.len/);
    expect(SIVU_KOODI).not.toMatch(/100\s*-\s*p\.wid/);
  });

  /* AJETTU ASETTELU, ei tekstihaku: ensimmäinen versio näistä vartijoista tarkisti vain, että
     `setAttribute('viewBox'` esiintyy lähteessä — mutaatio, joka kovakoodasi viewBoxin takaisin
     530×350:een, meni siitä läpi. Nyt asettelu ajetaan valelaatikolla ja tulos mitataan. */
  function ajaAsettelu(bw, bh) {
    const svgTynka = { attrs: {}, style: {}, setAttribute(k, v) { this.attrs[k] = v; } };
    const api = aja(
      ['function asettele() {'],
      'return { asettele: asettele, tila: function () { return { PYSTY: PYSTY, W: W, H: H }; } };',
      {
        laatikko: { clientWidth: bw, clientHeight: bh },
        svg: svgTynka,
        PYSTY: false, W: 530, H: 350, PX: 12, PY: 12, IW: 506, IH: 326,
        klamppi: (v, a2, b2) => Math.max(a2, Math.min(b2, v)),
        Math,
      },
    );
    api.asettele();
    const vb = (svgTynka.attrs.viewBox || '').split(' ').map(Number);
    return { vb, svg: svgTynka, tila: api.tila() };
  }

  it('VAAKALAATIKKO: kenttä venyy laatikon mukaan sallituissa rajoissa', () => {
    const r = ajaAsettelu(800, 400);
    expect(r.tila.PYSTY, 'vaakalaatikko tulkittiin pystyksi').toBe(false);
    const suhde = r.vb[2] / r.vb[3];
    expect(suhde, 'viewBox ei seuraa laatikkoa').toBeGreaterThan(1.44);
    expect(suhde, 'kenttä venyi karikatyyriksi').toBeLessThan(2.06);
    expect(suhde).toBeCloseTo(2.0, 1);
  });

  it('PYSTYLAATIKKO: kenttä kääntyy pystyyn (ei jää vaakalaatikoksi)', () => {
    const r = ajaAsettelu(400, 820);
    expect(r.tila.PYSTY, 'pystylaatikkoa ei tunnistettu').toBe(true);
    const suhde = r.vb[2] / r.vb[3];
    expect(suhde, 'kenttä jäi vaakaan pystypuhelimessa').toBeLessThan(0.70);
    expect(suhde).toBeGreaterThan(0.50);
  });

  it('kenttä TÄYTTÄÄ laatikon (ei kolmannesta näytöstä)', () => {
    [[800, 400], [400, 820], [1000, 500]].forEach(([bw, bh]) => {
      const r = ajaAsettelu(bw, bh);
      const lev = parseFloat(r.svg.style.width), kork = parseFloat(r.svg.style.height);
      const tayttoaste = Math.max(lev / bw, kork / bh);
      expect(tayttoaste, 'kenttä jäi pieneksi laatikossa ' + bw + '×' + bh)
        .toBeGreaterThan(0.95);
      expect(lev, 'kenttä vuotaa laatikon yli').toBeLessThanOrEqual(bw);
      expect(kork, 'kenttä vuotaa laatikon yli').toBeLessThanOrEqual(bh);
    });
  });

  it('SUHDE seuraa laatikkoa ja rajautuu vasta ääripäissä', () => {
    /* Pelkkä täyttöaste ei riitä vartijaksi: kiinteä 350×600 täyttäisi laatikon leveyssuunnassa
       mutta kenttä olisi aina samanmuotoinen. Muodon on seurattava laatikkoa BANDIN sisällä. */
    const suhde = (bw, bh) => { const r = ajaAsettelu(bw, bh); return r.vb[2] / r.vb[3]; };
    /* Asettelu jättää laatikkoon 8 px sisäreunusta, joten vertailukohta on (bw−8)/(bh−8). */
    const laatikonSuhde = (bw, bh) => (bw - 8) / (bh - 8);
    expect(suhde(400, 700), 'pystysuhde ei seuraa laatikkoa').toBeCloseTo(laatikonSuhde(400, 700), 2);
    expect(suhde(400, 620), 'pystysuhde ei seuraa laatikkoa').toBeCloseTo(laatikonSuhde(400, 620), 2);
    expect(suhde(400, 700)).not.toBeCloseTo(suhde(400, 620), 3);
    /* ÄÄRIPÄÄT: liian kapea tai liian leveä laatikko rajataan, ettei kenttä vääristy. */
    expect(suhde(400, 1200), 'kapea laatikko ei rajautunut').toBeCloseTo(0.51, 2);
    expect(suhde(900, 300), 'leveä laatikko ei rajautunut').toBeCloseTo(2.05, 2);
    expect(suhde(800, 400)).toBeCloseTo(2.0, 1);
  });

  it('kiinteä viewBox ei jäänyt HTML:ään', () => {
    expect(SIVU).not.toContain('viewBox="0 0 530 350"');
  });

  it('LIB-VERSIO on nostettu (vanha lib + uusi sivu = hiljainen väärä piste)', () => {
    /* Pages välimuistittaa tiedostot erikseen. Jos selain saa uuden sivun mutta VANHAN libin,
       `phNaytolta` ohittaa `pysty`-asetuksen ja pystyasennon napautus tallentuu vaakakaavalla
       väärään kohtaan kenttää — ILMAN virheilmoitusta. Siksi lib-version on noustava.
       Kynnys on sidottu libin SISÄLTÖÖN: kun `pysty`-tuki on libissä, sivun on pyydettävä
       vähintään v2. Seuraava libmuutos nostaa kynnystä samalla tavalla. */
    const lib = readFileSync(join(juuri, 'lib', 'tm_pelihavainto.js'), 'utf8');
    const onPystytuki = lib.includes('_phPysty');
    expect(onPystytuki, 'libin pysty-tuki katosi — päivitä myös tämä vartija').toBe(true);
    // QG-2: ?v = sisällön tiiviste deployssa → lib muuttuu = URL muuttuu automaattisesti.
    expect(SIVU, 'sivu ei lataa libiä').toContain('<script src="lib/tm_pelihavainto.js"></script>');
    /* P0: sivu kutsuu phMuotoileUhka-funktiota. Vanha lib (v3) + uusi sivu = TypeError renderöinnissä. */
    expect(lib.includes('function phMuotoileUhka'), 'phMuotoileUhka katosi libistä — päivitä myös tämä vartija').toBe(true);
    /* Tilastonäkymä kutsuu phKarttaPisteet-funktiota: vanha lib (v4) + uusi sivu = TypeError. */
    expect(lib.includes('function phKarttaPisteet'), 'phKarttaPisteet katosi libistä — päivitä vartija').toBe(true);
  });

  it('turva-alueet huomioidaan (lovi ja kotipalkki eivät syö kenttää)', () => {
    expect(SIVU).toContain('env(safe-area-inset-top');
    expect(SIVU).toContain('padding:var(--sat) var(--sar) var(--sab) var(--sal)');
  });

  it('kääntö ei hukkaa merkintöjä eikä jätä valitsinta roikkumaan', () => {
    const f = pura('function alustaKenttatila() {');
    expect(f).toContain("window.addEventListener('resize'");
    expect(f).toContain("window.addEventListener('orientationchange'");
    const i = f.indexOf('var uudelleen = function ()');
    const kasittelija = f.slice(i, f.indexOf('};', i));
    expect(kasittelija, 'valitsin on suljettava ENNEN uudelleenasettelua').toContain('suljeValitsin(false)');
    expect(kasittelija, 'merkinnät on piirrettävä uudelleen kanonisesta datasta').toContain('piirra()');
    expect(kasittelija, 'merkintöjä ei saa tyhjentää käännössä').not.toContain('S.merkinnat =');
  });

  it('alapalkki: Hetki · Kumoa · Merkinnät (määrä), napit vähintään 58 px', () => {
    ['id="btnHetki"', 'id="btnKumoa"', 'id="btnLista"', 'id="merkintaLkm"'].forEach((k) => {
      expect(SIVU, 'alapalkista puuttuu: ' + k).toContain(k);
    });
    expect(SIVU).toMatch(/\.railbtn\{[^}]*min-height:58px/);
  });

  it('merkinnät ovat alalehtenä eivätkä vie tilaa kentältä', () => {
    expect(SIVU).toContain('class="sheet"');
    const avaa = pura('function avaaLehti() {');
    expect(avaa).toContain("classList.add('auki')");
    /* Tallenna siirtyi lehden alaosaan — kentällä ei ole tallennusnappia vieraana. */
    const i = SIVU.indexOf('class="sheet"');
    const lehti = SIVU.slice(i, SIVU.indexOf('</div>\n</div>', i));
    expect(lehti, 'Tallenna ei ole lehdessä').toContain('id="btnTallenna"');
  });

  it('suuntamerkki on kentän PÄÄLLÄ ja seuraa asentoa', () => {
    expect(SIVU).toContain('id="suuntamerkki"');
    const f = pura('function paivitaSuuntamerkki() {');
    expect(f, 'pystyssä nuolen on osoitettava ylös/alas').toContain("PYSTY ? (kaksi ? '↓' : '↑')");
    expect(f, 'vaakana nuolen on osoitettava sivulle').toContain("(kaksi ? '←' : '→')");
  });
});

describe('(13) vanhat merkinnät häipyvät kentältä', () => {
  it('kentällä näkyy enintään 3 tilannetta, loput vain listassa', () => {
    expect(SIVU).toContain('var NAKYVIA_JUURIA = 3;');
    const f = pura('function piirraMerkinnat() {');
    expect(f, 'häivytystä ei sovelleta').toContain('rk >= NAKYVIA_JUURIA');
    expect(f, 'ketjun on seurattava juurtaan (muuten ketju katkeaa kesken)').toContain('juuriMerkinnalle(');
  });

  it('EI VACUOUS: häivytys laskee juuret uusin ensin', () => {
    const f = pura('function piirraMerkinnat() {');
    expect(f).toContain('juuret.slice().reverse()');
  });

  it('merkinnässä on numero ja tyyppiväri', () => {
    const f = pura('function merkkiPallo(p, nro, vari, taytetty) {');
    expect(f).toContain('stroke: vari');
    expect(f).toContain('teksti.textContent');
  });
});

describe('(14) valitsin pysyy kentällä ja himmentää merkinnät', () => {
  it('napit rajataan laatikkoon napin puolikkaan marginaalilla', () => {
    const f = pura('function naytaValitsin(sp, items, ikkunaMs, aikakatkaisu) {');
    expect(f).toContain('var MX = 46, MY = 34;');
    expect(f).toContain('klamppi(pos.x + dx, MX');
    expect(f).toContain('klamppi(pos.y + dy, MY');
  });

  it('pystyssä neljä vaihtoehtoa asetellaan kahteen sarakkeeseen', () => {
    const f = pura('function naytaValitsin(sp, items, ikkunaMs, aikakatkaisu) {');
    expect(f).toContain('if (PYSTY && n > 3)');
  });

  it('merkinnät himmenevät valitsimen ajaksi ja himmennys puretaan', () => {
    expect(SIVU).toContain('.pitchbox.valitsee #pitch .ents{opacity:.25');
    expect(pura('function naytaValitsin(sp, items, ikkunaMs, aikakatkaisu) {'))
      .toContain("laatikko.classList.add('valitsee')");
    expect(pura('function suljeValitsin(peru) {'))
      .toContain("laatikko.classList.remove('valitsee')");
  });

  it('napit ovat umpinaiset (tokeniväri, ei läpinäkyvä)', () => {
    expect(SIVU).toMatch(/\.chooser \.cbtn\{[^}]*background:var\(--surface\)/);
  });
});

describe('(15) kosketuspiste osuu sormen kohdalle', () => {
  it('muunnos tehdään getScreenCTM().inverse():llä (skaalaus ja vieritys mukana)', () => {
    const f = pura('function svgPiste(ev) {');
    expect(f).toContain('getScreenCTM().inverse()');
  });

  it('napautuksen raja on RUUDUN pikseleissä, ei SVG-yksiköissä', () => {
    /* Sama sormen liike tarkoittaisi eri asiaa eri kokoisella kentällä. */
    expect(SIVU).toContain('var LIIKE_RAJA_PX = 10;');
    const f = pura('function alustaEleet() {');
    expect(f).toContain('ev.clientX - veto.ruutuAlku.x');
    expect(f).toContain('LIIKE_RAJA_PX');
  });
});


/* ── 16 · TALLENNUSVIKA (undefined-kentta) ──────────────────────────
   "vp pääsi nyt sisään mutta tallennus epäonnistui — kirjaukset ovat tallessa laitteella."
   Vika EI ollut oikeuksissa vaan datassa: laukaus ilman ketjua kirjoitettiin muodossa
   `ketju: juuri || undefined`, ja Firestore compat -SDK hylkaa KOKO set()-kutsun jos
   yhdessakin kentassa on undefined. Luonnos (JSON) pudottaa kentan pois, joten vika katosi
   sivunlatauksen jalkeen — siksi se nayttaytyi satunnaisena. */
describe('(16) tallennus: undefined ei saa paasta dokumenttiin', () => {
  it('laukaus ilman ketjua EI kirjoita ketju-kenttaa', () => {
    /* Kommentit riisuttuna: funktion oma perustelu SISÄLTÄÄ vanhan muodon, joten raaka haku
       osuisi siihen ja vartija punertaisi juuri siitä että syy on kirjattu. */
    const f = ilmanKommentteja(pura('function kysyLaukaus(sp, piste, juuri) {'));
    expect(f, 'undefined-arvo hylkaa koko set()-kutsun')
      .not.toContain('ketju: juuri || undefined');
    expect(f, 'ketju kirjoitetaan vain kun se on').toContain('if (juuri) m.ketju = juuri;');
  });

  it('EI VACUOUS: ketju kirjoitetaan kun juuri on olemassa', () => {
    const f = ilmanKommentteja(pura('function kysyLaukaus(sp, piste, juuri) {'));
    expect((f.match(/if \(juuri\) m\.ketju = juuri;/g) || []).length,
      'molemmat haarat (valinta + aikakatkaisu) on katettava').toBeGreaterThanOrEqual(2);
  });

  it('PUHDISTUS poistaa undefinedin syvalta rakenteesta', () => {
    const puhdista = aja(['function phPuhdista(v) {'], 'return phPuhdista;', { Object, Array });
    const ulos = puhdista({
      a: 1, b: undefined,
      merkinnat: [{ id: 1, ketju: undefined, piste: { len: 1, wid: undefined } }],
      syva: { x: { y: undefined, z: 0 } },
    });
    const lapi = JSON.stringify(ulos);
    expect(lapi).not.toContain('undefined');
    expect(Object.prototype.hasOwnProperty.call(ulos, 'b'), 'undefined-kentta jai').toBe(false);
    expect(Object.prototype.hasOwnProperty.call(ulos.merkinnat[0], 'ketju')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(ulos.merkinnat[0].piste, 'wid')).toBe(false);
    /* EI VACUOUS: kelvolliset arvot sailyvat, myos 0 ja null. */
    expect(ulos.a).toBe(1);
    expect(ulos.syva.x.z).toBe(0);
    expect(ulos.merkinnat[0].piste.len).toBe(1);
  });

  it('payload kulkee puhdistuksen lapi ja sentinel lisataan VASTA sen jalkeen', () => {
    const f = pura('function tarkkailuPayload() {');
    expect(f, 'payloadia ei puhdisteta').toContain('phPuhdista({');
    const tal = pura('async function tallennaFirestoreen(opts) {');
    const iPayload = tal.indexOf('tarkkailuPayload()');
    const iSentinel = tal.indexOf('serverTimestamp()');
    expect(iSentinel, 'sentinel puuttuu').toBeGreaterThan(-1);
    expect(iSentinel, 'sentinel lisattiin ennen puhdistusta → puhdistus purkaisi sen')
      .toBeGreaterThan(iPayload);
  });

  it('VIRHEVIESTI kertoo syyn, ei pelkkaa yleistekstia', () => {
    const f = pura('async function tallennaFirestoreen(opts) {');
    expect(f, 'oikeusvirhe pitaa erottaa muusta').toContain("e.code === 'permission-denied'");
    expect(f).toContain('Ei oikeutta tallentaa t\u00e4lle pelaajalle');
    expect(f, 'koodi on nakyvissa, jotta syy voi selvittaa').toContain("(e && e.code) || 'virhe'");
    expect(f, 'koko virhe konsoliin').toContain('console.error');
  });

  it('tallennus palauttaa onnistumisen (lopetus tarvitsee sen)', () => {
    const f = pura('async function tallennaFirestoreen(opts) {');
    expect(f).toContain('return true;');
    expect(f).toContain('return false;');
  });
});

/* ── 17 · PUOLIAJAN VAIHTO JA OTTELUN LOPETUS ──────────────────────
   "otteluhavainnon lopetus ei onnistu. puoliajan vaihto." Puoliajan vaihto oli piilossa
   (pelaajasiru → aloitusruutu → "2." → Jatka), eika ottelua voinut lopettaa lainkaan:
   Tallenna tallensi, mutta kello kavi ja naytto pysyi paalla. */
describe('(17) ottelun kulku: puoliaika ja lopetus', () => {
  it('ylapalkissa on puoliaikasiru, joka avaa lapikaynnin', () => {
    expect(SIVU).toContain('id="pasiru"');
    const f = pura('function alustaKenttatila() {');
    expect(f).toContain("siru.onclick = function () { avaaLehti(); }");
  });

  it('paapainike riippuu puoliajasta', () => {
    const f = pura('function paivitaVaihepainike() {');
    expect(f).toContain("phT('Lopeta ottelu')");
    expect(f).toContain("phT('P\u00e4\u00e4t\u00e4 1. puoliaika')");
    expect(f, 'valinta tehdaan puoliajan mukaan').toContain('S.puoliaika === 2');
  });

  it('vahvistus kertoo mita tapahtuu', () => {
    const f = pura('function vaihePainettu() {');
    expect(f).toContain('2. puoliaika alkaa. Hy\u00f6kk\u00e4yssuunta k\u00e4\u00e4ntyy.');
    expect(f).toContain('Ottelu tallennetaan ja kello pys\u00e4htyy.');
  });

  it('puoliajan vaihto: tila, luonnos, synkka ja uudelleenpiirto', () => {
    const f = pura('async function paataPuoliaika() {');
    expect(f).toContain('S.puoliaika = 2;');
    expect(f, '2. puoliajan kello alkaa nollasta').toContain('S.alkoi2 = Date.now();');
    expect(f).toContain('tallennaLuonnos();');
    expect(f, 'synkka yritetaan mutta ei estä jatkamista').toContain('tallennaFirestoreen();');
    expect(f, 'suunta on piirrettava uudelleen').toContain('piirraKentta();');
    expect(f, 'kumoa ei saa ylittaa rajaa').toContain('S.viimeisinId = null;');
  });

  it('KELLO nayttaa kuluvan puoliajan ajan nollasta', () => {
    const f = pura('function puoliajanAlku() {');
    expect(f).toContain('S.alkoi2 || S.alkoi');
    const k = pura('function kelloSekunnit() {');
    expect(k).toContain('puoliajanAlku()');
    expect(k, 'paattyneen ottelun kello on pysahtynyt').toContain('S.paattynyt');
  });

  it('LOPETUS: tallennus, kello seis, naytto vapaaksi, loppunakyma', () => {
    const f = pura('async function lopetaOttelu() {');
    expect(f, 'vain lopetus poistaa luonnoksen laitteelta')
      .toContain('await tallennaFirestoreen({ lopullinen: true })');
    expect(f).toContain('S.paattynyt = true;');
    expect(f).toContain('clearInterval(window._phKelloAjastin)');
    expect(f).toContain('vapautaNaytto()');
    expect(f).toContain('naytaLoppunakyma()');
  });

  it('LOPETUS EPAONNISTUU: ottelu pysyy auki ja uusi yritys on yksi painallus', () => {
    const f = pura('async function lopetaOttelu() {');
    expect(f, 'epaonnistunut tallennus ei saa paattaa ottelua').toContain('if (!ok) {');
    expect(f).toContain('Tallessa laitteella');
    expect(f).toContain('lopetaOttelu);');
    const i = f.indexOf('if (!ok) {');
    expect(f.slice(i, f.indexOf('return;', i)), 'ottelu merkittiin paattyneeksi silti')
      .not.toContain('S.paattynyt = true');
  });

  it('LUONNOS sailyy kun lopetus epaonnistuu', () => {
    /* poistaLuonnos() ajetaan vain onnistuneen kirjoituksen jalkeen. */
    const f = pura('async function tallennaFirestoreen(opts) {');
    const iPoisto = f.indexOf('poistaLuonnos()');
    const iCatch = f.indexOf('} catch (e) {');
    expect(iPoisto).toBeGreaterThan(-1);
    expect(iPoisto, 'luonnos poistetaan virhehaarassa').toBeLessThan(iCatch);
  });

  /* Valitallennus ei saa siivota laitetta: `lopullinen` on portti. */
  it('POISTO on lopullinen-portin takana', () => {
    const f = pura('async function tallennaFirestoreen(opts) {');
    expect(f, 'poisto ilman porttia vie jatkamismahdollisuuden')
      .toContain('if (opts && opts.lopullinen) poistaLuonnos();');
  });

  it('VALITALLENNUS ei pyyda lopullista: Tallenna-nappi eika puoliajan vaihto', () => {
    const nappi = pura("    q('btnTallenna').onclick = function () {");
    expect(nappi, 'Tallenna on valitallennus').toContain('tallennaFirestoreen();');
    expect(nappi).not.toContain('lopullinen');
    const pa = pura('async function paataPuoliaika() {');
    expect(pa, 'puoliajan vaihto on valitallennus').toContain('tallennaFirestoreen();');
    expect(pa).not.toContain('lopullinen');
  });

  it('naytto vapautetaan: wakeLock ja koko naytto', () => {
    const f = pura('function vapautaNaytto() {');
    expect(f).toContain('wakeLock.release()');
    expect(f).toContain('exitFullscreen');
  });

  it('LOPPUNAKYMA nayttaa luvut ja vie eteenpain', () => {
    const f = pura('function naytaLoppunakyma() {');
    expect(f).toContain('Ottelu tallennettu');
    /* Sama tilastonäkymä kuin läpikäynnissä (pääluvut xG · xG vastaan · luotu uhka). */
    expect(f).toContain("piirraTilastot(q('loppuPaaluvut'), undefined, { vainPaaluvut: true })");
    expect(f).toContain("piirraTilastot(q('loppuTilastot'), undefined, { ilmanPaalukuja: true })");
    /* Pääpainike HETI pääluvun jälkeen, ennen karttaa ja listaa. */
    const iP = SIVU.indexOf('id="loppuPaaluvut"'), iB = SIVU.indexOf('id="loppuPikakortti"'), iT = SIVU.indexOf('id="loppuTilastot"');
    expect(iP).toBeGreaterThan(0);
    expect(iB, 'nappi pääluvun jälkeen').toBeGreaterThan(iP);
    expect(iT, 'kartta ja lista napin jälkeen').toBeGreaterThan(iB);
    ['loppuPikakortti', 'loppuUusi', 'loppuSulje'].forEach((id) => {
      expect(SIVU, 'loppunakymasta puuttuu ' + id).toContain('id="' + id + '"');
    });
  });

  it('UUSI OTTELU luo uuden otteluavaimen', () => {
    const f = pura('function alustaKenttatila() {');
    const i = f.indexOf("lUusi.onclick");
    const lohko = f.slice(i, f.indexOf('};', i));
    expect(lohko).toContain('S.otteluAvain = otteluAvainNyt(');
    expect(lohko, 'merkinnat on nollattava').toContain('S.merkinnat = [];');
    expect(lohko, 'puoliaika alkaa alusta').toContain('S.puoliaika = 1;');
  });

  it('KUMOA ei ylita puoliajan rajaa', () => {
    const f = pura('function kumoa() {');
    expect(f).toContain('kohde.puoliaika !== S.puoliaika');
  });

  it('"Tallenna" sailyy valitallennuksena eika lopeta ottelua', () => {
    expect(SIVU).toContain('id="btnTallenna"');
    const f = pura('function alustaKenttatila() {');
    expect(f, 'Tallenna ei saa kutsua lopetusta').not.toMatch(/btnTallenna[\s\S]{0,200}lopetaOttelu/);
  });

  it('pelaajasirussa on ratas, jotta asetukset loytyvat', () => {
    /* Kommentit riisuttuna: funktion oma perustelu mainitsee rattaan, joten raaka haku
       menisi lapi vaikka itse merkki olisi poistettu sirusta. */
    const f = ilmanKommentteja(pura('function paivitaPalkki() {'));
    expect(f, 'ratas katosi sirusta').toContain('\u2699');
  });
});


/* ── 18 · LUONNOS ELÄÄ OTTELUN LOPPUUN ───────────────────────
   Onnistunut VÄLItallennus pyyhki luonnoksen laitteelta, ja koska sekä "Tallenna"-nappi että
   puoliajan vaihto tallentavat, 2. puoliaika jäi ilman paikallista varmuuskopiota: välilehden
   uudelleenlataus tauolla aloitti tyhjän ottelun uudella otteluAvaimella, ja 1. puoliajan
   kirjaukset jäivät erilliseen dokumenttiin.
   Ajettu todiste oikeilla funktioilla, ei grep: vain tallennuksen epäonnistuminen on jujutettu. */
describe('(18) luonnos säilyy puoliajan vaihdon yli', () => {
  function ymparisto(kirjoitusOnnistuu) {
    const store = {};
    const ls = {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = v; },
      removeItem: (k) => { delete store[k]; },
      get length() { return Object.keys(store).length; },
      key: (i) => Object.keys(store)[i],
    };
    const S = {
      seuraId: 'sjk', pelaajaId: 'p1', uid: 'valm1',
      merkinnat: [{ id: 1, tyyppi: 'laukaus', piste: { len: 88, wid: 50 }, t: 12, puoliaika: 1 }],
      seq: 1, puoliaika: 1, seisoo: 'lahi', pelimuoto: '8v8', pelipaikka: 'LA',
      vastustaja: 'FC X', kalenteriId: null, alkoi: 1000, alkoi2: null,
      otteluAvain: '2026-09-28_1000', viimeisinId: 1,
    };
    const kirjoitetut = [];
    /* Tynkä vastaa MIHIN TAHANSA collection/doc-ketjuun: matala tynkä päätyi undefinediin,
       jonka catch nielaisi — testi näytti vihreältä vaikka kirjoitusta ei koskaan tapahtunut.
       Juuri sen kiinni ottaminen on alla olevan virhevartijan tehtävä. */
    const solmu = {
      collection: () => solmu,
      doc: () => solmu,
      get: () => Promise.resolve({ exists: false }),
      set: (d) => (kirjoitusOnnistuu
        ? (kirjoitetut.push(d), Promise.resolve())
        : Promise.reject(Object.assign(new Error('nope'), { code: 'permission-denied' }))),
    };
    const virheet = [];
    const kutsuttu = [];
    const api = aja(
      ['function luonnosEtuliite() {', 'function luonnosAvain() {',
        'function keskeneraisetLuonnokset() {', 'function tallennaLuonnos() {',
        'function lataaLuonnos(avain) {', 'function poistaLuonnos() {',
        'async function suostumusPeruttu() {', 'function naytaPeruttu() {',   // B9b-esitarkistus (ADAR b)
        'async function tallennaFirestoreen(opts) {', 'async function paataPuoliaika() {',
        'async function lopetaOttelu() {'],
      'return { tallenna: tallennaLuonnos, lataa: lataaLuonnos, avain: luonnosAvain,'
      + ' keskeneraiset: keskeneraisetLuonnokset, synkka: tallennaFirestoreen,'
      + ' vaihda: paataPuoliaika, lopeta: lopetaOttelu };',
      {
        S, K: { syotto: true }, PH, localStorage: ls, LUONNOS_ETULIITE: 'tm_ph_luonnos_',
        rastitListaksi: () => ['syotto'],
        asetaPohja: (pp) => { S.pelipaikka = pp; },
        q: () => ({ textContent: '', disabled: false, style: {} }),
        phT: (s) => s,
        _auth: { currentUser: null },
        _db: solmu,
        console: { error: (...x) => virheet.push(x.map(String).join(' ')), log: () => {} },
        firebase: { firestore: { FieldValue: { serverTimestamp: () => 'TS' } } },
        tarkkailuId: () => 'id1',
        tarkkailuPayload: () => ({ merkinnat: S.merkinnat, puoliaika: S.puoliaika }),
        asetaTallennustila: () => {},
        tyhjennaVahvistus: () => {}, piilotaKumoa: () => {}, suljeLehti: () => {},
        asettele: () => {}, piirraKentta: () => {}, piirra: () => {},
        paivitaVaihepainike: () => {}, naytaToast: (x) => kutsuttu.push(x),
        naytaVahvistus: (x) => kutsuttu.push('vahvistus:' + x),
        naytaLoppunakyma: () => kutsuttu.push('loppu'), vapautaNaytto: () => {},
        kelloSekunnit: () => 42, PYSTY: false, clearInterval: () => {},
      },
    );
    return { api, S, store, ls, kirjoitetut, kutsuttu, virheet };
  }

  it('puoliajan vaihto: luonnos SÄILYY ja sisältää 2. puoliajan tilan', async () => {
    const { api, S, store } = ymparisto(true);
    api.tallenna();
    await api.vaihda();
    await new Promise((r) => setTimeout(r, 0));          // synkka ei ole awaitattu — anna sen ajaa
    const avaimet = Object.keys(store);
    expect(avaimet.length, 'onnistunut välitallennus pyyhki luonnoksen').toBe(1);
    const d = JSON.parse(store[avaimet[0]]);
    expect(d.puoliaika, 'luonnokseen jäi 1. puoliaika').toBe(2);
    expect(d.alkoi2, '2. puoliajan alku puuttuu → kello alkaisi väärin').toBe(S.alkoi2);
    expect(d.otteluAvain).toBe('2026-09-28_1000');
  });

  it('EI VACUOUS: synkka todella ajettiin vaihdon yhteydessä', async () => {
    const { api, kirjoitetut, virheet } = ymparisto(true);
    api.tallenna();
    await api.vaihda();
    await new Promise((r) => setTimeout(r, 0));
    expect(kirjoitetut.length, 'vaihto ei yrittänyt synkata lainkaan').toBe(1);
    /* catch nielaisee kaiken — ilman tätä vartijaa rikkoutunut tynkä näyttäisi vihreältä. */
    expect(virheet, 'tallennus kaatui hiljaa').toEqual([]);
  });

  it('UUDELLEENLATAUS tauolla jatkaa 2. puoliaikaa samalla otteluAvaimella', async () => {
    const { api, S, store } = ymparisto(true);
    api.tallenna();
    await api.vaihda();
    await new Promise((r) => setTimeout(r, 0));
    const alkoi2 = S.alkoi2;

    /* Uudelleenlataus: tila nollautuu, vain localStorage jää. */
    const loytyneet = api.keskeneraiset();
    expect(loytyneet.length, 'keskeneräistä ei tarjottu jatkettavaksi').toBe(1);
    S.merkinnat = []; S.seq = 0; S.puoliaika = 1; S.alkoi2 = null; S.otteluAvain = 'VAARA';

    expect(api.lataa(loytyneet[0].avain)).toBe(true);
    expect(S.puoliaika, '2. puoliaika ei jatkunut').toBe(2);
    expect(S.alkoi2, '2. puoliajan kello alkoi alusta').toBe(alkoi2);
    expect(S.otteluAvain, 'uusi avain → puoliajat eri dokumentteihin').toBe('2026-09-28_1000');
    expect(S.merkinnat.length, '1. puoliajan kirjaukset hävisivät').toBe(1);
  });

  it('LOPETUS siivoaa luonnoksen', async () => {
    const { api, store } = ymparisto(true);
    api.tallenna();
    await api.lopeta();
    expect(Object.keys(store).length, 'päättyneen ottelun luonnos jäi roikkumaan').toBe(0);
  });

  it('EI VACUOUS: epäonnistunut lopetus jättää luonnoksen laitteelle', async () => {
    const { api, S, store, kutsuttu } = ymparisto(false);
    api.tallenna();
    await api.lopeta();
    expect(Object.keys(store).length, 'kirjaukset hävisivät kun verkko petti').toBe(1);
    expect(S.paattynyt, 'ottelu merkittiin päättyneeksi ilman tallennusta').not.toBe(true);
    expect(kutsuttu.join(' ')).toContain('vahvistus:');
  });
});

/* P0 · Uhkapisteiden mittakaava: lib palauttaa arvot VALMIIKSI uhkapisteinä. Sivun oma kertolasku
   antoi 100x liian suuria lukuja (Riisto +190,0, oikea +1,9). Kaikki uhka-arvon näyttö libin kautta. */
describe('P0 · uhka-arvot vain phMuotoileUhka-funktion kautta', () => {
  it('sivun koodissa ei ole omaa uhka-arvon skaalausta', () => {
    for (const kielletty of [/pisteet\s*\*\s*1000/, /pisteet\s*\*\s*100\b/, /uhka\s*\*\s*100\b/, /uhka\s*\*\s*10\b/, /pisteet\s*\*\s*10\b/]) {
      expect(SIVU_KOODI, 'kielletty kertolasku ' + kielletty).not.toMatch(kielletty);
    }
  });

  it('EI VACUOUS: vartija nappaisi vanhan muodon', () => {
    expect('num(Math.round(a.pisteet * 1000) / 10, true)').toMatch(/pisteet\s*\*\s*1000/);
    expect('num(Math.round(k.uhka * 100) / 10, true)').toMatch(/uhka\s*\*\s*100\b/);
  });

  it('sivulla ei ole omaa uhkapisteiden muotoilijaa (num poistettu)', () => {
    expect(SIVU_KOODI).not.toMatch(/function num\(/);
    expect(SIVU_KOODI).toContain('PH.phMuotoileUhka(');
  });

  it('kaikki viisi näyttökohtaa käyttävät uhkaTeksti-funktiota', () => {
    const tiedot = pura('function tiedot(');
    expect((tiedot.match(/uhkaTeksti\(a\.pisteet\)/g) || []).length, 'uhka/potentiaali + puolustus').toBe(2);
    expect(SIVU_KOODI).toContain('esc(uhkaTeksti(k.uhka))');
    /* Yhteenveto ja loppunäkymä jakavat saman renderöijän (tilastoPaaluvut), joten kohta on yksi. */
    expect((SIVU_KOODI.match(/uhkaTeksti\(L\.luotuUhka\.pisteet\)/g) || []).length, 'yksi yhteinen renderöijä').toBe(1);
    expect(pura('function naytaLoppunakyma() {')).toContain('piirraTilastot(');
    expect(pura('function piirraYhteenveto() {')).toContain('piirraTilastot(');
  });
});
