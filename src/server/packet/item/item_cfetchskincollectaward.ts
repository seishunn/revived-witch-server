import CFetchSkinCollectAward from '../../../data/def/item/cfetchskincollectaward';
import { FetchCollectAward } from '../../../data/common/Role/Skins';

export default async function(socket:any, rawData:Buffer) {
    const { taskId } = CFetchSkinCollectAward.Unmarshal(rawData);
    await FetchCollectAward(socket, taskId);
};
