/* Suostumuslomake: tietosuojatiedot (brief SUOSTUMUS_SELOSTE 25.12.2026). A) sijaintiteksti 3 kielellä (sv = PM:n palautus briiffissä, merkki merkiltä) · B) rekisterinpitäjä · C) tietosuoja.html = PM:n markdown muuttamatta (fi + sv), ei skriptejä/evästeitä/Firebasea ·
   D) selosteversio: vahvistaSuostumus tallentaa vain suostumus.versio '2026-v1' (ei selosteversiota) → ehdotus PR:ssä, ei toteutettu. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { createHash } from 'crypto';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const lue = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const L = require('../lib/tm_lang.js').TM_LANG;
require('../lib/tm_lang_sv.js'); require('../lib/tm_lang_en.js');
const R = require('../scripts/rakenna_tietosuoja.cjs');
const FI = 'Pelaajan kehitystiedot tallennetaan EU:ssa (Google Cloud). Kirjautumistietoja, kuten sähköpostiosoitetta ja IP-osoitetta, käsitellään Yhdysvalloissa (Google Firebase Authentication). Tekoälyavustaja toimii EU:ssa (AWS). Sähköposti-ilmoitukset lähetetään SendGrid-palvelun kautta, jolloin vastaanottajan sähköpostiosoite käsitellään Yhdysvalloissa. Siirrot perustuvat EU:n vakiosopimuslausekkeisiin tai EU:n ja Yhdysvaltojen tietosuojakehykseen.';
const SV = 'Uppgifterna om spelarens utveckling lagras inom EU (Google Cloud). Inloggningsuppgifter, såsom e-postadress och IP-adress, behandlas i USA (Google Firebase Authentication). AI-assistenten körs inom EU (AWS). E-postaviseringar skickas via tjänsten SendGrid, varvid mottagarens e-postadress behandlas i USA. Överföringarna grundar sig på EU:s standardavtalsklausuler eller dataskyddsramen mellan EU och USA.';
const EN = "The player's development data is stored in the EU (Google Cloud). Sign-in data, such as email address and IP address, is processed in the United States (Google Firebase Authentication). The AI assistant runs in the EU (AWS). Email notifications are sent through the SendGrid service, in which case the recipient's email address is processed in the United States. Transfers are based on the EU Standard Contractual Clauses or the EU–US Data Privacy Framework.";

describe('A+B: suostumus.rek_ts_* tekstit', () => {
  it('sijaintiteksti fi/sv/en täsmälleen briiffin mukaan', () => { expect(L.fi.suostumus.rek_ts_sijainti_teksti).toBe(FI); expect(L.sv.suostumus.rek_ts_sijainti_teksti).toBe(SV); expect(L.en.suostumus.rek_ts_sijainti_teksti).toBe(EN); });
  it('HTML:n varateksti = fi-teksti (ei europe-west1:ä, ei Tero Koskelaa rekisterinpitäjänä)', () => {
    const h = lue('TalentMaster_Rekisterointi_Suostumus.html'); expect(h).toContain(FI);
    const ikkuna = h.slice(h.indexOf('id="pmodal"'), h.indexOf('</div>\n  </div>', h.indexOf('id="pmodal"')));
    expect(ikkuna).not.toContain('europe-west1'); expect(ikkuna).not.toContain('Tero Koskela');
  });
  it('rekisterinpitäjä TalentMasterID Oy + Y-tunnus (sv FO-nummer, en Business ID)', () => {
    expect(L.fi.suostumus.rek_ts_rekisterinpitaja_teksti).toBe('TalentMasterID Oy, Y-tunnus 3616734-7'); expect(L.sv.suostumus.rek_ts_rekisterinpitaja_teksti).toBe('TalentMasterID Oy, FO-nummer 3616734-7'); expect(L.en.suostumus.rek_ts_rekisterinpitaja_teksti).toBe('TalentMasterID Oy, Business ID 3616734-7');
    expect(lue('TalentMaster_Rekisterointi_Suostumus.html')).toContain('TalentMasterID Oy, Y-tunnus 3616734-7');
  });
  it('"europe-west1" ei esiinny yhdessäkään suostumus-ryhmän kielitekstissä (perhe näkee nämä)', () => { for (const k of ['fi', 'sv', 'en']) expect(JSON.stringify(L[k].suostumus), k).not.toContain('europe-west1'); });
  it('suostumuskohtien c1–c6 tekstit ennallaan (sha)', () => {
    const t = JSON.stringify(['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].flatMap((c) => Object.keys(L.fi.suostumus).filter((k) => k.startsWith(c + '_')).sort().map((k) => [k, L.fi.suostumus[k], L.sv.suostumus[k], L.en.suostumus[k]])));
    expect(Object.keys(L.fi.suostumus).filter((k) => /^c[1-6]_/.test(k)).length).toBeGreaterThan(10);
    expect(createHash('sha256').update(t).digest('hex')).toBe('904b84007087fd7dc62a3bc0979394f58e9e08053c8543a8eafdd908f3624830');
  });
});

describe('C: tietosuoja.html', () => {
  const sivu = lue('tietosuoja.html');
  it('on generoitu skriptillä PM:n markdownista (ajantasa)', () => { expect(sivu).toBe(R.sivu()); });
  it('PM:n tekstit muuttamatta: jokainen markdown-rivi löytyy sivulta sellaisenaan (fi + sv)', () => {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    for (const k of ['fi', 'sv']) {
      const rivit = R.lue(k).split('\n').map((r) => r.trimEnd()).filter(Boolean).map((r) => r.replace(/^(#{1,2} |- )/, ''));
      expect(rivit.length).toBeGreaterThan(60);
      const osa = sivu.slice(sivu.indexOf('<article id="' + k + '"')); const loppu = k === 'fi' ? osa.indexOf('</article>') : osa.length;
      for (const r of rivit) expect(osa.slice(0, loppu), k + ': ' + r.slice(0, 50)).toContain(esc(r));
    }
  });
  it('lähdetiedostot = PM:n toimittamat (versio 25.12.2026, rekisterinpitäjä TalentMasterID Oy)', () => {
    expect(R.lue('fi')).toContain('TalentMasterID Oy, Y-tunnus 3616734-7, Vaasa.'); expect(R.lue('sv')).toContain('TalentMasterID Oy, FO-nummer 3616734-7, Vasa.');
    expect(R.lue('fi')).toContain('Versio 25.12.2026'); expect(R.lue('sv')).toContain('Version 25.12.2026');
  });
  it('ei skriptejä, ei Firebasea, ei evästeitä, ei ulkoisia resursseja', () => {
    expect(sivu).not.toMatch(/<script|firebasejs|gstatic|document\.cookie|set-cookie|src="https?:|href="https?:|<link[^>]+stylesheet/i);
  });
});
