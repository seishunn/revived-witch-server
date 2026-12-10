#!/bin/sh
# Сохраняемые файлы сервера живут в /data (том Docker), чтобы не пропадать при пересборке контейнера.
set -e
mkdir -p /data

# аккаунты: новый сервер — пустой список, игроки регистрируются сами при входе (AutoRegister)
[ -f /data/Accounts.json ] || echo '{}' > /data/Accounts.json
ln -sf /data/Accounts.json /app/src/data/Accounts.json

# настройки панели: при первом запуске — копия начальных
[ -d /data/settings ] || cp -r /app/settings-default /data/settings
rm -rf /app/settings
ln -s /data/settings /app/settings

if [ -z "$PUBLIC_IP" ]; then
  echo "!!! Не задан PUBLIC_IP — адрес этого ПК, на который настроена игра (файл .env). Игра не сможет подключиться."
fi
echo "Сервер: игра -> http://${PUBLIC_IP:-?}:5000, панель -> http://localhost:5000/admin (логин admin)"

exec npx ts-node --transpile-only src/index.ts
