// Игрок подошёл к NPC на карте и нажал кнопку разговора.
// Игра замораживает экран и ждёт svisitnpc: список услуг NPC (cnpc.serviceID) и эффект (cnpc.effect_id).
// Нет услуг и эффекта — игра просто показывает разговор NPC (cnpc.chat_id). Раньше сервер не отвечал — игра висела.
import { CmdID } from '../../../data/CmdID';
import CVisitNpc from '../../../data/def/npc/cvisitnpc';
import SVisitNpc from '../../../data/def/npc/svisitnpc';
import NpcTable from '../../../data/excel/npc/cnpc.json';

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const npcs = new Map<number, any>(rows(NpcTable).map(n => [Number(n.id), n]));

export default async function (socket: any, rawData: Buffer) {
    const { npcId } = CVisitNpc.Unmarshal(rawData);
    const npc = npcs.get(Number(npcId));
    const serviceIds: number[] = (npc?.serviceID || []).map(Number).filter((x: number) => x > 0);
    const effectid = Number(npc?.effect_id) || 0;
    console.log(`[NPC] разговор с ${npcId}${npc ? ' (' + npc.Name + ')' : ' — нет в таблице'}: услуги ${JSON.stringify(serviceIds)}, эффект ${effectid}`);
    socket.send(CmdID.npc.svisitnpc, SVisitNpc.Marshal({ npcId, serviceIds, effectid }));
    // У NPC с cnpc.reconnect = 0 игра после разговора НЕ присылает ccommit kind 2 — разговор просто проигрывается.
    // Тогда задание/предмет от NPC (младший брат-гусеница 10012 на 2-5 завершает «Братья · Поиск») — уже сейчас.
    // У reconnect = 1 это делает battle_ccommit.ts, когда разговор закончен.
    if (npc && Number(npc.reconnect) === 0 && effectid) {
        await require('../../../data/common/Progress/StoryItems').OnNpcTalkEnd(socket, npcId);
        require('../../../data/common/Progress/ServerEvents').OnNpcTalkEnd(socket, npcId);
    }
}
