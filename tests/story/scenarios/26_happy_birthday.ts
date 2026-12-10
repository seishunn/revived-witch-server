// Событие «Happy Birthday» (баннер 56, Activity/Birthday.ts): задания дня (одно в день), объект на этаже и ингредиент,
// коробки дня, пожелание, «Share», конфеты из ресурсных миссий, магазин 31, выключенное событие.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),B=q('data/common/Activity/Birthday'),SO=q('data/common/Progress/SceneObjects'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/sbirthdayactivity','task/sactivitytasks','task/srefreshactivitytask','battle/sinteractive','activity/sopenbirthreward','activity/schangewish'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const call=async(n:string,v:any={},m='activity')=>{sent=[];await q(`server/packet/${m}/${m}_${n}`).default(s,q(`data/def/${m}/${n}`).default.Marshal(v));return sent.join(' ')||'—'};
const tasks=()=>(last.sactivitytasks?.activityTasks||[]).map((t:any)=>`${t.taskid%10}:${t.taskstatus}`).join(' ');
const act=()=>{const a=last.sbirthdayactivity;return `state ${a.state} коробки [${a.rewardRecord}] max ${a.maxMissionId} wish ${a.wish} share ${a.share} конфеты ${Number(a.extraItemLeftTime)>0?'падают':'нет'}`};
const floor=(scene:number)=>{sent=[];last.sinteractive=null;s.sceneObjectsSent={};SO.OnEnter(s,scene);return last.sinteractive?`объект ${last.sinteractive.obj.id} состояние ${last.sinteractive.obj.state}`:'объектов нет'};
const SCENES=[12004,12006,12010,12014,12022];
const realNow=Date.now;let offset=0;Date.now=()=>realNow()+offset;
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.birthday;
 E.GetEvents().events[56]={enabled:false,start:0,end:0};
 sent=[];B.OnLogin(s);out('--- выключено:',sent.join(' '),'|',act(),'| 2-2:',floor(12004),'| конфет за бой',JSON.stringify(B.BattleDrops(10101)));
 E.GetEvents().events[56]={enabled:true,start:0,end:0};
 sent=[];B.OnLogin(s);out('--- вход:',sent.join(' '),'|',act());
 out('    задания:',await call('cactivitytasks',{activityID:5},'task'),'|',tasks());
 out('    2-2 до задания:',floor(12004));
 out('    взять 2-е раньше 1-го:',await call('cacceptactivitytask',{activityID:5,taskID:120002},'task'),'|',tasks());
 out('    коробка 1 до задания:',await call('copenbirthreward',{rewardId:1}));
 for(let d=0;d<5;d++){
  offset=d*86400000;
  const id=120001+d;
  sent=[];B.OnLogin(s);const max=last.sbirthdayactivity.maxMissionId;
  const acc=await call('cacceptactivitytask',{activityID:5,taskID:id},'task');
  const st=last.srefreshactivitytask?.taskinfo?.taskstatus;
  const again=d===0?' | второе в тот же день: '+(await call('cacceptactivitytask',{activityID:5,taskID:id+1},'task')):'';
  const obj=floor(SCENES[d]);
  const ing=31252+d,i0=cnt(ing);
  const opt=await call('cdungeonoption',{optionId:45+d},'battle');
  const got=cnt(ing)-i0;
  const after=floor(SCENES[d]);
  const so=cnt(35008);
  const box=await call('copenbirthreward',{rewardId:d+1});
  out(`--- день ${d+1}: max ${max%10} | взять ${id%10}: ${acc} статус ${st}${again} | этаж: ${obj} | кнопка: ${opt} ингредиент +${got} | потом: ${after} | коробка: ${box} душ +${cnt(35008)-so} торт ${cnt(80186)}`);
 }
 out('    повтор кнопки:',await call('cdungeonoption',{optionId:49},'battle'),'| повтор коробки:',await call('copenbirthreward',{rewardId:5}));
 out('--- «Share» без пожелания:',await call('cbirthshare'));
 out('    пожелание 4:',await call('cchangewish',{index:4}),'| пожелание 2:',await call('cchangewish',{index:2}),last.schangewish.index);
 const so=cnt(35008);out('    «Share»:',await call('cbirthshare'),'| душ +',cnt(35008)-so,'| повтор:',await call('cbirthshare'));
 sent=[];B.OnLogin(s);out('    итог:',act());
 // конфеты и магазин
 out('--- конфеты: 10101',JSON.stringify(B.BattleDrops(10101)),'| 40308',JSON.stringify(B.BattleDrops(40308)),'| в списке этапов',B.PanelItems().map((i:any)=>i.id).join(','));
 E.GetEvents().events[56]={enabled:true,start:Math.floor(realNow()/1000)-13*86400,end:Math.floor(realNow()/1000)+86400};
 offset=0;out('    последний день события: конфет за бой',JSON.stringify(B.BattleDrops(10101)),'| срок',Number(B.DropLeftMs()));
 E.GetEvents().events[56]={enabled:true,start:0,end:0};
 out('--- магазин 31:',SC.ExtraShops[31].goods.map((g:any)=>`${g.itemId}×${g.itemSum}:${g.price}`).join(' '),'за',SC.ExtraShops[31].moneyType);
 E.GetEvents().events[56]={enabled:false,start:0,end:0};
 out('--- выключено: задания',(await call('cactivitytasks',{activityID:5},'task'),(last.sactivitytasks.activityTasks||[]).length),'| коробка',await call('copenbirthreward',{rewardId:1}));
});
