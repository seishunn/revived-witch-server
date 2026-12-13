// Баннеры призыва из списка событий (Gacha/SummonBanners.ts): включённый баннер добавляет свой пул на экран призыва,
// выключенный — убирает; Element Summon — SSR/UR только своей стихии (кроме Anemone, кукла 12).
import {H,run} from '../harness';
import assert from 'node:assert/strict';
const {q,CmdID,s,out,start,I}=H;
const E=q('data/common/Activity/Events'),G=q('data/common/Gacha/GachaConfig'),SB=q('data/common/Gacha/SummonBanners');
const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['card/sdrawcard'])spy(p);
const SR=q('server/import/card/srefreshcardui');
run(async()=>{
 await start(13002);
 let seed=7;Math.random=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
 s.send=()=>{};
 const saved=JSON.parse(JSON.stringify(G.Gacha.poolIds));G.Gacha.poolIds.splice(0,G.Gacha.poolIds.length,110000);
 for(const b of Object.keys(SB.BANNER_POOLS))E.GetEvents().events[b]={enabled:false,start:0,end:0};
 out('--- баннеров призыва:',Object.keys(SB.BANNER_POOLS).length,'| пулов без повторов:',new Set(Object.values(SB.BANNER_POOLS)).size,'| все пулы есть в клиенте:',Object.values(SB.BANNER_POOLS).every((p:any)=>G.AllPools().some((x:any)=>x.id===p)));
 out('    без баннеров: пулы',G.ActivePools().join(','));
 E.GetEvents().events[80051]={enabled:true,start:0,end:0};E.GetEvents().events[80053]={enabled:true,start:0,end:0};
 const t0=Math.floor(Date.now()/1000);E.GetEvents().events[80046]={enabled:true,start:t0+86400,end:t0+2*86400};
 out('--- включены 80051 (Ninsar), 80053 (Element: Mercury), 80046 — с завтрашнего дня: пулы',G.ActivePools().join(','),'| UP 400052:',G.UpRole(400052));
 // стихийный пул
 const R:any[]=Object.values(q('data/excel/role/roleconfig.json').Data);const el=new Map(R.map((r:any)=>[r.id,r.element]));
 const pr=G.PoolRoles(400054);
 out('    400054: стихия',G.PoolElement(400054),'| UR',pr.ur.length,'из',G.RolesByRarity.ur.length,'SSR',pr.ssr.length,'из',G.RolesByRarity.ssr.length,'| все UR/SSR Mercury:',[...pr.ur,...pr.ssr].every((id:number)=>el.get(id)===1),'| Anemone нет:',!pr.ur.includes(12),'| SR/R все:',pr.sr.length===G.RolesByRarity.sr.length&&pr.r.length===G.RolesByRarity.r.length);
 out('    стихии остальных элементных пулов:',[100112,100113,100114,400046,400050].map((p:number)=>p+':'+G.PoolElement(p)).join(' '),'| обычный 400052:',G.PoolElement(400052));
 // окно шансов
 let pools:any=null;const SRU=q('data/def/card/srefreshcardui').default,m=SRU.Marshal.bind(SRU);SRU.Marshal=(v:any)=>{pools=v;return m(v)};
 await SR.default(s);
 const det=(id:number)=>{const p=(pools.cardPools||pools.pools||[]).find((x:any)=>x[0]===id);return p?p[1].drawCardDetails.ur.ids.length+'/'+p[1].drawCardDetails.ssr.ids.length:'нет'};
 out('    окно шансов UR/SSR: 400054',det(400054),'| 400052',det(400052));
 // призыв в стихийном пуле
 const add=q('data/common/Item/AddItem').default;
 await add(s,[[G.Gacha.money,G.Gacha.priceTen*5]],true);
 const D=q('server/packet/card/card_cdrawcard').default,C=q('data/def/card/cdrawcard').default;
 const got:number[]=[];for(let i=0;i<5;i++){await D(s,C.Marshal({poolId:400054,drawType:2,costType:1}));got.push(...last.sdrawcard.cards.map((c:any)=>c.cardId));}
 const hi=got.filter((id:number)=>(G.RarityOfRole.get(id)||0)>=3);
 out('--- 50 призывов в 400054: SSR/UR',hi.length,'| все Mercury:',hi.every((id:number)=>el.get(id)===1));
 E.GetEvents().events[80051]={enabled:false,start:0,end:0};
 out('--- 80051 выключен: пулы',G.ActivePools().join(','));
 const before=last.sdrawcard;await D(s,C.Marshal({poolId:400052,drawType:1,costType:1}));out('    призыв в 400052: отказ',last.sdrawcard===before);

 const costs=G.DollSummonCosts();
 const poolInfo=(id:number)=>pools.pools.find(([poolId]:[number,unknown])=>poolId===id)[1];
 for(const id of [110000,400054]){
    const pool=poolInfo(id);
    for(const [field,value] of Object.entries(costs)) assert.equal(pool[field],value);
 }
 const balance=(itemId:number)=>I.GetItemCount(s.userData,itemId);
 const spend=q('data/common/Item/UseItem').default;
 const request=(drawType:number,costType:number)=>D(s,C.Marshal({poolId:110000,drawType,costType}));
 for(const itemId of [costs.itemid,costs.itemidTen]){
    const available=balance(itemId);
    if(available) await spend(s,itemId,available);
 }
 await add(s,[[costs.itemid,1],[costs.itemidTen,1],[costs.moneyId,costs.moneyNum+costs.moneyNumTen]],true);
 const soul=balance(costs.moneyId), diamonds=balance(35001);
 await request(1,2);
 assert.equal(last.sdrawcard.cards.length,1);
 assert.equal(balance(costs.itemid),0);
 assert.equal(balance(costs.itemidTen),1);
 await request(2,2);
 assert.equal(last.sdrawcard.cards.length,10);
 assert.equal(balance(costs.itemidTen),0);
 assert.equal(balance(costs.moneyId),soul);
 const paidResult=last.sdrawcard;
 const sent:number[]=[];
 s.send=(id:number)=>sent.push(id);
 await request(1,2);
 assert.equal(last.sdrawcard,paidResult);
 assert.equal(balance(costs.moneyId),soul);
 assert.ok(sent.includes(CmdID.notify.scancelloading));
 await request(1,1);
 assert.equal(last.sdrawcard.cards.length,1);
 assert.equal(balance(costs.moneyId),soul-costs.moneyNum);
 await request(2,1);
 assert.equal(last.sdrawcard.cards.length,10);
 assert.equal(balance(costs.moneyId),soul-costs.moneyNum-costs.moneyNumTen);
 if (costs.moneyId !== 35001) assert.equal(balance(35001),diamonds);
 const lastDraw=last.sdrawcard;
 await request(4,1);
 await request(1,999);
 assert.equal(last.sdrawcard,lastDraw);
 assert.equal(balance(costs.moneyId),soul-costs.moneyNum-costs.moneyNumTen);
 out('    один криолит за 1, большой за 10 или оплата валютой: цены совпадают с витриной, лишнего списания нет.');

 const limitedPool=400054;
 const discount=G.DollSummonDiscount(s.userData,limitedPool);
 assert.deepEqual(discount,{itemId:costs.moneyId,price:Math.ceil(costs.moneyNumTen/2)});
 assert.equal(poolInfo(110000).display,0);
 assert.equal(poolInfo(limitedPool).display,1);
 assert.equal(poolInfo(limitedPool).chargeItemNumTen,discount.price);
 assert.equal(poolInfo(limitedPool).chargeItemIdTen,discount.itemId);
 const discounted=(costType:number)=>D(s,C.Marshal({poolId:limitedPool,drawType:4,costType}));
 const remaining=balance(discount.itemId);
 if(remaining) await spend(s,discount.itemId,remaining);
 await discounted(1);
 assert.equal(last.sdrawcard,lastDraw);
 assert.ok(G.DollSummonDiscount(s.userData,limitedPool));
 await add(s,[[discount.itemId,discount.price*2],[costs.itemidTen,1]],true);
 await discounted(2);
 assert.equal(last.sdrawcard,lastDraw);
 assert.equal(balance(costs.itemidTen),1);
 assert.equal(balance(discount.itemId),discount.price*2);
 await discounted(1);
 assert.equal(last.sdrawcard.cards.length,10);
 assert.equal(balance(discount.itemId),discount.price);
 assert.equal(balance(costs.itemidTen),1);
 assert.equal(poolInfo(limitedPool).display,0);
 assert.equal(G.DollSummonDiscount(structuredClone(s.userData),limitedPool),null);
 assert.ok(G.DollSummonDiscount(s.userData,400052));
 const discountedResult=last.sdrawcard;
 await discounted(1);
 assert.equal(last.sdrawcard,discountedResult);
 assert.equal(balance(discount.itemId),discount.price);
 out('    скидка видна только на подходящем баннере и списывает половину цены один раз за десять призывов.');

 const addedDolls = [12, 82, 85, 98, 101, 104, 117, 124];
 const soulPool = G.PoolRoles(110000).ur;
 assert(addedDolls.every(id => poolInfo(110000).drawCardDetails.ur.ids.includes(G.RoleItemId(id))));
 s.userData.PlayerInfo.Roles = s.userData.PlayerInfo.Roles.filter((role: any) => !addedDolls.includes(role.id));
 await add(s, [[costs.moneyId, costs.moneyNum * addedDolls.length]], true);
 for (const id of addedDolls) {
    G.Counters(s.userData, 110000).ur = G.Gacha.pity - 1;
    Math.random = () => (soulPool.indexOf(id) + 0.5) / soulPool.length;
    await request(1, 1);
    assert.equal(last.sdrawcard.cards[0].cardId, id);
    assert.equal(last.sdrawcard.cards[0].item.id, G.RoleItemId(id));
    assert.equal(last.sdrawcard.cards[0].isNew, 1);
    assert(s.userData.PlayerInfo.Roles.some((role: any) => role.id === id));
 }
 out('    Soul Summon показывает и выдаёт все восемь добавленных UR-кукол.');

 for(const b of [80053,80046])E.GetEvents().events[b]={enabled:false,start:0,end:0};
 G.Gacha.poolIds.splice(0,G.Gacha.poolIds.length,...saved);
});
