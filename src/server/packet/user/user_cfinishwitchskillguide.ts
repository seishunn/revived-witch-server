import CFinishWitchSkillGuide from '../../../data/def/user/cfinishwitchskillguide';

// Окно «Skill unlocked: …» в городе показано (Role/SkillUnlock.ts). Ответа игра не ждёт: список она правит сама
export default async function (socket: any, rawData: Buffer) {
    require('../../../data/common/Role/SkillUnlock').FinishWitchGuide(socket.userData, CFinishWitchSkillGuide.Unmarshal(rawData).skillItemId);
}
