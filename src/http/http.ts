import express, { Request, Response } from 'express';
import { router } from './router';
import { server_router } from './server_router';
import path from 'path';
import Config from '../../config.json';
import AdminRouter from '../admin/AdminRouter';
import { GameRouter } from '../admin/Notices';
import { RegisterUpdateRoutes } from './UpdateServer';
import PlayerRouter from '../player/PlayerRouter';

const app = express();

// Лог всех HTTP-запросов (видно, что запрашивает игра)
app.use((req, res, next) => {
  res.on('finish', () => console.log(`[HTTP] ${res.statusCode} ${req.method} ${req.originalUrl}`));
  next();
});

// Сервер обновлений: игра проверяет version.meta и т.п.
// /update/android/<канал>/<name>/<файл>  ->  <GameDataDir>/<name>/res/<файл>
const gameDataDir: string = process.env.GAMEDATA_DIR || (Config as any).GameDataDir; // в Docker — GAMEDATA_DIR
// version.meta (с адресом, по которому пришла игра), patch.meta, сами патчи и APK — см. UpdateServer.ts
RegisterUpdateRoutes(app);
if (gameDataDir) {
  app.use('/update/android/:channel/:name', (req, res, next) => {
    const dir = path.join(gameDataDir, req.params.name, 'res');
    express.static(dir, { fallthrough: true })(req, res, next);
  });
  // Нет патчей: версия на сервере = локальной версии игры
  app.all('/update/android/:channel/:name/patch.meta', (_req, res) => {
    res.json([]);
  });
  // Нет обновлений приложения (словарь пакет -> {latestversion, appurl, ...})
  app.all('/update/android/:channel/:name/appupdate.meta', (_req, res) => {
    res.json({});
  });
}

// Объявления (колокольчик в игре) — редактируются в панели, вкладка «Новости»
app.use('/announcement', GameRouter());

// Заглушки объявлений и отправки логов
app.all('/announcement*', (_req, res) => { res.json({ result: 0, data: [] }); });
app.all('//api/feedbacks*', (_req, res) => { res.json({ result: 0 }); });
app.all('/api/feedbacks*', (_req, res) => { res.json({ result: 0 }); });

// Веб-панель (только с этого ПК): http://localhost:5000/admin
app.use('/admin', AdminRouter);
// Страница для игроков (с любого устройства): скачать игру, выдать себе предметы по почте
app.use('/play', PlayerRouter);
app.get('/', (_req, res) => res.redirect('/play/'));

app.use('/api',router);
app.use('/server',server_router);

app.all('/ip', (_req, res) => { //游戏所需API
    enum IPServerResponseResultType {
        RESULT_SUCCESS = 0, //返回结果：选服成功
        RESULT_FAIL_1 = 1,  //选服失败：不存在的服务器id
        RESULT_FAIL_3 = 3,  //选服失败：所有服务器的注册人数已满
        RESULT_FAIL_4 = 4,  //选服失败：所选服务器未注册link地址信息
        RESULT_FAIL_5 = 5,  //选服失败：所选服务器注册的link地址不可用
        RESULT_FAIL_7 = 7,  //选服失败：白名单拦截
        RESULT_FAIL_8 = 8,  //选服失败：停止新用户注册
    }
    // Отдаём тот IP, по которому клиент достучался до этого сервера
    // в Docker адрес внутри контейнера игре не подходит — там берём PUBLIC_IP (адрес ПК, на который настроена игра)
    const localIp = process.env.PUBLIC_IP || (_req.socket.localAddress || '127.0.0.1').replace(/^::ffff:/, '');
    const data = {
      ip: localIp,
      port: 50000,
      result: IPServerResponseResultType.RESULT_SUCCESS,
    };
    res.json(data);
});

export default app;
