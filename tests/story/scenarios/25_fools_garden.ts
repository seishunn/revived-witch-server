// Событие «Fool's Garden» (баннер 85, событие 31001, Activity/FoolsGarden.ts): «Clown's Gift» (две награды в день),
// башня (сюжет, сундуки, бои по правилам клиента, новые герои, открытия на 10 и 15 этаже), прокачка героев,
// «Resource Stage» (попытки, сброс за алмазы), магазины 38 / 39 / 40, новый день, выключенное событие.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),FG=q('data/common/Activity/FoolsGarden'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/sopenfoolsdayactivity','activity/srefreshfoolsdayroles','activity/srefreshfoolsdaysinglerole','activity/sendfoolsdaybattle','activity/sreceiveactivtyitem','activity/sopenfoolscopybattle','activity/srefreshbattlestimes','activity/ssendbeatclownactivity','activity/sunlockfoolsdaysfunction','shop/sgetshopinfo','shop/sbuyshopgood','shop/sbuydiamondgood'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const add=(items:[number,number][])=>q('data/common/Item/AddItem').default(s,items,true);
const st=()=>FG.GetState(s.userData);
const call=async(n:string,v:any={},m='activity')=>{sent=[];await q(`server/packet/${m}/${m}_${n}`).default(s,q(`data/def/${m}/${n}`).default.Marshal(v));return sent.join(' ')||'—'};
const roles=()=>FG.Roles(st()).map((r:any)=>`${r.Id}:ур${r.roleLv}/ор${r.weaponLv} ${r.attack}/${r.blood}`).join(' ');
const items=()=>(last.sreceiveactivtyitem?.itemlist||[]).map((i:any)=>`${i.id}×${i.number}`).join(',');
const where=()=>`этаж ${st().floor}/${st().floorState}`;
// пройти этаж так, как это делает клиент
const pass=async()=>{
 const f=FG.Floors.find((x:any)=>x.id===st().floor);
 last.sreceiveactivtyitem=null;
 const r=f.type===1?await call('copenfloorbox',{floorId:f.id}):f.type===2?await call('ccompletefloor',{floorId:f.id}):await call('cstartfoolsdaybattle',{battleType:2,battleId:f.id});
 return {f,r};
};
const realNow=Date.now;let offset=0;Date.now=()=>realNow()+offset;
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.foolsGarden;
 E.GetEvents().events[85]={enabled:false,start:0,end:0};
 sent=[];FG.OnLogin(s);out('--- выключено: вход',sent.join(' '),'| state',last.sopenfoolsdayactivity.state,'closeOthers',last.sopenfoolsdayactivity.closeOthers);
 out('    сундук:',await call('copenfloorbox',{floorId:1}),'| клоун:',await call('creceivebeatclownreward',{times:1}));
 E.GetEvents().events[85]={enabled:true,start:0,end:0};
 sent=[];FG.OnLogin(s);const a=last.sopenfoolsdayactivity;
 out('--- вход:',sent.join(' '),'| этаж',a.floorId,'состояние',a.floorState,'открыто',JSON.stringify(a.functionId),'resetConfigId',a.resetConfigId,'| герои',roles());
 // клоун
 out('--- клоун: награда 2 раньше 1:',await call('creceivebeatclownreward',{times:2}),'| получено',last.ssendbeatclownactivity.receiveTimes);
 const m0=cnt(FG.MANA);out('    награда 1:',await call('creceivebeatclownreward',{times:1}),'| Mana Coin +',cnt(FG.MANA)-m0);
 out('    награда 2:',await call('creceivebeatclownreward',{times:2}),'| третья:',await call('creceivebeatclownreward',{times:3}));
 // башня: первые этажи
 out('--- башня: «Advance» до сюжета:',await call('centernextfloor'),'|',where());
 out('    чужой этаж:',await call('ccompletefloor',{floorId:2}));
 let p=await pass();out('    этаж 1 (сюжет):',p.r,'|',where());
 out('    повтор:',await call('ccompletefloor',{floorId:1}));
 out('    вперёд:',await call('centernextfloor'),'|',where());
 p=await pass();out('    этаж 2 (бой):',p.r,'| итог',last.sendfoolsdaybattle.result,'| предметы',items(),'|',where());
 await call('centernextfloor');p=await pass();out('    этаж 3 (сундук):',p.r,'| предметы',items(),'|',where());
 for(let i=0;i<2;i++){await call('centernextfloor');await pass();}
 out('    этаж 5 (сюжет 2 — Phrygia):',where(),'| герои',roles());
 // проигрыш: слабые герои против этажа 40
 const save=JSON.stringify(st());
 Object.assign(st(),{floor:40,floorState:0});
 p=await pass();out('--- этаж 40 героями 1 уровня:',p.r,'| итог',last.sendfoolsdaybattle.result,'|',where());
 Object.assign(s.userData.PlayerInfo.UserInfo.foolsGarden,JSON.parse(save));
 // прокачка
 out('--- оружие ведьмы без талонов (есть',cnt(35052),'из 100):',await call('cupgradefoolsdayrole',{Id:1,upgradeType:2}),'|',roles(),'| неизвестный герой:',await call('cupgradefoolsdayrole',{Id:3,upgradeType:1}));
 await add([[FG.MANA,1000],[35052,300],[35053,300]]);
 const mm=cnt(FG.MANA);out('    уровень ведьмы:',await call('cupgradefoolsdayrole',{Id:1,upgradeType:1}),'| Mana Coin −',mm-cnt(FG.MANA),'|',JSON.stringify(last.srefreshfoolsdaysinglerole.role));
 const tk=cnt(35053);out('    оружие Phrygia:',await call('cupgradefoolsdayrole',{Id:2,upgradeType:2}),'| талонов −',tk-cnt(35053),'|',roles());
 // дальше по башне до 16 этажа: открытия
 const log:string[]=[];
 while(st().floor<16){
  if(st().floorState===1){await call('centernextfloor');continue}
  p=await pass();
  if(p.f.type===3&&!last.sendfoolsdaybattle.result){await add([[FG.MANA,500]]);for(const id of [1,2])await call('cupgradefoolsdayrole',{Id:id,upgradeType:1});log.push(`проигрыш ${p.f.id}`);continue}
  if(/unlock|addnew/.test(p.r))log.push(`${p.f.id}: ${p.r}`);
 }
 out('--- этажи 6–15:',log.join(' ; '),'|',where(),'| открыто',JSON.stringify(st().functions));
 // Resource Stage
 out('--- подземелье:',await call('copenfoolscopybattle'),'|',last.sopenfoolscopybattle.battleInfo.map((b:any)=>`${b.bossId}:${b.leftTimes}[${b.difficult}]`).join(' '));
 const r0=cnt(FG.RED);out('    Red Clown, Basic:',await call('cstartfoolsdaybattle',{battleType:1,battleId:4}),'| итог',last.sendfoolsdaybattle.result,'| попыток',last.srefreshbattlestimes.leftTimes,'| Red Clown Coin +',cnt(FG.RED)-r0);
 out('    Red Clown, Advanced:',await call('cstartfoolsdaybattle',{battleType:1,battleId:6}),'| итог',last.sendfoolsdaybattle.result,'| попыток',last.srefreshbattlestimes.leftTimes);
 for(let i=0;i<3;i++)await call('cstartfoolsdaybattle',{battleType:1,battleId:4});
 out('    шестая попытка:',await call('cstartfoolsdaybattle',{battleType:1,battleId:4}));
 out('    сброс полных попыток (Mana):',await call('cresetbattlestimes',{bossId:1}),'| left',last.srefreshbattlestimes.leftTimes);
 await add([[35001,10]]);const d0=cnt(35001);
 out('    сброс Red:',await call('cresetbattlestimes',{bossId:2}),'| алмазов −',d0-cnt(35001),'|',JSON.stringify(last.srefreshbattlestimes));
 // магазины
 out('--- магазины: 39 —',SC.ExtraShops[39].goods.length,'товаров за',SC.ExtraShops[39].moneyType,'| 40 —',SC.ExtraShops[40].goods.length,'за',SC.ExtraShops[40].moneyType);
 out('    38:',await call('cgetshopinfo',{shopId:38},'shop'),'| бесплатный',JSON.stringify([last.sgetshopinfo.goods[0].goodId,last.sgetshopinfo.goods[0].goodRemain]),'| наборы',last.sgetshopinfo.rmtGoods.map((g:any)=>`${g.goodId}:$${g.price/100}:${g.goodRemain}`).join(' '));
 const free=last.sgetshopinfo.goods[0].goodId;
 out('    бесплатный:',await call('cbuyshopgood',{shopId:38,goods:[[free,1]]},'shop'),'| повтор:',await call('cbuyshopgood',{shopId:38,goods:[[free,1]]},'shop'),'| result',last.sbuyshopgood.result);
 const so=cnt(30077);out('    Deluxe:',await call('cbuydiamond',{goodId:38200},'charge'),'| Large Soul Cryolite +',cnt(30077)-so,'| повтор result',(await call('cbuydiamond',{goodId:38200},'charge'),last.sbuydiamondgood.result));
 // новый день
 offset=86400000;
 sent=[];FG.OnLogin(s);
 out('--- новый день: клоун',last.ssendbeatclownactivity.receiveTimes,'| попытки',JSON.stringify(st().left),'resets',st().resets,'| бесплатный',st().packs.free,'Deluxe',st().packs.deluxe,'| вход:',sent.join(' '));
 offset=0;
 // выключили посреди события
 E.GetEvents().events[85]={enabled:false,start:0,end:0};
 out('--- выключено: бой',await call('cstartfoolsdaybattle',{battleType:2,battleId:st().floor}),'| подземелье',await call('copenfoolscopybattle'),'| магазин 38',(await call('cgetshopinfo',{shopId:38},'shop'),last.sgetshopinfo.goods.length+last.sgetshopinfo.rmtGoods.length));
});
