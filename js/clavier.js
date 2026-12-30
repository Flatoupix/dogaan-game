// Les positions physiques restent stables (ZQSD sur AZERTY, WASD sur QWERTY).
'use strict';
const Clavier = (() => {
  const PRESETS = Object.freeze({ gauche: 'ArrowLeft', droite: 'ArrowRight', turbo: 'ArrowUp', rembobiner: 'ArrowDown', dogaan: 'Space', ralenti: 'KeyF', wheelie: 'KeyS', pause: 'Escape' });
  const ALIAS = Object.freeze({ KeyA: 'gauche', KeyD: 'droite', KeyW: 'turbo', ShiftLeft: 'turbo', ShiftRight: 'turbo', KeyP: 'pause' });
  const actions = Object.keys(PRESETS);
  const titres = { gauche: 'Gauche', droite: 'Droite', turbo: 'Turbo', rembobiner: 'Rembobiner', dogaan: 'DOGAAN', ralenti: 'Ralenti', wheelie: 'Wheelie', pause: 'Pause' };
  const pictos = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Espace', Escape: 'Échap' };
  // M et R gardent leur rôle global ; Entrée/Tab/Échap servent aussi aux écrans et à la navigation.
  const possible = (code, action) => code === 'Escape' ? action === 'pause' : typeof code === 'string' && /^(Arrow(Left|Right|Up|Down)|Space|Key[A-LN-QS-Z]|Digit[0-9])$/.test(code);
  const valeur = (code, label) => ({ code, label: typeof label === 'string' && /^[\p{L}\p{N}\p{P}\p{S}]$/u.test(label) ? label : '' });
  const defauts = () => Object.fromEntries(actions.map(a => [a, valeur(PRESETS[a])]));
  function normalise(s) {
    const d = defauts(), r = {};
    for (const a of actions) {
      const v = s?.[a]; r[a] = possible(v?.code, a) ? valeur(v.code, v.label) : d[a];
    }
    // Une sauvegarde ancienne ou abîmée ne doit jamais rendre une action inaccessible.
    return new Set(actions.map(a => r[a].code)).size === actions.length ? r : d;
  }
  function action(map, code) {
    if (code === 'Escape') return 'pause';
    const a = actions.find(a => map[a].code === code);
    if (a) return a;
    const alias = Object.hasOwn(ALIAS, code) ? ALIAS[code] : null;
    return alias && map[alias].code === PRESETS[alias] ? alias : null;
  }
  function tenue(map, keys, a) { for (const code of keys) if (action(map, code) === a) return true; return false; }
  function attribue(map, a, code, key) {
    if (!actions.includes(a) || !possible(code, a)) return { erreur: 'Touche réservée ou non prise en charge' };
    const conflit = actions.find(b => b !== a && map[b].code === code);
    if (conflit) return { conflit };
    return { map: { ...map, [a]: valeur(code, typeof key === 'string' ? key.toUpperCase() : '') } };
  }
  const nom = (map, a, tr = t => t) => {
    const v = map[a]; return pictos[v.code] ? tr(pictos[v.code]) : v.label || v.code.replace(/^(Key|Digit)/, '');
  };
  return { actions, titres, defauts, normalise, action, tenue, attribue, nom };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Clavier;
