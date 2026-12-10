// Какие события (баннеры и входы на главном экране) включены и когда идут. Меняется в панели, вкладка «События».
//
// settings/events.json:
//   { events: { [номер события]: { enabled, start, end } },   // start/end — секунды (unix), 0 — без ограничения
//     christmas: { ...настройки «Рождества», см. Christmas.ts } }
// Если файла нет — включены те же события, что были раньше в коде, без дат.
//
// Игре событие отправляется так (sactivebanners / sactiveactivities):
//   идёт сейчас — leftActiveTime = сколько мс осталось (0 — бессрочно);
//   ещё не началось — leftActiveTime = -2, leftStartTime = сколько мс до начала (игра покажет «скоро» и сама
//   переспросит список, когда время наступит; так же и в момент окончания).
import { ReadSettings, WriteSettings } from '../../../admin/SettingsFile';
import Banners from './client_banners.json'; // из таблиц клиента: tools/export_banners.py

export interface EventSetting { enabled: boolean; start: number; end: number }
// проверка в игре (панель): ok — проверено, работает; bug — есть ошибки; нет записи — нужно проверить
export interface EventCheck { status: 'ok' | 'bug'; note: string; at: number }
export interface EventsFile { events: Record<string, EventSetting>; christmas?: any; checks?: Record<string, EventCheck> }

export const BannerList: any[] = Banners as any[];
const bannerIds = new Set<number>(BannerList.map(b => b.id));
export const CHRISTMAS_BANNER = 48;
// события, которые были включены в коде до панели
export const DEFAULT_ACTIVE = [48, 80042, 174, 4, 80045, 142, 173];
// у бессрочного события игре всё равно нужен срок, иначе часть окон пишет «закончилось»
const FOREVER_MS = 6187996329;

function Defaults(): EventsFile {
    const events: Record<string, EventSetting> = {};
    for (const id of DEFAULT_ACTIVE) events[id] = { enabled: true, start: 0, end: 0 };
    return { events };
}

let Current: EventsFile = Defaults();
(() => {
    const saved = ReadSettings<EventsFile>('events.json');
    if (saved && ValidateEvents(saved) === null) Current = { ...Defaults(), ...saved, events: saved.events };
})();

export function GetEvents(): EventsFile { return Current; }
export function ChristmasSettings(): any { return Current.christmas || {}; }

export function ValidateEvents(next: any): string | null {
    if (!next || typeof next !== 'object' || !next.events || typeof next.events !== 'object') return 'нет списка событий';
    for (const [id, e] of Object.entries<any>(next.events)) {
        if (!bannerIds.has(Number(id))) return `неизвестное событие ${id}`;
        if (typeof e?.enabled !== 'boolean') return `событие ${id}: enabled должно быть true или false`;
        for (const k of ['start', 'end']) if (!Number.isInteger(e[k]) || e[k] < 0) return `событие ${id}: ${k} — целое число секунд (0 — без даты)`;
        if (e.start && e.end && e.end <= e.start) return `событие ${id}: конец раньше начала`;
    }
    return null;
}

export function SaveEvents(next: EventsFile) {
    Current = { ...Current, ...next };
    WriteSettings('events.json', Current);
}
export function Checks(): Record<string, EventCheck> { return Current.checks || {}; }
export function SaveCheck(id: number, status: string, note: string) {
    const checks = { ...Checks() };
    if (status === 'ok' || status === 'bug') checks[id] = { status, note: String(note || '').slice(0, 500), at: Math.floor(Date.now() / 1000) };
    else delete checks[id];
    Current = { ...Current, checks };
    WriteSettings('events.json', Current);
}
export function SaveChristmas(settings: any) {
    Current = { ...Current, christmas: settings };
    WriteSettings('events.json', Current);
}

// Состояние события сейчас: 'off' выключено, 'wait' ещё не началось, 'on' идёт, 'over' закончилось
export function EventState(id: number, now = Date.now()): 'off' | 'wait' | 'on' | 'over' {
    const e = Current.events[id];
    if (!e || !e.enabled) return 'off';
    if (e.start && now < e.start * 1000) return 'wait';
    if (e.end && now >= e.end * 1000) return 'over';
    return 'on';
}
export function IsEventOpen(id: number) { return EventState(id) === 'on'; }

// Сколько мс осталось событию (для srefreshacttime и т.п.); 0 — не идёт
export function LeftMs(id: number, now = Date.now()) {
    if (EventState(id, now) !== 'on') return 0;
    const e = Current.events[id];
    return e.end ? e.end * 1000 - now : FOREVER_MS;
}

// Список для sactivebanners / sactiveactivities
export function ActiveList(now = Date.now(), user?: any): [number, any][] {
    const out: [number, any][] = [];
    for (const [key, e] of Object.entries(Current.events)) {
        const id = Number(key), st = EventState(id, now);
        // «Invited gift pack» (8) — только тем, кто ещё не вводил код приглашения (User/Invite.ts)
        if (id === 8 && user && require('../User/Invite').UsedCode(user)) continue;
        if (st === 'on') out.push([id, { id, leftActiveTime: BigInt(e.end ? e.end * 1000 - now : FOREVER_MS), ifJumpActive: 1, leftStartTime: 0n }]);
        else if (st === 'wait') out.push([id, { id, leftActiveTime: -2n, ifJumpActive: 1, leftStartTime: BigInt(e.start * 1000 - now) }]);
    }
    return out;
}

// Отправить игроку всё про события (вход в игру, ответ на cactiveactivities, после изменений в панели)
export async function SendEvents(socket: any) {
    await require('../../../server/import/activity/sactivebanners').default(socket);
    await require('../../../server/import/activity/sactiveactivities').default(socket);
    await require('../../../server/import/activity/srefreshacttime').default(socket);
    require('./TaskShop').OnLogin(socket); // «задания + магазин» (Autumn Harvest): событие включили в панели
    require('./DreamSpiral').OnLogin(socket); // Dream Maelstrom: сезон по баннеру Dream Spiral
    require('./EggCollection').OnLogin(socket); // Egg Collection: сколько ещё сбор
    require('./SpringFestival').OnLogin(socket); // Budding Fortune
    require('./SecretStroll').OnLogin(socket); // Secret Stroll
    require('./Puzzle').OnLogin(socket); // пазлы Memory Shards
    require('./Lunia').OnLogin(socket); // Journey to Lunia
    require('./ChronoGifts').OnLogin(socket); // Chrono Gifts
    require('./FoolsGarden').OnLogin(socket); // Fool's Garden
    require('./Birthday').OnLogin(socket); // Happy Birthday
    require('./DoubleEleven').OnLogin(socket); // Answers to Prayers
}
export async function PushToOnline(sockets: Iterable<any>) {
    for (const s of sockets) {
        try { if (s?.userData && !s.offline) await SendEvents(s); } catch (e) { console.log('[События] не удалось отправить игроку:', e); }
    }
}
