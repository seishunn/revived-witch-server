// Dream Maelstrom (梦境螺旋, activity.sagcoin): сезон по баннеру, шкала Dream Shards, награды уровней,
// Maelstrom за алмазы, покупка уровня, «∞» после 50-го, поручения (task.scointasks / ccommittask agCoinTask).
import {H,run} from '../harness';
const {q,s,out,start}=H;
const E=q('data/common/Activity/Events'),DS=q('data/common/Activity/DreamSpiral'),SC=q('data/common/Shop/ShopConfig');
const AddItem=q('data/common/Item/AddItem').default,UseItem=q('data/common/Item/UseItem').default;
const last:any={},all:any={};
const spy=(p:string)=>{const X=q('data/def/'+p).default,m=X.Marshal.bind(X);X.Marshal=(v:any)=>{const k=p.split('/')[1];last[k]=v;(all[k]=all[k]||[]).push(v);return m(v)}};
for(const p of ['activity/sagcoin','task/scointasks','notify/scancelloading'])spy(p);
const W=(p:string,v:any)=>q('data/def/'+p).default.Marshal(v);
const pk=(p:string)=>q('server/packet/'+p.split('/')[0]+'/'+p.replace('/','_')).default;
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const base=new Date(2025,2,10,12,0,0).getTime();let shift=0;(Date as any).now=()=>base+shift;
let seed=1;DS.SetRandom(()=>{seed=(seed*16807)%2147483647;return seed/2147483647;});
const Banners=Object.keys(DS.BANNERS).map(Number);
const only=(b:number|null)=>{for(const x of Banners)E.GetEvents().events[x]={enabled:x===b,start:x===b?(base-86400000)/1000:0,end:x===b?(base+20*86400000)/1000:0};};
const st=()=>{const a=last.sagcoin;const c=a.commonCollection,h=a.highCollection;
 const sx=(l:any[],n:number)=>l.slice(0,n).map((x:any)=>x.state).join('');
 return `сезон ${a.actId} ур.${a.level} ${a.chipNum}/${a.needChipNum} | Maelstrom ${a.highUnlocked} | обычные ${sx(c,6)} Maelstrom ${sx(h,6)} | ∞ ${a.canReceiveMaxAward} | строк ${c.length}`;};
const tasks=(l:any[])=>l.map(([k,t]:any)=>`${k}:${t.taskid}=${t.taskstatus}(${t.conditions[0].value}/${t.conditions[0].destValue})`).join(' ');
run(async()=>{
 await start(13002);
 s.send=()=>{};
 const u=s.userData.PlayerInfo.UserInfo;delete u.dreamSpiral;
 // ничего не идёт
 only(null);DS.Send(s);out('--- нет баннера: сезон',last.sagcoin.actId,'осталось',String(last.sagcoin.leftTime));
 // баннер 142 — сезон 2007 (Bellavita)
 only(142);const sh0=cnt(35017);if(sh0>0)await UseItem(s,35017,sh0);
 DS.Send(s);const a=last.sagcoin;
 out('--- баннер 142:',st(),'| цены',a.chargePrice,a.levelPrice,'| осталось дней',Math.round(Number(a.leftTime)/86400000),'| поручений',a.tasks.length,'из',a.maxTaskNum,'| обновление через ч',Math.round((Number(a.refreshDailyTime)-base)/3600000));
 out('    кукла Maelstrom Lv5:',JSON.stringify(a.highCollection[4]),'| строка ∞:',JSON.stringify(a.commonCollection[50]));
 // осколки
 await AddItem(s,[[35017,25]]);out('--- +25 Dream Shards:',st(),'| в сумке',cnt(35017));
 const r1=JSON.stringify(last.sagcoin.commonCollection[0]);const m0=cnt(35002);
 await pk('activity/creceivecollection')(s,W('activity/creceivecollection',{CollectionType:1,level:1}));out('    забрать обычную 1',r1,'| мана +',cnt(35002)-m0,'|',st());
 const n0=all.sagcoin.length;await pk('activity/creceivecollection')(s,W('activity/creceivecollection',{CollectionType:1,level:1}));out('    повторно: мана +',cnt(35002)-m0);
 await pk('activity/creceivecollection')(s,W('activity/creceivecollection',{CollectionType:2,level:1}));out('    Maelstrom 1 без открытия: мана +',cnt(35002)-m0,'| ответов',all.sagcoin.length-n0);
 await pk('activity/creceivecollection')(s,W('activity/creceivecollection',{CollectionType:1,level:2}));out('    уровень 2 не достигнут: мана +',cnt(35002)-m0);
 // Maelstrom за алмазы
 const d=cnt(35001);if(d<2000)await AddItem(s,[[35001,2000-d]]);const d0=cnt(35001);
 last.scancelloading=null;await pk('activity/cunlockhigh')(s,W('activity/cunlockhigh',{}));out('--- Unlock Maelstrom: алмазов',cnt(35001)-d0,'| конец загрузки',last.scancelloading?.protocolType,'|',st());
 await pk('activity/creceivecollection')(s,W('activity/creceivecollection',{CollectionType:2,level:1}));out('    Maelstrom 1: мана +',cnt(35002)-m0,'|',st());
 await pk('activity/cunlockhigh')(s,W('activity/cunlockhigh',{}));out('    повторно: алмазов',cnt(35001)-d0);
 // покупка уровня
 const d1=cnt(35001);await pk('activity/cpaytobuyagcoinlevel')(s,W('activity/cpaytobuyagcoinlevel',{}));out('--- Purchase Level: алмазов',cnt(35001)-d1,'| в сумке осколков',cnt(35017),'|',st());
 // поручения
 const S=DS.GetState(s.userData);
 const R=s.userData.PlayerInfo.Roles.find((r:any)=>DS.Missions.some((x:any)=>x.goal.kind==='roleLv'&&x.goal.role===Number(r.id)));
 const lvTask=R&&DS.Missions.find((x:any)=>x.goal.kind==='roleLv'&&x.goal.role===Number(R.id));
 S.tasks={1:{id:64058,base:0,count:0,at:base},2:{id:64127,base:0,count:0,at:base},3:{id:64139,base:0,count:0,at:base}};
 if(lvTask)S.tasks[4]={id:lvTask.m.id,base:Number(R.lv)-5,count:0,at:base};
 DS.Send(s);out('--- поручения:',tasks(last.sagcoin.tasks));
 all.scointasks=[];DS.On(s,'res1');DS.On(s,'res1');DS.On(s,'arenaWin');
 if(cnt(35002)<50000)await AddItem(s,[[35002,50000]]);await UseItem(s,35002,50000);
 out('    2 боя Mana Dream, победа на арене, потрачено 50000 маны:',all.scointasks.map((x:any)=>tasks(x.tasks)).join(' / '));
 all.scointasks=[];const sh=cnt(35017);
 await pk('task/ccommittask')(s,W('task/ccommittask',{taskid:1,agCoinTask:1}));
 out('    сдать 1:',all.scointasks.map((x:any)=>tasks(x.tasks)).join(' / '),'| осколков в сумке',sh,'->',cnt(35017),'|',st());
 all.scointasks=[];await pk('task/ccommittask')(s,W('task/ccommittask',{taskid:3,agCoinTask:1}));out('    сдать 3 (не выполнено):',all.scointasks.map((x:any)=>tasks(x.tasks)).join(' / '));
 if(lvTask){await pk('task/ccommittask')(s,W('task/ccommittask',{taskid:4,agCoinTask:1}));out('    сдать 4 (кукла уже +5):',st());}
 // новый день — новые поручения до предела
 shift=86400000;DS.Send(s);out('--- следующий день: поручений',last.sagcoin.tasks.length,'из',last.sagcoin.maxTaskNum);
 shift=2*86400000;DS.Send(s);out('    ещё день: поручений',last.sagcoin.tasks.length);
 shift=0;
 // до 52-го уровня: награды «∞»
 DS.GetState(s.userData).level=49;await AddItem(s,[[35017,200]]);out('--- +200 осколков с 49-го:',st());
 const m1=cnt(35002);await pk('activity/creceivemaxlevel')(s,W('activity/creceivemaxlevel',{}));out('    забрать ∞: мана +',cnt(35002)-m1,'|',st());
 await pk('activity/creceivemaxlevel')(s,W('activity/creceivemaxlevel',{}));out('    повторно: мана +',cnt(35002)-m1);
 // осколки уже в сумке (до сезона): при входе — в уровни
 only(null);await AddItem(s,[[35017,25]]);out('--- сезона нет, +25 осколков: в сумке',cnt(35017));
 only(142);await DS.OnLogin(s);out('    вход при сезоне 142:',st(),'| в сумке',cnt(35017));
 only(71);DS.Send(s);out('--- баннер 71 (Nasha):',st(),'| кукла Lv5',last.sagcoin.highCollection[4].itemId);
 only(142);DS.Send(s);out('    снова 142:',st());
 only(null);E.GetEvents().events[142]={enabled:true,start:0,end:0};
 delete u.dreamSpiral;
});
