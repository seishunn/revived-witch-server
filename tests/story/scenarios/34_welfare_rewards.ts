// Награды окна Gift: Witch Calendar (месячная отметка, доотметка за Souls, ×2 с Monthly Card) и Growth Pack
// (покупка, награды за уровень ведьмы).
import {H,run} from '../harness';
const {q,s,out,start}=H;
const WC=q('data/common/User/WitchCalendar'),GG=q('data/common/Shop/GrowGift'),SC=q('data/common/Shop/ShopConfig');
const last:any={},all:any={};
const spy=(p:string)=>{const X=q('data/def/'+p).default,m=X.Marshal.bind(X);X.Marshal=(v:any)=>{const k=p.split('/')[1];last[k]=v;(all[k]=all[k]||[]).push(v);return m(v)}};
for(const p of ['activity/smonthlysigninfo','shop/sleveluprewardinfo','item/sreceiveitems','task/smainlinereward','task/smainlinerewardrefreshed'])spy(p);
const MR=q('data/common/Progress/MainLineReward'),PR=q('data/common/Progress/Progress');
const W=(p:string,v:any)=>q('data/def/'+p).default.Marshal(v);
const pk=(p:string)=>q('server/packet/'+p.split('/')[0]+'/'+p.replace('/','_')).default;
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
// фиксированная дата: 10 марта 2025, 12:00 (местное время)
const base=new Date(2025,2,10,12,0,0).getTime(),realNow=Date.now;let shift=0;(Date as any).now=()=>base+shift;
const got=()=>(last.sreceiveitems?.itemList||[]).map((i:any)=>`${i.id}x${i.number}`).join(' ');
run(async()=>{
 await start(13002);
 s.send=()=>{};
 const u=s.userData.PlayerInfo.UserInfo;delete u.witchCalendar;delete u.growGift;u.monthCard={end:0,lastDaily:''};
 // Witch Calendar
 WC.Send(s);let i=last.smonthlysigninfo;
 out('--- Witch Calendar: месяц',i.month,'сегодня',i.days,'| клеток',i.monthDay.length,'первая',JSON.stringify(i.monthDay[0]),'| отмечено',i.receivedAward.length);
 last.sreceiveitems=null;await pk('activity/cmonthlysign')(s,W('activity/cmonthlysign',{dayId:10}));
 out('    отметка 10-го:',got(),'| отмечено',JSON.stringify(last.smonthlysigninfo.receivedAward));
 const n=all.smonthlysigninfo.length;await pk('activity/cmonthlysign')(s,W('activity/cmonthlysign',{dayId:10}));out('    повтор (клиент шлёт сам): ответов',all.smonthlysigninfo.length-n);
 await pk('activity/cmonthlysign')(s,W('activity/cmonthlysign',{dayId:11}));out('    завтрашний день: ответов',all.smonthlysigninfo.length-n);
 // доотметка: 1-я бесплатно, 2-я 10 Souls
 const s0=cnt(35008);await pk('activity/ccomplementsigned')(s,W('activity/ccomplementsigned',{dayId:3}));
 out('--- доотметка 3-го:',got(),'| Souls',cnt(35008)-s0,'(первая бесплатно) | доотметок',last.smonthlysigninfo.complementNum);
 const s1=cnt(35008);await pk('activity/ccomplementsigned')(s,W('activity/ccomplementsigned',{dayId:5}));
 out('    доотметка 5-го:',got(),'| Souls',cnt(35008)-s1,'| доотметок',last.smonthlysigninfo.complementNum);
 const m=all.smonthlysigninfo.length;await pk('activity/ccomplementsigned')(s,W('activity/ccomplementsigned',{dayId:12}));out('    будущий день: ответов',all.smonthlysigninfo.length-m);
 // 7-й день с Monthly Card — вдвое
 u.monthCard.end=base+30*86400000;
 await pk('activity/ccomplementsigned')(s,W('activity/ccomplementsigned',{dayId:7}));out('--- 7-й день с Monthly Card:',got());
 // новый месяц
 shift=25*86400000;WC.Send(s);i=last.smonthlysigninfo;out('--- 4 апреля: месяц',i.month,'сегодня',i.days,'| клеток',i.monthDay.length,'| отмечено',i.receivedAward.length,'| доотметок',i.complementNum);
 shift=0;
 // Growth Pack
 GG.Send(s);let g=last.sleveluprewardinfo;out('--- Growth Pack: куплен',g.unlock,'| товар',g.goodId,'цена',g.chargeNum);
 u.userlevel=17;
 await pk('shop/creceivelevelupreward')(s,W('shop/creceivelevelupreward',{id:1}));out('    награда до покупки: получено',JSON.stringify(last.sleveluprewardinfo.ids));
 await pk('charge/cbuydiamond')(s,W('charge/cbuydiamond',{goodId:GG.GOOD}));out('    куплен:',last.sleveluprewardinfo.unlock);
 const d0=cnt(35001);for(const id of [1,2,3,4])await pk('shop/creceivelevelupreward')(s,W('shop/creceivelevelupreward',{id}));
 out('    уровень 17, награды 1–4: получены',JSON.stringify(last.sleveluprewardinfo.ids),'| алмазов +',cnt(35001)-d0);
 await pk('shop/creceivelevelupreward')(s,W('shop/creceivelevelupreward',{id:1}));out('    повторно 1: алмазов +',cnt(35001)-d0);
 await pk('charge/cbuydiamond')(s,W('charge/cbuydiamond',{goodId:GG.GOOD}));out('    купить второй раз: куплен',last.sleveluprewardinfo.unlock,'| алмазов +',cnt(35001)-d0);
 // Adventure Journey: награды за главы
 delete u.mainlineReward;const keep=PR.GetProgress(s.userData);
 const sts=(l:any[])=>l.map((x:any)=>`${x.mainLineId}:${x.mainLineState}`).join(' ');
 PR.SetProgress(s.userData,0);MR.Send(s);out('--- Adventure Journey, сюжет не начат:',sts(last.smainlinereward.mainLineRewardStates));
 const f4=PR.FloorById(4).sort;all.smainlinerewardrefreshed=[];PR.SetProgress(s.userData,f4);MR.OnProgress(s,f4-1,f4);
 out('    пройден последний этаж главы 1 (сюжет',f4+'):',all.smainlinerewardrefreshed.map((x:any)=>sts(x.mainLineRewardStates)).join(' / '));
 MR.OnProgress(s,f4,f4+1);out('    следующий этаж — новых обновлений',all.smainlinerewardrefreshed.length-1);
 const g0=cnt(35008);await pk('task/cmainlinereward')(s,W('task/cmainlinereward',{mainLineId:1}));
 out('    забрать главу 1:',got(),'| Souls +',cnt(35008)-g0,'|',sts(last.smainlinerewardrefreshed.mainLineRewardStates));
 last.sreceiveitems=null;await pk('task/cmainlinereward')(s,W('task/cmainlinereward',{mainLineId:1}));out('    повторно:',got()||'ничего');
 await pk('task/cmainlinereward')(s,W('task/cmainlinereward',{mainLineId:2}));out('    глава 2 не пройдена:',got()||'ничего','|',sts(last.smainlinerewardrefreshed.mainLineRewardStates));
 PR.SetProgress(s.userData,PR.MaxProgress);MR.Send(s);out('    весь сюжет пройден:',sts(last.smainlinereward.mainLineRewardStates));
 PR.SetProgress(s.userData,keep);
});
