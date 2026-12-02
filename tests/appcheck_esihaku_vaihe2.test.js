/* A2 · reCAPTCHA-järjestys kaksivaiheisella Pelaaja-sivulla (lib/tm_appcheck.js, modulaarinen polku tmAppCheckAktivoiMod).
   Ennen: esihaku (spekulatiivinen reCAPTCHA ~354 kt) alkoi heti initializeApp:n jälkeen → kilpaili vaiheen 2 (54 kirjastoa, 442 kt gz) kanssa samasta kaistasta.
   Nyt: aktivointi (§38: initializeAppCheck ennen Auth/Firestore/Functions) tehdään heti kuten ennen, mutta ESIHAKU ajastetaan vaiheen 2 valmistumisen jälkeen (window.tmVaihe2Lataa).
   ENFORCE-turva: oikea tarve (SDK:n provider.getToken) käynnistää reCAPTCHAn heti riippumatta esihausta; kääre ei keksi tokenia; aikakatko 10 s. Ei-kaksivaiheiset sivut: esihaku heti kuten ennen. */
import { describe, it, expect } from 'vitest';
import vm from 'vm';
import fs from 'fs';
const KOODI = fs.readFileSync('lib/tm_appcheck.js', 'utf8');

function ajaa({ vaihe2, valimuistissa } = {}) {   // vaihe2: undefined (ei kaksivaiheinen) | { valmis: bool, lupaus: Promise }
  const loki = [], ajastimet = [];
  class Provider {
    constructor(k) { this.k = k; }
    initialize(app) { loki.push('initialize'); }
    async getToken() { loki.push('provider.getToken'); return { token: 'UUSI', expireTimeMillis: 1 }; }
  }
  const sdk = {
    ReCaptchaEnterpriseProvider: Provider,
    initializeAppCheck(app, o) { loki.push('initializeAppCheck:autorefresh=' + o.isTokenAutoRefreshEnabled); o.provider.initialize(app); return { provider: o.provider }; },
    setTokenAutoRefreshEnabled(ac, v) { loki.push('autorefresh=' + v); },   // SDK:n refresher käynnistyy tästä (tai initializeAppCheck:n lipusta) → provider.getToken   // SDK:n _activate kutsuu provider.initialize():a
    async getToken(ac) { loki.push('sdk.getToken'); if (valimuistissa) return { token: 'VALIMUISTI' }; return ac.provider.getToken(); },
  };
  const win = { console: { log() {}, warn() {} }, Promise, self: {}, location: { hostname: 'tm.example' }, localStorage: { getItem: () => null }, setTimeout: (f, ms) => { ajastimet.push({ f, ms }); return ajastimet.length; } };
  win.window = win; win.setTimeout = win.setTimeout;
  if (vaihe2) { win.tmVaihe2Lataa = () => vaihe2.lupaus; win.tmVaihe2Valmis = () => !!vaihe2.valmis; }
  vm.runInContext(KOODI, vm.createContext(win));
  return { win, sdk, loki, ajastimet };
}
const odota = () => new Promise((r) => setTimeout(r, 5));
const ohjattava = () => { let ok, ei; const lupaus = new Promise((a, b) => { ok = a; ei = b; }); return { lupaus, ok, ei, valmis: false }; };

describe('A2 · esihaun ajastus (modulaarinen polku)', () => {
  it('ei kaksivaiheinen sivu (ei tmVaihe2Lataa) → esihaku HETI kuten ennen (initialize → provider.getToken)', async () => {
    const a = ajaa(); expect(a.win.tmAppCheckAktivoiMod(a.sdk, { name: 'tm-pelaaja' })).toBe(true); await odota();
    expect(a.loki).toEqual(['initializeAppCheck:autorefresh=true', 'sdk.getToken', 'initialize', 'provider.getToken']); expect(a.win.tmAppCheckTila().esihaku).toBe('heti');
  });
  it('kaksivaiheinen: aktivointi HETI (§38), esihaku odottaa → vaiheen 2 jälkeen initialize + provider.getToken kerran', async () => {
    const v2 = ohjattava(), a = ajaa({ vaihe2: v2 }); a.win.tmAppCheckAktivoiMod(a.sdk, { name: 'tm-pelaaja' }); await odota();
    expect(a.loki, 'vain aktivointi, ei reCAPTCHAa vaiheen 2 aikana').toEqual(['initializeAppCheck:autorefresh=false']);   // MITATTU juurisyy: SDK:n refresher (autorefresh=true initissä) latasi reCAPTCHAn heti → nyt pois päältä vaiheen 2 ajaksi; laiska kääre nielee SDK:n initialize-kutsun → reCAPTCHA ei lataudu
    expect(a.win.tmAppCheckTila()).toMatchObject({ aktivoitu: true, recaptcha: 'odottaa', esihaku: 'odottaa_vaihe2' });
    v2.valmis = true; v2.ok(); await odota();
    expect(a.loki.filter((x) => x === 'provider.getToken').length).toBe(1); expect(a.loki.indexOf('initializeAppCheck:autorefresh=false')).toBe(0); expect(a.loki).toContain('autorefresh=true'); expect(a.loki.indexOf('initializeAppCheck:autorefresh=false')).toBeLessThan(a.loki.indexOf('sdk.getToken'));
    expect(a.win.tmAppCheckTila()).toMatchObject({ recaptcha: 'ladataan', esihaku: 'vaihe2_jalkeen' });
  });
  it('ENFORCE: oikea tarve KESKEN vaiheen 2 (SDK kutsuu provider.getToken) käynnistää reCAPTCHAn heti; esihaku jälkeenpäin ei alusta uudelleen', async () => {
    const v2 = ohjattava(), a = ajaa({ vaihe2: v2 }); let ac;
    const alku = a.sdk.initializeAppCheck; a.sdk.initializeAppCheck = (app, o) => (ac = alku(app, o));
    a.win.tmAppCheckAktivoiMod(a.sdk, { name: 'tm-pelaaja' }); await odota();
    expect(a.loki).toEqual(['initializeAppCheck:autorefresh=false']);
    await ac.provider.getToken();   // SDK:n oma tarve (esim. Firestore-pyyntö) ennen vaiheen 2 valmistumista
    expect(a.loki.slice(1)).toEqual(['initialize', 'provider.getToken']);   // tarve käynnistää reCAPTCHAn heti, autorefreshista riippumatta
    v2.valmis = true; v2.ok(); await odota();
    expect(a.loki.filter((x) => x === 'initialize').length, 'oikea initialize kerran (laiska kääre)').toBe(1);
  });
  it('vaihe 2 epäonnistuu → esihaku käynnistyy silti (vaihe2_virhe); aikakatko 10 s käynnistää myös', async () => {
    const v2 = ohjattava(), a = ajaa({ vaihe2: v2 }); a.win.tmAppCheckAktivoiMod(a.sdk, { name: 'tm-pelaaja' }); v2.ei(new Error('x')); await odota(); expect(a.loki).toContain('autorefresh=true');
    expect(a.win.tmAppCheckTila().esihaku).toBe('vaihe2_virhe'); expect(a.loki).toContain('provider.getToken');
    const b = ajaa({ vaihe2: ohjattava() }); b.win.tmAppCheckAktivoiMod(b.sdk, { name: 'tm-pelaaja' });
    const k = b.ajastimet.find((t) => t.ms === 10000); expect(k).toBeTruthy(); k.f(); await odota(); expect(b.win.tmAppCheckTila().esihaku).toBe('aikakatko');
  });
  it('sdk ilman setTokenAutoRefreshEnabled-funktiota → ennallaan (autorefresh=true heti, esihaku vaiheen 2 jälkeen)', async () => {
    const v2 = ohjattava(), a = ajaa({ vaihe2: v2 }); delete a.sdk.setTokenAutoRefreshEnabled; a.win.tmAppCheckAktivoiMod(a.sdk, { name: 'tm-pelaaja' }); await odota();
    expect(a.loki).toEqual(['initializeAppCheck:autorefresh=true']);
  });
  it('vaihe 2 jo valmis ennen aktivointia → esihaku heti', async () => {
    const a = ajaa({ vaihe2: { valmis: true, lupaus: Promise.resolve() } }); a.win.tmAppCheckAktivoiMod(a.sdk, { name: 'tm-pelaaja' }); await odota();
    expect(a.win.tmAppCheckTila().esihaku).toBe('vaihe2_valmis');
  });
});
