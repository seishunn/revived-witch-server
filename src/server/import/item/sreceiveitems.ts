import AddItem from '../../../data/common/Item/AddItem';

// Выдать предмет с окном «Получено». AddItem сам шлёт sreceiveitems и sadditem.
// Раньше здесь они отправлялись ещё раз — на первый призыв в прологе игра показывала ДВА окна подряд.
// Закрытие окна продолжает сцену в замке (baseguidescenecontroller: itemaccountdialog → Resume),
// и второе окно, закрытое уже во время разговора, сбивало таймлайн — после разговора с девушкой игра зависала.
export default async function(socket:any,itemid:number,num:number) {
    await AddItem(socket,[[itemid,num]]);
}
