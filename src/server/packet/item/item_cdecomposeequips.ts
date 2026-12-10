// Decompose Equipment (разбор снаряжения).
// Клиент: equip/equipresolvedialog.lua → окно подтверждения 37 (или 2, если есть золотое) → cdecomposeequips {equipKeys}.
// Ответ: sdecomposeequips {equipKeys} — клиент сам убирает эти предметы из сумки (DM_BagInfo:OnSDecomposeEquips)
// и обновляет окно (событие n_DecomposeEquips).
// Награда — как считает клиент в «Obtain Items» (Equip:GetResolveItemInfo): Strengthen.ResolveItems —
// предметы из citemattr.resolvegetitem + 80% камней усиления и маны, потраченных на усиление.
import { CmdID } from '../../../data/CmdID';
import CDecomposeEquips from '../../../data/def/item/cdecomposeequips';
import SDecomposeEquips from '../../../data/def/item/sdecomposeequips';
import AddItem from '../../../data/common/Item/AddItem';
import { EquipBag } from '../../../data/common/Equip/Equip';
import { ResolveItems } from '../../../data/common/Equip/Strengthen';

export default async function (socket: any, rawData: Buffer) {
    CDecomposeEquips.DefaultData.equipKeys = []; // иначе список копится между пакетами
    const { equipKeys } = CDecomposeEquips.Unmarshal(rawData);
    const bag = EquipBag(socket.userData);
    const done: number[] = [];
    const reward = new Map<number, number>();

    for (const key of new Set(equipKeys.map(Number))) {
        const eq = bag.items.find((i: any) => Number(i.key) === key);
        if (!eq) { console.log(`[Разбор] нет снаряжения ${key}`); continue; }
        if (Number(eq.extra?.roleId)) { console.log(`[Разбор] ${key} надет на куклу — пропущен`); continue; }
        if (Number(eq.extra?.lock)) { console.log(`[Разбор] ${key} заблокирован — пропущен`); continue; }
        for (const [id, n] of ResolveItems(eq)) if (n > 0) reward.set(id, (reward.get(id) || 0) + n);
        bag.items.splice(bag.items.indexOf(eq), 1);
        done.push(key);
    }
    if (!done.length) return;

    socket.send(CmdID.item.sdecomposeequips, SDecomposeEquips.Marshal({ equipKeys: done }));
    require('../../../data/common/Equip/Equip').ClearPresets(socket, done);
    if (reward.size) await AddItem(socket, [...reward.entries()]);
    console.log(`[Разбор] ${socket.userData.PlayerInfo.UserInfo.userid}: разобрано ${done.length} → ${[...reward].map(([i, n]) => `${i}x${n}`).join(' ')}`);
}
