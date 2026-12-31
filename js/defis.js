'use strict';
// Les défis utilisent le moteur normal et une graine fixe ; aucune récompense de mission/Arcade.
const Defis = (() => {
  const liste = [
    {id:'near', titre:'Au millimètre', conseil:'Frôle les véhicules sans les toucher', unite:'Frôlements', stat:'near', duree:25, buts:[3,7,12], voiture:'vx', seed:31415, zone:0},
    {id:'combo', titre:'Enchaînement', conseil:'Enchaîne les frôlements avant la fin du combo', unite:'Multiplicateur', stat:'maxMult', duree:30, buts:[2,3,5], voiture:'vx', seed:16387, zone:1},
    {id:'moto', titre:'Interfile', conseil:'Faufile-toi entre les véhicules à moto', unite:'Frôlements', stat:'near', duree:25, buts:[4,8,12], voiture:'ron', seed:27182, zone:0},
    {id:'boost', titre:'Plein gaz', conseil:'Active les paliers de turbo et dose la réserve', unite:'Pointe (km/h)', stat:'top', duree:20, buts:[180,230,250], voiture:'vx', seed:4517, zone:2},
    {id:'dogaan', titre:'Carnage', conseil:'DOGAAN est prêt : utilise-le pour pulvériser le trafic', unite:'Véhicules pulvérisés', stat:'smash', duree:25, buts:[2,4,8], voiture:'vx', seed:52851, zone:1}
  ];
  const recompenses = [0,10,25,45];
  const get = id=>liste.find(e=>e.id===id);
  const valeur=(e,st)=>Math.max(0,Math.floor(Number(st?.[e.stat])||0));
  const etoiles=(e,v)=>e.buts.filter(b=>v>=b).length;
  const normalise=o=>Object.fromEntries(liste.map(e=>{const s=o?.[e.id];return [e.id,{v:Number.isFinite(s?.v)?Math.max(0,s.v):0,n:Number.isFinite(s?.n)?Math.max(0,Math.min(3,Math.floor(s.n))):0}]}));
  function bilan(s,e,st,abandon=false) {
    const d=s.defis=normalise(s.defis),v=valeur(e,st),n=abandon?0:etoiles(e,v),old=d[e.id],gain=Math.max(0,recompenses[n]-recompenses[old.n]);
    if(!abandon){old.v=Math.max(old.v,v);old.n=Math.max(old.n,n);s.bank=(s.bank||0)+gain;}
    return {v,n,gain};
  }
  return {liste,get,valeur,etoiles,normalise,bilan,recompenses};
})();
if(typeof module!=='undefined') module.exports=Defis;
