// Игрок выбрал услугу NPC — игра ждёт snpcservice (подуслуги — cserviceall.childservice), иначе экран остаётся замороженным
import { CmdID } from '../../../data/CmdID';
import CNpcService from '../../../data/def/npc/cnpcservice';
import SNpcService from '../../../data/def/npc/snpcservice';
import ServiceTable from '../../../data/excel/npc/cserviceall.json';

const rows = (t: any): any[] => (Array.isArray(t.Data) ? t.Data : Object.values(t.Data));
const services = new Map<number, any>(rows(ServiceTable).map(s => [Number(s.id), s]));

export default async function (socket: any, rawData: Buffer) {
    const { npcId, serviceId } = CNpcService.Unmarshal(rawData);
    const childServiceIds: number[] = (services.get(Number(serviceId))?.childservice || []).map(Number).filter((x: number) => x > 0);
    console.log(`[NPC] ${npcId}: услуга ${serviceId}`);
    socket.send(CmdID.npc.snpcservice, SNpcService.Marshal({ npcId, serviceId, childServiceIds }));
}
