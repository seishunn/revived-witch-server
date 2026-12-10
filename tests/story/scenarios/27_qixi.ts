// Событие Qixi (баннер 143, «Heartbeat Journey», шаблон «задания + магазин» — Activity/TaskShop.ts): 17 заданий,
// Heartbeat Points, шкала наград, магазин 48 «Event Shop» (Activity/TaskShopPacks.ts), английские тексты
// (в английской версии событие не шло — tools/clienttext).
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),T=q('data/common/Activity/TaskShop'),P=q('data/common/Activity/TaskShopPacks'),SC=q('data/common/Shop/ShopConfig'),AT=q('data/common/Activity/ActivityTasks');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={},all:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{const k=p.split('/')[1];last[k]=v;(all[k]=all[k]||[]).push(v);return m(v)}};
for(const p of ['activity/staskshopact','activity/sreceivetaskshop','task/sactivitytasks','task/srefreshactivitytask','shop/sgetshopinfo','shop/sbuyshopgood','shop/sbuydiamondgood'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const HEART=35065;
const data=q('data/common/Activity/client_task_shop.json');
const fs=require('fs'),path=require('path');
const ct=(t:string)=>JSON.parse(fs.readFileSync(path.join(__dirname,'../../../tools/clienttext',t+'.json'),'utf8'));
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.taskShop;
 E.GetEvents().events[168]={enabled:false,start:0,end:0}; // Autumn Harvest — другое событие того же окна
 // английские тексты: все надписи заданий, шкалы и окна есть в tools/clienttext
 const task=ct('cwordtask_en'),cs=ct('cwordclientstring_en'),item=ct('cworditem_en');
 const ms=data.missions.filter((m:any)=>m.activeID===45001);
 out('--- тексты: задания',ms.filter((m:any)=>task[m.missionnameTextID]).length+'/'+ms.length,'| шкала',cs[702317],'| вкладки',cs[702245],'/',cs[702244],'| очки',item[1803676],'| наборы',item[1803751],'/',item[1803752],'/',item[1803758]);
 out('    задание 190020:',task[1001837]);
 // выключено
 E.GetEvents().events[143]={enabled:false,start:0,end:0};
 sent=[];T.OnLogin(s);out('--- выключено: пакетов при входе',sent.length);
 const now=Math.floor(realNow()/1000);E.GetEvents().events[143]={enabled:true,start:now-60,end:now+7*86400}; // день наборов — первый
 sent=[];T.OnLogin(s);out('--- включено: пакеты',sent.join(' '));
 const a=last.staskshopact;out('    staskshopact: событие',a.activityId,'| срок > 0',a.leftTime>0n,'| награды',a.award.map((x:any)=>x[0]+':'+x[1]).join(' '));
 const tl=last.sactivitytasks;out('    задания:',tl.activityTasks.length,'шт.');
 const goals=new Map<string,number[]>();for(const t of tl.activityTasks){const m=data.missions.find((x:any)=>x.id===t.taskid);const g=T.Goal(m);goals.set(g?g.ev:'?',[...(goals.get(g?g.ev:'?')||[]),g?g.need:0])}
 out('    дела:',[...goals].map(([k,v])=>k+' '+v.join('/')).join(' | '));
 // дела в игре
 const stages=q('data/excel/dungeonselect/cresourcedungeonstage.json').Data,infos=q('data/excel/dungeonselect/cresourcedungeoninfo.json').Data;
 const rows=(d:any)=>Array.isArray(d)?d:Object.values(d);
 const stageOf=(type:number)=>rows(stages).find((st:any)=>rows(infos).find((i:any)=>Number(i.id)===Number(st.dungeonID))?.typeID==type)?.id;
 all.srefreshactivitytask=[];
 for(let i=0;i<10;i++)T.OnResourceWin(s,stageOf(1));
 out('--- 10 побед Mana: готово',all.srefreshactivitytask.filter((r:any)=>r.taskinfo.taskstatus===3).map((r:any)=>r.taskinfo.taskid).join(','));
 for(let i=0;i<5;i++)T.On(s,'mirror');for(let i=0;i<3;i++)T.OnArena(s,true);
 const st=T.GetState(s.userData,T.ACTS.find((x:any)=>x.actId===45001));out('    5 зеркал, 3 победы в Breach: счётчики',JSON.stringify(st.counts));
 const h0=cnt(HEART);for(const id of [190001,190009,190020])await AT.Commit(s,10,id);
 out('--- сдать 190001, 190009, 190020: очков +',cnt(HEART)-h0,'| не выполненное 190002:',(sent=[],await AT.Commit(s,10,190002),sent.join(' ')));
 const r=async(id:number)=>{sent=[];await T.ReceiveAward(s,45001,id);return sent.filter(x=>/taskshop/.test(x)).join(' ')};
 const c0=cnt(31038);out('    награда 1 (20):',await r(1),'| 31038 +',cnt(31038)-c0,'| награда 2 (40):',await r(2),'| чужая 9 (Autumn):',await r(9));
 const sum=ms.reduce((n:number,m:any)=>n+m.rewardquantity[0],0);
 out('    все задания дают',sum,'| вершина шкалы',Math.max(...data.awards.filter((x:any)=>x.activeID===45001).map((x:any)=>x.needNum)));
 // магазин 48
 P.SendShop(s);const sh=last.sgetshopinfo;
 out('--- магазин 48: бесплатный',sh.goods.map((g:any)=>`${g.goodId}: ${g.itemId}x${g.itemSum}`).join(''),'| платные',sh.rmtGoods.map((g:any)=>`${g.goodId} $${g.price/100} подарок ${g.giftId} название ${g.goodName} картинка ${g.pictureId}`).join('; '));
 const free=sh.goods[0].goodId;await P.BuyFree(s,[[free,1]]);out('    бесплатный:',last.sbuyshopgood.result,'| ещё раз:',(await P.BuyFree(s,[[free,1]]),last.sbuyshopgood.result));
 const d0=cnt(35001);await P.BuyPack(s,48110);out('    Beret Pack:',last.sbuydiamondgood.result,'| алмазов +',cnt(35001)-d0,'| ещё раз:',(await P.BuyPack(s,48110),last.sbuydiamondgood.result),'| набор Autumn 48100:',(await P.BuyPack(s,48100),last.sbuydiamondgood.result));
 await P.BuyPack(s,48210);out('    Heartbeat Journey Pack:',last.sbuydiamondgood.result,'| ещё раз:',(await P.BuyPack(s,48210),last.sbuydiamondgood.result));
 shift=86400000;P.SendShop(s);const sh2=last.sgetshopinfo;out('--- на следующий день: бесплатный',sh2.goods[0].goodId,'осталось',sh2.goods[0].goodRemain,'| Beret',sh2.rmtGoods[0].giftId,sh2.rmtGoods[0].goodName,sh2.rmtGoods[0].pictureId,'осталось',sh2.rmtGoods[0].goodRemain,'| Journey осталось',sh2.rmtGoods[1].goodRemain);
 shift=0;
 E.GetEvents().events[143]={enabled:false,start:0,end:0};
 P.SendShop(s);out('--- событие кончилось: магазин',last.sgetshopinfo.goods.length,last.sgetshopinfo.rmtGoods.length,'| награда:',await r(3),'| задания',(T.SendTasks(s),last.sactivitytasks.activityTasks.length));
});
