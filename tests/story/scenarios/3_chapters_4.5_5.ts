// 4-20 → 4.5 → 5 мир → вход на 6-1 (4.5 и большая часть 5 сверены с оригиналом)
import {H,run} from '../harness';
const {q,T,R,P,SE,N,SM,D,I,SI,s,out,show,sh,st,call,jump,ev,npc,step,zone,enter,fight,npcs,mod,city,tojump,guide,items,start,clearLog,setIds}=H;
run(async()=>{ setIds([10042,10066,10045,10046,10047,10048,10044,10050,10051,10052,10053,10054,10055,10065,10058,10056,10057,10059,10060,10061,10062,10063,10064]);


 await start(14038);await enter(14038);await fight(26);s.inDungeonScene=14038;await city(0);sh('4-20 Sinmara → город');
 await enter(10032);sh('4.5-1 вход');await ev(100510);sh('4.5-1 проповедник у стелы 100510');
 await enter(10033);step(10033,14,10);await ev(100511);sh('4.5-1 Kyphon 100511 (тип 9)');
 await enter(10034);await ev(100512);sh('4.5-2 стела 100512');await enter(10035);await ev(100625);sh('4.5-2 Kyphon и дух 100625');
 await enter(10036);await enter(10037);await ev(100606);await ev(100607);sh('4.5-3 100606/100607');
 await enter(10038);await ev(100513);sh('4.5-4 Bluen и Dejase 100513');await mod(40);sh('4.5-4 модуль 40 (??)');
 await enter(10040);await ev(100626);sh('4.5-5 Goorveig 100626');
 await enter(10041);await ev(100524);await fight(27);sh('4.5-6 бой с Dejase (модуль 27 выигран)');await SM.OnModuleRequest(s,27);sh('4.5-6 сценка после боя досмотрена');
 await enter(15001);sh('5-1 вход');await enter(15002);await mod(29);sh('5-1 Lyne (модуль 29)');await ev(100529);await ev(100586);sh('5-1 100529 и кот');
 await enter(15003);await mod(30);sh('5-2 модуль 30');
 await enter(15005);await ev(100534);sh('5-3 Tuonel 100534');
 await enter(15007);await ev(100535);await fight(31);sh('5-4 белый цветок, бой 31 выигран');await SM.OnModuleRequest(s,31);
 await enter(15009);await ev(100541);await ev(100542);sh('5-5 старушка и кот');await enter(15011);await ev(100543);
 await enter(15012);await ev(100544);sh('5-6 вход, 100544');out('    NPC 15012:',npcs(15012));
 await SM.OnModuleRequest(s,32);sh('5-6 сценка модуля 32 началась (Give the White Flower)');
 const x=SM.modules.find((y:any)=>y.id===32);SM.OnBattleStart(s,s.userData,x.scene,x.battle);SM.OnBattleEnd(s,s.userData,x.scene,1367,true);N.OnStoryBattleWon(s,s.userData,1367);await SI.OnStoryBattleWon(s,1367);SE.OnServerBattleEnd(s,x.scene,1367,true);T.OnChange(s);sh('5-6 бой 1367 выигран');
 await SM.OnModuleRequest(s,32);out('    NPC 15012:',npcs(15012));await ev(100552);sh('5-6 100552');
 await enter(15014);await ev(100553);await ev(100554);sh('5-7 Garditis и Lyne уходит');await enter(15015);sh('5-7 тропа 15015');
 await enter(15016);await ev(100555);await enter(15017);await ev(100560);await mod(33);sh('5-8 Phrygia');
 await enter(15018);await ev(100561);sh('5-9 100561');await enter(15020);await ev(100562);await enter(15022);await ev(100563);await enter(15023);await ev(100564);sh('5-10/5-11');
 await enter(15024);await ev(100565);sh('5-12 100565');await fight(34);sh('5-12 бой с проповедником');await SM.OnModuleRequest(s,34);
 await enter(15025);await ev(100570);await ev(100571);sh('5-12 Afallen');
 await enter(15028);await ev(100572);await enter(15029);await ev(100573);sh('5-14 Datheios');
 await enter(15030);await fight(35);sh('5-15 Inn & Lou');await SM.OnModuleRequest(s,35);await enter(15031);await ev(100578);sh('5-15 100578');
 await enter(15032);await enter(15033);await ev(100579);sh('5-16 100579');await enter(15034);await ev(100580);
 await enter(15035);await fight(36);sh('5-18 гигантский монстр');await SM.OnModuleRequest(s,36);
 out('    прогресс после 5-18:',P.GetProgress(s.userData));
 P.SetProgress(s.userData,90);s.worldEndSent=0;await enter(15035);await q('server/packet/battle/battle_crolemove').default.call(null,s,Buffer.alloc(64)).catch(()=>{});
 await q('data/common/Progress/ZoneAutoComplete').OnWorldEndMove(s,15035);sh('запасной путь: шаг на 5-18 (бой уже был)');out('    прогресс:',P.GetProgress(s.userData));
 await enter(16001);sh('6-1 вход');

});
