// Уровень, очки, значки достижений — data/common/User/Achievement.ts.
// sendType: 2 — «получен новый значок» (игра показывает окно «Badges Obtained»), при входе — 1, просто данные.
export default async function(socket:any, sendType:number = 1) {
    require('../../../data/common/User/Achievement').SendInfo(socket, sendType);
}
