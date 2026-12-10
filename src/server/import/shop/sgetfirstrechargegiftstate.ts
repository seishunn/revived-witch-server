import { SendFirstRechargeState, SendFirstRechargeRedPoint } from '../../../data/common/Shop/PaidShop';

// При входе: состояние наград первого пополнения (+ красная точка, если есть что забрать)
export default async function(socket:any) {
    SendFirstRechargeState(socket);
    SendFirstRechargeRedPoint(socket);
}
