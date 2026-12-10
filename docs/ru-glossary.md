# Русский перевод Revived Witch: план и словарь

## Как это устроено (уже есть в проекте)

- Тексты клиента лежат в `res/luacode.nekodata` (зашифрованный пакет lua), в таблицах
  `data/exceldata/word/cword*_en.lua`: 18 таблиц, около 26 000 строк и 1,5 млн символов английского текста.
- `tools/rwtext.py apply` берёт оригинальный пакет, подставляет перевод из `settings/translation/<таблица>.json`,
  добавляет исправления из `tools/clientfix`, собирает пакет, правит `files.meta` и кладёт файлы в эмулятор по adb.
  В админке это кнопка «Применить перевод», а «Откатить» возвращает английский текст.
- Кириллица в TMP-шрифтах уже дорисована (`tools/rwfont.py`, `ui.nekodata` от 16.11). Обычный шрифт fzzzh кириллицу содержит.
- Сейчас в игре английский: перевод откатили 26.11. Частичный перевод лежит в `settings/translation`.
- Не переводится через таблицы: надписи, нарисованные прямо на картинках (`en_ui.nekodata`), а также озвучка.

## Объём по таблицам

| Часть | Таблицы | Строк | Символов | Уже есть |
|---|---|---|---|---|
| 1. Интерфейс | clientstring, clienttip, guide, battle, buff, shop, topup, yard, equip, task, dungeonselect | ~7 100 | ~330 тыс. | ~2 300 строк |
| 2. Предметы и герои | item, role, head, skill, npc | ~6 700 | ~290 тыс. | единицы |
| 3. Сюжет | dialogue | 8 826 | ~520 тыс. | 13 |
| 4. Справочник (лор, биографии) | handbook | 6 939 | ~410 тыс. | 0 |

Служебные метки сохраняются как есть: `$parameter1$`, `$heroine$` (имя игрока), `$B$` (перенос строки), `<color=…>…</color>`, `\n`.

## Словарь ключевых терминов (на утверждение)

### Обращения и базовые понятия
| EN | RU | Комментарий |
|---|---|---|
| Witch | Ведьма | |
| Doll / Dolls | Кукла / Куклы | так называются персонажи-бойцы |
| Master (так куклы обращаются к героине) | **Госпожа** | вариант: «Мастер» (так в старом переводе) |
| Summon | Призыв | |
| Ascension / Ascended | Возвышение / Возвышенная | |
| Evolution | Эволюция | |
| Enhancement / Enhance | Усиление / Усилить | |
| Intimacy | Близость | |
| Costume | Костюм | |
| Stamina | Выносливость | |
| Diamonds | Алмазы | |
| Gold Coins | Золотые монеты | |
| Mana | Мана | |
| Magic Quartz | Магический кварц | |
| Order Energy / Chaos Energy | Энергия Порядка / Энергия Хаоса | |
| Pray | Молитва | |
| Main Story | Основная история | |
| Dispatch | Экспедиция | |
| Support Points | Очки поддержки | |
| Guild | Гильдия | |
| Compact Item / Bulky Item | Малая мебель / Крупная мебель | |
| Wall Decor | Настенный декор | |
| Comfort | Уют | |
| Abnormality | Аномалия | |
| Chronospace / Chronospace Breach | Хронопространство / Хроноразлом | в старом переводе было «хронотроп» |
| Protector | Защитник / Защитница | |
| Saintess / Her Saintess | Святая / Её Святейшество | |
| Holy Church | Святая Церковь | |
| Chivalric Order | Рыцарский орден | |
| Six Ovates | Шесть Оватов | |
| Fallen God | Падший бог | |
| Geothermy | Геотермия | |
| ATK / DEF / HP / Crit / DMG | АТК / ЗАЩ / ОЗ / Крит. / урон | |

### Места
| EN | RU |
|---|---|
| Irminsul | Ирминсуль |
| Chrono Tower | Башня времени |
| Witch Courtyard | Двор ведьмы |
| Sanctuary | Святилище |
| Upper Domain / Lower Domain | Верхний Предел / Нижний Предел |
| Celestial Palace | Небесный дворец |
| Forest of Elves | Лес эльфов |
| Elf Lakeside | Эльфийское озеро |
| Cassiel | Кассиэль |
| Snegurochka Mountain | гора Снегурочка |
| Fomoire Island | остров Фомор |
| Lethe | Лета |
| Lunia | Луния |
| Muntenia | Мунтения |
| Floating Isles | Парящие острова |
| Hall of Origin | Зал Истоков |
| Otherworld / Underworld / Dreamworld | Иной мир / Подземный мир / Мир грёз |
| Space of Void / Abyss | Пространство Пустоты / Бездна |

### Имена (транслитерация, единая во всех текстах)
Acheronte — Ахеронта, Afallen — Афаллен, Akasha — Акаша (Little Akasha — Малышка Акаша), Amanami — Аманами,
Amane — Амане, Amorai — Аморай, Anemone — Анемона (Dark — Тёмная Анемона), Angling — Энглинг, Arcana — Аркана,
Ardisia — Ардизия, Asherah — Ашера, Avil — Авиль, Belar — Белар, Bellavita — Беллавита, Betsy — Бетси,
Caledonia — Каледония, Camilyne — Камилина, Carol — Кэрол, Cassis — Кассис, Catherine — Кэтрин, Celanya — Селанья,
Cersivey — Серсивей, Cetess — Сетесс, Claire — Клэр, Cortana — Кортана, Croche — Кроше, Curtana — Куртана,
Cuspidata — Куспидата, Cynetia — Синетия, Czerni — Черни, Dana — Дана (Goddess Dana — богиня Дана),
Danelim — Данелим, Datheios — Датейос, Dejase — Деджас, Dorin — Дорин, Eddine — Эддин, Elis — Элис, Ella — Элла,
Erina — Эрина, Ereshkigal — Эрешкигаль, Eulalia — Эулалия, Nocturna — Ноктюрна (Evernight — Ноктюрна Вечной Ночи),
Fey — Фэй, Flare — Флэр, Flora — Флора (Idol Flora — Флора-айдол), Garditis — Гардитис, Geisha — Гейша,
Goorveig — Гурвейг, Hadal — Хадал, Hauen — Хауэн, Hilda — Хильда, Inn & Lou — Инн и Лу, Isabel — Изабель,
Kamui — Камуи, Kapla — Капла, Kyphon — Кифон, La Crima — Ла Крима, Lilia — Лилия, Luan — Луань, Lucia — Люсия,
Lusonia — Лусония, Maja Kany — Майя Кани, Marina — Марина, Matveiffe — Матвейфф, Mayahuel — Майяуэль,
Metamorphoses — Метаморфозы, Mikoto — Микото, Miku — Мику, Mineer — Минир, Mortimer — Мортимер, Naiad — Наяда,
Nannar — Наннар, Nasha — Наша, Nemesi — Немези, Nicolis — Николис, Ninsar — Нинсар, Norn — Норн, Octavia — Октавия,
Pakane — Пакане, Parfait — Парфе, Parme — Парм, Phileanosis — Филеанозис, Phrygia — Фригия, Primula — Примула,
Raphan — Рафан, Ruda — Руда, Sally — Салли, Sanva — Санва, Sher — Шер, Shiroi — Сирои, Shuffle — Шаффл,
Sinmara — Синмара, Snowshine — Сноушайн, Suigetsu — Суйгэцу, Svalbard — Свальбард, Symbriette — Симбриетта,
Tama — Тама, Tuonel — Туонель (of Night — Ночная Туонель), Ushpia — Ушпия, Utu — Уту, U·Pollyben — У·Поллибен,
Valorf — Валорф, Vedare — Ведаре, Viola — Виола, Yothaya — Йотайя, Yui — Юи, Yurugu — Юругу.

Титулы кукол (Dragon Lass, Frost Witch и т. п.) переводятся по смыслу: «Дева-дракон», «Ледяная ведьма».

### Дополнения при переводе интерфейса
| EN | RU |
|---|---|
| Hall of Origin / Hall of Reversal | Зал Истоков / Зал Обращения |
| Intangible Barrier / Intangible Memory / Intangible Shifting | Неосязаемый барьер / Неосязаемое воспоминание / Неосязаемый сдвиг |
| Mana Dreamland / Equipment Dreamscape | Грёзы маны / Грёзы снаряжения |
| Ascension Trials / Skill Library | Испытания возвышения / Библиотека навыков |
| Broken Lands / Evil Return / Path Not Taken | Расколотые земли / Возвращение зла / Неизбранный путь |
| Dimensional Trials | Испытания измерений |
| Commission Board / Daily Commission | Доска поручений / Ежедневное поручение |
| Firefly Lampstand / Magic Tree / Cottage / Alchemy Lab / Fluorescence Villa | Светлячковый светильник / Волшебное дерево / Домик / Алхимическая лаборатория / Вилла сияния |
| Bond | Узы |
| Assisting Doll / Backup Doll | Кукла-помощник / Запасная кукла |
| Soul Mark / Energy Outbreak | Метка души / Энергетический всплеск |
| Mercury / Brimstone / Saltstone (типы кукол) | Ртутные / Серные / Соляные |
| Guardian / Destroyer / Assassin / Compeller / Healer / Mage | Страж / Разрушитель / Убийца / Повелитель / Целитель / Маг |
| Deliverer / Preacher | Избавитель / Проповедник |
| Silverbow / Bluen / Fellagood / Soleil / Deluca / Lyne / Soluk | Серебряный Лук / Блюэн / Феллагуд / Солей / Делука / Лайн / Солук |
| Frog Chevalier (Phrygia, он) | Лягушачий рыцарь |
| Deathscythe / Dimension Overseer / Hervoraltar | Коса смерти / Надзиратель измерений / Херворалтар |
| Solaris Dimas the Sky Dominator | Соларис Димас, Владычица небес |

### Типографика (ограничение шрифтов игры)
В шрифтах игры нет «ёлочек» и знака минус (−, –). Используем “лапки” (“ ”), обычный дефис (-) и тире (—).
