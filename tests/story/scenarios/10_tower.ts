// Intangible Barrier (towerv2, Activity/Tower.ts): карточка, окно отряда, вход на участок, старт за энергию,
// события точек (бой, сундук, история, алтарь), благословения после боя, конец участка и «Вперёд»,
// поражение и «Отступить», награды недели, новая неделя (выбор точки старта и благословения за прошлую неделю).
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const items=(id:number)=>q('data/common/Shop/ShopConfig').GetItemCount(s.userData,id);
const T=q('data/common/Activity/Tower'),SP=q('data/common/Spirit/Spirit');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
const WATCH=/tower|point|rouge|sbattlestart|sbattleend|sresspirit/;
let sent:string[]=[];const last:any={};
for(const d of ['sgettowerfloorinfo','schoosepointevent','spassfloorendpoint','srougetowerchoicebuff','srougetowerinitialbuffchoose','sreceivetoweraward','spreviewpassedpointsreward','supdatetowerlineupstatue','srougetoweropenornot','sbattlestart']){
 const dir=d==='sbattlestart'?'battle':'activity';const D=q('data/def/'+dir+'/'+d).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[d]=v;return m(v)}}
const st=()=>T.GetState(s.userData);
const pk=(t:string)=>{out('---',t);out('    пакеты:',sent.join(' ')||'—');sent=[]};
const stub=(p:string,v:any)=>{q(p).default.Unmarshal=()=>v};
const pkt=async(name:string,v:any)=>{stub('data/def/activity/'+name,v);await q('server/packet/activity/activity_'+name).default(s,Buffer.alloc(64))};
const spirit=()=>{SP.UpdateSpirit(s.userData);return s.userData.PlayerInfo.SpiritInfo.spirit};
const pts=()=>st().points.map((p:any)=>`${p.id}:${p.types.join('/')}${p.state===2?'✓':''}`).join(' ');
const hp=()=>Object.entries(st().hp).map(([k,v])=>`${k}:${v}`).join(' ')||'все 100%';
// бой: сервер сам шлёт sbattlestart на cchoosepointevent; конец боя — cbattleend battletype 1
const lineup=()=>s.userData.PlayerInfo.Lineups.find((l:any)=>l.id===1001);
const endBattle=async(id:number,win:boolean,left=60, deadSlot=0)=>{
 const statuses=last.sbattlestart.battleInfo.left.map(([k]:[number,unknown])=>[k,{leftHp:win&&k!==deadSlot?left:0}]);
 stub('data/def/battle/cbattleend',{battletype:1,id,result:win?1:11,statuses,enemyStatuses:[],isAssisted:0,operate:{},stepNum:0,auto:{},skills:[],killMonsterNum:[],skillinfo:[],versions:[],reconnection:0,interrupt:0,totalDamage:0});
 await q('server/packet/battle/battle_cbattleend').default(s,Buffer.alloc(64));
};
// пройти текущую точку: первое событие (история — вариант 1), бой выигрывается
const step=async(win=true, duringBattle?:()=>Promise<void>, deadSlot=0)=>{
 sent=[];const p=st().points.find((x:any)=>x.state!==2);const i=0,type=p.types[i];
 await pkt('cchoosepointevent',{pointID:p.id,eventIndex:i,eventChoice:type===6?1:0});
 if(sent.includes('sbattlestart')){const b=last.sbattlestart.battleInfo;out(`    ${p.id}: бой ${b.battleid} сцена ${b.battleSceneId} благословений в бою ${b.battleBuffs.length}`);await duringBattle?.();await endBattle(p.id,win,60,deadSlot)}
 const c=last.schoosepointevent;out(`    ${p.id} тип ${type}: EventID ${c.EventID} предметов ${c.items.length} благословений ${c.updateBuff.length}`);
 if(win&&p.buff.length&&p.state===2){const b=p.buff[1];await pkt('crougetowerchoicebuff',{pointID:p.id,buffChoice:b});out('    благословение',b,'из',p.buff.length===0?'(сняты)':p.buff.join(','),'result',last.srougetowerchoicebuff.choiceResult)}
};
run(async()=>{
 await start(13002);
 q('data/common/Progress/Progress').GameSettings.immortal=false;
 s.send=(c:any)=>{const n=names[c]||String(c);if(WATCH.test(n))sent.push(n)};
 s.userData.PlayerInfo.SpiritInfo.spirit=500;
 const L=lineup();out('отряд 1001:',JSON.stringify(L.roles));
 if(!L.roles.some(([,r]:any)=>r))L.roles=s.userData.PlayerInfo.Lineups.find((l:any)=>l.id===1).roles.map((x:any)=>[...x]);
 q('server/import/activity/srougetoweropenornot').default(s);pk('карточка');out('    open',last.srougetoweropenornot.openornot,'до конца недели, ч:',Math.round(Number(last.srougetoweropenornot.leftTime)/3600000));
 await pkt('cpreviewtowerfloorstatue',{});pk('нажатие на карточку');out('    отряд',last.supdatetowerlineupstatue.lineupID,'кукол',last.supdatetowerlineupstatue.rolesState.length);
 await pkt('cgettowerfloorinfo',{});pk('вход');const f=last.sgettowerfloorinfo;out('    enterType',f.enterType,'точек',f.points.length,'|',pts());
 const sp=spirit();await pkt('cwarp2newpoint',{toNextFloor:0});pk('старт');out('    энергия -',sp-spirit(),'| этап',st().phase);
 for(let i=0;i<9;i++)await step();
 sent=[];out('--- участок 1:',pts(),'| этап',st().phase,'| пройдено',st().passed,'| здоровье',hp(),'| ядра',items(35026));
 out('    благословения:',JSON.stringify(st().buffs));
 await pkt('cgettowerfloorinfo',{});pk('повторный вход после участка');out('    enterType',last.sgettowerfloorinfo.enterType,'награда участка в окне:',last.spassfloorendpoint?.receiveItems.length);
 const sp2=spirit();await pkt('cwarp2newpoint',{toNextFloor:1});pk('«Вперёд»');out('    энергия -',sp2-spirit(),'|',pts());
 await step(true,async()=>{
  const before=items(35026);
  await pkt('cchoosepointevent',{pointID:201,eventIndex:1,eventChoice:0});
  if(st().points[0].state===2||items(35026)!==before)throw new Error('Сундук доступен во время боя за ту же точку');
 },1);
 const fallen=L.roles.find(([slot]:[number,number])=>slot===1)[1];
 const reserve=L.roles.find(([slot]:[number,number])=>slot===4)[1];
 if(st().hp[fallen]!==0)throw new Error('В Tower не сохранено 0 HP после боя');
 await step(false,async()=>{
  const fighters=last.sbattlestart.battleInfo.left;
  if(fighters.some(([,f]:[number,{id:number}])=>f.id===fallen))throw new Error('Павшая кукла попала в следующий бой');
  if(fighters.find(([slot]:[number,unknown])=>slot===1)?.[1].id!==reserve)throw new Error('Запасная кукла не заняла освободившееся место');
 });
 if(st().hp[reserve]!==0)throw new Error('Результат боя не применился к запасной кукле');
 sent=[];
 out('--- поражение: этап',st().phase,'| здоровье',hp());
 await pkt('cgettowerfloorinfo',{});out('    вход после поражения: enterType',last.sgettowerfloorinfo.enterType);sent=[];
 await pkt('cwarp2newpoint',{toNextFloor:1});pk('«Отступить»');out('    ',pts(),'| здоровье',hp(),'| этап',st().phase);
 await pkt('cpreviewpassedpointsreward',{});out('--- награды недели:',last.spreviewpassedpointsreward.rewards.map(([id,r]:any)=>id+':'+r.passedPointsSum+(r.received?'✓':'')).slice(0,3).join(' '));
 const c0=items(35026);await pkt('creceivetoweraward',{id:1});out('    награда 1: id',last.sreceivetoweraward.id,'| ядра +',items(35026)-c0);
 await pkt('creceivetoweraward',{id:1});out('    ещё раз: id',last.sreceivetoweraward.id);await pkt('creceivetoweraward',{id:2});out('    награда 2 (18 точек): id',last.sreceivetoweraward.id);sent=[];
 // новая неделя
 st().week-=1;await pkt('cgettowerfloorinfo',{});pk('новая неделя');out('    enterType',last.sgettowerfloorinfo.enterType,'благословений на выбор',last.sgettowerfloorinfo.buffNum4Reset,'| прошлая неделя',JSON.stringify(st().last));
 await pkt('crougetowerresettype',{resetType:1});pk('«с начала»');out('    enterType',last.sgettowerfloorinfo.enterType,'| на выбор',last.srougetowerinitialbuffchoose?.buff.join(','));
 const b=st().initial[0][2];await pkt('crougetowerchoicebuff',{pointID:101,buffChoice:b});out('    выбрано',b,': pointID',last.srougetowerchoicebuff.pointID,'result',last.srougetowerchoicebuff.choiceResult,'| благословения',JSON.stringify(st().buffs));
 await pkt('cchangerougetowerautoexplore',{switchState:1});out('--- автоисследование:',st().auto);
});
