// «Redeem» в магазине «Припасы» (shopgeneralpage.lua → charresolveshopsolddialog.lua) — как в игре:
// у каждой своей куклы камни души сверх нужных до максимальной эволюции (croleevolutioncfg.exclusiveItem "камень_штук"
// для ещё не пройденных уровней) обмениваются на то, что указано у камня в citemattr.resolvegetitem/resolvegetitemnum
// (белые 35011 / золотые 35012 лепестки). Клиент шлёт cquickdecompose2petal без параметров, ответ squickdecompose2petal.
import CItemAttr from '../../excel/item/citemattr.json';
import CRoleItem from '../../excel/item/croleitem.json';
import RoleConfig from '../../excel/role/roleconfig.json';
import CRoleEvolution from '../../excel/role/croleevolutioncfg.json';
import { GetItemCount } from './ShopConfig';

const values = (t: any) => Object.values(t.Data) as any[];
const ItemCfg = new Map<number, any>(values(CItemAttr).map(r => [Number(r.id), r]));
const RoleItemByRole = new Map<number, number>(values(CRoleItem).map(r => [Number(r.roleid), Number(r.id)]));
const RoleCfg = new Map<number, any>(values(RoleConfig).map(r => [Number(r.id), r]));
const Evolutions = values(CRoleEvolution);

// Сколько камней ещё нужно кукле до максимальной эволюции
function NeedForMaxEvolution(role: any): number {
    const type = RoleCfg.get(Number(role.id))?.evolutionType;
    const cur = Number(role.evolution) || 0;
    let n = 0;
    for (const e of Evolutions) if (e.evolutionType === type && cur < e.evolutionLevel) n += Number(String(e.exclusiveItem).split('_')[1]) || 0;
    return n;
}

export async function RedeemSoulStones(socket: any): Promise<number> {
    const user = socket.userData;
    const spend: [number, number][] = [];
    const gain = new Map<number, number>();
    for (const role of user.PlayerInfo.Roles || []) {
        const rec = ItemCfg.get(RoleItemByRole.get(Number(role.id)) || 0);
        for (const stone of (rec?.resolvegetitem || []).map(Number)) {
            if (!stone) continue;
            const extra = GetItemCount(user, stone) - NeedForMaxEvolution(role);
            if (extra <= 0) continue;
            if (spend.some(([id]) => id === stone)) continue;
            spend.push([stone, extra]);
            const sc = ItemCfg.get(stone);
            (sc?.resolvegetitem || []).forEach((id: number, i: number) => {
                if (id) gain.set(Number(id), (gain.get(Number(id)) || 0) + extra * (Number(sc.resolvegetitemnum[i]) || 0));
            });
        }
    }
    if (!spend.length) return 0;
    for (const [id, n] of spend) await require('../Item/UseItem').default(socket, id, n);
    const items = [...gain].filter(([, n]) => n > 0) as [number, number][];
    if (items.length) await require('../Item/AddItem').default(socket, items);
    console.log(`[Магазин] обмен камней душ: ${spend.map(([i, n]) => `${i}x${n}`).join(' ')} → ${items.map(([i, n]) => `${i}x${n}`).join(' ')}`);
    return 1;
}
