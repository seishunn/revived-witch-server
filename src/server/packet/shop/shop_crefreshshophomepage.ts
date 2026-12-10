import { SendHome } from '../../../data/common/Shop/HotDeals';

// «Hot Deals»: обновить страницу (игра просит, когда кончается срок карточки)
export default async function(socket: any, rawData: Buffer) {
    SendHome(socket);
};
