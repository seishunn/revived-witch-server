import CActTimeRefresh from '../../../data/def/activity/cacttimerefresh';

// Клиент: время сбора события вышло — переспрашивает (Egg Collection: sgetmidautumninfo) — Activity/EggCollection.ts
export default async function (socket: any, rawData: Buffer) {
    const { activityId } = CActTimeRefresh.Unmarshal(rawData);
    const EC = require('../../../data/common/Activity/EggCollection');
    if (Number(activityId) === EC.ACT_ID) EC.Send(socket);
    else console.log(`[События] cacttimerefresh ${activityId}: не поддерживается`);
}
