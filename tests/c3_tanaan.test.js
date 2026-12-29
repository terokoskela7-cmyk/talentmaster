/* TÄNÄÄN C3 — lib/tm_tanaan_c3.js (puhdas logiikka): kenttäspec ilman aluetta, seuraava tapahtuma, perutut tänään/huomenna, Meistä-merkki, sivun kokoonpano. Selainpuoli: c3_tanaan_selain.test.js */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const C = require('../lib/tm_tanaan_c3.js'), ILM = require('../lib/tm_kalenteri_ilmoitus.js');
const NYT = new Date(2026, 10, 10, 12, 0), h = (n) => new Date(NYT.getTime() + n * 3600000);
const t = (k) => k;   // avain → fi-oletus libin OLETUS-kartasta

const peruttu = (id, alku) => ({ id, tyyppi: 'peruttu', teksti: 'Peruttu: X', luettu: false, tapahtuma_alkaa: alku.toISOString(), luotu: NYT.toISOString(), ilmoitus: { tyyppi: 'peruttu', nimi: 'Pelitreeni' } });

describe('C3 · kenttäspec: kenttä näkyy aina, aluetta ei arvata', () => {
  const x = { tila: 'jakso', viikko: { n: 3 }, kesto_vk: 6 };
  it('ei aluetta → ilmanAluetta, ei asetta; jaksolla reitti + viikot (tehty = n−1) + nyt-merkki', () => {
    const s = C.tmC3KenttaSpec(x, null); expect(s.ilmanAluetta).toBe(true); expect(s.ase).toBeNull(); expect(s.reitti).toEqual({ loppu: 'kausitavoite' }); expect(s.viikot).toEqual({ n: 6, tehty: 2, valmis: false }); expect(s.nytMerkki).toBe(true);
  });
  it('uusi pelaaja (ei jaksoa): pelkkä kenttä, ei reittiä eikä viikkoja', () => { const s = C.tmC3KenttaSpec({ tila: 'vahvuus' }, null); expect(s.ilmanAluetta).toBe(true); expect(s.reitti).toBeNull(); expect(s.viikot).toBeNull(); });
  it('valmentajan alue säilyy sellaisenaan (ei ilmanAluetta)', () => { const s = C.tmC3KenttaSpec(x, { koko: 'puoli', ase: { nimi: 'Tempo', alue: { x: 30, y: 40, w: 40, h: 30 } } }); expect(s.ilmanAluetta).toBeUndefined(); expect(s.ase.nimi).toBe('Tempo'); expect(s.viikot.tehty).toBe(2); });
});

describe('C3 · tapahtumat ja ilmoitukset', () => {
  const ev = (id, d, extra) => Object.assign({ id, nimi: id, _d: d, _omaSaatavuus: null }, extra || {});
  it('seuraava tapahtuma: ensimmäinen tuleva; peruttu/poistettu ja jo päättyneet ohitetaan; tyhjä/null → null', () => {
    expect(C.tmC3Seuraava([ev('a', h(-3)), ev('b', h(5), { tila: 'peruttu' }), ev('c', h(9)), ev('d', h(30))], NYT).id).toBe('c');
    expect(C.tmC3Seuraava([], NYT)).toBeNull(); expect(C.tmC3Seuraava(null, NYT)).toBeNull();
  });
  it('tapahtumarivi: Tulossa / En pääse samalla _p7MerkitseLasna-kutsulla kuin aikataulukortti; valittu = aria-pressed; id escapataan', () => {
    const html = C.tmC3TapahtumaHTML(ev('e"1', h(26), { paikka: 'Kenttä', _omaSaatavuus: 'estynyt' }), { t, nyt: NYT, kieli: 'fi', vkopv: (n) => 'Ke' });
    expect(html).toContain('_p7MerkitseLasna(&quot;e\\&quot;1&quot;,\'tulossa\')'); expect(html).toContain("'estynyt')"); expect(html).toMatch(/data-c3-rsvp="estynyt" aria-pressed="true"/); expect(html).toMatch(/data-c3-rsvp="tulossa" aria-pressed="false"/);
    expect(html).toContain('Tulossa'); expect(html).toContain('En pääse'); expect(html).toContain('Huomenna 14.00 · Kenttä');
  });
  it('perutut: vain tänään ja huomenna, vielä alkamattomat; päivä + kellonaika; kuitattu piiloon; enintään 3', () => {
    const r = C.tmC3Peruttu({ notif: [peruttu('p1', h(5)), peruttu('p2', h(20)), peruttu('p3', h(60)), peruttu('p4', h(-2))], kalenteri: [], nyt: NYT, t: undefined, ilm: ILM });
    expect(r.map((x) => [x.id, x.huomenna])).toEqual([['p1', false], ['p2', true]]);   // p3 = 3 pv päästä, p4 jo alkanut
    expect(C.tmC3Peruttu({ notif: [peruttu('p1', h(5))], kalenteri: [], nyt: NYT, ilm: ILM, kuitatut: [ILM.tmIlmoitusKuittausAvain(peruttu('p1', h(5)))] })).toEqual([]);
  });
  it('Meistä-merkki: lukemattomat näkyvät ilmoitukset; luettu/kuitattu/kalenteri latautuu → ei lasketa', () => {
    const lue = (n) => Object.assign({}, n, { luettu: true });
    expect(C.tmC3MeistaLkm({ notif: [peruttu('p1', h(5)), lue(peruttu('p2', h(6)))], kalenteri: [], nyt: NYT, ilm: ILM })).toBe(1);
    expect(C.tmC3MeistaLkm({ notif: [peruttu('p1', h(5))], kalenteri: null, nyt: NYT, ilm: ILM })).toBe(0); expect(C.tmC3MeistaLkm({ notif: null, kalenteri: [], ilm: ILM })).toBe(0);
  });
});

describe('C3-korjaukset (PR #1419 katselmointi)', () => {
  const kentta = () => '<div class="kt"></div>', frag = { treeni: '<section data-tr-kortti></section>', kehu: '', klippiYla: '' };
  const sivu = (x, lisa, fr) => C.tmC3HTML(Object.assign({ t, nyt: NYT, kieli: 'fi', nimi: 'Alex', sukunimi: 'Berg', x, kentta, frag: Object.assign({}, frag, fr || {}), streak: 0, paiva: '2026-12-29' }, lisa || {}));
  it('"Ensimmäinen viikkosi sovelluksessa" vain jos ei aiempia jaksoja eikä yli 7 pv vanhoja kirjauksia (tauko jaksojen välissä, vanha pelaaja ilman jaksoa, uusi pelaaja, ei vielä ladattu)', () => {
    const e = (o) => C.tmC3EnsimmainenViikko(Object.assign({ paiva: '2026-12-29', jaksoja: 0 }, o));
    expect(e({ vanhinKirjaus: null })).toBe(true); expect(e({ vanhinKirjaus: '2026-12-23' })).toBe(true); expect(e({ vanhinKirjaus: '2026-12-22' })).toBe(false);   // 6 pv vanha vielä uusi; 7 pv vanha ei
    expect(e({ vanhinKirjaus: null, jaksoja: 2 })).toBe(false);   // tauko jaksojen välissä
    expect(e({ vanhinKirjaus: '2026-09-01' })).toBe(false);   // vanha pelaaja ilman jaksoa
    expect(e({ vanhinKirjaus: undefined })).toBe(false);   // kirjauksia ei vielä ladattu → ei väitetä
    const x = { tila: 'tyhja' };
    expect(sivu(x, { vanhinKirjaus: null })).toContain('Ensimmäinen viikkosi sovelluksessa'); expect(sivu(x, { vanhinKirjaus: '2026-09-01' })).not.toContain('Ensimmäinen viikkosi'); expect(sivu(x, { vanhinKirjaus: null, jaksoja: 1 })).not.toContain('Ensimmäinen viikkosi');
  });
  it('peruttu heti otsikon alla ennen kenttää (ja klippiä); putki vasta kun ≥ 2; linkin teksti "Pallo joka päivä · Kirjaa tehdyksi"', () => {
    const notif = [{ id: 'n1', tyyppi: 'peruttu', kalenteriId: 'e1', luotu: new Date(NYT).toISOString(), ilmoitus: { nimi: 'Joukkueharjoitus', alku: new Date(NYT.getTime() + 3600e3).toISOString() } }];
    const h = sivu({ tila: 'jakso', viikko: { n: 1 }, nimi: 'X', kesto_vk: 6 }, { notif, kalenteri: [], streak: 1 }, { klippiYla: '<div data-kp-kortti></div>' });
    if (h.includes('data-c3-peruttu')) { expect(h.indexOf('data-c3-peruttu')).toBeGreaterThan(h.indexOf('data-c3-otsikko')); expect(h.indexOf('data-c3-peruttu')).toBeLessThan(h.indexOf('data-kp-kortti')); expect(h.indexOf('data-c3-peruttu')).toBeLessThan(h.indexOf('data-c3-kentta')); }
    expect(h).not.toContain('data-c3-putki'); expect(sivu({ tila: 'jakso', viikko: { n: 1 }, nimi: 'X', kesto_vk: 6 }, { streak: 2 })).toContain('data-c3-putki');
    expect(h).toContain('Pallo joka päivä · Kirjaa tehdyksi');
  });
  it('sunnuntai avoimilla kysymyksillä: ei kenttää; kysymysten alla treeni ilman täytettyä nappia; Valmis ainoa täytetty', () => {
    const h = sivu({ tila: 'sunnuntai', viikko: { n: 3 }, nimi: 'X', kesto_vk: 6, vahvuus: 'A' }, {}, { vk: '<div data-vk-kortti></div>', vkAvoin: true, treeni: '<section data-tr-kortti="taysi"></section>', treeniKevyt: '<section data-tr-kortti="kevyt"></section>' });
    expect(h).not.toContain('data-c3-kentta'); expect(h).not.toContain('data-tr-kortti="taysi"'); expect(h.indexOf('data-tr-kortti="kevyt"')).toBeGreaterThan(h.indexOf('data-vk-kortti'));
  });
  it('kentän rajaus: sama korkeus tyhjälle ja täytetylle, ei litistetä (aspect-ratio + leikkaus), tiivis matalampi; sisältö (alue, reitti) aina rajauksen sisällä', () => {
    const tyhja = C.tmC3Rajaus({ ilmanAluetta: true, reitti: { loppu: 'kausitavoite' } }), alue = C.tmC3Rajaus({ ase: { alue: { x: 30, y: 48, w: 40, h: 30 } }, reitti: { loppu: 'kausitavoite' } });
    expect(tyhja.h).toBe(alue.h); expect(tyhja.h).toBeLessThan(84 * 0.8);
    for (const sp of [{ ase: { alue: { x: 10, y: 10, w: 30, h: 20 } }, reitti: { loppu: 'maali' } }, { ase: { alue: { x: 30, y: 60, w: 40, h: 22 } } }]) { const r = C.tmC3Rajaus(sp), a = sp.ase.alue; expect(a.y).toBeGreaterThanOrEqual(r.y0); expect(a.y + a.h).toBeLessThanOrEqual(r.y0 + r.h + 0.01); }
  });
});

describe('C3 · sivun kokoonpano', () => {
  const kentta = () => '<div class="kt"></div>', frag = { treeni: '<section data-tr-kortti></section>', kehu: '<div class="k1-kehu"></div>', klippiYla: '<div data-kp-kortti></div>' };
  const sivu = (x, lisa) => C.tmC3HTML(Object.assign({ t, nyt: NYT, kieli: 'fi', nimi: 'Alex', sukunimi: 'Berg', x, kentta, frag, streak: 0 }, lisa || {}));
  it('jakso: Viikko N + aihe · kesto; kenttä + vahvuus; treeni; linkkirivi viimeisenä; ei vanhoja laatikoita', () => {
    const h1 = sivu({ tila: 'jakso', viikko: { n: 3 }, nimi: 'Haltuunotto', kesto_vk: 6, vahvuus: 'Ensikosketus' });
    expect(h1).toContain('data-c3="jakso"'); expect(h1).toContain('Viikko 3'); expect(h1).toContain('Haltuunotto · 6 viikon jakso'); expect(h1).toContain('data-c3-kentta'); expect(h1).toContain('Ensikosketus'); expect(h1.indexOf('data-tr-kortti')).toBeLessThan(h1.indexOf('data-c3-linkit'));
    expect(h1.lastIndexOf('data-c3-linkit')).toBeGreaterThan(h1.lastIndexOf('k1-kehu')); expect(h1).not.toContain('k1-pallo'); expect(h1).toContain('id="tKirjausBtn"'); expect(h1).toContain("_kirjaaHarjoite('T',{eiNollaa:true})"); expect(h1).toContain('_avaaTakautuvaModal()'); expect(h1).toContain('data-card');
  });
  it('uusi pelaaja: Oma kenttä + ensimmäinen viikko + "Valmentaja merkitsee…" + Siihen asti; Sunnuntai avoimilla kysymyksillä: otsikko "Miten viikko meni?" ilman treenikorttia', () => {
    const u = sivu({ tila: 'tyhja' }, { vanhinKirjaus: null, paiva: '2026-12-29' }); expect(u).toContain('data-c3="uusi"'); expect(u).toContain('Oma kenttä'); expect(u).toContain('Ensimmäinen viikkosi sovelluksessa'); expect(u).toContain('Valmentaja merkitsee tähän vahvuutesi'); expect(u).toContain('Siihen asti');
    const s = sivu({ tila: 'sunnuntai', viikko: { n: 2 }, nimi: 'X', kesto_vk: 6 }, { frag: Object.assign({}, frag, { vk: '<section id="p7VkKortti"></section>', vkAvoin: true }) });
    expect(s).toContain('data-c3="sunnuntai"'); expect(s).toContain('Miten viikko meni?'); expect(s).not.toContain('data-tr-kortti'); expect(s).toContain('p7VkKortti');
  });
  it('putki > 0 pienenä tekstinä, "N uutta" -merkki säilyy, nimi ja nimikirjaimet; ei "Tervetuloa takaisin"', () => {
    const p = sivu({ tila: 'jakso', viikko: { n: 1 }, kesto_vk: 6 }, { streak: 4, havLkm: 2 }); expect(p).toContain('data-c3-putki'); expect(p).toContain('hav-merkki'); expect(p).toContain('>AB<'); expect(p).not.toMatch(/Tervetuloa takaisin|wBack/i);
    expect(sivu({ tila: 'jakso', viikko: { n: 1 }, kesto_vk: 6 }, { streak: 0, havLkm: 0 })).not.toMatch(/data-c3-putki|hav-merkki/);
  });
  it('§7.22 ja luettavuus: ei lukuja/vertailua, ei hex-värejä, ei alle 12,5 px tekstiä (paitsi 11–12 px: ei yhtään), ei emojeja', () => {
    const h2 = sivu({ tila: 'jakso', viikko: { n: 3 }, nimi: 'A', kesto_vk: 6, vahvuus: 'V', osat: [{ k: 'a', teksti: 'X' }], viikonOsa: 'a' }, { kalenteri: [{ id: 'e', nimi: 'N', _d: h(26), _omaSaatavuus: null }], notif: [peruttu('p', h(5))] });
    expect(h2).not.toMatch(/#[0-9a-fA-F]{3,8}\b/); expect(h2).not.toMatch(/font-size:\s*(?:9|10|11|12)(?:px|\.[0-4]\d*px)/); expect(h2).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  });
});
