import CReceiveInvitationReward from '../../../data/def/activity/creceiveinvitationreward';

// Witch's Invitation: забрать награду за приглашённых — User/Invite.ts
export default async function(socket: any, rawData: Buffer) {
    const { rewardID } = CReceiveInvitationReward.Unmarshal(rawData);
    await require('../../../data/common/User/Invite').ReceiveReward(socket, rewardID);
};
