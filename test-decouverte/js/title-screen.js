// Écran titre, après la signature GAMEDAVE et avant le garage. Affiché dès le chargement, sous GAMEDAVE,
// pour que le fondu de la signature ne découvre jamais le garage.
'use strict';
// Une phrase au hasard par lancement. Banales au début, elles prennent leur sens une fois la fin connue (#5) :
// ne jamais y nommer l'accident, le coma ou la mort d'Akari.
const PHRASES=[
  'Tu m’entends, Toki ?',
  'Je t’attends. Prends ton temps.',
  'Encore une fois ?',
  'C’est drôle, il est toujours la même heure.',
  'On y est presque. Comme d’habitude.',
  'Promis, cette fois je serai à l’heure.',
  'Quelqu’un a laissé la lumière allumée.',
  'La mer est belle, d’ici. Tu l’as vue ?'
];
function mountDogaanTitle(doc, translate = text => text) {
  const screen=doc.getElementById('titleScreen'), start=doc.getElementById('titleStart'), sound=doc.getElementById('titleSound'), line=doc.getElementById('titleLine');
  if(!screen||!start||!sound)return;
  let callbacks=null, shown=false, dismissed=false, inertBefore=[];
  function music(){try{callbacks?.music();}catch(e){console.warn('Musique du titre',e);}}
  function refresh(){start.disabled=!callbacks;start.textContent=translate(callbacks?'Toucher pour commencer':'Chargement…');sound.disabled=!callbacks;sound.textContent=translate(callbacks?.muted()?'Son coupé':'Son activé');}
  function onKey(e){if(!shown||dismissed||e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==='Tab')return;e.stopImmediatePropagation();if(e.key==='Escape'){e.preventDefault();enter();} // Enter/Espace gardent l'activation du bouton focalisé
  }
  function hide(cut){if(dismissed)return;dismissed=true;if(cut){screen.classList.add('leaving');screen.addEventListener('animationend',e=>{if(e.target===screen)screen.hidden=true;});}else screen.hidden=true;for(const [el,old] of inertBefore)el.inert=old;doc.removeEventListener('keydown',onKey,true);doc.getElementById('play')?.focus({preventScroll:true});}
  function enter(){if(!shown||dismissed||!callbacks)return;music();hide(true);}
  start.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();enter();});
  sound.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(!callbacks)return;callbacks.toggle();music();refresh();});
  return {
    show(){if(shown||dismissed)return;shown=true;if(line)line.textContent=translate(PHRASES[Math.floor(Math.random()*PHRASES.length)]);inertBefore=Array.from(doc.body.children).filter(el=>el!==screen&&el.tagName!=='SCRIPT').map(el=>[el,el.inert]);for(const[el]of inertBefore)el.inert=true;doc.addEventListener('keydown',onKey,true);refresh();if(callbacks){music();start.focus({preventScroll:true});}},
    ready(c){callbacks=c;if(shown&&!dismissed){refresh();music();start.focus({preventScroll:true});}},
    cancel(){if(shown)hide();else{dismissed=true;screen.hidden=true;}}
  };
}
if(typeof module!=='undefined'&&module.exports)module.exports={mountDogaanTitle,PHRASES};
if(typeof document!=='undefined'&&(typeof Benchmark==='undefined'||!Benchmark.enfant))window.DogaanTitle=mountDogaanTitle(document,tr);
