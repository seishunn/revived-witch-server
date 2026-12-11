# SLeepRW-Public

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

Готовый ZIP распакуйте в доступную для записи папку и запустите `Start Server.exe`. Node.js и Python для сборки APK и патчей уже внутри. Для установки по Wi‑Fi положите `.xapk` и папку `com.YoStarEN.RevivedWitch` рядом с EXE. Если данные лежат в другом месте, задайте `GameDataDir` и при необходимости `XapkPath` в `app/config.json`. Относительные пути считаются от `app`.

В админке в разделе **Телефон → Загрузка по сети** укажите локальный IP компьютера и порт 5000. Соберите данные для загрузки, затем APK. На телефоне в той же сети откройте `http://<IP-компьютера>:5000/apk`. ADB нужен для работы с USB или эмулятором.

Для создания ZIP на Windows установите зависимости проекта через `npm ci` и зависимости Python через `pip install -r tools/requirements.txt`. Запустите сборку от чистого коммита, например:

```powershell
python tools/build_portable.py --ref HEAD --node C:/path/to/node.exe --output Revived-Witch-Server-Windows-x64.zip
```

## CN documentation

### 简介
这是一个完全免费的复苏的魔女模拟器。服务器仍有很多功能并不正常运行。请注意，此服务端为新手练手项目。

### 使用方法

1. **安装Node.js**：首先安装Node.js。
2. **启动服务器**：输入`npm start`开启服务器。如果下载缓慢，可以考虑使用镜像源。
3. **配置客户端**：
   - 使用[https://github.com/dormant-witch/nekofs](https://github.com/dormant-witch/nekofs)修改游戏客户端的`cfg.nekodata`中的配置文件，转向到服务器。
   - 客户端会请求`http://你的IP:你的端口/ip`，该接口需要返回如下JSON格式的数据：
     ```json
     {
       "ip": "游戏服务端IP",
       "port": 50000,
       "result": 0
     }
     ```
   - 注意：`file.meta`文件需要同时修改CRC32等校验值（具体步骤不再赘述）。

4. **进入游戏**：配置完成后，进入游戏即可。

### 功能列表

- [ ] SDK, IP服务器
- [x] 进入游戏
- [x] 编队
- [ ] 获取角色（可以通过修改来获取角色）
- [ ] 抽卡
- [ ] 获取物品
- [ ] 地下城
- [ ] 剧情修复

### 免责声明
本服务器仅供学习参考，禁止任何商用行为。造成的后果请自行承担，禁止售卖服务端源码。

<br>
<br>
<br>

---
# EN documentation

### Introduction
This is a completely free Revived Witch simulator. The server still has many functions that are not working properly. Please note that this server is a training project.

### Usage

1. **Install Node.js**：First, install Node.js and npm.
2. **Start the server**：Run the command `npm start` to start the server. If the download is slow, you can consider using a mirror source.
3. **Configuring the client**：
   - Use[https://github.com/dormant-witch/nekofs](https://github.com/dormant-witch/nekofs) to modify the configuration file `cfg.nekodata` of the game client to redirect to your server.
   - The client will request `http://yourIP:yourport/ip`, and the interface needs to return data in the following JSON format：
     ```json
     {
       "ip": "GameServerIP",
       "port": 50000,
       "result": 0
     }
     ```
   - Note: The `file.meta` file needs to modify the CRC32 and other checksum values ​​at the same time (the specific steps will not be repeated here).

4. **Enter the game**：After the configuration is complete, enter the game.

### Features List

- [ ] SDK, IP server
- [x] Enter the game
- [x] Formations
- [ ] Get the doll (you can get the doll by modifying it)
- [ ] Gacha
- [ ] Get items
- [ ] Dungeons
- [ ] Fix story

### Disclaimer
The software is provided as learning reference. Commercial use is strictly prohibited. The authors cannot be held accountable to any damages done to you, your data, or your device. Selling or redistributing this software with any profits is prohibited.
