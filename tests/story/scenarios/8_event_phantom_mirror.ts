// Событие «Phantom Mirror of Stars» (Activity/StarMirage.ts): повтор 47001 (баннер 157) — этапы со сценками до/после
// боя, ежедневный босс, «повтор» босса и рейтинг, Hard по времени, бонус кукол, накопительные награды, припасы, магазин 54;
// первый запуск 6001 (баннер 1) — бой из старых окон (battleType 0), сценка после боя. События включаются здесь (без даты).
import {H,run} from '../harness';
const {q,CmdID,s,out,start,I}=H;
const items=(id:number)=>Number(I.GetItemCount(s.userData,id))||0;
const E=q('data/common/Activity/Events'),SM=q('data/common/Activity/StarMirage'),SP=q('data/common/Spirit/Spirit');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
const WATCH=/activitybattlelist|pointscollection|pointstasks|dailysupply|challengeranking|sbattlestart|sbattleend|sbuyshopgood|srefreshacttime/;
let sent:string[]=[];let lastBattleType=-1;
const V=SM.VARIANTS[47001],V1=SM.VARIANTS[6001];
const st=(v=V)=>SM.GetState(s.userData,v);
const lv=(v=V)=>Object.entries(st(v).levels).map(([k,x])=>`${String(k).slice(-2)}:${x}`).join(' ');
const pk=(t:string)=>{out('---',t);out('    пакеты:',sent.join(' ')||'—');sent=[]};
const stub=(p:string,v:any)=>{q(p).default.Unmarshal=()=>v};
const pkt=async(file:string,def:string,v:any)=>{stub('data/def/'+def,v);await q('server/packet/'+file).default(s,Buffer.alloc(64))};
const spirit=()=>{SP.UpdateSpirit(s.userData);return s.userData.PlayerInfo.SpiritInfo.spirit};
const battle=async(id:number,win=true,dmg=0,type=16)=>{
 sent=sent.filter(x=>x!=='sbattlestart');
 await pkt('battle/battle_cbattlestart','battle/cbattlestart',{battleType:type,id,battleSceneId:0,lineupID:1,lineup:[]});
 const started=sent.includes('sbattlestart');
 if(started)await pkt('battle/battle_cbattleend','battle/cbattleend',{battletype:lastBattleType,id,result:win?1:11,statuses:[],enemyStatuses:[],isAssisted:0,operate:{},stepNum:0,auto:{},skills:[],killMonsterNum:[],skillinfo:[],versions:[],reconnection:0,interrupt:0,totalDamage:dmg});
 return started;
};
const drama=(t:number,id:number,act=47001)=>pkt('activity/activity_cactivitydramapassed','activity/cactivitydramapassed',{dramaType:t,activity:act,battleID:id});
const L:any=Object.fromEntries(require('../../../src/data/common/Activity/client_star_mirage.json').levels.map((l:any)=>[l.id,l]));
const clear=async(id:number)=>{if(L[id].forebattleplot!==-1)await drama(1,id);await battle(id);if(L[id].afterbattleplot!==-1)await drama(2,id)};
const flush=()=>new Promise(r=>setImmediate(r));
run(async()=>{
 await start(13002);
 E.GetEvents().events[157]={enabled:true,start:0,end:0};E.GetEvents().events[1]={enabled:true,start:0,end:0};(E.GetEvents() as any).starMirage={};
 const SBS=q('data/def/battle/sbattlestart').default,orig=SBS.Marshal;SBS.Marshal=(d:any)=>{lastBattleType=d.battleInfo.battleType;return orig(d)};
 s.send=(c:any)=>{const n=names[c]||String(c);if(WATCH.test(n))sent.push(n)};
 s.userData.PlayerInfo.SpiritInfo.spirit=5000;
 await q('server/import/activity/srefreshacttime').default(s);pk('время событий');
 SM.OnLogin(s);pk('вход в игру: этапы и накопительные награды обоих запусков, припасы повтора');
 out('    открыты 47001:',SM.OpenLevels(V,st()).join(','),'| 6001:',SM.OpenLevels(V1,st(V1)).join(','));
 out('    бой 10032 без сценки:',await battle(10032));sent=[];
 await drama(1,10032);pk('сценка до боя 10032');out('    статусы:',lv());
 const sp=spirit(),c0=items(35069);await battle(10032);await flush();pk('бой 10032 выигран');
 out('    статусы:',lv(),'| энергия -',sp-spirit(),'| монеты 35069 +',items(35069)-c0,'| собрано',JSON.stringify(st().collected));
 await drama(2,10032);pk('сценка после боя 10032');out('    статусы:',lv(),'| открыты:',SM.OpenLevels(V,st()).join(','));
 for(const id of [10033,10034,10035,10036,10037,10038])await clear(id);await flush();sent=[];
 out('--- Easy 10033–10038 пройдены: открыты',SM.OpenLevels(V,st()).join(','),'| собрано',JSON.stringify(st().collected));
 // ежедневный босс 10039
 await drama(1,10039);await battle(10039,false,999999999);pk('ежедневный босс 10039: поражение с уроном');out('    здоровье:',st().bossHp[10039]);
 await battle(10039);await drama(2,10039);sent=[];out('--- босс 10039 повержен: здоровье',st().bossHp[10039],'| ещё бой сегодня:',await battle(10039));sent=[];
 // «повтор» босса и рейтинг
 await battle(10047);await battle(10047);pk('«повтор» босса 10047 ×2');out('    ступень:',st().bossLv[10047],'| рекорд:',st().best[10047]?.difficulty,'| Hard открыт?',SM.OpenLevels(V,st()).includes(10040));
 await pkt('ranking/ranking_cactivitychallengeranking','ranking/cactivitychallengeranking',{activity:47001,id:10047});pk('рейтинг босса 10047');
 // Hard через неделю
 const now=Date.now;(Date as any).now=()=>now()+7*86400000;
 SM.SendBattleList(s,V);pk('через 7 дней');out('    открыты:',SM.OpenLevels(V,st()).join(','));
 (Date as any).now=now;
 // бонус кукол: в отряде 1 главная героиня (роль 1, +10% валюты события)
 const lu=s.userData.PlayerInfo.Lineups.find((x:any)=>x.id==1);s.userData.BattleInfo.DungeonInfo.lineupId=1;
 const c1=items(35069);await battle(10035);await flush();sent=[];out('--- отряд 1:',lu.roles.map((r:any)=>r[1]).join('/'),'| 10035: монеты +',items(35069)-c1,'(без бонуса 40)');
 // накопительные награды
 out('--- собрано:',JSON.stringify(st().collected));
 await pkt('activity/activity_creceivepointsaward','activity/creceivepointsaward',{activityID:47001,taskID:116});pk('накопительная награда 116 (200)');out('    74001:',items(74001),'| получены:',st().points.join(','));
 st().collected[35069]=1300;await pkt('activity/activity_creceiveallpointsaward','activity/creceiveallpointsaward',{activityID:47001});pk('собрано 1300 (подставлено): забрать все');out('    получены:',st().points.join(','));
 await pkt('activity/activity_creceivepointsaward','activity/creceivepointsaward',{activityID:47001,taskID:122});out('    122 (1500) рано — получены:',st().points.join(','));sent=[];
 // припасы (день 1: 04:00 и 12:00)
 const sp2=spirit();await pkt('activity/activity_cfetchactivitysupply','activity/cfetchactivitysupply',{activityId:47001,supply:1});pk('взять припасы 1');out('    энергия +',spirit()-sp2);
 await pkt('activity/activity_cfetchactivitysupply','activity/cfetchactivitysupply',{activityId:47001,supply:1});out('    второй раз: энергия +',spirit()-sp2);sent=[];
 await pkt('activity/activity_cactivitydailysupply','activity/cactivitydailysupply',{activityId:47001});pk('клиент просит припасы заново');
 // магазин 54
 const m0=items(35069),g0=items(30076);await pkt('shop/shop_cbuyshopgood','shop/cbuyshopgood',{shopId:54,goods:[[3,1]]});pk('магазин 54: товар 3 (30076 за 50)');out('    монеты',m0,'->',items(35069),'| 30076',g0,'->',items(30076),'| собрано не уменьшилось:',st().collected[35069]);
 const m1=items(35069),k0=items(78140);await pkt('shop/shop_cbuyshopgood','shop/cbuyshopgood',{shopId:54,goods:[[2,1]]});out('    товар 2 (500) — не хватает: монеты',m1,'->',items(35069),'| 78140',k0,'->',items(78140));sent=[];
 // первый запуск 6001: старые окна шлют battleType 0, сценку до боя не подтверждают
 const sp3=spirit();out('--- 6001: бой 10000 (battleType 0):',await battle(10000,true,0,0),'| ответ как тип',lastBattleType);
 await flush();pk('бой 10000 выигран');out('    статусы 6001:',lv(V1),'| энергия -',sp3-spirit(),'| 35024:',items(35024));
 await drama(2,10000,6001);pk('сценка после боя 10000');out('    статусы 6001:',lv(V1),'| открыты:',SM.OpenLevels(V1,st(V1)).join(','));
 // событие выключено
 E.GetEvents().events[157]={enabled:false,start:0,end:0};
 out('--- повтор выключен: бой 10033:',await battle(10033));sent=[];
});
