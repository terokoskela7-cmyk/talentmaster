#!/usr/bin/env node
/* diag_kaavio_viivasanat.js — VAIN LUKU. Tero ajaa (gcloud ADC):
 *     ! node scripts/diag_kaavio_viivasanat.js --projekti=talentmaster-pilot [--seura=<seuran-id>]
 *
 * MIKSI (PR 1c, viivojen merkitys vaihtuu: syöttö yhtenäinen, juoksu katkoviiva): jos jonkin kaavion nimi, tilanne tai selite
 * sanallisesti sanoo "katkoviiva" / "yhtenäinen viiva" (tai ruotsiksi/englanniksi), teksti voi nyt väittää päinvastaista kuin kuva.
 * Skripti vain LISTAA osumat; se ei korjaa mitään.
 *
 * LUKEE: kaaviot (kanoniset) + seurat/{s}/kaaviot. EI KIRJOITA MITÄÄN.
 * TULOSTE: seuran id, kaavion id, kenttäpolku ja osunut sana. Ei koko tekstiä, ei pelaajanimiä. */
'use strict';
const path = require('path');
const RE = /katko(?:viiv|nuol)\w*|yhtenäi\w*\s+(?:viiv|nuol)\w*|streckad\w*|heldragen\w*|dashed|dotted|solid\s+line/i;

/** Puhdas ydin: kaikki merkkijonot rakenteessa → [{ polku, sana }]. Testattu. */
function loydaViivasanat(arvo, polku, ulos) {
  ulos = ulos || []; polku = polku || '';
  if (typeof arvo === 'string') { const m = RE.exec(arvo); if (m) ulos.push({ polku: polku || '(juuri)', sana: m[0] }); }
  else if (Array.isArray(arvo)) arvo.forEach((x, i) => loydaViivasanat(x, polku + '[' + i + ']', ulos));
  else if (arvo && typeof arvo === 'object') Object.keys(arvo).forEach((k) => loydaViivasanat(arvo[k], polku ? polku + '.' + k : k, ulos));
  return ulos;
}
module.exports = { loydaViivasanat, RE };

if (require.main === module) (async () => {
  const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
  const argv = process.argv.slice(2);
  const arg = (n, d) => { const o = argv.find((a) => a.indexOf('--' + n + '=') === 0); return o ? o.split('=').slice(1).join('=') : d; };
  const projekti = arg('projekti', 'talentmaster-pilot'), vainSeura = arg('seura', null);
  admin.initializeApp({ projectId: projekti });
  const db = admin.firestore();
  console.log('Projekti: ' + projekti + ' · VAIN LUKU\n');
  const raportoi = (nimi, docs) => {
    let osumia = 0;
    docs.forEach((d) => { loydaViivasanat(d.data()).forEach((o) => { osumia++; console.log('  ' + nimi + ' · ' + d.id + ' · ' + o.polku + ' · "' + o.sana + '"'); }); });
    console.log(nimi + ': kaavioita ' + docs.length + ', osumia ' + osumia);
  };
  if (!vainSeura) raportoi('kanoniset', (await db.collection('kaaviot').get()).docs);
  const sidit = vainSeura ? [vainSeura] : (await db.collection('seurat').select().get()).docs.map((x) => x.id);
  for (const sid of sidit) raportoi(sid, (await db.collection('seurat').doc(sid).collection('kaaviot').get()).docs);
})().catch((e) => { console.error(e); process.exit(1); });
