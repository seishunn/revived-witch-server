// Описание API панели в формате OpenAPI 3 — его показывает страница http://localhost:5000/admin/docs (Swagger)
// Если добавляете новый адрес в AdminRouter.ts — допишите его и сюда.

const ok = (props: Record<string, any> = {}, description = 'Успешно') => ({
    description,
    content: { 'application/json': { schema: { type: 'object', properties: { ok: { type: 'boolean', example: true }, ...props } } } },
});
const errors = {
    400: { description: 'Ошибка в данных — текст в поле error', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
};
const body = (schema: any, example?: any) => ({ required: true, content: { 'application/json': { schema, ...(example ? { example } : {}) } } });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const account = { name: 'account', in: 'path', required: true, description: 'Номер аккаунта (логин), например 15674745610', schema: { type: 'string' } };
const table = { name: 'table', in: 'path', required: true, description: 'Имя таблицы текстов, например cworditem_en (список — GET /api/texts)', schema: { type: 'string' } };

export const OpenApi = {
    openapi: '3.0.3',
    info: {
        title: 'Revived Witch — API панели сервера',
        version: '1.0',
        description:
            'Всё, что умеет веб-панель, делается через эти адреса. Работает только с этого компьютера (localhost).\n\n' +
            'Каждый ответ — JSON с полем `ok`: `true` — успешно, `false` — ошибка, её текст в поле `error`.\n\n' +
            'Изменения магазина и призыва сразу сохраняются в папку `settings/` и действуют в игре без перезапуска сервера.\n\n' +
            'Чтобы попробовать запрос: раскройте его → **Try it out** → **Execute**.',
    },
    servers: [{ url: '/admin', description: 'этот сервер' }],
    tags: [
        { name: 'Справочник', description: 'Предметы, персонажи и баннеры из клиента игры' },
        { name: 'Магазин' },
        { name: 'Призыв персонажей' },
        { name: 'Призыв оружия' },
        { name: 'Игроки' },
        { name: 'Почта', description: 'Письма игрокам с ресурсами, предметами и персонажами' },
        { name: 'Новости', description: 'Объявления в игре (колокольчик). Сама игра берёт их с /announcement/rw_en.json' },
        { name: 'Игра', description: 'Общие настройки: монстры на картах и т.п.' },
        { name: 'Перевод' },
    ],
    paths: {
        '/api/catalog': {
            get: {
                tags: ['Справочник'], summary: 'Названия предметов, персонажей и баннеров',
                description: 'Первый вызов может занять до минуты — данные читаются из файлов игры.',
                responses: {
                    200: ok({
                        items: { type: 'object', description: 'id предмета → {name, type, rank, server}', additionalProperties: { type: 'object' }, example: { 35001: { name: 'Diamond', type: 1, rank: 5, server: true } } },
                        roles: { type: 'object', description: 'id персонажа → {name, title, rarity}', additionalProperties: { type: 'object' } },
                        pools: { type: 'object', description: 'id баннера → {name, time}', additionalProperties: { type: 'object' } },
                    }),
                },
            },
        },

        '/api/shop': {
            get: { tags: ['Магазин'], summary: 'Товары и цены', responses: { 200: ok({ shops: ref('Shops'), defaults: ref('Shops'), headerCurrencies: { type: 'array', items: { type: 'integer' } } }) } },
            put: {
                tags: ['Магазин'], summary: 'Сохранить товары и цены',
                requestBody: body({ type: 'object', required: ['shops'], properties: { shops: ref('Shops') } }),
                responses: { 200: ok({ shops: ref('Shops') }), ...errors },
            },
        },
        '/api/shop/reset': { post: { tags: ['Магазин'], summary: 'Вернуть магазин как было', responses: { 200: ok({ shops: ref('Shops') }) } } },

        '/api/gacha': {
            get: {
                tags: ['Призыв персонажей'], summary: 'Настройки призыва персонажей и баннеры',
                responses: {
                    200: ok({
                        settings: ref('Gacha'), defaults: ref('Gacha'),
                        allPools: { type: 'array', description: 'все баннеры из клиента', items: { type: 'object', properties: { id: { type: 'integer' }, up: { type: 'integer', description: 'персонаж баннера (0 — нет)' } } } },
                        active: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, up: { type: 'integer' } } } },
                        roles: { type: 'object', description: 'кто может выпасть по редкости', properties: { ur: { type: 'array', items: { type: 'integer' } }, ssr: { type: 'array', items: { type: 'integer' } }, sr: { type: 'array', items: { type: 'integer' } }, r: { type: 'array', items: { type: 'integer' } } } },
                    }),
                },
            },
            put: {
                tags: ['Призыв персонажей'], summary: 'Сохранить настройки призыва персонажей',
                description: 'Можно прислать только те поля, которые меняете. Шансы — в сотых долях процента (500 = 5%), в сумме 10000.',
                requestBody: body({ type: 'object', properties: { settings: ref('Gacha') } }, { settings: { priceOne: 100, priceTen: 1000 } }),
                responses: { 200: ok({ settings: ref('Gacha') }), ...errors },
            },
        },
        '/api/gacha/reset': { post: { tags: ['Призыв персонажей'], summary: 'Вернуть призыв персонажей как было', responses: { 200: ok({ settings: ref('Gacha') }) } } },

        '/api/weapon-gacha': {
            get: {
                tags: ['Призыв оружия'], summary: 'Настройки призыва оружия и баннеры',
                responses: {
                    200: ok({
                        settings: ref('WeaponGacha'), defaults: ref('WeaponGacha'),
                        allPools: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, up: { type: 'integer', description: 'уникальное оружие баннера' }, role: { type: 'integer', description: 'чьё это оружие' }, time: { type: 'string' } } } },
                        active: { type: 'array', description: 'что может выпасть на включённых баннерах', items: { type: 'object', properties: { id: { type: 'integer' }, up: { type: 'integer' }, unique: { type: 'array', items: { type: 'integer' } }, legendary: { type: 'array', items: { type: 'integer' } }, gold: { type: 'array', items: { type: 'integer' } }, material: { type: 'array', items: { type: 'integer' } } } } },
                    }),
                },
            },
            put: {
                tags: ['Призыв оружия'], summary: 'Сохранить настройки призыва оружия',
                description: 'Можно прислать только те поля, которые меняете. Шансы — в сотых долях процента, в сумме 10000.',
                requestBody: body({ type: 'object', properties: { settings: ref('WeaponGacha') } }, { settings: { pity: 60 } }),
                responses: { 200: ok({ settings: ref('WeaponGacha') }), ...errors },
            },
        },
        '/api/weapon-gacha/reset': { post: { tags: ['Призыв оружия'], summary: 'Вернуть призыв оружия как было', responses: { 200: ok({ settings: ref('WeaponGacha') }) } } },

        '/api/players': {
            get: {
                tags: ['Игроки'], summary: 'Список аккаунтов',
                responses: { 200: ok({ players: { type: 'array', items: { type: 'object', properties: { account: { type: 'string' }, name: { type: 'string' }, online: { type: 'boolean' }, roles: { type: 'integer' } } } } }) },
            },
        },
        '/api/player/{account}': {
            get: { tags: ['Игроки'], summary: 'Валюта, предметы и персонажи игрока', parameters: [account], responses: { 200: ok({ player: ref('Player') }), 404: { description: 'Игрок не найден' } } },
        },
        '/api/player/{account}/item': {
            post: {
                tags: ['Игроки'], summary: 'Выдать предмет или установить количество',
                description: 'mode `add` — добавить столько-то, `set` — сделать ровно столько. Энергия — предмет 35003. Если игрок в игре, он увидит изменения сразу.',
                parameters: [account],
                requestBody: body({
                    type: 'object', required: ['id', 'number'],
                    properties: { id: { type: 'integer', description: 'id предмета' }, number: { type: 'integer' }, mode: { type: 'string', enum: ['add', 'set'], default: 'set' }, silent: { type: 'boolean', description: 'не показывать в игре окно «получено»' } },
                }, { id: 35001, number: 10000, mode: 'add' }),
                responses: { 200: ok({ player: ref('Player') }), ...errors, 404: { description: 'Игрок не найден' } },
            },
        },
        '/api/player/{account}/role': {
            post: {
                tags: ['Игроки'], summary: 'Выдать персонажа',
                description: 'Если уникальное оружие персонажа уже лежит в сумке — оно сразу пробудится.',
                parameters: [account],
                requestBody: body({ type: 'object', required: ['id'], properties: { id: { type: 'integer', description: 'id персонажа' } } }, { id: 17 }),
                responses: { 200: ok({ player: ref('Player') }), ...errors, 404: { description: 'Игрок не найден' } },
            },
        },

        '/api/player/{account}/progress': {
            get: {
                tags: ['Игроки'], summary: 'Прогресс сюжета и что от него открыто', parameters: [account],
                responses: { 200: ok({ progress: ref('Progress') }), 404: { description: 'Игрок не найден' } },
            },
            put: {
                tags: ['Игроки'], summary: 'Установить прогресс сюжета',
                description: 'progress — сколько этажей пройдено по порядку (0 — начало игры, 1 — пройден 1-1, ...). Если игрок в игре, новое откроется сразу, а закрыть открытое игра сможет только после перезахода.',
                parameters: [account],
                requestBody: body({ type: 'object', required: ['progress'], properties: { progress: { type: 'integer' }, resetResources: { type: 'boolean', description: 'сбросить пройденные этапы ресурсных миссий' } } }, { progress: 6 }),
                responses: { 200: ok({ progress: ref('Progress') }), ...errors },
            },
        },
        '/api/mail/{account}': {
            get: {
                tags: ['Почта'], summary: 'Письма в почте игрока (новые сверху)', parameters: [account],
                responses: { 200: ok({ mails: { type: 'array', items: { type: 'object', properties: {
                uniqueId: { type: 'string' }, title: { type: 'string' }, content: { type: 'string' }, signature: { type: 'string' },
                items: { type: 'array', items: { type: 'array', items: { type: 'integer' } }, description: '[[id предмета, количество]]' },
                roles: { type: 'array', items: { type: 'integer' }, description: 'id персонажей' },
                receiveTime: { type: 'integer' }, deleteTime: { type: 'integer', description: '0 — бессрочно' },
                status: { type: 'integer', description: '0 не прочитано, 1 прочитано, 2 подарки получены' }, gifts: { type: 'boolean' } } } }, giftRoles: { type: 'array', items: { type: 'integer' }, description: 'кого можно подарить' } }), 404: { description: 'Игрок не найден' } },
            },
        },
        '/api/mail': {
            post: {
                tags: ['Почта'], summary: 'Отправить письмо',
                description: 'Если игрок в игре, письмо появится сразу; иначе — при следующем входе. Подарки забираются в игре кнопкой в письме.',
                requestBody: body({ type: 'object', required: ['to', 'title', 'content'], properties: {
                    to: { type: 'string', description: 'аккаунт или all — всем' }, title: { type: 'string' }, content: { type: 'string' }, signature: { type: 'string' },
                    questId: { type: 'integer', description: 'ID опроса, 0 — обычное письмо' },
                    items: { type: 'array', items: { type: 'array', items: { type: 'integer' } }, description: '[[id, количество]], энергия — 35003' },
                    roles: { type: 'array', items: { type: 'integer' } }, days: { type: 'integer', description: 'срок хранения в днях, 0 — бессрочно' } } },
                    { to: '15674745610', title: 'Подарок', content: 'Спасибо, что играете!', signature: 'Администрация', items: [[35001, 1000]], roles: [], days: 0 }),
                responses: { 200: ok({ sent: { type: 'array', items: { type: 'object', properties: { account: { type: 'string' }, online: { type: 'boolean' }, uniqueId: { type: 'string' } } } } }), ...errors },
            },
        },
        '/api/mail/{account}/{uniqueId}': {
            delete: {
                tags: ['Почта'], summary: 'Удалить письмо (вместе с неполученными подарками)',
                parameters: [account, { name: 'uniqueId', in: 'path', required: true, schema: { type: 'string' } }],
                responses: { 200: ok(), 404: { description: 'Письмо или игрок не найдены' } },
            },
        },
        '/api/notices': {
            get: { tags: ['Новости'], summary: 'Все объявления и вкладки', responses: { 200: ok({ notices: { type: 'array', items: ref('Notice') }, categories: { type: 'object' } }) } },
            post: {
                tags: ['Новости'], summary: 'Создать или изменить объявление', description: 'Без id — новое. imageData — картинка как data:image/png;base64,… (с imageW/imageH).',
                requestBody: body(ref('Notice'), { category: 'system', title: 'Обновление', text: 'Текст.\n\n**Важно!**', sort: 1, visible: true, start: 0, end: 0 }),
                responses: { 200: ok({ notice: ref('Notice') }), ...errors },
            },
        },
        '/api/notices/{id}': {
            delete: { tags: ['Новости'], summary: 'Удалить объявление', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { 200: ok(), 404: { description: 'Не найдено' } } },
        },
        '/api/game-settings/run-speed/install': {
            post: { tags: ['Игра'], summary: 'Установить в эмулятор правки игры (скорость ведьмы и бессмертные куклы)', responses: { 200: ok({ changed: { type: 'integer' } }), ...errors } },
        },
        '/api/game-settings/client-patch/install': {
            post: { tags: ['Игра'], summary: 'То же, что run-speed/install: все правки игры разом', responses: { 200: ok({ changed: { type: 'integer' } }), ...errors } },
        },
        '/api/phone': {
            get: { tags: ['Игра'], summary: 'Устройства adb (телефоны и эмулятор) и состояние последней заливки на телефон',
                responses: { 200: ok({ devices: { type: 'array', items: { type: 'object' } }, error: { type: 'string' }, job: { type: 'object', nullable: true } }) } },
        },
        '/api/phone/sync': {
            post: {
                tags: ['Игра'], summary: 'Залить данные игры с ПК на телефон по USB (только изменившееся) и открыть игре доступ к ним; идёт в фоне — следить через GET /api/phone',
                requestBody: body({ type: 'object', properties: { serial: { type: 'string' }, model: { type: 'string' } } }, { serial: 'ca3b7d76' }),
                responses: { 200: ok({ job: { type: 'object' } }), ...errors },
            },
        },
        '/api/game-settings': {
            get: { tags: ['Игра'], summary: 'Общие настройки игры', responses: { 200: ok({ settings: ref('GameSettings'), defaults: ref('GameSettings') }) } },
            put: {
                tags: ['Игра'], summary: 'Изменить общие настройки игры',
                requestBody: body({ type: 'object', properties: { settings: ref('GameSettings') } }, { settings: { monsters: true } }),
                responses: { 200: ok({ settings: ref('GameSettings') }), ...errors },
            },
        },

        '/api/texts': {
            get: {
                tags: ['Перевод'], summary: 'Таблицы текстов и сколько переведено',
                responses: { 200: ok({ tables: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, title: { type: 'string' }, count: { type: 'integer' }, translated: { type: 'integer' } } } }, state: { type: 'object', description: 'когда перевод последний раз применялся' } }) },
            },
        },
        '/api/texts/{table}': {
            get: {
                tags: ['Перевод'], summary: 'Английский текст и перевод одной таблицы', parameters: [table],
                responses: { 200: ok({ en: { type: 'object', additionalProperties: { type: 'string' }, description: 'номер строки → английский' }, tr: { type: 'object', additionalProperties: { type: 'string' }, description: 'номер строки → перевод' } }), 404: { description: 'Нет такой таблицы' } },
            },
            put: {
                tags: ['Перевод'], summary: 'Сохранить перевод строк', description: 'Пустая строка удаляет перевод (в игре останется английский).', parameters: [table],
                requestBody: body({ type: 'object', required: ['texts'], properties: { texts: { type: 'object', additionalProperties: { type: 'string' } } } }, { texts: { 1000001: 'Алмаз' } }),
                responses: { 200: ok({ translated: { type: 'integer' } }), ...errors },
            },
        },
        '/api/translation/export': { get: { tags: ['Перевод'], summary: 'Скачать весь перевод одним файлом', responses: { 200: { description: 'translation.json: {таблица: {номер: перевод}}' } } } },
        '/api/translation/source': { get: { tags: ['Перевод'], summary: 'Скачать все английские тексты одним файлом', responses: { 200: { description: 'english_texts.json: {таблица: {номер: текст}}' } } } },
        '/api/translation/import': {
            post: {
                tags: ['Перевод'], summary: 'Загрузить перевод из файла', description: 'Тот же формат, что у export. Пустые строки пропускаются.',
                requestBody: body({ type: 'object', additionalProperties: { type: 'object', additionalProperties: { type: 'string' } } }, { cworditem_en: { 1000001: 'Алмаз' } }),
                responses: { 200: ok({ imported: { type: 'integer' } }), ...errors },
            },
        },
        '/api/translation/apply': { post: { tags: ['Перевод'], summary: 'Применить перевод в игре', description: 'Ставит в эмулятор весь перевод: тексты таблиц и подписи окон (с кириллицей в шрифте). Перед этим закройте игру, после — запустите. Занимает несколько минут.', responses: { 200: ok({ changed: { type: 'integer' } }), 500: { description: 'Ошибка (например, эмулятор не запущен)' } } } },
        '/api/translation/restore': { post: { tags: ['Перевод'], summary: 'Вернуть английский в игре', description: 'Возвращает английские тексты таблиц и подписи окон. Шрифт с кириллицей остаётся (английский текст он не меняет). Перед этим закройте игру.', responses: { 200: ok(), 500: { description: 'Ошибка' } } } },
    },
    components: {
        schemas: {
            Notice: { type: 'object', properties: {
                id: { type: 'integer' }, category: { type: 'string', enum: ['activity', 'system'], description: 'activity — Event Notice, system — Announcement' },
                title: { type: 'string' }, text: { type: 'string', description: 'пустая строка — абзац, **текст** — выделение' },
                image: { type: 'string' }, sort: { type: 'integer' }, visible: { type: 'boolean' },
                start: { type: 'integer', description: 'unix-время начала показа, 0 — сразу' }, end: { type: 'integer', description: '0 — всегда' },
                version: { type: 'integer' } } },
            Error: { type: 'object', properties: { ok: { type: 'boolean', example: false }, error: { type: 'string', example: 'сумма шансов должна быть 100%' } } },
            Good: {
                type: 'object',
                properties: {
                    goodId: { type: 'integer', description: 'номер товара (проставляется сам)' },
                    itemId: { type: 'integer', description: 'что продаётся' },
                    itemSum: { type: 'integer', description: 'сколько даётся' },
                    moneyType: { type: 'integer', description: 'валюта: 35001 алмазы, 35002 мана, 35011/35012 лепестки' },
                    price: { type: 'integer' },
                    limit: { type: 'integer', description: '-1 — без ограничений' },
                    expiresAt: { type: 'integer', description: 'Конец продажи, Unix в миллисекундах. Без поля товар продаётся бессрочно.' },
                },
            },
            Shops: {
                type: 'object', description: 'номер магазина (7 — за ману, 8 — за алмазы) → товары',
                additionalProperties: { type: 'object', properties: {
                    moneyType: { type: 'string', description: 'ID валют в шапке через точку с запятой. Пустая строка скрывает валюты.', example: '35011' },
                    goods: { type: 'array', items: ref('Good') },
                } },
            },
            Gacha: {
                type: 'object',
                properties: {
                    money: { type: 'integer', example: 35001, description: 'валюта призыва' },
                    priceOne: { type: 'integer', example: 150 }, priceTen: { type: 'integer', example: 1500 },
                    rates: { type: 'object', description: 'шансы в сотых долях процента, в сумме 10000', properties: { ur: { type: 'integer' }, ssr: { type: 'integer' }, sr: { type: 'integer' }, r: { type: 'integer' } } },
                    pity: { type: 'integer', description: 'гарантированный UR через столько призывов' },
                    upPity: { type: 'integer', description: 'гарантированная кукла баннера через столько призывов (счётчик общий для баннеров одного типа)' },
                    upChance: { type: 'number', description: 'доля персонажа баннера среди UR, от 0 до 1' },
                    poolIds: { type: 'array', items: { type: 'integer' }, description: 'включённые баннеры' },
                },
            },
            WeaponGacha: {
                type: 'object',
                properties: {
                    money: { type: 'integer', example: 35001 },
                    priceOne: { type: 'integer', example: 150 }, priceTen: { type: 'integer', example: 1500 },
                    rates: { type: 'object', description: 'шансы в сотых долях процента, в сумме 10000', properties: { unique: { type: 'integer' }, legendary: { type: 'integer' }, gold: { type: 'integer' }, material: { type: 'integer' } } },
                    pity: { type: 'integer', description: 'гарантированное уникальное оружие через столько призывов' },
                    upChance: { type: 'number', description: 'доля оружия баннера среди уникальных, от 0 до 1' },
                    materials: { type: 'object', additionalProperties: { type: 'integer' }, description: 'id материала → сколько даётся за одно выпадение' },
                    poolIds: { type: 'array', items: { type: 'integer' } },
                },
            },
            Progress: {
                type: 'object',
                properties: {
                    progress: { type: 'integer', description: 'пройдено этажей по порядку' }, max: { type: 'integer' },
                    floors: { type: 'array', items: { type: 'object', properties: { sort: { type: 'integer' }, id: { type: 'integer' }, floor: { type: 'string', example: '2-2' } } } },
                    functions: { type: 'array', description: 'разделы игры и после какого этажа открываются (level: -1 — всегда)', items: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' }, level: { type: 'integer' }, floor: { type: 'string' } } } },
                    unlocked: { type: 'array', items: { type: 'integer' } },
                    resourceCleared: { type: 'integer', description: 'сколько этапов ресурсных миссий пройдено' },
                    online: { type: 'boolean' },
                },
            },
            GameSettings: { type: 'object', properties: { monsters: { type: 'boolean', description: 'монстры на картах' }, spiritRegenSec: { type: 'integer', description: 'секунд на 1 энергию' }, runSpeed: { type: 'integer', minimum: 100, maximum: 300, description: 'скорость ведьмы на этажах, %' }, immortal: { type: 'boolean', description: 'свои куклы в боях не погибают (HP не ниже 1)' } } },
            Player: {
                type: 'object',
                properties: {
                    account: { type: 'string' }, name: { type: 'string' }, uid: { type: 'string' }, online: { type: 'boolean' },
                    spirit: { type: 'integer', description: 'энергия' }, strengthLimit: { type: 'integer' },
                    currencies: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, number: { type: 'integer' } } } },
                    roles: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, lv: { type: 'integer' } } } },
                    items: { type: 'array', items: { type: 'object', properties: { bag: { type: 'integer' }, id: { type: 'integer' }, number: { type: 'integer' } } } },
                },
            },
        },
    },
};
