import assert from 'node:assert/strict';
import { H, run } from '../harness';

const { s, P, SI, I, q, call, ev, start, out } = H;
const rewards = q('data/common/Battle/Rewards');
const itemTable = q('data/excel/item/citemattr.json').Data;
const { PassZone } = q('server/packet/battle/battle_ccompletezone');
const { HasUnlockedWithItem, Unlock } = q('data/common/Progress/SideQuest');
const { StartTask, B } = q('data/common/Yard/Yard');
const seedIds = [31083, 31085, 31087];
const count = (id: number) => I.GetItemCount(s.userData, id);
const inventory = () => s.userData.PlayerInfo.Bags;
const info = () => s.userData.PlayerInfo.UserInfo;

async function reset(progress: number) {
    await start(12025);
    P.SetProgress(s.userData, progress);
    delete info().sideQuests;
    delete info().yard;
    info().storyItemsGiven = [];
    for (const [, bag] of inventory()) {
        bag.items = bag.items.filter((item: any) => ![35008, ...seedIds, 31091].includes(item.id));
    }
}

run(async () => {
    for (const floor of P.Floors) {
        const items = rewards.TableFloorItems(floor.id);
        assert(items.length && items.every(([id, amount]: [number, number]) => itemTable[id] && amount > 0));
    }
    out('Табличные награды за первое прохождение:', P.Floors.length);

    await reset(16);
    const bagPackets: { bagType: number; data: { id: number }[] }[] = [];
    const codec = q('data/def/item/sadditem').default;
    const marshal = codec.Marshal;
    codec.Marshal = (packet: any) => {
        bagPackets.push(packet);
        return marshal(packet);
    };
    try {
        const report = await PassZone(s, 12025);
        assert(report.some((item: any) => item.id === 31083));
        assert.equal(count(31083), 1);
        assert.equal(count(31091), 1);
        for (const id of [35008, 31083, 31091]) {
            const [bag] = inventory().find(([, b]: any) => b.items.some((item: any) => item.id === id));
            assert(bagPackets.some(p => p.bagType === bag && p.data.some(item => item.id === id)));
            assert(!bagPackets.some(p => p.bagType !== bag && p.data.some(item => item.id === id)));
        }
    } finally {
        codec.Marshal = marshal;
    }

    P.SetProgress(s.userData, 40);
    await call('ccompletezone', 'ccompletezone', { floorId: 13035, outPoint: 1 });
    assert.equal(count(31085), 1);
    P.SetProgress(s.userData, 66);
    await PassZone(s, 14038);
    assert.equal(count(31087), 1);
    assert.deepEqual(await PassZone(s, 14038), []);
    out('Первое прохождение и обновление сумок:', '2-13, 3-18, 4-20');

    await reset(16);
    await SI.GrantPassed(s);
    assert.deepEqual([...seedIds, 31091].map(count), [0, 0, 0, 0]);
    P.SetProgress(s.userData, 67);
    await SI.GrantPassed(s);
    await SI.GrantPassed(s);
    assert.deepEqual([...seedIds, 31091].map(count), [1, 1, 1, 1]);

    await q('data/common/Item/AddItem').default(s, [[35014, 100]], true);
    assert.equal(await StartTask(s, B.TREE), null);
    assert.equal(await Unlock(s, 101), true);
    assert(HasUnlockedWithItem(s.userData, 31091));
    info().storyItemsGiven = [];
    await SI.GrantPassed(s);
    assert.deepEqual([...seedIds, 31091].map(count), [0, 1, 1, 0]);
    out('Старые сохранения:', 'недостающее восстановлено один раз, потраченное не возвращается');

    await start(12012);
    delete H.T.States(s.userData)[20002];
    info().openedBoxes = [44];
    info().finishedEvents = [];
    info().storyItemsGiven = [];
    for (const [, bag] of inventory()) bag.items = bag.items.filter((item: any) => item.id !== 20010);
    await ev(100205);
    await SI.GrantPassed(s);
    assert.equal(count(20010), 1);
    out('Сборник песен:', 'выдаётся после принятия задания, если сундук уже открыт');
});
