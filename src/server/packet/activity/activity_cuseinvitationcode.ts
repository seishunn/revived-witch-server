import CUseInvitationCode from '../../../data/def/activity/cuseinvitationcode';

// Invited gift pack (баннер 8): ввести код приглашения — User/Invite.ts
export default async function(socket: any, rawData: Buffer) {
    const { invitationCode } = CUseInvitationCode.Unmarshal(rawData);
    await require('../../../data/common/User/Invite').UseCode(socket, invitationCode);
};
