// «Трофеи» этажа (окно Trophies в конце этажа, dungeon/dungeonaccountdialog) — как ждёт игра:
// всё, что игрок получил на этаже (бои, сундуки), сервер копит и отдаёт в scompletezone:
//   money         — {id: количество} валюты (мана 35002, алмазы 35001): «Obtained» внизу окна;
//   exploreAwards — остальные предметы (iteminfo), ячейками.
// Копилка сбрасывается при входе на этаж (centerdungeon) и после завершения этажа.
const MONEY = new Set([35001, 35002, 35003]);

interface Loot { money: Map<number, number>; items: any[] }
const Of = (socket: any): Loot => (socket.floorLoot ||= { money: new Map(), items: [] });

export function Reset(socket: any) { socket.floorLoot = { money: new Map(), items: [] }; }

// items — [[id, n]] (для валюты), infos — iteminfo из AddItem (для остального)
export function Add(socket: any, items: [number, number][], infos: any[]) {
    const l = Of(socket);
    for (const [id, n] of items || []) if (MONEY.has(Number(id))) l.money.set(Number(id), (l.money.get(Number(id)) || 0) + Number(n));
    for (const i of infos || []) {
        if (MONEY.has(Number(i.id))) continue;
        const same = Number(i.itemtype) !== 2 && l.items.find(x => x.id === i.id && x.itemtype === i.itemtype && x.bagtype === i.bagtype);
        if (same) same.number = Number(same.number) + Number(i.number);
        else l.items.push({ ...i, number: Number(i.number) });
    }
}

// Запись в список трофеев во время этажа (кнопка в HUD, dungeon/dungeonconquestdialog): way 1 — сундук, 2 — бой, 4 — земля
export function Record(socket: any, way: number, items: [number, number][]) {
    const records = (items || []).filter(([id, n]) => id > 0 && n > 0).map(([id, n]) => ({ id: Number(id), key: 0, num: Number(n), way }));
    if (!records.length) return;
    const def = require('../../def/battle/srecordexploreaward').default;
    def.DefaultData.records = [];
    socket.send(require('../../CmdID').CmdID.battle.srecordexploreaward, def.Marshal({ records } as any));
}

export function Take(socket: any): { money: [number, bigint][]; exploreAwards: any[] } {
    const l = Of(socket);
    Reset(socket);
    return { money: [...l.money.entries()].map(([id, n]) => [id, BigInt(n)]), exploreAwards: l.items };
}
