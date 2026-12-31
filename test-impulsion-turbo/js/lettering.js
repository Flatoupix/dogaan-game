// Les textes sont imprimés dans les WebP. Même couche de texte pour la galerie et la lecture.
// Positions dans le repère 360 × 540 de la planche, avant rotation autour du centre.
'use strict';
const LETTERING = {
  'case-01': ['Not like this…', 10, 32, 340, 53, 39, -4, 'ink'],
  'case-03': ['Shall we go back?', 25, 441, 330, 61, 29, -4, 'note'],
  'case-04': ['8 pm, bus stop. Don’t rush.', 10, 501, 340, 37, 22, 0, 'road'],
  'case-05': ['I’m here.\nWaiting\nfor you.', 168, 352, 83, 43, 13, 11, 'phone'],
  'case-06': ['Again.', 240, 488, 117, 36, 27, -4, 'paper'],
  'case-08': ['…not here.', 154, 400, 180, 51, 30, -4, 'dark'],
  'case-11': ['For Toki', 70, 292, 98, 28, 20, -14, 'note'],
  'arret-3': ['Tu es en retard.', 48, 41, 242, 41, 29, 0, 'paper'],
  'arret-4': ['Je sais. J’ai pris mon temps.', 30, 23, 284, 69, 27, 0, 'paper'],
};

function letterPanel(img, src) {
  const box = img.parentElement;
  box.querySelector('.lettering')?.remove();
  if (!Language.english || !src) return;
  const panel = src.split('/').pop().split('.')[0];
  const entry = LETTERING[panel];
  if (!entry) return;
  const [text, x, y, w, h, size, angle, style] = entry;
  const frame = document.createElement('span'), label = document.createElement('span');
  frame.className = 'lettering';
  frame.setAttribute('aria-hidden', 'true');
  label.className = style;
  label.textContent = panel === 'arret-4' ? tr(text).replace('. ', '.\n') : tr(text);
  label.style.cssText = `left:${x / 3.6}%;top:${y / 5.4}%;width:${w / 3.6}%;height:${h / 5.4}%;font-size:${size / 3.6}cqw;rotate:${angle}deg`;
  frame.append(label);
  img.before(frame);
}
