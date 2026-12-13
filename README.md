# SLeepRW-Public

[Переносимый сервер для Windows](#переносимый-сервер-для-windows-x64) · [Portable Windows server](#portable-server-for-windows-x64)

## Запуск на новом ПК или сервере

**Что нужно установить:** Node.js 20+, Python 3.10+ (для инструментов в `tools/`), по желанию adb (заливка данных на телефон по USB).

```sh
git clone <этот репозиторий>
cd SLeepRW-Public
npm ci
pip install -r tools/requirements.txt
npm start
```

Аккаунты, гильдии и арена создаются сами при первом запуске (пустые). Панель — `http://localhost:5000/admin` (только с этого ПК; в Docker — по паролю), страница для игроков — `http://<адрес сервера>:5000/`.

**Чего нет в репозитории** (большое или личное) — перенесите со старого ПК вручную:

| Что | Зачем | Куда |
|---|---|---|
| Папка данных игры `com.YoStarEN.RevivedWitch/files/gamedata` (~4 ГБ) | перевод, правки клиента, сборка данных для загрузки, заливка на телефон | путь — `GameDataDir` в `config.json` (или переменная `GAMEDATA_DIR`) |
| `com.YoStarEN.RevivedWitch/files/apk_key` | ключ подписи нашего APK. **Без него новый APK не встанет поверх старого** — игрокам придётся переустанавливать игру | рядом с папкой данных игры (`<GameDataDir>/../apk_key`) |
| Файл игры `.xapk` | сборка APK | рядом с папкой проекта (или `XapkPath` в `config.json`) |
| `src/data/Accounts.json`, `Guilds.json`, `Arena.json`, `settings/snapshots` | прогресс игроков | туда же |

Без папки данных игры сервер и игра работают; не будет только перевода, правок клиента, сборки патчей/APK и заливки на телефон. Запуск в Docker — см. [DOCKER.md](DOCKER.md).

После переноса соберите на вкладке «Телефон» данные для загрузки и APK с адресом нового сервера.

### Переносимый сервер для Windows x64

Распакуйте весь ZIP в папку, куда у вас есть доступ на запись. Передайте файлы игры и исходный `.xapk` отдельно от серверного ZIP. Для запуска сервера и сборки клиента по Wi‑Fi достаточно встроенных инструментов. Устанавливать Node.js, npm, Python, Docker, Java или ADB отдельно не требуется.

```text
Revived Witch Server/
├── Start Server.exe
├── app/
│   └── config.json
├── runtime/
├── RevivedWitch.xapk
└── com.YoStarEN.RevivedWitch/
    └── files/
        └── gamedata/
            └── main/res/version.meta
```

Файл `.xapk` можно оставить под его исходным именем. Положите рядом с EXE один такой файл. Если файлы игры или XAPK уже лежат в другом месте, откройте `app/config.json` и добавьте или измените поля `GameDataDir` и `XapkPath`. Первое поле указывает на папку `gamedata`, второе — на сам файл `.xapk`. Относительные пути считаются от папки `app`. В абсолютных путях JSON удобно использовать прямые слеши, например `D:/Games/Revived Witch/files/gamedata`.

1. Запустите `Start Server.exe`, оставьте окно открытым и откройте [админку на этом ПК](http://127.0.0.1:5000/admin/).
2. Откройте вкладку **Телефон**, найдите блок **Игра сама скачивает данные (как в оригинале)** и укажите локальный IPv4 компьютера, например `192.168.1.50`, и порт `5000`. Нажмите **Собрать данные для загрузки**, дождитесь окончания, затем нажмите **Собрать APK**.
3. Подключите телефон к той же локальной сети и откройте на нём `http://192.168.1.50:5000/apk`, подставив свой IP. Установите APK и запустите игру. При первом запуске она скачает несколько гигабайт данных. Если телефон не подключается, проверьте доступность TCP-портов `5000` и `50000` через брандмауэр Windows в локальной сети.

Чтобы остановить сервер, нажмите **Ctrl+C** в его окне. При обновлении распакуйте новый ZIP в отдельную папку. Перенесите файлы `Accounts.json`, `Guilds.json`, `Arena.json` из `app/src/data`, если они есть. Свои настройки из `app/settings` объедините с новыми настройками, чтобы сохранить и свои правки, и новый ассортимент магазина. Сохраните путь к данным игры и ключ подписи `files/apk_key`, чтобы новый APK устанавливался поверх предыдущего. После изменений файлов игры пересоберите данные для загрузки. APK пересобирайте при смене адреса сервера или исходного XAPK.

Для создания ZIP на Windows установите зависимости проекта через `npm ci` и зависимости Python через `pip install -r tools/requirements.txt`. Запустите сборку от чистого коммита, например:

```powershell
python tools/build_portable.py --ref HEAD --node C:/path/to/node.exe --output Revived-Witch-Server-Windows-x64.zip
```

# EN documentation

### Portable server for Windows x64

Extract the entire ZIP into a folder you can write to. The game data and original `.xapk` are supplied separately from the server ZIP. The bundle includes the runtimes for the server and Wi‑Fi client build. You can run both without installing Node.js, npm, Python, Docker, Java, or ADB.

```text
Revived Witch Server/
├── Start Server.exe
├── app/
│   └── config.json
├── runtime/
├── RevivedWitch.xapk
└── com.YoStarEN.RevivedWitch/
    └── files/
        └── gamedata/
            └── main/res/version.meta
```

Keep one `.xapk` next to the EXE. It can keep its original filename. If the game data or XAPK is elsewhere, set `GameDataDir` and `XapkPath` in `app/config.json`. Point `GameDataDir` to the `gamedata` folder and `XapkPath` to the `.xapk` file. Relative paths start from `app`. Use forward slashes in absolute JSON paths, for example `D:/Games/Revived Witch/files/gamedata`.

1. Run `Start Server.exe`, leave its window open, and open the [admin panel on the server PC](http://127.0.0.1:5000/admin/).
2. Open **Phone**. In the network download section, enter the PC's local IPv4 address, such as `192.168.1.50`, and port `5000`. Click **Build download data**, wait for it to finish, then click **Build APK**.
3. Connect the phone to the same local network. In the phone's browser, open `http://192.168.1.50:5000/apk` with your own IP address. Install and launch the APK. The first launch downloads several gigabytes of game data. If the phone cannot connect, check that Windows Firewall allows local access to TCP ports `5000` and `50000`.

To stop the server, press **Ctrl+C** in its window. To upgrade, extract the new ZIP to a separate folder. Copy any `Accounts.json`, `Guilds.json`, and `Arena.json` files from `app/src/data`. Merge your custom settings from `app/settings` with the new versions to keep both your changes and the new shop entries. Keep your game data path and the `files/apk_key` signing key so the new APK can replace the installed version. Rebuild the download data after editing game files. Rebuild the APK when you change the server address or use a different source XAPK.

To build the server ZIP yourself on Windows, run `npm ci` and `pip install -r tools/requirements.txt`, then build from a committed revision:

```powershell
python tools/build_portable.py --ref HEAD --node C:/path/to/node.exe --output Revived-Witch-Server-Windows-x64.zip
```
