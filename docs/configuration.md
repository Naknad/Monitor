# Справка по настройке

## SPA (`web/`)

### Переменные окружения

| Переменная | Где | Смысл |
|---|---|---|
| `VITE_API_TARGET` | `web/.env.local` | адрес frontend Zabbix, на который дев-сервер проксирует `/api_jsonrpc.php`. Допускается префикс пути (`http://host:8080/zabbix`). Default: `http://localhost:8080` |

`.env.local` не коммитится (gitignore); шаблон — `.env.example`. Переменная влияет
**только на дев-сервер**: в собранном SPA запросы идут на относительный
`/api_jsonrpc.php` того же origin (константа `API_ENDPOINT` в
`web/src/shared/api/rpc.ts`). Поэтому поддерживаемый продакшен-режим — same-origin
reverse proxy ([getting-started.md](getting-started.md), раздел 6). Cross-origin
размещение возможно (endpoint отдаёт CORS `*`), но требует абсолютного адреса API в
клиенте — отдельная доработка, не забудьте про заголовок `Authorization` в CORS.

### Поведение интерфейса (константы в коде)

| Параметр | Значение | Где |
|---|---|---|
| Интервал автообновления списков | 30 с | `REFRESH_INTERVAL_MS` в страницах features |
| Размер страницы списков | 100 | `PAGE_SIZE`; Latest data выбирает до 1000 items (`SEARCH_LIMIT`) для subfilters, показывает по 100 |
| Ключ сессии | `monitor.session` (sessionStorage) | `shared/api/session.ts` |
| Ключ темы | `monitor.theme` (localStorage) | `shared/lib/theme.ts` |
| Ключ языка | `monitor.locale` (localStorage) | `shared/lib/i18n.ts` |

Сессия tab-scoped: закрытие вкладки завершает её; истёкшая серверная сессия
сбрасывается клиентом автоматически с возвратом на логин.

### Цветовые темы и язык

Тема и язык восстанавливаются при старте (`initTheme()` в `main.tsx`); переключатели
в шапке сохраняют выбор в localStorage. Язык при первом входе определяется по языку
браузера (ru → русский, иначе английский).

Темы (15): Default Light/Dark, Dracula, One Dark Pro, Catppuccin Mocha/Macchiato,
Gruvbox Dark Hard/Medium/Soft, Gruvbox Light Hard/Medium/Soft, Ayu Dark/Mirage/Light.
Механизм: Tailwind v4 резолвит цветовые утилиты через `var(--color-*)`, поэтому тема —
это блок `:root[data-theme='…']` в `web/src/themes.css`, переопределяющий палитру
(slate/sky/white + emerald/red/amber для бейджей). Компоненты не меняются; класс
`.dark` (вариант `dark:`) ставится для всех тёмных тем. Новая тема = блок палитры +
запись в `THEME_MAP` (`shared/lib/theme.ts`). Графики uPlot берут цвета из тех же
переменных (`graph-chart.tsx`).

Профильные настройки Zabbix (`refresh`, `rows_per_page`) читаются из API при логине,
но пока не применяются к спискам — фиксированные 30 с/100 строк; применение
профильных значений — задача фазы 2.

### Конфигурация Vite: что не стоит трогать без причины

- `root = realpathSync.native(process.cwd())` и alias `@` из того же root — на Windows
  смешение регистра путей даёт **два экземпляра React** и падение хуков
  (`dispatcher is null`). Нормализация обязательна.
- `resolve.dedupe: ['react', 'react-dom']` — страховка от дублей React.
- `test.server.deps.inline: true` — единый кэш модулей в тестах (нативные CJS/ESM
  кэши Node на Windows регистрозависимы).
- Прокси `/api_jsonrpc.php` → `VITE_API_TARGET`.

## Appliance (`infra/setup-monitor-vm.ps1`)

| Параметр | Default | Смысл |
|---|---|---|
| `-VmName` | `Monitor` | имя VM в VirtualBox |
| `-WorkDir` | `%LOCALAPPDATA%\monitor-vm` | cloud-образ, ключ, seed ISO, диск, `credentials.json` |
| `-SshPort` | `2222` | host-порт SSH-проброса |
| `-HttpPort` | `8080` | host-порт HTTP-проброса |
| `-BindAddress` | `127.0.0.1` | адрес привязки пробросов SSH/HTTP; открывая LAN/наружу, делайте это осознанно |
| `-AgentBindAddress` | `127.0.0.1` | адрес привязки проброса агента (TCP 10051). Для агентов в LAN — `0.0.0.0` или LAN-IP; при не-loopback добавляется правило брандмауэра Windows (LocalSubnet), подробности — [agent2.md](agent2.md) |
| `-MemoryMB` | `4096` | RAM VM |
| `-Cpus` | `2` | vCPU VM |
| `-DiskGB` | `20` | размер диска VM |
| `-VBoxManage` | автопоиск | путь к `VBoxManage.exe` |
| `-AutoStart` | выкл | задача планировщика: запуск VM при логоне пользователя |

Примеры:

```powershell
# отдельный экземпляр со своими портами и каталогом
... infra\setup-monitor-vm.ps1 -VmName Monitor2 -WorkDir D:\monitor2 -SshPort 2223 -HttpPort 8081

# крупнее и с автозапуском
... infra\setup-monitor-vm.ps1 -MemoryMB 8192 -Cpus 4 -DiskGB 40 -AutoStart
```

Скрипт идемпотентен: существующая VM переиспользуется, провижининг повторяется
безопасно, сохранённые credentials не перегенерируются.

## Конфигурация гостя (внутри VM)

| Путь | Содержимое |
|---|---|
| `/etc/zabbix/zabbix_server.conf` | `DBPassword`, тюнинг: `CacheSize=64M`, `HistoryCacheSize=32M`, `ValueCacheSize=64M` |
| `/etc/zabbix/web/zabbix.conf.php` | подключение frontend к БД (`POSTGRESQL`, localhost:5432, БД/пользователь `zabbix`), `$ZBX_SERVER_NAME='Monitor'`; права `root:www-data 640` |
| `/etc/apache2/conf-available/monitor-hardening.conf` | `ServerTokens Prod`, `ServerSignature Off`, `TraceEnable Off` |
| `/etc/php/*/apache2/conf.d/99-monitor.ini` | `date.timezone=UTC`, `expose_php=Off` |
| `/etc/ssh/sshd_config.d/60-monitor.conf` | `PasswordAuthentication no`, `PermitRootLogin no`, `X11Forwarding no` |
| `/etc/apt/apt.conf.d/20auto-upgrades` | ежедневные обновления безопасности (`unattended-upgrades`) |
| ufw | default deny incoming; 22/80/10051 tcp только из `10.0.2.0/24` (подсеть VirtualBox NAT — единственный путь трафика хоста) |

После правки конфигов: `sudo systemctl restart zabbix-server apache2` (frontend
подхватывает конфиг сразу, сервер — после рестарта).

### Смена паролей

- **Admin (веб)**: через PHP frontend (Users) или API `user.update` с обязательным
  `current_passwd` (требование Zabbix 8.0 при смене собственного пароля). Смена
  пароля гасит активные сессии — это нормально, войдите заново.
- **БД**: смените пароль в трёх местах согласованно: `ALTER USER zabbix WITH
  PASSWORD '…'` в PostgreSQL, `DBPassword` в `zabbix_server.conf`, `$DB['PASSWORD']`
  в `zabbix.conf.php`; затем рестарт сервисов. Обновите `credentials.json` в WorkDir.

## Секреты и что не коммитить

- `credentials.json` (поля: `db_password`, `admin_password`, `ssh_port`, `http_port`,
  `api_url`) и приватный ключ `vm_key` живут в WorkDir с user-only NTFS ACL.
- `web/.env.local`, `web/node_modules`, `web/dist`, `web/src/routeTree.gen.ts` —
  в gitignore.
- В репозиторий не попадают пароли, ключи, машинные пути и персональные данные
  (требование хартии проекта).