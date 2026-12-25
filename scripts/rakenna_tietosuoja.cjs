'use strict';
/* tietosuoja.html (julkinen tietosuojaseloste, fi + sv) generoidaan PM:n markdown-tiedostoista docs/tietosuoja/seloste_<pvm>_<kieli>.md — tekstiä EI muokata (testi vertaa sivun tekstiä lähteeseen).
   Muunnos: "# " → h1, "## " → h2, "- " → ul/li, muu rivi → p. Ei skriptejä, ei Firebasea, ei evästeitä; kielivalinta URL-fragmentilla (#fi / #sv, CSS :target). Käyttö: node scripts/rakenna_tietosuoja.cjs [--tarkista] */
const fs = require('fs'), path = require('path');
const JUURI = path.join(__dirname, '..'), PVM = '2026-12-25', KIELET = [['fi', 'Suomeksi'], ['sv', 'På svenska']];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function muunna(md) {
  const ulos = []; let lista = false;
  for (const r of md.replace(/\r\n/g, '\n').split('\n')) {
    const l = r.trimEnd();
    if (!l) continue;   // tyhjä rivi ei katkaise listaa (markdownissa kohdat on erotettu tyhjällä rivillä)
    if (/^- /.test(l)) { if (!lista) { ulos.push('<ul>'); lista = true; } ulos.push('<li>' + esc(l.slice(2)) + '</li>'); continue; }
    if (lista) { ulos.push('</ul>'); lista = false; }
    if (/^## /.test(l)) ulos.push('<h2>' + esc(l.slice(3)) + '</h2>');
    else if (/^# /.test(l)) ulos.push('<h1>' + esc(l.slice(2)) + '</h1>');
    else ulos.push('<p>' + esc(l) + '</p>');
  }
  if (lista) ulos.push('</ul>');
  return ulos.join('\n');
}
const lue = (k) => fs.readFileSync(path.join(JUURI, 'docs/tietosuoja/seloste_' + PVM + '_' + k + '.md'), 'utf8');
function sivu() {
  const nav = '<nav class="kieli" aria-label="Kieli / Språk">' + KIELET.map(([k, n]) => '<a href="#' + k + '" hreflang="' + k + '">' + n + '</a>').join(' · ') + '</nav>';
  const artikkelit = KIELET.map(([k]) => '<article id="' + k + '" lang="' + k + '">\n' + nav + '\n' + muunna(lue(k)) + '\n</article>').join('\n');
  return `<!DOCTYPE html>
<html lang="fi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>TalentMaster™ · Tietosuojaseloste / Dataskyddsbeskrivning</title>
<!-- GENEROITU: scripts/rakenna_tietosuoja.cjs (lähde docs/tietosuoja/seloste_${PVM}_*.md) — älä muokkaa käsin. Ei skriptejä, ei Firebasea, ei evästeitä, ei ulkoisia resursseja. -->
<style>
@font-face { font-family:'DM Sans'; font-style:normal; font-display:swap; font-weight:100 1000; src:url(assets/fonts/dm-sans-latin-wght-normal.woff2) format('woff2'); }
:root{--bg:#0b1118;--text:#e4edf8;--muted:#9bb0c6;--teal:#00d4aa;--line:rgba(255,255,255,.13);}
*{box-sizing:border-box;}
body{margin:0;background:var(--bg);color:var(--text);font-family:'DM Sans',system-ui,sans-serif;font-size:16px;line-height:1.6;}
article{max-width:720px;margin:0 auto;padding:20px 18px 48px;}
#sv{display:none;} #sv:target{display:block;} body:has(#sv:target) #fi{display:none;}
h1{font-size:26px;line-height:1.25;margin:8px 0 6px;}
h2{font-size:18px;margin:28px 0 6px;color:var(--teal);}
p{margin:8px 0;} ul{margin:8px 0;padding-left:22px;} li{margin:4px 0;}
h1 + p{color:var(--muted);font-size:14px;}
.kieli{font-size:14px;padding-bottom:10px;border-bottom:1px solid var(--line);}
.kieli a{color:var(--teal);}
</style>
</head>
<body>
${artikkelit}
</body>
</html>
`;
}
if (require.main === module) {
  const kohde = path.join(JUURI, 'tietosuoja.html'), uusi = sivu();
  if (process.argv.includes('--tarkista')) { process.exit(fs.existsSync(kohde) && fs.readFileSync(kohde, 'utf8') === uusi ? 0 : 1); }
  fs.writeFileSync(kohde, uusi); console.log('tietosuoja.html kirjoitettu (' + uusi.length + ' tavua)');
}
module.exports = { sivu, muunna, lue, PVM };
