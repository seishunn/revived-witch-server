// Событие Secret Stroll (баннер 104, движок dragonboatfestival — Activity/SecretStroll.ts + SecretStrollPacks.ts):
// sdragonboatfestivalinfo / копилки раундов 3 -> 4 -> 5 -> бесконечная 8, монеты из ресурсных миссий, желания,
// «Redeem for Mana» после желаний, «Secret Shop» (магазин 42), монеты маной после конца.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),SS=q('data/common/Activity/SecretStroll'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/sdragonboatfestivalinfo','activity/sdragonboatfestivalwish','item/sexchangeitems','battle/sresourcepanel','shop/sgetshopinfo','shop/sbuyshopgood','shop/sbuydiamondgood'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
const DAY=86400000;
const call=async(mod:string,n:string,v:any)=>{sent=[];await q(`server/packet/${mod}/${mod}_${n}`).default(s,q(`data/def/${mod}/${n}`).default.Marshal(v));return sent.join(' ')};
const wish=(num:number,type=1)=>call('activity','cactivityexchange',{activityId:35001,exchangeNum:num,exchangeType:type});
const info=()=>{const i=last.sdragonboatfestivalinfo;return `act ${i.actOpen} wish ${i.wishOpen} shop ${i.shopOpen} red [${i.redpoint}] | дней до конца ~${Math.round(Number(i.leftTime)/DAY)}, желаний ~${Math.round(Number(i.wishTime)/DAY)}`};
const pools=()=>{const w=last.sdragonboatfestivalwish;return `текущая ${w.currPoolId}; `+w.dragonBoatItemPool.map((p:any)=>p.poolId+':'+p.itemNum.filter((n:number)=>n>0).length+'/'+p.itemNum.length).join(' ')};
run(async()=>{
 await start(13002);
 E.GetEvents().events[56]={enabled:false,start:0,end:0}; // Happy Birthday тоже кладёт конфеты в добычу этапов — не мешаем
 let seed=1;Math.random=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.secretStroll;
 out('--- копилки:',SS.Pools.map((p:any)=>p.id+'→'+(p.endless?'∞':p.next)).join(', '),'| первая',SS.FIRST,'| цена',SS.COST);
 E.GetEvents().events[104]={enabled:false,start:0,end:0};
 sent=[];SS.OnLogin(s);out('--- выключено: пакетов',sent.length,'| монет за бой',JSON.stringify(SS.BattleDrops(10101)));
 const t0=Math.floor(realNow()/1000)-3600;
 E.GetEvents().events[104]={enabled:true,start:t0,end:t0+21*86400};
 sent=[];SS.OnLogin(s);out('--- включено:',sent.join(' '),'|',info());
 out('    копилки:',await call('activity','cdragonboatfestivalwish',{}),'|',pools());
 await q('server/import/battle/sresourcepanel').default(s);
 out('    sresourcepanel: activityItems этапа',last.sresourcepanel.words[0][1].zones[0][1].passes[0][1].activityItems.map((i:any)=>i.id).join(','),'| монет за 10101',JSON.stringify(SS.BattleDrops(10101)));
 await q('data/common/Item/AddItem').default(s,[[SS.COIN,30*25]],true);
 out('--- желание ×1:',await wish(1),'| монет',cnt(SS.COIN),'|',pools());
 out('    желание ×19 (раунд 1 до конца):',(await wish(19),pools()),'| монет',cnt(SS.COIN));
 out('    желание ×5:',(await wish(5),pools()),'| получено',last.sexchangeitems.itemList.length,'видов');
 out('    без монет:',await wish(1),'| в ману во время желаний:',await wish(0,2));
 // раунды 2 и 3 -> бесконечная
 await q('data/common/Item/AddItem').default(s,[[SS.COIN,30*60]],true);
 await wish(35);out('--- ещё ×35:',pools());
 await wish(25);out('    ×25 (бесконечная пустеет и наполняется):',pools());
 // магазин
 sent=[];await call('shop','cgetshopinfo',{shopId:42});const g=last.sgetshopinfo;
 out('--- магазин 42:',g.goods.map((x:any)=>'free '+x.goodId+' x'+x.goodRemain).join(),'|',g.rmtGoods.map((x:any)=>x.goodId+' gift '+x.giftId+' $'+x.price/100+' x'+x.goodRemain).join(', '));
 const c0=cnt(SS.COIN);out('    бесплатный:',await call('shop','cbuyshopgood',{shopId:42,goods:[[g.goods[0].goodId,1]]}),'| монет +',cnt(SS.COIN)-c0,'|',info());
 out('    ещё раз: result',(await call('shop','cbuyshopgood',{shopId:42,goods:[[g.goods[0].goodId,1]]}),last.sbuyshopgood.result));
 const d0=cnt(35001);out('    десерт:',await call('charge','cbuydiamond',{goodId:42100}),'| алмазов +',cnt(35001)-d0,'| ещё раз: result',(await call('charge','cbuydiamond',{goodId:42100}),last.sbuydiamondgood.result));
 out('    Secret Stroll Pack:',(await call('charge','cbuydiamond',{goodId:42200}),last.sbuydiamondgood.result),'| наряд 903511',q('data/common/Role/Skins').HasSkin(s.userData,903511));
 shift=1*DAY;sent=[];SS.OnLogin(s);await call('shop','cgetshopinfo',{shopId:42});
 out('--- день 2: red [',last.sdragonboatfestivalinfo.redpoint+'] | free',last.sgetshopinfo.goods[0].goodId,'| десерт gift',last.sgetshopinfo.rmtGoods[0].giftId,'x'+last.sgetshopinfo.rmtGoods[0].goodRemain,'| Stroll x'+last.sgetshopinfo.rmtGoods[1].goodRemain);
 // расчёт
 shift=15*DAY;await q('data/common/Item/AddItem').default(s,[[SS.COIN,7]],true);
 sent=[];SS.OnLogin(s);out('--- 15-й день:',info(),'| монет за бой',JSON.stringify(SS.BattleDrops(10101)),'| желание:',await wish(1));
 const m0=cnt(35002),k=cnt(SS.COIN);out('    в ману',k,'монет:',await wish(0,2),'| маны +',cnt(35002)-m0,'| монет',cnt(SS.COIN));
 // конец
 await q('data/common/Item/AddItem').default(s,[[SS.COIN,3]],true);
 shift=22*DAY;sent=[];SS.OnLogin(s);
 out('--- после конца:',sent.join(' '),'| монет',cnt(SS.COIN),'| письмо',q('data/common/Mail/Mail').MailBox(s.userData).filter((m:any)=>m.title==='Secret Stroll').map((m:any)=>JSON.stringify(m.items)).join(' '));
 shift=0;E.GetEvents().events[104]={enabled:false,start:0,end:0};
});
