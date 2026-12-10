// Все этажи 1-1…4-20 подряд: на каждой сцене — все её события и сюжетные бои, потом выход с этажа
import {H,run} from '../harness';
const {q,T,R,P,SE,N,SM,D,I,SI,s,out,show,sh,st,call,jump,ev,npc,step,zone,enter,fight,npcs,mod,city,tojump,guide,items,start,clearLog,setIds}=H;
run(async()=>{
 const floors=P.Floors.filter((f:any)=>f.sort>=1&&f.sort<=67).sort((a:any,b:any)=>a.sort-b.sort);
 await start(floors[0].sceneid);show('старт '+floors[0].floor);
 const evOf=(sc:number)=>[...D.eventScene.entries()].filter(([,x]:any)=>x===sc).map(([e]:any)=>e).sort((a:number,b:number)=>a-b);
 const allSt=()=>{const S=T.States(s.userData);return Object.keys(S).sort().map(i=>i+':'+S[i].status).join(' ')};
 for(const f of floors){
  for(const sc of [f.sceneid,...(f.smallnodeid||[])]){
   try{await enter(sc);}catch(e:any){out('ERR enter',sc,e.message)}
   for(const e of evOf(sc)){try{await ev(e)}catch(x:any){out('ERR ev',e,x.message)}}
   for(const m of SM.modules.filter((x:any)=>x.scene===sc)){try{await mod(m.id)}catch(x:any){out('ERR mod',m.id,x.message)}}
   out('    NPC',sc,npcs(sc));
  }
  try{await zone(f.sceneid)}catch(e:any){out('ERR zone',f.floor,e.message)}
  show('этаж '+f.floor);out('    задания:',allSt());
  out('    события:',D.FinishedEvents(s.userData).length,'модули:',JSON.stringify(s.userData.PlayerInfo.UserInfo.storyModules));
 }
});
