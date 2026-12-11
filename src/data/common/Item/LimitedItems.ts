import { CmdID } from '../../CmdID';
import limited from '../../excel/item/ctimelimiteditem.json';
import SAddItem from '../../def/item/sadditem';
import SRemoveItem from '../../def/item/sremoveitem';

const limits = new Map(Object.values(limited.Data).map(row => [row.id, (row.timeLimit > 0 ? row.timeLimit : row.days * 1440) * 60_000]));

export const IsLimited = (id: number) => limits.has(id);

export function Deadlines(id: number, count: number, now = Date.now()): bigint[] {
    const lifetime = limits.get(id);
    return lifetime && Number.isSafeInteger(count) && count > 0 ? Array<bigint>(count).fill(BigInt(now + lifetime)) : [];
}

export function AvailableCount(item: any, now = Date.now()): number {
    const count = Number(item.number) || 0;
    if (!IsLimited(item.id) || !Array.isArray(item.delTime)) return count;
    return Math.max(0, count - item.delTime.filter((time: bigint) => Number(time) > 0 && Number(time) <= now).length);
}

// Для старых стопок с отсутствующим сроком он начинается при первом обновлении.
export function Update(socket: any, expected?: { id: number; key: number }) {
    const now = Date.now();
    for (const [bagType, bag] of socket.userData.PlayerInfo.Bags) {
        for (let i = bag.items.length - 1; i >= 0; i--) {
            const item = bag.items[i];
            if (!IsLimited(item.id) || (expected && (item.id !== expected.id || item.key !== expected.key))) continue;
            const previous = Array.isArray(item.delTime) ? item.delTime.slice(0, item.number) : [];
            const live = previous.filter((time: bigint) => Number(time) > now);
            const missing = Math.max(0, item.number - previous.filter((time: bigint) => Number(time) > 0).length);
            if (live.length === item.number && !missing) continue;
            item.delTime = live.map(BigInt).concat(Deadlines(item.id, missing, now));
            item.number = item.delTime.length;
            if (item.number === 0) {
                bag.items.splice(i, 1);
                bag.capacity = Math.max(0, bag.capacity - 1);
                if (expected) socket.send(CmdID.item.sremoveitem, SRemoveItem.Marshal({ bagType, itemKey: item.key }));
            } else if (expected) {
                socket.send(CmdID.item.sadditem, SAddItem.Marshal({ bagType, data: [item] }));
            }
        }
    }
}
