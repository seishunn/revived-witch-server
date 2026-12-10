// «Attribute Intensification» (素体进阶) — как в игре (dialog/character/runeadvancement/*, справка 702148):
//  • 4 эмблемы (croleadvancedbase, heraldryPoint 1…4), уровни 0…50; повышение — зельем runesUpItem × runesUpItemNum
//    текущего уровня; бонус к характеристике heraldryAttribute = heraldryNum[профессия куклы];
//  • на уровнях 10/20/30/40 (heraldryLimit) эмблема упирается в предел, пока все 4 не дойдут до него;
//  • руна (croleadvancedrunes, по профессии) 0…5 сама растёт на 1 за каждые +10 у всех эмблем,
//    увеличивает бонусы эмблем на heraldryAttributeUP % и даёт навыки в бою (unlockRunesSkill);
//  • протоколы: copenruneadvanced → sopenruneadvanced {roleId, baseRune [[эмблема, уровень]]},
//    crunelevelup {roleId, runeId=эмблема} → sopenruneadvanced (+ sprofessionrune, если руна выросла);
//    cdustsynthesis {dustId (croleadvanceditemexchange), num — сколько получить}: 3 зелья → 1 зелье выше.
//  Уровни эмблем хранятся у куклы: role.baseRune = [ур1, ур2, ур3, ур4] (Roles сохраняются целиком).
import { CmdID } from '../../CmdID';
import CBase from '../../excel/role/croleadvancedbase.json';
import CRunes from '../../excel/role/croleadvancedrunes.json';
import CExchange from '../../excel/role/croleadvanceditemexchange.json';
import RoleConfig from '../../excel/role/roleconfig.json';

const rows = (t: any) => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data)) as any[];
const EMBLEMS = [1, 2, 3, 4];
const MAX_RUNE = 5;
const Base = new Map<string, any>(rows(CBase).map(r => [`${r.heraldryPoint}:${r.heraldrylv}`, r]));
const Runes = new Map<string, any>(rows(CRunes).map(r => [`${r.runesType}:${r.runeslv}`, r]));
const Exchange = new Map<number, any>(rows(CExchange).map(r => [Number(r.id), r]));
const Vocation = new Map<number, number>(rows(RoleConfig).map(r => [Number(r.id), Number(r.vocation) || 1]));
const ATK = 30, MAGIC_ATK = 40; // у кукол физ. и маг. атака одинаковые (как в BuildProperties)

const RoleOf = (user: any, roleId: number) => (user.PlayerInfo.Roles || []).find((r: any) => Number(r.id) === roleId);

export function Levels(role: any): number[] {
    if (!Array.isArray(role.baseRune) || role.baseRune.length !== EMBLEMS.length) role.baseRune = EMBLEMS.map(() => 0);
    return role.baseRune;
}
const RuneLevelOf = (lv: number[]) => Math.min(MAX_RUNE, Math.floor(Math.min(...lv) / 10));

// Прибавка к характеристикам от эмблем (с учётом руны)
export function RuneBonus(role: any): [number, number][] {
    if (!Array.isArray(role.baseRune)) return [];
    const voc = Vocation.get(Number(role.id)) || 1;
    const up = Number(Runes.get(`${voc}:${Number(role.runeLevel) || 0}`)?.heraldryAttributeUP) || 0;
    const out: [number, number][] = [];
    role.baseRune.forEach((lv: number, i: number) => {
        const rec = Base.get(`${EMBLEMS[i]}:${lv}`);
        const val = Math.floor((Number(rec?.heraldryNum?.[voc - 1]) || 0) * (100 + up) / 100);
        if (!rec || !val) return;
        out.push([Number(rec.heraldryAttribute), val]);
        if (Number(rec.heraldryAttribute) === ATK) out.push([MAGIC_ATK, val]);
    });
    return out;
}

// Навыки руны в бою (fighter.runeSkill)
export function RuneSkills(role: any): number[] {
    const voc = Vocation.get(Number(role?.id)) || 1, lv = Number(role?.runeLevel) || 0;
    const out: number[] = [];
    for (let i = 1; i <= lv; i++) {
        const s = Number(Runes.get(`${voc}:${i}`)?.unlockRunesSkill) || 0;
        if (s) out.push(s);
    }
    return out;
}

function SendOpen(socket: any, role: any) {
    socket.send(CmdID.login.sopenruneadvanced, require('../../def/login/sopenruneadvanced').default.Marshal({
        roleId: Number(role.id), baseRune: Levels(role).map((lv, i) => [EMBLEMS[i], lv] as [number, number]),
    }));
}

function RefreshProperties(socket: any, role: any) {
    const BuildProperties = require('./BuildProperties').default;
    const { RoleBonus, WithBonus } = require('../Equip/Equip');
    const cfg = rows(RoleConfig).find(r => Number(r.id) === Number(role.id));
    const { nowProperties } = BuildProperties(cfg, role);
    role.properties = WithBonus(nowProperties, RoleBonus(socket.userData, role));
    socket.send(CmdID.login.sroleupdateproperties, require('../../def/login/sroleupdateproperties').default.Marshal({ roleId: Number(role.id), properties: role.properties }));
}

export function Open(socket: any, roleId: number) {
    const role = RoleOf(socket.userData, roleId);
    if (!role) return;
    SendOpen(socket, role);
}

export async function LevelUp(socket: any, roleId: number, emblem: number) {
    let role = RoleOf(socket.userData, roleId);
    const idx = EMBLEMS.indexOf(emblem);
    if (!role || idx < 0) return;
    const lv = Levels(role);
    const cur = lv[idx];
    const rec = Base.get(`${emblem}:${cur}`), next = Base.get(`${emblem}:${cur + 1}`);
    const { GetItemCount } = require('../Shop/ShopConfig');
    let why = '';
    if (!rec || !next) why = 'максимальный уровень';
    else if (Number(rec.heraldryLimit) && lv.some(l => l < cur)) why = `предел ${cur}: остальные эмблемы ещё не дошли`;
    else if (GetItemCount(socket.userData, Number(rec.runesUpItem)) < Number(rec.runesUpItemNum)) why = 'не хватает зелий';
    if (why) {
        console.log(`[Усиление] кукла ${roleId}, эмблема ${emblem} (ур. ${cur}): ${why}`);
        SendOpen(socket, role);
        return;
    }
    if (Number(rec.runesUpItemNum) > 0) await require('../Item/UseItem').default(socket, Number(rec.runesUpItem), Number(rec.runesUpItemNum));
    role = RoleOf(socket.userData, roleId); // UseItem может заменить userData
    const levels = Levels(role);
    levels[idx] = cur + 1;
    const rune = RuneLevelOf(levels);
    const runeUp = rune > (Number(role.runeLevel) || 0);
    if (runeUp) role.runeLevel = rune;
    console.log(`[Усиление] кукла ${roleId}: эмблема ${emblem} → ур. ${cur + 1}${runeUp ? `, руна → ур. ${rune}` : ''}`);
    RefreshProperties(socket, role);
    if (runeUp) socket.send(CmdID.login.sprofessionrune, require('../../def/login/sprofessionrune').default.Marshal({ roleId, professionRune: rune }));
    SendOpen(socket, role);
}

// Обмен зелий: 3 младших → 1 старшее (num — сколько старших получить)
export async function DustSynthesis(socket: any, dustId: number, num: number) {
    const rec = Exchange.get(dustId);
    if (!rec || !(num > 0)) return;
    const cost = Math.ceil(num * Number(rec.itemNum) / Number(rec.exchangeNum));
    const { GetItemCount } = require('../Shop/ShopConfig');
    if (GetItemCount(socket.userData, Number(rec.nowItem)) < cost) {
        console.log(`[Усиление] обмен ${dustId}: не хватает ${rec.nowItem} (нужно ${cost})`);
        return;
    }
    await require('../Item/UseItem').default(socket, Number(rec.nowItem), cost);
    await require('../Item/AddItem').default(socket, [[Number(rec.exchangeItem), num]]);
    console.log(`[Усиление] обмен: ${rec.nowItem}x${cost} → ${rec.exchangeItem}x${num}`);
}
