'use strict';
// Les défis utilisent le moteur normal et une graine fixe ; aucune récompense de mission/Arcade.
const Defis = (() => {
  // Un défi n'est proposé qu'une fois sa mécanique pratiquée. Les anciens records restent accessibles.
  const liste = [
    {id:'near', dec:['near'], titre:'Au millimètre', conseil:'Frôle les véhicules sans les toucher', unite:'Frôlements', stat:'near', duree:25, buts:[3,7,12], voiture:'vx', seed:31415, zone:0},
    {id:'combo', dec:['combo'], titre:'Enchaînement', conseil:'Enchaîne les frôlements avant la fin du combo', unite:'Multiplicateur', stat:'maxMult', duree:30, buts:[2,3,5], voiture:'vx', seed:16387, zone:1},
    {id:'moto', dec:['moto-near'], titre:'Interfile', conseil:'Faufile-toi entre les véhicules à moto', unite:'Frôlements', stat:'near', duree:25, buts:[4,8,12], voiture:'ron', seed:27182, zone:0},
    {id:'souffle', dec:['boost-1','boost-2','boost-3'], titre:'Premier souffle', conseil:'Garde le turbo actif sans heurter le trafic', unite:'Secondes de turbo', stat:'boostSec', duree:25, buts:[2,4,6], voiture:'vx', seed:41519, zone:0, espacement:95},
    {id:'boost', dec:['boost-3'], titre:'Plein gaz', conseil:'Active les paliers de turbo et dose la réserve', unite:'Pointe (km/h)', stat:'top', duree:20, buts:[180,230,250], voiture:'vx', seed:4517, zone:2, espacement:110},
    {id:'slo', dec:['slo'], titre:'Temps suspendu', conseil:'Parcours un maximum de mètres en ralentissant le temps', unite:'Mètres au ralenti', stat:'slowMeters', duree:25, buts:[30,60,90], voiture:'vx', seed:55127, zone:2, espacement:80},
    {id:'rew', dec:['rew'], titre:'Seconde chance', conseil:'Rembobine une séquence puis reprends le contrôle', unite:'Secondes rembobinées', stat:'rewBest', duree:25, buts:[1,2,3], voiture:'vx', seed:85219, zone:3, espacement:90},
    {id:'deux-roues', dec:['deux-roues'], titre:'Équilibre', conseil:'Maintiens la voiture sur deux roues', unite:'Secondes sur deux roues', stat:'twoWheelSec', duree:30, buts:[1,2,4], voiture:'vx', seed:53121, zone:0, espacement:95, minV:90},
    {id:'wheelie', dec:['wheelie'], titre:'Roue levée', conseil:'Maintiens la moto en wheelie sans toucher le trafic', unite:'Secondes en wheelie', stat:'wheelieSec', duree:25, buts:[1,3,5], voiture:'ron', seed:79281, zone:0, espacement:85},
    {id:'magnet', dec:['magnet'], titre:'Attraction', conseil:'Ramasse des éclats grâce à l’aimant', unite:'Éclats attirés', stat:'magnetOrbs', duree:30, buts:[4,8,12], voiture:'vx', seed:41267, zone:2, espacement:100},
    {id:'shield', dec:['shield'], titre:'Carapace', conseil:'Récupère des boucliers et absorbe les impacts', unite:'Chocs absorbés', stat:'shieldBlocks', duree:30, buts:[1,2,3], voiture:'vx', seed:17463, zone:0, espacement:85},
    {id:'fury', dec:['fury'], titre:'Déchaînement', conseil:'Déclenche la Fureur et pulvérise des véhicules', unite:'Véhicules pulvérisés', stat:'furySmash', duree:30, buts:[2,4,7], voiture:'vx', seed:19463, zone:1},
    {id:'dogaan', dec:['dogaan'], titre:'Carnage', conseil:'DOGAAN est prêt : utilise-le pour pulvériser le trafic', unite:'Véhicules pulvérisés', stat:'smash', duree:25, buts:[2,4,8], voiture:'vx', seed:52851, zone:1},
    {id:'wall', dec:['wall'], titre:'À la verticale', conseil:'Emprunte la façade et ramasse ses éclats', unite:'Éclats sur la façade', stat:'wallOrbs', duree:30, buts:[3,7,12], voiture:'vx', seed:45183, zone:1},
    {id:'space', dec:['space'], titre:'Hors orbite', conseil:'Suis les éclats et évite les astéroïdes', unite:'Éclats dans l’espace', stat:'spaceOrbs', duree:35, buts:[6,15,28], voiture:'vx', seed:39167, zone:2}
  ];
  const recompenses = [0,10,25,45];
  const get = id=>liste.find(e=>e.id===id);
  const valeur=(e,st)=>Math.max(0,Math.floor(Number(st?.[e.stat])||0));
  const etoiles=(e,v)=>e.buts.filter(b=>v>=b).length;
  const normalise=o=>Object.fromEntries(liste.map(e=>{const s=o?.[e.id];return [e.id,{v:Number.isFinite(s?.v)?Math.max(0,s.v):0,n:Number.isFinite(s?.n)?Math.max(0,Math.min(3,Math.floor(s.n))):0}]}));
  const disponible=(s,e)=>!!e && ((Array.isArray(s?.discovery) && e.dec.some(id=>s.discovery.includes(id))) ||
    Number(s?.defis?.[e.id]?.n)>0 || Number(s?.defis?.[e.id]?.v)>0);
  const visibles=s=>liste.filter(e=>disponible(s,e));
  function bilan(s,e,st,abandon=false) {
    const d=s.defis=normalise(s.defis),v=valeur(e,st),n=abandon?0:etoiles(e,v),old=d[e.id],gain=Math.max(0,recompenses[n]-recompenses[old.n]);
    if(!abandon){old.v=Math.max(old.v,v);old.n=Math.max(old.n,n);s.bank=(s.bank||0)+gain;}
    return {v,n,gain};
  }
  return {liste,get,valeur,etoiles,normalise,bilan,recompenses,disponible,visibles};
})();
if(typeof module!=='undefined') module.exports=Defis;
