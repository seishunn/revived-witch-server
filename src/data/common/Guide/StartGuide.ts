import { CmdID } from '../../../data/CmdID';
import SStartGuide from '../../../data/def/user/sstartguide';

// Начать обучение (GuidTypes): запись guides [id, 0] — «можно начинать». Клиент ставит 1 сам (crecordguide → FinishGuide).
// Пройденное (1) не трогаем.
export default function StartGuide(socket: any, guideId: number): boolean {
    const guides: [number, number][] = (socket.userData.PlayerInfo.UserInfo.guides ||= []);
    if (guides.some(([id]) => Number(id) === Number(guideId))) return false;
    guides.push([guideId, 0]);
    if (socket.send) socket.send(CmdID.user.sstartguide, SStartGuide.Marshal({ guide: guideId }));
    console.log(`[Обучение] начато ${guideId}`);
    return true;
}

// FIRST_ENTER_DUNGEON (4): после первого призыва в замке ворота открывают окно «Edit Team», и игра ведёт
// подсказками (обучение 10 «编队引导»: выбрать куклу → подтвердить → обучение 13 «Start Adventure»).
// Его условие — отметка 4 == 0; без неё подсказок не было.
export const FIRST_ENTER_DUNGEON = 4;

// При входе: призыв уже был (TEN_DRAW = 2 пройдено), а 1-1 ещё не пройден и обучение 10 не завершено
export function EnsureFirstEnterDungeon(user: any) {
    const ui = user?.PlayerInfo?.UserInfo;
    if (!ui) return;
    const guides: [number, number][] = (ui.guides ||= []);
    const tenDraw = guides.some(([id, v]) => Number(id) === 2 && Number(v) === 1);
    if (!tenDraw) return;
    const procs: [number, number][] = ui.procedures || [];
    if (procs.some(([id]) => Number(id) === 10)) return;
    if (require('../Progress/Progress').GetProgress(user) > 0) return;
    // ещё не входил в подземелье — состав как после призыва в оригинале (Mortimer рядом с ведьмой)
    require('../Lineup/NewbieLineup').PlaceMortimer(user, true);
    if (guides.some(([id]) => Number(id) === FIRST_ENTER_DUNGEON)) return;
    guides.push([FIRST_ENTER_DUNGEON, 0]);
    console.log('[Обучение] 4 «первый вход в подземелье» — подсказки в Edit Team покажет игра');
}

// Сценки в городе после этажей сюжета. Игра запускает их сама (basescenecontroller.lua → storyId), когда отметка == 0;
// ставил её сервер оригинала, когда этаж пройден.
//   2-2  → 2003 (обучение 40): Noble Lady «My master, welcome back. This is...» — «It can bring you into the Dreamworld»;
//          за ней обучение 11 «Explore the Dreamworld…», ему нужна отметка 5 SPECIAL_ITEM = 0
//          (1 игра ставит сама, когда открыт этаж Dreamworld — resourcefloordialog.lua)
//   2-8  → 10 SUPPORT_LIST (обучение 20): с 2-8 перед боем открывается «Select Assisting Doll» (функция 7), и игра
//          подсвечивает первую куклу «Select Assist Doll to make combat easier.», затем Confirm (отметку ставит сама)
//   2-13 → 2004 FOREST_BOSS_BACK (обучение 42, после босса 埃舍蕾): за ней обучения 43 и 46 — Intangible Memory,
//          раздел открывается как раз после 2-13
// until — прогресс, с которого обучение уже не нужно (FinalEndCondition в cguidelinkconfig);
// procedures — обучения, которые игра отмечает пройденными по ходу сценки
// hint — не сценка, а подсказка: увиденную перемотка на следующие этажи не повторяет (только перемотка до самого этажа)
export const FLOOR_GUIDES: Record<string, { guides: number[]; until: number; procedures: number[]; hint?: boolean }> = {
    '2-2': { guides: [2003, 5], until: 7, procedures: [40, 11] },
    '2-8': { guides: [10], until: 15, procedures: [20], hint: true },
    '2-13': { guides: [2004], until: 18, procedures: [42, 43, 46] },
    // 3-15 → 14 BOSS_RUSH (обучение 23): в городе ведёт в Adventure → Combat Test → Evil Return, «Master, Evil Return feature unlocks.»
    // Конец игра отмечает сама (mainlineworlddialog.lua, FinishGuide(23) → crecordprocedure 23)
    '3-15': { guides: [14], until: 41, procedures: [23], hint: true },
    // 3-18 → 2009 («W2BOSS胜利后回城», basescenecontroller.lua): Erina «Master, you have finally awoken» — она и чёрный кот объясняют
    // Intangible Shifting. После неё — задание 10028 (StoryItems.ts, GUIDE_ITEMS)
    '3-18': { guides: [2009], until: 42, procedures: [] },
};
// Сценки в городе после события этажа (сервер ставит отметку 0, когда событие было): 3.5-2, 100418 — Dejase мертва,
// ведьма впервые перемещается во времени и возвращается в город (battle_centermaincity.ts, BACK_BY_EVENT) → 2007.
// until — прогресс, с которого сценка уже не нужна
export const EVENT_GUIDES: Record<number, { guide: number; until: number }> = { 100418: { guide: 2007, until: 43 } };
// Двор ведьмы после 2-4: 8 (вернуться в город) → 41 (сценка с Erina «…found something rare», отметки у неё нет) → 21 → двор.
// У всех FinalEndCondition = 9: после 2-5 они уже не нужны. Иначе сценка, пропущенная после 2-4, выскакивала после 2-6.
export const YARD_GUIDES = { until: 9, procedures: [8, 41, 21, 16, 55, 56, 57, 58, 59] };
// Сценку не посмотрели (сразу «Go» дальше) и дошли до until — она больше не нужна. Иначе после 2-4 в городе вместе со
// сценкой двора (обучение 41, «Welcome back, my master. It looks like you've found something rare.») ждала и Music Box:
// игра показывала Music Box, а её конец засчитывала как конец сценки двора (basescenecontroller.lua HandleGuideStoryEnd) —
// и та пропадала насовсем. socket — сообщить игре; при входе не нужен
export function CloseOldFloorGuides(user: any, socket?: any) {
    const ui = user?.PlayerInfo?.UserInfo;
    if (!ui) return;
    const progress = require('../Progress/Progress').GetProgress(user);
    const guides: [number, number][] = (ui.guides ||= []), procs: [number, number][] = (ui.procedures ||= []);
    for (const cfg of [...Object.values(FLOOR_GUIDES), { guides: [] as number[], ...YARD_GUIDES },
        ...Object.values(EVENT_GUIDES).map(e => ({ guides: [e.guide], until: e.until, procedures: [] as number[] }))]) {
        if (progress < cfg.until) continue;
        for (const g of guides) if (cfg.guides.includes(Number(g[0])) && Number(g[1]) === 0) {
            g[1] = 1;
            console.log(`[Обучение] ${g[0]}: сценка в городе уже не нужна (прогресс ${progress})`);
            if (socket?.send) socket.send(CmdID.user.srecordguide, require('../../../data/def/user/srecordguide').default.Marshal({ guide: Number(g[0]) }));
        }
        for (const id of cfg.procedures) if (!procs.some(([p]) => Number(p) === id)) {
            procs.push([id, 1]);
            if (socket?.send) socket.send(CmdID.user.srecordprocedure, require('../../../data/def/user/srecordprocedure').default.Marshal({ procedure: id }));
        }
    }
}
// SUPPORT_GUIDE (11): подсказка в бою «Friends Assist allows you to summon a Doll…» (battlecrossdialog.lua) — один раз,
// в первом бою, куда взяли помощника. Игра смотрит отметку, когда бой уже загружен, — ставим до sbattlestart
export const SUPPORT_GUIDE = 11;
export function OnBattleWithAssist(socket: any) { StartGuide(socket, SUPPORT_GUIDE); }
// Обучение 23 ждёт хотя бы одного босса в панели Evil Return: в пустой панели его третий шаг не закончится
const Ready = (user: any, guide: number) => guide !== 14 || require('../Activity/BossRush').HasRushBoss(user);
export function OnFloorPassed(socket: any, floor: string) {
    CloseOldFloorGuides(socket.userData, socket);
    for (const g of FLOOR_GUIDES[floor]?.guides || []) if (Ready(socket.userData, g)) StartGuide(socket, g);
}
// При входе: этаж пройден, а сценки не было — поставить; этаж ещё НЕ пройден, а отметка 2004 стоит — убрать
// (её по ошибке ставили после 2-2: подсказка «Tap on the Intangible Memory» на закрытый раздел)
export function EnsureFloorGuides(user: any) {
    const ui = user?.PlayerInfo?.UserInfo;
    if (!ui) return;
    CloseOldFloorGuides(user);
    const P = require('../Progress/Progress');
    const progress = P.GetProgress(user);
    const guides: [number, number][] = (ui.guides ||= []);
    const done: number[] = ui.finishedEvents || [];
    for (const [ev, e] of Object.entries(EVENT_GUIDES)) if (done.includes(Number(ev)) && progress < e.until && !guides.some(([id]) => Number(id) === e.guide)) {
        guides.push([e.guide, 0]);
        console.log(`[Обучение] ${e.guide}: событие ${ev} уже было — сценка в городе`);
    }
    for (const [floor, cfg] of Object.entries(FLOOR_GUIDES)) {
        const f = P.Floors.find((x: any) => x.floor === floor);
        if (!f) continue;
        if (progress >= f.sort) {
            if (progress >= cfg.until) continue;
            for (const g of cfg.guides) if (!guides.some(([id]) => Number(id) === g) && Ready(user, g)) {
                guides.push([g, 0]);
                console.log(`[Обучение] ${g}: этаж ${floor} уже пройден — сценка в городе`);
            }
        } else if (floor === '2-13' && guides.some(([id]) => cfg.guides.includes(Number(id)))) {
            ui.guides = guides.filter(([id]) => !cfg.guides.includes(Number(id)));
            ui.procedures = (ui.procedures || []).filter(([id]: any) => !cfg.procedures.includes(Number(id)));
            console.log(`[Обучение] ${cfg.guides.join()}: этаж ${floor} ещё не пройден — отметка убрана`);
        }
    }
}
