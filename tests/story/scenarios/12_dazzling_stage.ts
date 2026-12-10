// Dazzling Stage (Рождество 2022, Activity/Christmas.ts): «Daily Training» — одна тренировка в день (подсказка 701689),
// дверь пустеет до 04:00; финальные истории CF-1/2/3 — только при 3000 очков своего вида (cchriscorresponding);
// автоисследование пройденного боя (Battle/AutoExplore.ts).
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),C=q('data/common/Activity/Christmas'),AE=q('data/common/Battle/AutoExplore');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];
const st=()=>C.GetState(s.userData);
const door=(id:number)=>JSON.stringify(C.Constructions(st()).find((c:any)=>c.ID===id)?.event||null);
const ev=async(constructionID:number,eventID:number,lineup=0)=>{sent=[];const err=await C.OnEvent(s,constructionID,eventID,lineup);return err||'ok'};
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{const n=names[c]||String(c);sent.push(n)};
 E.GetEvents().events[48]={enabled:true,start:0,end:0};
 // карта 1 пройдена до C9-2 (18001207)
 for(const f of [18001201,18001101,18001102,18001202,18001103,18001203,18001104,18001204,18001105,18001106,18001205,18001107,18001206,18001108,18001213,18001109,18001207])st().done.push(f);
 out('--- после C9-2: тренировка',door(53),'| Enter Training Arena',door(47),'| CF-1',door(91));
 out('--- тренировка «пение»:',await ev(53,18001301),'| рамок',Object.keys(st().buffs).length,'| дверь',door(53));
 out('    вторая за день («танец»):',await ev(53,18001302),'| рамок',Object.keys(st().buffs).length);
 const now=Date.now;(Date as any).now=()=>now()+86400000;
 out('--- следующий день: дверь',door(53),'| «танец»:',await ev(53,18001302),'| рамок',Object.keys(st().buffs).length);
 (Date as any).now=now;
 out('--- CF-1 при пении',st().scores[35038]||0,':',await ev(91,180011301));
 st().scores[35038]=3000;out('    при пении 3000:',await ev(91,180011301),'| CF-1 после',door(91),'| CF-1 (2)',door(95));
 // автоисследование
 st().cleared.push(18001401);
 out('--- автоисследование 18001401:',C.CanAutoExplore(s.userData,18001401),'| 18001402 (не пройден):',C.CanAutoExplore(s.userData,18001402));
 C.RememberLineup(s.userData,3);sent=[];AE.OnClick(s,18001401);out('    отряд автоисследования из отряда',st().lastLineup,'| пакеты',sent.join(' '));
 sent=[];out('    старт:',AE.OnStart(s,18001401,8),'| пакеты',sent.join(' '));
 // выносливость кукол в этапах CTN: 5 на куклу, −1 за пройденный этап, сброс в 04:00
 const team=s.userData.PlayerInfo.Lineups.find((l:any)=>l.id===1).roles.map(([,r]:any)=>r).filter((r:number)=>r>0);
 let status:any=null;const SU=q('data/def/activity/supdaterolesstatus').default,m=SU.Marshal.bind(SU);SU.Marshal=(v:any)=>{status=v;return m(v)};
 const left=()=>{C.SendRolesStatus(s);const mp=new Map(status.roleStatus);return team.map((r:number)=>mp.get(r)).join(',')};
 C.SendInfo(s);out('--- вход в событие: supdaterolesstatus кукол',status.roleStatus.length,'из',s.userData.PlayerInfo.Roles.length,'| у отряда 1:',left());
 for(let i=0;i<5;i++){s.christmasBattle={constructionID:55,eventID:180011001+i,lineupID:1};C.BattleWon(s,180011001+i,[])}
 out('    после 5 этапов CTN: у отряда 1',left());
 st().done.push(18001118,180011001,180011002,180011003,180011004,180011005);st().stage=2;
 out('    CTN-6 отрядом 1:',await ev(60,180011006,1));
 const now2=Date.now;(Date as any).now=()=>now2()+86400000;out('--- следующий день: у отряда 1',left());(Date as any).now=now2;
 // игрушки на ёлке: по уровням, эффекты в бою события
 st().buffs={};st().trainDay=0;st().stage=1;s.userData.BattleInfo.DungeonInfo.lineupId=999;const base=JSON.stringify(C.BattleRewards(s.userData,18001401).filter(([id]:any)=>id===35038));
 const order:number[]=[];for(let d=0;d<3;d++){st().trainDay=0;await ev(53,18001301);order.push(...Object.keys(st().buffs).map(Number).filter(b=>!order.includes(b)))}
 out('--- пение 3 дня: игрушки по порядку',order.join(','),'| бонус',JSON.stringify(C.OrnamentBonus(s.userData)));
 st().buffs[31233]=1;st().buffs[31230]=1;out('    + Collection 1 и Health 1:',JSON.stringify(C.OrnamentBonus(s.userData)));
 const fighter=[[1,{id:1,attrs:[[10,1000],[20,1000],[30,200],[40,200],[50,100]]}]];
 out('    кукла в бою события: ',JSON.stringify(C.ApplyOrnaments(s.userData,fighter)[0][1].attrs));
 s.userData.BattleInfo.DungeonInfo.lineupId=999;
 out('    очки за бой 18001401: без игрушек',base,'| с игрушками',JSON.stringify(C.BattleRewards(s.userData,18001401).filter(([id]:any)=>[35038,35039,35040].includes(id))));
});
