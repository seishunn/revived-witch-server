// Мебель в сумке мебели (6): каждый предмет — отдельная запись со своим ключом и количеством 1.
// Игра ставит мебель в домике по ключу, поэтому «стопка» из нескольких одинаковых предметов
// дала бы поставить только один из них.
import { CmdID } from '../../CmdID';
import SAddItem from '../../def/item/sadditem';
import { EmptyItemExtra } from '../Equip/Equip';
import FurnitureData from './client_furniture.json'; // из таблиц клиента: tools/export_furniture.py

export const FURNITURE_BAG = 6;
const FIRST_KEY = 1000001;

const furnitureIds = new Set<number>((FurnitureData as any).furniture.map((f: any) => f.id));
export function IsFurnitureId(id: number) { return furnitureIds.has(Number(id)); }

function Bag(user: any) {
    let entry = user.PlayerInfo.Bags.find(([t]: any) => t === FURNITURE_BAG);
    if (!entry) { entry = [FURNITURE_BAG, { capacity: 0, items: [] }]; user.PlayerInfo.Bags.push(entry); }
    return entry[1];
}

// Разложить старые «стопки» мебели на отдельные предметы (на месте)
export function SplitStacks(user: any) {
    const bag = Bag(user);
    let next = Math.max(FIRST_KEY - 1, ...bag.items.map((i: any) => Number(i.key) || 0)) + 1;
    const extra: any[] = [];
    for (const it of bag.items) {
        const n = Number(it.number) || 1;
        for (let i = 1; i < n; i++) extra.push({ ...it, key: next++, number: 1, delTime: [], extra: EmptyItemExtra() });
        it.number = 1;
    }
    bag.items.push(...extra);
    bag.capacity = bag.items.length;
    return extra.length;
}

// Добавить мебель: [[id, кол-во]]. Возвращает сведения для окна «Получено».
export function AddFurniture(socket: any, list: [number, number][]) {
    const bag = Bag(socket.userData);
    SplitStacks(socket.userData);
    let next = Math.max(FIRST_KEY - 1, ...bag.items.map((i: any) => Number(i.key) || 0)) + 1;
    const added: any[] = [], infos: any[] = [];
    for (const [id, num] of list) {
        for (let i = 0; i < num; i++) {
            const it = { id, itemtype: 1, flags: 0, key: next++, position: 0, number: 1, delTime: [], extra: EmptyItemExtra() };
            bag.items.push(it);
            added.push(it);
        }
        if (num > 0) infos.push({ gain: 0, id, itemtype: 1, bagtype: FURNITURE_BAG, number: num, delTime: [] });
    }
    bag.capacity = bag.items.length;
    if (added.length && !socket.offline) {
        SAddItem.DefaultData.data = [];
        socket.send(CmdID.item.sadditem, SAddItem.Marshal({ bagType: FURNITURE_BAG, data: added } as any));
    }
    return infos;
}
