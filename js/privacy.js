// La politique Android s'ouvre au-dessus du jeu, sans navigation du document principal.
// Le lien n'est ajouté que par MainActivity ; la version web garde son garage inchangé.
'use strict';
function mountDogaanPrivacy(doc, translate = text => text) {
  const panel = doc.getElementById('privacyOverlay'), back = doc.getElementById('privacyBack'), body = doc.getElementById('privacyBody');
  let link, inertBefore = [];
  function close() {
    if (panel.hidden) return false;
    panel.hidden = true; if (panel.open) panel.close(); body.replaceChildren();
    doc.removeEventListener('keydown', onKey, true);
    for (const [el, old] of inertBefore) el.inert = old;
    inertBefore = [];
    link?.focus({ preventScroll: true });
    return true;
  }
  function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } }
  function open(url) {
    if (!panel.hidden) return;
    const frame = doc.createElement('iframe'); frame.title = translate('Vie privée'); frame.src = url;
    panel.hidden = false; body.replaceChildren(frame);
    inertBefore = Array.from(doc.body.children).filter(el => el !== panel && el.tagName !== 'SCRIPT').map(el => [el, el.inert]);
    for (const [el] of inertBefore) el.inert = true;
    doc.addEventListener('keydown', onKey, true);
    if (typeof panel.showModal === 'function') panel.showModal();
    back.focus({ preventScroll: true });
  }
  back.addEventListener('click', close);
  panel.addEventListener('cancel', e => { e.preventDefault(); close(); });
  return {
    mount(url) {
      if (link) return;
      link = doc.createElement('button'); link.id = 'confid'; link.type = 'button'; link.className = 'link';
      link.textContent = translate('Vie privée'); link.addEventListener('click', () => open(url));
      doc.querySelector('#optionsLegal').append(link);
    },
    close
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { mountDogaanPrivacy };
if (typeof document !== 'undefined') window.DogaanPrivacy = mountDogaanPrivacy(document, tr);
