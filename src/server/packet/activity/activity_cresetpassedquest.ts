import CResetPassedQuest from '../../../data/def/activity/cresetpassedquest';

// Intangible Memory: пройденную историю начать заново (Progress/SideQuest.ts)
export default async function(socket:any, rawData:Buffer) {
    require('../../../data/common/Progress/SideQuest').Reset(socket, CResetPassedQuest.Unmarshal(rawData).resetID);
};
