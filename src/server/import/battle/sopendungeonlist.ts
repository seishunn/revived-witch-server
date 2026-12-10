import { CmdID } from '../../../data/CmdID';
import SOpenDungeonList from '../../../data/def/battle/sopendungeonlist';
import DungeonWorld from '../../../data/bean/battle/dungeonworld';
import CDungeonSelectWorld from '../../../data/excel/dungeonselect/cdungeonselectworld.json';
import { FloorById, GetProgress } from '../../../data/common/Progress/Progress';
import * as MiniMap from '../../../data/common/Progress/MiniMap';
import * as Exploration from '../../../data/common/Progress/Exploration';

// Список глав и этажей. Клиент показывает закрытыми главы, которых нет в списке,
// а внутри главы — только присланные этажи. Поэтому шлём пройденные этажи и следующий за последним.
function buildWorld(progress: number, user: any) {
    const world: typeof SOpenDungeonList.DefaultData.world = [];
    for (const worlddata of Object.values<any>((CDungeonSelectWorld as any).Data)) {
        const floors = (worlddata.floorlist as number[]).map(id => FloorById(id)).filter(Boolean) as any[];
        const reachable = floors.filter(f => f.sort <= progress + 1);
        if (!reachable.length) continue;
        const zone: typeof DungeonWorld.DefaultData.zone = [];
        for (const f of reachable) {
            const isPass = f.sort <= progress ? 1 : 0;
            const spirit = f.spirit; // стоимость входа (энергия)
            // сундуки этажа и награда за его исследование (Exploration.ts)
            const z = Exploration.Zone(user, f.id);
            zone.push([f.id, {
                isReceived: z.isReceived,
                autoExplore: 0,
                openedBoxes: z.openedBoxes,
                totalBoxes: z.totalBoxes,
                checkPoint: { sceneId: f.sceneid, spirit, isPass, ...Exploration.Point(user, f.sceneid) },
                // Линию от этажа игра рисует к каждой присланной точке. У только что открытого этажа в оригинале линии дальше нет —
                // его маленькие точки появляются, когда на них побывали или этаж пройден
                smallPoint: f.smallnodeid.filter((s: number) => isPass || MiniMap.Visited(user, s)).map((sceneId: number) => ({ sceneId, spirit, isPass, ...Exploration.Point(user, sceneId) })),
            }]);
        }
        const next = reachable.find(f => f.sort > progress) || reachable[reachable.length - 1];
        world.push([worlddata.id, {
            curZone: next.id,
            clearZones: reachable.filter(f => f.sort <= progress).length,
            totalZones: floors.length,
            isReceived: Exploration.WorldReceived(user, worlddata.id), // награда главы (Exploration.ts)
            zone,
        }]);
    }
    return world;
}

export default async function(socket:any) {
    SOpenDungeonList.DefaultData.world = [];
    socket.send(CmdID.battle.sopendungeonlist,
        SOpenDungeonList.Marshal({ world: buildWorld(GetProgress(socket.userData), socket.userData) })
    );
}
