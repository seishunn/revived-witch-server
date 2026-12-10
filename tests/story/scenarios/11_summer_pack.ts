// Summer Breeze, вкладка «Summer Pack» (магазин 41, Activity/SummerPacks.ts): бесплатный Cool Fortune Bag раз в день,
// Cicada Fortune Bag $0.99 раз в день, наряд Inn & Lou «Starlit Memory» раз за событие; только первые 7 дней события.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const cnt=(id:number)=>q('data/common/Shop/ShopConfig').GetItemCount(s.userData,id);
const E=q('data/common/Activity/Events');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
for(const d of ['sgetshopinfo','sbuydiamondgood','sbuyshopgood']){const D=q('data/def/shop/'+d).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[d]=v;return m(v)}}
const stub=(p:string,v:any)=>{q(p).default.Unmarshal=()=>v};
const pkt=async(file:string,def:string,v:any)=>{stub('data/def/'+def,v);await q('server/packet/'+file).default(s,Buffer.alloc(64))};
const pk=(t:string)=>{out('---',t);out('    пакеты:',sent.join(' ')||'—');sent=[]};
const shop=async(t:string)=>{await pkt('shop/shop_cgetshopinfo','shop/cgetshopinfo',{shopId:41});pk(t);const v=last.sgetshopinfo;
 for(const g of v.goods)out('    бесплатно: товар',g.goodId,'предмет',g.itemId,'x',g.itemSum,'| осталось',g.goodRemain,'| цена',g.discountPrice);
 for(const g of v.rmtGoods)out('    $'+(g.price/100).toFixed(2),'товар',g.goodId,'подарок',g.giftId,'название',g.goodName,'картинка',g.pictureId,'| осталось',g.goodRemain,'| внутри',g.itemId.map((id:number,i:number)=>id+'x'+g.itemSum[i]).join(' '))};
const buy=async(goodId:number)=>{await pkt('charge/charge_cbuydiamond','charge/cbuydiamond',{goodId});const r=last.sbuydiamondgood;return `result ${r.result} shop ${r.shopId} осталось ${r.refresh.goodRemain}`};
const DAY=86400000;
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{const n=names[c]||String(c);if(/shop|diamond|cancelloading|skin/.test(n))sent.push(n)};
 const now=Date.now;const startSec=Math.floor((now()-2*3600000)/1000);
 E.GetEvents().events[100]={enabled:false,start:startSec,end:0};
 await shop('событие выключено');
 E.GetEvents().events[100]={enabled:true,start:startSec,end:0};
 await shop('день события');
 const free=last.sgetshopinfo.goods[0].goodId;
 const r0=cnt(70001);await pkt('shop/shop_cbuyshopgood','shop/cbuyshopgood',{shopId:41,goods:[[free,1]]});pk('бесплатный Cool Fortune Bag');
 out('    result',last.sbuyshopgood.result,'| Basic Runestone +',cnt(70001)-r0,'| осталось',last.sbuyshopgood.refresh[0]?.goodRemain);
 await pkt('shop/shop_cbuyshopgood','shop/cbuyshopgood',{shopId:41,goods:[[free,1]]});out('    второй раз: result',last.sbuyshopgood.result);sent=[];
 const d0=cnt(35001),c0=cnt(35055);out('--- Cicada Fortune Bag:',await buy(41100),'| алмазы +',cnt(35001)-d0,'| Cicada +',cnt(35055)-c0);out('    второй раз:',await buy(41100));
 out('--- наряд Inn & Lou:',await buy(41200),'| наряд Starlit Memory (905511) есть:',q('data/common/Role/Skins').HasSkin(s.userData,905511));out('    второй раз:',await buy(41200));sent=[];
 (Date as any).now=()=>now()+DAY;await shop('следующий день: бесплатный и Cicada снова, наряд — нет');
 (Date as any).now=()=>now()+7*DAY;await shop('8-й день: Summer Pack закрыт');
 E.GetEvents().events[100]={enabled:true,start:0,end:0};await shop('событие без даты (как в панели по умолчанию): 8-й день — открыт, наряд без таймера');
 (Date as any).now=now;
});
