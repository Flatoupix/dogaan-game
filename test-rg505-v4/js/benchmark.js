// Banc d'essai : le jeu tourne dans un second contexte, sans accès à la sauvegarde.
// Mesure des intervalles réels entre deux passages de la boucle de rendu, pas des FPS simulés.
'use strict';
const Benchmark = (() => {
  const enfant = typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(location.search).get('benchmark') === '1';
  const params = enfant ? new URLSearchParams(location.search) : null;
  const langue = params?.get('lang') === 'en' ? 'en' : 'fr';
  const PROFILS = ['Auto', 'Élevée', 'Économie'];
  const scaleLabel=p=>({Auto:'80% · Lite', 'Élevée':'100% · FXAA', 'Économie':'66% · Lite'})[p]||'';
  const REGLAGES = Object.freeze({ chaud: 2, mesure: 12, limite: 35, graine: 38291 });
  const arr = (n, d = 1) => +n.toFixed(d);
  function percentile(valeurs, p) {
    if (!valeurs.length) return 0;
    const a = [...valeurs].sort((a,b) => a-b);
    if(p===.5 && a.length%2===0)return (a[a.length/2-1]+a[a.length/2])/2;
    return a[Math.max(0, Math.ceil(p * a.length) - 1)];
  }
  function bilan(profil, images, complet = true) {
    const ms = images.map(v => v.ms).filter(v => Number.isFinite(v) && v > 0), total = ms.reduce((a,b) => a+b, 0);
    const tailles = images.filter(v => v.w > 0 && v.h > 0).sort((a,b) => a.w*a.h-b.w*b.h);
    const dim = v => v ? [v.w, v.h] : [0,0];
    const saccades = ms.filter(v => v > 50).length;
    const cpu={};for(const k of ['sim','hud','draw','render','after','calls','tri']){const values=images.map(v=>v.cpu?.[k]).filter(Number.isFinite);cpu[k]={median:arr(percentile(values,.5),2),p95:arr(percentile(values,.95),2)};}
    return { profil, complet: !!complet && ms.length > 0, images: ms.length, duree: arr(total/1000,2),
      fps: total ? arr(ms.length*1000/total) : 0,
      mediane: arr(percentile(ms,.5)), p95: arr(percentile(ms,.95)), p99: arr(percentile(ms,.99)),
      saccades, saccadesPct: ms.length ? arr(saccades/ms.length*100) : 0,
      resolution: { min: dim(tailles[0]), mediane: dim(tailles[Math.floor(tailles.length/2)]), max: dim(tailles.at(-1)) },cpu };
  }
  function recommande(resultats) {
    if (resultats.length !== PROFILS.length) return null;
    const finies = resultats.filter(r=>r.complet);
    if (!finies.length) return null;
    if (finies.length < PROFILS.length) return [...finies].sort((a,b)=>b.fps-a.fps || a.p95-b.p95)[0].profil;
    const elevee = resultats.find(r=>r.profil==='Élevée'), auto = resultats.find(r=>r.profil==='Auto'), eco = resultats.find(r=>r.profil==='Économie');
    const fluide = r => r.fps >= 55 && r.p95 <= 25 && r.saccadesPct <= 5;
    if (fluide(elevee)) return 'Élevée';
    if (fluide(auto)) return 'Auto';
    // Sur un écran à fréquence plus modeste, privilégier la stabilité ou la résolution adaptative.
    if (eco.fps > auto.fps*1.12 || eco.p95 < auto.p95*.85) return 'Économie';
    return 'Auto';
  }

  if (enfant) document.documentElement.classList.add('bench-child');
  // Échange local uniquement, avec vérification de l'origine et du cadre destinataire.
  const origine = () => location.origin === 'null' ? '*' : location.origin;
  const message = (type, valeur) => window.parent.postMessage({ dogaanBenchmark: true, type, valeur }, origine());
  let cadre = null, actif = false, rapport = null, delai = null, ouvrant = null, minuterie = null;
  const ouvert = () => !enfant && !!document.getElementById('benchmarkPanel')?.open;
  function texte(id, valeur) { const el=document.getElementById(id); if(el.textContent!==valeur)el.textContent=valeur; }
  const dimension = a => a[0] + ' × ' + a[1];
  function fermer() {
    if (!ouvert()) return false;
    clearTimeout(delai);
    clearInterval(minuterie);
    actif = false;
    cadre?.remove(); cadre = null;
    $('benchmarkPanel').close();
    if (!document.hidden) Snd.pause(false);
    ouvrant?.focus({preventScroll:true}); ouvrant = null;
    return true;
  }
  function fin(erreur) {
    clearTimeout(delai); clearInterval(minuterie);
    actif = false; cadre?.remove(); cadre = null;
    $('benchRunning').hidden = true; $('benchResult').hidden = false;
    $('benchExport').hidden = true; $('benchJson').hidden = true; $('benchTableWrap').hidden=true;
    texte('benchResultTitle', tr(erreur));
    $('benchRows').replaceChildren(); texte('benchAdvice','');
    $('benchDone').focus();
  }
  function afficher(data) {
    fin('Résultats du benchmark');
    rapport = {...data,build:data.build||BENCH_BUILD};
    texte('benchResultTitle',tr('Résultats du benchmark')+' · '+BENCH_BUILD);
    $('benchTableWrap').hidden=false; const corps = $('benchRows'), labels = [...$('benchTableWrap').querySelectorAll('th')].map(e=>e.textContent);
    for (const r of data.profils) {
      const row = document.createElement('tr');
      for (const [j,v] of [tr(r.profil) + ' · '+scaleLabel(r.profil) + (r.complet?'':' · '+tr('incomplet')), r.fps.toFixed(1), r.mediane.toFixed(1), r.p95.toFixed(1), r.p99.toFixed(1), r.saccades + ' (' + r.saccadesPct + '%)', dimension(r.resolution.mediane), dimension(r.resolution.min) + ' – ' + dimension(r.resolution.max)].entries()) {
        const c = document.createElement('td'); c.textContent = v; c.dataset.label=labels[j]; row.append(c);
      }
      corps.append(row);
    }
    const profil = recommande(data.profils);
    texte('benchAdvice', profil ? tr(data.profils.every(r=>r.complet) ? 'Profil conseillé : {profil}' : 'Mesure partielle · profil conseillé : {profil}',{profil:tr(profil)+' · '+scaleLabel(profil)}) : tr('Mesure incomplète : relance le benchmark.'));
    $('benchExport').hidden = false;
    const cpuRows=data.profils.map(r=>{const c=r.cpu;if(!c)return '';return tr(r.profil)+' '+scaleLabel(r.profil)+': sim '+c.sim.median+' / HUD+audio '+c.hud.median+' / geometry '+Math.max(0,c.draw.median-c.render.median).toFixed(2)+' / submit '+c.render.median+' ms · '+c.calls.median+' calls';}).filter(Boolean);let info=$('benchCPU');if(!info){info=document.createElement('p');info.id='benchCPU';info.style.cssText='font-size:11px;line-height:1.45;text-align:center;margin:0;white-space:pre-line';$('benchTableWrap').after(info)}info.textContent=cpuRows.join('\n');
  }
  function lancer(e) {
    if (ouvert() || !['menu','pause'].includes(mode)) return;
    ouvrant = e.currentTarget; rapport = null; actif = true;
    $('benchRunning').hidden = false; $('benchResult').hidden = true; $('benchJson').hidden = true;
    texte('benchProgress',tr('Préparation…')); $('benchBar').value = 0;
    $('benchmarkPanel').showModal(); $('benchCancel').focus();
    keys.clear(); doubleTap.reset(); Snd.pause(true);
    cadre = document.createElement('iframe'); cadre.id = 'benchFrame'; cadre.title = tr('Scène du benchmark'); cadre.tabIndex = -1;
    const url = new URL(location.href); url.search = ''; url.hash = '';
    url.searchParams.set('benchmark','1'); url.searchParams.set('lang',Language.english?'en':'fr'); url.searchParams.set('ordre',String(Date.now()%3));
    cadre.src = url.href; $('benchView').append(cadre);
    delai = setTimeout(()=> { if (actif) fin('Le benchmark n’a pas pu démarrer.'); }, 25000);
    // Arrêter plutôt que mélanger les mesures si le navigateur change la taille ou le focus de l'application.
    const w=innerWidth,h=innerHeight; minuterie = setInterval(()=>{if(actif&&(innerWidth!==w||innerHeight!==h||document.hidden))fin('Benchmark interrompu. Relance-le pour comparer les profils.');},300);
  }
  async function exporter() {
    if (!rapport) return;
    const json=JSON.stringify(rapport,null,2), fic=new File([json],'dogaan-benchmark-rg505-4-'+rapport.version+'.json',{type:'application/json'});
    $('benchJson').hidden=false; $('benchJson').value=json;
    try { if (navigator.canShare?.({files:[fic]})) { await navigator.share({files:[fic]}); return; } } catch(e) { if(e.name==='AbortError')return; }
    // Une WebView Android ne sait pas toujours enregistrer un blob ; offrir une copie locale.
    if (window.Dogaan) {
      try { await navigator.clipboard.writeText(json); texte('benchAdvice',tr('Résultats JSON copiés.')); return; } catch { $('benchJson').hidden=false; $('benchJson').value=json; $('benchJson').focus(); $('benchJson').select(); return; }
    }
    const href=URL.createObjectURL(fic), a=document.createElement('a'); a.href=href;a.download=fic.name;a.click();setTimeout(()=>URL.revokeObjectURL(href),3000);
  }
  function monter() {
    if (enfant) return;
    for (const id of ['benchBtn','benchBtn2']) $(id).addEventListener('click',lancer);
    $('benchCancel').addEventListener('click',fermer);$('benchDone').addEventListener('click',fermer);$('benchExport').addEventListener('click',exporter);
    $('benchmarkPanel').addEventListener('cancel',e=>{e.preventDefault();fermer();});
    window.addEventListener('message',e=>{
      if (!actif || e.source !== cadre?.contentWindow || e.origin !== location.origin || !e.data?.dogaanBenchmark) return;
      const {type,valeur:v}=e.data;
      if(type==='pret'){clearTimeout(delai);delai=setTimeout(()=>{if(actif)fin('Benchmark interrompu. Relance-le pour comparer les profils.');},REGLAGES.limite*3*1000+10000);}
      if(type==='progression'){texte('benchProgress',tr('{profil} · {n}/3', {profil:tr(v.profil),n:v.n}));$('benchBar').value=v.progression;}
      if(type==='resultats') afficher(v);
      if(type==='erreur') fin('Benchmark interrompu. Relance-le pour comparer les profils.');
    });
    document.addEventListener('visibilitychange',()=>{if(actif&&document.hidden)fin('Benchmark interrompu. Relance-le pour comparer les profils.');});
  }

  function demarrerEnfant() {
    if (!enfant) return;
    const offset = Math.max(0, Math.min(2, Number(params.get('ordre'))||0)), ordre = [...PROFILS.slice(offset), ...PROFILS.slice(0,offset)], resultats = [];
    const origRandom = Math.random, w=innerWidth,h=innerHeight;
    let i=0, premier=0, precedent=0, temps=0, mesurees=[], active=true, puissance=false, route=0, lastProgress=-1;
    // Le contexte dédié n'initialise ni le moteur audio ni les vibrations.
    Snd.init=()=>{}; S.mode='arcade'; S.tuto=false; S.musicMute=S.fxMute=true; S.cmd='gestes'; newGame(true);
    function scene() {
      Math.random=rng(REGLAGES.graine);
      S.gfx=ordre[i]; carI=0; S.car='vx'; clock=headAcc=0;
      start(false); setMode('run'); seed=12.8; G.seed=REGLAGES.graine;
      G.z=1; G.route=[1]; G.cp=3; G.s=G.cpS[2]+30; route=G.s; G.cpS[3]=route+3400; G.t=60;
      G.cars=[];G.items=[];G.fx=[];G.bits=[];G.rings=[];G.J=null;G.wall=null;
      G.v=baseV(G.cp);G.energy=100;G.safe=100;G.mult=8;G.combo=35;G.comboT=G.comboM=4.2;G.dog=100;G.fury=G.combo+G.furyN;
      section(G.s);wallOff();G.liftS=0;
      // Scénario identique : du trafic, puis un bouchon placé à portée du pouvoir.
      if(!G.J){ G.jr=false; for(let n=0;n<16&&!G.J;n++){G.seed=REGLAGES.graine+n;G.jr=false;jamRoll(route+480);} }
      touch.id=1; G.tx=0; G.nextRamp=1e9; G.nextPad=1e9; setQuality(); GFX.calm=S.calm;
      buildPath(); hud(); premier=precedent=temps=0;mesurees=[];puissance=false;lastProgress=-1;
    }
    function terminer(err=false) {
      active=false; Math.random=origRandom;
      if(err) message('erreur',null);
      else message('resultats',{version:VERSION,build:BENCH_BUILD,scenario:'ville-dogaan-1-rg505-lite-post',graine:REGLAGES.graine,ordre,profils:resultats,mesure:'intervalles RAF de rendu, saccade > 50 ms',effetsReduits:S.calm});
    }
    function image(now) {
      if(!active)return;
      if(document.hidden||innerWidth!==w||innerHeight!==h||mode!=='run'||GFX.r.getContext().isContextLost())return terminer(true);
      if(!premier){premier=precedent=now;requestAnimationFrame(image);return;}
      const delta=now-precedent;precedent=now;const raw=Math.min(.1,delta/1000);
      if(temps>=REGLAGES.chaud&&delta>0) mesurees.push({ms:delta,w:GFX.w,h:GFX.h,cpu:GFX.perfCPU});
      temps+=raw;
      G.tx=2.35*Math.sin(temps*1.7);
      G.latch=temps>2&&temps<6; G.turboLevel=G.latch?2:0;
      if(!puissance&&G.J&&G.s>=G.J.a-110){puissance=true;dogaan();}
      adaptQuality(raw);tick(raw,now);
      const n=Math.floor(temps/(REGLAGES.chaud+REGLAGES.mesure)*100);
      if(n!==lastProgress){lastProgress=n;message('progression',{profil:ordre[i],n:i+1,progression:Math.min(1,(i+temps/(REGLAGES.chaud+REGLAGES.mesure))/3)});}
      const complet=temps>=REGLAGES.chaud+REGLAGES.mesure;
      if(complet||now-premier>=REGLAGES.limite*1000){
        resultats.push(bilan(ordre[i],mesurees,complet));
        if(++i===ordre.length)return terminer();
        scene();
      }
      requestAnimationFrame(image);
    }
    message('pret',null); scene(); requestAnimationFrame(image);
  }
  return { enfant, langue, ouvert, fermer, monter, demarrerEnfant, message, bilan, percentile, recommande };
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Benchmark;
