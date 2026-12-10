// Событие «Halloween Carnival» (баннер 125, Activity/Halloween.ts): этапы со сценками до/после боя, открытие
// следующих этапов, ежедневный босс, «повтор» босса и Hard, припасы, задания дня, задания за тыквы и шкала наград,
// магазин за конфеты. Событие включается здесь (без даты), Hard — сразу (hardAfterDays 0).
import {H,run} from '../harness';
const {q,CmdID,s,out,start,items}=H;
const E=q('data/common/Activity/Events'),HW=q('data/common/Activity/Halloween'),SP=q('data/common/Spirit/Spirit');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
const WATCH=/activitybattlelist|activitytask|anniversary|taskfinishprogress|sbattleend|sbuyshopgood/;
let sent:string[]=[];
const st=()=>HW.GetState(s.userData);
const lv=()=>Object.entries(st().levels).map(([k,v])=>`${String(k).slice(-2)}:${v}`).join(' ');
const pk=(t:string)=>{out('---',t);out('    пакеты:',sent.join(' ')||'—');sent=[]};
const stub=(p:string,v:any)=>{q(p).default.Unmarshal=()=>v};
const pkt=async(file:string,def:string,v:any)=>{stub('data/def/'+def,v);await q('server/packet/'+file).default(s,Buffer.alloc(64))};
const spirit=()=>{SP.UpdateSpirit(s.userData);return s.userData.PlayerInfo.SpiritInfo.spirit};
const battle=async(id:number,win=true,dmg=0)=>{
 await pkt('battle/battle_cbattlestart','battle/cbattlestart',{battleType:15,id,battleSceneId:0,lineupID:1,lineup:[]});
 const started=sent.includes('sbattlestart');
 if(started)await pkt('battle/battle_cbattleend','battle/cbattleend',{battletype:15,id,result:win?1:11,statuses:[],enemyStatuses:[],isAssisted:0,operate:{},stepNum:0,auto:{},skills:[],killMonsterNum:[],skillinfo:[],versions:[],reconnection:0,interrupt:0,totalDamage:dmg});
 return started;
};
const drama=(t:number,id:number)=>pkt('activity/activity_cactivitydramapassed','activity/cactivitydramapassed',{dramaType:t,activity:40001,battleID:id});
// пройти этап полностью: сценка до (если есть), бой, сценка после (если есть)
const L:any=Object.fromEntries(require('../../../src/data/common/Activity/client_halloween.json').levels.map((l:any)=>[l.id,l]));
const clear=async(id:number)=>{if(L[id].forebattleplot!==-1)await drama(1,id);await battle(id);if(L[id].afterbattleplot!==-1)await drama(2,id)};
run(async()=>{
 await start(13002);
 E.GetEvents().events[125]={enabled:true,start:0,end:0};(E.GetEvents() as any).halloween={hardAfterDays:7};
 s.send=(c:any)=>{const n=names[c]||String(c);if(WATCH.test(n)||n==='sbattlestart')sent.push(n)};
 s.userData.PlayerInfo.SpiritInfo.spirit=5000;
 HW.OnLogin(s);pk('вход в игру: этапы, задания дня, задания за тыквы, припасы, прогресс, шкала наград');
 out('    открыты этапы:',HW.OpenLevels(st()).join(','),'первая сценка:',st().drama);
 await pkt('activity/activity_canniversarydramapass','activity/canniversarydramapass',{});pk('первая сценка (кнопка Go)');out('    drama:',st().drama);
 out('    бой 401 без сценки:',await battle(40001401));sent=[];
 await drama(1,40001401);pk('сценка до боя 401');out('    статусы:',lv());
 const sp=spirit();await battle(40001401);pk('бой 401 выигран');out('    статусы:',lv(),'| энергия -',sp-spirit(),'| конфеты',items(35071),'Soul',items(35008));
 await drama(2,40001401);pk('сценка после боя 401');out('    статусы:',lv(),'| открыты:',HW.OpenLevels(st()).join(','));
 await battle(40001401);pk('401 ещё раз (повтор)');out('    первая награда повторно? Soul',items(35008),'конфеты',items(35071));
 for(const id of [40001402,40001403,40001404,40001405,40001406,40001407])await clear(id);sent=[];
 out('--- Easy 402–407 пройдены');out('    статусы:',lv(),'| открыты:',HW.OpenLevels(st()).join(','));
 await clear(40001408);pk('ежедневный босс 408 (сюжет)');out('    статусы:',lv(),'| здоровье 408:',HW.GetState(s.userData).bossHp[40001408]);
 out('    408 ещё раз сегодня:',await battle(40001408));sent=[];
 out('--- Hard закрыт (hardAfterDays 7): 417 открыт?',HW.OpenLevels(st()).includes(40001417));
 await battle(40001417);await battle(40001417);sent=[];out('    «повтор» 417 ×2: ступень',st().bossLv[40001417],'| открыты:',HW.OpenLevels(st()).join(','));
 (E.GetEvents() as any).halloween={hardAfterDays:0};HW.SendBattleList(s);pk('Hard открыт по времени');out('    открыты:',HW.OpenLevels(st()).join(','));
 // припасы
 HW.SendSupply(s);pk('припасы');const sup=HW.GetState(s.userData);
 const sp2=spirit();await pkt('activity/activity_cfetchanniversarysupply','activity/cfetchanniversarysupply',{supply:1});pk('взять припасы 1');out('    энергия +',spirit()-sp2,'| взято раз:',sup.supplyCount);
 await pkt('activity/activity_cfetchanniversarysupply','activity/cfetchanniversarysupply',{supply:1});out('    второй раз: взято раз',st().supplyCount);sent=[];
 // задания дня (день 1: 401 ×3 и 404 ×3)
 for(let i=0;i<2;i++)await battle(40001401);for(let i=0;i<3;i++)await battle(40001404);sent=[];
 out('--- задания дня:',JSON.stringify(Object.fromEntries(Object.entries(st().wins).map(([k,v])=>[String(k).slice(-3),v]))));
 for(const id of [1,2])await pkt('task/task_ccommitactivitytask','task/ccommitactivitytask',{activityID:8,taskID:id});pk('сдать задания дня 1 и 2');out('    сдано всего:',st().dailyCount,'| камни',items(31386,31383));
 await pkt('task/task_ccommitactivitytask','task/ccommitactivitytask',{activityID:8,taskID:1});out('    повторно: сдано всего',st().dailyCount);sent=[];
 // задания за тыквы: энергия потрачена боями
 out('--- потрачено:',JSON.stringify(st().spent));
 await pkt('task/task_ccommitactivitytask','task/ccommitactivitytask',{activityID:9,taskID:180009});out('    «потратить 1000 энергии» рано — тыквы:',st().score);sent=[];
 st().spent.spirit=3000;HW.SyncDraw(s);pk('потрачено 3000 энергии (подставлено)');
 for(const id of [180009,180010,180011])await pkt('task/task_ccommitactivitytask','task/ccommitactivitytask',{activityID:9,taskID:id});pk('сдать «потратить 1000 / 2000 / 3000 энергии»');out('    тыквы:',st().score);
 await pkt('activity/activity_cfetchanniversarymissionaward','activity/cfetchanniversarymissionaward',{awardId:2});pk('награда шкалы 2 (20 тыкв)');out('    камни 31380:',items(31380),'| получены:',st().awards.join(','));
 await pkt('activity/activity_cfetchanniversarymissionaward','activity/cfetchanniversarymissionaward',{awardId:3});out('    награда 3 (50 тыкв):',st().awards.join(','),'| 74002',items(74002));
 await pkt('activity/activity_cfetchanniversarymissionaward','activity/cfetchanniversarymissionaward',{awardId:4});out('    награда 4 (80 тыкв) — рано:',st().awards.join(','));sent=[];
 // магазин 44 за конфеты: считается в задание «потратить 500 конфет»
 const before=items(35071);await pkt('shop/shop_cbuyshopgood','shop/cbuyshopgood',{shopId:44,goods:[[3,1]]});pk('магазин 44: товар 3');out('    конфеты',before,'->',items(35071),'| потрачено конфет',st().spent.candy,'| 75017',items(75017));
 // неизвестное событие в общей системе заданий
 await pkt('task/task_cactivitytasks','task/cactivitytasks',{activityID:7});pk('задания события 7 (ещё не сделано)');
});
