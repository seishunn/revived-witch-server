// Событие Egg Collection (баннер 105, движок midautumn — Activity/EggCollection.ts): sgetmidautumninfo, яйца из ресурсных
// миссий (и в списке этапов), обмен 30 яиц на копилку cactivityjackpot 7, сдача остатка после сбора, конец обмена.
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const E=q('data/common/Activity/Events'),EC=q('data/common/Activity/EggCollection'),SC=q('data/common/Shop/ShopConfig');
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
let sent:string[]=[];const last:any={};
const spy=(p:string)=>{const D=q('data/def/'+p).default,m=D.Marshal.bind(D);D.Marshal=(v:any)=>{last[p.split('/')[1]]=v;return m(v)}};
for(const p of ['activity/sgetmidautumninfo','item/sexchangeitems','battle/sresourcepanel'])spy(p);
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const realNow=Date.now;let shift=0;(Date as any).now=()=>realNow()+shift;
const DAY=86400000;
const handler=(n:string)=>q('server/packet/activity/activity_'+n).default;
const exchange=async(num:number,type:number)=>{sent=[];await handler('cactivityexchange')(s,q('data/def/activity/cactivityexchange').default.Marshal({activityId:12002,exchangeNum:num,exchangeType:type}));return sent.join(' ')};
run(async()=>{
 await start(13002);
 E.GetEvents().events[56]={enabled:false,start:0,end:0}; // Happy Birthday тоже кладёт конфеты в добычу этапов — не мешаем
 let seed=1;Math.random=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
 s.send=(c:any)=>{sent.push(names[c]||String(c))};
 delete s.userData.PlayerInfo.UserInfo.eggCollection;
 out('--- копилка:',EC.Jackpot.length,'мест | цена',EC.COST,'| вес всего',EC.Jackpot.reduce((n:number,j:any)=>n+j[2],0));
 E.GetEvents().events[104]={enabled:false,start:0,end:0}; // Secret Stroll тоже кладёт монету в activityItems
 E.GetEvents().events[105]={enabled:false,start:0,end:0};
 sent=[];EC.OnLogin(s);out('--- выключено: пакетов',sent.length,'| яиц за бой',JSON.stringify(EC.BattleDrops(10101)));
 // событие на 14 дней, сбор 7
 const t0=Math.floor(realNow()/1000)-3600;
 E.GetEvents().events[105]={enabled:true,start:t0,end:t0+14*86400};
 sent=[];EC.OnLogin(s);out('--- включено: пакеты',sent.join(' '),'| сбор ещё ~дней',Math.round(Number(last.sgetmidautumninfo.leftTime)/DAY));
 await q('server/import/battle/sresourcepanel').default(s);
 const pass=last.sresourcepanel.words[0][1].zones[0][1].passes[0][1];out('    sresourcepanel: activityItems этапа',pass.activityItems.map((i:any)=>i.id).join(','));
 out('    яиц за бой: 10101 (10 энергии)',JSON.stringify(EC.BattleDrops(10101)),'| 40308 (30)',JSON.stringify(EC.BattleDrops(40308)));
 await q('data/common/Item/AddItem').default(s,[[EC.EGG,100]],true);
 out('--- обмен ×4 при',cnt(EC.EGG),'яйцах:',await exchange(4,1),'| яиц',cnt(EC.EGG));
 out('    обмен ×3:',await exchange(3,1),'| получено',last.sexchangeitems.itemList.map((i:any)=>i.id+'x'+i.number).join(' '),'| яиц',cnt(EC.EGG),'| в копилке осталось',s.userData.PlayerInfo.UserInfo.eggCollection.box.length);
 out('    сдать во время сбора:',await exchange(0,2),'| яиц',cnt(EC.EGG));
 await q('data/common/Item/AddItem').default(s,[[EC.EGG,600]],true);
 await exchange(20,1);out('    обмен ×20: копилка наполнилась заново, осталось',s.userData.PlayerInfo.UserInfo.eggCollection.box.length,'| яиц',cnt(EC.EGG));
 // сбор кончился
 shift=8*DAY;
 out('--- 8-й день: сбор',EC.Collecting(),'| яиц за бой',JSON.stringify(EC.BattleDrops(10101)),'| refresh:',(sent=[],await handler('cacttimerefresh')(s,q('data/def/activity/cacttimerefresh').default.Marshal({activityId:12002})),sent.join(' ')),'leftTime',Number(last.sgetmidautumninfo.leftTime));
 await q('server/import/battle/sresourcepanel').default(s);out('    activityItems этапа',last.sresourcepanel.words[0][1].zones[0][1].passes[0][1].activityItems.length);
 const m0=cnt(35002),e0=cnt(EC.EGG);out('    сдать остаток',e0,':',await exchange(0,2),'| яиц',cnt(EC.EGG),'| маны +',cnt(35002)-m0);
 await q('data/common/Item/AddItem').default(s,[[EC.EGG,45]],true);
 out('    обмен ещё идёт ×1:',await exchange(1,1),'| яиц',cnt(EC.EGG));
 // обмен кончился
 shift=15*DAY;
 sent=[];EC.OnLogin(s);out('--- 15-й день (событие кончилось): пакетов',sent.length,'| яиц',cnt(EC.EGG),'| обмен:',await exchange(1,1));
 shift=0;E.GetEvents().events[105]={enabled:false,start:0,end:0};
});
