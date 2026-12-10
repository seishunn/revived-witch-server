// Событие Autumn Harvest (баннер 168, шаблон «задания + магазин» — Activity/TaskShop.ts): staskshopact, 26 заданий на всё
// событие по делам в игре, Plump Wheat, шкала наград, магазин 48 «Bountiful Granary» (Activity/TaskShopPacks.ts).
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),T=q('data/common/Activity/TaskShop'),P=q('data/common/Activity/TaskShopPacks'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={},all:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{const k=p.split('/')[1];last[k]=v;(all[k]=all[k]||[]).push(v);return m(v)}};
for(const p of ['activity/staskshopact','activity/sreceivetaskshop','task/sactivitytasks','task/srefreshactivitytask','shop/sgetshopinfo','shop/sbuyshopgood','shop/sbuydiamondgood'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const WHEAT=35073;
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
run(async()=>{
 await start(13002);
 Math.random=()=>0.5;
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.taskShop;
 E.GetEvents().events[143]={enabled:false,start:0,end:0}; // Qixi — другое событие того же окна
 // событие выключено
 E.GetEvents().events[168]={enabled:false,start:0,end:0};
 sent=[];T.OnLogin(s);out('--- выключено: пакетов при входе',sent.length);
 E.GetEvents().events[168]={enabled:true,start:0,end:0};
 sent=[];T.OnLogin(s);out('--- включено: пакеты',sent.join(' '));
 const a=last.staskshopact;out('    staskshopact: событие',a.activityId,'| срок > 0',a.leftTime>0n,'| награды',a.award.map((x:any)=>x[0]+':'+x[1]).join(' '));
 const tl=last.sactivitytasks;out('    задания (тип',tl.activityID+'):',tl.activityTasks.length,'шт. |',tl.activityTasks.slice(0,3).map((t:any)=>`${t.taskid} ${t.taskstatus} ${t.conditions[0].value}/${t.conditions[0].destValue}`).join('; '));
 const goals=new Map<string,number[]>();for(const t of tl.activityTasks){const m=q('data/common/Activity/client_task_shop.json').missions.find((x:any)=>x.id===t.taskid);const g=T.Goal(m);goals.set(g.ev,[...(goals.get(g.ev)||[]),g.need])}
 out('    дела:',[...goals].map(([k,v])=>k+' '+v.join('/')).join(' | '));
 // дела в игре
 const stages=q('data/excel/dungeonselect/cresourcedungeonstage.json').Data,infos=q('data/excel/dungeonselect/cresourcedungeoninfo.json').Data;
 const rows=(d:any)=>Array.isArray(d)?d:Object.values(d);
 const stageOf=(type:number)=>rows(stages).find((st:any)=>rows(infos).find((i:any)=>Number(i.id)===Number(st.dungeonID))?.typeID==type)?.id;
 all.srefreshactivitytask=[];
 for(let i=0;i<10;i++)T.OnResourceWin(s,stageOf(1));
 out('--- 10 побед Mana: обновлений',all.srefreshactivitytask.length,'| готово',all.srefreshactivitytask.filter((r:any)=>r.taskinfo.taskstatus===3).map((r:any)=>r.taskinfo.taskid).join(','));
 const Sp=q('data/common/Spirit/Spirit');Sp.AddSpirit(s.userData,1000);Sp.AddSpirit(s.userData,-500);T.Sync(s);
 T.On(s,'mirror');T.OnArena(s,true);T.OnArena(s,false);
 const st=T.GetState(s.userData,T.ACTS[0]);out('    энергия −500, зеркало, 2 боя (1 победа): счётчики',JSON.stringify(st.counts));
 // сдать
 const w0=cnt(WHEAT);await q('data/common/Activity/ActivityTasks').Commit(s,10,190023);
 out('--- сдать 190023: пшеницы +',cnt(WHEAT)-w0,'| статус',last.srefreshactivitytask.taskinfo.taskstatus,'| ещё раз:',(sent=[],await q('data/common/Activity/ActivityTasks').Commit(s,10,190023),sent.join(' ')));
 sent=[];await q('data/common/Activity/ActivityTasks').Commit(s,10,190024);out('    не выполненное 190024:',sent.join(' '),'| пшеницы',cnt(WHEAT));
 // шкала наград
 const r9=async(id:number)=>{sent=[];await T.ReceiveAward(s,45002,id);return sent.filter(x=>/taskshop/.test(x)).join(' ')};
 out('--- награда 9 (20 пшеницы) при',cnt(WHEAT)+':',await r9(9));
 await q('data/common/Activity/ActivityTasks').Commit(s,10,190035);await q('data/common/Activity/ActivityTasks').Commit(s,10,190036);
 const c0=cnt(31038);out('    сдать энергию 200/500, пшеницы',cnt(WHEAT),'| награда 9:',await r9(9),'| 31038 +',cnt(31038)-c0,'| ещё раз:',await r9(9));
 out('    награда 18 (700):',await r9(18),'| чужая 1:',await r9(1));
 T.Send(s);out('    staskshopact:',last.staskshopact.award.filter((x:any)=>x[1]).map((x:any)=>x[0]).join(','));
 // все задания — на всю шкалу
 const sum=q('data/common/Activity/client_task_shop.json').missions.filter((m:any)=>m.activeID===45002).reduce((n:number,m:any)=>n+m.rewardquantity[0],0);
 out('    все задания дают',sum,'| вершина шкалы',Math.max(...q('data/common/Activity/client_task_shop.json').awards.filter((r:any)=>r.activeID===45002).map((r:any)=>r.needNum)));
 // магазин 48
 P.SendShop(s);const sh=last.sgetshopinfo;
 out('--- магазин 48: бесплатный',sh.goods.map((g:any)=>`${g.goodId}: ${g.itemId}x${g.itemSum} осталось ${g.goodRemain}`).join(''),'| платные',sh.rmtGoods.map((g:any)=>`${g.goodId} $${g.price/100} подарок ${g.giftId} название ${g.goodName} [${g.itemId.map((x:any,i:number)=>x+'x'+g.itemSum[i])}]`).join('; '));
 const buyFree=async(id:number)=>{await P.BuyFree(s,[[id,1]]);return last.sbuyshopgood.result};
 const free=sh.goods[0].goodId,r0=cnt(70001);out('    бесплатный:',await buyFree(free),'| руны +',cnt(70001)-r0,'| ещё раз:',await buyFree(free),'| чужой день:',await buyFree(free+1));
 const d0=cnt(35001);await P.BuyPack(s,48100);out('    Large Turkey:',last.sbuydiamondgood.result,'| алмазов +',cnt(35001)-d0,'| осталось',last.sbuydiamondgood.refresh.goodRemain,'| ещё раз:',(await P.BuyPack(s,48100),last.sbuydiamondgood.result));
 const K=q('data/common/Role/Skins'),skin=K.SkinByItem.get(90052);
 await P.BuyPack(s,48200);out('    Thanksgiving Feast:',last.sbuydiamondgood.result,'| наряд',skin,K.HasSkin(s.userData,skin),'| ещё раз:',(await P.BuyPack(s,48200),last.sbuydiamondgood.result));
 shift=86400000;P.SendShop(s);const sh2=last.sgetshopinfo;out('--- на следующий день: бесплатный',sh2.goods[0].goodId,'осталось',sh2.goods[0].goodRemain,'| Turkey подарок',sh2.rmtGoods[0].giftId,'осталось',sh2.rmtGoods[0].goodRemain,'| Feast осталось',sh2.rmtGoods[1].goodRemain);
 shift=0;
 // конец события
 E.GetEvents().events[168]={enabled:false,start:0,end:0};
 P.SendShop(s);out('--- событие кончилось: магазин',last.sgetshopinfo.goods.length,last.sgetshopinfo.rmtGoods.length,'| награда:',await r9(10),'| задания',(T.SendTasks(s),last.sactivitytasks.activityTasks.length));
});
