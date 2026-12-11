import assert from 'node:assert/strict';
import { H, run } from '../harness';

const { q, s, out, start, call, CmdID, I } = H;
const rewards = q('data/common/Battle/Rewards');

run(async () => {
    const config = rewards.GetRewards();
    config.floorDrop.chance = 0;
    config.floorDrop.spread = 0;
    const random = Math.random;
    Math.random = () => 0;
    const regular = rewards.StoryBattleReward(2003, 12003, false);
    assert.deepEqual(regular, {
        playerExp: 115, roleExp: 250, favour: 20, items: [[35002, 1000], [74003, 1]],
    });
    assert.deepEqual(rewards.StoryBattleReward(2435, 10032, false).items, [[35002, 3800], [74001, 1]]);
    assert.deepEqual(rewards.StoryBattleReward(2954, 16035, true), {
        playerExp: 1125, roleExp: 2100, favour: 140, items: [[35002, 11000], [74002, 2]],
    });
    assert.deepEqual(rewards.StoryBattleReward(1187, 10007, true), rewards.BattleRewardById(1187));
    config.floorDrop.chance = 100;
    assert.deepEqual(rewards.StoryBattleReward(2003, 12003, false).items, [[35002, 1000], [74003, 1], [76000, 1]]);
    config.floorDrop.chance = 0;
    const rolls = [0, 0.26, 0.51, 0.76].map(value => {
        Math.random = () => value;
        return rewards.StoryBattleReward(2906, 16004, false).items[1];
    });
    assert.deepEqual(rolls, [[74002, 1], [74001, 1], [76002, 1], [76003, 1]]);
    out('На 6-2 выпадают четыре разных материала, дополнительная добыча отличается от основной, точные награды сохраняются.');

    Math.random = random;
    await start(12003);
    const player = s.userData.PlayerInfo;
    const role = player.Roles.find((entry: any) => entry.id === 75);
    role.goodProgress = 0;
    const lineup = player.Lineups.find((entry: any) => entry.id === 1);
    lineup.roles = [[1, role.id]];
    s.userData.BattleInfo.DungeonInfo.lineupId = lineup.id;
    player.UserInfo.userlevel = 20;
    player.UserInfo.userexp = 0;
    s.inbattletime = Date.now();
    const before = I.GetItemCount(s.userData, 74003);
    const end = q('data/def/battle/sbattleend').default;
    const marshal = end.Marshal.bind(end);
    let result: any;
    end.Marshal = (packet: any) => { result = packet; return marshal(packet); };
    s.send = (code: number, _buf: Buffer) => { if (code === CmdID.battle.sbattleend) assert.ok(result); };

    const fight = (resultCode: number) => call('cbattleend', 'cbattleend', {
        battletype: 3, id: 1011, result: resultCode, statuses: [], enemyStatuses: [], isAssisted: 0,
        operate: {}, stepNum: 0, auto: {}, skills: [], killMonsterNum: [], skillinfo: [],
        versions: [], reconnection: 0, interrupt: 0, totalDamage: 0,
    });
    Math.random = () => 0;
    await fight(1);
    assert.equal(result.playerExp, 115);
    assert.deepEqual(result.roleExp, [[75, 250n]]);
    assert.deepEqual(result.roleGoodExp, [[75, 20]]);
    assert.equal(s.userData.PlayerInfo.UserInfo.userexp, 115);
    assert.equal(s.userData.PlayerInfo.Roles.find((entry: any) => entry.id === 75).goodProgress, 20);
    assert.equal(I.GetItemCount(s.userData, 74003), before + 1);
    await fight(12);
    assert.equal(result.playerExp, 0);
    assert.deepEqual(result.roleExp, [[75, 0n]]);
    assert.deepEqual(result.roleGoodExp, []);
    assert.equal(I.GetItemCount(s.userData, 74003), before + 1);
    Math.random = random;
    out('Итоги победы начисляют опыт аккаунту, опыт и сердца кукле, а также материал. Отступление награды не даёт.');
});
