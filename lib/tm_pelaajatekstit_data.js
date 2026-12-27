/* ════════════════════════════════════════════════════════════════════════
   tm_pelaajatekstit_data.js — GENEROITU (scripts/pelaajatekstit_vie.cjs ← .sv_palautukset/sv_kaannoserae_115_palautus.json, PM 26.12.2026). ÄLÄ MUOKKAA KÄSIN (CLAUDE.md §0).
   Pelaajan sovelluksen omat tekstit: 14 aihetta × osat a–g × kaksi ikäversiota (13_19 | 8_12) + miksi. { <aihe>: { miksi:{fi,sv}, <osa>: { "13_19":{fi,sv}, "8_12":{fi,sv} } } }
   Dual-export: module.exports || window.TM_PELAAJATEKSTIT_DATA.
════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  var D = {
    "y_h1": {
      "miksi": {"fi":"Kun ensimmäinen kosketus menee oikeaan suuntaan, olet askeleen edellä puolustajaa.","sv":"När första touchen går åt rätt håll är du ett steg före försvararen."},
      "a": {"13_19":{"fi":"Katso ympärillesi, ennen kuin pallo tulee.","sv":"Titta dig omkring innan bollen kommer."},"8_12":{"fi":"Katso ympärillesi ennen palloa.","sv":"Titta dig omkring före bollen."}},
      "b": {"13_19":{"fi":"Mene palloa vastaan, jos prässi on lähellä. Anna sen tulla, jos sinulla on tilaa.","sv":"Möt bollen om pressen är nära. Låt den komma om du har yta."},"8_12":{"fi":"Mene palloa vastaan.","sv":"Möt bollen."}},
      "c": {"13_19":{"fi":"Ota pallo ajoissa. Älä jää odottamaan.","sv":"Ta emot bollen i tid. Bli inte stående och vänta."},"8_12":{"fi":"Älä odota palloa. Hae se.","sv":"Vänta inte på bollen. Hämta den."}},
      "d": {"13_19":{"fi":"Vie pallo ensimmäisellä kosketuksella sinne, minne haluat mennä.","sv":"Ta med dig bollen dit du vill med första touchen."},"8_12":{"fi":"Vie pallo heti sinne, minne haluat.","sv":"Ta bollen direkt dit du vill."}},
      "e": {"13_19":{"fi":"Käytä molempia jalkoja. Pidä pallo liikkeessä.","sv":"Använd båda fötterna. Håll bollen i rörelse."},"8_12":{"fi":"Kokeile oikealla ja vasemmalla.","sv":"Prova med höger och vänster."}}
    },
    "y_h2": {
      "miksi": {"fi":"Hyvä syöttö vie joukkueen eteenpäin ja yllättää vastustajan.","sv":"En bra passning för laget framåt och överraskar motståndaren."},
      "a": {"13_19":{"fi":"Katso, minne syötät, jo ennen kuin saat pallon.","sv":"Titta vart du ska passa redan innan du får bollen."},"8_12":{"fi":"Katso kaveria ennen syöttöä.","sv":"Titta på kompisen innan du passar."}},
      "b": {"13_19":{"fi":"Etsi ensin syöttö eteenpäin. Jos sitä ei ole, pidä pallo omilla.","sv":"Leta först efter en passning framåt. Finns den inte, behåll bollen i laget."},"8_12":{"fi":"Kokeile ensin syöttää eteenpäin.","sv":"Försök först passa framåt."}},
      "c": {"13_19":{"fi":"Syötä kovaa, kun pelaat puolustajien välistä. Syötä pehmeämmin, kun haluat houkutella vastustajaa.","sv":"Passa hårt när du spelar mellan försvararna. Passa mjukare när du vill locka till dig motståndaren."},"8_12":{"fi":"Kokeile kovaa ja pehmeää syöttöä.","sv":"Prova hårda och mjuka passningar."}},
      "d": {"13_19":{"fi":"Syötä niin, että vastaanottaja pääsee heti jatkamaan.","sv":"Passa så att mottagaren kan fortsätta direkt."},"8_12":{"fi":"Syötä kaverin eteen.","sv":"Passa framför kompisen."}},
      "e": {"13_19":{"fi":"Näytä yhteen suuntaan, syötä toiseen.","sv":"Visa åt ett håll, passa åt ett annat."},"8_12":{"fi":"Huijaa: katso yhteen suuntaan, syötä toiseen.","sv":"Lura: titta åt ett håll, passa åt ett annat."}},
      "f": {"13_19":{"fi":"Syötä ja liiku heti uuteen paikkaan.","sv":"Passa och flytta dig direkt till en ny plats."},"8_12":{"fi":"Syötä ja juokse.","sv":"Passa och spring."}},
      "g": {"13_19":{"fi":"Syötä lyhyesti. Kun tila aukeaa, syötä pitkä.","sv":"Passa kort. När det öppnar sig en yta, slå en lång passning."},"8_12":{"fi":"Kokeile lyhyttä ja pitkää syöttöä.","sv":"Prova korta och långa passningar."}}
    },
    "y_h4": {
      "miksi": {"fi":"Kun harhautat, pääset puolustajan ohi ja saat tilaa tehdä maali tai syöttö.","sv":"När du fintar kommer du förbi försvararen och får yta att göra mål eller passa."},
      "a": {"13_19":{"fi":"Saa puolustaja ensin liikkeelle, ohita sitten.","sv":"Få försvararen i rörelse först, gå förbi sedan."},"8_12":{"fi":"Huijaa puolustaja ensin liikkeelle.","sv":"Lura försvararen i rörelse först."}},
      "b": {"13_19":{"fi":"Vaihda vauhtia: hitaasti kohti, nopeasti ohi.","sv":"Byt fart: långsamt mot, snabbt förbi."},"8_12":{"fi":"Hitaasti kohti, nopeasti ohi!","sv":"Långsamt mot, snabbt förbi!"}},
      "c": {"13_19":{"fi":"Harhauta koko keholla, älä vain jaloilla.","sv":"Finta med hela kroppen, inte bara med fötterna."},"8_12":{"fi":"Huijaa koko keholla.","sv":"Lura med hela kroppen."}},
      "d": {"13_19":{"fi":"Kun pääset ohi, leikkaa puolustajan eteen.","sv":"När du kommer förbi, skär in framför försvararen."},"8_12":{"fi":"Kun pääset ohi, jatka täysillä.","sv":"När du kommer förbi, fortsätt i full fart."}}
    },
    "y_h9": {
      "miksi": {"fi":"Kun uskallat laukoa, teet maaleja. Yritys on aina oikein.","sv":"När du vågar skjuta gör du mål. Att försöka är alltid rätt."},
      "a": {"13_19":{"fi":"Kun näet maalin, laukaise rohkeasti.","sv":"När du ser målet, skjut modigt."},"8_12":{"fi":"Näetkö maalin? Laukaise!","sv":"Ser du målet? Skjut!"}},
      "b": {"13_19":{"fi":"Laukaise vauhdista, molemmilla jaloilla.","sv":"Skjut i fart, med båda fötterna."},"8_12":{"fi":"Laukaise oikealla ja vasemmalla.","sv":"Skjut med höger och vänster."}},
      "c": {"13_19":{"fi":"Tunnista, kannattaako laukaista itse vai syöttää parempaan paikkaan.","sv":"Känn igen om det är bäst att skjuta själv eller passa till ett bättre läge."},"8_12":{"fi":"Laukaise itse tai syötä vapaalle kaverille.","sv":"Skjut själv eller passa till en fri kompis."}},
      "d": {"13_19":{"fi":"Katso maalivahtia. Valitse sitten, sijoitatko vai laukaisetko kovaa.","sv":"Titta på målvakten. Välj sedan om du placerar bollen eller skjuter hårt."},"8_12":{"fi":"Katso, missä maalivahti on.","sv":"Titta var målvakten är."}},
      "e": {"13_19":{"fi":"Jatka palloon jokaisen laukauksen jälkeen.","sv":"Följ upp bollen efter varje skott."},"8_12":{"fi":"Laukaise ja juokse perään.","sv":"Skjut och spring efter."}}
    },
    "y_p1": {
      "miksi": {"fi":"Kun pysyt hyökkääjän edessä, pysäytät hyökkäyksen ja voit riistää pallon.","sv":"När du håller dig framför anfallaren stoppar du anfallet och kan vinna bollen."},
      "a": {"13_19":{"fi":"Pysy hyökkääjän edessä. Riistä, kun tulee hyvä hetki.","sv":"Håll dig framför anfallaren. Ta bollen när läget är rätt."},"8_12":{"fi":"Pysy hyökkääjän edessä.","sv":"Håll dig framför anfallaren."}},
      "b": {"13_19":{"fi":"Pysy oman maalin puolella ja ohjaa hyökkääjä sinne, minne haluat.","sv":"Håll dig på rätt sida, närmast ditt eget mål, och styr anfallaren dit du vill."},"8_12":{"fi":"Ole oman maalin ja hyökkääjän välissä.","sv":"Var mellan ditt eget mål och anfallaren."}},
      "c": {"13_19":{"fi":"Lähesty nopeasti ja hidasta ajoissa, noin metrin päähän.","sv":"Närma dig snabbt och bromsa i tid, ungefär en meter ifrån."},"8_12":{"fi":"Juokse lähelle ja jarruta ajoissa.","sv":"Spring nära och bromsa i tid."}},
      "d": {"13_19":{"fi":"Polvet koukkuun, jalat liikkeessä.","sv":"Böj på knäna, håll fötterna i rörelse."},"8_12":{"fi":"Polvet koukkuun, jalat liikkeelle!","sv":"Böj på knäna, rör på fötterna!"}},
      "e": {"13_19":{"fi":"Ole lähellä ja käytä kehoa kamppailussa.","sv":"Var nära och använd kroppen i duellen."},"8_12":{"fi":"Ole lähellä. Pelaa reilusti.","sv":"Var nära. Spela schysst."}},
      "f": {"13_19":{"fi":"Kun hyökkääjä syöttää ja lähtee juoksuun, ota ensin askel taakse.","sv":"När anfallaren passar och börjar springa, ta först ett steg bakåt."},"8_12":{"fi":"Kun hyökkääjä syöttää, ota heti pari askelta taakse.","sv":"När anfallaren passar, ta genast ett par steg bakåt."}},
      "g": {"13_19":{"fi":"Jos hyökkääjä pääsee ohi, juokse heti perään.","sv":"Om anfallaren kommer förbi, spring efter direkt."},"8_12":{"fi":"Pääsikö hän ohi? Juokse perään!","sv":"Kom anfallaren förbi? Spring efter!"}}
    },
    "y_h0": {
      "miksi": {"fi":"Kun katsot ympärillesi ennen palloa, tiedät jo, mihin pelaat.","sv":"När du tittar dig omkring före bollen vet du redan vart du ska spela."},
      "a": {"13_19":{"fi":"Asetu vinosti palloon nähden, niin näet enemmän kenttää.","sv":"Ställ dig snett mot bollen, så ser du mer av planen."},"8_12":{"fi":"Seiso niin, että näet paljon kenttää.","sv":"Stå så att du ser mycket av planen."}},
      "b": {"13_19":{"fi":"Käännä vartalo auki kentälle ennen palloa.","sv":"Öppna upp kroppen mot planen före bollen."},"8_12":{"fi":"Käännä vartalo kohti kenttää.","sv":"Vänd kroppen mot planen."}},
      "c": {"13_19":{"fi":"Kun pallo on kaukana, etsi tilaa. Kun se lähestyy, katso, minne pelaat ja kuka on lähellä.","sv":"När bollen är långt borta, leta efter yta. När den närmar sig, titta vart du ska spela och vem som är nära."},"8_12":{"fi":"Katso ympärillesi monta kertaa ennen palloa.","sv":"Titta dig omkring många gånger före bollen."}},
      "d": {"13_19":{"fi":"Kun puolustat, katso palloa, omaa pelaajaasi ja tilaa takanasi.","sv":"När du försvarar, titta på bollen, din spelare och ytan bakom dig."},"8_12":{"fi":"Kun puolustat, katso palloa ja omaa pelaajaasi.","sv":"När du försvarar, titta på bollen och din spelare."}}
    },
    "y_h3": {
      "miksi": {"fi":"Kun kuljetat pää ylhäällä, näet, milloin kannattaa kuljettaa ja milloin syöttää.","sv":"När du driver bollen med blicken uppe ser du när det är bäst att driva och när det är bäst att passa."},
      "a": {"13_19":{"fi":"Pidä pää ylhäällä, kun kuljetat.","sv":"Håll blicken uppe när du driver bollen."},"8_12":{"fi":"Kuljeta pää ylhäällä.","sv":"Driv bollen med blicken uppe."}},
      "b": {"13_19":{"fi":"Pidä pallo lähellä, kun puolustaja on lähellä. Työnnä se pidemmälle, kun tilaa on.","sv":"Håll bollen nära när försvararen är nära. Slå fram den längre när det finns yta."},"8_12":{"fi":"Puolustaja lähellä? Pidä pallo lähellä. Tilaa edessä? Juokse!","sv":"Försvararen nära? Håll bollen nära. Yta framför dig? Spring!"}},
      "c": {"13_19":{"fi":"Vaihda suuntaa ja vauhtia, niin puolustaja ei tiedä, mitä teet.","sv":"Byt riktning och fart, så vet försvararen inte vad du ska göra."},"8_12":{"fi":"Vaihda suuntaa ja vauhtia.","sv":"Byt riktning och fart."}},
      "d": {"13_19":{"fi":"Kuljeta kauemmalla jalalla ja pidä keho puolustajan ja pallon välissä.","sv":"Driv med foten längst bort från försvararen och håll kroppen mellan försvararen och bollen."},"8_12":{"fi":"Pidä keho puolustajan ja pallon välissä.","sv":"Håll kroppen mellan försvararen och bollen."}},
      "e": {"13_19":{"fi":"Kuljeta, kun edessä on tilaa. Syötä, kun joukkuetoveri on paremmassa paikassa.","sv":"Driv när det finns yta framför dig. Passa när en lagkamrat har ett bättre läge."},"8_12":{"fi":"Kuljeta, jos on tilaa. Muuten syötä.","sv":"Driv om det finns yta. Annars passa."}}
    },
    "y_h5": {
      "miksi": {"fi":"Kun suojaat pallon kehollasi, joukkueesi pitää pallon, vaikka vastustaja painaa.","sv":"När du skyddar bollen med kroppen behåller laget den, även om motståndaren pressar."},
      "a": {"13_19":{"fi":"Laita keho pallon ja vastustajan väliin. Polvet koukkuun.","sv":"Sätt kroppen mellan bollen och motståndaren. Böj på knäna."},"8_12":{"fi":"Pidä keho pallon ja vastustajan välissä.","sv":"Håll kroppen mellan bollen och motståndaren."}},
      "b": {"13_19":{"fi":"Pidä pää ylhäällä ja etsi seuraava ratkaisu.","sv":"Håll blicken uppe och leta efter nästa lösning."},"8_12":{"fi":"Katso samalla, missä kaverit ovat.","sv":"Titta samtidigt var kompisarna är."}},
      "c": {"13_19":{"fi":"Käänny pienillä kosketuksilla sinne, missä on tilaa.","sv":"Vänd med små touchar dit det finns yta."},"8_12":{"fi":"Käänny sinne, missä on tilaa.","sv":"Vänd dit det finns yta."}},
      "d": {"13_19":{"fi":"Syötä joukkuetoverille ja pyydä pallo takaisin.","sv":"Passa till en lagkamrat och be om bollen tillbaka."},"8_12":{"fi":"Syötä kaverille ja pyydä pallo takaisin.","sv":"Passa till en kompis och be om bollen tillbaka."}}
    },
    "y_h6": {
      "miksi": {"fi":"Kun olet vapaana ja näkyvissä, pallollisella on aina joku, jolle syöttää.","sv":"När du är fri och syns har bollhållaren alltid någon att passa till."},
      "a": {"13_19":{"fi":"Älä juokse turhaan kohti palloa. Pidä tila auki.","sv":"Spring inte mot bollen i onödan. Håll ytan öppen."},"8_12":{"fi":"Älä juokse pallon luo. Etsi tilaa.","sv":"Spring inte till bollen. Leta efter yta."}},
      "b": {"13_19":{"fi":"Liiku paikkaan, jossa pallollinen näkee sinut. Pidä vartalo auki kentälle.","sv":"Gå till en plats där bollhållaren ser dig. Håll kroppen öppen mot planen."},"8_12":{"fi":"Mene paikkaan, jossa kaveri näkee sinut.","sv":"Gå till en plats där kompisen ser dig."}},
      "c": {"13_19":{"fi":"Pyydä palloa vinosti sivulta, niin pääset heti eteenpäin.","sv":"Be om bollen snett från sidan, så kommer du framåt direkt."},"8_12":{"fi":"Pyydä palloa vähän sivulta.","sv":"Be om bollen lite från sidan."}},
      "d": {"13_19":{"fi":"Älä ole samalla linjalla toisen pelaajan kanssa.","sv":"Stå inte i samma linje som en annan spelare."},"8_12":{"fi":"Mene eri paikkaan kuin muut.","sv":"Gå till en annan plats än de andra."}},
      "e": {"13_19":{"fi":"Auta paikasta, josta pääset vastustajasi ohi. Jos pallollinen on pulassa, tule lähelle.","sv":"Hjälp till från en plats där du kommer förbi din motståndare. Om bollhållaren har det svårt, kom nära."},"8_12":{"fi":"Jos kaveri on pulassa, tule lähemmäs.","sv":"Om kompisen har det svårt, kom närmare."}},
      "f": {"13_19":{"fi":"Lähde liikkeelle jo, kun pallo on matkalla.","sv":"Börja röra dig redan när bollen är på väg."},"8_12":{"fi":"Liiku heti, kun pallo liikkuu.","sv":"Rör dig direkt när bollen rör sig."}}
    },
    "y_h7": {
      "miksi": {"fi":"Kun irtaudut vartijastasi, saat tilaa ja aikaa pelata.","sv":"När du blir fri från din markering får du yta och tid att spela."},
      "a": {"13_19":{"fi":"Lähde vinosti puolustajan selän taakse.","sv":"Starta snett bakom ryggen på försvararen."},"8_12":{"fi":"Juokse puolustajan selän taakse.","sv":"Spring bakom ryggen på försvararen."}},
      "b": {"13_19":{"fi":"Irtaudu sinne, mistä pääset eteenpäin.","sv":"Gör dig fri dit där du kommer framåt."},"8_12":{"fi":"Juokse paikkaan, josta pääsee eteenpäin.","sv":"Spring till en plats där man kommer framåt."}},
      "c": {"13_19":{"fi":"Lähde, kun syöttäjä nostaa katseensa ja pystyy syöttämään.","sv":"Starta när passaren lyfter blicken och kan passa."},"8_12":{"fi":"Lähde, kun kaveri näkee sinut.","sv":"Starta när kompisen ser dig."}},
      "d": {"13_19":{"fi":"Ota muutama askel väärään suuntaan ja lähde sitten täysillä.","sv":"Ta några steg åt fel håll och starta sedan i full fart."},"8_12":{"fi":"Huijaa: ensin yhteen suuntaan, sitten toiseen!","sv":"Lura: först åt ett håll, sedan åt ett annat!"}},
      "e": {"13_19":{"fi":"Tule välillä lähelle ja lähde välillä taakse.","sv":"Kom nära ibland och stick på djupet ibland."},"8_12":{"fi":"Juokse välillä lähelle, välillä kauas.","sv":"Spring nära ibland, långt bort ibland."}}
    },
    "y_h8": {
      "miksi": {"fi":"Kun teette kentästä ison, vastustajan on vaikea puolustaa ja tilaa syntyy.","sv":"När ni gör planen stor blir det svårt för motståndaren att försvara och det skapas yta."},
      "a": {"13_19":{"fi":"Kun hyökkäätte, levittäydy sivulle tai eteen.","sv":"När ni anfaller, sök dig ut på kanten eller framåt."},"8_12":{"fi":"Kun meillä on pallo, tehdään kentästä iso.","sv":"När vi har bollen gör vi planen stor."}},
      "b": {"13_19":{"fi":"Huomaa, kenelle tila aukeaa: sinulle vai joukkuetoverille.","sv":"Lägg märke till vem som får ytan: du eller en lagkamrat."},"8_12":{"fi":"Joskus juokset, jotta kaveri saa tilaa.","sv":"Ibland springer du för att kompisen ska få yta."}},
      "c": {"13_19":{"fi":"Kun pallo on lähellä päätyä, juokse maalin eteen.","sv":"När bollen är nära kortlinjen, spring in framför målet."},"8_12":{"fi":"Kun pallo on päädyssä, juokse maalille.","sv":"När bollen är vid kortlinjen, spring mot målet."}}
    },
    "y_p2": {
      "miksi": {"fi":"Kun näet pallon ja oman pelaajasi yhtä aikaa, ehdit väliin ennen vaaraa.","sv":"När du ser bollen och din spelare samtidigt hinner du emellan innan det blir farligt."},
      "a": {"13_19":{"fi":"Ole oman maalin ja vastustajan välissä. Näe pallo ja pelaajasi yhtä aikaa.","sv":"Var mellan ditt eget mål och motståndaren. Se bollen och din spelare samtidigt."},"8_12":{"fi":"Ole oman maalin puolella. Näe pallo ja pelaajasi.","sv":"Var närmast ditt eget mål. Se bollen och din spelare."}},
      "b": {"13_19":{"fi":"Estä ensin juoksu selkäsi taakse. Katko syöttö vasta sitten.","sv":"Stoppa först löpningen bakom din rygg. Bryt passningen först efter det."},"8_12":{"fi":"Älä päästä pelaajaasi selkäsi taakse.","sv":"Släpp inte din spelare bakom ryggen."}},
      "c": {"13_19":{"fi":"Ole niin lähellä, että ehdit pelaajaasi, mutta pysy linjassa muiden kanssa.","sv":"Var så nära att du hinner till din spelare, men håll linjen med de andra."},"8_12":{"fi":"Ole niin lähellä, että ehdit pelaajaasi.","sv":"Var så nära att du hinner till din spelare."}},
      "d": {"13_19":{"fi":"Mitä lähempänä omaa maalia, sitä lähempänä pelaajaasi.","sv":"Ju närmare ditt eget mål, desto närmare din spelare."},"8_12":{"fi":"Lähellä omaa maalia mene ihan lähelle.","sv":"Nära ditt eget mål går du riktigt nära."}},
      "e": {"13_19":{"fi":"Jos sinut ohitetaan, juokse heti takaisin omalla kaistallasi.","sv":"Om du blir passerad, spring direkt tillbaka i din egen korridor."},"8_12":{"fi":"Pääsikö hän ohi? Juokse takaisin!","sv":"Kom motståndaren förbi? Spring tillbaka!"}}
    },
    "y_p3": {
      "miksi": {"fi":"Kun olet joukkuetoverin tukena, yksi ohitus ei riitä vastustajalle.","sv":"När du stöttar en lagkamrat räcker det inte för motståndaren att komma förbi en gång."},
      "a": {"13_19":{"fi":"Kun joukkuetoveri prässää, asetu vinosti hänen taakseen.","sv":"När en lagkamrat pressar, ställ dig snett bakom."},"8_12":{"fi":"Kun kaveri menee palloon, ole hänen takanaan.","sv":"När kompisen går på bollen, var bakom."}},
      "b": {"13_19":{"fi":"Pidä sopiva väli: ehdit auttaa, mutta yksi ohitus ei vie teitä molempia.","sv":"Håll lagom avstånd: du hinner hjälpa till, men ni blir inte båda passerade samtidigt."},"8_12":{"fi":"Älä mene liian lähelle äläkä jää kauas.","sv":"Gå inte för nära och bli inte kvar långt bort."}},
      "c": {"13_19":{"fi":"Varmista ja pidä samalla oma pelaajasi silmällä.","sv":"Säkra och håll samtidigt koll på din egen spelare."},"8_12":{"fi":"Muista myös oma pelaajasi.","sv":"Kom ihåg din egen spelare också."}},
      "d": {"13_19":{"fi":"Jos prässi on kova, ole lähellä omaa pelaajaasi. Jos prässiä ei ole, varmista tilaa.","sv":"Om pressen är hård, var nära din egen spelare. Om det inte finns någon press, säkra ytan."},"8_12":{"fi":"Katso, onko joku menossa palloon. Jos ei, suojaa maalia.","sv":"Titta om någon går på bollen. Om inte, skydda målet."}},
      "e": {"13_19":{"fi":"Kun joukkuetoveri ohitetaan, mene heti apuun.","sv":"När en lagkamrat blir passerad, hjälp till direkt."},"8_12":{"fi":"Pääsikö joku kaverin ohi? Mene heti apuun!","sv":"Kom någon förbi kompisen? Hjälp till direkt!"}}
    },
    "y_p4": {
      "miksi": {"fi":"Kun puolustat myös tilaa, vaarallisin paikka pysyy kiinni.","sv":"När du också försvarar ytan hålls den farligaste platsen stängd."},
      "a": {"13_19":{"fi":"Katso, mikä paikka on vaarallisin, ja suojaa se.","sv":"Titta vilken plats som är farligast och skydda den."},"8_12":{"fi":"Suojaa paikka maalin edessä.","sv":"Skydda platsen framför målet."}},
      "b": {"13_19":{"fi":"Puhu ääneen, kun vaihdatte pelaajaa.","sv":"Prata högt när ni byter spelare."},"8_12":{"fi":"Huuda, kun vaihdatte pelaajaa.","sv":"Ropa när ni byter spelare."}},
      "c": {"13_19":{"fi":"Pidä sopiva väli vieressä pelaaviin.","sv":"Håll lagom avstånd till dem som spelar bredvid dig."},"8_12":{"fi":"Älä jätä isoa aukkoa viereesi.","sv":"Lämna ingen stor lucka bredvid dig."}},
      "d": {"13_19":{"fi":"Jos sinut ohitetaan, palaa ensin omalle paikallesi. Etsi pelaajasi sitten.","sv":"Om du blir passerad, gå först tillbaka till din egen plats. Leta sedan upp din spelare."},"8_12":{"fi":"Pääsikö hän ohi? Juokse omalle paikallesi.","sv":"Kom motståndaren förbi? Spring till din egen plats."}}
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else if (root) root.TM_PELAAJATEKSTIT_DATA = D;
})(typeof window !== 'undefined' ? window : this);
