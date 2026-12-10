// Событие «Chrono Gifts» (баннер 174, пасс 39011, Activity/ChronoGifts.ts): пасс (Chrono Crystal, уровни, обычные и
// улучшенные награды, разблокировка за алмазы), задания недели, Chrono Crusade (бои, уровень ведьмы, награды за победы),
// Chrono Puzzle (кусочки, награды за ряды, новый пазл), Chrono Maze (ходы, клетки, круг), магазин 43, конец события.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),CG=q('data/common/Activity/ChronoGifts'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/slittlebattlepass','activity/sreturnagainstbossinfo','activity/sendagainstbossbattle','activity/switchinagainstbossuplv','activity/sopenbppuzzle','activity/sunlockbppuzzle','activity/sreceivedbpaward','activity/sopenlabyrinth','activity/srefreshmazeblock','activity/srefreshmazecards','task/sbpcointasks','shop/sgetshopinfo','shop/sbuyshopgood','notify/ssendmsgnotify'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const add=(items:[number,number][])=>q('data/common/Item/AddItem').default(s,items,true);
const st=()=>s.userData.PlayerInfo.UserInfo.chronoGifts;
const pass=()=>{const p=last.slittlebattlepass;return `act ${p.actId} ур.${p.level} ${p.chipNum}/${p.needChipNum} high ${p.highUnlocked} строк ${p.commonCollection.length}`};
const states=(n=5)=>{const p=last.slittlebattlepass;return p.commonCollection.slice(0,n).map((c:any,i:number)=>`${c.state}${p.highCollection[i].state}`).join(' ')};
const tasks=(list:any[])=>list.map(([id,t]:any)=>`${id%100}:${t.taskstatus}`).join(' ');
const call=async(n:string,v:any={})=>{sent=[];await q(`server/packet/activity/activity_${n}`).default(s,q(`data/def/activity/${n}`).default.Marshal(v));return sent.join(' ')||'—'};
const login=()=>{sent=[];CG.OnLogin(s);return sent.join(' ')};
const BANNERS=[124,140,144,158,159,162,163,171,172,173,174,175,176,177,178,179];
// событие началось «сейчас»; следующие недели — сдвигом часов сервера
const realNow=Date.now;let offset=0;Date.now=()=>realNow()+offset;
const week=(d:number)=>{offset=d*86400000};
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.chronoGifts;
 for(const b of BANNERS)E.GetEvents().events[b]={enabled:false,start:0,end:0};
 out('--- выключено:',login(),'| act',last.slittlebattlepass.actId);
 // ---------- неделя 1: Chrono Crusade ----------
 E.GetEvents().events[174]={enabled:true,start:Math.floor(realNow()/1000),end:0};
 out('--- неделя 1, вход:',login(),'|',pass(),'| задания',tasks(last.slittlebattlepass.tasks));
 const bi=last.sreturnagainstbossinfo;
 out('    противников',bi.againstBossInfo.bossInfoList.length,'| текущий',bi.bossId,'| ведьма',bi.againstBossInfo.witchInfo.witchLv,'| наград за победы',bi.againstBossInfo.weeklyAwardsList.length);
 out('    магазин недели 1:',(()=>{sent=[];CG.SendShop(s);return last.sgetshopinfo.rmtGoods.map((g:any)=>`${g.goodId}:${g.giftId}:${g.discountPrice}=${g.itemId.map((id:number,i:number)=>id+'x'+g.itemSum[i]).join('+')}`).join(' ')})());
 out('--- бой 1:',await call('cstartagainstbossbattle'),'|',JSON.stringify(last.sendagainstbossbattle.bossInfo),'|',pass());
 let fights=0;while(last.sendagainstbossbattle.bossInfo.result===1&&fights<20){await call('cstartagainstbossbattle');fights++}
 out('    до поражения: побед',st().beaten,'| проиграл',last.sendagainstbossbattle.bossInfo.bossID,'|',pass());
 const m0=cnt(35002);
 out('    награды за победы (все):',await call('cagainstbossgetweeklyawards',{weeklyAwardId:-1}),'| статусы',last.sreturnagainstbossinfo.againstBossInfo.weeklyAwardsList.map((w:any)=>w.awardStatus).join(''),'| маны +',cnt(35002)-m0);
 out('    ведьма без Mana Coin:',await call('cwitchinagainstbossuplv'),'| ур.',st().witchLv);
 // задания: вход, подарок кукле
 const mc=cnt(35060);
 sent=[];await q('server/packet/task/task_ccommittask').default(s,q('data/def/task/ccommittask').default.Marshal({taskid:170001}));
 out('--- задание «вход»:',sent.join(' '),'|',tasks(last.sbpcointasks.tasks),'| Mana Coin +',cnt(35060)-mc);
 sent=[];q('data/common/Activity/SummerBreeze').On(s,8);out('    подарок кукле:',sent.join(' '),'|',tasks(last.sbpcointasks.tasks));
 sent=[];q('data/common/Spirit/Spirit').AddSpirit(s.userData,-60);q('data/common/Activity/ChronoGifts').Sync(s);out('    60 выносливости:',sent.join(' '),'|',tasks(last.sbpcointasks.tasks));
 sent=[];await q('server/packet/task/task_ccommittask').default(s,q('data/def/task/ccommittask').default.Marshal({taskid:170004}));
 out('    сдать подарок:',sent.join(' '),'| Mana Coin',cnt(35060)-mc);
 out('    ведьма:',await call('cwitchinagainstbossuplv'),'| ур.',last.switchinagainstbossuplv.witchLv,'| Mana Coin',cnt(35060)-mc);
 // ---------- пасс ----------
 await add([[35058,45]]);
 out('--- +45 Chrono Crystal:',pass(),'| награды',states(),'| в сумке',cnt(35058));
 const v1=cnt(35002);
 out('    обычная ур.1:',await call('clittlebattlepassreceivecollection',{CollectionType:1,level:1}),'|',states(),'| маны +',cnt(35002)-v1);
 out('    улучшенная ур.1 до разблокировки:',await call('clittlebattlepassreceivecollection',{CollectionType:2,level:1}),'|',states());
 out('    ур.9 (не достигнут):',await call('clittlebattlepassreceivecollection',{CollectionType:1,level:9}),'|',states());
 await add([[35001,2000]]);const dm=cnt(35001);
 out('    разблокировка:',await call('clittlebattlepassunlockhigh'),'| алмазов −',dm-cnt(35001),'|',states());
 out('    получить всё:',await call('clittlebattlepassreceiveall'),'|',states());
 await add([[35058,2000]]);
 out('    +2000:',pass(),'| строка 31',JSON.stringify(last.slittlebattlepass.commonCollection[30]));
 // ---------- магазин ----------
 sent=[];CG.SendShop(s);const goods=last.sgetshopinfo.rmtGoods;
 const buy=async(goodId:number)=>{sent=[];await q('server/packet/shop/shop_cbuyshopgood').default(s,q('data/def/shop/cbuyshopgood').default.Marshal({shopId:43,goods:[[goodId,1]]}));return `${last.sbuyshopgood.result} осталось ${last.sbuyshopgood.result?last.sgetshopinfo.rmtGoods.find((x:any)=>x.goodId===goodId)?.goodRemain:'-'}`};
 const d0=cnt(35001),mc2=cnt(35060);
 out('--- магазин: бесплатный',await buy(goods[0].goodId),'| повтор',await buy(goods[0].goodId),'| Value',await buy(goods[1].goodId),'| Deluxe',await buy(goods[3].goodId),'| алмазов −',d0-cnt(35001),'| Mana Coin +',cnt(35060)-mc2);
 out('    чужой товар:',await buy(49));
 // ---------- неделя 2: Chrono Puzzle ----------
 week(7);
 out('--- неделя 2, вход:',login(),'| пазл',last.sopenbppuzzle.Id,'| задания',tasks(last.slittlebattlepass.tasks),'|',pass(),'| боссов',st().beaten,'| в магазине',(()=>{CG.SendShop(s);return last.sgetshopinfo.rmtGoods.map((g:any)=>`${g.goodId}:${g.goodRemain}`).join(' ')})());
 out('    кусочек 1 без печатей:',await call('cunlockbppuzzle',{puzzleId:1}),'| сообщение',last.ssendmsgnotify?.msgId);
 await add([[35059,100]]);const ws=cnt(35059);
 for(const i of [1,2,3,4])await call('cunlockbppuzzle',{puzzleId:i});
 out('    кусочки 1–4: печатей −',ws-cnt(35059),'| повтор 4:',await call('cunlockbppuzzle',{puzzleId:4}));
 out('    награда 1 (ряд 1–4):',await call('creceivedbpaward',{awardId:1}),'| награда 5 (столбец):',await call('creceivedbpaward',{awardId:5}));
 for(let i=5;i<=16;i++)await call('cunlockbppuzzle',{puzzleId:i});
 const g0=last.sopenbppuzzle.Id;let r='';for(let i=2;i<=9;i++)r=await call('creceivedbpaward',{awardId:i});
 out('    всё собрано, последняя награда:',r,'| пазл',g0,'->',last.sopenbppuzzle.Id,'| кусочков',last.sopenbppuzzle.unlockedPuzzle.length,'|',pass());
 // ---------- неделя 3: Chrono Maze ----------
 week(14);st().maze.seed=7;st().maze.cards=[];
 out('--- неделя 3, вход:',login(),'| клетка',last.sopenlabyrinth.currentPos,'| карты',last.sopenlabyrinth.cards.join(','),'| клеток',last.sopenlabyrinth.blocks.length,'| типы',last.sopenlabyrinth.blocks.map(([,b]:any)=>b.blockType).join(''));
 out('    ход без купона:',await call('cchoosemazecard',{card:last.sopenlabyrinth.cards[0]}));
 await add([[35061,30]]);
 out('    карта не из руки:',await call('cchoosemazecard',{card:7}));
 let laps=st().maze.lap,steps=0,log:string[]=[];
 while(st().maze.lap===laps&&steps<30){const c=st().maze.cards[0];await call('cchoosemazecard',{card:c});steps++;log.push(`${c}→${last.srefreshmazeblock.pos}${last.srefreshmazeblock.itemInfo.length?'+'+last.srefreshmazeblock.itemInfo.map((i:any)=>`${i.id}x${i.number}`).join('+'):''}`)}
 out('    ходы до круга:',log.join(' '),'| купонов',cnt(35061),'| получено клеток',st().maze.blocks.filter((b:any)=>b.status).length);
 // ---------- конец ----------
 Date.now=realNow;
 for(const b of BANNERS)E.GetEvents().events[b]={enabled:false,start:0,end:0};
 out('--- выключено:',login(),'| act',last.slittlebattlepass.actId,'| бой:',await call('cstartagainstbossbattle'));
});
