import assert from 'node:assert/strict';
import { H, run } from '../harness';

const { q, s, out, start, CmdID } = H;
const index = require.resolve('../../../src/index');
const accounts: Record<string, any> = {};
require.cache[index] = { loaded: true, exports: { default: { AccountData: accounts } } } as NodeModule;
const request = async (group: string, name: string, value: any) => {
    const raw = q(`data/def/${group}/${name}`).default.Marshal(value);
    await q(`server/packet/${group}/${group}_${name}`).default(s, raw);
};

run(async () => {
    await start(13002);
    let time = Date.now();
    Date.now = () => time;
    const { GetItemCount } = q('data/common/Shop/ShopConfig');
    const balance = (id: number) => GetItemCount(s.userData, id);
    const packets: [number, Buffer][] = [];
    s.send = (code: number, buf: Buffer) => packets.push([code, buf]);
    const give = (items: [number, number][]) => q('data/common/Item/AddItem').default(s, items, true);

    const settings = q('admin/SettingsFile');
    const readSettings = settings.ReadSettings;
    settings.ReadSettings = (name: string) => name === 'redeem_codes.json' ? { TEST: { items: [[35002, 17]] } } : readSettings(name);
    const Mail = q('data/common/Mail/Mail');
    const originalMailCount = Mail.MailBox(s.userData).length;
    await request('common', 'cuseredeemcode', { code: ' test ' });
    await request('common', 'cuseredeemcode', { code: 'TEST' });
    assert.equal(Mail.MailBox(s.userData).length, originalMailCount + 1);
    assert.deepEqual(Mail.MailBox(s.userData).at(-1).items, [[35002, 17]]);

    const reporterId = s.userData.PlayerInfo.UserInfo.userid;
    const target = structuredClone(s.userData);
    target.PlayerInfo.UserInfo.userid = Number(reporterId) + 1;
    accounts.other = target;
    const context = JSON.stringify({ userId: 0, reportId: target.PlayerInfo.UserInfo.userid, type: 2, reportStr: 'Test' });
    await request('user', 'calarm', { context });
    await request('user', 'calarm', { context });
    const reports = s.userData.PlayerInfo.UserInfo.playerReports;
    assert.equal(reports.length, 1);
    assert.equal(reports[0].targetId, target.PlayerInfo.UserInfo.userid);
    assert.ok(packets.some(([id]) => id === CmdID.user.salarm));
    out('Код отправляет награду одним письмом, жалоба сохраняется один раз.');

    const letter = Mail.PutMail(s, { title: 'Survey', content: 'Test', questId: 1, items: [[35002, 5]] });
    const mana = balance(35002);
    await Mail.Receive(s, [letter.uniqueId]);
    assert.equal(balance(35002), mana);
    const survey = (answer: string) => request('mail', 'ccommitquest', { uniqueId: BigInt(letter.uniqueId), answer, validate: 1 });
    await survey('13@1;');
    assert.equal(balance(35002), mana);
    await survey('1@1;13@3;');
    await survey('1@1;13@3;');
    assert.equal(balance(35002), mana + 5);
    assert.equal(letter.surveyAnswer, '1@1;13@3;');
    out('Награда опроса выдаётся один раз после подходящего ответа.');

    const expiry = q('data/common/Item/LimitedItems');
    await give([[31036, 1]]);
    time += 60_000;
    await give([[31036, 2]]);
    time += 7 * 86_400_000 - 60_000;
    assert.equal(balance(31036), 2);
    await request('item', 'cupdatelimiteditems', { itemId: 31036, itemKey: 31036 });
    assert.equal(balance(31036), 2);
    q('data/common/Spirit/Spirit').UpdateSpirit(s.userData);
    const spirit = s.userData.PlayerInfo.SpiritInfo.spirit;
    await request('user', 'cuseconsumableitem', { itemIds: [31036, 35008] });
    assert.equal(balance(31036), 1);
    assert.equal(s.userData.PlayerInfo.SpiritInfo.spirit, spirit + 20);
    time += 60_000;
    expiry.Update(s);
    assert.equal(balance(31036), 0);
    out('Просроченная единица удаляется, действующая восстанавливает энергию.');

    const Sign = q('data/common/Activity/SignIn');
    s.userData.PlayerInfo.UserInfo.lastSignInAt = time - 15 * 86_400_000;
    Sign.CheckIn(s.userData);
    Sign.CheckIn(s.userData);
    const state = s.userData.PlayerInfo.UserInfo.signIn[8004];
    assert.equal(state.days, 1);
    await Sign.Receive(s, 8004);
    await Sign.Receive(s, 8004);
    assert.deepEqual(state.received, [1]);
    out('После перерыва открывается первый день наград за возвращение.');
});
