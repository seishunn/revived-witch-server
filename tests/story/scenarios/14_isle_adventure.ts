// Isle Adventure (баннер 21, Activity/IsleAdventure.ts): вступление, остров, сюжет по цепочке, все 18 ступеней дня и ночи
// (задания, солнце, смена времени), покупка построек, уровни участков, ресурсные бои (награда, автоисследование),
// магазин 26 по уровню Beach Stand, ларёк, маски витрины (усиления боёв), арбузы (рекорд, награда, рейтинг).
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),IA=q('data/common/Activity/IsleAdventure');
const C=q('data/common/Activity/client_isle_adventure.json');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/sgetsummeractivityinfo','activity/supdateconstructionevent','activity/supdatesummermissions','activity/ssummeractivityevent','activity/supdatesummerconstruction','activity/sgetsummerconstructionupdatelist','activity/sopensnackshop','activity/soperatemask','activity/sgetdisplayroominfo','battle/sopenwatermelonbosspanel','ranking/sreceivewatermelonreward','ranking/swatermelonchallengeranking','shop/sgetshopinfo','battle/sbattlestart'])spy(p);
const st=()=>IA.GetState(s.userData);
const F=new Map<number,any>(C.functions.map((f:any)=>[f.id,f]));
const cnt=(id:number)=>q('data/common/Shop/ShopConfig').GetItemCount(s.userData,id);
const give=async(items:[number,number][])=>{await q('data/common/Item/AddItem').default(s,items,true)};
const roles={roleIdList:[1,2],roleLvList:[10,10],roleBreakList:[0,0],roleSkinList:[0,0],runeLevelList:[0,0]};
const miss=()=>IA.MissionList(st()).map((m:any)=>`${m.ID}:${m.value}${m.isFinish?'✓':''}`).join(' ');
const fight=async(land:number,fid:number)=>{s.userData.PlayerInfo.SpiritInfo.spirit=999;await IA.OnEvent(s,land,fid,1);return IA.BattleEnd(s,fid,true,0,roles)};
run(async()=>{
 await start(13002);
 Math.random=()=>0.3; // «может выпасть» — всегда (чтобы результат не менялся)
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 E.GetEvents().events[21]={enabled:true,start:0,end:0};
 IA.SendInfo(s);let info=last.sgetsummeractivityinfo;
 out('--- первый вход: firstEnter',info.firstEnter,'| ступень',info.state,'| участков',info.constructions.length,'| задания',info.missions.map((m:any)=>m.ID).join(','),'| магазин построек',info.constructionRedpoint);
 IA.SendInfo(s);info=last.sgetsummeractivityinfo;out('    второй вход: firstEnter',info.firstEnter);
 const evs=info.constructions.filter((c:any)=>c.event.length).map((c:any)=>`${c.ID}:[${c.event}]`);out('    события на участках:',evs.join(' '));
 out('    смена времени без заданий:',IA.ChangeTime(s));
 out('    чужое событие 9001102:',await IA.OnEvent(s,230,9001102,0));
 // проходим ступени: сюжет, задания, постройки, уровни, ресурсные бои — пока не наберётся солнце
 for(let guard=0;guard<40;guard++){
  const state=st().state;const t=C.times.find((x:any)=>x.id===state);
  const log:string[]=[];
  for(let step=0;step<200;step++){
   let acted=false;
   for(const c of IA.Constructions(st())){
    const f0=F.get(c.event[0]);if(!f0||![1,2,3].includes(f0.type))continue;
    if(f0.type===2){await fight(c.ID,f0.id);log.push('бой '+f0.id)}else{await IA.OnEvent(s,c.ID,f0.id,0);log.push((f0.type===3?'сценка ':'сюжет ')+f0.id)}
    acted=true;break;
   }
   if(acted)continue;
   for(const m of IA.MissionList(st())){
    if(m.isFinish)continue;const md=C.missions.find((x:any)=>x.id===m.ID);
    if((md.type===1||md.type===2)&&F.get(md.functionID)?.type===4){
     // ресурсные бои открываются по цепочке сложностей и уровню участка
     const landId=C.lands.find((l:any)=>String(l.functionList).split(';').map(Number).includes(md.functionID)).id;
     const c=IA.Constructions(st()).find((x:any)=>x.ID===landId);
     const next=c.event.filter((e:number)=>!st().cleared.includes(e)).sort((x:number,y:number)=>x-y)[0];
     if(next){await fight(landId,next);log.push('рес.бой '+next);acted=true;break}
     if(F.get(md.functionID).level>IA.LevelOf(st(),landId)){const r=C.levelUp.find((x:any)=>x.landID===landId&&x.level===IA.LevelOf(st(),landId)+1);await give(r.itemID.map((id:number,i:number)=>[id,r.itemAmount[i]]));const err=await IA.UpdateConstruction(s,landId);log.push(`участок ${landId}${err?' — '+err:' ур.'+IA.LevelOf(st(),landId)}`);acted=!err;if(acted)break}
    }
    if(md.type===4){
     const lv=C.levelUp.find((r:any)=>r.id===md.functionID);const landId=lv?lv.landID:C.lands.find((l:any)=>String(l.functionList).split(';').map(Number).includes(md.functionID)).id;
     const r=lv?C.levelUp.find((x:any)=>x.landID===landId&&x.level===IA.LevelOf(st(),landId)+1):null;
     const land=C.lands.find((l:any)=>l.id===landId);
     await give((IA.LevelOf(st(),landId)?(r?r.itemID.map((id:number,i:number)=>[id,r.itemAmount[i]]):[]):land.itemID.map((id:number,i:number)=>[id,land.itemAmount[i]])) as any);
     const err=await IA.UpdateConstruction(s,landId);log.push(`участок ${landId}${err?' — '+err:' ур.'+IA.LevelOf(st(),landId)}`);acted=!err;if(acted)break;
    }
    if(md.type===3){
     const land=IA.Constructions(st()).find((c:any)=>c.event.some((e:number)=>F.get(e)?.type===4&&(q('data/common/Activity/client_isle_adventure.json').battles.find((b:any)=>b.id===F.get(e).battleID)?.sureDropItems||[]).includes(md.item)));
     if(land){const fid=Math.max(...land.event.filter((e:number)=>F.get(e)?.type===4));await fight(land.ID,fid);acted=true;break}
    }
   }
   if(!acted)break;
  }
  const sun=IA.Sunlight(st());
  out(`--- ступень ${state} (${t.dayOrNight===1?'день':'ночь'}): ${log.length?log.slice(0,14).join(', ')+(log.length>14?` … всего ${log.length}`:''):'—'} | задания ${miss()} | солнце ${sun}/${t.timePointMax}`);
  if(state===17&&guard>20)break;
  const err=IA.ChangeTime(s);if(err){out('    смена времени:',err);break}
  if(state===17||state===18){out('    после всего сюжета:',state,'->',st().state);if(guard>25)break}
 }
 const story=C.functions.filter((f:any)=>f.type<=3).map((f:any)=>f.id);
 out('--- сюжет пройден:',story.filter((f:number)=>st().done.includes(f)).length,'из',story.length,'| постройки',st().built.join(','),'| уровни',JSON.stringify(st().levels));
 // ресурсный бой: награда, бонус кукол события и масок
 const team=s.userData.PlayerInfo.Lineups.find((l:any)=>l.id===1).roles;const keep=team.map((r:any)=>r.slice());
 out('--- ресурсный 9001407 (40 энергии): награда',JSON.stringify(IA.BattleRewards(s.userData,9001407,1)));
 team[0][1]=63;team[1][1]=41;out('    с куклами 63 (+20%) и 41 (+10%) у ночного 9001447:',JSON.stringify(IA.BattleRewards(s.userData,9001447,1)));team.forEach((r:any,i:number)=>r[1]=keep[i][1]);
 out('    автоисследование 9001401:',IA.CanAutoExplore(s.userData,9001401),'| не пройденный 9001408:',IA.CanAutoExplore(s.userData,9001408));
 // магазин 26
 sent=[];const shopLand=IA.Constructions(st()).find((c:any)=>c.ID===12);
 await IA.OnEvent(s,12,9001501,0);out('--- Beach Stand ур.',IA.LevelOf(st(),12),': пакеты',sent.join(' '),'| магазин',last.sgetshopinfo?.shopId,'товаров',last.sgetshopinfo?.goods?.length,'| событие на участке',shopLand?.event);
 // маски
 sent=[];await IA.OnEvent(s,8,9001801,0);out('--- витрина: пакеты',sent.join(' '),'| масок',last.sgetdisplayroominfo.masks.length);
 const m1=C.masks.find((m:any)=>m.id===1);await give(m1.itemID.map((id:number,i:number)=>[id,m1.itemNum[i]]));
 await IA.OperateMask(s,1,1);out('    открыть маску 1:',last.soperatemask.state,'| надеть:',(await IA.OperateMask(s,1,2),last.soperatemask.state),'| надеть закрытую 2:',(await IA.OperateMask(s,2,2),last.soperatemask.result));
 last.sbattlestart=null;s.userData.PlayerInfo.SpiritInfo.spirit=999;await IA.OnEvent(s,1,9001401,1);out('    бой с маской: баффы',(last.sbattlestart?.battleInfo?.battleBuffs||[]).map((b:any)=>b.id).join(','),'| бой',last.sbattlestart?.battleInfo?.battleid,'сцена',last.sbattlestart?.battleInfo?.battleSceneId);IA.BattleEnd(s,9001401,true,0,roles);
 // ларёк
 const now=Date.now,at=(h:number,m:number)=>{const d=new Date();d.setHours(h,m,0,0);return d.getTime()};
 (Date as any).now=()=>at(10,0);IA.SendSnack(s);let k=last.sopensnackshop;out('--- ларёк в 10:00: открыт',k.isOpen,'| до открытия, мин',Number(k.leftTime)/60000,'| еда есть',k.snack>0,'| поесть:',await IA.HaveSnack(s));
 (Date as any).now=()=>at(12,30);s.userData.PlayerInfo.SpiritInfo.spirit=0;s.userData.PlayerInfo.SpiritInfo.leftTime=Date.now();
 IA.SendSnack(s);k=last.sopensnackshop;out('    в 12:30: открыт',k.isOpen,'| до закрытия, мин',Number(k.leftTime)/60000,'| поесть:',await IA.HaveSnack(s)||'ok','| энергия',s.userData.PlayerInfo.SpiritInfo.spirit,'| съедено',last.sopensnackshop.used,'| ещё раз:',await IA.HaveSnack(s));
 (Date as any).now=()=>at(18,10);IA.SendSnack(s);out('    в 18:10: открыт',last.sopensnackshop.isOpen,'| съедено',last.sopensnackshop.used);
 (Date as any).now=now;
 // арбузы
 last.sbattlestart=null;s.userData.PlayerInfo.SpiritInfo.spirit=999;await IA.OnEvent(s,9,9001701,1);out('--- арбуз 9001701: бой',last.sbattlestart?.battleInfo?.battleid);
 IA.BattleEnd(s,9001701,false,1200000,roles);IA.SendMelons(s);out('    панель:',JSON.stringify(last.sopenwatermelonbosspanel.bosses,(k,v)=>typeof v==='bigint'?Number(v):v));
 const d0=cnt(35008);await IA.ReceiveMelonReward(s,9001701);out('    награда: +',cnt(35008)-d0,'| ещё раз:',(await IA.ReceiveMelonReward(s,9001701),last.sreceivewatermelonreward.items.length));
 IA.SendRanking(s,9001701);out('    рейтинг: место',last.swatermelonchallengeranking.personRank.rank,'| урон',last.swatermelonchallengeranking.personRank.watermelonPanelData.damage,'| отряд',IA.LineupFor(s.userData,9001701).join(','));
 IA.SendRanking(s,9001702);out('    рейтинг непройденного:',last.swatermelonchallengeranking.personRank.rank);
});
