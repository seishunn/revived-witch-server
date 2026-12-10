// События-пазлы Memory Shards (баннеры 89/90/160/170, bannerfunction 10 — Activity/Puzzle.ts): sopenpuzzle,
// задания дня (task.cactivitytasks 2), Memory Shards (лимит 21), кусочки, награды за прогресс, картинка в Архиве.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),PZ=q('data/common/Activity/Puzzle'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/sopenpuzzle','activity/sunlockpuzzle','activity/sgetprogressreward','task/sactivitytasks','task/srefreshactivitytask','notify/ssendmsgnotify','user/srefreshhandbook'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const call=async(mod:string,n:string,v:any,def=mod)=>{sent=[];await q(`server/packet/${mod}/${mod}_${n}`).default(s,q(`data/def/${def}/${n}`).default.Marshal(v));return sent.join(' ')};
const tasks=()=>last.sactivitytasks.activityTasks.map((t:any)=>t.taskid+':'+t.taskstatus+'('+t.conditions[0].value+'/'+t.conditions[0].destValue+')').join(' ');
const puzzle=()=>{const p=last.sopenpuzzle;return `act ${p.actId} кусочков ${p.puzzleNum}/${p.puzzleInfo.length} [${p.puzzleInfo.map((x:any)=>x[1]).join('')}] награды ${p.progressReward.map((x:any)=>x[0]+':'+x[1]).join(',')} | дней ~${Math.round(Number(p.leftTime)/86400000)}`};
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.puzzle;
 out('--- баннеры-пазлы:',JSON.stringify(PZ.BANNERS));
 for(const b of [89,90,160,170])E.GetEvents().events[b]={enabled:false,start:0,end:0};
 sent=[];PZ.OnLogin(s);out('--- выключено: пакетов',sent.length);
 const t0=Math.floor(Date.now()/1000)-3600;
 E.GetEvents().events[170]={enabled:true,start:t0,end:t0+14*86400};
 sent=[];PZ.OnLogin(s);out('--- 170 включён:',sent.join(' '),'|',puzzle());
 out('    задания:',tasks());
 // выполнить задания дня
 const st=PZ.GetState(s.userData);
 const M=q('data/common/Activity/client_puzzle.json').missions;
 for(const id of st.daily){const g=PZ.Goal(M.find((m:any)=>m.id===id));PZ.On(s,g.ev,g.need);}
 out('    дела сделаны: srefreshactivitytask',last.srefreshactivitytask.taskinfo.taskstatus);
 const sh0=cnt(PZ.SHARDS);
 for(const id of st.daily)await call('task','ccommitactivitytask',{activityID:2,taskID:id});
 out('    сдано: Memory Shards +',cnt(PZ.SHARDS)-sh0);
 // ещё до лимита 21
 await q('data/common/Item/AddItem').default(s,[[PZ.SHARDS,30]],true);
 out('--- лимит: на руках',cnt(PZ.SHARDS));
 // открыть кусочки
 out('    кусочек 4 (3 шарда):',await call('activity','cunlockpuzzle',{activityId:11008,puzzleId:4}),'| кусочков',last.sunlockpuzzle.puzzleNum);
 out('    повтор:',await call('activity','cunlockpuzzle',{activityId:11008,puzzleId:4}) || '—');
 out('    награда 3 (рано):',await call('activity','cgetprogressreward',{activityId:11008,boxId:3}),last.ssendmsgnotify.msgId);
 out('    награда 1:',await call('activity','cgetprogressreward',{activityId:11008,boxId:1}),'|',last.sgetprogressreward.progressReward.map((x:any)=>x[0]+':'+x[1]).join(','));
 const have=cnt(PZ.SHARDS);
 for(let i=1;i<=12;i++)if(i!==4)await call('activity','cunlockpuzzle',{activityId:11008,puzzleId:i});
 out('    все кусочки: потрачено',have-cnt(PZ.SHARDS),'| кусочков',last.sunlockpuzzle.puzzleNum,'| Архив',JSON.stringify(last.srefreshhandbook));
 const so=cnt(35008);
 for(const b of [3,6,9,12])await call('activity','cgetprogressreward',{activityId:11008,boxId:b});
 out('    награды 3–12: душ +',cnt(35008)-so);
 sent=[];PZ.OnLogin(s);out('--- вход:',puzzle(),'| заданий',last.sactivitytasks.activityTasks.length);
 // без шардов
 for(const b of [170])E.GetEvents().events[b]={enabled:true,start:t0+1,end:t0+14*86400};
 sent=[];PZ.OnLogin(s);out('--- событие заново:',puzzle());
 const k=cnt(PZ.SHARDS);if(k>0)await q('data/common/Item/UseItem').default(s,PZ.SHARDS,k);
 out('    без шардов:',await call('activity','cunlockpuzzle',{activityId:11008,puzzleId:1}),last.ssendmsgnotify.msgId);
 E.GetEvents().events[170]={enabled:false,start:0,end:0};
 out('    выключено: кусочек',await call('activity','cunlockpuzzle',{activityId:11008,puzzleId:1}) || '—');
});
