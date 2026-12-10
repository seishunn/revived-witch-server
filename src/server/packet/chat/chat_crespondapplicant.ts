import CRespondApplicant from '../../../data/def/chat/crespondapplicant';

// Друзья — data/common/Friends/Friends.ts
export default async function (socket: any, rawData: Buffer) {
    const m = CRespondApplicant.Unmarshal(rawData);
    require('../../../data/common/Friends/Friends').RespondApplicant(socket, m.userId, Number(m.result) === 1);
}
