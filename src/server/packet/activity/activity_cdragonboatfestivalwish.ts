// Secret Stroll: копилки «Secret Wish» (клиент спрашивает, получив sdragonboatfestivalinfo) — Activity/SecretStroll.ts
export default async function (socket: any, _rawData: Buffer) {
    const SS = require('../../../data/common/Activity/SecretStroll');
    const { IsEventOpen } = require('../../../data/common/Activity/Events');
    if (IsEventOpen(SS.BANNER)) SS.SendWish(socket);
}
