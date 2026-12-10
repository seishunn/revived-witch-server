import COperateMask from '../../../data/def/activity/coperatemask';
import { OperateMask } from '../../../data/common/Activity/IsleAdventure';

// Isle Adventure: маски на витрине — открыть (1), надеть (2), снять (0)
export default async function(socket: any, rawData: Buffer) {
    const { mask, operate } = COperateMask.Unmarshal(rawData);
    await OperateMask(socket, mask, operate);
};
