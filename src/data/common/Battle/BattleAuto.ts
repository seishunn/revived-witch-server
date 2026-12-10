// Автобой и ускорение «как в прошлом бою».
//
// Игра берёт состояние кнопок Auto и ×2 из sbattlestart.auto (newbattlescenecontroller.lua → DM_Battle:SetAutoBattleInfo,
// battlenewmaindialog.lua: «上场战斗是否开启自动战斗» — был ли автобой в прошлом бою). Значит, сервер оригинала запоминал
// то, что игра присылает в cbattleend.auto (autoFight, speed), и отдавал это в следующем бою.
// Раньше сервер всегда слал autoFight 0 и speed 0: автобой каждый раз выключен, а ×2 включено (speed ≠ 1 — ускорение).
//
// Запоминаем только когда автобой уже открыт (Progress.BattleAutoOpen): до этого кнопок нет и игра шлёт 0.
// Пока ничего не запомнено, автобой включён, если открыт (после обучения в бою 1313 игрок его и так включает).
// В самом бою 1313 — выключен: там подсказка «Автобой» ждёт, что игрок нажмёт кнопку сам (BattleGuide.ts).
const AUTO_GUIDE_BATTLE = 1313;

interface AutoState { autoFight: number; speed: number }

function Saved(user: any): AutoState | undefined {
    const s = user?.PlayerInfo?.UserInfo?.battleAutoState;
    return s && typeof s === 'object' ? s : undefined;
}

// Для sbattlestart.auto
export function ForBattleStart(user: any, battleId: number): AutoState {
    const open = require('../Progress/Progress').BattleAutoOpen(user);
    const s = Saved(user);
    if (!open || Number(battleId) === AUTO_GUIDE_BATTLE) return { autoFight: 0, speed: s ? s.speed : 0 };
    return s ? { autoFight: s.autoFight ? 1 : 0, speed: s.speed } : { autoFight: 1, speed: 0 };
}

// Из cbattleend.auto
export function OnBattleEnd(user: any, auto: any) {
    const info = user?.PlayerInfo?.UserInfo;
    if (!info || !auto || !require('../Progress/Progress').BattleAutoOpen(user)) return;
    info.battleAutoState = { autoFight: Number(auto.autoFight) === 1 ? 1 : 0, speed: Number(auto.speed) || 0 };
}
