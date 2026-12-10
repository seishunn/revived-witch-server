// Объекты на этаже, которые появляются по условию (cinteractiveconfig.interactive > 0 — номер условия в
// клиентском csceneinteractivecondition.lua). Игра их сама не показывает: при загрузке этажа такой объект
// скрыт (StatefulSceneObject, состояние 0), а показать его может только сервер пакетом sinteractive
// { id, state } — игра делает ToState(state - 1): 1 → скрыт, 2 → виден, 3 → виден и с кнопкой
// (protocolhandler/battle/sinteractive.lua). Пакет до загрузки этажа игра запоминает и применяет после
// (DM_SEnterDungeon.OnSInteractive → TrapController.RestoreSceneObjects); этот список живёт до перезахода в игру.
//
// Пример: 4-7, сцена 14014 — тайник лисы (объект 24, условие 5 «задание 20017 Stored Food выдано»). Кнопка
// запускает эффект 26: окно «Fox's Stored Food», сценка 1295 «Ah! This is the food I stored before…»;
// предмет 20036 — StoryItems.ts (OPTION_ITEMS), он же завершает 20017.
import InteractiveTable from '../../excel/sceneinteractive/cinteractiveconfig.json';

// условие → задание (все условия таких объектов в клиенте — 'pretask'); 120001–120005 — задания Happy Birthday (Activity/Birthday.ts)
const COND_TASK: Record<number, number> = { 5: 20017, 6: 120001, 8: 120002, 10: 120003, 12: 120004, 14: 120005 };
const STATE = { HIDDEN: 1, SHOWN: 2, ACTIVE: 3 };

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const objects = rows(InteractiveTable).filter(r => COND_TASK[Number(r.interactive)])
    .map(r => ({ id: Number(r.id), scene: Number(r.SceneID), task: COND_TASK[Number(r.interactive)] }));

// использованные объекты (кнопку нажали) — больше не показывать
function Used(user: any): number[] {
    const ui = user.PlayerInfo.UserInfo;
    if (!Array.isArray(ui.usedOptions)) ui.usedOptions = [];
    return ui.usedOptions;
}
export function OptionUsed(user: any, optionId: number): boolean { return Used(user).includes(Number(optionId)); }

function StateOf(user: any, o: { id: number; task: number }): number {
    // Happy Birthday: объект виден, пока задание дня взято и ингредиент не найден (Activity/Birthday.ts) — в каждом
    // запуске события заново, поэтому без списка использованных
    const B = require('../Activity/Birthday');
    if (B.OBJECT_TASK[o.id]) return B.ObjectVisible(user, o.task) ? STATE.ACTIVE : STATE.HIDDEN;
    if (Used(user).includes(o.id)) return STATE.HIDDEN;
    return require('./Tasks').HasTask(user, o.task) ? STATE.ACTIVE : STATE.HIDDEN;
}

function Send(socket: any, id: number, state: number) {
    const { CmdID } = require('../../CmdID');
    socket.send(CmdID.battle.sinteractive, require('../../def/battle/sinteractive').default.Marshal({ obj: { id, state } }));
}

// Вход на этаж (после senterdungeon): прислать состояние каждого такого объекта. Скрытый шлём только если раньше
// показывали — игра помнит прошлые пакеты до перезахода, и показанный объект иначе вернулся бы
export function OnEnter(socket: any, scene: number) {
    const shown: Record<number, number> = (socket.sceneObjectsSent ||= {});
    for (const o of objects.filter(x => x.scene === Number(scene))) {
        const st = StateOf(socket.userData, o);
        if (st === STATE.HIDDEN && !shown[o.id]) continue;
        Send(socket, o.id, st);
        shown[o.id] = st;
        if (st !== STATE.HIDDEN) console.log(`[Объект] сцена ${scene}: показан объект ${o.id} (задание ${o.task})`);
    }
}

// Задание выдано/выполнено, пока игрок на этаже (лиса на 4-7 выдаёт 20017 — тайник появляется сразу)
export function Refresh(socket: any) {
    const scene = Number(socket?.inDungeonScene);
    if (!scene || !socket?.send) return;
    const shown: Record<number, number> = (socket.sceneObjectsSent ||= {});
    for (const o of objects.filter(x => x.scene === scene)) {
        const st = StateOf(socket.userData, o);
        if ((shown[o.id] || STATE.HIDDEN) === st || (st === STATE.HIDDEN && Used(socket.userData).includes(o.id))) continue;
        Send(socket, o.id, st);
        shown[o.id] = st;
        console.log(`[Объект] сцена ${scene}: объект ${o.id} ${st === STATE.HIDDEN ? 'скрыт' : 'показан'} (задание ${o.task})`);
    }
}

// Кнопку объекта нажали (cdungeonoption). Скрывать сразу нельзя — его эффект ещё идёт (окно, сценка); игра сама
// убирает кнопку у одноразового объекта, а при следующем входе сервер пришлёт «скрыт»
export function OnOption(socket: any, optionId: number) {
    const o = objects.find(x => x.id === Number(optionId));
    if (o && require('../Activity/Birthday').OBJECT_TASK[o.id]) return; // Happy Birthday — по состоянию события
    if (!o || Used(socket.userData).includes(o.id)) return;
    Used(socket.userData).push(o.id);
}
