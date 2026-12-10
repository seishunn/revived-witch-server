import CGetFirstRechargeGift from '../../../data/def/shop/cgetfirstrechargegift';
import { ClaimFirstRecharge } from '../../../data/common/Shop/PaidShop';

export default async function(socket:any, rawData:Buffer) {
    const { gainGiftID } = CGetFirstRechargeGift.Unmarshal(rawData);
    await ClaimFirstRecharge(socket, gainGiftID);
};
