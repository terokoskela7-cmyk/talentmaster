/* Master M2m · Storage laiskana: SDK:n latausvirhe (code 'tm/storage-lataus', lib/tm_firestore_kaare.js tmStorageKaare) EI saa jäädä hiljaiseksi.
   - tm_aani.lataa: toimintaohje-toast (fi-avain; sv odottaa erässä 110) + hylkäys jatkuu kutsujalle (ei tallenneta Firestoreen ilman ääntä)
   - tm_reflektio.poista: merkintä EI poistu jos äänen poisto Storagesta epäonnistuu latausvirheeseen (GDPR: ääntä ei jätetä orvoksi), toast = sama toimintaohje
   - tavallinen "tiedosto puuttuu" -virhe poistossa nielaistaan ennallaan (merkintä poistuu). Node-vm, ei selainta. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';
const JUURI = join(dirname(fileURLToPath(import.meta.url)), '..');
const TEKSTI = 'Äänen käsittely ei latautunut — tarkista verkkoyhteys ja yritä uudelleen';
const latausVirhe = () => Object.assign(new Error('TM_FIRESTORE_KAARE: Storage-SDK:n lataus epäonnistui (offline)'), { code: 'tm/storage-lataus' });

function ymparisto(storageVirhe) {
  const toastit = [], lokit = [];
  class MR { constructor() { this.state = 'inactive'; } static isTypeSupported() { return true; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; if (this.ondataavailable) this.ondataavailable({ data: new Blob(['aa']) }); this.onstop(); } }
  const w = { console, Blob, URL, setInterval, clearInterval, setTimeout, MediaRecorder: MR, navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } },
    document: { getElementById: () => null, createElement: () => ({ style: {} }) }, confirm: () => true };
  w.window = w; w.global = w; w.globalThis = w;
  w.firebase = { storage: () => ({ ref: (p) => ({
    put: async () => { if (storageVirhe === 'put') throw latausVirhe(); return {}; }, getDownloadURL: async () => 'https://x/' + p,
    delete: async () => { if (storageVirhe) throw (storageVirhe === 'puuttuu' ? Object.assign(new Error('not-found'), { code: 'storage/object-not-found' }) : latausVirhe()); } }) }) };
  vm.createContext(w);
  for (const f of ['lib/tm_aani.js', 'lib/tm_reflektio.js']) vm.runInContext(readFileSync(join(JUURI, f), 'utf8'), w, { filename: f });
  return { w, toastit, lokit };
}

describe('Master M2m · Storage-latausvirhe näkyy (ei hiljaista virhettä)', () => {
  it('tm_aani.lataa: latausvirhe → toimintaohje-toast ja hylkäys jatkuu kutsujalle', async () => {
    const { w, toastit } = ymparisto('put');
    w.tmAani.mount({ t: (s) => s, toast: (m, t) => toastit.push([m, t]) });
    const n = w.tmAani.luo({}); await n.toggle(); await n.toggle();   // nauhoita + lopeta → blob
    expect(n.onNauhoite()).toBe(true);
    await expect(n.lataa('seurat/x/reflektiot', 'a')).rejects.toMatchObject({ code: 'tm/storage-lataus' });
    expect(toastit).toEqual([[TEKSTI, 'error']]);
  });
  it('tm_aani.lataa: onnistunut tallennus → ei virhetoastia', async () => {
    const { w, toastit } = ymparisto(null);
    w.tmAani.mount({ t: (s) => s, toast: (m, t) => toastit.push([m, t]) });
    const n = w.tmAani.luo({}); await n.toggle(); await n.toggle();
    expect((await n.lataa('seurat/x/reflektiot', 'a')).url).toBe('https://x/seurat/x/reflektiot/a.webm');
    expect(toastit).toEqual([]);
  });
  const poista = async (storageVirhe) => {
    const { w, toastit } = ymparisto(storageVirhe), poistettu = [];
    const ref = { get: async () => ({ exists: true, data: () => ({ audio_path: 'seurat/s/kayttajat/u1/reflektiot/r1.webm' }) }), delete: async () => { poistettu.push('doc'); } };
    const db = { collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ({ collection: () => ({ doc: () => ref }) }) }) }) }) };
    w.tmReflektio.mount({ db, auth: { currentUser: { uid: 'u1', getIdToken: async () => 't' } }, seuraId: 's', t: (s) => s, toast: (m, t) => toastit.push([m, t]), onMuutos() {} });
    await w.tmReflektio.poista('r1');
    return { poistettu, toastit };
  };
  it('tm_reflektio.poista: Storage-latausvirhe → merkintä EI poistu (ei orpoa ääntä), toast = toimintaohje', async () => {
    const r = await poista('lataus');
    expect(r.poistettu).toEqual([]); expect(r.toastit).toEqual([[TEKSTI, 'error']]);
  });
  it('tm_reflektio.poista: tiedosto puuttuu jo → merkintä poistuu ennallaan', async () => {
    const r = await poista('puuttuu');
    expect(r.poistettu).toEqual(['doc']); expect(r.toastit.map((t) => t[1])).toEqual(['ok']);
  });
  it('sv odottaa: fi-avain erässä 110 (sv tyhjä, PM kirjoittaa); ei sv-tekstiä koodissa', () => {
    const era = JSON.parse(readFileSync(join(JUURI, 'docs/i18n/sv_kaannoserae_110_gemini.json'), 'utf8')), rivit = Object.values(era.osiot).flatMap((o) => Object.entries(o.rivit));
    expect(rivit.map(([k, v]) => [k, v.fi, v.sv])).toEqual([[TEKSTI, TEKSTI, '']]);
  });
});
