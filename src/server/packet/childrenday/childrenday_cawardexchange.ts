import CAwardExchange from '../../../data/def/activity/childrenday/cawardexchange';

// Summer Breeze: обмен Cicada Slough на товар (Activity/SummerBreeze.ts)
export default async function (socket: any, rawData: Buffer) {
    const { node } = CAwardExchange.Unmarshal(rawData);
    await require('../../../data/common/Activity/SummerBreeze').ExchangeItem(socket, Number(node));
}
