// Загрузка данных игры «как в оригинале»: чистая игра сама качает данные с этого сервера.
// Патчи (.nekodata) собирает tools/update_build.py (кнопка в панели, вкладка «Телефон»).
import express, { Express, Request } from 'express';
import fs from 'fs';
import path from 'path';
import Config from '../../config.json';

const gameData = process.env.GAMEDATA_DIR || (Config as any).GameDataDir;
export const GameDataDir: string = gameData ? path.resolve(gameData) : '';
// сюда кладутся собранные патчи и APK (рядом с папкой данных игры, не в репозитории)
const updates = process.env.UPDATE_DIR || (Config as any).UpdateDir;
export const UpdateDir: string = updates ? path.resolve(updates) : (GameDataDir ? path.join(GameDataDir, '..', 'update') : '');

function readJson(file: string): any {
    try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch { return null; }
}

// адрес, по которому игра достучалась до сервера, — им и отвечаем (работает и в локальной сети, и через интернет)
function hostOf(req: Request): string {
    return `http://${req.headers.host}`;
}

function withHost(vm: any, host: string): any {
    const fix = (u: string) => String(u).replace(/^https?:\/\/[^/]+/, host);
    for (const k of ['versionserver', 'downloadserver']) if (Array.isArray(vm[k])) vm[k] = vm[k].map(fix);
    for (const s of Object.values<any>(vm.subresource || {})) if (Array.isArray(s.versionserver)) s.versionserver = s.versionserver.map(fix);
    return vm;
}

export function RegisterUpdateRoutes(app: Express) {
    if (!GameDataDir) return;
    app.all('/update/android/:channel/:name/version.meta', (req, res, next) => {
        const vm = readJson(path.join(GameDataDir, req.params.name, 'res', 'version.meta'));
        if (!vm) return next();
        res.json(withHost(vm, hostOf(req)));
    });
    // список патчей: отдаём, только если собранные патчи доводят игру ровно до текущей версии сервера
    app.all('/update/android/:channel/:name/patch.meta', (req, res) => {
        const vm = readJson(path.join(GameDataDir, req.params.name, 'res', 'version.meta'));
        const patches = UpdateDir ? readJson(path.join(UpdateDir, req.params.name, 'patch.meta')) : null;
        if (vm && Array.isArray(patches) && patches.length && patches[patches.length - 1].to === vm.version) return res.json(patches);
        res.json([]);
    });
    app.get('/update/android/:channel/:name/:file', (req, res, next) => {
        if (!UpdateDir || !/^[\w.-]+\.nekodata$/.test(req.params.file) || !/^[\w.-]+$/.test(req.params.name)) return next();
        const file = path.join(UpdateDir, req.params.name, req.params.file);
        if (!fs.existsSync(file)) return next();
        res.sendFile(file, { acceptRanges: true, cacheControl: false });
    });
    // APK для игроков: открыть http://<адрес сервера>:5000/apk в браузере телефона
    const apk = (_req: Request, res: express.Response) => {
        const file = UpdateDir && path.join(UpdateDir, 'RevivedWitch.apk');
        if (!file || !fs.existsSync(file)) return res.status(404).type('text/plain; charset=utf-8').send('APK ещё не собран (панель → Телефон)');
        res.download(file, 'RevivedWitch.apk');
    };
    app.get('/apk', apk);
    app.get('/download/RevivedWitch.apk', apk);
}
