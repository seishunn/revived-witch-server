// Adventure Journey: забрать награду за главу — см. data/common/Progress/MainLineReward.ts
import CMainLineReward from '../../../data/def/task/cmainlinereward';
import { Receive } from '../../../data/common/Progress/MainLineReward';

export default async function (socket: any, rawData: Buffer) {
    const { mainLineId } = CMainLineReward.Unmarshal(rawData);
    await Receive(socket, mainLineId);
}
