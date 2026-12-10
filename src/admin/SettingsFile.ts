// Настройки, которые меняет веб-панель, лежат в папке SLeepRW-Public/settings/*.json.
// Если файла нет — используются значения по умолчанию из кода (как было до панели).
import fs from 'fs';
import path from 'path';

export const RootDir = path.resolve(__dirname, '../..');          // SLeepRW-Public
export const SettingsDir = path.join(RootDir, 'settings');
export const CacheDir = path.join(SettingsDir, 'cache');            // выгрузка из клиента (rwtext.py export)
export const TranslationDir = path.join(SettingsDir, 'translation'); // перевод: <таблица>.json
// инструменты на Python (перевод, сборка патчей и APK, заливка на телефон) — SLeepRW-Public/tools
export const ToolsDir = fs.existsSync(path.join(RootDir, 'tools')) ? path.join(RootDir, 'tools') : path.resolve(RootDir, '../tools');

export function ReadSettings<T>(name: string): T | undefined {
    try {
        const file = path.join(SettingsDir, name);
        if (!fs.existsSync(file)) return undefined;
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
        console.log(`[Settings] не удалось прочитать ${name}: ${e}`);
        return undefined;
    }
}

export function WriteSettings(name: string, data: any) {
    const file = path.join(SettingsDir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // сначала во временный файл, потом переименование — чтобы не получить полузаписанный файл
    fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(file + '.tmp', file);
}
