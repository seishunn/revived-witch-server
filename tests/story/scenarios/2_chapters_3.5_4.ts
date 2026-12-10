// 3.5 и 4 глава по шагам — моменты сверены с оригиналом (видео)
import {H,run} from '../harness';
const {q,T,R,P,SE,N,SM,D,I,SI,s,out,show,sh,st,call,jump,ev,npc,step,zone,enter,fight,npcs,mod,city,tojump,guide,items,start,clearLog,setIds}=H;
run(async()=>{ setIds([10028,10029,10030,10031,10032,10033,10034,10035,10036,10037,10038,10039,10040,10041,10042,10066,20015,20016,20017]);

 await start(10022);sh('перемотка на 3.5-1');
 await enter(10022);await jump(10022,1);await mod(15);sh('3.5-1 модуль 15 (Bluen)');
 await zone(10023);sh('выход 3.5-1');
 await enter(10024);await jump(10024,1);step(10025,15,25);sh('3.5-2 вход, клетка 15,25 (тело не прячем)');
 await call('ctransaction','ctransaction',{kind:1,value:100418});await city(6);sh('100418 → город (тип 6)');
 out('    отметка 2007 =',JSON.stringify(s.userData.PlayerInfo.UserInfo.guides.find((g:any)=>g[0]==2007)));
 await guide(2007);sh('сценка 2007 досмотрена');
 await enter(10024);await jump(10024,1);step(10025,10,27);step(10025,15,25);sh('3.5-2 снова (100478 прячет тело)');
 out('    100418 в списке завершённых:',D.FinishedEvents(s.userData).includes(100418));
 await mod(16);sh('3.5-2 модуль 16 (Goorveig)');out('    предметы',items(20039));
 await enter(10026);step(10026,5,5);sh('3.5-3 вход');await start(10031);sh('перемотка на 3.5-6');await enter(10031);sh('вход на 3.5-6');await mod(17);await call('ctransaction','ctransaction',{kind:1,value:100421});await jump(10031,1);sh('3.5-6 → зеркало → 4-1');
 await ev(100422);sh('4-1 кот 100422');await enter(14002);await ev(100423);sh('14002 кот');await enter(14003);await ev(100424);sh('14003 медведь и Cersivey');
 await start(14006);await enter(14006);await mod(18);sh('4-3 модуль 18');
 await enter(14008);await ev(100435);sh('4-4 100435');await mod(19);sh('4-4 модуль 19');await enter(14009);sh('вход на 4-5');
 await enter(14011);await mod(20);sh('4-6 модуль 20 (волчонок)');
 await enter(14013);await ev(100442);sh('4-7 100442');
 await enter(14014);step(14014,6,13);await ev(100443);step(14014,8,5);await ev(100444);sh('4-7 Fenrir и лиса');
 await SI.OnOption(s,24);sh('тайник лисы');out('    предметы',items(20036));
 await enter(14016);await mod(21);sh('4-8 Cersivey');
 await enter(14018);await call('ctransaction','ctransaction',{kind:2,value:10060});await jump(14018,1);sh('4-9 девочка');out('    100488:',D.FinishedEvents(s.userData).includes(100488));
 await enter(14021);await mod(23);sh('4-11 модуль 23');
 await enter(14022);await npc(10058);out('    NPC 14022:',npcs(14022),' 14023:',npcs(14023));await enter(14023);await npc(10059);sh('лук');out('    NPC 14023:',npcs(14023));
 await start(14028);await enter(14028);await fight(24);await jump(14028,1);sh('4-14 модуль 24 → переход');
 await start(14035);await enter(14035);await fight(25);await tojump(14036);sh('4-18 Sinmara → 14036');
 step(14036,10,30);sh('4-19 первый шаг');step(14036,9,15);await ev(100471);await tojump(14037);sh('капитан → 14037');out('    предметы',items(20037));
 out("    100472 до входа:",D.FinishedEvents(s.userData).includes(100472));await enter(14037);sh("вход на 14037");await call("ctransaction","ctransaction",{kind:1,value:100472});sh("сценка у кристалла началась");await jump(14037,1);sh("перенос на 4-20");
 await fight(26);s.inDungeonScene=14038;await city(0);sh('4-20 Sinmara → город');out('    предметы',items(31035));
 for(const sc of [10024,10025,10026,14001,14036,10032]){await start(sc);out('перемотка',sc,'прогресс',P.GetProgress(s.userData),'отм2007',JSON.stringify(s.userData.PlayerInfo.UserInfo.guides.find((g:any)=>g[0]==2007)));out('    задания:',st())}
});
