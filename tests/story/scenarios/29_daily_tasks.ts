// Ежедневные задания (Daily Quests, User/DailyTasks.ts): 12 заданий, активность, награды порогов 20–100,
// закрытые по сюжету задания, ход дел, сброс в 04:00.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const D=q('data/common/User/DailyTasks'),SC=q('data/common/Shop/ShopConfig'),Pr=q('data/common/Progress/Progress');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={},all:any={};
const spy=(p:string)=>{const X=q('data/def/'+p).default,m=X.Marshal.bind(X);X.Marshal=(v:any)=>{const k=p.split('/')[1];last[k]=v;(all[k]=all[k]||[]).push(v);return m(v)}};
for(const p of ['task/sdailytaskforaccept','task/srefreshtask','task/sactiveaward'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
const st=(l:any)=>l.dailyTasks.map((t:any)=>`${t.taskid}:${t.taskstatus}${t.taskstatus===4||t.taskstatus===3?`(${t.conditions[0].value}/${t.conditions[0].destValue})`:''}`).join(' ');
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.daily;
 out('--- прогресс сюжета',Pr.GetProgress(s.userData));
 D.SendList(s);let l=last.sdailytaskforaccept;
 out('--- список: заданий',l.dailyTasks.length,'| активность',l.currentActiveValue,'| пороги',JSON.stringify(l.activeValues));
 out('    ',st(l));
 // закрытое по сюжету — ACCEPTED (5)
 const real=Pr.GetProgress;Pr.GetProgress=()=>0;D.SendList(s);out('--- сюжет не начат:',st(last.sdailytaskforaccept));Pr.GetProgress=real;
 D.SendList(s);
 // дела
 sent=[];all.srefreshtask=[];
 D.On(s,1);D.On(s,1);out('--- 2 этапа сюжета: srefreshtask',all.srefreshtask.map((x:any)=>`${x.taskinfo.taskid}:${x.taskinfo.taskstatus}(${x.taskinfo.conditions[0].value})`).join(' '));
 D.On(s,1);D.On(s,25,70);D.On(s,7);D.On(s,26);
 D.SendList(s);out('--- после дел:',st(last.sdailytaskforaccept));
 // сдать
 for(const id of [30010,30011,30012,30016,30014])await D.Commit(s,id);
 l=last.sdailytaskforaccept;out('--- сдано 5: активность',l.currentActiveValue,'|',st(l));
 await D.Commit(s,30013);out('    не выполненное 30013: активность',last.sdailytaskforaccept.currentActiveValue);
 await D.Commit(s,30010);out('    повторно 30010: активность',last.sdailytaskforaccept.currentActiveValue);
 // награды порогов
 const g0=cnt(35002),c0=cnt(35017);
 all.sactiveaward=[];await D.GetActiveAward(s,20);await D.GetActiveAward(s,40);await D.GetActiveAward(s,60);
 out('--- пороги: выдано',all.sactiveaward.map((x:any)=>x.activeValue+':'+x.itemList.map((i:any)=>i.id+'x'+i.number)).join(' '),'| мана +',cnt(35002)-g0,'| 35017 +',cnt(35017)-c0);
 await D.GetActiveAward(s,20);out('    повторно 20: sactiveaward',all.sactiveaward.length);
 D.SendList(s);out('    пороги в списке',JSON.stringify(last.sdailytaskforaccept.activeValues));
 // через ChronoGifts.OnUser (общий вход дел)
 q('data/common/Activity/ChronoGifts').OnUser(s.userData,12);D.SendList(s);out('--- покупка за очки дружбы через общий вход:',st(last.sdailytaskforaccept).split(' ').find((x:string)=>x.startsWith('30019')));
 // новый день
 shift=86400000;D.SendList(s);l=last.sdailytaskforaccept;out('--- на следующий день: активность',l.currentActiveValue,'| пороги',JSON.stringify(l.activeValues),'|',st(l));
 shift=0;
});
