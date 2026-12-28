#!/usr/bin/env node
'use strict';
/**
 * diag_joukkuenimet_tunnisteena.js — PR 1e-A (B) · VAIN LUKU. Kertoo seuroittain, montako joukkueen NIMEÄ on tunnisteen paikalla
 * kentissä kayttajat.joukkueet[] ja pelaajat.joukkueet[] (briiffi PR 1e, "Korjattava ennen kuin yhtään nimeä vaihdetaan", B).
 *   node scripts/diag_joukkuenimet_tunnisteena.js                 # kaikki seurat
 *   node scripts/diag_joukkuenimet_tunnisteena.js --seura kpv     # yksi seura
 * TERO AJAA. Gcloud ADC (ei SA-avainta), projekti talentmaster-pilot. Ei kirjoita mitään (ei set/update/delete/batch/transaction).
 * Tuloste: vain määrät ja JOUKKUEIDEN nimet/tunnisteet. Ei henkilöiden nimiä, ei dokumentti-id:itä, ei sähköposteja.
 * Luokat jokaiselle joukkueet[]-arvolle (docs = seuran joukkuedokumentit):
 *   tunniste  = täsmää joukkuedokumentin id:hen (oikein)
 *   nimi      = ei id, mutta täsmää joukkueen nimeen (tmKanonisoiJoukkue) → NIMI TUNNISTEEN PAIKALLA; ehdotettu korjaus = docin id
 *   tuntematon = ei kumpaakaan (kuollut viittaus; Kauden vaihto ei voi korjata automaattisesti)
 */
const PROJECT_ID = 'talentmaster-pilot';
const J = require('../lib/tm_joukkue.js');

/* Puhdas: yksi joukkueet[]-arvo → { luokka: 'tunniste'|'nimi'|'tuntematon'|'tyhja', id } */
function luokitteleArvo(arvo, docs) {
  if (arvo == null || String(arvo).trim() === '') return { luokka: 'tyhja', id: null };
  const lista = Array.isArray(docs) ? docs : [], s = String(arvo);
  if (lista.some((d) => d && String(d.id) === s)) return { luokka: 'tunniste', id: s };
  const k = J.tmKanonisoiJoukkue(s, lista);
  return k ? { luokka: 'nimi', id: String(k.id) } : { luokka: 'tuntematon', id: null };
}
/* Puhdas: dokumenttien joukkueet[]-taulukot → määrät. rivit = [{ joukkueet: [...] }] (ei muita kenttiä, ei henkilötietoja) */
function laske(rivit, docs) {
  const t = { dokumentteja: 0, arvoja: 0, tunniste: 0, nimi: 0, tuntematon: 0, tyhja: 0, dokumenttejaJoissaNimi: 0, nimetJoukkueittain: {} };
  (Array.isArray(rivit) ? rivit : []).forEach((r) => {
    t.dokumentteja++; let nimiTassa = false;
    (Array.isArray(r && r.joukkueet) ? r.joukkueet : []).forEach((a) => {
      const c = luokitteleArvo(a, docs); t.arvoja++; t[c.luokka]++;
      if (c.luokka === 'nimi') { nimiTassa = true; const avain = String(a) + ' → ' + c.id; t.nimetJoukkueittain[avain] = (t.nimetJoukkueittain[avain] || 0) + 1; }
    });
    if (nimiTassa) t.dokumenttejaJoissaNimi++;
  });
  return t;
}
function muotoile(nimi, t) {
  const rv = ['  ' + nimi + ': ' + t.dokumentteja + ' dokumenttia, ' + t.arvoja + ' joukkueet[]-arvoa · tunnisteena ' + t.tunniste + ' · NIMENÄ ' + t.nimi + ' (' + t.dokumenttejaJoissaNimi + ' dokumentissa) · tuntematon ' + t.tuntematon];
  Object.keys(t.nimetJoukkueittain).sort().forEach((k) => rv.push('      nimi → id: ' + k + '  ×' + t.nimetJoukkueittain[k]));
  return rv.join('\n');
}
function lueArgit(argv) {
  const i = argv.indexOf('--seura'), seura = i >= 0 ? argv[i + 1] : null;
  if (i >= 0 && (!seura || seura.charAt(0) === '-' || /[\/\s]/.test(seura))) throw new Error('Käyttö: node scripts/diag_joukkuenimet_tunnisteena.js [--seura <id>]');
  return { seura };
}
async function lueJoukkueetKentta(kokoelma) {   // vain joukkueet-kenttä muistiin; henkilötietoja ei säilytetä
  const sn = await kokoelma.select('joukkueet').get(), ulos = []; sn.forEach((d) => { const v = (d.data() || {}).joukkueet; ulos.push({ joukkueet: Array.isArray(v) ? v.slice() : [] }); }); return ulos;
}
async function aja({ db, seura, loki }) {
  loki = loki || console.log;
  const seurat = seura ? [seura] : (await db.collection('seurat').select().get()).docs.map((d) => d.id).sort();
  const yht = { kayttajat: 0, pelaajat: 0 };
  for (const sid of seurat) {
    const ref = db.collection('seurat').doc(sid);
    const jk = await ref.collection('joukkueet').get(), docs = []; jk.forEach((d) => docs.push({ id: d.id, nimi: (d.data() || {}).nimi || '' }));
    const tk = laske(await lueJoukkueetKentta(ref.collection('kayttajat')), docs), tp = laske(await lueJoukkueetKentta(ref.collection('pelaajat')), docs);
    yht.kayttajat += tk.nimi; yht.pelaajat += tp.nimi;
    loki('Seura ' + sid + ' · ' + docs.length + ' joukkuetta' + ((tk.nimi + tp.nimi) ? '  ← NIMIÄ TUNNISTEEN PAIKALLA' : ''));
    loki(muotoile('kayttajat.joukkueet[]', tk)); loki(muotoile('pelaajat.joukkueet[]', tp));
  }
  loki('Yhteensä nimiä tunnisteen paikalla: kayttajat ' + yht.kayttajat + ' · pelaajat ' + yht.pelaajat + '  (Kauden vaihto estetään, kunnes näiden seurojen luku on 0)');
  return yht;
}
async function main() {
  const { seura } = lueArgit(process.argv.slice(2));
  const admin = require('firebase-admin'); if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId: PROJECT_ID });
  await aja({ db: admin.firestore(), seura });
}
module.exports = { luokitteleArvo, laske, muotoile, lueArgit, aja };
if (require.main === module) main().catch((e) => { console.error('VIRHE:', e.message); process.exit(1); });
