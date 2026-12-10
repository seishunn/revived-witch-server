// Снаряжение: замок, «просмотрено», предустановка (Preset), аффиксы и зачарование рунами (Equip/Enchant.ts).
import {H,run} from '../harness';
const {q,CmdID,s,out,start}=H;
const EQ=q('data/common/Equip/Equip'),EN=q('data/common/Equip/Enchant'),SC=q('data/common/Shop/ShopConfig'),AI=q('data/common/Item/AddItem').default;
const names:any={};for(const m of Object.keys(CmdID))for(const [k,v] of Object.entries<any>(CmdID[m]))if(/^s/.test(k))names[v]=k;
const last:any={},all:any={};
const spy=(p:string)=>{const X=q('data/def/'+p).default,m=X.Marshal.bind(X);X.Marshal=(v:any)=>{const k=p.split('/')[1];last[k]=v;(all[k]=all[k]||[]).push(v);return m(v)}};
for(const p of ['item/slockequip','item/sviewequip','item/schangepresetequip','item/scancelpresetequip','item/spreenchantequip','item/senchantequip','item/sdecomposeequips','login/sroleupdateproperties'])spy(p);
const pk=(n:string)=>q('server/packet/item/item_'+n).default;
const W=(Cls:string,v:any)=>q('data/def/item/'+Cls).default.Marshal(v);
// воспроизводимые случайности
let seed=12345;EN.SetRandom(()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648});
const cnt=(id:number)=>SC.GetItemCount(s.userData,id);
const aff=(l:any[])=>(l||[]).map((e:any)=>`${e.attr}=${e.attrValue}`).join(' ');
const fa=(x:any)=>x.finalAttr.map(([k,v]:any)=>`${k}:${v}`).join(' ');
run(async()=>{
 await start(13002);
 s.send=()=>{};
 const [eq]=EQ.AddEquips(s,[46606]);const key=Number(eq.key),x=eq.extra;
 out('--- новая вещь',eq.id,': аффиксов',x.randomEntry.length,'(библиотек',2,') |',aff(x.randomEntry),'| finalAttr',fa(x),'| цена зачарования',x.nextEnchantCost);
 // старая вещь без аффиксов получает их при входе
 const [old]=EQ.AddEquips(s,[46606]);old.extra.randomEntry=[];old.extra.finalAttr=EQ.EquipStats(46606,1);
 out('    старая вещь без аффиксов → при входе выдано',EN.FixAffixes(s.userData),'| теперь',old.extra.randomEntry.length);
 // замок и просмотр
 await pk('clockequip')(s,W('clockequip',{key}));out('--- замок:',last.slockequip.lock,'flags',eq.flags,'| extra.lock',x.lock);
 await pk('cdecomposeequips')(s,W('cdecomposeequips',{equipKeys:[key]}));out('    разобрать заблокированное: ответов',(all.sdecomposeequips||[]).length);
 await pk('clockequip')(s,W('clockequip',{key}));out('    снять замок:',last.slockequip.lock,'flags',eq.flags);
 await pk('cviewequip')(s,W('cviewequip',{key}));out('--- просмотрено:',last.sviewequip.viewDetails,x.viewDetails);
 // предустановка
 const role=s.userData.PlayerInfo.Roles.find((r:any)=>EQ.CanWear(r.id,46606));
 await pk('cchangepresetequip')(s,W('cchangepresetequip',{roleId:role.id,equipType:x.equipType,equipKey:Number(old.key)}));
 out('--- предустановка: ответ',last.schangepresetequip.equipKey==old.key,'| у куклы',JSON.stringify(role.preSetEquips));
 // зачарование
 await AI(s,[[70001,3],[70003,2],[35002,100000]],true);
 const m0=cnt(35002);
 await pk('cenchantequip')(s,W('cenchantequip',{equipKey:key,stuff:70001}));let p=last.spreenchantequip;
 out('--- Basic Runestone: было',aff(x.randomEntry),'→ стало',aff(p.entries),'| удача',p.luck,'| мана -',m0-cnt(35002),'| следующая',p.nextCostMaNa,'| осталось',p.leftEnchant,'| руна',cnt(70001));
 out('    ждёт выбора (preRandomEntry):',x.preRandomEntry.length);
 await pk('csureenchantequip')(s,W('csureenchantequip',{equipKey:key,kind:2}));
 out('    отказ: kind',last.senchantequip.kind,'| аффиксы прежние',aff(x.randomEntry),'| pre',x.preRandomEntry.length);
 await pk('cenchantequip')(s,W('cenchantequip',{equipKey:key,stuff:70003}));p=last.spreenchantequip;
 out('--- Advanced Runestone: стало',aff(p.entries),'| ранги',p.entries.map((e:any)=>EN&&q('data/excel/equip/crandomability.json').Data[e.randomId]?.rank).join(','),'| удача',p.luck);
 // надеть и заменить — характеристики куклы пересчитаны
 const props0=JSON.stringify(role.properties);
 await pk('cchangeequipment')(s,q('data/def/item/cchangeequipment').default.Marshal({equipToRole:[[key,role.id]]}));
 await pk('csureenchantequip')(s,W('csureenchantequip',{equipKey:key,kind:1}));const e=last.senchantequip;
 out('    заменить: kind',e.kind,'| аффиксы',aff(e.randomEntry),'| finalAttr',e.finalAttr.map(([k,v]:any)=>`${k}:${v}`).join(' '),'| enchant',x.enchant,'| свойства куклы обновлены',(all.sroleupdateproperties||[]).some((r:any)=>r.roleId===role.id));
 // полная удача → минимум один аффикс высшего ранга руны, удача обнуляется
 x.luck=EN.MAX_LUCK;
 await pk('cenchantequip')(s,W('cenchantequip',{equipKey:key,stuff:70001}));p=last.spreenchantequip;
 const R=q('data/excel/equip/crandomability.json').Data;
 out('--- полная удача: ранги',p.entries.map((e:any)=>R[e.randomId].rank).join(','),'| удача после',p.luck);
 // без руны / без маны
 if(cnt(70002))await q('data/common/Item/UseItem').default(s,70002,cnt(70002));
 const n=all.spreenchantequip.length;await pk('cenchantequip')(s,W('cenchantequip',{equipKey:key,stuff:70002}));out('--- нет руны: ответов',all.spreenchantequip.length-n);
 // дневной предел
 s.userData.PlayerInfo.UserInfo.enchant.total=EN.DAY_LIMIT;await pk('cenchantequip')(s,W('cenchantequip',{equipKey:key,stuff:70001}));out('    предел за день: leftEnchant',last.spreenchantequip.leftEnchant);
 // разбор вещи из предустановки — убирается из предустановки
 await pk('cdecomposeequips')(s,W('cdecomposeequips',{equipKeys:[Number(old.key)]}));
 out('--- разобрана вещь из предустановки:',JSON.stringify(last.scancelpresetequip),'| у куклы',JSON.stringify(role.preSetEquips));
 // разбор обычных предметов (bag/itemresolvedialog)
 await AI(s,[[47201,3]],true);const w0=cnt(47201),g0=cnt(76000);
 await pk('cdecomposeitems')(s,W('cdecomposeitems',{itemId:47201,ItemNum:2}));out('--- разбор 2 × 47201: забрано',w0-cnt(47201),'| 76000 +',cnt(76000)-g0);
 await pk('cdecomposeitems')(s,W('cdecomposeitems',{itemId:47201,ItemNum:99}));out('    больше, чем есть: 47201',cnt(47201));
 const f0=cnt(35002);await pk('cdecomposeitems')(s,W('cdecomposeitems',{itemId:35002,ItemNum:1}));out('    неразбираемое (мана): изменилось',cnt(35002)-f0);
});
