/* Pelaaja · KALENTERI-PR (docs/VAIHE0_PELAAJA_B_PROTOTYYPPI.md §6.14): kalenteri-, kertymä- ja ilmoitusvastaus vaihtaa VAIN säiliön sisällön (#p7Ilm / #p7Kert / #p7Aik), ei koko draw():ta (K1c/3-periaate).
   Vartioi: (1) draw() ei kutsuta kun säiliöt ovat DOMissa (kalenteri, kertymä, ilmoitukset, kaikki kolme peräkkäin = 0 piirtoa; ennen jopa 5), (2) säiliöiden sisältö = täyden piirron sisältö,
   (3) varapolku: säiliö puuttuu / näkymä vaihtunut → täsmälleen yksi koko draw(), (4) virhepolku (hylätty callable → tyhjä lista / muistista) ennallaan ja päivittää säiliön, (5) ilmoitukset vasta kalenterin kanssa
   (ei vilahdusta; kalenteri ei käynnissä → kuten ennen), (6) tuplapiirto poissa (_kaynnistaAppUI ei piirrä lataajien perään), (7) K1c: kuittaus poistaa rivin paikallaan. Vm-hiekkalaatikko, ei verkkoa. */
import { describe, it, expect } from 'vitest';
import vm from 'vm';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(JUURI, 'TalentMaster_Pelaaja_v7.html'), 'utf8');
const odota = (ms = 2) => new Promise((r) => setTimeout(r, ms));
function funktio(nimi) {
  const m = new RegExp('^(?:async )?function ' + nimi + '\\(', 'm').exec(SRC); if (!m) throw new Error('funktiota ei löydy: ' + nimi);
  const rivit = SRC.slice(m.index).split('\n'), eka = rivit[0];
  if ((eka.match(/\{/g) || []).length === (eka.match(/\}/g) || []).length && /\}\s*(\/\/.*|\/\*.*\*\/)?\s*$/.test(eka)) return eka;
  const ulos = [eka]; for (let i = 1; i < rivit.length; i++) { ulos.push(rivit[i]); if (rivit[i] === '}') break; } return ulos.join('\n');
}
const NIMET = ['_ennakkoId', '_ennakkoOta', '_hakuKalenteri', '_hakuKertyma', '_kertymaKutsu', '_hakuNotif', '_p7LataaKalenteri', '_p7LataaNotif', '_p7KertymaHTML', '_p7AikatauluHTML', '_p7AikSisalto', '_p7NotifHTML', '_p7NotifSisalto', '_p7SailioPaivita', '_p7Kuitatut', '_p7KuittausTunniste'];
const KOODI = 'var _ennakko = { id: null, p: Object.create(null) };\n' + NIMET.map(funktio).join('\n');

/** opts: sailiot (false = ei DOM-säiliöitä), kalenteri (callable-vastaus / 'hylkaa'), notif (docit). */
function luo(opts = {}) {
  const els = {}, ctr = { draw: 0 }; const sailiot = opts.sailiot !== false;
  if (sailiot) ['p7Ilm', 'p7Kert', 'p7Aik'].forEach((id) => { els[id] = { innerHTML: '' }; });
  const kal = opts.kalenteri === undefined ? { tapahtumat: [{ id: 'e1', paattyy: 'tulossa' }] } : opts.kalenteri;
  const ctx = { console: { warn() {}, log() {}, error() {} }, Promise, setTimeout, Object, Date, Array, JSON, _isDemoUser: false, _ladattu: {}, _tab: 'tanaan', _sc: 'main', T: (k) => k, t: (k) => k, _thEsc: (s) => s, _p7K1T: (x) => x, localStorage: {},
    draw() { ctr.draw++; }, _p7AikatauluKortti: (ev) => '<k>' + ev.id + '</k>', _p7Vkopv: () => '', _p7DemoNotif: () => [], _p7DemoKalenteri: () => [], _pelaaja: { id: 'p1', seuraId: 's1' }, window: null };
  ctx.window = ctx; ctx._db = {}; ctx._auth = { currentUser: {} };
  ctx._fbApp = { functions: () => ({ httpsCallable: (n) => () => (n === 'haePelaajanKalenteri' ? (kal === 'hylkaa' ? Promise.reject(new Error('cf')) : Promise.resolve({ data: kal })) : Promise.resolve({ data: { k: 1 } })) }) };
  ctx.document = { getElementById: (id) => els[id] || null, head: { appendChild() {} }, createElement: () => ({}) };
  ctx.TM_KALENTERI_ILM = { tmKalenteriTalleta() {}, tmKalenteriKoosta: (d) => d.tapahtumat || [], tmKalenteriMuistista: () => (opts.muisti || null), tmIlmoitusKuitatut: () => [],
    tmIlmoitusRivi: (n, kalenteri) => ({ nakyvissa: !kalenteri || kalenteri.some((e) => e.id === n.tapahtuma), runko: n.id, paiva: null }) };
  ctx.TM_ILMOITUS_LISTA = { tmIlmoitusRyhmat: (a) => a.map((x) => ({ x })), tmIlmoitusRiviHTML: (x) => '<i>' + x.n.id + '</i>', tmIlmoitusRyhmaHTML: () => '', tmIlmoitusKaikkiNakyy: () => false, tmIlmoitusKuittaaKaikkiHTML: () => '' };
  ctx.TM_HARJOITUSKERTYMA = { tmKertymaLueCallable: (fn, a) => Promise.resolve(fn(a)).then((v) => (v && v.data) || null).catch(() => null) };
  ctx.TM_HARJOITUSKERTYMA_NAKYMA = { tmKertymaCSS: () => '', tmKertymaKevytHTML: (k) => '<kert>' + JSON.stringify(k) + '</kert>' };
  vm.createContext(ctx); vm.runInContext(KOODI, ctx);
  ctx._hakuNotif = () => Promise.resolve({ forEach: (f) => (opts.notif || []).forEach((d) => f({ id: d.id, data: () => d })) });   // KOODI määrittelee oman → korvataan sen jälkeen
  return { ctx, els, ctr, aja: (s) => vm.runInContext(s, ctx) };
}
/** Kuten _kaynnistaAppUI nollaa latchit + käynnistää lataajat (ilman piirtoa lataajien perään). */
function kaynnista(t) { t.aja("_ladattu.kalenteri = false; window._p7Kalenteri = null; _ladattu.kertyma = false; window._p7Kertyma = undefined; _ladattu.notif = false; window._p7Notif = null; _p7LataaKalenteri(); _p7LataaNotif();"); }
const sisalto = (t) => ({ ilm: t.els.p7Ilm.innerHTML, kert: t.els.p7Kert.innerHTML, aik: t.els.p7Aik.innerHTML });

describe('kalenteri-PR · säiliöpäivitys (ei koko draw():ta)', () => {
  it('kalenterivastaus + ilmoitus + kertymä: 0 koko piirtoa kun säiliöt ovat DOMissa (ennen: jopa 5)', async () => {
    const t = luo({ notif: [{ id: 'n1', tapahtuma: 'e1' }] });
    t.aja("window._p7Kertyma = undefined;"); kaynnista(t); t.aja('_p7KertymaHTML()'); await odota(20);
    expect(t.ctr.draw).toBe(0);
    const s = sisalto(t);
    expect(s.aik).toContain('<k>e1</k>'); expect(s.ilm).toContain('<i>n1</i>'); expect(s.kert).toContain('<kert>');
  });
  it('säiliöiden sisältö = sama kuin täyden piirron sisältö (ja säiliöt ovat täyden piirron osia)', async () => {
    const t = luo({ notif: [{ id: 'n1', tapahtuma: 'e1' }] }); kaynnista(t); await odota(20); t.aja('_p7KertymaHTML()'); await odota(20);
    const s = sisalto(t), tayti = t.aja('_p7NotifHTML() + _p7AikatauluHTML()');
    expect(tayti).toBe('<div id="p7Ilm">' + s.ilm + '</div><div id="p7Kert">' + s.kert + '</div><div id="p7Aik">' + s.aik + '</div>');
  });
  it('ilmoitukset vasta kalenterin kanssa: kalenteri latautuu → ilmoitusosio tyhjä (ei vilahdusta), valmistuttua rivit näkyvät', async () => {
    const t = luo({ notif: [{ id: 'n1', tapahtuma: 'e1' }] });
    t.aja("_ladattu.kalenteri = true; window._p7Kalenteri = null; window._p7Notif = [{ id: 'n1', tapahtuma: 'e1' }]; _ladattu.notif = true;");
    expect(t.aja('_p7NotifSisalto()')).toBe('');
    t.aja("window._p7Kalenteri = [{ id: 'e1' }];"); expect(t.aja('_p7NotifSisalto()')).toContain('<i>n1</i>');
  });
  it('päättynyt tapahtuma: muistutus ei vilahda (kalenterin saavuttua rivi piilotetaan, aiemmin ei näytetty)', async () => {
    const t = luo({ kalenteri: { tapahtumat: [] }, notif: [{ id: 'n1', tapahtuma: 'vanha' }] }); kaynnista(t); await odota(20);
    expect(t.els.p7Ilm.innerHTML).toBe(''); expect(t.ctr.draw).toBe(0);
  });
  it('kalenteria ei käynnistetty (ei latchia, ei valmis) → ilmoitukset kuten ennen (ei piiloteta)', () => {
    const t = luo(); t.aja("_ladattu.kalenteri = false; window._p7Kalenteri = null; window._p7Notif = [{ id: 'n1', tapahtuma: 'e1' }]; _ladattu.notif = true; _pelaaja = null;");
    expect(t.aja('_p7NotifSisalto()')).not.toBe('');   // rivi piilotetaan vain tmIlmoitusRivin säännöllä, ei latauksen ajaksi
  });
  it('varapolku: säiliöt puuttuvat (näkymä vaihtunut) → täsmälleen yksi koko draw() per vastaus', async () => {
    const t = luo({ sailiot: false }); kaynnista(t); await odota(20);
    expect(t.ctr.draw).toBe(2);   // kalenteri 1 + ilmoitukset 1 (ennen: 2 + 2)
  });
  it('virhepolku: hylätty callable → tyhjä lista (ei muistia) päivittää säiliön, ei draw():ta; muistista → viimeksi saatu', async () => {
    let t = luo({ kalenteri: 'hylkaa' }); kaynnista(t); await odota(20);
    expect(t.aja('window._p7Kalenteri')).toEqual([]); expect(t.els.p7Aik.innerHTML).toContain('vanhempi.ei_tapahtumia'); expect(t.ctr.draw).toBe(0);
    t = luo({ kalenteri: 'hylkaa', muisti: { tapahtumat: [{ id: 'm1' }] } }); kaynnista(t); await odota(20);
    expect(t.els.p7Aik.innerHTML).toContain('<k>m1</k>');
  });
  it('ennen vastausta paikanpitäjä "ladataan_aikataulua" säilyy säiliössä', () => {
    const t = luo(); t.aja("_ladattu.kalenteri = true; window._p7Kalenteri = null;");
    expect(t.aja('_p7AikSisalto()')).toContain('ladataan_aikataulua');
  });
});

describe('kalenteri-PR · lähdekoodin rakenne', () => {
  const rakenne = (n) => funktio(n);
  it('lataajat eivät kutsu draw():ta suoraan (vain _p7SailioPaivita-varapolku)', () => {
    ['_p7LataaKalenteri', '_p7LataaNotif', '_p7KertymaHTML'].forEach((n) => { expect(rakenne(n)).not.toMatch(/\bdraw\(\)/); expect(rakenne(n)).toContain('_p7SailioPaivita'); });
    expect(rakenne('_p7SailioPaivita').match(/draw\(\)/g).length).toBe(2);   // C3: yksi koodikutsu + yksi kommentissa
  });
  it('tuplapiirto poistunut: _kaynnistaAppUI ei piirrä kalenteri-/ilmoituslataajien perään', () => {
    const k = rakenne('_kaynnistaAppUI');
    expect(k).not.toMatch(/_p7LataaKalenteri\(\)\)\.then/); expect(k).not.toMatch(/_p7LataaNotif\(\)\)\.then/);
    expect(k).toMatch(/_p7LataaKalenteri\(\)/); expect(k).toMatch(/_p7LataaNotif\(\)/);
  });
  it('rA1 ja rA1Kentta sisältävät säiliölliset osiot samassa järjestyksessä (ilmoitukset, kertymä+aikataulu)', () => {
    [rakenne('rA1'), rakenne('rA1Kentta')].forEach(() => {});
    const osat = SRC.match(/\$\{\(typeof _p7NotifHTML === 'function'\) \? _p7NotifHTML\(\) : ''\}\s*\n\s*<!--[^\n]*-->\s*\n\s*\$\{\(typeof _p7AikatauluHTML|\$\{\(typeof _p7NotifHTML === 'function'\) \? _p7NotifHTML\(\) : ''\}\s*\n\s*\$\{\(typeof _p7AikatauluHTML/g) || [];
    expect(osat.length).toBe(1);   // C3: vain rA1 (rA1Kentta: ilmoitukset + aikataulu siirtyivät Meistä-sivulle, kertymä Minään — _p7C3Meista/_p7C3Mina)
    expect(funktio('_p7C3Meista')).toMatch(/_p7NotifHTML\(\) \+ '<div id="p7Aik">'/); expect(funktio('_p7C3Mina')).toContain('id="p7Kert"');
  });
  it('K1c/3: kuittaus poistaa rivin paikallaan (tmIlmoitusPoistaPaikallaan) eikä riko säiliörakennetta', () => {
    expect(funktio('_p7NotifKuittaaIdt')).toContain('tmIlmoitusPoistaPaikallaan');
    expect(funktio('_p7NotifSisalto')).toContain('data-ilm-osio');
  });
});
