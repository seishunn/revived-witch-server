// Окно Gift и магазин времён Isle Adventure: Relaxing Holiday (7002, с баннером 21), 30-Day Login (Activity/MonthSign.ts),
// Limited-time Fund (Activity/LimitedFund.ts), «Hot Deals»: Monthly Card и Daily Pack (Shop/HotDeals.ts),
// вкладка «Trials»: Doll Equipment (16, сундук снаряжения — Shop/EquipChest.ts) и Unique Equipment (25).
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),SI=q('data/common/Activity/SignIn'),MS=q('data/common/Activity/MonthSign'),LF=q('data/common/Activity/LimitedFund');
const HD=q('data/common/Shop/HotDeals'),EC=q('data/common/Shop/EquipChest'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/ssignactivity','activity/sreceiveaward','login/smonthsigninfo','activity/srefreshinvestactinfo','shop/smonthcardstate','shop/smonthcarddailyreward','shop/sgetshophomepage','shop/sbuydiamondgood','shop/sopendiamondshop','shop/sgetshopinfo','shop/sgetequipchestinfo','shop/sbuyequipchest','shop/sbuyshopgood','item/sreceiveitems'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const give=async(items:[number,number][])=>{await q('data/common/Item/AddItem').default(s,items,true)};
const big=(v:any)=>JSON.stringify(v,(k,x)=>typeof x==='bigint'?Number(x):x);
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
const nextDay=()=>{shift+=86400000};
run(async()=>{
 await start(13002);
 Math.random=()=>0.5;
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 const sendSign=()=>{sent=[];SI.Send(s);return sent.filter(x=>x==='ssignactivity').length};
 // Relaxing Holiday
 E.GetEvents().events[21]={enabled:false,start:0,end:0};
 out('--- Relaxing Holiday без Isle Adventure: подарков',sendSign(),'| в списке',SI.ActiveActs().join(','));
 E.GetEvents().events[21]={enabled:true,start:0,end:0};
 SI.CheckIn(s.userData);SI.Send(s,7002);const rh=last.ssignactivity;
 out('    с Isle Adventure: подарков',sendSign(),'| 7002: день',rh.totalSignNum,'награды',rh.awards.map((a:any)=>a.itemId+'x'+a.itemNum).join(' '));
 await SI.Receive(s,7002);out('    получить: дни',last.sreceiveaward.index.join(','),'| предметы',last.sreceiveaward.itemInfo.map((i:any)=>i.id+'x'+i.number).join(' '));
 for(let d=0;d<6;d++){nextDay();SI.CheckIn(s.userData)}
 await SI.Receive(s,7002);out('    через 6 дней: дни',last.sreceiveaward.index.join(','),'| наряд из предмета 90011:',(()=>{const K=q('data/common/Role/Skins');const id=K.SkinByItem.get(90011);return id+' '+K.HasSkin(s.userData,id)})());
 shift=0;
 // 30-Day Login
 delete s.userData.PlayerInfo.UserInfo.monthSign;
 MS.CheckIn(s.userData);MS.Send(s);out('--- 30-Day Login: дней',last.smonthsigninfo.signTotalNum,'| получено',big(last.smonthsigninfo.receives));
 await MS.Receive(s,1);out('    награда 1 (31038x2):',big(last.smonthsigninfo.receives),'| окно',last.sreceiveitems?.itemList?.map((i:any)=>i.id+'x'+i.number).join(' '));
 out('    награда 3 (7 дней) сейчас:',await MS.Receive(s,3));
 MS.CheckIn(s.userData);out('    второй вход в тот же день: дней',MS.State(s.userData).days);
 s.userData.PlayerInfo.UserInfo.monthSign.received=[1];
 await give([[35001,1000]]);const d0=cnt(35001);
 out('    докупить 6 дней:',await MS.BuyDays(s,6)||'ok','| алмазов −',d0-cnt(35001),'| дней',last.smonthsigninfo.signTotalNum,'| докупить 30:',await MS.BuyDays(s,30));
 const roles0=s.userData.PlayerInfo.Roles.length;await MS.Receive(s,2);await MS.Receive(s,3);
 out('    награды 2 и 3: получено',big(last.smonthsigninfo.receives),'| кукол +',s.userData.PlayerInfo.Roles.length-roles0);
 // Limited-time Fund
 delete s.userData.PlayerInfo.UserInfo.limitedFund;
 LF.Send(s);let f=last.srefreshinvestactinfo;out('--- Fund: close',f.close,'| планы',f.channel.join(','),'| куплен',f.currentChannel,'| срок > 0',f.actLeftTime>0n);
 out('    забрать без плана:',await LF.Fetch(s));
 const d1=cnt(35001);out('    купить план 2 (128):',await LF.Buy(s,2)||'ok','| алмазов −',d1-cnt(35001),'| осталось раз',last.srefreshinvestactinfo.leftTimes,'| второй план:',await LF.Buy(s,1));
 const d2=cnt(35001);await LF.Fetch(s);f=last.srefreshinvestactinfo;out('    забрать: +',cnt(35001)-d2,'| осталось',f.leftTimes,'| сегодня',f.todayFetched,'| ещё раз:',await LF.Fetch(s));
 for(let d=0;d<12;d++){nextDay();await LF.Fetch(s)}
 nextDay();const d3=cnt(35001);await LF.Fetch(s);f=last.srefreshinvestactinfo;out('    последний (14-й) день: +',cnt(35001)-d3,'(5 + цена плана) | осталось',f.leftTimes,'| close',f.close);
 shift=0;E.GetEvents().events[21]={enabled:false,start:0,end:0};LF.Send(s);out('    после события и всех выплат: close',last.srefreshinvestactinfo.close,'| купить:',await LF.Buy(s,1));
 E.GetEvents().events[21]={enabled:true,start:0,end:0};
 // Monthly Card и Daily Pack
 delete s.userData.PlayerInfo.UserInfo.monthCard;delete s.userData.PlayerInfo.UserInfo.hotDeals;
 HD.SendCardState(s);out('--- Monthly Card до покупки:',big(last.smonthcardstate));
 q('data/common/Shop/PaidShop').SendShop(s,4);const card=last.sopendiamondshop.goods[0];out('    в магазине алмазов первой:',card.goodId,'тип',card.goodType,'картинка',card.pictureId,'алмазов',card.diamondSum);
 const d4=cnt(35001),g0=cnt(35008);sent=[];await q('data/common/Shop/PaidShop').BuyDiamond(s,HD.CARD_GOOD);
 out('    купить: ответ',last.sbuydiamondgood.result,'| алмазов +',cnt(35001)-d4,'| 35008 +',cnt(35008)-g0,'| пакеты',sent.filter(x=>/month|diamond/.test(x)).join(' '),'| карта на дней',Math.round(Number(last.smonthcardstate.remainTime)/86400000),'тип',last.smonthcardstate.monthCardType);
 sent=[];await HD.OnLogin(s);out('    второй вход в тот же день: награда',sent.includes('smonthcarddailyreward'));
 nextDay();sent=[];await HD.OnLogin(s);out('    на следующий день: награда',big(last.smonthcarddailyreward.dailyReward));shift=0;
 for(let i=0;i<5;i++)await HD.BuyCard(s);out('    купить ещё 5 раз: последний ответ',last.sbuydiamondgood.result,'| дней',Math.round(Number(last.smonthcardstate.remainTime)/86400000));
 HD.SendHome(s);const home=last.sgetshophomepage;out('--- Hot Deals: карта',home.monthCardInfo[0].goodId,'| Daily Pack',home.dailyGitfInfo.map((g:any)=>`${g.goodId}: ${g.discountPrice}/${g.price} скидка ${g.discount} [${g.itemId.map((x:any,i:number)=>x+'x'+g.itemSum[i])}] осталось ${g.goodRemain}`).join('; '));
 const d5=cnt(35001);await HD.BuyDaily(s,102);out('    за 6 алмазов:',last.sbuydiamondgood.result,'shopId',last.sbuydiamondgood.shopId,'| алмазов −',d5-cnt(35001),'| осталось',last.sbuydiamondgood.refresh.goodRemain,'| ещё раз:',(await HD.BuyDaily(s,102),last.sbuydiamondgood.result));
 await HD.BuyDaily(s,101);out('    бесплатный:',last.sbuydiamondgood.result,'| на следующий день:',(nextDay(),await HD.BuyDaily(s,101),last.sbuydiamondgood.result));shift=0;
 // Trials
 const goods=(id:number)=>SC.GetShopGoods(id,s.userData);
 const g16=goods(16);out('--- Doll Equipment (16):',g16.map((g:any)=>`${g.goodId}:${g.itemId}x${g.itemSum} ${g.price}/${g.goodRemain}${g.endTime>0n?' срок':''}`).join(' '));
 const g25=goods(25);out('--- Unique Equipment (25): товаров',g25.length,'|',g25.slice(-4).map((g:any)=>`${g.goodId}:${g.itemId}x${g.itemSum} ${g.price}/${g.goodRemain}`).join(' '));
 EC.SendInfo(s,1001);out('    сундук:',big(last.sgetequipchestinfo).replace(/"ddlTime":\d+/,'"ddlTime":…'));
 await give([[35021,2500]]);const st0=cnt(35021);await EC.Buy(s,1001);const eq=last.sbuyequipchest;
 out('    купить сундук:',eq.result,'| осталось',eq.remain,'| камней −',st0-cnt(35021),'| снаряжение',eq.equipments.length,'шт., тип',eq.equipments[0]?.itemtype);
 const buy=async(shop:number,good:number)=>{await q('server/packet/shop/shop_cbuyshopgood').default(s,q('data/def/shop/cbuyshopgood').default.Marshal({shopId:shop,goods:[[good,1]]}));return last.sbuyshopgood.result};
 out('    Hammer of the Wild:',await buy(16,2001),'| второй раз:',await buy(16,2001));
 await give([[35026,5000]]);const c0=cnt(35026);
 const has=(id:number)=>cnt(id);
 out('    Unique: Sweet Dreams (95008):',await buy(25,2501),'| ядер −',c0-cnt(35026),'| в сумке',has(95008),'| второй раз:',await buy(25,2501));
 const ex=goods(25).filter((g:any)=>g.goodId>=2701);out('    обмен виден для:',ex.map((g:any)=>g.moneyType).join(','));
 if(ex.length){const c1=cnt(35026);out('    обменять:',await buy(25,ex[0].goodId),'| ядер +',cnt(35026)-c1,'| в сумке',has(ex[0].moneyType))}
 const exchange=(payout:number)=>q('server/packet/shop/shop_cdiamondexchange').default(s,
  q('data/def/shop/cdiamondexchange').default.Marshal({costItem:35001,costItemSum:2,exchangeCurrencyType:35018,exchangeCurrencySum:payout}));
 await give([[35001,2]]);
 const diamondBefore=cnt(35001), currencyBefore=cnt(35018);
 await exchange(201);
 if(cnt(35001)!==diamondBefore||cnt(35018)!==currencyBefore)throw new Error('Обмен принял сумму по неверному курсу');
 await exchange(200);
 if(cnt(35001)!==diamondBefore-2||cnt(35018)!==currencyBefore+200)throw new Error('Обмен не обновил оба баланса');

 spy('shop/scheckshopredpoint');
 const checkRedPoint=(goodId:number)=>{
  q('server/packet/shop/shop_ccheckshopredpoint').default(s,q('data/def/shop/ccheckshopredpoint').default.Marshal({shoptype:5,goodId}));
  return last.scheckshopredpoint.canDo;
 };
 if(checkRedPoint(501)!==1||checkRedPoint(0)!==0)throw new Error('Красная точка не учитывает наличие товара');
 await give([[35001,30]]);
 if(await buy(5,501)!==1||checkRedPoint(501)!==0)throw new Error('Красная точка не учитывает исчерпанный лимит');

 spy('shop/sopenshop');
 spy('shop/sopenresetshoppanel');
 const shopRequest=async(name:string,data:object)=>q('server/packet/shop/shop_'+name).default(s,q('data/def/shop/'+name).default.Marshal(data));
 sent=[];
 await shopRequest('copenshop',{});
 if(!sent.includes('sopenshop')||!sent.includes('sgetshophomepage')||sent.indexOf('sgetshophomepage')<=sent.indexOf('sopenshop')||last.sgetshophomepage.dailyGitfInfo.length!==2)throw new Error('Hot Deals не загрузил обе карточки Daily Pack при открытии магазина');
 if(!last.sopenshop.shopInfo.some((entry:any)=>entry.shopId===9&&entry.moneyType==='35009'))throw new Error('Вкладка Friendship Point отсутствует');
 await shopRequest('copenresetshoppanel',{shopType:9});
 if(last.sopenresetshoppanel.leftChance!==1)throw new Error('Обновление не доступно при первом входе');
 await shopRequest('cgetshopinfo',{shopId:9});
 const first=last.sgetshopinfo.goods[0];
 await give([[35009,500]]);
 const balance=cnt(35009), reward=cnt(first.itemId);
 if(await buy(9,first.goodId)!==1||cnt(35009)!==balance-first.price||cnt(first.itemId)!==reward+first.itemSum)throw new Error('Покупка за очки дружбы не прошла');
 if(await buy(9,first.goodId)!==0)throw new Error('Лимит товара в магазине дружбы не применяется');
 const beforeRefresh=cnt(35009);
 await shopRequest('crefreshfriendshop',{shopType:9});
 if(cnt(35009)!==beforeRefresh-100||last.sopenresetshoppanel.leftChance!==0||last.sgetshopinfo.goods.some((good:any)=>good.goodId===first.goodId))throw new Error('Платное обновление магазина дружбы не сработало');
 if(await buy(9,first.goodId)!==0)throw new Error('Старый товар остаётся доступен после обновления');
 await shopRequest('crefreshfriendshop',{shopType:9});
 if(cnt(35009)!==beforeRefresh-100)throw new Error('Повторное обновление списало очки дружбы');
 nextDay();
 await shopRequest('copenresetshoppanel',{shopType:9});
 if(last.sopenresetshoppanel.leftChance!==1)throw new Error('На следующий день попытка обновления не вернулась');

 for(const p of ['good/sshoppoints','good/saddshoppoints','good/sreceiveshoppointreward'])spy(p);
 const points=q('data/common/Shop/ShopPoints');
 const paid=q('data/common/Shop/PaidShop');
 const claim=async(id:number)=>q('server/packet/good/good_creceiveshoppointreward').default(s,
  q('data/def/good/creceiveshoppointreward').default.Marshal({id}));
 delete s.userData.PlayerInfo.UserInfo.shopPoints;
 delete s.shopPointsSent;
 const stones=cnt(30076);
 await claim(1);
 if(cnt(30076)!==stones)throw new Error('Награда доступна до достижения порога');
 await paid.BuyDiamond(s,402);
 if(last.sshoppoints.totalScore!==0||last.saddshoppoints.addScore!==499)throw new Error('Пополнение не начислило накопительные баллы');
 await claim(1);
 if(cnt(30076)!==stones+2||last.sreceiveshoppointreward.id!==1)throw new Error('Первая накопительная награда не выдана');
 await claim(1);
 if(cnt(30076)!==stones+2)throw new Error('Накопительная награда выдана повторно');
 points.Send({userData:s.userData,send:s.send});
 const saved=last.sshoppoints;
 if(saved.totalScore!==499||saved.level!==1||saved.score!==199||!saved.reward.includes(1))throw new Error('Состояние накопительных наград потерялось после повторного входа');
 sent=[];
 await shopRequest('cgetshopinfo',{shopId:4});
 if(!sent.includes('sshoppoints')||sent.indexOf('sshoppoints')>=sent.indexOf('sopendiamondshop'))throw new Error('Top Up отрисован до синхронизации накопительных баллов');
});
