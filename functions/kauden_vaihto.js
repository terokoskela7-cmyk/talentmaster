'use strict';
/**
 * PR 1e-B2b — Kauden vaihto (callable `kaudenVaihto`). Brief: docs/CODE_BRIEF_HARJOITEPANKKI_JA_HARJOITUKSEN_SUUNNITTELU.md ("PR 1e: kauden vaihto" + "PR 1e-B2b: tarkennukset").
 * Puhdas logiikka: tm_kauden_vaihto.js (jaettu lib/-kopio). Tämä moduuli hoitaa I/O:n Admin SDK:lla (deps injektoidaan → testattavissa muistissa).
 *
 * toiminto:
 *   'esikatselu'    → rivit (nykyinen → ehdotettu nimi + tila), esteet, määrät (pelaajia / henkilöitä / tapahtumia joiden tiedot päivittyvät). Ei kirjoita.
 *   'suorita'       → vaihtaa valittujen joukkueiden nimen ja ikaryhman; TUNNISTEET EIVÄT MUUTU. Estyy, jos esteitä (laskutus / nimi tunnisteen paikalla / tuplat).
 *   'korjaa_nimet'  → muuttaa `joukkueet[]`-kentissä (pelaajat, kayttajat) olevat joukkueiden NIMET tunnisteiksi. Ei muuta muuta.
 * Oikeus: vp, urheilutoimenjohtaja, superadmin — vain oman seuran (tarkistaOikeus). Valmentaja/sihteeri hylätään.
 * EI KOSKE laskutuskenttiin (laskutustila, laskutustila_muutettu, laskutus_aktivoitu, laskutus_vastuuvalmentaja_ok, demo) eikä laskutus/-kokoelmaan.
 *
 * Järjestys (keskeytys-turvallinen): 1) pelaajat 2) henkilökunta 3) tulevat tapahtumat 4) joukkuedokumentit vanhimmasta nuorimpaan.
 *   Joukkuedokumentit viimeisenä → keskeytyksen jälkeen vanhat nimet ovat yhä luettavissa; pelaajan/henkilön päivitys on yksi atominen kirjoitus + merkki
 *   `kauden_vaihto_kausi` (= kohdekausi) → uusi ajo ohittaa jo päivitetyt eikä nosta samaa nimeä kahdesti (P12 → P13 → P14).
 */
const K = require('./tm_kauden_vaihto');
const J = require('./tm_joukkue');

const SALLITUT_ROOLIT = ['vp', 'urheilutoimenjohtaja', 'superadmin'];
const ERAKOKO = 400;
const MERKKI = 'kauden_vaihto_kausi';

function _erat(lista, n) { const e = []; for (let i = 0; i < lista.length; i += n) e.push(lista.slice(i, i + n)); return e; }
function _kokoelma(deps, sid, nimi) { return deps.db.collection('seurat').doc(sid).collection(nimi); }
async function _docs(kysely) { const q = await kysely.get(); return q.docs.map((d) => Object.assign({ id: d.id }, d.data() || {})); }

async function lataa(deps, sid, nytMs) {
  const seuraRef = deps.db.collection('seurat').doc(sid);
  const [joukkueet, pelaajat, kayttajat, asetusSnap] = await Promise.all([
    _docs(seuraRef.collection('joukkueet')), _docs(seuraRef.collection('pelaajat')), _docs(seuraRef.collection('kayttajat')),
    deps.db.collection('laskutus_asetukset').doc(sid).get()]);
  const tanaan = K.tmKvTanaan(nytMs);
  const kalenteri = (await _docs(seuraRef.collection('kalenteri'))).filter((e) => e.poistettu !== true && K.tmKvTuleva(e, tanaan));
  return { joukkueet, pelaajat, kayttajat, kalenteri, asetukset: asetusSnap && asetusSnap.exists ? (asetusSnap.data() || {}) : null, tanaan };
}

/** PURE: valitut rivit → suunnitelma. valinta = [{ id, nimi }] (nimi = muokattu/ehdotettu); puuttuessa kaikki 'ehdotus'-rivit ehdotetuin nimin. */
function suunnittele(joukkueet, kausi, valinta) {
  const rivit = joukkueet.map((j) => Object.assign({ nimiNyt: j.nimi || '', ikaryhmaNyt: j.ikaryhma || '' }, K.tmKvJoukkueRivi(j, kausi)));
  const valitut = Array.isArray(valinta) ? valinta : rivit.filter((r) => r.tila === 'ehdotus').map((r) => ({ id: r.id }));
  const vanhat = {}, uudet = {}; joukkueet.forEach((j) => { vanhat[j.id] = j.nimi || ''; uudet[j.id] = j.nimi || ''; });
  const muutokset = [], hylatyt = [];
  valitut.forEach((v) => {
    const r = rivit.find((x) => x.id === (v && v.id));
    if (!r) { hylatyt.push({ id: v && v.id, syy: 'tuntematon_joukkue' }); return; }
    const omaNimi = v && typeof v.nimi === 'string' ? v.nimi.trim() : null;
    if (omaNimi !== null && (!omaNimi || omaNimi.length > 80)) { hylatyt.push({ id: r.id, syy: 'virheellinen_nimi' }); return; }
    let uusiNimi = r.nimiNyt, uusiIkar = null;
    if (r.tila === 'ehdotus') {
      if (r.nimi.tila === 'ehdotus') uusiNimi = r.nimi.uusi;
      if (r.ikaryhma.tila === 'ehdotus') uusiIkar = r.ikaryhma.uusi;
      if (omaNimi !== null) uusiNimi = omaNimi;
    } else {   // tarkista / valmis / ei_muutosta: mukaan vain, jos käyttäjä kirjoitti nimen itse (ikaryhmää ei kosketa)
      if (omaNimi === null || omaNimi === r.nimiNyt) { hylatyt.push({ id: r.id, syy: 'ei_muutosta' }); return; }
      uusiNimi = omaNimi;
    }
    if (uusiNimi === r.nimiNyt && uusiIkar === null) { hylatyt.push({ id: r.id, syy: 'ei_muutosta' }); return; }
    uudet[r.id] = uusiNimi;
    muutokset.push({ id: r.id, vanhaNimi: r.nimiNyt, uusiNimi: uusiNimi, uusiIkaryhma: uusiIkar, vuosi: r.vuosi });
  });
  muutokset.sort((a, b) => (a.vuosi == null ? 1 : 0) - (b.vuosi == null ? 1 : 0) || (a.vuosi || 0) - (b.vuosi || 0));   // vanhin ikäluokka (pienin syntymävuosi) ensin
  return { rivit, muutokset, hylatyt, vanhat, uudet };
}

function _henkiloPaivitykset(lista, kausi, ctx) {
  const ulos = [];
  lista.forEach((h) => {
    if (Number(h[MERKKI]) >= kausi) return;   // jo päivitetty tässä ajossa (tai aiemmin) → ei uudelleen
    const u = K.tmKvNimikopiot(h, ctx);
    if (Object.keys(u).length) { u[MERKKI] = kausi; ulos.push({ id: h.id, data: u }); }
  });
  return ulos;
}
function _tapahtumaPaivitykset(tapahtumat, joukkueet, uudet) {
  const ulos = [];
  tapahtumat.forEach((e) => {
    const t = K.tmKvTapahtumanJoukkueet(e, joukkueet);
    if (!t.idt.length || t.nimia.length) return;
    const nimet = t.idt.map((i) => uudet[i]);
    if (nimet.some((n) => !n)) return;
    const uusi = nimet.join(' · ');
    if (uusi !== e.joukkue_nimi) ulos.push({ id: e.id, data: { joukkue_nimi: uusi } });
  });
  return ulos;
}

/** Esteet, jotka pysäyttävät vaihdon. suunnitelma tarvitaan tuplien laskentaan. */
async function esteet(deps, sid, kausi, lad, suunn) {
  const es = [];
  const kk = K.tmKvRaporttiKk(kausi);
  const raportti = lad.asetukset && lad.asetukset.laskutettava === true ? await deps.db.collection('laskutus').doc(kk).collection('seurat').doc(sid).get() : null;
  const lask = K.tmKvLaskutusEsto(lad.asetukset, !!(raportti && raportti.exists), kausi);
  if (lask.estetty) es.push({ koodi: 'laskutus', syy: lask.syy, kk: lask.kk });
  const arvot = (lista) => lista.reduce((a, h) => a.concat(Array.isArray(h.joukkueet) ? h.joukkueet : []), []);
  const pn = K.tmKvNimiTunnisteenPaikalla(arvot(lad.pelaajat), lad.joukkueet), kn = K.tmKvNimiTunnisteenPaikalla(arvot(lad.kayttajat), lad.joukkueet);
  const nimiPel = lad.pelaajat.filter((h) => K.tmKvNimiTunnisteenPaikalla(h.joukkueet, lad.joukkueet).nimia.length).length;
  const nimiKay = lad.kayttajat.filter((h) => K.tmKvNimiTunnisteenPaikalla(h.joukkueet, lad.joukkueet).nimia.length).length;
  if (pn.nimia.length || kn.nimia.length) es.push({ koodi: 'nimi_tunnisteen_paikalla', pelaajia: nimiPel, henkiloita: nimiKay });
  const tapNimi = lad.kalenteri.filter((e) => { const t = K.tmKvTapahtumanJoukkueet(e, lad.joukkueet); return t.nimia.length || t.pelkkaNimi; }).length;
  if (tapNimi) es.push({ koodi: 'tapahtuma_nimi_tunnisteen_paikalla', tapahtumia: tapNimi });
  const tuplat = K.tmKvTuplat(lad.joukkueet, suunn.uudet);
  if (tuplat.length) es.push({ koodi: 'tuplat', nimet: tuplat });
  return es;
}

function _maarat(lad, kausi, suunn) {
  const ctx = { vanhat: suunn.vanhat, uudet: suunn.uudet };
  return { joukkueita: suunn.muutokset.length, pelaajia: _henkiloPaivitykset(lad.pelaajat, kausi, ctx).length, henkiloita: _henkiloPaivitykset(lad.kayttajat, kausi, ctx).length,
    tapahtumia: _tapahtumaPaivitykset(lad.kalenteri, lad.joukkueet, suunn.uudet).length };
}

async function esikatsele(deps, sid, kausi, valinta, nytMs) {
  const lad = await lataa(deps, sid, nytMs), suunn = suunnittele(lad.joukkueet, kausi, valinta);
  return { kohdekausi: kausi,
    rivit: suunn.rivit.map((r) => ({ id: r.id, nimi: r.nimiNyt, ikaryhma: r.ikaryhmaNyt, vuosi: r.vuosi, tila: r.tila, nimiTila: r.nimi.tila, ehdotus: r.nimi.uusi || null, ikaryhmaTila: r.ikaryhma.tila, ikaryhmaEhdotus: r.ikaryhma.uusi || null, syy: r.nimi.syy || r.ikaryhma.syy || null })),
    esteet: await esteet(deps, sid, kausi, lad, suunn), maarat: _maarat(lad, kausi, suunn), hylatyt: suunn.hylatyt };
}

async function _kirjoita(deps, refit, opts, laskuri) {
  for (const era of _erat(refit, ERAKOKO)) {
    for (const osa of _erat(era, opts.eraKoko || ERAKOKO)) {
      const b = deps.db.batch(); osa.forEach((r) => b.update(r.ref, r.data)); await b.commit();
      laskuri.era++; if (opts.keskeytaEraN != null && laskuri.era >= opts.keskeytaEraN) throw new Error('KESKEYTYS_TESTI');
    }
  }
}

async function suorita(deps, sid, kausi, valinta, nytMs, opts) {
  opts = opts || {};
  const lad = await lataa(deps, sid, nytMs), suunn = suunnittele(lad.joukkueet, kausi, valinta);
  const es = await esteet(deps, sid, kausi, lad, suunn);
  if (es.length) { const e = new Error('KAUDEN_VAIHTO_ESTETTY'); e.esteet = es; throw e; }
  const ctx = { vanhat: suunn.vanhat, uudet: suunn.uudet }, laskuri = { era: 0 };
  const pel = _henkiloPaivitykset(lad.pelaajat, kausi, ctx), kay = _henkiloPaivitykset(lad.kayttajat, kausi, ctx), tap = _tapahtumaPaivitykset(lad.kalenteri, lad.joukkueet, suunn.uudet);
  const ref = (nimi, id) => _kokoelma(deps, sid, nimi).doc(id);
  await _kirjoita(deps, pel.map((p) => ({ ref: ref('pelaajat', p.id), data: p.data })), opts, laskuri);
  await _kirjoita(deps, kay.map((p) => ({ ref: ref('kayttajat', p.id), data: p.data })), opts, laskuri);
  await _kirjoita(deps, tap.map((p) => ({ ref: ref('kalenteri', p.id), data: p.data })), opts, laskuri);
  const ts = deps.FieldValue && deps.FieldValue.serverTimestamp ? deps.FieldValue.serverTimestamp() : new Date(nytMs);
  await _kirjoita(deps, suunn.muutokset.map((m) => {
    const d = { nimi: m.uusiNimi, muokattu: ts }; if (m.uusiIkaryhma != null) d.ikaryhma = m.uusiIkaryhma;   // vain nämä: ei laskutuskenttiä, ei tunnistetta
    return { ref: ref('joukkueet', m.id), data: d };
  }), opts, laskuri);
  return { joukkueita: suunn.muutokset.length, pelaajia: pel.length, henkiloita: kay.length, tapahtumia: tap.length };
}

/** Nimi tunnisteen paikalla → tunniste (vain joukkueet[]-kentät; pelaajat + kayttajat). Idempotentti. */
async function korjaaNimet(deps, sid, nytMs) {
  const lad = await lataa(deps, sid, nytMs), laskuri = { era: 0 };
  const kor = (lista) => {
    const ulos = [];
    lista.forEach((h) => {
      if (!Array.isArray(h.joukkueet)) return;
      const uusi = []; let muuttui = false;
      h.joukkueet.forEach((a) => {
        let id = a;
        if (typeof a === 'string' && !lad.joukkueet.some((j) => String(j.id) === a)) { const d = J.tmEtsiJoukkueDoc(a, lad.joukkueet); if (d) { id = String(d.id); muuttui = true; } }
        if (uusi.indexOf(id) < 0) uusi.push(id); else muuttui = true;
      });
      if (muuttui) ulos.push({ id: h.id, data: { joukkueet: uusi } });
    });
    return ulos;
  };
  const pel = kor(lad.pelaajat), kay = kor(lad.kayttajat);
  await _kirjoita(deps, pel.map((p) => ({ ref: _kokoelma(deps, sid, 'pelaajat').doc(p.id), data: p.data })), {}, laskuri);
  await _kirjoita(deps, kay.map((p) => ({ ref: _kokoelma(deps, sid, 'kayttajat').doc(p.id), data: p.data })), {}, laskuri);
  return { pelaajia: pel.length, henkiloita: kay.length };
}

function kasittelija(deps) {
  const E = deps.HttpsError;
  return async (data, context) => {
    if (!context || !context.auth) throw new E('unauthenticated', 'Kirjaudu ensin.');
    const seuraId = data && typeof data.seuraId === 'string' ? data.seuraId.trim() : '';
    if (!seuraId || /[\/\s]/.test(seuraId)) throw new E('invalid-argument', 'seuraId pakollinen.');
    const kausi = Number(data && data.kohdekausi);
    if (!Number.isInteger(kausi) || kausi < 2025 || kausi > 2100) throw new E('invalid-argument', 'kohdekausi pakollinen (esim. 2027).');
    const toiminto = data && data.toiminto;
    if (['esikatselu', 'suorita', 'korjaa_nimet'].indexOf(toiminto) < 0) throw new E('invalid-argument', 'Tuntematon toiminto.');
    const oikeus = await deps.tarkistaOikeus(context.auth.uid, seuraId, context.auth.token);
    if (!oikeus || !oikeus.sallittu || SALLITUT_ROOLIT.indexOf(oikeus.rooli) < 0) throw new E('permission-denied', 'Ei oikeutta kauden vaihtoon.');
    const seura = await deps.db.collection('seurat').doc(seuraId).get();
    if (!seura.exists) throw new E('not-found', 'Seuraa ei löydy.');
    const nytMs = deps.nyt ? deps.nyt() : Date.now();
    const valinta = Array.isArray(data.rivit) ? data.rivit.filter((r) => r && typeof r.id === 'string').map((r) => ({ id: r.id, nimi: typeof r.nimi === 'string' ? r.nimi : undefined })).map((r) => (r.nimi === undefined ? { id: r.id } : r)) : undefined;
    try {
      if (toiminto === 'esikatselu') return await esikatsele(deps, seuraId, kausi, valinta, nytMs);
      if (toiminto === 'korjaa_nimet') return await korjaaNimet(deps, seuraId, nytMs);
      return await suorita(deps, seuraId, kausi, valinta, nytMs, {});
    } catch (e) {
      if (e && e.message === 'KAUDEN_VAIHTO_ESTETTY') throw new E('failed-precondition', 'Kauden vaihto estetty.', { esteet: e.esteet });
      (deps.loki || console).error('[kaudenVaihto] ' + seuraId + ': ' + (e && e.stack || e));
      throw new E('internal', 'Kauden vaihto epäonnistui. Aja uudelleen: ajo jatkuu siitä, mihin jäätiin.');
    }
  };
}

function luoFunktiot(functions, deps) {
  return { kaudenVaihto: functions.region('europe-west1').runWith({ enforceAppCheck: true, timeoutSeconds: 300, memory: '512MB' }).https.onCall(kasittelija(deps)) };
}

module.exports = { luoFunktiot, kasittelija, esikatsele, suorita, korjaaNimet, suunnittele, lataa, esteet, SALLITUT_ROOLIT, MERKKI };
