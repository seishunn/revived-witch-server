import CRecordBuffGuide from '../../../data/def/user/crecordbuffguide';

// Подсказка руны закрыта (battleteachguidedialog → «Close»): больше не показывать (battle_cchangebuffstate.ts)
export default async function (socket: any, rawData: Buffer) {
    const msg = CRecordBuffGuide.Unmarshal(rawData);
    const info = socket.userData?.PlayerInfo?.UserInfo;
    if (!info) return;
    if (!Array.isArray(info.buffGuides)) info.buffGuides = [];
    const type = Number(msg.buffType) || 0;
    const row = info.buffGuides.find(([t]: any) => Number(t) === type);
    if (row) row[1] = 1; else info.buffGuides.push([type, 1]);
    console.log(`[Руна] подсказка руны типа ${type} показана`);
}
