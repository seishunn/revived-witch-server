// Witch's Invitation: награды за приглашённых — User/Invite.ts
export default async function(socket: any, rawData: Buffer) { require('../../../data/common/User/Invite').SendRewards(socket); };
