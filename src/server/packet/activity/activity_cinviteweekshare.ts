// Witch's Invitation: награда за «поделиться» раз в неделю — User/Invite.ts
export default async function(socket: any, rawData: Buffer) { await require('../../../data/common/User/Invite').WeekShare(socket); };
