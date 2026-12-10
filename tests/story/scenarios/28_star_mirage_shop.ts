// Phantom Mirror of Stars, повтор (баннер 157): «Event Shop» — магазин наборов 56 (Activity/StarMiragePacks.ts):
// бесплатный Starry Box раз в день, Starry Cake раз в день, Nannar Figurine раз за событие.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),P=q('data/common/Activity/StarMiragePacks'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['shop/sgetshopinfo','shop/sbuyshopgood','shop/sbuydiamondgood'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 s.userData.PlayerInfo.UserInfo.starMirage=undefined;
 E.GetEvents().events[157]={enabled:false,start:0,end:0};
 P.SendShop(s);out('--- выключено: товаров',last.sgetshopinfo.goods.length,last.sgetshopinfo.rmtGoods.length);
 const now=Math.floor(realNow()/1000);E.GetEvents().events[157]={enabled:true,start:now-60,end:now+21*86400};
 P.SendShop(s);const sh=last.sgetshopinfo;
 out('--- магазин 56: бесплатный',sh.goods.map((g:any)=>`${g.goodId}: ${g.itemId}x${g.itemSum}`).join(''),'| платные',sh.rmtGoods.map((g:any)=>`${g.goodId} $${g.price/100} подарок ${g.giftId} название ${g.goodName} картинка ${g.pictureId} [${g.itemId.map((x:any,i:number)=>x+'x'+g.itemSum[i])}]`).join('; '));
 const free=sh.goods[0].goodId,r0=cnt(70001);await P.BuyFree(s,[[free,1]]);out('    Starry Box:',last.sbuyshopgood.result,'| руны +',cnt(70001)-r0,'| ещё раз:',(await P.BuyFree(s,[[free,1]]),last.sbuyshopgood.result));
 const d0=cnt(35001);await P.BuyPack(s,56100);out('    Starry Cake:',last.sbuydiamondgood.result,'| алмазов +',cnt(35001)-d0,'| ещё раз:',(await P.BuyPack(s,56100),last.sbuydiamondgood.result));
 const c0=cnt(30077);await P.BuyPack(s,56200);out('    Nannar Figurine:',last.sbuydiamondgood.result,'| Large Soul Cryolite +',cnt(30077)-c0,'| ещё раз:',(await P.BuyPack(s,56200),last.sbuydiamondgood.result));
 shift=86400000;P.SendShop(s);const s2=last.sgetshopinfo;out('--- на следующий день: бесплатный',s2.goods[0].goodId,'осталось',s2.goods[0].goodRemain,'| Cake подарок',s2.rmtGoods[0].giftId,'осталось',s2.rmtGoods[0].goodRemain,'| Figurine осталось',s2.rmtGoods[1].goodRemain);
 shift=7*86400000;P.SendShop(s);out('    8-й день: бесплатный',last.sgetshopinfo.goods[0].goodId);
 shift=14*86400000;P.SendShop(s);out('--- 15-й день (наборы кончились): товаров',last.sgetshopinfo.goods.length,last.sgetshopinfo.rmtGoods.length);
 shift=0;
});
