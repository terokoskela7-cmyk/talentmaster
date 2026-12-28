#!/usr/bin/env node
'use strict';
/**
 * taydenna_teemarivien_joukkue_id.js — PR 1b-2 · täydentää seuran valmennuslinjan teemariveille kentän `joukkue_id`. KUIVA-AJO OLETUKSENA.
 *   node scripts/taydenna_teemarivien_joukkue_id.js --seura kpv                # kuiva-ajo: tulostaa rivi, ehdotettu id, joukkueen nykyinen nimi; ei kirjoita
 *   node scripts/taydenna_teemarivien_joukkue_id.js --seura kpv --kirjoita     # kirjoittaa vain rivit, joille ehdotus on yksiselitteinen
 * TERO AJAA, ennen kuin joukkueiden nimiä vaihdetaan (Kauden vaihto, PR 1e). Gcloud ADC (ei SA-avainta); kirjoitus vain --kirjoita.
 * Kohteet (seurat/{seura}/valmennuslinja/): teemat · teemat_luonnos (jaksot[]) · joukkueharjoittelu · joukkueharjoittelu_luonnos (rivit[]).
 * Ehdotus: (1) rivin `joukkue` = joukkuedokumentin nykyinen nimi (täsmällinen, normalisoitu), (2) nimestä johdettu tunniste ('KPV U13' → kpv_u13), jos sellainen joukkuedokumentti on.
 * Jos (1) ja (2) osoittavat eri joukkueisiin tai kumpikaan ei osu → rivi jätetään tyhjäksi ("epäselvä"). Rivillä jo oleva joukkue_id säilyy aina (ei ylikirjoiteta).
 * Miksi ei pelkkää nimestä päättelyä: ikäluokat siirtyvät tammikuussa (kpv_u13 → "KPV P14"); siksi tämä ajetaan ENNEN nimenvaihtoa, jolloin johdettu tunniste on vielä oikea.
 */
const PROJECT_ID = 'talentmaster-pilot';
const KOHTEET = [['teemat', 'jaksot'], ['teemat_luonnos', 'jaksot'], ['joukkueharjoittelu', 'rivit'], ['joukkueharjoittelu_luonnos', 'rivit']];
const norm = (s) => String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLowerCase();
const slug = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/å/g, 'a').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/* Puhdas: rivi + joukkueet [{id, nimi}] → { tila: 'valmis'|'ehdotus'|'epaselva'|'ei_nimea', id, syy } */
function ehdota(rivi, joukkueet) {
  if (rivi && rivi.joukkue_id != null && rivi.joukkue_id !== '') return { tila: 'valmis', id: String(rivi.joukkue_id), syy: 'jo täytetty' };
  const nimi = rivi && rivi.joukkue; if (!norm(nimi)) return { tila: 'ei_nimea', id: null, syy: 'rivillä ei ole joukkueen nimeä' };
  const lista = Array.isArray(joukkueet) ? joukkueet : [];
  const nimella = lista.filter((j) => j && norm(j.nimi) === norm(nimi)), johdettu = lista.filter((j) => j && j.id === slug(nimi));
  if (nimella.length > 1) return { tila: 'epaselva', id: null, syy: 'nimi osuu useaan joukkueeseen (' + nimella.map((j) => j.id).join(', ') + ')' };
  if (nimella.length === 1 && johdettu.length === 1 && nimella[0].id !== johdettu[0].id) return { tila: 'epaselva', id: null, syy: 'nimi → ' + nimella[0].id + ', johdettu tunniste → ' + johdettu[0].id };
  if (nimella.length === 1) return { tila: 'ehdotus', id: nimella[0].id, syy: 'nimi täsmää nykyiseen nimeen' };
  if (johdettu.length === 1) return { tila: 'ehdotus', id: johdettu[0].id, syy: 'nimestä johdettu tunniste (' + johdettu[0].id + ') on olemassa; joukkueen nimi on nyt eri' };
  return { tila: 'epaselva', id: null, syy: 'ei vastaavaa joukkuetta (nimi tai johdettu tunniste)' };
}
function lueArgit(argv) {
  const i = argv.indexOf('--seura'), seura = i >= 0 ? argv[i + 1] : null, kirjoita = argv.includes('--kirjoita');
  if (!seura || seura.charAt(0) === '-' || /[\/\s]/.test(seura)) throw new Error('Käyttö: node scripts/taydenna_teemarivien_joukkue_id.js --seura <id> [--kirjoita]');
  return { seura, kirjoita };
}
async function aja({ db, seura, kirjoita, loki }) {
  loki = loki || console.log;
  const jk = await db.collection('seurat').doc(seura).collection('joukkueet').get(), joukkueet = []; jk.forEach((d) => joukkueet.push({ id: d.id, nimi: (d.data() || {}).nimi || '' }));
  const nimiIdlla = {}; joukkueet.forEach((j) => { nimiIdlla[j.id] = j.nimi; });
  loki((kirjoita ? 'KIRJOITUS' : 'KUIVA-AJO (ei kirjoiteta)') + ' · seura ' + seura + ' · ' + joukkueet.length + ' joukkuetta');
  const yht = { valmis: 0, ehdotus: 0, epaselva: 0, ei_nimea: 0, kirjoitettu: 0 };
  for (const [docId, avain] of KOHTEET) {
    const ref = db.collection('seurat').doc(seura).collection('valmennuslinja').doc(docId), snap = await ref.get();
    if (!snap.exists) { loki(docId + ': ei dokumenttia'); continue; }
    const rivit = Array.isArray((snap.data() || {})[avain]) ? snap.data()[avain] : [];
    loki(docId + '.' + avain + ': ' + rivit.length + ' riviä');
    const uudet = rivit.map((r) => {
      if (!(r && r.id)) { yht.epaselva++; loki('  (rivi ilman id:tä, ohitetaan) "' + ((r && r.joukkue) || '') + '"'); return r; }
      const e = ehdota(r, joukkueet); yht[e.tila]++;
      if (e.tila !== 'valmis') loki('  ' + String((r && r.id) || '?').padEnd(28) + ' rivin nimi "' + ((r && r.joukkue) || '') + '" → ' + (e.id ? e.id + ' (joukkueen nykyinen nimi "' + (nimiIdlla[e.id] || '') + '")' : '(tyhjä)') + ' · ' + e.tila + ': ' + e.syy);
      return e.tila === 'ehdotus' ? Object.assign({}, r, { joukkue_id: e.id }) : r;
    });
    const muuttuneet = uudet.filter((r, i) => r !== rivit[i]).length;
    if (kirjoita && muuttuneet) {   // transaktio: vain tämä kenttä, muu dokumentti ennallaan; luetaan uudelleen jotta samanaikainen tuonti ei kadota
      await db.runTransaction(async (tx) => {
        const s2 = await tx.get(ref), nyk = Array.isArray((s2.data() || {})[avain]) ? s2.data()[avain] : [], ehd = {}; uudet.forEach((r, i) => { if (r !== rivit[i]) ehd[r.id] = r.joukkue_id; });
        const valmis = nyk.map((r) => (r && r.joukkue_id == null && ehd[r.id] ? Object.assign({}, r, { joukkue_id: ehd[r.id] }) : r)), upd = {}; upd[avain] = valmis; tx.update(ref, upd);
      }); yht.kirjoitettu += muuttuneet;
    }
  }
  loki('Yhteensä: valmiina ' + yht.valmis + ' · ehdotus ' + yht.ehdotus + ' · epäselvä ' + yht.epaselva + ' · ei nimeä ' + yht.ei_nimea + (kirjoita ? ' · kirjoitettu ' + yht.kirjoitettu : ' (kuiva-ajo: mitään ei kirjoitettu. Kirjoita lipulla --kirjoita.)'));
  return yht;
}
async function main() {
  let a; try { a = lueArgit(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
  const admin = require('firebase-admin'); if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId: PROJECT_ID });
  await aja({ db: admin.firestore(), seura: a.seura, kirjoita: a.kirjoita });
}
module.exports = { ehdota, aja, lueArgit, slug, norm };
if (require.main === module) main().catch((e) => { console.error('VIRHE:', e.message); process.exit(1); });
