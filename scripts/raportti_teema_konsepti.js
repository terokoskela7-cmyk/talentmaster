#!/usr/bin/env node
/* raportti_teema_konsepti.js — VAIN LUKU (PR 1b, kohta 9). Tero ajaa (gcloud ADC):
 *     ! node scripts/raportti_teema_konsepti.js --projekti=talentmaster-pilot [--seura=<seuran-id>]
 *
 * MIKSI: Täytä viikko kirjoittaa harjoitukselle konseptit teemarivin `konsepti`-kentästä (tmTeemanKonseptit). Raportti kertoo seuroittain, monellako
 * hyväksytyllä teemarivillä konsepti on täytetty ja tunnistuuko se (avain tai nimi → y_h0…y_p4 / seuran oma). Tyhjä tai tuntematon → Täytä viikko ei
 * kirjoita konsepteja (ei arvausta) ja pelaajan jakso ei kerrytä sitä harjoitusta.
 *
 * LUKEE: seurat/{s}/valmennuslinja/teemat + teemat_luonnos. EI KIRJOITA MITÄÄN.
 * TULOSTE: vain LUKUMÄÄRÄT seuroittain (seuran dokumentti-id) ja tuntemattomien arvojen lukumäärä. Ei joukkueiden nimiä, ei teemojen tekstejä. */
'use strict';
const path = require('path');
const H = require(path.join(__dirname, '..', 'lib', 'tm_harjoitepankki.js'));
const VL = require(path.join(__dirname, '..', 'lib', 'tm_valmennuslinja.js'));

/** Puhdas ydin: jaksot = teemarivit → { rivit, taytetty (konsepti-kenttä ei tyhjä), tunnistettu (tmTeemanKonseptit ≠ []), tuntematon (täytetty mutta ei tunnistu), tyhja }. */
function laske(jaksot, omat) {
  const r = { rivit: 0, taytetty: 0, tunnistettu: 0, tuntematon: 0, tyhja: 0 };
  (jaksot || []).forEach((j) => {
    if (!j || typeof j !== 'object') return; r.rivit++;
    const t = j.konsepti == null || (typeof j.konsepti === 'string' && !j.konsepti.trim()) || (Array.isArray(j.konsepti) && !j.konsepti.length);
    if (t) { r.tyhja++; return; }
    r.taytetty++;
    if (H.tmTeemanKonseptit(j, { omat }).length) r.tunnistettu++; else r.tuntematon++;
  });
  return r;
}
module.exports = { laske, VL };

if (require.main === module) (async () => {
  // Worktreessä ei ole functions/node_modules: kokeile ensin skriptin omaa repoa, sitten ajohakemistoa (aja pääkansiosta: cd ~/talentmaster && node <polku>)
  const admin = [path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'), path.join(process.cwd(), 'functions', 'node_modules', 'firebase-admin')].reduce((a, p) => a || (require('fs').existsSync(p) ? require(p) : null), null);
  if (!admin) { console.error('firebase-admin puuttuu: aja pääkansiosta (cd ~/talentmaster) tai asenna functions/node_modules'); process.exit(1); }
  const argv = process.argv.slice(2);
  const arg = (n, d) => { const o = argv.find((a) => a.indexOf('--' + n + '=') === 0); return o ? o.split('=').slice(1).join('=') : d; };
  const projekti = arg('projekti', 'talentmaster-pilot'), vainSeura = arg('seura', null);
  admin.initializeApp({ projectId: projekti });
  const db = admin.firestore();
  const sidit = vainSeura ? [vainSeura] : (await db.collection('seurat').select().get()).docs.map((x) => x.id);
  console.log('Projekti: ' + projekti + ' · seuroja ' + sidit.length + ' · VAIN LUKU\n');
  const yht = { rivit: 0, taytetty: 0, tunnistettu: 0, tuntematon: 0, tyhja: 0 };
  console.log('seura · rivit · konsepti täytetty · tunnistuu · tuntematon · tyhjä (hyväksytyt | luonnokset)');
  for (const sid of sidit) {
    const lue = async (id) => { try { const d = await db.collection('seurat').doc(sid).collection('valmennuslinja').doc(id).get(); return d.exists ? d.data() : null; } catch (e) { return null; } };
    const k = VL.tmTeemaKerros(await lue('teemat'), await lue('teemat_luonnos'));
    const a = laske(k.hyvaksytty.jaksot), l = laske(k.luonnos.jaksot);
    if (!a.rivit && !l.rivit) continue;
    console.log(sid + ' · ' + [a.rivit, a.taytetty, a.tunnistettu, a.tuntematon, a.tyhja].join(' · ') + '  |  ' + [l.rivit, l.taytetty, l.tunnistettu, l.tuntematon, l.tyhja].join(' · '));
    Object.keys(yht).forEach((x) => { yht[x] += a[x]; });
  }
  console.log('\nYhteensä (hyväksytyt): rivit ' + yht.rivit + ' · täytetty ' + yht.taytetty + ' · tunnistuu ' + yht.tunnistettu + ' · tuntematon ' + yht.tuntematon + ' · tyhjä ' + yht.tyhja);
})().catch((e) => { console.error(e); process.exit(1); });
