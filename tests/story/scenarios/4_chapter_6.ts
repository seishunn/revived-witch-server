// 5-18 → 6 мир → 6-18 и возврат в город (сверено с оригиналом)
import {H,run} from '../harness';
const {q,T,R,P,SE,N,SM,D,I,SI,s,out,show,sh,st,call,jump,ev,npc,step,zone,enter,fight,npcs,mod,city,tojump,guide,items,start,clearLog,setIds}=H;
run(async()=>{ setIds([10062,10063,10064,10058,10067,10068,10069,10071,10072,10073,10074,10075,10070,10076,10077,10078,10079]);



 await start(15035);await enter(15035);await fight(36);await SM.OnModuleRequest(s,36);sh('5-18 монстр → этаж пройден');
 await enter(16001);sh('6-1 вход');await ev(100665);sh('6-1 Phrygia 100665');await enter(16002);sh('6-1 застава 16002');
 await enter(16003);await ev(100666);await enter(16004);await ev(100667);sh('6-2 Nemesi, Lyne');
 await enter(16005);await ev(100668);sh('6-3 «will you help us?» 100668');await enter(16006);await ev(100671);await ev(100672);sh('6-3 Tuonel, Phrygia');
 await enter(16007);out('    NPC 16007:',npcs(16007));await enter(16008);await ev(100673);sh('6-4 Garditis 100673');
 await enter(16009);await enter(16010);await mod(47);sh('6-5 бой у первого устройства (модуль 47)');
 for(const sc of [16011,16012,16013,16014])await enter(sc);
 await enter(16015);await ev(100677);await ev(100678);await ev(100679);sh('6-8 Phrygia «one down» 100679');await ev(100680);
 await enter(16016);await ev(100686);sh('6-8 чиновник 100686');
 await enter(16017);await ev(100694);await enter(16018);
 await enter(16019);await ev(100695);sh('6-10 склад 100695');await ev(100696);
 await enter(16020);await SM.OnModuleRequest(s,50);sh('6-10 сценка модуля 50 началась («Three down»)');
 {const x=SM.modules.find((y:any)=>y.id===50);SM.OnBattleStart(s,s.userData,x.scene,x.battle);SM.OnBattleEnd(s,s.userData,x.scene,2931,true);N.OnStoryBattleWon(s,s.userData,2931);await SI.OnStoryBattleWon(s,2931);SE.OnServerBattleEnd(s,x.scene,2931,true);T.OnChange(s);await SM.OnModuleRequest(s,50);}
 sh('6-10 бой с убийцами, сценка досмотрена');
 await enter(16021);await ev(100697);sh('6-11 чиновник 100697');await enter(16022);await enter(16023);
 await enter(16024);await ev(100698);sh('6-12 стража 100698');
 await enter(16025);await fight(51);sh('6-13 бой (модуль 51 выигран)');await SM.OnModuleRequest(s,51);sh('6-13 сценка досмотрена');
 await enter(16026);await enter(16027);await ev(100682);sh('6-14 девушка с арфой');await ev(100683);await enter(16028);await ev(100684);await ev(100685);
 await enter(16029);await ev(100687);sh('6-15 Mayahuel');await enter(16030);await mod(48);sh('6-15 Afallen (модуль 48)');
 await enter(16031);await enter(16032);await ev(100699);await enter(16033);await ev(100692);await enter(16034);
 await enter(16035);await fight(46);sh('6-18 Camilyne (бой выигран)');s.inDungeonScene=16035;await city(0);sh('6-18 сценка → город');out('    прогресс:',P.GetProgress(s.userData));

});
