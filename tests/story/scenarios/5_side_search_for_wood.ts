// Побочное «Search for Wood» (20009): хромой охотник в деревне (13001, 29,29) → Solid Wood на 13006 →
// с деревом в дом Энди (13104): выполнено, Энди появляется → награда
import {H,run} from '../harness';
const {T,s,out,sh,enter,step,npcs,items,start,setIds}=H;
const state=()=>JSON.stringify(T.States(s.userData)[20009]?.status??null);
run(async()=>{ setIds([20009]);
 await start(13002);sh('перемотка на 3-1: при входе в игру задание само не выдаётся');out('    20009:',state());
 await enter(13104);sh('дом Энди до задания — пусто, задания нет');out('    NPC 13104:',npcs(13104),'20009:',state());
 await enter(13001);step(13001,16,17);step(13001,24,24);sh('деревня, далеко от охотника');out('    NPC 13001:',npcs(13001),'20009:',state());
 step(13001,27,29);sh('подошла к охотнику — задание выдано');
 await enter(13006);sh('13006 с заданием — дерево');out('    дерево',items(20014));
 await enter(13006);sh('13006 ещё раз — второго нет');out('    дерево',items(20014));
 await enter(13104);sh('к Энди с деревом — выполнено, Энди дома');await new Promise(r=>setTimeout(r,300));out('    дерево',items(20014),'20009:',state(),'NPC 13104:',npcs(13104));
 await T.Commit(s,20009);sh('награда');out('    Furniture Coin 35018',items(35018));
 await enter(13104);sh('дом Энди после');out('    NPC 13104:',npcs(13104),'20009:',state());
 await enter(13001);step(13001,28,29);sh('снова у охотника — второй раз не выдаётся');out('    20009:',state());
});
