import { CmdID } from '../../../data/CmdID';

import CEnterJumpPoint from '../../../data/def/battle/centerjumppoint';
import SEnterDungeon from '../../import/battle/senterdungeon';
import SCancelLoading from '../../../data/def/notify/scancelloading';

import DungeonSelectMainLine from '../../../data/excel/dungeonselect/cdungeonselectmainline.json';
import CDungeonBattleConfig from '../../../data/excel/dungeonbattle/cdungeonbattleconfig.json';
import TrapSceneConfig from '../../../data/excel/trap/ctrapsceneconfig.json';//陷阱
import SceneJump from '../../../data/excel/scene/cscenejump.json';//场景跳转
import MonsterMoveRoute from '../../../data/excel/dungeonbattle/cmonstermoveroute.json';//场景跳转



// Этаж заканчивается не выходом (ccompletezone), а сценкой с переходом на следующий этаж: 2.5-6 (дверь в зале Снегурочки →
// 3-1), 3-9 (пещера → 3-10). Игра шлёт только centerjumppoint — этаж засчитываем здесь, как 1-4 после катсцены леса.
// 2-12 → 2-13 (12024) засчитывается в городе вместе с 2-13 (battle_centermaincity.ts)
const PASSED_IN_CITY = [12024];
export async function PassByCutscene(socket: any, scene: number, aim: number) {
    const P = require('../../../data/common/Progress/Progress');
    const from = P.FloorByScene(scene), to = P.FloorByScene(aim);
    if (!from || !to || to.sort !== from.sort + 1 || PASSED_IN_CITY.includes(scene)) return;
    console.log(`[Zone] ${from.floor} закончен сценкой с переходом на ${to.floor}`);
    await require('./battle_ccompletezone').PassZone(socket, scene);
    socket.defeatedMonsters = new Set<number>(); // новый этаж: монстры и жилы маны снова на месте
    require('../../../data/common/Progress/RandomItems').Reset(socket);
}
// Где ведьма появляется: обычно это точка входа сцены (enterID), но из домов деревни (13101–13104) на 13001 — у двери
// своего дома, а в дом старика снаружи — у порога, не в постель (aimPosition). Раньше всегда была точка входа.
function AimPoint(jump: any, exit: number, aim: number) {
    const V = require('../../../data/common/Progress/Progress').VILLAGE;
    if (!V.houses.includes(aim) && !V.houses.includes(Number(jump.id))) return undefined;
    const [x, y] = String(jump.aimPosition?.[exit] || '').split(',').map(Number);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y, dir: Number(jump.direction?.[exit]) || 0 } : undefined;
}

export default async function (socket: any, rawData: Buffer) {

    const client_message = CEnterJumpPoint.Unmarshal(rawData);
    const snap = require('../../../data/common/Dev/Snapshots').Capture(socket.userData); // автоточка: состояние до перехода (Dev/Snapshots.ts)
    // id — сцена, откуда переход (cscenejump), outpoint — номер выхода (exitID)
    const Jump: any = Object.values(SceneJump.Data).find((data: any)=>data.id==client_message.id)
    const exit = Math.max(0, (Jump?.exitID || []).indexOf(Number(client_message.outpoint)));
    // конец катсцены «Магический лес» (30003 → 2-1): этаж 1-4 пройден (ZoneAutoComplete.ts)
    await require('../../../data/common/Progress/ZoneAutoComplete').OnForestExit(socket, client_message.id);
    await require('../../../data/common/Progress/DungeonEvents').CloseOnJump(socket, client_message.id);
    const aim = Number(Jump.aimSceneID[exit] ?? Jump.aimSceneID[0]);
    await PassByCutscene(socket, Number(client_message.id), aim);
    await SEnterDungeon(socket, aim, AimPoint(Jump, exit, aim));
    require('../../../data/common/Dev/Snapshots').AutoSave(socket, snap, socket.userData?.BattleInfo?.DungeonInfo?.id);
}


