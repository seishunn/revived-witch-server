import { SendFirstRechargeState } from '../../../data/common/Shop/PaidShop';

// Окно «первое пополнение» спрашивает, что уже можно забрать
export default async function(socket:any, rawData:Buffer) {
    SendFirstRechargeState(socket);
};
