/* Seura-sivun Kauden vaihto (PR 1e-B2b). Globaalit (tila, naytaToast, tmHT, firebase) tulevat kuoresta. Logiikka palvelimella: callable `kaudenVaihto` (functions/kauden_vaihto.js);
   tämä tiedosto vain kerää valinnat ja näyttää esikatselun. Nimet vaihtuvat, TUNNISTEET EIVÄT. Näkyy vain vp / urheilutoimenjohtaja / SA (nav-nappi piilossa muilta; palvelin tarkistaa oikeuden). */
const KV_ROOLIT = 'vp,urheilutoimenjohtaja,superadmin,super_admin';   // ylätasolla vain tyhjät alkuarvot (S2a-vartija) → tila alustetaan _kvAlusta():ssa
const _kv = {};
function _kvAlusta() { if (!_kv.alustettu) Object.assign(_kv, { alustettu: true, kausi: null, rivit: [], esteet: [], maarat: null, valinta: {}, kasittelyssa: false, vahvista: false, ajastin: null }); }
function kvNakyy() { return KV_ROOLIT.split(',').indexOf(tila.rooli) >= 0; }
function _kvEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function _kvKaudet() { const n = new Date(), v = n.getFullYear(); return n.getMonth() >= 10 ? [v, v + 1] : [v]; }   // sama sääntö kuin palvelimella: kuluva vuosi, 1.11. alkaen myös seuraava
function _kvOletusKausi() { const k = _kvKaudet(); return k[k.length - 1]; }

async function _kvKutsu(toiminto, rivit) {
  try { if (tila.kayttaja) await tila.kayttaja.getIdToken(true); } catch (e) { /* jatketaan */ }
  const fn = firebase.app().functions('europe-west1').httpsCallable('kaudenVaihto', { timeout: 300000 });
  const r = await fn({ seuraId: tila.seuraId, kohdekausi: _kv.kausi, toiminto: toiminto, rivit: rivit });
  return r.data;
}
function _kvValitut() { return _kv.rivit.filter((r) => _kv.valinta[r.id] && _kv.valinta[r.id].valittu).map((r) => ({ id: r.id, nimi: (_kv.valinta[r.id].nimi || '').trim() })); }

function renderKaudenVaihto(alue) {
  _kvAlusta();
  if (!kvNakyy()) { alue.innerHTML = '<div class="tyhjaAlue">' + _kvEsc(tmHT('Ei oikeutta')) + '</div>'; return; }
  if (_kv.kausi == null) _kv.kausi = _kvOletusKausi();
  const kaudet = _kvKaudet();
  const KV_CSS = '@media (max-width:600px){.kvTaulu thead{display:none}.kvTaulu tbody tr{display:grid;grid-template-columns:44px 1fr;gap:4px 8px;padding:12px 14px}.kvTaulu tbody td{display:block;padding:0;border:none;grid-column:2}.kvTaulu tbody td:first-child{grid-column:1;grid-row:1 / span 4}.kvTaulu td[data-label]::before{content:attr(data-label) ": ";font-size:11px;color:var(--ink3)}.kvTaulu td:nth-child(3)::before{display:none}.kvTaulu td:nth-child(3) input{width:100%}}';   // yksi pino-asettelu kapealle näytölle (ei toista seura.css:n @media-lohkoa)
  alue.innerHTML = '<style>' + KV_CSS + '</style><div class="sivuOtsikko"><div class="sivuEyebrow">' + _kvEsc(tmHT('Joukkueet')) + '</div><div class="sivuH1">' + _kvEsc(tmHT('Kauden vaihto')) + '</div></div>'
    + '<div class="kortti"><div class="korttiHeader"><span class="korttiOtsikko">' + _kvEsc(tmHT('Kohdekausi')) + '</span>'
    + '<select class="kenttaInput" id="kvKausi" style="width:auto" onchange="kvVaihdaKausi(this.value)">' + kaudet.map((k) => '<option value="' + k + '"' + (k === _kv.kausi ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></div>'
    + '<div style="padding:14px 20px;font-size:13px;color:var(--ink2);line-height:1.5">' + _kvEsc(tmHT('Joukkueen nimen ikä päivitetään syntymävuodesta. Joukkueen tunniste ei muutu, joten pelaajat, valmentajat, jaksot ja tulevat tapahtumat pysyvät samassa joukkueessa. Menneet tapahtumat säilyttävät vanhan nimen.')) + '</div></div>'
    + '<div id="kvEsteet"></div><div class="kortti" id="kvTaulu"><div class="tyhjaAlue">' + _kvEsc(tmHT('Ladataan…')) + '</div></div><div id="kvToiminto"></div>';
  kvLataaEsikatselu(true);
}
function kvVaihdaKausi(v) { _kv.kausi = Number(v); _kv.valinta = {}; _kv.vahvista = false; kvLataaEsikatselu(true); }

async function kvLataaEsikatselu(alusta) {
  const taulu = document.getElementById('kvTaulu'); if (!taulu) return;
  try {
    const d = await _kvKutsu('esikatselu', alusta ? undefined : _kvValitut());
    if (alusta) {
      _kv.rivit = d.rivit; _kv.valinta = {};
      d.rivit.forEach((r) => { _kv.valinta[r.id] = { valittu: r.tila === 'ehdotus', nimi: r.tila === 'ehdotus' && r.ehdotus ? r.ehdotus : r.nimi, oletus: r.tila === 'ehdotus' && r.ehdotus ? r.ehdotus : r.nimi }; });
    }
    _kv.esteet = d.esteet || []; _kv.maarat = d.maarat || null; _kvPiirra(!alusta);
  } catch (e) {
    taulu.innerHTML = '<div class="tyhjaAlue">' + _kvEsc(tmHT('Esikatselu epäonnistui:')) + ' ' + _kvEsc((e && e.message) || e) + '</div>';
  }
}

function _kvEsteTeksti(e) {
  if (e.koodi === 'laskutus') return e.syy === 'sopimus_alkaen_virheellinen' ? tmHT('Laskutuksen sopimusasetukset ovat virheelliset. Ota yhteyttä TalentMasteriin.') : tmHT('Joulukuun laskutusraporttia ei ole vielä tallennettu. Nimiä ei vaihdeta ennen kuin se on tallennettu.') + ' (' + e.kk + ')';
  if (e.koodi === 'nimi_tunnisteen_paikalla') return tmHT('Joukkueen nimi on tunnisteen paikalla:') + ' ' + (e.pelaajia || 0) + ' ' + tmHT('pelaajalla') + ', ' + (e.henkiloita || 0) + ' ' + tmHT('henkilöllä') + '.';
  if (e.koodi === 'tapahtuma_nimi_tunnisteen_paikalla') return (e.tapahtumia || 0) + ' ' + tmHT('tulevassa tapahtumassa on vain joukkueen nimi. Ota yhteyttä TalentMasteriin.');
  if (e.koodi === 'tuplat') return tmHT('Lopputuloksessa olisi kaksi samannimistä joukkuetta:') + ' ' + (e.nimet || []).join(', ');
  return e.koodi;
}
function _kvTilaBadge(t) {
  if (t === 'ehdotus') return '<span class="badge ok">' + _kvEsc(tmHT('Ehdotus')) + '</span>';
  if (t === 'valmis') return '<span class="badge harmaa">' + _kvEsc(tmHT('Valmis')) + '</span>';
  if (t === 'tarkista') return '<span class="badge odottaa">' + _kvEsc(tmHT('Tarkista käsin')) + '</span>';
  return '<span class="badge harmaa">' + _kvEsc(tmHT('Ei ikää')) + '</span>';
}
function _kvPiirra(vainMuu) {   // vainMuu: esteet + esikatselu + nappi (taulukko jää ennalleen → kentän fokus säilyy kirjoittaessa)
  const est = document.getElementById('kvEsteet'), taulu = document.getElementById('kvTaulu'), toim = document.getElementById('kvToiminto'); if (!taulu) return;
  const korjaa = _kv.esteet.some((e) => e.koodi === 'nimi_tunnisteen_paikalla');
  est.innerHTML = _kv.esteet.length ? '<div class="kortti" style="border-color:var(--amber)"><div class="korttiHeader"><span class="korttiOtsikko" style="color:var(--amber)">' + _kvEsc(tmHT('Vaihto on estetty')) + '</span>'
    + (korjaa ? '<button class="toimNappi sininen" style="min-height:44px" onclick="kvKorjaaNimet()">' + _kvEsc(tmHT('Korjaa tunnisteiksi')) + '</button>' : '') + '</div><ul style="margin:0;padding:12px 20px 14px 36px;font-size:13px;color:var(--ink2);line-height:1.6">'
    + _kv.esteet.map((e) => '<li>' + _kvEsc(_kvEsteTeksti(e)) + '</li>').join('') + '</ul></div>' : '';
  const rivit = vainMuu ? '' : _kv.rivit.map((r) => {
    const v = _kv.valinta[r.id] || {}, ika = r.ikaryhmaEhdotus ? _kvEsc(r.ikaryhma) + ' → ' + _kvEsc(r.ikaryhmaEhdotus) : _kvEsc(r.ikaryhma || '—');
    return '<tr><td data-label="' + _kvEsc(tmHT('Valitse')) + '"><input type="checkbox" style="width:22px;height:22px" aria-label="' + _kvEsc(r.nimi) + '"' + (v.valittu ? ' checked' : '') + ' onchange="kvValitse(\'' + _kvEsc(r.id) + '\',this.checked)"></td>'
      + '<td data-label="' + _kvEsc(tmHT('Nykyinen nimi')) + '">' + _kvEsc(r.nimi) + '</td>'
      + '<td data-label="' + _kvEsc(tmHT('Uusi nimi')) + '"><input class="kenttaInput" style="min-height:44px;min-width:150px" value="' + _kvEsc(v.nimi) + '" maxlength="80" oninput="kvMuokkaa(\'' + _kvEsc(r.id) + '\',this.value)"></td>'
      + '<td data-label="' + _kvEsc(tmHT('Ikäryhmä')) + '">' + ika + '</td><td data-label="' + _kvEsc(tmHT('Tila')) + '">' + _kvTilaBadge(r.tila) + (r.tila === 'tarkista' ? '<div style="font-size:11px;color:var(--ink3)">' + _kvEsc(tmHT('Kirjoita nimi itse ja valitse rivi')) + '</div>' : '') + '</td></tr>';
  }).join('');
  if (!vainMuu) taulu.innerHTML = '<div class="korttiHeader"><span class="korttiOtsikko">' + _kvEsc(tmHT('Seuran joukkueet')) + '</span><span class="korttiMaara">' + _kv.rivit.length + '</span></div>'
    + '<div style="overflow-x:auto"><table class="kvTaulu"><thead><tr><th></th><th>' + _kvEsc(tmHT('Nykyinen nimi')) + '</th><th>' + _kvEsc(tmHT('Uusi nimi')) + '</th><th>' + _kvEsc(tmHT('Ikäryhmä')) + '</th><th>' + _kvEsc(tmHT('Tila')) + '</th></tr></thead><tbody>' + rivit + '</tbody></table></div>';
  const m = _kv.maarat, n = _kvValitut().length, voi = !_kv.esteet.length && n > 0 && !_kv.kasittelyssa;
  toim.innerHTML = '<div class="kortti"><div class="korttiHeader"><span class="korttiOtsikko">' + _kvEsc(tmHT('Esikatselu')) + '</span></div><div style="padding:12px 20px;font-size:13px;color:var(--ink2);line-height:1.6">'
    + (m ? _kvEsc(tmHT('Päivittyy:')) + ' <b>' + m.joukkueita + '</b> ' + _kvEsc(tmHT('joukkuetta')) + ', <b>' + m.pelaajia + '</b> ' + _kvEsc(tmHT('pelaajan tiedot')) + ', <b>' + m.henkiloita + '</b> ' + _kvEsc(tmHT('henkilön tiedot')) + ', <b>' + m.tapahtumia + '</b> ' + _kvEsc(tmHT('tulevaa tapahtumaa')) : '')
    + '</div><div style="padding:0 20px 18px"><button class="lisaaNappi" style="min-height:44px" id="kvSuoritaNappi"' + (voi ? '' : ' disabled style="min-height:44px;opacity:.5;cursor:not-allowed"') + ' onclick="kvSuorita()">'
    + _kvEsc(_kv.vahvista ? tmHT('Vahvista: vaihda') + ' ' + n + ' ' + tmHT('joukkuetta') : tmHT('Vaihda kausi') + ' (' + n + ')') + '</button></div></div>';
}
function kvValitse(id, valittu) { (_kv.valinta[id] = _kv.valinta[id] || {}).valittu = valittu; _kv.vahvista = false; _kvPiirra(true); _kvPaivitaEsikatseluViiveella(); }
function kvMuokkaa(id, arvo) { const v = (_kv.valinta[id] = _kv.valinta[id] || {}); v.nimi = arvo; if (arvo.trim() !== v.oletus) { v.valittu = true; const cb = document.querySelector('input[type=checkbox][onchange*="\'' + id + '\'"]'); if (cb) cb.checked = true; } _kv.vahvista = false; _kvPiirra(true); _kvPaivitaEsikatseluViiveella(); }
function _kvPaivitaEsikatseluViiveella() { clearTimeout(_kv.ajastin); _kv.ajastin = setTimeout(async () => { await kvLataaEsikatselu(false); }, 450); }

async function kvKorjaaNimet() {
  try { const r = await _kvKutsu('korjaa_nimet'); naytaToast(tmHT('Tunnisteet korjattu:') + ' ' + r.pelaajia + ' + ' + r.henkiloita, 'ok'); await kvLataaEsikatselu(false); }
  catch (e) { naytaToast(tmHT('Korjaus epäonnistui:') + ' ' + ((e && e.message) || e), 'virhe'); }
}
async function kvSuorita() {
  if (_kv.kasittelyssa) return;
  if (!_kv.vahvista) { _kv.vahvista = true; _kvPiirra(true); return; }   // kaksivaiheinen vahvistus (ei selaimen dialogia)
  _kv.kasittelyssa = true; _kvPiirra(true);
  try {
    const r = await _kvKutsu('suorita', _kvValitut());
    naytaToast(tmHT('Kauden vaihto valmis:') + ' ' + r.joukkueita + ' ' + tmHT('joukkuetta'), 'ok');
    _kv.vahvista = false; _kv.kasittelyssa = false;
    try { const snap = await db.collection('seurat').doc(tila.seuraId).collection('joukkueet').get(); tila.joukkueet = snap.docs.map((d) => Object.assign({ id: d.id }, d.data())); } catch (e) { /* lista päivittyy seuraavalla latauksella */ }
    await kvLataaEsikatselu(true);
  } catch (e) {
    _kv.kasittelyssa = false; _kv.vahvista = false;
    const d = e && e.details && e.details.esteet; if (d) { _kv.esteet = d; naytaToast(tmHT('Vaihto on estetty'), 'virhe'); } else naytaToast(tmHT('Kauden vaihto keskeytyi. Aja uudelleen: ajo jatkuu siitä, mihin jäätiin.'), 'virhe');
    _kvPiirra(true);
  }
}
