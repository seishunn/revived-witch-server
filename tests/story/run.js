// Проверка сюжета: прогоняет сценарии scenarios/*.ts и сравнивает с эталоном expected/*.txt.
//   npm run story-check            — проверить (ничего не меняет)
//   npm run story-check -- 3       — только сценарий номер 3 (или часть имени: -- chapter_6)
//   npm run story-check -- --update — записать текущий результат как новый эталон (только если изменение задумано!)
// Подробно — README.md рядом.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const DIR = __dirname, PROJECT = path.resolve(DIR, '../..');
const args = process.argv.slice(2);
const update = args.includes('--update');
const filter = args.filter(a => !a.startsWith('--'));
const scenarios = fs.readdirSync(path.join(DIR, 'scenarios')).filter(f => f.endsWith('.ts')).sort()
    .filter(f => !filter.length || filter.some(x => f.startsWith(x + '_') || f.includes(x)  && isNaN(Number(x))));

function runOne(file) {
    return new Promise(resolve => {
        const tsNode = path.join(PROJECT, 'node_modules', 'ts-node', 'dist', 'bin.js');
        const p = spawn(process.execPath, [tsNode, '--transpile-only', '-P', 'tsconfig.json', path.join(DIR, 'scenarios', file)],
            { cwd: PROJECT, stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '', err = '';
        const timer = setTimeout(() => p.kill(), 15 * 60 * 1000);
        p.stdout.on('data', d => out += d);
        p.stderr.on('data', d => err += d);
        p.on('close', code => {
            clearTimeout(timer);
            const lines = out.split(/\r?\n/).filter(l => l.startsWith('@@')).map(l => l.slice(3));
            resolve({ file, code, lines, err });
        });
    });
}

function firstDiff(a, b) {
    const n = Math.max(a.length, b.length);
    const out = [];
    for (let i = 0; i < n && out.length < 12; i++) {
        if (a[i] === b[i]) continue;
        // ближайший заголовок шага выше — где именно разошлось
        let j = i; while (j > 0 && !(b[j] || a[j] || '').startsWith('---')) j--;
        if (!out.length) out.push(`   шаг: ${(b[j] || a[j] || '').trim()}`);
        out.push(`   строка ${i + 1}:`, `     было: ${a[i] ?? '(нет)'}`, `     стало: ${b[i] ?? '(нет)'}`);
    }
    return out;
}

(async () => {
    if (!scenarios.length) { console.log('Нет сценариев'); process.exit(1); }
    console.log(`Сюжетные прогоны: ${scenarios.length} (параллельно)…`);
    const t0 = Date.now();
    const results = await Promise.all(scenarios.map(runOne));
    let failed = 0;
    for (const r of results) {
        const name = r.file.replace(/\.ts$/, '');
        const exp = path.join(DIR, 'expected', name + '.txt');
        const crashed = r.code !== 0 || r.lines.some(l => l.startsWith('ERR')) || !r.lines.length;
        if (crashed) {
            failed++;
            console.log(`✗ ${name}: сценарий упал (код ${r.code})`);
            console.log((r.lines.filter(l => l.startsWith('ERR')).join('\n') || r.err.split('\n').slice(-15).join('\n')).slice(0, 3000));
            continue;
        }
        if (update) {
            fs.writeFileSync(exp, r.lines.join('\n') + '\n');
            console.log(`↻ ${name}: эталон записан (${r.lines.length} строк)`);
            continue;
        }
        if (!fs.existsSync(exp)) { failed++; console.log(`? ${name}: эталона нет — запустите с --update`); continue; }
        const want = fs.readFileSync(exp, 'utf8').replace(/\r/g, '').split('\n').filter(Boolean);
        if (want.join('\n') === r.lines.join('\n')) { console.log(`✓ ${name}: совпадает (${r.lines.length} строк)`); continue; }
        failed++;
        fs.writeFileSync(path.join(DIR, 'expected', name + '.actual.txt'), r.lines.join('\n') + '\n');
        console.log(`✗ ${name}: ОТЛИЧАЕТСЯ от эталона`);
        console.log(firstDiff(want, r.lines).join('\n'));
        console.log(`   полный результат: tests/story/expected/${name}.actual.txt`);
    }
    console.log(`Готово за ${Math.round((Date.now() - t0) / 1000)} с. ${failed ? `Расхождений: ${failed}` : 'Сюжет не изменился.'}`);
    process.exit(failed ? 1 : 0);
})();
