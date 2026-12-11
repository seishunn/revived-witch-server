const path = require('node:path');
const fs = require('node:fs');
process.chdir(__dirname);

process.env.TS_NODE_PROJECT = path.join(__dirname, 'tsconfig.json');
require('ts-node/register/transpile-only');

const { SdkServer, GameServer, GameDataDir, UpdateDir } = require('./config.json');
const python = path.join(__dirname, '..', 'runtime', 'python', 'python.exe');
if (fs.existsSync(python)) process.env.PYTHON_EXECUTABLE = python;
if (!process.env.GAMEDATA_DIR && (!GameDataDir || !fs.existsSync(path.join(GameDataDir, 'main', 'res', 'version.meta')))) {
    process.env.GAMEDATA_DIR = path.join(__dirname, 'docker', 'gamedata');
    if (!process.env.UPDATE_DIR && !UpdateDir)
        process.env.UPDATE_DIR = path.resolve(__dirname, '..', 'com.YoStarEN.RevivedWitch', 'files', 'update');
}
const { writeJson } = require('./src/data/LoadConfig');
const server = require('./src/index').default;

console.log(`Админка: http://127.0.0.1:${SdkServer.port}/admin/`);
console.log(`Порты игры: ${SdkServer.port} и ${GameServer.port}. Чтобы остановить сервер, нажмите Ctrl+C.`);

let stopping = false;
async function stop() {
    if (stopping) return;
    stopping = true;
    try {
        await writeJson(path.join(__dirname, 'src/data/Accounts.json'), server.AccountData);
        console.log('Данные аккаунтов сохранены.');
        process.exit(0);
    } catch {
        console.error('Не удалось сохранить данные аккаунтов.');
        process.exit(1);
    }
}

process.on('SIGINT', stop);
process.on('SIGBREAK', stop);
