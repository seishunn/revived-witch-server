import { CmdID } from '../../CmdID';
import SShopPoints from '../../def/good/sshoppoints';
import SAddShopPoints from '../../def/good/saddshoppoints';
import SReceiveShopPointReward from '../../def/good/sreceiveshoppointreward';
import rewards from '../../excel/recharge/crechargerewards.json';

const tiers = rewards.Data;
const maxPoints = tiers[tiers.length - 1].totalExperience;

function State(user: any): { total: number; claimed: number[] } {
    return user.PlayerInfo.UserInfo.shopPoints ??= { total: 0, claimed: [] };
}

export function Send(socket: any) {
    const { total, claimed } = State(socket.userData);
    const level = tiers.filter(tier => total >= tier.totalExperience).length;
    const score = total - (tiers[level - 1]?.totalExperience ?? 0);
    socket.send(CmdID.good.sshoppoints, SShopPoints.Marshal({ level, score, totalScore: total, reward: claimed }));
    socket.shopPointsSent = true;
}

// На этом сервере одна сотая отображаемой цены пополнения даёт один балл.
export function AddForTopUp(socket: any, priceInCents: number) {
    const state = State(socket.userData);
    const added = Math.min(priceInCents, maxPoints - state.total);
    if (added <= 0) return;
    if (!socket.shopPointsSent) Send(socket);
    state.total += added;
    socket.send(CmdID.good.saddshoppoints, SAddShopPoints.Marshal({ addScore: added }));
}

export async function Claim(socket: any, id: number) {
    const state = State(socket.userData);
    const tier = tiers.find(reward => reward.id === id);
    if (!tier || state.total < tier.totalExperience || state.claimed.includes(id)) return;

    if (!socket.shopPointsSent) Send(socket);
    state.claimed.push(id);
    await require('./PaidShop').GiveItems(socket, tier.items.map((item, index) => [item, tier.amount[index]]));
    socket.send(CmdID.good.sreceiveshoppointreward, SReceiveShopPointReward.Marshal({ id }));
}
