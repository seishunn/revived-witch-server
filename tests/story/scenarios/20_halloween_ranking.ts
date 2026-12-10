// Рейтинг «повтора» босса Halloween Carnival (Activity/Halloween.ts): лучший заход по ступени и времени,
// cactivitychallengeranking { activity 40001, id 40001417 / 40001418 }, команда из рейтинга (cuserlineupdata, rankType 1).
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),HW=q('data/common/Activity/Halloween');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['ranking/sactivitychallengeranking','ranking/suserlineupdata'])spy(p);
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
const call=async(mod:string,n:string,v:any)=>{sent=[];await q(`server/packet/${mod}/${mod}_${n}`).default(s,q(`data/def/${mod}/${n}`).default.Marshal(v));return sent.join(' ')};
const rank=async(id:number)=>{await call('ranking','cactivitychallengeranking',{activity:40001,id});const r=last.sactivitychallengeranking;
 return `строк ${r.ranking.length}; я: место ${r.personRank.rank}, ступень ${r.personRank.bossPanelData.times}, время ${Number(r.personRank.bossPanelData.passTime)} мс, кукол ${r.personRank.bossPanelData.roleIdList.length}`};
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 const t0=Math.floor(realNow()/1000)-3600;
 E.GetEvents().events[125]={enabled:true,start:t0,end:t0+14*86400};
 delete s.userData.PlayerInfo.UserInfo.halloween;
 const st=HW.GetState(s.userData);
 const roles=(ids:number[])=>({roleIdList:ids,roleLvList:ids.map(()=>60),roleBreakList:ids.map(()=>1),roleSkinList:ids.map(()=>0),runeLevelList:ids.map(()=>0)});
 const myRoles=(s.userData.PlayerInfo.Roles||[]).slice(0,3).map((r:any)=>Number(r.id));
 const fight=(id:number,ms:number,won=true,ids=myRoles)=>{s.halloweenBattle={id,start:Date.now()-ms};HW.BattleEnd(s,id,won,0,false,roles(ids));return `ступень теперь ${st.bossLv[id]}`};
 out('--- до боёв:',await rank(40001417));
 out('--- победа 1 (90 с):',fight(40001417,90000),'|',await rank(40001417));
 out('    победа 2 (120 с, ступень выше):',fight(40001417,120000),'|',await rank(40001417));
 out('    поражение:',fight(40001417,10000,false),'|',await rank(40001417));
 out('    Hard (40001418):',await rank(40001418));
 out('    обычный этап 40001401:',await rank(40001401));
 out('    бой без старта (нет времени): ',(HW.BattleEnd(s,40001417,true,0,false,roles(myRoles)),await rank(40001417)));
 // cuserlineupdata ищет игрока среди аккаунтов запущенного сервера — здесь проверяем сам выбор команды
 out('--- команда из рейтинга: 40001417',JSON.stringify(HW.LineupFor(s.userData,40001417))==JSON.stringify(myRoles),'| 40001418',HW.LineupFor(s.userData,40001418).length,'| обычный этап',HW.LineupFor(s.userData,40001401).length);
 // событие перезапущено — рекорды старого не видны
 E.GetEvents().events[125]={enabled:true,start:t0+60,end:t0+14*86400};
 out('--- новое событие:',await rank(40001417));
 E.GetEvents().events[125]={enabled:false,start:0,end:0};
});
