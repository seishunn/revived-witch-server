"""Build the standalone Windows server from a clean Git revision."""
import argparse
from importlib.metadata import distribution
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parent.parent
PORTABLE = ROOT / "tools" / "portable"
BLOCKED_PATHS = (
    "settings/notice-img/", "settings/backup/", "settings/deleted/", "settings/snapshots/",
    "settings/player_sessions.json", "settings/translation_state.json",
    "settings/cache/phone_", "settings/cache/apk_ui.nekodata", "src/data/Accounts.json",
    "src/data/Arena.json", "src/data/Guilds.json", "src/SpringFestival.json",
)
README = """Revived Witch Server для Windows x64

1. Распакуйте весь ZIP в папку, куда можно записывать файлы.
2. Запустите Start Server.exe. Оставьте окно открытым, пока пользуетесь сервером.
3. Админка на этом ПК — http://127.0.0.1:5000/admin/
4. Остановка — Ctrl+C в окне сервера. Аккаунты сохраняются в app/src/data,
   настройки магазина и событий — в app/settings.

Устанавливать Node.js, npm, Python и Docker для запуска сервера и сборки APK не нужно.
Папки app и runtime должны оставаться рядом с Start Server.exe.
Полная инструкция на русском и английском находится в README.md.

Установка клиента по Wi-Fi

1. Рядом с Start Server.exe положите один .xapk и папку com.YoStarEN.RevivedWitch.
   Полный путь к данным будет com.YoStarEN.RevivedWitch/files/gamedata.
   Для другой папки задайте GameDataDir в app/config.json. Если переносите также
   папку результатов сборки, задайте UpdateDir там же. Для XAPK вручную можно
   указать XapkPath. Относительные пути считаются от папки app.
2. В админке откройте «Телефон». В блоке «Загрузка по сети» укажите IPv4-адрес
   компьютера с сервером в локальной сети и порт 5000. Нажмите «Собрать данные
   для загрузки» и дождитесь завершения. Затем нажмите «Собрать APK».
3. На телефоне в той же сети откройте http://IPv4-адрес-компьютера:5000/apk,
   установите APK и запустите игру. Данные загрузятся с сервера. Порты сервера
   5000 и 50000 должны быть доступны телефону в локальной сети.

Сборка сама создаёт ключ подписи APK. Для установки поверх уже установленной
версии нужна та же подпись. Ключ хранится в папке apk_key рядом с папкой
результатов сборки (update).

XAPK, файлы игры и готовый APK передаются отдельно. Для Wi-Fi ADB и Java не
нужны. Для загрузки по USB и правок в эмуляторе нужен ADB. Инструменты для
шрифтов и перевода могут требовать дополнительные зависимости.
"""


def copy_node_packages(destination: Path, app: Path):
    manifest = json.loads((app / "package.json").read_text(encoding="utf-8"))
    lock = json.loads((app / "package-lock.json").read_text(encoding="utf-8"))["packages"]
    copied = set()

    def copy_package(name: str, origin: Path):
        for directory in (origin, *origin.parents):
            package = directory / "node_modules" / name
            if (package / "package.json").is_file():
                break
            if directory == ROOT:
                raise RuntimeError(f"Не установлен пакет {name} (запустите npm ci в проекте)")
        else:
            raise RuntimeError(f"Не найден пакет {name}")
        relative = package.relative_to(ROOT)
        if relative in copied:
            return
        info = json.loads((package / "package.json").read_text(encoding="utf-8"))
        if lock.get(relative.as_posix(), {}).get("version") != info.get("version"):
            raise RuntimeError(f"Версия {relative} не совпадает с package-lock.json")
        copied.add(relative)
        shutil.copytree(package, destination / relative, ignore=shutil.ignore_patterns("node_modules"))
        for dependency in info.get("dependencies", {}):
            copy_package(dependency, package)

    for name in (*manifest["dependencies"], "ts-node", "typescript"):
        copy_package(name, ROOT)


def copy_python(runtime: Path):
    if sys.platform != "win32" or sys.maxsize <= 2**32:
        raise RuntimeError("Для сборки нужен 64-битный Python под Windows")
    source = Path(sys.base_prefix)
    runtime.mkdir()
    version = f"python{sys.version_info.major}{sys.version_info.minor}"
    for name in ("python.exe", "python3.dll", version + ".dll", "LICENSE.txt"):
        shutil.copy2(source / name, runtime)
    for dll in source.glob("vcruntime*.dll"):
        shutil.copy2(dll, runtime)
    shutil.copytree(source / "DLLs", runtime / "DLLs")
    shutil.copytree(source / "Lib", runtime / "Lib", ignore=shutil.ignore_patterns(
        "site-packages", "__pycache__", "test", "tests", "tkinter", "idlelib", "turtledemo", "ensurepip",
    ))
    packages = runtime / "Lib" / "site-packages"
    for name in ("lz4", "cryptography", "cffi", "pycparser", "typing_extensions"):
        package = distribution(name)
        for file in package.files or ():
            if ".." in file.parts or "__pycache__" in file.parts:
                continue
            path = Path(package.locate_file(file))
            if path.is_file():
                target = packages / file
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(path, target)
    (runtime / (version + "._pth")).write_text(".\nDLLs\nLib\nLib/site-packages\n", encoding="ascii")
    subprocess.run([str(runtime / "python.exe"), "-c", "import lz4.block; from cryptography.hazmat.primitives.asymmetric import rsa; rsa.generate_private_key(public_exponent=65537, key_size=2048)"], check=True)


def create_bundle(revision: str, node: Path, archive_path: Path):
    if archive_path.exists():
        raise FileExistsError(archive_path)
    node = node.resolve(strict=True)
    version = subprocess.check_output([str(node), "-p", "process.platform + ':' + process.arch + ':' + process.version"], text=True).strip()
    if not version.startswith("win32:x64:"):
        raise RuntimeError("Нужен node.exe для Windows x64")
    compiler = Path(os.environ["WINDIR"]) / "Microsoft.NET" / "Framework64" / "v4.0.30319" / "csc.exe"
    archive_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="rw-portable-", dir=archive_path.parent) as tmp:
        work = Path(tmp)
        bundle = work / "Revived Witch Server"
        app = bundle / "app"
        runtime = bundle / "runtime"
        app.mkdir(parents=True)
        runtime.mkdir()

        source = work / "source.zip"
        subprocess.run([
            "git", "archive", "--format=zip", f"--output={source}", revision, "--", "src", "settings", "tools",
            "docker/gamedata", "config.json", "package.json", "package-lock.json", "tsconfig.json", "LICENSE", "README.md",
        ], cwd=ROOT, check=True)
        with zipfile.ZipFile(source) as exported:
            for member in exported.infolist():
                name = member.filename
                if name.startswith(BLOCKED_PATHS) or name.endswith((".apk", ".xapk", ".nekodata", ".bak", ".orig")):
                    continue
                exported.extract(member, app)
        (app / "README.md").replace(bundle / "README.md")

        config_path = app / "config.json"
        config = json.loads(config_path.read_text(encoding="utf-8"))
        config.update(GameDataDir="../com.YoStarEN.RevivedWitch/files/gamedata", Adb="adb.exe", MuipKey=secrets.token_hex(32))
        config.pop("XapkPath", None)
        config.pop("UpdateDir", None)
        for key in ("username", "password"):
            if key in config.get("Database", {}):
                config["Database"][key] = ""
        config_path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        (app / "settings" / "comments.json").write_text("{}\n", encoding="utf-8")
        (app / "settings" / "notices.json").write_text("[]\n", encoding="utf-8")
        copy_node_packages(app, app)

        shutil.copy2(node, runtime / "node.exe")
        shutil.copy2(node.with_name("LICENSE"), runtime / "LICENSE")
        copy_python(runtime / "python")
        shutil.copy2(PORTABLE / "start-server.cjs", app)
        (bundle / "START-HERE.txt").write_text(README, encoding="utf-8-sig")
        subprocess.run([
            str(compiler), "/nologo", "/platform:x64", "/target:exe", "/codepage:65001",
            f"/out:{bundle / 'Start Server.exe'}", str(PORTABLE / "ServerLauncher.cs"),
        ], check=True)

        staged_archive = work / "bundle.zip"
        with zipfile.ZipFile(staged_archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as output:
            for file in sorted(bundle.rglob("*")):
                if file.is_file():
                    output.write(file, file.relative_to(work))
        staged_archive.replace(archive_path)
    print(f"{archive_path} ({archive_path.stat().st_size / 1024 ** 2:.1f} MiB, {version})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", default="newrepo/main", help="Git revision with the server source")
    parser.add_argument("--node", type=Path, required=True, help="path to Windows x64 node.exe")
    parser.add_argument("--output", type=Path, required=True, help="output ZIP file")
    options = parser.parse_args()
    create_bundle(options.ref, options.node, options.output.resolve())
