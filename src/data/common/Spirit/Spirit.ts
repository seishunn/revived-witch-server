// Энергия (精神). Храним в PlayerInfo.SpiritInfo:
//   spirit   — текущее количество
//   leftTime — время (мс) последнего восстановления
// Максимум берётся из UserInfo.strengthLimit (его же видит клиент).

// Скорость восстановления — в веб-панели («Игрок → Карты и бои»), по умолчанию +1 в минуту
export function SpiritRegenMs(): number {
    const sec = Number(require('../Progress/Progress').GameSettings?.spiritRegenSec);
    return (Number.isFinite(sec) && sec >= 1 ? sec : 60) * 1000;
}

// Начисляет восстановленную энергию. Возвращает, сколько мс осталось до следующей единицы (0 = полная).
export function UpdateSpirit(userData: any): number {
    const info = userData.PlayerInfo.SpiritInfo;
    const limit = Number(userData.PlayerInfo.UserInfo?.strengthLimit) || 0;
    const now = Date.now();
    const SPIRIT_REGEN_MS = SpiritRegenMs();
    // Новый игрок начинает с полной энергией (как в оригинале). Раньше было 0, и на 1-2 обучение «Go Now»
    // упиралось в окно Restore Stamina, которое нельзя закрыть. Один раз на аккаунт — и старым тоже.
    if (!info.starterFilled && limit > 0) {
        info.starterFilled = 1;
        info.spirit = Math.max(Number(info.spirit) || 0, limit);
        info.leftTime = now;
    }
    let spirit = Number(info.spirit) || 0;
    let last = Number(info.leftTime) || 0;

    if (spirit >= limit || last <= 0 || last > now) {
        info.spirit = spirit;
        info.leftTime = now;
        return 0;
    }
    const gained = Math.floor((now - last) / SPIRIT_REGEN_MS);
    if (gained > 0) {
        spirit = Math.min(limit, spirit + gained);
        last += gained * SPIRIT_REGEN_MS;
    }
    info.spirit = spirit;
    info.leftTime = spirit >= limit ? now : last;
    return spirit >= limit ? 0 : SPIRIT_REGEN_MS - (now - last);
}

// Добавить (или отнять, если n < 0) энергию. Покупкой можно превысить максимум, как в оригинале.
export function AddSpirit(userData: any, n: number) {
    UpdateSpirit(userData);
    const info = userData.PlayerInfo.SpiritInfo;
    info.spirit = Math.max(0, (Number(info.spirit) || 0) + n);
    if (n < 0) { try { require('../Activity/Halloween').OnSpiritSpent(userData, -n); require('../Activity/SummerBreeze').OnUser(userData, 12, -n); require('../Activity/Puzzle').OnUser(userData, 'spirit', -n); require('../Activity/TaskShop').OnUser(userData, 'spirit', -n); } catch (e) { console.error(e); } } // задания событий
}
