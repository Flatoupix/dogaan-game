// Trailer, entre la signature GAMEDAVE et l'écran titre. Fin, passage ou panne mènent tous à l'écran titre.
'use strict';
function mountTrailer(doc, { load, muted, next, after, cancelAfter }) {
  const screen = doc.getElementById('trailer'), skip = doc.getElementById('trailerSkip'), video = doc.getElementById('trailerVideo');
  if (!screen || !skip || !video) return;
  let state = 'loading', ready = false, guard = null, inertBefore = [];
  function finish() {
    if (state === 'done') return;
    const shown = state === 'shown'; state = 'done';
    cancelAfter(guard); media.cancel(); doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('visibilitychange', onVisibility);
    screen.hidden = true; video.pause(); video.removeAttribute('src'); video.load();
    for (const [el, old] of inertBefore) el.inert = old;
    if (shown) next();
  }
  function play() {
    if (state !== 'shown' || !ready || doc.hidden) return;
    video.muted = muted();
    // Un navigateur refuse le son avant le premier geste : l'image passe quand même. L'application, elle, a toujours le son.
    video.play().catch(e => { if (e.name !== 'NotAllowedError' || video.muted) throw e; video.muted = true; return video.play(); }).catch(e => { if (e.name !== 'AbortError') finish(); });
  }
  function onVisibility() { if (doc.hidden) video.pause(); else play(); }
  function onKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat && ['Enter', ' ', 'Escape'].includes(e.key)) finish();
  }
  skip.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); finish(); });
  video.addEventListener('ended', finish);
  video.addEventListener('playing', () => cancelAfter(guard));
  video.addEventListener('error', () => { if (video.hasAttribute('src')) finish(); });
  const media = load();
  media.url.then(url => { if (state === 'done') return; video.src = url; ready = true; play(); }).catch(finish);
  return {
    // Fond noir dès le début du fondu de GAMEDAVE, pour ne jamais découvrir l'écran titre avant la vidéo
    cover() { if (state === 'loading') screen.hidden = false; },
    show() {
      if (state === 'done') { next(); return; }
      if (state !== 'loading') return;
      state = 'shown'; screen.hidden = false;
      inertBefore = Array.from(doc.body.children).filter(el => el !== screen && el.tagName !== 'SCRIPT').map(el => [el, el.inert]);
      for (const [el] of inertBefore) el.inert = true;
      doc.addEventListener('keydown', onKey, true); doc.addEventListener('visibilitychange', onVisibility);
      skip.focus({ preventScroll: true });
      guard = after(finish, 8000); // vidéo trop lente à venir : on n'attend pas
      play();
    },
    cancel: finish
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { mountTrailer };
if (typeof document !== 'undefined' && (typeof Benchmark === 'undefined' || !Benchmark.enfant)) window.DogaanTrailer = mountTrailer(document, {
  load() {
    const stop = new AbortController(); let blob = null;
    // Une image plus tard : la WebView connaît alors sa taille. En entier, comme les musiques : la lecture ne dépend plus du réseau.
    const url = new Promise(r => requestAnimationFrame(r))
      .then(() => fetch(`js/assets/trailer/${innerWidth > innerHeight ? 'paysage' : 'portrait'}.mp4`, { signal: stop.signal }))
      .then(r => { if (!r.ok) throw r.status; return r.blob(); }).then(b => blob = URL.createObjectURL(b));
    return { url, cancel() { stop.abort(); if (blob) URL.revokeObjectURL(blob); } };
  },
  // Le mix du trailer est une seule piste audio ; le réglage Musique le coupe aussi.
  muted: () => typeof S !== 'undefined' && (S.musicMute ?? S.mute),
  next: () => window.DogaanTitle?.show(),
  after: setTimeout, cancelAfter: clearTimeout
});
