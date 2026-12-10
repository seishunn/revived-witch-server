import CReceiveAchieveLevelAward from '../../../data/def/task/creceiveachievelevelaward';

// «Получить» награду уровня достижений — data/common/User/Achievement.ts
export default async function(socket:any, rawData:Buffer) {
    const m = CReceiveAchieveLevelAward.Unmarshal(rawData);
    await require('../../../data/common/User/Achievement').LevelAward(socket, Number(m.level));
};
