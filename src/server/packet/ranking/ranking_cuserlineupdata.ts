// Команда игрока из рейтинга (Evil Return, Rebirth, Path Not Taken, Phantom Mirror, Halloween Carnival): куклы рекорда в их нынешнем виде
import { CmdID } from '../../../data/CmdID';
import CUserLineupData from '../../../data/def/ranking/cuserlineupdata';
import SUserLineupData from '../../../data/def/ranking/suserlineupdata';

export default async function (socket: any, rawData: Buffer) {
    const { uniqueId, rankType, rankId } = CUserLineupData.Unmarshal(rawData);
    let ids: number[] = require('../../../data/common/Activity/BossRush').LineupFor(Number(uniqueId), Number(rankType), String(rankId));
    const user = require('../../../data/common/Friends/Friends').FindUser(Number(uniqueId));
    // рейтинг босса Phantom Mirror of Stars (rankType 1, rankId — этап босса)
    if (!ids.length && Number(rankType) === 1 && user) ids = require('../../../data/common/Activity/StarMirage').LineupFor(user, Number(rankId));
    // рейтинг «повтора» босса Halloween Carnival (rankType 1, rankId — этап 40001417 / 40001418)
    if (!ids.length && Number(rankType) === 1 && user) ids = require('../../../data/common/Activity/Halloween').LineupFor(user, Number(rankId));
    // рейтинг испытаний Summer Echo (rankType 12): куклы лучшего захода
    if (!ids.length && Number(rankType) === 12 && user) ids = require('../../../data/common/Activity/SummerEcho').BestLineup(user);
    // рейтинг арбузов Isle Adventure (rankType 8, rankId — арбуз): куклы рекорда урона
    if (!ids.length && Number(rankType) === 8 && user) ids = require('../../../data/common/Activity/IsleAdventure').LineupFor(user, Number(rankId));
    const { RoleForShow } = require('../chat/chat_clookotherinfo');
    const roles: [number, any][] = [];
    ids.forEach((id, i) => {
        const r = user && (user.PlayerInfo.Roles || []).find((x: any) => Number(x.id) === Number(id));
        if (r) roles.push([i + 1, RoleForShow(user, r)]);
    });
    socket.send(CmdID.ranking.suserlineupdata, SUserLineupData.Marshal({ uniqueId: BigInt(uniqueId), rankType, rankId, lineup: { roles } } as any));
}
