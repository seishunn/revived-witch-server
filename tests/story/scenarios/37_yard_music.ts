import assert from 'node:assert/strict';
import { H, run } from '../harness';

const { q, s, out, start, CmdID } = H;
const Y = q('data/common/Yard/Yard');
const Music = q('data/common/Yard/Music');
const Progress = q('data/common/Progress/Progress');
const count = (id: number) => q('data/common/Shop/ShopConfig').GetItemCount(s.userData, id);
const request = async (socket: any, name: string, value: any) => {
    await q('server/packet/yard/yard_' + name).default(socket, q('data/def/yard/' + name).default.Marshal(value));
};

run(async () => {
    await start(13002);
    const yard = Y.GetYard(s.userData);
    yard.levels[Y.B.MUSIC] = 1;
    Progress.SetProgress(s.userData, 1);
    const packets: [number, Buffer][] = [];
    s.send = (cmd: number, data: Buffer) => packets.push([cmd, data]);
    const SYardInfo = q('data/def/yard/syardinfo').default;
    const marshalYardInfo = SYardInfo.Marshal.bind(SYardInfo);
    let yardSongs: { id: number; statue: number }[] = [];
    SYardInfo.Marshal = (info: any) => { yardSongs = info.music.songs; return marshalYardInfo(info); };
    await q('server/import/yard/syardinfo').default(s);
    assert.deepEqual(yardSongs.map(song => song.id), [1, 2, 3]);
    await q('server/packet/yard/yard_copenyard').default(s, Buffer.alloc(0));
    assert.equal(yardSongs.length, 0);
    Progress.SetProgress(s.userData, 2);
    Music.OnProgress(s);
    assert.ok(packets.some(([cmd]) => cmd === CmdID.yard.slocksong));
    out('Музыка: доступные композиции приходят по прогрессу без повторных строк.');

    await q('data/common/Item/AddItem').default(s, [[35002, 10000]], true);
    const before = count(35002);
    await request(s, 'cunlocksong', { id: 4 });
    assert.equal(count(35002), before);
    assert.equal(packets.filter(([cmd]) => cmd === CmdID.yard.sunlocksong).length, 0);
    await request(s, 'cunlocksong', { id: 1 });
    await request(s, 'cunlocksong', { id: 1 });
    assert.equal(count(35002), before - 10000);
    assert.equal(packets.filter(([cmd]) => cmd === CmdID.yard.sunlocksong).length, 1);

    const reconnect = { userData: s.userData, send: s.send };
    await request(reconnect, 'copenmusic', { albumId: 101 });
    const music = Music.MusicBean(reconnect, 1);
    assert.deepEqual(music.songs.slice(0, 3), [{ id: 1, statue: 2 }, { id: 2, statue: 1 }, { id: 3, statue: 1 }]);
    const souls = count(35008);
    await request(s, 'cmusiccollectionrewardsget', { musicCollectionRewardsList: [1, 1, 2] });
    await request(s, 'cmusiccollectionrewardsget', { musicCollectionRewardsList: [1] });
    assert.equal(count(35008), souls + 50);
    out('Awakening: открывается за 10 000 маны, сохраняется после повторного входа, первая награда выдаётся один раз.');
});
