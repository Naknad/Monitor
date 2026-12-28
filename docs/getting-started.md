# Установка и первый запуск

Руководство рассчитано на Windows-хост (основной сценарий проекта); SPA собирается
и на любой ОС с Node.js.

## 1. Требования

| Компонент | Требование | Зачем |
|---|---|---|
| Node.js | 22+ (npm идёт в комплекте) | сборка и дев-сервер SPA |
| VirtualBox | 7.x | бэкенд-appliance (если нет готового Zabbix) |
| OpenSSH client | `ssh`, `scp`, `ssh-keygen` (опциональный компонент Windows 10+) | управление VM |
| curl | встроен в Windows 10+ | загрузка cloud-образа |
| PowerShell | 5.1+ | скрипт appliance |
|_RAM/диск_ | ~4 ГБ свободной RAM, ~25 ГБ диска | VM appliance |

Готовый Zabbix 8.0 вместо appliance: нужен работающий frontend с JSON-RPC API
(`api_jsonrpc.php`) и БД MySQL ≥ 8.4 либо PostgreSQL ≥ 13 (требование Zabbix 8.0).

## 2. Поднять бэкенд

### Вариант A — appliance одной командой (рекомендуется)

Проще всего — установщик **`Monitor-Server-Setup.exe`** (собирается
`infra\build-installers.ps1`, лежит в `release/`): двойной клик, UAC — и он сам
ставит VirtualBox/OpenSSH при отсутствии, разворачивает VM со встроенным SPA
(Node.js на целевой машине не нужен), открывает порт агента для локальной сети,
добавляет ярлык Monitor и открывает веб-интерфейс. Подробности —
[infra/README.md](../infra/README.md).

Из корня репозитория (скриптовый путь, нужен Node.js для сборки SPA):

```powershell
powershell -ExecutionPolicy Bypass -File infra\setup-monitor-vm.ps1
```

Скрипт скачает Ubuntu 24.04 cloud-образ, создаст headless VM, установит бэкенд
Zabbix 8.0 (server + agent2) на PostgreSQL 16, применит hardening, соберёт SPA
(`web/`) и развернёт её в VM, заменит дефолтный пароль Admin сгенерированным и
проверит API. PHP-интерфейс Zabbix отключён: Apache отдаёт только SPA и
`api_jsonrpc.php`. Подробности и параметры —
[infra/README.md](../infra/README.md) и [configuration.md](configuration.md).

По умолчанию доступно только с localhost:

- веб-интерфейс Monitor (SPA): `http://127.0.0.1:8080/`
- API: `http://127.0.0.1:8080/api_jsonrpc.php`
- SSH: `ssh -i <WorkDir>\vm_key -p 2222 ubuntu@127.0.0.1`

Повседневный запуск (поднять VM, пересобрать и развернуть SPA, открыть браузер):

```powershell
powershell -ExecutionPolicy Bypass -File infra\start-monitor.ps1
```

Логин и пароль Admin — в `<WorkDir>\credentials.json` (каталог с user-only ACL).
Для стокового Zabbix дефолт `Admin/zabbix`: смените пароль сразу после первого входа.

### Вариант B — существующий Zabbix 8.0

Убедитесь, что API отвечает:

```powershell
curl -s -X POST http://<host>/zabbix/api_jsonrpc.php -H "Content-Type: application/json-rpc" -d "{\"jsonrpc\":\"2.0\",\"method\":\"apiinfo.version\",\"params\":{},\"id\":1}"
```

Ожидаемый ответ: `{"jsonrpc":"2.0","result":"8.0.0",...}`.

## 3. Запустить SPA

```sh
cd web
npm install
copy .env.example .env.local   # Windows; в POSIX: cp .env.example .env.local
```

В `.env.local` укажите адрес frontend бэкенда (допускается префикс пути):

```ini
VITE_API_TARGET=http://127.0.0.1:8080
```

Дев-сервер проксирует `/api_jsonrpc.php` на этот адрес, поэтому CORS не нужен.

```sh
npm run dev
```

Откройте http://localhost:5173 и войдите учётной записью Zabbix. Если порт 5173 занят,
Vite возьмёт следующий свободный (5174…) — смотрите адрес в выводе сервера.

## 4. Первые шаги в интерфейсе

- **Problems** — список проблем с автообновлением (30 с). Фильтр: группа хостов, имя
  хоста, имя проблемы, теги (операторы «Содержит»/«Равно», условие И/ИЛИ), статус
  подтверждения; применяется кнопкой «Применить». Фильтры-severity включаются кликом
  по чипу сразу; «Скрывать решённые» скрывает решённые. Клик по имени проблемы открывает
  детали: теги, история действий, форма обновления (сообщение, severity, acknowledge,
  закрытие — если триггер разрешает manual close).
- **Hosts** — поиск по имени, availability, группы, статус мониторинга и обслуживания.
- **Host groups** (Сбор данных) — список групп хостов с поиском по имени и счётчиками
  хостов.
- **Latest data** — последние значения items: фильтры по имени хоста, имени item и
  состоянию (Normal / Not supported), значения с units и value maps, change, interval,
  теги и ошибки not supported. Subfilters (хосты, имена тегов, пары тег:значение,
  состояние) со счётчиками сужают список; «Показать ещё» догружает страницы по 100 items.
  Кнопка «Выполнить сейчас» мгновенно опрашивает item (для dependent — его мастер-item);
  для trapper, active agent и trap типов недоступна. Автообновление — 30 с.
- **Графики** — клик по имени numeric item в Latest data открывает график (uPlot):
  пресеты периода от 1 часа до 30 дней, сырые history внутри окна хранения и часовые
  trends за его пределами (линия avg, полоса min/max). Автообновление — 30 с.
- Язык (English/Русский), переключатель темы и «Выйти» — в шапке справа. Выбор языка
  сохраняется в localStorage; при первом входе определяется по языку браузера.
- Сессия хранится в sessionStorage вкладки: закрытие вкладки завершает сессию;
  истёкшая на сервере сессия автоматически возвращает на логин.

Пункты меню без реализации отображаются приглушёнными — это карта паритета с PHP UI.

## 5. Проверки и сборка

```sh
npm run check     # lint + тесты (включая render-тесты) + typecheck + продакшен-сборка
npm run test      # только тесты
npm run build     # продакшен-сборка в web/dist
npm run preview   # локальный просмотр собранного dist
```

Render-тесты поднимают настоящий роутер в jsdom и проверяют рендер логина,
оболочки и деталей проблемы — регрессии рендера ловятся в `check`, а не в браузере.

## 6. Продакшен-размещение SPA

Соберите `npm run build` и раздайте `web/dist` **с того же origin**, что и
`api_jsonrpc.php` (reverse proxy). Пример nginx (TLS добавьте по месту):

```nginx
server {
    listen 80;
    server_name monitor.example.org;

    root /var/www/monitor;          # содержимое web/dist
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;   # SPA-маршруты
    }

    location /api_jsonrpc.php {
        proxy_pass http://127.0.0.1:8080/api_jsonrpc.php;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

Альтернатива — cross-origin: endpoint Zabbix отдаёт `Access-Control-Allow-Origin: *`,
поэтому SPA может жить отдельно; тогда в сборке нужен абсолютный адрес API
(см. [configuration.md](configuration.md)). Предпочтителен same-origin: меньше
поверхности атаки и нет CORS-нюансов с заголовком Authorization.

Перед открытием наружу: TLS на reverse proxy, сменённые пароли, осознанный
`-BindAddress` appliance и firewall (см. [operations.md](operations.md)).

## 7. Дальше

- Настройка и параметры: [configuration.md](configuration.md).
- Эксплуатация и диагностика: [operations.md](operations.md).
- Подключение наблюдаемых машин: [agent2.md](agent2.md).
- Архитектура и конвенции разработки: [AGENTS.md](../AGENTS.md).