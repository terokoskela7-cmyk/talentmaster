#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
parse_oma_versio.py — I1: teknis-taktinen curriculum (OMA_VERSIO md) → lib/tm_teknistaktiset.js

Lukee kanoniset OMA_VERSIO-md:t (docs/data/OMA_VERSIO_*.md + cue-pankki) + valinnaisen
Excel-Harjoitepankin → generoi lib/tm_teknistaktiset.js (SSOT, DATAMALLI_TEKNISTAKTINEN.md §3).

Periaate (§15/§30): md = LÄHDE, lib = TOTUUS KOODISSA. Ei kovakoodattua curriculum-sisältöä —
kaikki rivi-/regexpohjaisesti md:stä. Idempotentti; aja uudelleen kun curriculum päivittyy.

Rakenne:  TM_TT_PELIPAIKAT · TM_TT_PELIMUODOT · TM_TT_ASTEIKKO (1–3, EI 1/3/5, §0a) ·
          TM_TT_YOUTH (14) · TM_TT_FUNDAMENTIT (7 pelipaikkaa) · TM_TT_JOUKKUE (17) ·
          TM_TT_HARJOITTEET · TM_TT_KYTKENTA · apurit tmTtItems/tmTtVaihe/tmTtKysymykset/
          tmTtHarjoitteet/tmTtNorm5.  Kieli suomi (§0c). Suomalaiskoodit T/LP/KK/KY/KH/LA/MV (§0).

Ajo:  python3 docs/data/parse_oma_versio.py

SV-KÄÄNNÖS (i18n): tämä skripti kirjoittaa VAIN lib/tm_teknistaktiset.js. Ruotsinnokset asuvat
erillisessä sidecarissa lib/tm_teknistaktiset_sv.js (scripts/i18n_curriculum.cjs yhdista --sidecar),
joten regenerointi EI pyyhi niitä — mutta jos regenerointi lisää tai muuttaa curriculum-avaimia,
sidecar vanhenee hiljaa (puuttuva avain → fi-fallback ruotsinkielisessä näkymässä, ei virhettä).
tests/i18n_curriculum_sidecar.test.js punaa tällöin: aja käännösputki uusille avaimille ja merge
sidecar uudelleen. Curriculum-dataan EI lisätä _sv-kenttiä — lib pysyy kielineutraalina.
"""

import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = HERE
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "lib", "tm_teknistaktiset.js")

WARN = []


def warn(msg):
    WARN.append(msg)
    sys.stderr.write("  ⚠ " + msg + "\n")


def read(path):
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as f:
        return f.read()


# ── Pelipaikkametadata (§0 suomalaiskoodit + numeroaliakset). Kiinteä taksonomia, ei curriculum-sisältöä. ──
PELIPAIKAT = {
    "MV": {"nimi": "Maalivahti", "numerot": [1]},
    "LP": {"nimi": "Laitapuolustaja", "numerot": [2, 3]},
    "T":  {"nimi": "Toppari", "numerot": [4, 5]},
    "KK": {"nimi": "Keskikenttäpelaaja", "numerot": [6, 8]},
    "KY": {"nimi": "Kymppi", "numerot": [10]},
    "LA": {"nimi": "Laituri", "numerot": [7, 11]},
    "KH": {"nimi": "Keskushyökkääjä", "numerot": [9]},
}
PELIPAIKKAKOODIT = list(PELIPAIKAT.keys())

PELIMUODOT = ["3v3", "5v5", "8v8", "11v11"]

ASTEIKKO = {"max": 3, "tasot": {1: "Ei näy pelissä", 2: "Näkyy ohjatusti", 3: "Näkyy itsenäisesti"}}

# Joukkue-ryhmäotsikko → ryhmäkoodi
JOUKKUE_RYHMA = {
    "JOUKKUEEN HYÖKKÄÄMINEN": "hyokkays",
    "JOUKKUEEN PUOLUSTAMINEN": "puolustus",
    "TILANTEENVAIHDOT": "siirtyma",
    "ERIKOISTILANTEET": "erikoistilanne",
}


def avain(koodi):
    """Koodi → lib-avain (T-P1 → t_p1, Y-H0 → y_h0, J-H1 → j_h1)."""
    return koodi.lower().replace("-", "_")


def faasi_koodista(koodi):
    """Toinen kirjain P/H → puolustus/hyokkays (yksilö + pelipaikka)."""
    m = re.match(r"^[A-Z]{1,2}-([PH])", koodi)
    if not m:
        return None
    return "puolustus" if m.group(1) == "P" else "hyokkays"


def pelimuodot_rivista(teksti):
    """Poimi pelimuodot ('5v5 → 11v11' / '8v8') tekstirivistä → järjestetty lista TM_TT_PELIMUODOT:sta."""
    loydetyt = re.findall(r"\d+v\d+", teksti or "")
    # säilytä esiintymisjärjestys, uniikit, vain viralliset
    ulos = []
    for pm in loydetyt:
        if pm in PELIMUODOT and pm not in ulos:
            ulos.append(pm)
    return ulos


def koodit_rivista(teksti):
    """Poimi pelipaikka-/yksilökoodit (T-H1, LP-H2, Y-H0, MV-H1/H2, T-H1b) → normalisoitu lista.
    Purkaa 'MV-H1/H2' → ['MV-H1','MV-H2'] ja strippaa alakirjaimet (T-H1b → T-H1)."""
    ulos = []
    if not teksti:
        return ulos
    # perusmuoto PREFIX-XN, jonka perässä voi olla /N /Nx alakirjaimineen
    for m in re.finditer(r"\b([A-Z]{1,2})-([PHSE])(\d+)([a-z]?)((?:/[A-Z]?[PHSE]?\d+[a-z]?)*)", teksti):
        pfx, faas, num = m.group(1), m.group(2), m.group(3)
        base = pfx + "-" + faas + num
        if base not in ulos:
            ulos.append(base)
        # jatko-osat '/H2' tai '/2'
        for lisa in re.findall(r"/([A-Z]{1,2}-)?([PHSE])?(\d+)[a-z]?", m.group(5) or ""):
            lf = lisa[1] or faas
            koodi = pfx + "-" + lf + lisa[2]
            if koodi not in ulos:
                ulos.append(koodi)
    return ulos


def parse_kpi_taulukko(lines, i):
    """Lue KPI-taulukko rivistä i alkaen: '| a | teksti |'. Palauta (kpi-lista, seuraava_i)."""
    kpi = []
    n = len(lines)
    while i < n:
        line = lines[i].strip()
        if line.startswith("|"):
            m = re.match(r"^\|\s*([a-z])\s*\|\s*(.+?)\s*\|\s*$", line)
            if m:
                kpi.append({"koodi": m.group(1), "teksti": m.group(2).strip()})
                i += 1
                continue
            # header/separator (| KPI | / |---|) → ohita
            if re.match(r"^\|\s*(KPI|:?-+:?)\s*\|", line) or re.match(r"^\|[\s:-]+\|", line):
                i += 1
                continue
            # muu taulukkorivi (esim. MUUTOSLOKI) → taulukko loppui tämän teeman osalta
            break
        elif line == "":
            i += 1
            continue
        else:
            break
    return kpi, i


def parse_pelitilanne(line):
    m = re.match(r"^\*Pelitilanne:\s*(.+?)\*\s*$", line.strip())
    return m.group(1).strip() if m else None


# ─────────────────────────────────────────────────────────────────────────────
# YKSILÖVAIHE (youth) — 14 konseptia + painotus/pelimuoto/jatkuu + konseptipelit + silta
# ─────────────────────────────────────────────────────────────────────────────
def parse_youth(teksti):
    youth = []
    konseptipelit = {}
    lines = teksti.split("\n")
    i, n = 0, len(lines)
    cur_dim = None
    silta_alkoi = False
    while i < n:
        line = lines[i]
        s = line.strip()
        if s.startswith("## "):
            otsikko = s[3:].strip().upper()
            if otsikko.startswith("HYÖKKÄÄMINEN"):
                cur_dim = "hyokkays"
            elif otsikko.startswith("PUOLUSTAMINEN"):
                cur_dim = "puolustus"
            elif otsikko.startswith("SILTA") or otsikko.startswith("KONSEPTIPELIT") or otsikko.startswith("MUUTOSLOKI"):
                silta_alkoi = True
                cur_dim = None
            i += 1
            continue
        m = re.match(r"^### (Y-[HP]\d+):\s*(.+?)\s*$", s)
        if m and not silta_alkoi:
            koodi, nimi = m.group(1), m.group(2).strip()
            # etsi pelitilanne, kpi, painotusrivi tähän teemablokkiin
            j = i + 1
            pelitilanne, painotus, pelimuoto, jatkuu, ika = None, None, [], [], None
            kpi = []
            while j < n:
                sj = lines[j].strip()
                if sj.startswith("### ") or sj.startswith("## "):
                    break
                pt = parse_pelitilanne(sj)
                if pt:
                    pelitilanne = pt
                    j += 1
                    continue
                if sj.startswith("| "):
                    kpi, j = parse_kpi_taulukko(lines, j)
                    continue
                pm = re.match(r"^\*Painotus:\s*(.+?)\*\s*$", sj)
                if pm:
                    blob = pm.group(1)
                    painotus = blob.split("Pelimuoto")[0].strip().rstrip(".").strip()
                    pelimuoto = pelimuodot_rivista(blob)
                    jm = re.search(r"Jatkuu:\s*(.+)$", blob)
                    if jm:
                        jatkuu = koodit_rivista(jm.group(1))
                    ika = ika_painotuksesta(blob)
                    j += 1
                    continue
                j += 1
            youth.append({
                "avain": avain(koodi), "koodi": koodi, "nimi": nimi, "dim": cur_dim,
                "faasi": faasi_koodista(koodi), "pelitilanne": pelitilanne or "",
                "pelimuoto": pelimuoto, "ika": ika, "kpi": kpi, "kysymykset": [],
                "painotus": painotus or "", "jatkuu": jatkuu,
            })
            i = j
            continue
        i += 1

    # PELAAJAN KIELI -taulukko (Vaihe 4b §7.22) ERISTETÄÄN TÄYSIN omaan passiin: sen 2-sarakkeiset rivit
    # (| Y-H0 | miksi |) EIVÄT saa valua konseptipeli/pelimuoto-poimintaan. Juurisyy: 3-sarakeregexin
    # `\s*` matchaa myös rivinvaihdon → 2-sarakerivit parittuvat (Y-H0+Y-H1 → konseptipeli=miksi,
    # pelimuoto="| Y-H1 |") ja ylikirjoittavat oikean arvon. Rajaus: "## PELAAJAN KIELI" → seuraava ##.
    pk_m = re.search(r"^##\s*PELAAJAN KIELI.*?(?=^##\s|\Z)", teksti, re.M | re.S)
    pk_teksti = pk_m.group(0) if pk_m else ""
    teksti_ilman_pk = teksti.replace(pk_teksti, "\n") if pk_teksti else teksti

    # KONSEPTIPELIT-taulukko (youth harjoitepankki): | Y-H0 | peli | pelimuoto | (3 saraketta) —
    # VAIN alkuperäisistä konseptilohkoista (ilman PELAAJAN KIELI -taulukkoa).
    for m in re.finditer(r"^\|\s*(Y-[HP]\d+)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*$", teksti_ilman_pk, re.M):
        koodi, peli, pm = m.group(1), m.group(2).strip(), m.group(3).strip()
        konseptipelit[koodi] = {"konseptipeli": peli, "pelimuoto": pm}
    # PELAAJAN KIELI -taulukko: | Y-H0 | miksi auttaa | (2 saraketta) → pelaaja_miksi (vain eristetystä osiosta)
    pmiksi = {}
    for m in re.finditer(r"^\|\s*(Y-[HP]\d+)\s*\|\s*(.+?)\s*\|\s*$", pk_teksti, re.M):
        pmiksi[m.group(1)] = re.sub(r"\s+", " ", m.group(2).strip())
    for y in youth:
        y["pelaaja_miksi"] = pmiksi.get(y["koodi"], "")
    return youth, konseptipelit


def ika_painotuksesta(blob):
    """Johda ikähaarukka painotustekstistä (perusvaihe 6–9 / yhteispelivaihe 10–14 / pelipaikkavaihe U15→)."""
    b = blob.lower()
    # eksplisiittiset ikäluvut painotuksessa (esim. '10–13', '12–14')
    m = re.search(r"(\d{1,2})\s*[–-]\s*(\d{1,2})", b)
    if m:
        return [int(m.group(1)), int(m.group(2))]
    if "perusvaihe" in b and "yhteispeli" in b:
        return [6, 14]
    if "perusvaihe" in b:
        return [6, 9]
    if "yhteispeli" in b:
        return [10, 14]
    if "pelipaikkavaihe" in b or "u15" in b:
        return [15, 19]
    return None


# ─────────────────────────────────────────────────────────────────────────────
# PELIPAIKKAFUNDAMENTIT — 7 tiedostoa, teemat X-P#/X-H# + KPI
# ─────────────────────────────────────────────────────────────────────────────
def parse_pelipaikka(teksti):
    """Palauta {pelipaikkakoodi: [teema, …]} yhdestä pelipaikkatiedostosta."""
    ulos = {}
    lines = teksti.split("\n")
    i, n = 0, len(lines)
    while i < n:
        s = lines[i].strip()
        m = re.match(r"^### ([A-Z]{1,2}-[PH]\d+):\s*(.+?)\s*$", s)
        if m:
            koodi, nimi = m.group(1), m.group(2).strip()
            pfx = koodi.split("-")[0]
            if pfx not in PELIPAIKKAKOODIT:
                i += 1
                continue
            j = i + 1
            pelitilanne, kpi = None, []
            while j < n:
                sj = lines[j].strip()
                if sj.startswith("### ") or sj.startswith("## "):
                    break
                pt = parse_pelitilanne(sj)
                if pt:
                    pelitilanne = pt
                    j += 1
                    continue
                if sj.startswith("| "):
                    kpi, j = parse_kpi_taulukko(lines, j)
                    continue
                j += 1
            ulos.setdefault(pfx, []).append({
                "avain": avain(koodi), "koodi": koodi, "nimi": nimi,
                "faasi": faasi_koodista(koodi), "pelitilanne": pelitilanne or "",
                "kpi": kpi, "kysymykset": [], "harjoitteet": [],
            })
            i = j
            continue
        i += 1
    return ulos


# ─────────────────────────────────────────────────────────────────────────────
# JOUKKUETAKTISET — 17 teemaa + cue + konseptipeli + kytkentä (yksilö + pelipaikat)
# ─────────────────────────────────────────────────────────────────────────────
def parse_joukkue(teksti):
    joukkue = []
    lines = teksti.split("\n")
    i, n = 0, len(lines)
    cur_ryhma = None
    kytkenta_alkoi = False
    while i < n:
        s = lines[i].strip()
        if s.startswith("## "):
            otsikko = s[3:].strip().upper()
            if otsikko.startswith("KYTKENTÄMATRIISI"):
                kytkenta_alkoi = True
            cur_ryhma = JOUKKUE_RYHMA.get(otsikko, cur_ryhma if not kytkenta_alkoi else None)
            i += 1
            continue
        m = re.match(r"^### (J-[HPSE]\d+):\s*(.+?)\s*$", s)
        if m and not kytkenta_alkoi:
            koodi, nimi = m.group(1), m.group(2).strip()
            j = i + 1
            pelitilanne, kpi = None, []
            kysymykset, konseptipeli, yksilo, pelipaikat, pelimuoto = [], "", [], [], []
            while j < n:
                sj = lines[j].strip()
                if sj.startswith("### ") or sj.startswith("## "):
                    break
                pt = parse_pelitilanne(sj)
                if pt:
                    pelitilanne = pt
                    j += 1
                    continue
                if re.match(r"^\|\s*[a-z]\s*\|", sj) or re.match(r"^\|\s*KPI\s*\|", sj) or re.match(r"^\|[\s:-]+\|", sj):
                    if not kpi:
                        kpi, j = parse_kpi_taulukko(lines, j)
                        continue
                pm = re.match(r"^\*Painotus:\s*(.+?)\*\s*$", sj)
                if pm:
                    pelimuoto = pelimuodot_rivista(pm.group(1))
                    j += 1
                    continue
                ym = re.match(r"^\*Yksilökonseptit:\s*(.+?)\*\s*$", sj)
                if ym:
                    blob = ym.group(1)
                    yksilo = [c for c in koodit_rivista(blob) if c.startswith("Y-")]
                    pm2 = re.search(r"Pelipaikkavaihe:\s*(.+)$", blob)
                    if pm2:
                        pelipaikat = [c for c in koodit_rivista(pm2.group(1)) if not c.startswith("Y-")]
                    j += 1
                    continue
                cm = re.match(r"^\*\*Cue:\*\*\s*(.+?)\s*$", sj)
                if cm:
                    kysymykset = jaa_kysymykset(cm.group(1))
                    j += 1
                    continue
                km = re.match(r"^\*\*Konseptipeli:\*\*\s*(.+?)\s*$", sj)
                if km:
                    konseptipeli = re.sub(r"\s+", " ", km.group(1).replace("*", "").strip())
                    j += 1
                    continue
                j += 1
            joukkue.append({
                "avain": avain(koodi), "koodi": koodi, "nimi": nimi, "ryhma": cur_ryhma,
                "pelitilanne": pelitilanne or "", "pelimuoto": pelimuoto, "kpi": kpi,
                "kysymykset": kysymykset, "konseptipeli": konseptipeli,
                "yksilo": yksilo, "pelipaikat": pelipaikat,
            })
            i = j
            continue
        i += 1
    return joukkue


def jaa_kysymykset(teksti):
    """'1. kysymys? 2. toinen? 3. kolmas?' → ['kysymys?', 'toinen?', 'kolmas?']."""
    osat = re.split(r"\s*\d+\.\s+", teksti)
    return [re.sub(r"\s+", " ", o).strip() for o in osat if o.strip()]


# ─────────────────────────────────────────────────────────────────────────────
# CUE-PANKKI (pelipaikat) — '**T-P1 Nimi**' + numeroidut kysymykset seuraavalla rivillä
# ─────────────────────────────────────────────────────────────────────────────
def parse_cue_pankki(teksti):
    cues = {}
    lines = teksti.split("\n")
    i, n = 0, len(lines)
    while i < n:
        s = lines[i].strip()
        m = re.match(r"^\*\*([A-Z]{1,2}-[PH]\d+)\b.*\*\*\s*$", s)
        if m:
            koodi = m.group(1)
            # kysymykset voivat olla tällä rivillä (harvoin) tai seuraavilla numeroituina/rivi
            blob = ""
            j = i + 1
            while j < n:
                sj = lines[j].strip()
                if sj.startswith("**") or sj.startswith("## ") or sj.startswith("### "):
                    break
                if sj:
                    blob += " " + sj
                j += 1
            cues[koodi] = jaa_kysymykset(blob)
            i = j
            continue
        # vaihtoehtoinen muoto: '- **T-P1 Nimi:** 1) k? 2) k?'
        m2 = re.match(r"^-\s*\*\*([A-Z]{1,2}-[PH]\d+)\b[^:]*:\*\*\s*(.+?)\s*$", s)
        if m2:
            cues[m2.group(1)] = jaa_kysymykset_sulkumuoto(m2.group(2))
            i += 1
            continue
        i += 1
    return cues


def jaa_kysymykset_sulkumuoto(teksti):
    """'1) k? 2) k? 3) k?' → lista."""
    osat = re.split(r"\s*\d+\)\s+", teksti)
    return [re.sub(r"\s+", " ", o).strip() for o in osat if o.strip()]


# ─────────────────────────────────────────────────────────────────────────────
# JS-serialisointi
# ─────────────────────────────────────────────────────────────────────────────
def js(obj, indent=0):
    """Deterministinen JSON→JS (suomi utf-8 säilyy; avaimet lainausmerkeissä)."""
    return json.dumps(obj, ensure_ascii=False, indent=2)


def build_js(youth, fundamentit, joukkue, harjoitteet, kytkenta):
    L = []
    L.append("// tm_teknistaktiset.js — GENEROITU (docs/data/parse_oma_versio.py). ÄLÄ MUOKKAA KÄSIN.")
    L.append("// Lähde: OMA_VERSIO-curriculum (docs/data/OMA_VERSIO_*.md). Aja parseri uudelleen kun curriculum päivittyy.")
    L.append("// §0a kanoninen · §0c suomi · suomalaiskoodit (T/LP/KK/KY/KH/LA/MV) · KPI-arviointi 1–3 (EI 1/3/5).")
    L.append("")
    L.append("var TM_TT_PELIPAIKAT = " + js(PELIPAIKAT) + ";")
    L.append("var TM_TT_PELIMUODOT = " + js(PELIMUODOT) + ";")
    L.append("var TM_TT_ASTEIKKO = " + js(ASTEIKKO) + ";")
    L.append("")
    L.append("var TM_TT_YOUTH = " + js(youth) + ";")
    L.append("")
    L.append("var TM_TT_FUNDAMENTIT = " + js(fundamentit) + ";")
    L.append("")
    L.append("var TM_TT_JOUKKUE = " + js(joukkue) + ";")
    L.append("")
    L.append("var TM_TT_HARJOITTEET = " + js(harjoitteet) + ";")
    L.append("")
    L.append("var TM_TT_KYTKENTA = " + js(kytkenta) + ";")
    L.append("")
    # ── Apurit ──
    L.append(r"""
// ── Apurit (§26/§30) ──
// tmTtNorm5: KPI-taso 1–3 → 5D/IDP-skaala 1–5 (1→1, 2→3, 3→5). EI muuta arviointiasteikkoa (§0a).
function tmTtNorm5(taso) {
  if (taso == null || isNaN(taso)) return null;
  var t = Math.max(1, Math.min(3, Number(taso)));
  return (t - 1) * 2 + 1;
}

// tmTtVaihe: pelaajan teknis-taktinen vaihe iästä/pelipaikasta. 'perus'|'yhteispeli'|'silta'|'pelipaikka'.
function tmTtVaihe(p) {
  p = p || {};
  if (p.tt_vaihe) return p.tt_vaihe;
  var ika = p.ika;
  if (ika == null && p.syntymaVuosi != null) {   // syntymaVuosi voittaa (kronologinen ikäluokka)
    var v = (p.nyt_vuosi || new Date().getFullYear());
    ika = v - p.syntymaVuosi;
  }
  // §26 joukkuenimi-fallback (sama regex kuin normiIka): 'SJK P15' → 15. Bio-ikä (PHV) pidetään erillään.
  if (ika == null && p.joukkue) {
    var jm = String(p.joukkue).match(/\b([PTU])\s?(\d{1,2})\b/i);
    if (jm) ika = parseInt(jm[2], 10);
  }
  if (ika == null) return 'yhteispeli';
  if (ika <= 9) return 'perus';        // §0a: ≤9 perus · 10–13 yhteispeli · 14 silta/pelipaikka · ≥15 pelipaikka
  if (ika <= 13) return 'yhteispeli';
  // I3a §C.3 — pelipaikkaportti joustavaksi: aikainen erikoistuja (pelipaikka asetettu) avaa pelipaikkavaiheen jo U14;
  // ilman pelipaikkaa U14 = silta. U15+ = pelipaikka viimeistään (standardi). Ei kovaa katkaisua.
  if (ika <= 14) return (p.tt_positio_aktiivinen || p.positio) ? 'pelipaikka' : 'silta';
  return 'pelipaikka';
}

// tmTtItems: vaihe-gating → arvioitavat teemat. Perus/yhteispeli/silta = 14 youth; pelipaikka = youth + aktiivisen pelipaikan fundamentit.
function tmTtItems(pelaaja) {
  var vaihe = tmTtVaihe(pelaaja || {});
  if (vaihe !== 'pelipaikka') return TM_TT_YOUTH.slice();
  var pos = (pelaaja && (pelaaja.tt_positio_aktiivinen || pelaaja.positio)) || null;
  var fund = (pos && TM_TT_FUNDAMENTIT[pos]) ? TM_TT_FUNDAMENTIT[pos] : [];
  return TM_TT_YOUTH.slice().concat(fund);
}

// tmTtKysymykset: teeman avaimen (t_p1 / y_h0 / j_h1) kysymykset (cue). [] jos ei lähdettä.
function tmTtKysymykset(avainTaiKoodi) {
  var a = String(avainTaiKoodi || '').toLowerCase().replace(/-/g, '_');
  var kaikki = TM_TT_YOUTH.concat(TM_TT_JOUKKUE);
  for (var i = 0; i < kaikki.length; i++) if (kaikki[i].avain === a) return kaikki[i].kysymykset || [];
  for (var pos in TM_TT_FUNDAMENTIT) {
    var arr = TM_TT_FUNDAMENTIT[pos];
    for (var j = 0; j < arr.length; j++) if (arr[j].avain === a) return arr[j].kysymykset || [];
  }
  return [];
}

// tmTtHarjoitteet: teeman harjoitteet (youth konseptipeli tai pelipaikka Excel-harjoite). [] jos ei.
function tmTtHarjoitteet(avainTaiKoodi) {
  var koodi = String(avainTaiKoodi || '').toUpperCase().replace(/_/g, '-');
  var h = TM_TT_HARJOITTEET[koodi];
  if (!h) return [];
  return Array.isArray(h) ? h : [h];
}

// I3a §E — harjoitesuodatus tägeillä/jalalla. Harjoitteille valinnaiset additiiviset kentät:
//   `tagit:['placement'|'power'|'first-time'|'variety'…]` + `jalka:['dominoiva'|'heikompi'|'molemmat']`.
// opts.tagit/opts.jalka → priorisoi osuvat harjoitteet; tägitön sisältö säilyy fallbackina (EI rikkoudu ilman tägejä).
// Resolver (tm_kehityspolku) antaa Y-H9 + harjoite_tagit → harjoitevalinta kutsuu tätä. Sisällön tägitys = erillinen sisältötyö.
function tmTtHarjoitteetSuodata(avainTaiKoodi, opts) {
  opts = opts || {};
  var kaikki = tmTtHarjoitteet(avainTaiKoodi);
  if (!kaikki.length) return kaikki;
  var tagit = (opts.tagit && opts.tagit.length) ? opts.tagit : null;
  var jalka = opts.jalka || null;
  if (!tagit && !jalka) return kaikki;
  var osuu = kaikki.filter(function (h) {
    var okTag = !tagit || (Array.isArray(h.tagit) && h.tagit.some(function (t) { return tagit.indexOf(t) >= 0; }));
    var okJalka = !jalka || jalka === 'molemmat' || (Array.isArray(h.jalka) && (h.jalka.indexOf(jalka) >= 0 || h.jalka.indexOf('molemmat') >= 0));
    return okTag && okJalka;
  });
  return osuu.length ? osuu : kaikki;   // ei tägitettyä osumaa → koko lista (graceful §E)
}

// tmTtPelaaja (Vaihe 4b §0b/§7.22): PELAAJATURVALLINEN konsepti — { otsikko, mika, miksi, cue, koe }.
// EI KOSKAAN kriteerejä/KPI-listaa/tasolukuja pelaajapinnalle. cue = 1 kysymys; koe = 1 harjoitteen lyhyt nimi.
function _ttKonseptipeliNimi(teksti) {
  if (!teksti) return '';
  var s = String(teksti).split(':')[0].split('–')[0].split('(')[0].trim();
  return s.length > 42 ? s.slice(0, 42).trim() : s;   // vain nimi, ei ohjeteksti-tulvaa
}
function tmTtPelaaja(avainTaiKoodi) {
  var a = String(avainTaiKoodi || '').toLowerCase().replace(/-/g, '_');
  var item = null, i, pos, arr, j;
  for (i = 0; i < TM_TT_YOUTH.length; i++) { if (TM_TT_YOUTH[i].avain === a) { item = TM_TT_YOUTH[i]; break; } }
  if (!item) { for (pos in TM_TT_FUNDAMENTIT) { arr = TM_TT_FUNDAMENTIT[pos]; for (j = 0; j < arr.length; j++) { if (arr[j].avain === a) { item = arr[j]; break; } } if (item) break; } }
  if (!item) return null;
  var cue = (item.kysymykset && item.kysymykset.length) ? item.kysymykset[0] : '';
  var koe = '';
  var h = TM_TT_HARJOITTEET[item.koodi];
  if (h) { var hh = Array.isArray(h) ? h[0] : h; koe = hh.konseptipeli ? _ttKonseptipeliNimi(hh.konseptipeli) : (hh.teema || ''); }
  var miksi = item.pelaaja_miksi || '';
  if (!miksi) miksi = item.pelitilanne ? ('Kun opit tämän, pelaat paremmin juuri tässä tilanteessa.') : '';   // graceful fallback (pelipaikkateemat)
  return { otsikko: item.nimi, mika: item.pelitilanne || '', miksi: miksi, cue: cue, koe: koe };
}
""")
    L.append("")
    L.append("// ── Vienti: selain-globaalit + module.exports (Vitest) ──")
    L.append("var TM_TT_API = {")
    L.append("  TM_TT_PELIPAIKAT: TM_TT_PELIPAIKAT, TM_TT_PELIMUODOT: TM_TT_PELIMUODOT, TM_TT_ASTEIKKO: TM_TT_ASTEIKKO,")
    L.append("  TM_TT_YOUTH: TM_TT_YOUTH, TM_TT_FUNDAMENTIT: TM_TT_FUNDAMENTIT, TM_TT_JOUKKUE: TM_TT_JOUKKUE,")
    L.append("  TM_TT_HARJOITTEET: TM_TT_HARJOITTEET, TM_TT_KYTKENTA: TM_TT_KYTKENTA,")
    L.append("  tmTtNorm5: tmTtNorm5, tmTtVaihe: tmTtVaihe, tmTtItems: tmTtItems,")
    L.append("  tmTtKysymykset: tmTtKysymykset, tmTtHarjoitteet: tmTtHarjoitteet, tmTtHarjoitteetSuodata: tmTtHarjoitteetSuodata, tmTtPelaaja: tmTtPelaaja")
    L.append("};")
    L.append("if (typeof module !== 'undefined' && module.exports) module.exports = TM_TT_API;")
    L.append("if (typeof window !== 'undefined') { for (var _k in TM_TT_API) { try { window[_k] = TM_TT_API[_k]; } catch (e) {} } }")
    L.append("")
    return "\n".join(L)


# ─────────────────────────────────────────────────────────────────────────────
def main():
    sys.stderr.write("parse_oma_versio.py — teknis-taktinen curriculum → lib/tm_teknistaktiset.js\n")

    # 1) Youth + konseptipelit
    yt = read(os.path.join(DATA, "OMA_VERSIO_Yksilovaihe_ja_silta.md"))
    if not yt:
        sys.exit("KRIITTINEN: OMA_VERSIO_Yksilovaihe_ja_silta.md puuttuu")
    youth, konseptipelit = parse_youth(yt)
    if len(youth) != 14:
        warn("Youth-konsepteja %d (odotus 14)" % len(youth))

    # 2) Pelipaikkafundamentit (7 tiedostoa)
    tiedostot = [f for f in os.listdir(DATA) if re.match(r"^OMA_VERSIO_.*\.md$", f)]
    fundamentit = {k: [] for k in PELIPAIKKAKOODIT}
    for f in tiedostot:
        low = f.lower()
        if "joukkuetaktiset" in low or "kysymyspankki" in low or "yksilovaihe" in low:
            continue
        t = read(os.path.join(DATA, f))
        osat = parse_pelipaikka(t)
        for pos, teemat in osat.items():
            fundamentit[pos].extend(teemat)
    for pos in PELIPAIKKAKOODIT:
        if not fundamentit[pos]:
            warn("Pelipaikalla %s ei teemoja (tiedosto puuttuu?)" % pos)

    # 3) Cue-pankki → liitä pelipaikkafundamentteihin (1:1)
    cue = read(os.path.join(DATA, "OMA_VERSIO_Kysymyspankki_pelipaikat.md")) or read(os.path.join(DATA, "kysymyspankki_pelipaikat.md"))
    cues = parse_cue_pankki(cue) if cue else {}
    fund_koodit = set()
    for pos in PELIPAIKKAKOODIT:
        for teema in fundamentit[pos]:
            fund_koodit.add(teema["koodi"])
            teema["kysymykset"] = cues.get(teema["koodi"], [])
            if not teema["kysymykset"]:
                warn("Fundamentti %s ilman cue-kysymyksiä (§0b)" % teema["koodi"])
    # orpo-cuet (cue ilman fundamenttia)
    for c in cues:
        if c not in fund_koodit:
            warn("Orpo cue-koodi %s (ei fundamenttiteemaa)" % c)

    # 4) Joukkue + kytkentä
    jt = read(os.path.join(DATA, "OMA_VERSIO_Joukkuetaktiset.md"))
    if not jt:
        sys.exit("KRIITTINEN: OMA_VERSIO_Joukkuetaktiset.md puuttuu")
    joukkue = parse_joukkue(jt)
    if len(joukkue) != 17:
        warn("Joukkueteemoja %d (odotus 17)" % len(joukkue))

    # 5) Kytkentä molempiin suuntiin (joukkue→yksilö/pelipaikka + käänteinen)
    kytkenta = {}
    for j in joukkue:
        kytkenta[j["koodi"]] = {"yksilo": j["yksilo"], "pelipaikat": j["pelipaikat"]}
    # käänteinen: yksilö-/pelipaikkakoodi → joukkueteemat
    kaanteinen = {}
    for j in joukkue:
        for y in j["yksilo"]:
            kaanteinen.setdefault(y, []).append(j["koodi"])
        for pp in j["pelipaikat"]:
            kaanteinen.setdefault(pp, []).append(j["koodi"])
    kytkenta["_kaanteinen"] = kaanteinen

    # 6) Harjoitteet: youth konseptipelit (Y-koodit) + pelipaikka Excel-harjoitteet (jos Excel löytyy)
    harjoitteet = {}
    for koodi, hp in konseptipelit.items():
        harjoitteet[koodi] = hp
    xlsx = [f for f in os.listdir(DATA) if f.lower().endswith(".xlsx")]
    excel_n = 0
    if not xlsx:
        warn("Master_kokonaisuus.xlsx puuttuu → pelipaikkaharjoitteet tyhjät (youth-konseptipelit mukana). Aja uudelleen Excelin kanssa.")
    else:
        excel_n = _liita_excel_harjoitteet(os.path.join(DATA, xlsx[0]), harjoitteet, fund_koodit)
        # Youth-cue:t Excelin Kysymyspankki-välilehdeltä (§0b jaettu ymmärrys) → TM_TT_YOUTH.kysymykset
        ycue_n = _liita_excel_youth_cues(os.path.join(DATA, xlsx[0]), youth)
        if ycue_n < 14:
            warn("Youth-cueja täytetty %d/14 (loput ilman cueta §0b)" % ycue_n)

    out = build_js(youth, fundamentit, joukkue, harjoitteet, kytkenta)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(out)

    sys.stderr.write("✔ Kirjoitettu %s\n" % os.path.relpath(OUT, ROOT))
    sys.stderr.write("  youth=%d · pelipaikat=%d · joukkue=%d · harjoiteavaimia=%d (Excel-riviä=%d) · varoituksia=%d\n" % (
        len(youth), sum(1 for k in fundamentit if fundamentit[k]), len(joukkue), len(harjoitteet), excel_n, len(WARN)))


# ── Excel-alias-silta (CB→T, FB→LP, MID→KK, AMID→KY, ST→KH, WI→LA, GK→MV). Vain jos openpyxl + tiedosto. ──
EXCEL_ALIAS = {"CB": "T", "FB": "LP", "MID": "KK", "AMID": "KY", "ST": "KH", "WI": "LA", "GK": "MV"}


# Excelin teemanumerointi (P1–P8) on vanhempi kuin OMA_VERSIO-tiedostojen → Excel-rivi liitetään teemaan TÄLLÄ taulukolla,
# ei saman koodin perusteella. Avain = teeman koodi (OMA_VERSIO), arvo = [(Excel-koodi alias-sillan jälkeen,
# odotettu Kehityskohde-teksti)] siinä järjestyksessä kuin rivit näytetään (ensimmäinen näkyy pelaajalle).
# Odotettu teksti on turvalukko: jos Excelin rivi on muuttunut, parseri pysähtyy eikä kirjoita tiedostoa.
# Koodit, joita taulukossa ei ole, pysyvät ennallaan. Youth-konseptipeleihin (Y-) ei kosketa.
EXCEL_SIIRTO = {
    "MV-P1": [("MV-P1", "Puolustustasapaino (syvyyssijainti)"), ("MV-P2", "Selustan puolustaminen (sweeper)")],
    "MV-P2": [("MV-P3", "Pelin ohjaaminen")],
    "MV-P3": [("MV-P4", "Maalinteon estäminen")],
    "MV-P4": [("MV-P5", "Keskitysten hallinta")],
    "MV-P5": [("MV-P6", "Jatkotilanteiden ennakointi")],
    "LP-P5": [("LP-P6", "Keskityksen puolustaminen"), ("LP-P7", "Vaara-alueet"), ("LP-P5", "Rangaistusalueen vapauttaminen")],
    "LP-P6": [("LP-P8", "Ennakointi")],
    "T-P5": [("T-P6", "Keskityksen puolustaminen"), ("T-P7", "Vaara-alueet"), ("T-P5", "Boksin vapauttaminen")],
    "T-P6": [("T-P8", "Ennakointi")],
    "KK-P5": [("KK-P5", "Rangaistusalueen vapauttaminen & keskitykset"), ("KK-P7", "Puolustaminen vaara-alueilla")],
    "KK-P6": [("KK-P8", "Ennakointi & tilanteenvaihto")],
    "KY-P1": [("KY-P1", "Puolustustasapaino"), ("KY-P2", "Puolustettavan tunnistaminen")],
    "KY-P2": [("KY-P3", "Tilan puolustaminen")],
    "KY-P3": [("KY-P4", "Pallollisen puolustaminen & vastaprässi")],
    "KY-P4": [("KY-P5", "Vastahyökkäyksiin valmistautuminen")],
    "KY-P5": [("KY-P6", "Jatkotilanteiden ennakointi")],
    "LA-P4": [("LA-P4", "Pallollisen puolustaminen & vastaprässi"), ("LA-P6", "Jatkotilanteiden ennakointi (puolustus)")],
    "LA-H4": [("LA-H6", "Edun hyödyntäminen (1v1)")],
    "LA-H5": [("LA-H4", "Laitapallot ja keskitykset")],
    "LA-H6": [("LA-H5", "Hyökkääminen rangaistusalueella"), ("LA-H7", "Jatkotilanteet")],
    "KH-P4": [("KH-P4", "Pallollisen puolustaminen & vastaprässi"), ("KH-P6", "Jatkotilanteiden ennakointi (puolustus)")],
    "KH-H4": [("KH-H4", "Laitapallot ja keskitykset"), ("KH-H5", "Hyökkääminen rangaistusalueella")],
    "KH-H5": [("KH-H6", "Edun hyödyntäminen"), ("KH-H7", "Jatkotilanteet")],
}

# Excel-rivit jotka jätetään pois: koodi → koodi jonka kanssa rivi on sanasta sanaan sama (tarkistetaan).
EXCEL_POISTETTU = {"KK-P6": "KK-P5"}


def _siirra_excel_harjoitteet(rivit, fundamenttikoodit):
    """rivit = {Excel-koodi: [harjoite…]} (alias-sillan jälkeen). Palauttaa {teemakoodi: [harjoite…]}.
    Pysähtyy (sys.exit) ennen kuin mitään kirjoitetaan, jos: odotettu teema ei täsmää, lähderiviä ei ole, rivi käytetään
    kahdesti, kohdeteemaa ei ole, poistettu rivi ei ole identtinen, jäljelle jää teemaan kuulumaton rivi tai teema jää
    ilman harjoitetta."""
    kaytetty = set()
    ulos = {}
    for teema, lahteet in EXCEL_SIIRTO.items():
        if teema not in fundamenttikoodit:
            sys.exit("VIRHE: siirtotaulukon kohdeteemaa %s ei ole OMA_VERSIO-teemoissa" % teema)
        lista = []
        for src, odotettu in lahteet:
            if src not in rivit:
                sys.exit("VIRHE: Excelissä ei ole riviä %s (kohde %s)" % (src, teema))
            if src in kaytetty:
                sys.exit("VIRHE: Excel-rivi %s on taulukossa kahdesti" % src)
            kaytetty.add(src)
            for h in rivit[src]:
                if h["teema"] != odotettu:
                    sys.exit("VIRHE: Excel-rivin %s teema on %r, taulukko odottaa %r — Excel muuttunut? Ei kirjoiteta." % (src, h["teema"], odotettu))
                lista.append(h)
        ulos[teema] = lista
    for poistettu, vastine in EXCEL_POISTETTU.items():
        if poistettu not in rivit or vastine not in rivit or rivit[poistettu] != rivit[vastine]:
            sys.exit("VIRHE: poistettava Excel-rivi %s ei ole identtinen rivin %s kanssa" % (poistettu, vastine))
        if poistettu in kaytetty:
            sys.exit("VIRHE: poistettu rivi %s on myös taulukossa" % poistettu)
        kaytetty.add(poistettu)
    for koodi, lista in rivit.items():
        if koodi in kaytetty:
            continue
        if koodi in ulos:
            sys.exit("VIRHE: Excel-rivi %s osuu teemaan jonka taulukko on jo täyttänyt" % koodi)
        if koodi not in fundamenttikoodit:
            sys.exit("VIRHE: Excel-rivi %s ei kuulu mihinkään teemaan (lisää siirtotaulukkoon)" % koodi)
        ulos[koodi] = lista
    puuttuu = sorted(k for k in fundamenttikoodit if not ulos.get(k))
    if puuttuu:
        sys.exit("VIRHE: teemoilta puuttuu harjoite: %s" % ", ".join(puuttuu))
    return ulos


def _liita_excel_youth_cues(path, youth):
    """Excel Kysymyspankki-välilehti: Koodi(Y-H0) | Teema | Ohjaava kysymys (yksi/rivi, koodi vain 1. rivillä).
    → täydentää TM_TT_YOUTH[*].kysymykset (yksilövaiheen cue, §0b). Palauttaa täytettyjen konseptien määrän."""
    try:
        import openpyxl  # type: ignore
    except ImportError:
        return 0
    try:
        wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    except Exception:  # noqa
        return 0
    cues = {}
    cur = None
    for ws in wb.worksheets:
        if ws.title.lower().replace(" ", "") != "kysymyspankki":
            continue
        for row in ws.iter_rows(values_only=True):
            cols = list(row)
            koodi_raaka = ("" if (not cols or cols[0] is None) else str(cols[0])).strip()
            kysymys = ("" if len(cols) < 3 or cols[2] is None else str(cols[2])).strip()
            m = re.match(r"^(Y-[HP]\d+)$", koodi_raaka)
            if m:
                cur = m.group(1)
                cues.setdefault(cur, [])
            if cur and kysymys and "?" in kysymys:
                cues[cur].append(re.sub(r"\s+", " ", kysymys))
    wb.close()
    n = 0
    for y in youth:
        if y["koodi"] in cues and cues[y["koodi"]]:
            y["kysymykset"] = cues[y["koodi"]]
            n += 1
    return n


def _liita_excel_harjoitteet(path, harjoitteet, fundamenttikoodit):
    """Harjoitepankki-välilehti: sarakkeet Koodi | Pelipaikka | Kehityskohde(teema) | Painopisteet.
    Alias-silta CB→T… → TM_TT_HARJOITTEET[suomalaiskoodi] = {pelipaikka, teema, painopisteet} (DATAMALLI §3).
    Excelin teemanumerointi (P1–P8) on vanhempi kuin OMA_VERSIO:n → rivit liitetään teemoihin EXCEL_SIIRTO-taulukolla
    (_siirra_excel_harjoitteet). Ylimääräisiä avaimia ei jää: jokainen rivi kuuluu teemaan tai pysäyttää ajon."""
    try:
        import openpyxl  # type: ignore
    except ImportError:
        warn("openpyxl puuttuu → Excel-harjoitteita ei luettu (pip install openpyxl --break-system-packages)")
        return 0
    try:
        wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    except Exception as e:  # noqa
        warn("Excelin luku epäonnistui: %s" % e)
        return 0
    n = 0
    rivit = {}
    for ws in wb.worksheets:
        if "harjoitepankki" not in ws.title.lower().replace(" ", ""):
            continue
        for row in ws.iter_rows(values_only=True):
            cols = list(row)
            koodi_raaka = ("" if (not cols or cols[0] is None) else str(cols[0])).strip()
            m = re.match(r"^([A-Z]{2,4})-([PH]\d+)$", koodi_raaka)
            if not m or m.group(1) not in EXCEL_ALIAS:
                continue
            koodi = EXCEL_ALIAS[m.group(1)] + "-" + m.group(2)
            pelipaikka = ("" if len(cols) < 2 or cols[1] is None else str(cols[1])).strip()
            teema = ("" if len(cols) < 3 or cols[2] is None else str(cols[2])).strip()
            painopisteet = ("" if len(cols) < 4 or cols[3] is None else str(cols[3])).strip()
            rivit.setdefault(koodi, []).append({
                "pelipaikka": pelipaikka, "teema": teema,
                "painopisteet": re.sub(r"\s+", " ", painopisteet),
            })
            n += 1
    wb.close()
    for teema, lista in _siirra_excel_harjoitteet(rivit, fundamenttikoodit).items():
        harjoitteet[teema] = lista
    return n


if __name__ == "__main__":
    main()
