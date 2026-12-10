import { CmdID } from '../../../data/CmdID';
import CLookOtherInfo from '../../../data/def/chat/clookotherinfo';
import SLookOtherInfo from '../../../data/def/chat/slookotherinfo';

// «View Profile» — профиль другого игрока (помощник и показываемые куклы).
// Данные игрока — живые, если он в сети (Friends.ts). Куклы — в формате рейтинга (bean ranking/role):
// снаряжение там — сами предметы (ranking/equipment), а не номера, как в сохранении.
const int = (v: any) => Math.round(Number(v) || 0);
const pairs = (list: any) => (Array.isArray(list) ? list : []).map(([k, v]: any) => [int(k), int(v)] as [number, number]);
const EmptyEntry = () => ({ index: 0, randomId: 0, kind: 0, attr: 0, attrValue: 0, skill: 0 });

function EquipOf(user: any, key: number) {
    const bag = require('../../../data/common/Equip/Equip').EquipBag(user);
    const it = (bag.items || []).find((i: any) => Number(i.key) === Number(key));
    if (!it) return null;
    const x = it.extra || {};
    return {
        itemId: int(it.id), equipType: int(x.equipType), level: int(x.level) || 1, power: int(x.power),
        baseAttr: pairs(x.baseAttr), finalAttr: pairs(x.finalAttr),
        randomEntry: Array.isArray(x.randomEntry) ? x.randomEntry : [],
        skillRandomEntry: x.skillRandomEntry || EmptyEntry(), finalAttrRandomEntry: x.finalAttrRandomEntry || EmptyEntry(),
        range: Array.isArray(x.range) ? x.range : [], recommend: int(x.recommend), stage: int(x.stage),
    };
}
export function RoleForShow(user: any, r: any) {
    const equips: [number, any][] = [];
    for (const [slot, key] of Array.isArray(r.equips) ? r.equips : []) {
        const e = Number(key) > 0 ? EquipOf(user, Number(key)) : null;
        if (e) equips.push([int(slot), e]);
    }
    return {
        id: int(r.id), breakLv: int(r.breakLv), lv: int(r.lv) || 1, properties: pairs(r.properties),
        contractSkill: Array.isArray(r.contractSkill) ? r.contractSkill : [],
        passiveskill: Array.isArray(r.passiveskill) ? r.passiveskill : [],
        equips, evolution: int(r.evolution), curLvBasePro: pairs(r.curLvBasePro), power: int(r.power),
        skin: int(r.skin), specialWeaponLevel: int(r.specialWeaponLevel), runeLevel: int(r.runeLevel),
    };
}

export default async function(socket:any, rawData:Buffer) {
    const client_message = CLookOtherInfo.Unmarshal(rawData);
    const other = require('../../../data/common/Friends/Friends').FindUser(client_message.userId);
    if (!other) {
        console.log(`[Профиль] игрок ${client_message.userId} не найден`);
        return;
    }
    const ui = other.PlayerInfo.UserInfo;
    const roles: any[] = other.PlayerInfo.Roles || [];
    const assets = other.PlayerInfo.AssetsRoleInfo || { supportRole: 0, displayRole: [] };
    const sup = roles.find(r => Number(r.id) === Number(assets.supportRole));
    const display = (assets.displayRole || []).map((id: any) => roles.find(r => Number(r.id) === Number(id))).filter(Boolean).slice(0, 4);

    socket.send(CmdID.chat.slookotherinfo, SLookOtherInfo.Marshal({
        baseUserData: {
            userId: BigInt(ui.userid), userName: String(ui.username || ''), avatarId: int(ui.avatarId), frameId: int(ui.frameId),
            userLv: int(ui.userlevel) || 1, showBadges: [],
        } as any,
        title: String(ui.username || ''), // окно показывает его как имя (Detail/Title/Name)
        introduce: String(ui.introduce || ''),
        support: sup ? { roleId: int(sup.id), roleLv: int(sup.lv) || 1, breakLv: int(sup.breakLv), skin: int(sup.skin) }
                     : { roleId: 0, roleLv: 0, breakLv: 0, skin: 0 },
        display: display.map((r: any) => RoleForShow(other, r)),
        likedNum: int(ui.likedNum),
    }));
};
