// Подсказки внутри боя (cbattleguidelinkconfig) и открытие автобоя/ускорения.
//
// Игра показывает подсказку боя, только если сервер пришлёт её номер в sbattlestart.guide. Для подсказок,
// привязанных к конкретному бою (BattleId — номер из cbattleinfo), его выбирал официальный сервер:
//   1129 (1-1, Floor 3) — time 1002 «кадры 120»;  1128 (1-2) — 1003 «шкала энергии заполнилась»;
//   1313 (1-3, сцена 10009) — 1001 «Автобой»;     1187 (Делука) — 4 «босс ослаб» (limit 99).
// limit — сколько раз показать (-1 — всегда). Показанные: UserInfo.battleGuides { id: раз }.
//
// Автобой (функция 1011) и отступление/ускорение ×2 (1003) в первых боях закрыты (кнопок нет). Ускорение открывается
// перед боем 1187 (Deathscythe, 1-3 Floor 7) с подсказкой «Speed x2» (EnsureSpeed), автобой — перед боем 1313 — в нём игра сразу подсвечивает кнопку автобоя. Пройден 1-3 — открыты в любом случае
// (Progress.BattleAutoOpen).
import { CmdID } from '../../CmdID';
import GuideLinkTable from '../../excel/guide/cbattleguidelinkconfig.json';

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const links = rows(GuideLinkTable).filter(r => Number(r.BattleId) > 0);
const AUTO_BATTLE = 1313;

function Shown(user: any): Record<string, number> {
    const info = user.PlayerInfo.UserInfo;
    if (!info.battleGuides || typeof info.battleGuides !== 'object') info.battleGuides = {};
    return info.battleGuides;
}

// Открыть автобой и ×2 (sunlockfunc — окна «Открыто» у них нет, tips 0)
export function EnsureAuto(socket: any, force = false) {
    const P = require('../Progress/Progress');
    const info = socket?.userData?.PlayerInfo?.UserInfo;
    if (!info || Number(info.battleAuto) === 1) return;
    if (!force && !P.BattleAutoOpen(socket.userData)) return;
    info.battleAuto = 1;
    if (!socket.send) return;
    const def = require('../../def/notify/sunlockfunc').default;
    def.DefaultData.funcLisk = [];
    socket.send(CmdID.notify.sunlockfunc, def.Marshal({ funcLisk: P.BATTLE_AUTO_FUNCS.map((id: number) => ({ funId: id, sortId: id })) }));
    console.log('[Бой] открыты автобой и ускорение ×2');
}

// Ускорение ×2 перед боем с Deathscythe (1187): открыть кнопку (sunlockfunc 1003) и начать обучение BATTLE_2X (19 = 0) —
// игра в бою подсвечивает кнопку ×2 «Tap here to switch to Speed x2»; нажатие — crecordguide 19 (FinishGuide).
const SPEED_BATTLE = 1187, BATTLE_2X = 19;
export function EnsureSpeed(socket: any) {
    const P = require('../Progress/Progress');
    const info = socket?.userData?.PlayerInfo?.UserInfo;
    if (!info) return;
    if (!P.BattleSpeedOpen(socket.userData)) {
        info.battleSpeed = 1;
        if (socket.send) {
            const def = require('../../def/notify/sunlockfunc').default;
            def.DefaultData.funcLisk = [];
            socket.send(CmdID.notify.sunlockfunc, def.Marshal({ funcLisk: [{ funId: P.BATTLE_SPEED_FUNC, sortId: P.BATTLE_SPEED_FUNC }] }));
        }
        console.log('[Бой] открыто ускорение ×2');
    }
    require('../Guide/StartGuide').default(socket, BATTLE_2X);
}

// Перед sbattlestart: номер подсказки для этого боя (0 — нет)
export function OnBattleStart(socket: any, battleId: number): number {
    const user = socket?.userData;
    if (!user?.PlayerInfo?.UserInfo || !(battleId > 0)) return 0;
    if (battleId === AUTO_BATTLE) EnsureAuto(socket, true);
    if (battleId === SPEED_BATTLE) EnsureSpeed(socket);
    const shown = Shown(user);
    const link = links.find(r => Number(r.BattleId) === battleId && (Number(r.limit) < 0 || (shown[r.id] || 0) < Number(r.limit)));
    if (!link) return 0;
    shown[link.id] = (shown[link.id] || 0) + 1;
    console.log(`[Бой] подсказка ${link.id} (time ${link.time}) в бою ${battleId}`);
    return Number(link.id);
}
