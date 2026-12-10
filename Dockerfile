# Сервер Revived Witch в Docker. Запуск: docker compose up -d --build (подробно — DOCKER.md)
FROM node:22-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY tsconfig.json config.json ./
COPY src ./src
# настройки панели (магазин, баннеры, новости…) — начальные; при первом запуске копируются в /data/settings
COPY settings ./settings-default
# version.meta частей игры — игра сверяет версию при входе (сами файлы игры у неё свои)
COPY docker/gamedata /gamedata
COPY docker/entrypoint.sh /entrypoint.sh

# всё, что сервер сохраняет (аккаунты, гильдии, арена, настройки панели), лежит в /data
ENV GAMEDATA_DIR=/gamedata \
    ARENA_FILE=/data/Arena.json \
    GUILDS_FILE=/data/Guilds.json
VOLUME /data
EXPOSE 5000 50000

ENTRYPOINT ["sh", "/entrypoint.sh"]
