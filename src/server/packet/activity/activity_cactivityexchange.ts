import CActivityExchange from '../../../data/def/activity/cactivityexchange';

// Обмен событий сбора: Egg Collection (12002, яйца на призы, сдать остаток) — Activity/EggCollection.ts,
// Secret Stroll (35001, «Make a Wish» / «Redeem for Mana») — Activity/SecretStroll.ts
export default async function (socket: any, rawData: Buffer) {
    const { activityId, exchangeNum, exchangeType } = CActivityExchange.Unmarshal(rawData);
    const SS = require('../../../data/common/Activity/SecretStroll');
    if (Number(activityId) === SS.ACT_ID) { await SS.Exchange(socket, Number(exchangeNum), Number(exchangeType)); return; }
    await require('../../../data/common/Activity/EggCollection').Exchange(socket, Number(activityId), Number(exchangeNum), Number(exchangeType));
}
