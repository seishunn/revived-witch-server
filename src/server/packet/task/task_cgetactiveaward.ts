import CGetActiveAward from '../../../data/def/task/cgetactiveaward';

// награда за порог дневной активности (20/40/60/80/100) — User/DailyTasks.ts
export default async function(socket: any, rawData: Buffer) {
    const { value } = CGetActiveAward.Unmarshal(rawData);
    await require('../../../data/common/User/DailyTasks').GetActiveAward(socket, value);
};
