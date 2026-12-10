// Проход после сюжетного боя, который игра сама не открывает.
// 1-4 (сцена 10011): выход в 2-1 (клетки 20..21, 5..6) — прямо за зеркалом (клетка 20,8).
// По задумке игры после боя с Надзирателем измерений (1127) зеркало-портал проходимо. Но игра возвращает ведьму
// перед зеркалом, а событие 100253 («после победы») закрывает клетку зеркала — получалась «невидимая стена».
// Поэтому после победы сервер:
//   — запускает событие 100218: зеркало-портал становится видимым, клетка 20,8 — проходимой
//     (ведьма сама идёт сквозь зеркало к выходу, и игра, как обычно, спрашивает «завершить этаж?»);
//   — отмечает сценку у зеркала (100064) пройденной, чтобы при следующем входе бой не начинался снова;
//   — не запускает 100253 и 100217 (они закрывают проход и убирают портал) — см. ServerEvents.ts.
// Запасной вариант: если игрок после победы касается зеркала, этаж завершается сразу (вместо повторного боя).
import { CmdID } from '../../CmdID';
import { FinishedEvents, FinishEvent } from './DungeonEvents';

export const RULES = [
    {
        scene: 10011, battle: 1127, outPoint: 1, option: 5,
        open: 100218,       // показать портал и открыть клетку зеркала
        done: [100064],     // сценка с боем у зеркала — больше не повторять
        skip: [100253, 100217], // эти события после победы не запускать
        // по задумке игры после победы — катсцена «Магический лес» (ведьма падает с неба, сцена 30003; cscenejump 20009 → 30003).
        // Клиент (TunnelSceneController) ждёт её загрузку: senterdungeon 30003 сразу после боя. В конце катсцены игра сама
        // шлёт centerjumppoint 30003/1 → 2-1 (сцена 12002), этаж 1-4 при этом считается пройденным (OnForestExit).
        forest: 30003,
    },
];
// События, которые ServerEvents.ts запускать не должен (ими управляет этот файл)
export const SKIPPED_EVENTS = new Set<number>(RULES.flatMap(r => r.skip));

const won = (user: any, battle: number) => user?.PlayerInfo?.UserInfo?.battleResults?.[battle] === 'Success';

function OpenPassage(socket: any, rule: typeof RULES[number], why: string, silent = false) {
    const user = socket.userData;
    const list = FinishedEvents(user);
    for (const id of rule.skip) { const i = list.indexOf(id); if (i >= 0) list.splice(i, 1); } // сохранённые раньше — убрать
    for (const id of rule.done) FinishEvent(user, id);
    if (list.includes(rule.open)) return; // уже открыт — игра восстановит при входе сама
    FinishEvent(user, rule.open);
    if (silent) return; // игра уходит в другую сцену — при следующем входе на этаж событие восстановится само
    console.log(`[Проход] сцена ${rule.scene}: бой ${rule.battle} выигран — открываем зеркало (${why})`);
    const STriggleSuccess = require('../../def/battle/strigglesuccess').default;
    socket.send(CmdID.battle.strigglesuccess, STriggleSuccess.Marshal({ eventId: rule.open }));
}

// Бой закончился (cbattleend). Игра запустит событие, когда вернётся на этаж.
export function OnPassageBattleEnd(socket: any, scene: number, battleId: number, won_: boolean) {
    if (!won_) return;
    const rule = RULES.find(r => r.scene === Number(scene) && r.battle === Number(battleId));
    if (!rule) return;
    // зеркало всё равно открываем (на случай повторного входа на этаж), но без уведомления — игра уходит в катсцену
    OpenPassage(socket, rule, 'сразу после боя', !!rule.forest);
    if (rule.forest) socket.pendingForest = rule.forest;
}

// Конец cbattleend: загрузить катсцену после боя (игра перейдёт в неё, когда закроет итоги боя)
export async function AfterBattleEnd(socket: any) {
    const scene = socket.pendingForest;
    if (!scene) return;
    socket.pendingForest = 0;
    console.log(`[Проход] бой у зеркала выигран — катсцена «Магический лес» (сцена ${scene})`);
    await require('../../../server/import/battle/senterdungeon').default(socket, scene);
}

// Конец катсцены леса (centerjumppoint 30003): этаж 1-4 пройден — прогресс и награда за первое прохождение,
// без окна итогов (в оригинале после катсцены сразу 2-1)
export async function OnForestExit(socket: any, fromScene: number) {
    const rule = RULES.find(r => r.forest === Number(fromScene));
    if (!rule) return;
    await require('../../../server/packet/battle/battle_ccompletezone').PassZone(socket, rule.scene);
}

// Шаг ведьмы (crolemove): победа уже была, а проход ещё не открыт (например, победа до этого исправления)
export function OnPassageMove(socket: any, scene: number) {
    if (Number(socket.userData?.BattleInfo?.DungeonInfo?.id) !== Number(scene)) return;
    const rule = RULES.find(r => r.scene === Number(scene));
    if (rule && won(socket.userData, rule.battle) && !FinishedEvents(socket.userData).includes(rule.open)) OpenPassage(socket, rule, 'шаг на этаже');
}

// Касание зеркала после победы — завершить этаж вместо повторного боя. true — обработано здесь
export async function OnPassageOption(socket: any, optionId: number): Promise<boolean> {
    const scene = Number(socket.userData?.BattleInfo?.DungeonInfo?.id);
    const rule = RULES.find(r => r.scene === scene && r.option === Number(optionId));
    if (!rule || !won(socket.userData, rule.battle)) return false;
    // ответ без действия — игра закроет окно ожидания и разморозит героя
    const SDungeonOption = require('../../def/battle/sdungeonoption').default;
    socket.send(CmdID.battle.sdungeonoption, SDungeonOption.Marshal({ optionId: 0, items: [] }));
    console.log(`[Проход] сцена ${rule.scene}: касание зеркала после победы — завершаем этаж`);
    await require('../../../server/packet/battle/battle_ccompletezone').CompleteZone(socket, rule.scene, rule.outPoint);
    return true;
}

// Последний этаж мира без выхода. 5-18 (сцена 15035): в cscenejump у неё нет клетки выхода (exitSituation пуст),
// только цель — 6-1 (16001), а сценка после победы над гигантским монстром (модуль 36) никуда не переносит. Игра сама
// «этаж пройден» не пришлёт — этаж засчитывает сервер, когда сценка после победы досмотрена (модуль → 4): игра
// показывает обычные окна — этаж пройден, награда за первое прохождение, выбор следующего этажа (6-1).
export const WORLD_END = [{ scene: 15035, module: 36 }];
const floorPassed = (user: any, scene: number) => {
    const P = require('./Progress'), f = P.FloorByScene(scene);
    return !f || P.GetProgress(user) >= f.sort;
};
async function PassWorldEnd(socket: any, rule: typeof WORLD_END[number], why: string) {
    if (floorPassed(socket.userData, rule.scene)) return;
    if (Number(socket.userData?.BattleInfo?.DungeonInfo?.id) !== rule.scene) return;
    console.log(`[Проход] сцена ${rule.scene}: последний этаж мира, выхода нет — этаж пройден (${why})`);
    await require('../../../server/packet/battle/battle_ccompletezone').CompleteZone(socket, rule.scene, 1);
}
// cmodule: сценка после победы досмотрена
export async function OnModuleFinished(socket: any, module: number) {
    const rule = WORLD_END.find(r => r.module === Number(module));
    if (rule) await PassWorldEnd(socket, rule, `модуль ${module} пройден`);
}
// Шаг на этаже: бой уже был, а этаж не засчитан (победа до этого исправления)
export async function OnWorldEndMove(socket: any, scene: number) {
    const rule = WORLD_END.find(r => r.scene === Number(scene));
    if (!rule || Number(socket.userData?.PlayerInfo?.UserInfo?.storyModules?.[rule.module]) !== 4) return;
    if (socket.worldEndSent === rule.scene) return;
    socket.worldEndSent = rule.scene;
    await PassWorldEnd(socket, rule, 'шаг на этаже');
}
