import CRecordTaskChoice from '../../../data/def/task/crecordtaskchoice';

// Выбор в диалоге задания — запоминаем (PlayerInfo.UserInfo.taskChoices = { [taskid]: [choice, ...] })
export default async function(socket:any, rawData:Buffer) {
    const client_message = CRecordTaskChoice.Unmarshal(rawData);
    const info = socket.userData?.PlayerInfo?.UserInfo;
    if (!info) return;
    if (!info.taskChoices || typeof info.taskChoices !== 'object') info.taskChoices = {};
    const list = info.taskChoices[client_message.taskid] || (info.taskChoices[client_message.taskid] = []);
    if (!list.includes(client_message.choice)) list.push(client_message.choice);
    console.log(`[Задание] ${client_message.taskid}: выбор «${client_message.choice}»`);
};
