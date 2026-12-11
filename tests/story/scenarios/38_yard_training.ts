import assert from 'node:assert/strict';
import { H, run } from '../harness';

const { q, s, out, start, CmdID } = H;
const Y = q('data/common/Yard/Yard');
const Training = q('data/common/Yard/Training');
const courses = q('data/excel/courtyard/clighttrainingcourse.json').Data;
const count = (id: number) => q('data/common/Shop/ShopConfig').GetItemCount(s.userData, id);
const give = (items: [number, number][]) => q('data/common/Item/AddItem').default(s, items, true);
const request = async (socket: any, name: string, value: any) => {
    await q('server/packet/yard/yard_' + name).default(socket, q('data/def/yard/' + name).default.Marshal(value));
};

run(async () => {
    await start(13002);
    const yard = Y.GetYard(s.userData);
    yard.levels[Y.B.TRAIN] = 1;
    Math.random = () => 0;
    let now = Date.now();
    Date.now = () => now;
    const packets: [number, Buffer][] = [];
    s.send = (code: number, buf: Buffer) => packets.push([code, buf]);
    const sent = (code: number) => packets.filter(([id]) => id === code);
    const room = () => Training.TrainRoomBean(s.userData);
    const role = s.userData.PlayerInfo.Roles[0];
    role.lv = 1;
    role.exp = 0n;
    const course = courses.find((entry: any) => entry.id === room().trainList[0].id);
    assert.equal(room().trainList.length, 3);

    await give([[course.lightcostitem, course.lightcostnum * 3]]);
    const light = count(course.lightcostitem);
    await request(s, 'cstarttrain', { index: 0, roleId: role.id });
    await request(s, 'cstarttrain', { index: 1, roleId: role.id });
    assert.equal(count(course.lightcostitem), light - course.lightcostnum);
    assert.equal(sent(CmdID.yard.sstarttrain).length, 1);
    const duration = course.trainingtime * 60_000;
    assert.equal(room().trainList[0].leftTime, BigInt(duration));
    await request(s, 'ccompletetrain', { index: 0 });
    assert.equal(sent(CmdID.yard.scompletetrain).length, 0);

    now += duration - 500;
    const reconnect = { userData: s.userData, send: s.send };
    const Def = q('data/def/yard/syardinfo').default;
    const marshal = Def.Marshal.bind(Def);
    let trainRoom: ReturnType<typeof room>;
    Def.Marshal = (info: any) => { trainRoom = info.trainRoom; return marshal(info); };
    await q('server/import/yard/syardinfo').default(reconnect);
    assert.equal(trainRoom!.trainList[0].leftTime, 500n);
    await request(reconnect, 'carrivetraintime', { index: 0 });
    assert.equal(room().trainList[0].status, 2);
    now += 500;
    await request(reconnect, 'carrivetraintime', { index: 0 });
    assert.equal(room().trainList[0].status, 3);
    await request(reconnect, 'ccompletetrain', { index: 0 });
    await request(reconnect, 'ccompletetrain', { index: 0 });
    assert.equal(sent(CmdID.yard.scompletetrain).length, 1);
    assert.ok(role.lv > 1 || role.exp > 0);
    assert.equal(room().trainList[0].status, 1);
    out('Запуск, таймер после повторного входа и опыт за завершение проверены.');

    await request(s, 'cstarttrain', { index: 0, roleId: role.id });
    await request(s, 'cstoptrain', { index: 0 });
    assert.equal(room().trainList[0].roleId, 0);
    assert.equal(count(course.lightcostitem), light - course.lightcostnum * 2);

    role.lv = 100;
    await request(s, 'cstarttrain', { index: 0, roleId: role.id });
    now += duration;
    const mana = count(35002);
    await request(s, 'ccompletetrain', { index: 0 });
    assert.equal(count(35002) - mana, Math.floor(course.trainingexpgain * 0.25));
    assert.equal(sent(CmdID.yard.scompletetrain).length, 2);
    out('При отмене свет не возвращается, на пределе уровня выдаётся мана.');
});
