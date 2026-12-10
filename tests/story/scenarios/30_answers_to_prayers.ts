// «Answers to Prayers» (Double Eleven, баннеры 19002 / 46 — Activity/DoubleEleven.ts): событие, задания на дневную
// активность (Daily Quests) и за событие, Lucky Divination — 9 карт за 2 Divination Crystal, Bonus Card обновляет поле.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),DE=q('data/common/Activity/DoubleEleven'),D=q('data/common/User/DailyTasks'),AT=q('data/common/Activity/ActivityTasks'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={},all:any={};
const spy=(p:string)=>{const X=q('data/def/'+p).default,m=X.Marshal.bind(X);X.Marshal=(v:any)=>{const k=p.split('/')[1];last[k]=v;(all[k]=all[k]||[]).push(v);return m(v)}};
for(const p of ['activity/ssenddoubleelevenactivity','activity/sopendoubleelevenactivity','activity/sopendoubleelevencard','task/sactivitytasks','task/srefreshactivitytask'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
const tl=(l:any[])=>l.map((t:any)=>`${t.taskid}:${t.taskstatus}(${t.conditions[0].value}/${t.conditions[0].destValue})`).join(' ');
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 const u=s.userData.PlayerInfo.UserInfo;delete u.doubleEleven;delete u.daily;
 E.GetEvents().events[19002]={enabled:false,start:0,end:0};E.GetEvents().events[46]={enabled:false,start:0,end:0};
 DE.OnLogin(s);out('--- выключено: state',last.ssenddoubleelevenactivity.state);
 AT.Send(s,4);out('    задания',last.sactivitytasks.activityTasks.length);
 const now=Math.floor(realNow()/1000);E.GetEvents().events[19002]={enabled:true,start:now-60,end:now+7*86400};
 DE.OnLogin(s);const a=last.ssenddoubleelevenactivity;out('--- включено: state',a.state,'| длится',Math.round(Number(a.endTime-a.startTime)/3600000),'ч');
 AT.Send(s,4);out('    задания:',tl(last.sactivitytasks.activityTasks));
 // дневная активность: сдать ежедневные
 D.SendList(s);D.On(s,1,3);D.On(s,25,60);D.On(s,7);D.On(s,26);
 all.srefreshactivitytask=[];
 for(const id of [30010,30011,30012,30016,30014])await D.Commit(s,id);
 out('--- активность',D.Active(s.userData),'| srefreshactivitytask:',tl(all.srefreshactivitytask.map((x:any)=>x.taskinfo)));
 const c0=cnt(35037);await AT.Commit(s,4,110002);await AT.Commit(s,4,110003);await AT.Commit(s,4,110004);
 out('    сданы 20 и 40 (60 — рано): кристаллов +',cnt(35037)-c0,'|',tl(all.srefreshactivitytask.slice(-2).map((x:any)=>x.taskinfo)));
 // гадание
 DE.SendCards(s);let p=last.sopendoubleelevenactivity;out('--- поле',p.poolId,'открыто',p.openCards.length);
 const st=DE.GetState(s.userData);const bonus=st.pool.bonus;
 const have=cnt(35037);await q('data/common/Item/AddItem').default(s,[[35037,40-have]],true);
 const order=[1,2,3,4,5,6,7,8,9].filter(x=>x!==bonus);
 all.sopendoubleelevencard=[];
 for(const pos of order.slice(0,3))await DE.OpenCard(s,1,pos);
 out('    3 обычные карты:',all.sopendoubleelevencard.map((x:any)=>`${x.position}:${x.cardType}→${x.itemInfo.id}x${x.itemInfo.number}`).join(' '),'| кристаллов',cnt(35037));
 await DE.OpenCard(s,1,order[0]);out('    та же карта ещё раз: новых ответов',all.sopendoubleelevencard.length-3,'| поле прислано заново',last.sopendoubleelevenactivity.openCards.length);
 await DE.OpenCard(s,7,order[3]);out('    чужое поле: новых ответов',all.sopendoubleelevencard.length-3);
 const d0=cnt(35001),l0=cnt(30077),r0=cnt(40029);
 await DE.OpenCard(s,1,bonus);const g=last.sopendoubleelevencard;
 out('--- Bonus Card: место',g.position==bonus,'тип',g.cardType,'| новое поле',g.poolId,'|',g.itemInfo.id,'x',g.itemInfo.number,'| получено',(cnt(35001)-d0)+(cnt(30077)-l0)+(cnt(40029)-r0)>0);
 DE.SendCards(s);out('    поле после Bonus Card:',last.sopendoubleelevenactivity.poolId,'открыто',last.sopendoubleelevenactivity.openCards.length);
 // без кристаллов
 await q('data/common/Item/UseItem').default(s,35037,cnt(35037));
 const n0=all.sopendoubleelevencard.length;await DE.OpenCard(s,2,1);out('--- без кристаллов: новых ответов',all.sopendoubleelevencard.length-n0);
 // следующий день: дневные задания заново, «за событие» копит
 shift=86400000;AT.Send(s,4);out('--- на следующий день:',tl(last.sactivitytasks.activityTasks));
 shift=0;
});
