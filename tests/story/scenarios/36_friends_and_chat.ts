import assert from 'node:assert/strict';
import { H, run } from '../harness';

const { q, CmdID, s, out, start } = H;
const index = require.resolve('../../../src/index');
const accounts: Record<string, any> = {};
require.cache[index] = { loaded: true, exports: { default: { AccountData: accounts } } } as NodeModule;
const F = q('data/common/Friends/Friends');
const { GetItemCount } = q('data/common/Shop/ShopConfig');
const request = async (socket: any, name: string, value: any = {}) => {
    const raw = q('data/def/chat/' + name).default.Marshal(value);
    await q('server/packet/chat/chat_' + name).default(socket, raw);
};

run(async () => {
    await start(13002);
    const progress = q('data/common/Progress/Progress');
    const friendsLevel = progress.FunctionLevel(2);
    assert.ok(!progress.UnlockedFunctions(friendsLevel - 1).includes(3));
    assert.ok(progress.UnlockedFunctions(friendsLevel).includes(3));
    const player = (id: number, friends: number[]) => {
        const user = structuredClone(s.userData);
        user.PlayerInfo.UserInfo.userid = id;
        user.PlayerInfo.Friends = friends.map(userId => ({ userId, identity: F.Identity.FRIEND }));
        accounts[id] = user;
        const packets: [number, Buffer][] = [];
        return { userData: user, packets, send: (cmd: number, data: Buffer) => packets.push([cmd, data]) };
    };
    const a = player(100001, [100002, 100003]);
    const b = player(100002, [100001]);
    const c = player(100003, [100001]);
    F.OnLogin(a);
    F.OnLogin(b);
    const balance = (p: typeof a) => GetItemCount(p.userData, 35009);
    const initial = balance(a);
    const bInitial = balance(b), cInitial = balance(c);
    await request(a, 'clikefriends', { userId: 100002n });
    await request(a, 'clikefriends', { userId: 100002n });
    await request(a, 'clikefriends', { userId: -1n });
    assert.equal(balance(a) - initial, 10);
    assert.ok(F.FriendInfos(a.userData).every((friend: any) => friend.likeStatus === 1));
    assert.equal(b.packets.filter(([cmd]) => cmd === CmdID.chat.snotifyfriendspoint).length, 1);
    await request(b, 'cchargefriendspoint');
    await request(b, 'cchargefriendspoint');
    assert.equal(balance(b) - bInitial, 5);
    F.OnLogin(c);
    await q('server/import/chat/srefreshfriendinfos').default(c);
    assert.ok(c.packets.some(([cmd]) => cmd === CmdID.chat.snotifyfriendspoint));
    await request(c, 'cchargefriendspoint');
    assert.equal(balance(c) - cInitial, 5);
    const now = Date.now;
    Date.now = () => now() + 86400000;
    assert.ok(F.FriendInfos(a.userData).every((friend: any) => friend.likeStatus === 0));
    await request(a, 'clikefriends', { userId: 100002n });
    assert.equal(balance(a) - initial, 15);
    Date.now = now;
    out('Лайки: один за игровой день, массовый лайк пропускает повторы, получатель забирает очки после входа.');

    await request(a, 'cchangesubchannel', { num: 30 });
    await request(b, 'cchangesubchannel', { num: 30 });
    await request(a, 'cchangesubchannel', { num: 31 });
    const reply = a.packets.filter(([cmd]) => cmd === CmdID.chat.schangesubchannel).at(-1);
    assert.equal(q('data/def/chat/schangesubchannel').default.Unmarshal(reply?.[1]).num, 30);
    const messages = (p: typeof a) => p.packets.filter(([cmd]) => cmd === CmdID.chat.ssendchatmsg);
    await request(a, 'csendchatmsg', { channelType: 2, msg: 'Привет из 30-го', hyperlinks: [] });
    assert.equal(messages(a).length, 1);
    assert.equal(messages(b).length, 1);
    assert.equal(messages(c).length, 0);
    assert.deepEqual(messages(a)[0][1], messages(b)[0][1]);
    await request(a, 'csendchatmsg', { channelType: 2, msg: 'Слишком рано', hyperlinks: [] });
    assert.equal(messages(b).length, 1);
    out('Мировой чат: сообщения доставляются внутри выбранного подканала, неверный номер не меняет его.');

    const achievement = q('data/common/User/Achievement').StateOf(b.userData);
    achievement.badges = { 25: 1, 26: 1, 27: 1 };
    achievement.show = [27, 25];
    const profileBadges = async (id: bigint) => {
        await request(a, 'clookotherinfo', { userId: id });
        const reply = a.packets.filter(([cmd]) => cmd === CmdID.chat.slookotherinfo).at(-1);
        assert.ok(reply);
        return q('data/def/chat/slookotherinfo').default.Unmarshal(reply[1]).baseUserData.showBadges;
    };
    assert.deepEqual(await profileBadges(100002n), [27, 25]);
    F.OnOffline(b);
    assert.deepEqual(await profileBadges(100002n), [27, 25]);
    achievement.show = [];
    assert.deepEqual(await profileBadges(100002n), []);
});
