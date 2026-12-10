import { CmdID } from '../../../data/CmdID';
import CDailyTaskForAccept from '../../../data/def/task/cdailytaskforaccept';

export default async function(socket:any, rawData:Buffer) { 
    const client_message= CDailyTaskForAccept.Unmarshal(rawData);

    require('../../../data/common/User/DailyTasks').SendList(socket); // ежедневные задания — User/DailyTasks.ts
};

