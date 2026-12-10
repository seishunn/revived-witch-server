import { CmdID } from '../../../data/CmdID';
import SQuickDecompose2Petal from '../../../data/def/shop/squickdecompose2petal';
import { RedeemSoulStones } from '../../../data/common/Shop/Redeem';

// «Redeem» в «Припасах»: лишние камни душ → лепестки (Shop/Redeem.ts)
export default async function(socket:any, rawData:Buffer) {
    const result = await RedeemSoulStones(socket);
    socket.send(CmdID.shop.squickdecompose2petal, SQuickDecompose2Petal.Marshal({ result }));
};
