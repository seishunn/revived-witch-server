import { CmdID } from '../../../data/CmdID';
import SSignActivity from '../../../data/def/activity/ssignactivity';

export default async function(socket:any) { 
    // подарки за вход: 7-day Login, Kickstart 2022, Chapter 5 Warmup Sign-in, Relaxing Holiday (с Isle Adventure) — отметить сегодняшний день и прислать
    const SignIn = require('../../../data/common/Activity/SignIn');
    SignIn.CheckIn(socket.userData);
    SignIn.Send(socket);
    // 30-Day Login (Activity/MonthSign.ts): +1 день и состояние наград
    const MonthSign = require('../../../data/common/Activity/MonthSign');
    MonthSign.CheckIn(socket.userData);
    MonthSign.Send(socket);
    // Limited-time Fund (Activity/LimitedFund.ts): идёт вместе с Isle Adventure
    require('../../../data/common/Activity/LimitedFund').Send(socket);
    // Monthly Card (Shop/HotDeals.ts): срок карты и награда дня
    await require('../../../data/common/Shop/HotDeals').OnLogin(socket);

    socket.send( CmdID.activity.ssignactivity ,
        SSignActivity.Marshal({
            actId : 7006,
            deadline : BigInt(1926154799000),
            awards:[
                {itemId : 35002, itemNum : 200000, receive : 1},
                {itemId : 35008, itemNum : 200, receive : 1},
                {itemId : 70001, itemNum : 10, receive : 1},
                {itemId : 70002, itemNum : 2, receive : 1},
                {itemId : 31038, itemNum : 1, receive : 1},
                {itemId : 95033, itemNum : 2, receive : 1},
            ],
            totalSignNum : 121,
      })
    );
}