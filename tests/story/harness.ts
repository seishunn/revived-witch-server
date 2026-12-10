// Общий модуль сюжетных прогонов (tests/story). Игра не нужна: сценарий вызывает обработчики пакетов сервера
// напрямую и пишет, что сервер сделал (задания, сценки, бои, NPC, предметы). Подробно — README.md рядом.
const path=require('path');
const root=path.resolve(__dirname,'../../src')+'/';
const fs=require('fs');
// одинаковый результат при каждом запуске: случайность и время — фиксированные
let seed=12345;Math.random=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648};
let fake=1.7e12;Date.now=()=>(fake+=1000);
const q=(p:string)=>require(root+p);
const {CmdID}=q('data/CmdID');
const T=q('data/common/Progress/Tasks'),R=q('data/common/Dev/Rewind'),P=q('data/common/Progress/Progress'),SE=q('data/common/Progress/ServerEvents'),N=q('data/common/Progress/DungeonNpcs'),SM=q('data/common/Progress/StoryModules'),D=q('data/common/Progress/DungeonEvents'),I=q('data/common/Shop/ShopConfig');
q('data/common/Dev/Snapshots').AutoSave=()=>{};q('data/common/Dev/Snapshots').AutoSaveNow=()=>{};
const real=console.log;const out=(...a:any[])=>real('@@',...a);
let log:string[]=[];console.log=(...a:any[])=>{const s=String(a[0]);if(/^\[(Задание\] (принято|выполнено)|Предмет|NPC|Событие сервера|Событие\]|Zone|Город|Обучение|Сюжетный бой|Проход|Достижения|Событие сервера|Событие] сцена)/.test(s))log.push(s.slice(0,160).replace(/\d{13}/g,'T'))};
const S:any={};
const stub=(p:string,v:any)=>{q(p).default.Unmarshal=()=>v};
const names:any={[CmdID.battle.senterdungeon]:'DUNGEON',[CmdID.battle.sentermaincity]:'CITY',[CmdID.user.sstartguide]:'GUIDE'};
const s:any={tasksSent:true,write(){},send(c:any,b:any){if(names[c])log.push('>> '+names[c])}};
const show=(t:string)=>{const di=s.userData.BattleInfo.DungeonInfo;out('---',t,'| сцена',di.id,JSON.stringify(di.point),'прогресс',P.GetProgress(s.userData));for(const l of log)out('   ',l);log=[]};
const call=async(h:string,p:string,v:any)=>{stub('data/def/battle/'+p,v);await q('server/packet/battle/battle_'+h).default(s,Buffer.alloc(64))};
const jump=(id:number,o:number)=>call('centerjumppoint','centerjumppoint',{id,outpoint:o});
const ev=async(id:number,commit=true)=>{await call('ctransaction','ctransaction',{kind:1,value:id});if(commit)await call('ccommit','ccommit',{kind:1,value:id})};
const npc=async(id:number)=>{await call('ctransaction','ctransaction',{kind:2,value:id});await call('ccommit','ccommit',{kind:2,value:id})};
const step=(sc:number,x:number,y:number)=>{SE.OnServerMove(s,sc,x,y);T.OnMove(s,sc,[x,y])};
const zone=async(sc:number)=>{await call('ccompletezone','ccompletezone',{floorId:sc,outPoint:1})};
const enter=async(sc:number)=>{await q('server/import/battle/senterdungeon').default(s,sc)};
const fight=async(m:number,win=true)=>{const x=SM.modules.find((y:any)=>y.id===m);await SM.OnModuleRequest(s,m);SM.OnBattleStart(s,s.userData,x.scene,x.battle);
 const b=D.storyBattles.find((y:any)=>Number(y.id)===x.battle),bid=Number(b.BattleID);SM.OnBattleEnd(s,s.userData,x.scene,bid,win);N.OnStoryBattleWon(s,s.userData,bid);await q('data/common/Progress/StoryItems').OnStoryBattleWon(s,bid);SE.OnServerBattleEnd(s,x.scene,bid,win);T.OnChange(s);};
const npcs=(sc:number)=>N.SceneNpcs(sc,s.userData).map((n:any)=>n.id).join();
const SI=q('data/common/Progress/StoryItems');
let IDS:number[]=[];
const st=()=>{const S=T.States(s.userData);return IDS.map(i=>i+':'+(S[i]?({1:'✔',3:'done',4:'run'} as any)[S[i].status]||S[i].status:'-')).join(' ')};
const mod=async(m:number)=>{await fight(m);await SM.OnModuleRequest(s,m)};
const city=(t:number)=>call('centermaincity','centermaincity',{enterCityType:t});
const tojump=(sc:number)=>call('cjumptoscene','cjumptoscene',{sceneId:sc});
const guide=async(g:number)=>{stub('data/def/user/crecordguide',{guide:g});await q('server/packet/user/user_crecordguide').default(s,Buffer.alloc(8))};
const items=(...ids:number[])=>ids.map(i=>i+'×'+I.GetItemCount(s.userData,i)).join(' ');
const sh=(t:string)=>{show(t);out('    задания:',st())};

// замороженный аккаунт (fixture/account.json) — от него сценарий перематывает сюжет на нужный этаж
const base=fs.readFileSync(path.join(__dirname,'fixture/account.json'),'utf8');
const start=async(sc:number,o={})=>{s.userData=JSON.parse(base);s.userData=await R.Rewind(s.userData,{scene:sc,...o});log=[]};
const clearLog=()=>{log=[]};
const setIds=(ids:number[])=>{IDS=ids};
export const H={q,CmdID,T,R,P,SE,N,SM,D,I,SI,s,out,show,sh,st,call,jump,ev,npc,step,zone,enter,fight,npcs,mod,city,tojump,guide,items,start,clearLog,setIds,fs};
export function run(body:()=>Promise<void>){body().then(()=>process.exit(0)).catch((e:any)=>{out('ERR',e.stack);process.exit(1)})}
