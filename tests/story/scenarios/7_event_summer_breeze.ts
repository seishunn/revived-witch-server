// Событие «Summer Breeze» (баннер 100, событие 34001, Activity/SummerBreeze.ts): время события для клиента,
// 3 задания дня из 15 дел по всей игре (задания типа 7), сдача за Cicada Slough, обмен Cicada Slough на товары,
// награды за потраченное, сброс дел на следующий день. Событие включается здесь (без даты).
import {H,run} from '../harness';
const {q,CmdID,s,out,start,I}=H;
const items=(id:number)=>Number(I.GetItemCount(s.userData,id))||0;
const E=q('data/common/Activity/Events'),SB=q('data/common/Activity/SummerBreeze'),SP=q('data/common/Spirit/Spirit');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
const WATCH=/activitytask|childrenday|srefreshacttime/;
let sent:string[]=[];
const st=()=>SB.GetState(s.userData);
const pk=(t:string)=>{out('---',t);out('    пакеты:',sent.join(' ')||'—');sent=[]};
const stub=(p:string,v:any)=>{q(p).default.Unmarshal=()=>v};
const pkt=async(file:string,def:string,v:any)=>{stub('data/def/'+def,v);await q('server/packet/'+file).default(s,Buffer.alloc(64))};
const commit=(id:number)=>pkt('task/task_ccommitactivitytask','task/ccommitactivitytask',{activityID:7,taskID:id});
const counts=()=>JSON.stringify(st().counts);
run(async()=>{
 await start(13002);
 E.GetEvents().events[100]={enabled:true,start:0,end:0};
 s.send=(c:any)=>{const n=names[c]||String(c);if(WATCH.test(n))sent.push(n)};
 await q('server/import/activity/srefreshacttime').default(s);pk('время событий (Рождество и Summer Breeze)');
 SB.OnLogin(s);pk('вход в игру: «вход за день» засчитан, окно события');out('    дела:',counts());
 await pkt('task/task_cactivitytasks','task/cactivitytasks',{activityID:7});pk('задания события 7');
 out('    заданий в окне:',st().daily.length,'| на сегодня:',st().daily.join(','),'(вход + по одному из групп sortid 2 и 3)');
 out('    задание 150001 (вход):',st().counts[1],'| 150011 (мана):',st().counts[2]||0);
 // дела в игре
 for(const stage of [10101,10101,10101,20101,30101,40101])SB.OnResourceWin(s,stage);pk('ресурсные миссии: мана ×3, испытание, страх, снаряжение');out('    дела:',counts());
 SP.AddSpirit(s.userData,-30);await q('server/import/item/sresspirit').default(s);pk('потрачено 30 энергии');out('    энергия (дело 12):',st().counts[12]);
 for(const ev of [3,5,6,8,9,11,13,14,15])SB.On(s,ev);pk('бой сюжета, домик, магазин дружбы, подарок, усиление, кукла, призыв, зеркало, арена');
 const c0=items(35055);
 await commit(150001);await commit(150011);await commit(150007);await commit(150012);pk('сдать: вход, мана ×3, энергия 30, испытание (1 из 3)');
 out('    Cicada Slough +',items(35055)-c0,'| сдано:',st().done.join(','));
 for(const id of [150002,150003,150004,150005,150006,150008,150009,150010,150015])await commit(id);sent=[];
 await commit(150001);out('--- сдано 9 дел ещё; повторно 150001 — Cicada Slough',items(35055)-c0,'| сдано всего',st().done.length);sent=[];
 // обмен
 const cic=items(35055);
 await pkt('childrenday/childrenday_cawardexchange','activity/childrenday/cawardexchange',{node:2});pk('обмен: товар 2 (30)');out('    Cicada',cic,'->',items(35055),'| 31130:',items(31130),'| потрачено',st().score);
 for(let i=0;i<5;i++)await pkt('childrenday/childrenday_cawardexchange','activity/childrenday/cawardexchange',{node:1});sent=[];
 out('--- товар 1 ×5 (запас 5) и ещё раз:');await pkt('childrenday/childrenday_cawardexchange','activity/childrenday/cawardexchange',{node:1});out('    31129:',items(31129),'| куплено:',JSON.stringify(st().bought),'| потрачено',st().score);sent=[];
 const mana=items(35002);
 await pkt('childrenday/childrenday_cfetchscoreaward','activity/childrenday/cfetchscoreaward',{node:1});pk('награда 1 (10 потрачено)');out('    мана +',items(35002)-mana);
 await pkt('childrenday/childrenday_cfetchscoreaward','activity/childrenday/cfetchscoreaward',{node:1});out('    награда 1 повторно — мана +',items(35002)-mana);
 await pkt('childrenday/childrenday_cfetchscoreaward','activity/childrenday/cfetchscoreaward',{node:9});out('    награда 9 (100) — рано, получены:',st().awards.join(','));sent=[];
 // следующий день
 const now=Date.now;(Date as any).now=()=>now()+86400000;
 await pkt('task/task_cactivitytasks','task/cactivitytasks',{activityID:7});pk('на следующий день');out('    дела:',counts(),'| сдано:',st().done.length,'| потрачено',st().score,'| награды',st().awards.join(','));
 (Date as any).now=now;
 E.GetEvents().events[100]={enabled:false,start:0,end:0};
 await pkt('task/task_cactivitytasks','task/cactivitytasks',{activityID:7});pk('событие выключено: задания (пустой список)');
 await pkt('childrenday/childrenday_cawardexchange','activity/childrenday/cawardexchange',{node:3});out('    обмен отклонён, 31131:',items(31131));sent=[];
});
