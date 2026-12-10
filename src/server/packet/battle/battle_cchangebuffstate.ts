import { CmdID } from '../../../data/CmdID';
import CChangeBuffState from '../../../data/def/battle/cchangebuffstate';
import SChangeBuffState from '../../../data/def/battle/schangebuffstate';
import SStartBuffGuide from '../../../data/def/user/sstartbuffguide';
import BuffConfig from '../../../data/excel/sceneinteractive/cdungeonbuffconfig.json';

export default async function(socket:any, rawData:Buffer) { 
    const CChangeBuffStateEnum = {
        GETBUFF: 1,
        LOSEBUFF: 2,
        PRODUCEBUFF: 3,
    }

    const client_message= CChangeBuffState.Unmarshal(rawData);

    socket.send( CmdID.battle.schangebuffstate ,
        SChangeBuffState.Marshal({
            id:client_message.id,
            status:client_message.status,
        })
    );

    // Первая руна этого вида (метла — руна скорости, тип 1; руна невидимости — тип 2): игра ждёт sstartbuffguide и
    // показывает подсказку «Rune: Swift» (cdungeonbufftype.guideID → обучение 14), после «Close» шлёт crecordbuffguide.
    // Что уже показано — PlayerInfo.UserInfo.buffGuides [[тип, 1]] (уходит в userInfo при входе)
    if (client_message.status === CChangeBuffStateEnum.GETBUFF) {
        const row: any = Object.values<any>((BuffConfig as any).Data).find((r: any) => r && Number(r.id) === Number(client_message.id));
        const type = Number(row?.typeID) || 0;
        const info = socket.userData?.PlayerInfo?.UserInfo;
        if (type && info) {
            if (!Array.isArray(info.buffGuides)) info.buffGuides = [];
            if (!info.buffGuides.some(([t]: any) => Number(t) === type)) {
                info.buffGuides.push([type, 0]);
                socket.send(CmdID.user.sstartbuffguide, SStartBuffGuide.Marshal({ buffType: type }));
                console.log(`[Руна] первая руна типа ${type} — подсказка`);
            }
        }
    }

};

