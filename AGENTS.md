# Monitor — хартия проекта

Monitor (рабочее название, будет изменено) — форк Zabbix 8.0.0. Задача: полностью заменить
PHP-интерфейс (`ui/`) современным SPA на React, сохранив серверную часть Zabbix (C) и базу данных.
Агент на Go — отдельная далёкая фаза, сейчас не трогаем.

Проект нацелен на продакшен. В артефактах (код, документация, коммиты, конфиги) не оставляем
персональных данных, имён разработчиков, следов агентов и машинно-специфичных путей.

## Архитектура

```
React SPA (web/)  ──JSON-RPC──▶  ui/api_jsonrpc.php  ──▶  PHP API-сервисы  ──▶  БД
                                                              ▲
Zabbix server / proxy (src/, C)  ─────────────────────────────┘
```

- PHP-фронтенд (контроллеры `ui/app/`, виды, `ui/zabbix.php`) замещается SPA постепенно и
  удаляется по достижении паритета. `ui/api_jsonrpc.php` и API-сервисы (`ui/include/classes/api/`)
  остаются единственным серверным контрактом SPA — переписывать их в рамках этой задачи не нужно.
- C-бэкенд (`src/`), схема БД (`create/`), шаблоны (`templates/`) не изменяются без отдельного решения.
- Оба интерфейса сосуществуют до переключения: SPA и PHP UI работают против одной БД.

### Контракт API (Zabbix 8.0)

- Endpoint: `POST /api_jsonrpc.php`, `Content-Type: application/json-rpc`, тело — JSON-RPC 2.0.
- Аутентификация: заголовок `Authorization: Bearer <sessionid|api-token>`. Поле `auth` в теле
  удалено в 8.0 — не использовать.
- Без заголовка авторизации вызываются: `user.login`, `user.checkAuthentication`, `device.onboard`.
  Отправка заголовка на эти методы — ошибка `-32602`. `apiinfo.version` и `serverinfo.get`
  допускают заголовок опционально.
- Ошибки: объект `error {code, message, data}`. Признаки истёкшей/невалидной сессии:
  код `-32602` и `data` вида `Not authorized.` / `Session terminated, re-login, please.`
  Клиент обязан сбросить локальную сессию и вернуть пользователя на логин.
- Сессия: `user.login` → sessionid; валидация/профиль — `user.checkAuthentication({sessionid})`;
  завершение — `user.logout`.
- `event.get` не возвращает `r_clock`: время восстановления события берётся отдельным
  запросом `event.get({eventids: [r_eventid], output: ['eventid','clock']})`.
- Zabbix 8.0 требует MySQL ≥ 8.4 либо PostgreSQL ≥ 13; dev-сервер использует PostgreSQL.
- Источник истины по методам и полям — код сервисов `ui/include/classes/api/services/C*.php`
  (правила `$api_input_rules`, `OUTPUT_FIELDS`). Не угадывать поля — сверяться с сервисом.

## Структура репозитория

| Путь | Назначение |
|---|---|
| `web/` | React SPA — новый интерфейс, вся новая работа здесь |
| `infra/` | Переносимые скрипты развёртывания: headless VBox-appliance с Zabbix 8.0 и установщик agent 2 для Windows-хостов |
| `docs/` | Документация и руководство пользователя (запуск, настройка, эксплуатация) |
| `ui/` | PHP-интерфейс Zabbix (замещается) + JSON-RPC endpoint (остаётся) |
| `src/`, `include/` | Zabbix server/proxy/agent на C — не трогаем |
| `create/`, `database/` | Схема БД и патчи — не трогаем |
| `templates/` | Шаблоны мониторинга — не трогаем |

Слои `web/src/` (зависимости только вниз: routes → widgets/features → shared):

| Путь | Назначение |
|---|---|
| `routes/` | Тонкие определения маршрутов TanStack Router (guard'ы, component) |
| `widgets/` | Составные блоки UI: оболочка приложения (сайдбар, шапка, навигация) |
| `features/` | Вертикальные срезы: `auth`, `problems`, `hosts`, `latest-data`, `graphs`, `host-groups` (api + страницы + таблицы) |
| `shared/api/` | JSON-RPC клиент, сессия, доменные константы и схемы |
| `shared/ui/` | UI-примитивы (Button, Input, Badge, Table, состояния) |
| `shared/lib/` | Утилиты (cn, время, тема, i18n + словари `locales/`) |

## Стек `web/`

- React 19 + TypeScript (strict), сборка Vite.
- TanStack Router (file-based маршруты в `src/routes/`, типобезопасная навигация),
  TanStack Query (серверное состояние, кэш, автообновление).
- Tailwind CSS v4; UI-примитивы в `src/shared/ui/` (без тяжёлых компонентных библиотек).
  Цветовые темы (15: Default, Dracula, One Dark Pro, Catppuccin, Gruvbox, Ayu) — remap
  палитры через `:root[data-theme]` в `src/themes.css`; реестр тем — `shared/lib/theme.ts`.
- Zod — валидация ответов API на границе системы.
- Vitest + Testing Library — тесты; ESLint (flat config) + Prettier — статический контроль.
- Графики временных рядов (фаза 2): uPlot. i18n: EN/RU, словари в `shared/lib/locales/`
  (типобезопасные ключи, полнота RU проверяется компиляцией), переключатель в шапке;
  выбор хранится в localStorage, первый вход — по языку браузера.

Состояние: серверное — только TanStack Query; клиентское — React-хуки/модули с
`useSyncExternalStore`. Новые зависимости добавлять только под конкретную задачу.

## Конвенции кода

- Только чистый код: самодокументируемые имена, маленькие функции, без мёртвого кода и закомментированных блоков.
- Комментарии — на английском, только когда объясняют неочевидное «почему»: контракт API,
  инвариант, ограничение. Пересказ кода комментариями запрещён.
- Новые файлы несут строку `// SPDX-License-Identifier: AGPL-3.0-only`.
  Апстрим-заголовки Zabbix в существующих файлах сохранять (требование AGPL).
- Валидация — только на границах (ответы API, пользовательский ввод). Внутри домена — типизированные данные.
- Ошибки API типизированы (`ApiError`), не глотать и не подменять fallback-данными.
- Каждый завершённый срез проверяется: `npm run check` в `web/` (typecheck + lint + тесты + сборка).

## Команды (из `web/`)

- `npm run dev` — дев-сервер; проксирует `/api_jsonrpc.php` на `VITE_API_TARGET`
  (адрес работающего Zabbix frontend, допускается префикс пути, напр. `http://localhost:8080/zabbix`).
- `npm run check` — typecheck, lint, тесты, продакшен-сборка.
- `npm run test` — только тесты.

Продакшен-размещение: `web/dist/` раздаётся с того же origin, что `api_jsonrpc.php`
(reverse proxy), либо cross-origin (endpoint отдаёт CORS `*`).

## Роадмап

1. **Фундамент** — каркас SPA, JSON-RPC клиент, аутентификация, оболочка, Problems, Hosts.
   *(готово: логин/логаут, сессия, Problems с фильтром по severity и автообновлением, Hosts с поиском)*
2. **Мониторинг** — Dashboards с виджетами, Latest data, графики (uPlot), Maps, Triggers,
   селектор времени, полные фильтры. *(готово: acknowledge проблем, страница деталей проблемы
   с историей действий, тегами и сменой severity — замещают `CControllerPopupAcknowledgeCreate`
   и историю `tr_events.php`; Latest data — фильтры по хосту/имени/состоянию, последние значения
   с units и value maps, change, interval, теги, subfilters (хосты/теги/состояние) и Execute now
   для items — замещает `CControllerLatestView`, `CControllerLatestViewData` в части списка и
   `CControllerItemExecuteNow` в части items; графики items (uPlot, history/trends, пресеты
   периода) — замещают `chart.php` в части простых графиков numeric items; фильтры Problems
   (группа хостов, хост, имя, теги с операторами и And/Or, severity, acknowledgement) —
   замещают `CControllerProblemView` в части фильтра; Dashboards, Maps, Triggers, наследуемые
   теги, Execute now для LLD, suppressed/timeline/возраст в Problems — позже)*
3. **Конфигурация** — Templates, Host groups, Maintenance, Actions, Discovery, Services/SLA.
   *(готово: Host groups — список с поиском и счётчиками хостов, замещает `CControllerHostGroupList`
   в части чтения; CRUD групп — позже)*
4. **Администрирование** — Users/Roles/Groups, Authentication (LDAP/SAML/MFA), Media types,
   Scripts, Audit, Housekeeping, Queue, отчёты.
5. **Паритет и переключение** — Import/Export, Setup wizard, удаление PHP-интерфейса
   (кроме `api_jsonrpc.php`), локализация. *(готово: i18n EN/RU реализованных страниц;
   локализация остальных страниц — по мере паритета)*
6. **Агент на Go** — отдельный проект, сильно позже.

Паритет проверяется по меню и контроллерам `ui/app/controllers/` — каждый замещённый
контроллер фиксируется в этом файле или в описании фазы.