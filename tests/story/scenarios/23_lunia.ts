// Событие «Journey to Lunia» (баннер 66, активность 27001, Activity/Lunia.ts): карта с дверями, сюжетные сцены,
// бои (выносливость, возврат при поражении, награды, двери после победы), автоисследование, магазины 35/36,
// «Gifts of Affection» (истории кукол), Boutique, «Popularity Contest» (общий счёт букетов).
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),LU=q('data/common/Activity/Lunia'),SC=q('data/common/Shop/ShopConfig'),SP=q('data/common/Spirit/Spirit');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/sgetloveractivityinfo','activity/supdateloverevent','activity/sopenroleicon','activity/sunlcokroleicon','activity/sgetloverreward','activity/sopenflowerlist','activity/ssendflowers','activity/sreceiveflowerreward','activity/sloverredpoint','battle/sshowobtainpanel','notify/ssendmsgnotify'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const st=()=>LU.GetState(s.userData);
const spirit=()=>{SP.UpdateSpirit(s.userData);return s.userData.PlayerInfo.SpiritInfo.spirit};
const doors=()=>LU.Constructions(st()).filter((c:any)=>c.event.length).map((c:any)=>`${c.doorID}:${c.event.map((e:number)=>e%1000).join('/')}`).join(' ');
const updates=()=>(last.supdateloverevent?.updates||[]).map((u:any)=>`${u.construction}=[${u.events.map((e:number)=>e%1000).join('/')}]${u.autoExplore.length?'+auto':''}`).join(' ');
const call=async(n:string,v:any)=>{sent=[];await q(`server/packet/activity/activity_${n}`).default(s,q(`data/def/activity/${n}`).default.Marshal(v));return sent.join(' ')||'—'};
const ev=async(constructionID:number,eventID:number,lineupID=0)=>{sent=[];last.supdateloverevent=null;const err=await LU.OnEvent(s,constructionID,eventID,lineupID);return (err||'ok')+' | '+(sent.join(' ')||'—')};
const endBattle=async(id:number,win:boolean)=>{
 q('data/def/battle/cbattleend').default.Unmarshal=()=>({battletype:13,id,result:win?1:11,statuses:[],enemyStatuses:[],isAssisted:0,operate:{},stepNum:0,auto:{},skills:[],killMonsterNum:[],skillinfo:[],versions:[],reconnection:0,interrupt:0,totalDamage:0});
 sent=[];last.supdateloverevent=null;await q('server/packet/battle/battle_cbattleend').default(s,Buffer.alloc(64));
};
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.lunia;
 E.GetEvents().events[66]={enabled:false,start:0,end:0};
 out('--- выключено: сцена',await ev(5,27001201));
 E.GetEvents().events[66]={enabled:true,start:0,end:0};
 sent=[];LU.SendInfo(s);const info=last.sgetloveractivityinfo;
 out('--- вход:',sent.join(' '),'| firstEnter',info.firstEnter,'| построек',info.constructions.length,'| двери',doors());
 sent=[];LU.SendInfo(s);out('    второй вход: firstEnter',last.sgetloveractivityinfo.firstEnter);
 // сюжет 1-1
 const so=cnt(35008),ma=cnt(35002);
 out('--- сцена 201:',await ev(5,27001201),'| душ +',cnt(35008)-so,'маны +',cnt(35002)-ma,'| изменения',updates());
 out('    повтор сцены:',await ev(5,27001201));
 out('    бой 401 (ещё закрыт):',await ev(24,27001401,1));
 // сюжетный бой 101
 Object.assign(s.userData.PlayerInfo.SpiritInfo,{spirit:500,leftTime:Date.now(),starterFilled:1}); // выше предела — без восстановления
 out('--- бой 101 отрядом 1:',await ev(6,27001101,1),'| выносливость',spirit());
 const so2=cnt(35008);await endBattle(27001101,true);
 out('    победа:',sent.filter(x=>/lover|sbattleend|obtain/.test(x)).join(' '),'| душ +',cnt(35008)-so2,'| изменения',updates());
 out('    двери:',doors());
 // ресурсный бой 401: поражение — возврат выносливости без 1
 const sp0=spirit();await ev(24,27001401,1);const sp1=spirit();
 await endBattle(27001401,false);
 out('--- бой 401: выносливость',sp0,'->',sp1,'-> после поражения',spirit(),'| окно поражения',JSON.stringify(last.sshowobtainpanel.awardCurrency.map(([i,n]:any)=>[i,Number(n)])),'тип',last.sshowobtainpanel.showType);
 out('    автоисследование 401 (не пройден):',LU.CanAutoExplore(s.userData,27001401));
 last.sshowobtainpanel=null;await ev(24,27001401,1);out('    следующий бой: окно очищено',JSON.stringify(last.sshowobtainpanel?.awardCurrency));
 const tc=cnt(LU.TOWN_COIN);await endBattle(27001401,true);
 out('    победа: монет города +',cnt(LU.TOWN_COIN)-tc,'(первая 10 + 10) | изменения',updates(),'| автоисследование',LU.CanAutoExplore(s.userData,27001401));
 Object.assign(s.userData.PlayerInfo.SpiritInfo,{spirit:5,leftTime:Date.now()});
 out('    бой 402 при 5 выносливости:',await ev(24,27001402,1),'| сообщение',last.ssendmsgnotify?.msgId);
 // магазины
 out('--- магазины: 35 —',SC.ExtraShops[35].goods.length,'товаров за',SC.ExtraShops[35].moneyType,'| 36 —',SC.ExtraShops[36].goods.length,'за',SC.ExtraShops[36].moneyType);
 // Gifts of Affection
 out('--- подарки:',await ev(2,27001501));
 const ri=last.sopenroleicon;
 out('    кукол с историей у игрока',ri.roleMap.length,'| открыто',ri.roleNum,'| награды',ri.progressReward.map((x:any)=>x.join(':')).join(','));
 const role=ri.roleMap[0]?.[0];
 out('    без подарка:',await call('cunlcokroleicon',{roleId:role}));
 await q('data/common/Item/AddItem').default(s,[[LU.GIFT,2]],true);
 out('    подарок кукле',role,':',await call('cunlcokroleicon',{roleId:role}),'| открыто',last.sunlcokroleicon.roleNum,'| подарков',cnt(LU.GIFT));
 out('    повтор:',await call('cunlcokroleicon',{roleId:role}));
 const ft=cnt(35026);out('    награда 1:',await call('cgetloverreward',{boxId:1}),'|',last.sgetloverreward.progressReward.map((x:any)=>x.join(':')).join(','),'| +',cnt(35026)-ft);
 out('    награда 2 (нужно 5):',await call('cgetloverreward',{boxId:2}));
 // Boutique (после сцены 203)
 out('--- Boutique до 203:',await call('cdialoguebuy',{id:1}));
 st().done.push(27001202,27001102,27001203);
 await q('data/common/Item/AddItem').default(s,[[LU.TOWN_COIN,300]],true);
 const c0=cnt(LU.TOWN_COIN),ch0=cnt(LU.CHOCOLATE);
 out('    ×10:',await call('cdialoguebuy',{id:2}),'| монет −',c0-cnt(LU.TOWN_COIN),'шоколада +',cnt(LU.CHOCOLATE)-ch0);
 // Popularity Contest (после сцены 211)
 out('--- конкурс до 211:',await ev(4,27001601));
 for(const f of [27001204,27001103,27001205,27001104,27001206,27001207,27001105,27001208,27001106,27001209,27001107,27001210,27001211])st().done.push(f);
 out('    после 211:',await ev(4,27001601),'|',JSON.stringify(last.sopenflowerlist.flowerProgress.map(([t,p]:any)=>[t,Number(p.flowerScore),Number(p.allFlower),p.rewardIds])));
 await q('data/common/Item/AddItem').default(s,[[LU.FLOWER,60]],true);
 out('    50 букетов влево:',await call('csendflowers',{rewardType:1,num:50}),'| счёт',Number(last.ssendflowers.flowerScore),'| букетов',cnt(LU.FLOWER));
 out('    100 (нет столько):',await call('csendflowers',{rewardType:1,num:100}));
 out('    награда 101:',await call('creceiveflowerreward',{rewardType:1,id:101}),'| награда 102 (9375):',await call('creceiveflowerreward',{rewardType:1,id:102}));
 E.GetEvents().lunia={flowerMultiplier:200};
 out('    ×200: награда 102',await call('creceiveflowerreward',{rewardType:1,id:102}),'| красные точки:',(()=>{sent=[];LU.SendRedPoints(s);return sent.join(' ')||'—'})());
 delete E.GetEvents().lunia;
 E.GetEvents().events[66]={enabled:false,start:0,end:0};
 out('--- выключено: бой',await ev(24,27001401,1),'| автоисследование',LU.CanAutoExplore(s.userData,27001401));
});
