# Monitor

Форк [Zabbix 8.0.0](https://www.zabbix.com/) с полностью переписанным веб-интерфейсом:
PHP-фронтенд замещается SPA на React + TypeScript, работающим через JSON-RPC API Zabbix.
Серверная часть (C), база данных и шаблоны мониторинга остаются от Zabbix.

Название рабочее и будет изменено.

## Структура

- `web/` — новый интерфейс (React 19, Vite, TanStack Router/Query, Tailwind CSS).
- `ui/` — PHP-интерфейс Zabbix (постепенно замещается) и JSON-RPC endpoint.
- `src/` — Zabbix server/proxy/agent.

## Разработка интерфейса

Требуется работающий Zabbix 8.0 (сервер + БД + PHP frontend) и Node.js 22+.

```sh
cd web
npm install
# адрес PHP frontend Zabbix, на который проксируются API-запросы дев-сервера:
echo VITE_API_TARGET=http://localhost:8080 > .env.local
npm run dev
```

Проверки: `npm run check` (типы, линт, тесты, сборка).

Архитектура, конвенции и роадмап — в [AGENTS.md](AGENTS.md).

## Лицензия

AGPL-3.0-only, как и апстрим Zabbix — см. [COPYING](COPYING).