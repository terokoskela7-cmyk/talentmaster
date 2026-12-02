#!/usr/bin/env node
'use strict';
/* appcheck_odotus.js — App Check -tokenin ODOTUS kylmässä avauksessa (ENFORCE-simulaatio: Auth/Firestore-pyyntö ei lähde ennen kuin getToken valmis).
 *   node scripts/kuorma/appcheck_odotus.js <tarve> [juuri]      tarve = init+300 | abs:<ms> | vaihe2 | vaihe2+1500
 * Palvelee DEPLOY-puun (versiotiiviste) kuten kylma_aikajana.js (Slow 4G, CPU 4×, ilman debug-tokenia, oikea reCAPTCHA-verkko). `juuri` = puu (oletus repo) → A/B: A = sama puu + lib/tm_appcheck.js ennen muutosta.
 * "Tarve" = hetki jolloin SDK:n Auth/Firestore-interceptor kutsuisi appCheck.getToken(): simuloidaan julkisella getToken(appCheck):lla (sama provider.getToken-polku; virhe = SDK:n sisäinen getToken palauttaa dummy-tokenin ja pyyntö lähtee → mitataan valmistumishetki).
 *   init+300  = palaava kirjautunut käyttäjä (getIdTokenResult(true) heti Auth-restoren jälkeen, vaihe 1)
 *   abs:4500  = tarve KESKEN vaiheen 2 · vaihe2 = heti kun vaihe 2 valmis (esim. PIN-kirjautuminen/1. luku draw():n jälkeen) · vaihe2+1500 = käyttäjä ehtii toimia 1,5 s vaiheen 2 jälkeen
 * Raportoi (ms navigaatiosta): init, vaihe2_valmis, tarve, token_valmis (= ensimmäisen pyynnön lähtö), odotus = token_valmis − tarve, recaptcha haku alkaa/valmis. */
const http=require('http'),fs=require('fs'),path=require('path'),zlib=require('zlib');
const TARVE=process.argv[2]||'vaihe2',ROOT=path.resolve(process.argv[3]||path.join(__dirname,'../..')),{chromium}=require(path.join(__dirname,'../..','node_modules/playwright-core'));
const OV=require(path.join(ROOT,'scripts/versiotiiviste.js')).laske(ROOT);if(OV.virheet.length){console.error(OV.virheet.join('; '));process.exit(1)}
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const srv=http.createServer((rq,rs)=>{const p=decodeURIComponent(rq.url.split('?')[0]),f=path.join(ROOT,p),ov=Object.prototype.hasOwnProperty.call(OV.tiedostot,p.slice(1))?OV.tiedostot[p.slice(1)]:null;
 if(ov===null&&(!fs.existsSync(f)||fs.statSync(f).isDirectory())){rs.statusCode=404;return rs.end()}
 const b=ov!==null?Buffer.from(ov,'utf8'):fs.readFileSync(f),t=MIME[path.extname(f)]||'application/octet-stream';rs.setHeader('content-type',t);rs.setHeader('cache-control','no-store');
 if(/html|javascript|css|json|svg/.test(t)){rs.setHeader('content-encoding','gzip');rs.end(zlib.gzipSync(b,{level:6}))}else rs.end(b)});
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));const port=srv.address().port;
 const br=await chromium.launch({executablePath:process.env.TM_CHROME_PATH||['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>fs.existsSync(p)),args:['--no-sandbox']});
 const ctx=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true});
 await ctx.addInitScript((TARVE)=>{window.__m={init:null,v2:null,tarve:null,token:null,virhe:null};var ac=null,sdk=null;
  function tarve(){window.__m.tarve=performance.now();Promise.resolve().then(()=>sdk.getToken(ac)).then(()=>{window.__m.token=performance.now()},e=>{window.__m.token=performance.now();window.__m.virhe=String(e&&e.code||e).slice(0,60)})}
  function ajasta(){ if(TARVE==='init+300')setTimeout(tarve,300); else if(TARVE.indexOf('abs:')===0)setTimeout(tarve,Math.max(0,+TARVE.slice(4)-performance.now()));
   else{var ekstra=TARVE==='vaihe2+1500'?1500:0;var t=setInterval(()=>{if(typeof window.tmVaihe2Valmis==='function'&&window.tmVaihe2Valmis()){clearInterval(t);window.__m.v2=performance.now();setTimeout(tarve,ekstra)}},20)}}
  var _v;Object.defineProperty(window,'__tmFbSdk',{configurable:true,get:()=>_v,set:v=>{_v=v;sdk=v;var oa=v.initializeApp,oc=v.initializeAppCheck;
   v.initializeApp=function(){if(window.__m.init===null)window.__m.init=performance.now();return oa.apply(this,arguments)};
   v.initializeAppCheck=function(){ac=oc.apply(this,arguments);ajasta();return ac}}});
  if(TARVE.indexOf('vaihe2')!==0)(function(){var t=setInterval(()=>{if(typeof window.tmVaihe2Valmis==='function'&&window.tmVaihe2Valmis()){clearInterval(t);window.__m.v2=performance.now()}},20)})();
 },TARVE);
 const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);await cdp.send('Network.enable');
 await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1.6e6/8,uploadThroughput:750e3/8});await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 const rc={};cdp.on('Network.requestWillBeSent',e=>{if(/recaptcha\/enterprise\.js/.test(e.request.url))rc.alku=e.timestamp});cdp.on('Network.loadingFinished',e=>{rc.loppu=e.timestamp});
 const t0=Date.now();await page.goto('http://127.0.0.1:'+port+'/TalentMaster_Pelaaja_v7.html',{waitUntil:'commit'});
 let m=null;for(let i=0;i<120;i++){await page.waitForTimeout(250);m=await page.evaluate(()=>window.__m).catch(()=>null);if(m&&m.token!==null&&m.v2!==null)break}
 const rr=await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>/recaptcha|appcheck|firebaseappcheck/.test(e.name)).map(e=>[e.name.replace(/\?.*/,'').slice(-48),Math.round(e.startTime),Math.round(e.responseEnd)])).catch(()=>[]);
 const r=x=>x===null||x===undefined?null:Math.round(x);
 console.log(JSON.stringify({tarve:TARVE,init:r(m.init),vaihe2_valmis:r(m.v2),tarve_ms:r(m.tarve),token_valmis:r(m.token),odotus:m.token&&m.tarve?r(m.token-m.tarve):null,virhe:m.virhe,recaptcha:rr}));
 await br.close();srv.close()})();
