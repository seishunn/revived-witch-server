// Summer Echo: рейтинг испытаний — лучший заход каждого игрока (очки, потом время). Activity/SummerEcho.ts
import { CmdID } from '../../../data/CmdID';
import SSummerChallengeRanking from '../../../data/def/ranking/ssummerchallengeranking';

const Base = (user: any) => {
    const u = user.PlayerInfo.UserInfo;
    return { userId: u.userid, userName: u.username, avatarId: u.avatarId, frameId: u.frameId, userLv: u.userlevel, showBadges: [], spiritvip: 0, iplocaladdr: '' };
};
const Panel = (r: any) => ({
    passTime: BigInt(Math.round(Number(r?.passTime) || 0)), power: 0, score: Number(r?.score) || 0,
    roleIdList: r?.roleIdList || [], roleLvList: r?.roleLvList || [], roleBreakList: r?.roleBreakList || [],
    roleSkinList: r?.roleSkinList || [], runeLevelList: r?.runeLevelList || [],
});

export default async function (socket: any, rawData: Buffer) {
    const list = require('../../../data/common/Activity/SummerEcho').RankingEntries();
    const ranking = list.map((e: any, i: number) => ({ rank: i + 1, undrPanelData: Panel(e.rec), baseUserData: Base(e.user) }));
    const myId = String(socket.userData.PlayerInfo.UserInfo.userid);
    const mine = ranking.find((r: any) => String(r.baseUserData.userId) === myId);
    SSummerChallengeRanking.DefaultData.ranking = [];
    socket.send(CmdID.ranking.ssummerchallengeranking, SSummerChallengeRanking.Marshal({
        personRank: mine || { rank: 0, undrPanelData: Panel(null), baseUserData: Base(socket.userData) },
        ranking,
    } as any));
}
