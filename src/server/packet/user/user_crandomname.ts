import { CmdID } from '../../../data/CmdID';
import CRandomName from '../../../data/def/user/crandomname';
import SRandomName from '../../../data/def/user/srandomname';
import RandomNames from '../../../data/excel/word/cwordrandomname_en.json';

// Окно «Name» в прологе просит у сервера случайное имя (как в оригинале, например «Finn»).
// Имена — из таблицы игры cwordrandomname_en (в word/ заполнены только имена: Sarah … Finn, Shirley).
// Раньше сервер слал заглушку «请输入你的名称».
const NAMES: string[] = Object.values<any>((RandomNames as any).Data).map(r => String(r.text || '').trim()).filter(t => t.length >= 3 && t.length <= 15);

export default async function(socket:any, rawData:Buffer) { 
    CRandomName.Unmarshal(rawData);
    const name = NAMES.length ? NAMES[Math.floor(Math.random() * NAMES.length)] : 'Finn';
    socket.send(CmdID.user.srandomname, SRandomName.Marshal({ name }));
};
