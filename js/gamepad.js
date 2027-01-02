'use strict';
// Mappage Gamepad API standard : zone morte puis réponse analogique proportionnelle.
// Les boutons Android sont transmis par le pont natif sous le même format.
const PadInput = (function () {
  const num = v => Number.isFinite(v) ? Math.max(-1,Math.min(1,v)) : 0;
  const dead = (v, d=.18) => Math.abs(v)<=d?0:Math.sign(v)*(Math.abs(v)-d)/(1-d);
  const pressed = (p,i) => {const b=p?.buttons?.[i];return typeof b==='number'?b>.55:!!b&&(b.pressed||b.value>.55)};
  const read = p => {const left=pressed(p,14),right=pressed(p,15),up=pressed(p,12),down=pressed(p,13);const x=left||right?Number(right)-Number(left):dead(num(p?.axes?.[0]));const y=up||down?Number(down)-Number(up):dead(num(p?.axes?.[1]));return {axis:x,y,left:x<-.45,right:x>.45,up:y<-.55,down:y>.55,turbo:pressed(p,7),rembobiner:pressed(p,6),dogaan:pressed(p,0),ralenti:pressed(p,4),wheelie:pressed(p,1),direct:pressed(p,2),pause:pressed(p,9),confirm:pressed(p,0),back:pressed(p,1)}};
  let index=null,last={},connected=false,attenteNeutre=false;
  const engaged = s => Object.values(s).some(v=>typeof v==='boolean'&&v)||Math.abs(s.axis)>.05||Math.abs(s.y)>.05;
  function reset(neutre=false){index=null;last={};connected=false;attenteNeutre=neutre}
  function poll(pads){
    const choices=Array.from(pads||[]).filter(p=>p&&p.connected!==false);
    const active=choices.find(p=>p.index===index);
    const selected=(active&&engaged(read(active))?active:null)||choices.find(p=>engaged(read(p)))||active||choices[0];
    const lost=connected&&!active;
    if(!selected){reset(attenteNeutre);return {connected:false,lost,axis:0,held:{},edges:{}}}
    if(selected.index!==index){index=selected.index;last={}}
    connected=true;const held=read(selected),edges={};
    if(attenteNeutre){if(!engaged(held))attenteNeutre=false;return {connected:true,lost,axis:0,held:{},edges:{}};}
    for(const [k,v] of Object.entries(held))if(typeof v==='boolean')edges[k]=v&&!last[k];last=held;
    return {connected:true,lost,axis:held.axis,held,edges,id:selected.id||'Gamepad',mapping:selected.mapping||'unknown'};
  }
  return {read,poll,reset};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PadInput;
