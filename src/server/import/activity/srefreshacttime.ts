import { CmdID } from '../../../data/CmdID';

import SRefreshActTime from '../../../data/def/activity/srefreshacttime';
import { ACTIVITY_ID as CHRISTMAS } from '../../../data/common/Activity/Christmas';
import { LeftMs, CHRISTMAS_BANNER } from '../../../data/common/Activity/Events';

// Время событий, которые игра проверяет отдельно (ctimedactivityswitch). Сейчас — «Рождество 2022»:
// без этого кнопка входа в событие не появляется. Срок — как у баннера 48 в панели (0 — событие не идёт).
export default async function(socket:any) { 
    socket.send(CmdID.activity.srefreshacttime,
        SRefreshActTime.Marshal({
            activityId: CHRISTMAS,
            leftTime: BigInt(LeftMs(CHRISTMAS_BANNER))
        })
    )
    // Summer Breeze (34001, баннер 100): игра проверяет IsActivityOpen(34001) — Activity/SummerBreeze.ts
    const SB = require('../../../data/common/Activity/SummerBreeze');
    socket.send(CmdID.activity.srefreshacttime, SRefreshActTime.Marshal({ activityId: SB.ACTIVITY_ID, leftTime: BigInt(LeftMs(SB.BANNER)) }));
    // Journey to Lunia (27001, баннер 66): после боя игра открывает карту снова, если IsActivityOpen(27001) — Activity/Lunia.ts
    const LU = require('../../../data/common/Activity/Lunia');
    socket.send(CmdID.activity.srefreshacttime, SRefreshActTime.Marshal({ activityId: LU.ACTIVITY_ID, leftTime: BigInt(LeftMs(LU.BANNER)) }));
    // Phantom Mirror of Stars: главное окно повтора (47001, баннер 157) проверяет оставшееся время — Activity/StarMirage.ts
    for (const v of Object.values<any>(require('../../../data/common/Activity/StarMirage').VARIANTS))
        socket.send(CmdID.activity.srefreshacttime, SRefreshActTime.Marshal({ activityId: v.id, leftTime: BigInt(LeftMs(v.banner)) }));
};
