// Summer Echo (баннер 161, Activity/SummerEcho.ts + SummerEchoPacks.ts): карта-остров с туманом, сюжет и сюжетные бои
// по цепочке, ресурсные бои (повтор, автоисследование), ларёк с напитком, магазины 52/53, 2-я неделя (часы на участках),
// испытания (усиления, 5 боёв, события между боями, очки, награды, рейтинг), «Event Shop» (51).
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),SE=q('data/common/Activity/SummerEcho'),EP=q('data/common/Activity/SummerEchoPacks');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/sgetsummerechoinfo','activity/supdateechoevent','activity/sopenechosnack','activity/sbattleevent','activity/sbattlescore','activity/sopenchallengemode','activity/sopensummerreward','activity/ssummerechoevent','activity/sconfirmsummerentries','activity/schoosebattleevent','shop/sgetshopinfo','shop/sbuydiamondgood','shop/sbuyshopgood','battle/sbattlestart'])spy(p);
const st=()=>SE.GetState(s.userData);
const land=(id:number)=>{const c=SE.Constructions(st()).find((x:any)=>x.ID===id);return `${id}:[${c.event}]${c.locked.length?' locked['+c.locked+']':''}${c.autoExplore.length?' auto['+c.autoExplore+']':''}${c.unlockTime>0n?' часы':''}${c.fog===0?' туман':''}`};
const evLands=[195,250,81,61,80,180,258,44,263,91,247,63,174,67,171,282,21,15,17,12,18];
const map=()=>evLands.map(land).join(' ');
const fogs=()=>SE.Constructions(st()).filter((c:any)=>c.fog===0).length;
const spirit=()=>Number(s.userData.PlayerInfo.SpiritInfo?.spirit)||0;
const cnt=(id:number)=>q('data/common/Shop/ShopConfig').GetItemCount(s.userData,id);
const upd=()=>(last.supdateechoevent?.updates||[]).map((u:any)=>u.construction+(u.events.length?':['+u.events+']':'')+(u.fog?'':'~')).join(' ');
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 E.GetEvents().events[161]={enabled:true,start:0,end:0};
 SE.SendInfo(s);const info=last.sgetsummerechoinfo;
 out('--- первый вход: firstEnter',info.firstEnter,'| участков',info.constructions.length,'| в тумане',fogs(),'| ларёк',info.snackRedpoint,'| пакеты',sent.join(' '));
 out('    карта:',map());
 sent=[];SE.SendInfo(s);out('    второй вход: firstEnter',last.sgetsummerechoinfo.firstEnter);
 // сюжет 1 -> бой 1
 sent=[];last.supdateechoevent=null;out('--- сюжет 46001101:',await SE.OnEvent(s,195,46001101,0)||'ok','| ответ',last.ssummerechoevent.result,'| обновлено',upd());
 out('    чужое событие 46001102:',await SE.OnEvent(s,250,46001102,0));
 SE.SendInfo(s);out('    ларёк после 1-го сюжета: пакеты',sent.filter(x=>/snack|echo/.test(x)).join(' '),'| напиток',last.sopenechosnack.snack,'открыт',last.sopenechosnack.isOpen);
 s.userData.PlayerInfo.SpiritInfo.spirit=200;
 sent=[];const sp0=spirit();out('--- сюжетный бой 46001201 отрядом 1:',await SE.OnEvent(s,91,46001201,1)||'ok','| пакеты',sent.filter(x=>/battle|spirit/.test(x)).join(' '),'| бой',last.sbattlestart?.battleInfo?.battleid,'сцена',last.sbattlestart?.battleInfo?.battleSceneId,'| энергия −',sp0-spirit());
 last.supdateechoevent=null;out('    победа: награда',JSON.stringify(SE.BattleEnd(s,46001201,true,{})),'| обновлено',upd());
 // цепочка до 46001203: открываются ресурсный рынок и магазин
 for(const f of [46001102,46001202,46001103])st().done.push(f);
 sent=[];last.supdateechoevent=null;await SE.OnEvent(s,91,46001203,1);SE.BattleEnd(s,46001203,true,{});
 out('--- после 46001203: обновлено',upd());out('    карта:',map(),'| в тумане',fogs());
 // ресурсный бой: валюта + бонус кукол события
 const team=s.userData.PlayerInfo.Lineups.find((l:any)=>l.id===1).roles;
 const keep=team.map((r:any)=>r.slice());team[0][1]=120;team[1][1]=113;
 out('--- ресурсный 46001301 отрядом с куклами 120 и 113 (+20% и +20%): награда',JSON.stringify(SE.BattleRewards(s.userData,46001301,1)));
 team.forEach((r:any,i:number)=>r[1]=keep[i][1]);
 out('    автоисследование до победы:',SE.CanAutoExplore(s.userData,46001301));
 await SE.OnEvent(s,21,46001301,1);SE.BattleEnd(s,46001301,true,{});
 out('    после победы: автоисследование',SE.CanAutoExplore(s.userData,46001301),'| повтор: награда',JSON.stringify(SE.BattleRewards(s.userData,46001301,1)),'|',land(21));
 const AE=q('data/common/Battle/AutoExplore');sent=[];out('    старт автоисследования:',AE.OnStart(s,46001301,8),'| пакеты',sent.join(' '));
 // магазин
 sent=[];await SE.OnEvent(s,17,46001401,0);out('--- магазин 46001401: пакеты',sent.join(' '),'| магазин',last.sgetshopinfo?.shopId,'товаров',last.sgetshopinfo?.goods?.length);
 // ларёк
 const sp1=spirit();out('--- напиток:',await SE.HaveSnack(s)||'ok','| энергия +',spirit()-sp1,'| ещё раз:',await SE.HaveSnack(s));
 // 2-я неделя у события с датами
 const now=Date.now;const startSec=Math.floor((now()-2*3600000)/1000);
 for(const f of [46001204,46001104,46001105,46001205,46001106,46001206,46001107,46001207,46001108,46001208])st().done.push(f);
 E.GetEvents().events[161]={enabled:true,start:startSec,end:0};
 out('--- событие с датами, 1-й день:',land(15),land(17),land(18));
 (Date as any).now=()=>now()+8*86400000;out('    8-й день:',land(15),land(17),land(18));
 (Date as any).now=now;E.GetEvents().events[161]={enabled:true,start:0,end:0};
 out('    карта после всего сюжета:',map(),'| в тумане',fogs());
 // испытания
 sent=[];out('--- усиление 2 (нужно 15000):',SE.ConfirmEntries(s,[2]),'| два одного вида:',SE.ConfirmEntries(s,[1,2]));
 out('    усиления 1, 4, 7:',SE.ConfirmEntries(s,[1,4,7])||'ok','| ответ',last.sconfirmsummerentries.result);
 const fids=[46001601,46001602,46001603,46001604,46001605];
 for(let i=0;i<fids.length;i++){
  sent=[];last.sbattleevent=null;last.sbattlestart=null;
  await SE.OnEvent(s,21,fids[i],9000);
  const bs=last.sbattlestart?.battleInfo;
  SE.BattleEnd(s,fids[i],true,{roleIdList:[1,2],roleLvList:[10,10],roleBreakList:[0,0],roleSkinList:[0,0],runeLevelList:[0,0]});
  const o=last.sbattleevent;
  out(`    бой ${i+1} (${fids[i]}): бой ${bs?.battleid}, места врагов [${(bs?.right||[]).map((r:any)=>r[0])}], баффы [${(bs?.battleBuffs||[]).map((b:any)=>b.id)}] | очки ${last.sbattlescore.score}/${last.sbattlescore.totalScore}`+(o?` | дальше ${o.curEvent}, события [${o.eventId}]`:' | заход окончен'));
  if(o){SE.ChooseEvent(s,o.eventId[2]);out('      выбрано',o.eventId[2],'->',last.schoosebattleevent.eventId,'| чужое:',(SE.ChooseEvent(s,o.eventId[0]),last.schoosebattleevent.eventId))}
 }
 last.sbattlestart=null;out('    бой без захода:',await SE.OnEvent(s,21,46001601,9000)||'ok','| sbattlestart',!!last.sbattlestart,'| ответ',last.ssummerechoevent.result);
 s.userData.PlayerInfo.SpiritInfo.spirit=3;s.userData.PlayerInfo.SpiritInfo.leftTime=Date.now();out('    ресурсный бой без энергии:',await SE.OnEvent(s,21,46001302,1)||'ok');s.userData.PlayerInfo.SpiritInfo.spirit=200;
 SE.SendChallenge(s);out('    окно испытаний:',JSON.stringify(last.sopenchallengemode,(k,v)=>typeof v==='bigint'?Number(v):v));
 const r0=cnt(35002);out('    награды: забрано',await SE.ReceiveReward(s,1),'| мана +',cnt(35002)-r0,'| ещё раз',await SE.ReceiveReward(s,1),'| 2-я (10000)',await SE.ReceiveReward(s,2),'|',JSON.stringify(last.sopensummerreward));
 out('    рейтинг:',SE.RankingEntries().map((e:any)=>e.rec.score).join(','),'| отряд лучшего захода',SE.BestLineup(s.userData).join(','));
 // Event Shop
 sent=[];EP.SendShop(s);const sh=last.sgetshopinfo;
 out('--- Event Shop: бесплатно',sh.goods.map((g:any)=>g.goodId+' '+g.itemId+'x'+g.itemSum).join(),'| платные',sh.rmtGoods.map((g:any)=>`${g.goodId} $${g.price/100} подарок ${g.giftId} [${g.itemId}]`).join('; '));
 await EP.BuyFree(s,[[sh.goods[0].goodId,1]]);out('    Conch Pack:',last.sbuyshopgood.result,'| второй раз:',(await EP.BuyFree(s,[[sh.goods[0].goodId,1]]),last.sbuyshopgood.result));
 await EP.BuyPack(s,51200);out('    Tuonel Costume Pack:',last.sbuydiamondgood.result,'| наряд 905111:',q('data/common/Role/Skins').HasSkin(s.userData,905111),'| ещё раз:',(await EP.BuyPack(s,51200),last.sbuydiamondgood.result));
});
