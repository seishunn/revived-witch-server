// Halloween Carnival, вкладка «Trick or Treat» (магазин 47, Activity/HalloweenPacks.ts): бесплатный леденец раз в день,
// Mischief Candy Pack $0.99 раз в день, наряд недели (Норн → Катерина), Doll Pack с куклой на выбор, отказы.
import {H,run} from '../harness';
const {q,CmdID,s,out,start,items}=H;
const dia=()=>q('data/common/Shop/ShopConfig').GetItemCount(s.userData,35001);
const E=q('data/common/Activity/Events'),HW=q('data/common/Activity/Halloween'),Skins=q('data/common/Role/Skins');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
for(const d of ['sgetshopinfo','sbuydiamondgood','sbuyshopgood']){const D=q('data/def/shop/'+d).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[d]=v;return m(v)}}
const stub=(p:string,v:any)=>{q(p).default.Unmarshal=()=>v};
const pkt=async(file:string,def:string,v:any)=>{stub('data/def/'+def,v);await q('server/packet/'+file).default(s,Buffer.alloc(64))};
const pk=(t:string)=>{out('---',t);out('    пакеты:',sent.join(' ')||'—');sent=[]};
const shop=async(t:string)=>{await pkt('shop/shop_cgetshopinfo','shop/cgetshopinfo',{shopId:47});pk(t);const v=last.sgetshopinfo;
 for(const g of v.goods)out('    бесплатно: товар',g.goodId,'предмет',g.itemId,'x',g.itemSum,'| осталось',g.goodRemain,'| цена',g.discountPrice);
 for(const g of v.rmtGoods)out('    $'+(g.price/100).toFixed(2),'товар',g.goodId,'подарок',g.giftId,'название',g.goodName,'| осталось',g.goodRemain,'| выбор',g.optionId,'| внутри',g.itemId.map((id:number,i:number)=>id+'x'+g.itemSum[i]).join(' '))};
const buy=async(goodId:number,option=0)=>{if(option)await pkt('charge/charge_cbuyoptionalitem','charge/cbuyoptionalitem',{goodId,option:[option]});else await pkt('charge/charge_cbuydiamond','charge/cbuydiamond',{goodId});
 const r=last.sbuydiamondgood;return `result ${r.result} shop ${r.shopId} осталось ${r.refresh.goodRemain}`};
run(async()=>{
 await start(13002);
 s.send=(c:any)=>{const n=names[c]||String(c);if(/shop|diamond|cancelloading|skin/.test(n))sent.push(n)};
 E.GetEvents().events[125]={enabled:false,start:0,end:0};
 await shop('событие выключено');
 E.GetEvents().events[125]={enabled:true,start:0,end:0};
 await shop('день 1');
 const c0=items(35071);
 await pkt('shop/shop_cbuyshopgood','shop/cbuyshopgood',{shopId:47,goods:[[374,1]]});pk('бесплатный леденец');out('    result',last.sbuyshopgood.result,'| конфеты',c0,'->',items(35071),'| осталось',last.sbuyshopgood.refresh[0]?.goodRemain);
 await pkt('shop/shop_cbuyshopgood','shop/cbuyshopgood',{shopId:47,goods:[[374,1]]});out('    второй раз: result',last.sbuyshopgood.result);sent=[];
 const d0=dia();
 out('--- Candy Pack:',await buy(47100),'| алмазы +',dia()-d0);pk('Candy Pack');
 out('    второй раз:',await buy(47100));sent=[];
 out('    Candy Pack другого дня (47101):',await buy(47101));sent=[];
 out('    пакет алмазов 401 по-прежнему алмазы:',(await buy(401),last.sbuydiamondgood.shopId));sent=[];
 const had=Skins.HasSkin(s.userData,904311),d1=dia();
 out('--- наряд Норн: был?',had,'|',await buy(47200),'| теперь есть?',Skins.HasSkin(s.userData,904311),'| алмазы +',dia()-d1);pk('Costume Pack');
 out('    второй раз:',await buy(47200));out('    Катерина на 1-й неделе:',await buy(47201));sent=[];
 out('--- Doll Pack без выбора:',await buy(47300));out('    с чужим предметом 35001:',await buy(47300,35001));sent=[];
 const roles=()=>s.userData.PlayerInfo.Roles.length,r0=roles(),d2=dia();
 out('    с куклой 40007:',await buy(47300,40007),'| кукол',r0,'->',roles(),'| алмазы +',dia()-d2);pk('Doll Pack');
 out('    второй раз:',await buy(47300,40009));sent=[];
 // вторая неделя: наряд Катерины; Норн уже не продаётся
 const st=HW.GetState(s.userData);st.since-=8*86400000;
 await shop('день 9 (вторая неделя)');
 const d3=dia();out('    Катерина:',await buy(47201),'| есть?',Skins.HasSkin(s.userData,902311),'| алмазы +',dia()-d3);
 out('    Норн на 2-й неделе:',await buy(47200));sent=[];
});
