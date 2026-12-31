// Encadré de lancement GAMEDAVE : même durée et identité que Koniwa.
'use strict';
function mountGamedaveSplash(doc, { reduceMotion, after, cancelAfter, nextFrame } = {}) {
  const screen = doc.getElementById('gamedaveSplash');
  if (!screen || screen.hidden) return;
  let state = 'visible', timer = null, fadeTimer = null;
  const siblings = Array.from(doc.body.children).filter(el => el !== screen && el.tagName !== 'SCRIPT');
  const inertBefore = siblings.map(el => [el, el.inert]);
  for (const [el] of inertBefore) el.inert = true;
  screen.focus({preventScroll:true});
  function finish() {
    if (state === 'done') return;
    state = 'done';
    if (timer !== null) cancelAfter(timer);
    if (fadeTimer !== null) cancelAfter(fadeTimer);
    doc.removeEventListener('keydown', onKey, true);
    screen.removeEventListener('click', onClick);
    screen.removeEventListener('transitionend', onFade);
    screen.hidden = true;
    for (const [el, old] of inertBefore) el.inert = old;
    if (typeof window !== 'undefined' && window.DogaanTrailer) window.DogaanTrailer.show();
    else if (typeof window !== 'undefined' && window.DogaanTitle) window.DogaanTitle.show();
    else if (doc.body.dataset.mode === 'menu') doc.getElementById('play')?.focus({preventScroll:true});
  }
  function dismiss() {
    if (state !== 'visible') return;
    if (typeof window !== 'undefined') window.DogaanTrailer?.cover();
    if (timer !== null) cancelAfter(timer);
    if (reduceMotion()) { finish(); return; }
    state = 'fading';
    screen.classList.add('fading');
    fadeTimer = after(finish, 530); // filet de sécurité si transitionend est indisponible
  }
  function onClick(e) { e.preventDefault(); e.stopPropagation(); dismiss(); }
  function onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // Le premier geste ne doit pas aussi sélectionner une voiture ou démarrer une course.
    e.preventDefault(); e.stopImmediatePropagation();
    if (['Enter',' ','Escape'].includes(e.key)) dismiss();
  }
  function onFade(e) { if (state === 'fading' && e.target === screen && e.propertyName === 'opacity') finish(); }
  screen.addEventListener('click',onClick);
  screen.addEventListener('transitionend',onFade);
  doc.addEventListener('keydown',onKey,true);
  // Compter le temps à partir d'une première peinture possible, après le chargement du logo et des scripts.
  nextFrame(() => nextFrame(() => { if (state === 'visible') timer = after(dismiss,2000); }));
}
if (typeof module !== 'undefined' && module.exports) module.exports = { mountGamedaveSplash };
if (typeof document !== 'undefined' && (typeof Benchmark === 'undefined' || !Benchmark.enfant)) mountGamedaveSplash(document,{
  reduceMotion:()=>matchMedia('(prefers-reduced-motion: reduce)').matches,
  after:setTimeout,cancelAfter:clearTimeout,nextFrame:requestAnimationFrame
});
