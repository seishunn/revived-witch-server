import { Fetch } from '../../../data/common/Activity/LimitedFund';

// Limited-time Fund: забрать сегодняшние алмазы
export default async function(socket: any, rawData: Buffer) {
    await Fetch(socket);
};
