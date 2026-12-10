import { CmdID } from '../../../data/CmdID';
import SResourcePanel from '../../../data/def/battle/sresourcepanel';
import CResourceDungeonInfo from '../../../data/excel/dungeonselect/cresourcedungeoninfo.json';
import CResourceDungeonStage from '../../../data/excel/dungeonselect/cresourcedungeonstage.json';
import CResourceDungeonType from '../../../data/excel/dungeonselect/cresourcedungeontype.json';
import { GetProgress, ResourceCleared, ResourceTypeLevel } from '../../../data/common/Progress/Progress';

const WORD = { LOCK: 0, UNSTART: 1, UNCLEAR: 2, CLEAR: 3 };
const ZONE = { UNSTART: 0, UNCLEAR: 1, CLEAR: 2 };
const PASS = { LOCK: 0, UNCLEAR: 1, CLEAR: 2 };

const stages = Object.values<any>((CResourceDungeonStage as any).Data);
const zones = Object.values<any>((CResourceDungeonInfo as any).Data);
const types = Object.values<any>((CResourceDungeonType as any).Data).sort((a, b) => a.id - b.id);

// Ресурсные миссии: тип открывается после этажа сюжета (cresourcedungeontype),
// внутри — этапы по порядку: следующий открыт, когда пройден предыдущий.
export default async function(socket:any) {
    const progress = GetProgress(socket.userData);
    const cleared = new Set<number>(ResourceCleared(socket.userData));
    // предметы событий среди добычи этапов: яйца Egg Collection, монеты Secret Stroll
    const eggs = [...require('../../../data/common/Activity/EggCollection').PanelItems(), ...require('../../../data/common/Activity/SecretStroll').PanelItems(), ...require('../../../data/common/Activity/Birthday').PanelItems()];

    const words: any[] = types.map(type => {
        const open = progress >= ResourceTypeLevel(type.id);
        const typeZones = zones.filter(z => z.typeID === type.id).sort((a, b) => a.id - b.id);
        const zoneList: any[] = typeZones.map(zone => {
            const list = stages.filter(s => s.dungeonID === zone.id).sort((a, b) => a.id - b.id);
            let prevClear = true;
            let curStage = 0;
            const passes = list.map(s => {
                const isClear = cleared.has(s.id);
                const status = !open ? PASS.LOCK : isClear ? PASS.CLEAR : prevClear ? PASS.UNCLEAR : PASS.LOCK;
                if (status === PASS.UNCLEAR && !curStage) curStage = s.id;
                prevClear = isClear;
                return [s.id, {
                    status, level: s.levelShow, process: isClear ? 1 : 0, spirit: s.spirit,
                    firstItems: [], randItems: [], activityItems: eggs, // Egg Collection: яйцо среди добычи, пока идёт сбор
                    first: isClear ? 1 : 0,
                }];
            });
            const allClear = list.length > 0 && list.every(s => cleared.has(s.id));
            return [zone.id, {
                status: allClear ? ZONE.CLEAR : ZONE.UNCLEAR,
                starttime: '0', endTime: 99999999999999n,
                passes, curStage,
            }];
        });
        const allClear = zoneList.length > 0 && zoneList.every(([, z]) => z.status === ZONE.CLEAR);
        return [type.id, { status: !open ? WORD.LOCK : allClear ? WORD.CLEAR : WORD.UNCLEAR, zones: zoneList }];
    });

    socket.send(CmdID.battle.sresourcepanel, SResourcePanel.Marshal({ words }));
}
