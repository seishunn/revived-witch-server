import CJumpToScene from '../../../data/def/battle/cjumptoscene';
import SEnterDungeon from '../../import/battle/senterdungeon';

// Переход на сцену из таймлайна (luatimelinemanager.lua, JumpToAnyScene → cjumptoscene).
// Например, сюжетная сценка 2001 в городе (Noble Lady отдаёт последний осколок, 4 → 5): после «Master, my master...»
// игра просит сцену 11004 (деревня, «Lady Arcana! Bad news!» — Panicked Villager). Раньше сервер не отвечал — игра зависала.
export default async function (socket: any, rawData: Buffer) {
    const { sceneId } = CJumpToScene.Unmarshal(rawData);
    console.log(`[Сцена] переход из таймлайна на ${sceneId}`);
    if (!(Number(sceneId) > 0)) return;
    const snap = require('../../../data/common/Dev/Snapshots').Capture(socket.userData); // автоточка: состояние до перехода (Dev/Snapshots.ts)
    const from = Number(socket.userData?.BattleInfo?.DungeonInfo?.id);
    await require('../../../data/common/Progress/DungeonEvents').CloseOnJump(socket, from);
    // 4-18 → 4-19: после боя с Sinmara (1355) таймлайн 1283 переносит на 14036 — этаж пройден (как centerjumppoint)
    await require('./battle_centerjumppoint').PassByCutscene(socket, from, Number(sceneId));
    // новая сцена — как вход на этаж: монстры на месте, «Трофеи» и жилы с нуля
    socket.defeatedMonsters = new Set<number>();
    require('../../../data/common/Progress/FloorLoot').Reset(socket);
    require('../../../data/common/Progress/RandomItems').Reset(socket);
    await SEnterDungeon(socket, Number(sceneId));
    require('../../../data/common/Dev/Snapshots').AutoSave(socket, snap, Number(sceneId));
}
