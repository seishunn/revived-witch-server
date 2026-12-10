import { CmdID } from '../../../data/CmdID';
import SAllUnlockFunc from '../../../data/def/notify/sallunlockfunc';
import { GetProgress, UnlockedFunctions } from '../../../data/common/Progress/Progress';

// Открытые функции игры — по прогрессу сюжета (см. data/common/Progress/Progress.ts)
export default async function(socket:any) {
    const list = UnlockedFunctions(GetProgress(socket.userData), socket.userData);
    SAllUnlockFunc.DefaultData.funcLisk = [];
    socket.send(CmdID.notify.sallunlockfunc,
        SAllUnlockFunc.Marshal({ funcLisk: list.map(id => ({ funId: id, sortId: id })) })
    );
}
