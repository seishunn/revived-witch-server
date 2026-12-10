// Событие Budding Fortune (баннер 63, Activity/SpringFestival.ts + SpringFestivalPacks.ts): красные конверты, «Fortune»
// и пельмени, бои с частями босса (cbossnianpart, общее здоровье на сервер), награды за победу, рейтинг (ssimplerank 10),
// вкладка «Gift» (магазин 34), итог после конца (аватар 102, пельмени -> Stamina Elixir).
process.env.SPRING_FILE='-'; // общее здоровье босса — только в памяти
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),SF=q('data/common/Activity/SpringFestival'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/sspringspirit','activity/sspringbossstate','activity/sspringbattleresult','activity/sspringredpacketactivity','ranking/ssimplerank','shop/sgetshopinfo','shop/sbuydiamondgood'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
const DAY=86400000;
const call=async(mod:string,n:string,v:any)=>{sent=[];await q(`server/packet/${mod}/${mod}_${n}`).default(s,q(`data/def/${mod}/${n}`).default.Marshal(v));return sent.join(' ')};
const st=()=>SF.GetState(s.userData);
const parts=()=>last.sspringbossstate.bossList.map((b:any)=>b.bossId+':'+b.state).join(' ');
run(async()=>{
 await start(13002);
 let seed=1;Math.random=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.springFestival;
 out('--- части:',SF.Parts.map((p:any)=>p.id+(Number(p.ifBigBoss)?'(Nian)':'')+' hp '+SF.MaxHp(p)).join(', '));
 E.GetEvents().events[63]={enabled:false,start:0,end:0};
 sent=[];SF.OnLogin(s);out('--- выключено: пакетов',sent.length);
 // событие на 15 дней, конверты — с 5-го дня
 const t0=Math.floor(realNow()/1000)-3600;
 E.GetEvents().events[63]={enabled:true,start:t0,end:t0+15*86400};
 sent=[];SF.OnLogin(s);out('--- включено: пакеты',sent.join(' '));
 out('    Fortune',last.sspringspirit.spirit,'| части',parts());
 out('    конверт в 1-й день:',await call('activity','cgetspringredpacket',{redPacketType:0}));
 // бои
 const p1=SF.Parts[0];
 const fight=async(id:number,dmg:number)=>{const ok=SF.BattleStart(s,id);if(!ok)return 'отклонён';sent=[];const items=SF.BattleEnd(s,id,dmg);return `ступень ${last.sspringbattleresult.stage}, очков ${last.sspringbattleresult.score}, награды ${JSON.stringify(items)}`};
 out('--- бой 1 (урон 120000):',await fight(p1.id,120000),'| Fortune',st().fortune,'| очки',st().score);
 out('    бой 2 (урон 3000):',await fight(p1.id,3000),'| Fortune',st().fortune);
 out('    бой 3 (урон 1000):',await fight(p1.id,1000),'| Fortune',st().fortune);
 out('    бой 4 без Fortune:',await fight(p1.id,1000));
 out('    закрытая часть',SF.Parts[1].id,':',await fight(SF.Parts[1].id,1000),'| Nian:',await fight(SF.Parts[3].id,1000));
 await q('data/common/Item/AddItem').default(s,[[SF.DUMPLING,2]],true);
 out('--- пельмень:',await call('activity','crecoverspringspirit',{itemId:SF.DUMPLING}),'| Fortune',last.sspringspirit.spirit,'| пельменей',cnt(SF.DUMPLING));
 out('    чужой предмет:',await call('activity','crecoverspringspirit',{itemId:35001}),'| Fortune',st().fortune);
 // добить первую часть
 while(!SF.Defeated(p1)){if(st().fortune<1)st().fortune=3;await fight(p1.id,SF.MaxHp(p1));}
 await call('activity','cspringbossstate',{});out('    часть повержена: части',parts(),'| бой с ней:',await fight(p1.id,1000));
 out('    награда:',await call('activity','creceivespringbossreward',{bossId:p1.id}),'| ещё раз:',await call('activity','creceivespringbossreward',{bossId:p1.id}));
 // все части открыты (через 11 дней) -> Nian после трёх Spook
 shift=11*DAY;
 for(const p of SF.Parts.slice(1,3))while(!SF.Defeated(p)){st().fortune=3;await fight(p.id,SF.MaxHp(p));}
 await call('activity','cspringbossstate',{});out('--- 12-й день, три Spook повержены: части',parts(),'| Nian:',(st().fortune=3,await fight(SF.Parts[3].id,50000)));
 // конверты
 out('--- конверт за вход:',await call('activity','cgetspringredpacket',{redPacketType:0}),'| ещё раз:',await call('activity','cgetspringredpacket',{redPacketType:0}),'| за активность:',await call('activity','cgetspringredpacket',{redPacketType:1}));
 // рейтинг
 await call('ranking','csimplerank',{rankType:10,rankId:1});out('--- рейтинг: я',last.ssimplerank.playerRanking.rank,'место,',String(last.ssimplerank.playerRanking.score),'очков');
 // магазин 34
 await call('shop','cgetshopinfo',{shopId:34});out('--- магазин 34:',last.sgetshopinfo.rmtGoods.map((g:any)=>g.goodId+' $'+g.price/100+' x'+g.goodRemain).join(', '));
 const d0=cnt(35001);out('    Best Deal:',await call('charge','cbuydiamond',{goodId:34200}),'| алмазов +',cnt(35001)-d0,'| ещё раз: result',(await call('charge','cbuydiamond',{goodId:34200}),last.sbuydiamondgood.result));
 const has=(id:number)=>cnt(id);const k0=has(40108);
 out('    Doll Pack без выбора: result',(await call('charge','cbuyoptionalitem',{goodId:34100,option:[0]}),last.sbuydiamondgood.result),'| с куклой 40108:',await call('charge','cbuyoptionalitem',{goodId:34100,option:[40108]}),'result',last.sbuydiamondgood.result,'| куклы 40108 +',has(40108)-k0);
 // итог
 st().score=SF.RANK_REWARD+1;await q('data/common/Item/AddItem').default(s,[[SF.DUMPLING,4]],true);
 shift=16*DAY;
 const e0=cnt(SF.ELIXIR);sent=[];SF.OnLogin(s);
 out('--- после события: пакеты',sent.join(' '),'| аватар 102',q('data/common/User/Heads').HasAvatar(s.userData,102),'| пельменей',cnt(SF.DUMPLING),'| писем Budding',q('data/common/Mail/Mail').MailBox(s.userData).filter((m:any)=>m.title==='Budding Fortune').map((m:any)=>JSON.stringify(m.items)).join(' '));
 sent=[];SF.OnLogin(s);out('    повторный вход: пакетов',sent.length);
 shift=0;E.GetEvents().events[63]={enabled:false,start:0,end:0};
});
