# Эксплуатация и диагностика

## Повседневные операции

### VM с бэкендом

```powershell
$vbox = 'C:\Program Files\Oracle\VirtualBox\VBoxManage.exe'   # или путь из PATH

& $vbox startvm Monitor --type headless          # запуск
& $vbox controlvm Monitor acpipowerbutton        # мягкое выключение (ОС гасит сервисы и БД)
& $vbox controlvm Monitor savestate              # пауза с сохранением RAM; следующий startvm продолжит с того же места
& $vbox showvminfo Monitor --machinereadable | findstr VMState   # состояние
```

`controlvm Monitor poweroff` — только если VM зависла: это выдёргивание питания,
для БД нежелательно. На команды запуска/выключения удобно повесить ярлыки рабочего
стола (target — `VBoxManage.exe` с соответствующими аргументами).

Пока VM выключена, SPA показывает ошибки API — это ожидаемо; сам интерфейс жив.

### Дев-сервер SPA

```sh
cd web
npm run dev        # http://localhost:5173 (следующий свободный порт, если занят)
```

Остановка — Ctrl+C в терминале сервера. Не держите два дев-сервера одного проекта
одновременно: они делят кэш оптимизации зависимостей.

### Проверки после изменений

```sh
npm run check      # lint → тесты (unit + render) → typecheck → продакшен-сборка
```

Дополнительная проверка реального рендера без браузера (Windows, Edge):

```powershell
& 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' --headless --disable-gpu `
  --user-data-dir="$env:TEMP\edge-check" --virtual-time-budget=10000 --dump-dom http://localhost:5173/
```

В выводе DOM должны быть маркеры ожидаемого экрана (например, «Sign in») и не должно
быть «Something went wrong». HTTP 200 сам по себе рендер не подтверждает.

## Логи

| Где | Команда/путь |
|---|---|
| Zabbix server (guest) | `sudo journalctl -u zabbix-server -f`, `/var/log/zabbix/zabbix_server.log` |
| Apache/frontend (guest) | `/var/log/apache2/error.log`, `access.log` |
| PostgreSQL (guest) | `sudo journalctl -u postgresql -n 100` |
| cloud-init (guest) | `/var/log/cloud-init.log`, `cloud-init status` |
| Дев-сервер SPA | консоль `npm run dev`; ошибки прокси (`ECONNREFUSED`/502) = бэкенд недоступен |

## Обновления

- Безопасность: `unattended-upgrades` ставит патчи ежедневно; вручную —
  `sudo apt update && sudo apt upgrade`.
- Пакеты Zabbix: `sudo apt upgrade 'zabbix-*'`. Миграции схемы БД Zabbix выполняет
  сам при старте сервера; перед мажорным обновлением сделайте снапшот VM и дамп БД.
- SPA: `npm install` после изменения зависимостей, затем `npm run check`.

## Бэкапы и снапшоты

```sh
# дамп БД (в guest)
sudo -u postgres pg_dump -Fc zabbix > /tmp/zabbix.dump
# восстановление
sudo -u postgres pg_restore -d zabbix --clean --if-exists /tmp/zabbix.dump
```

```powershell
& $vbox snapshot Monitor take pre-update      # снапшот VM
& $vbox snapshot Monitor restore pre-update   # откат (VM должна быть выключена)
```

`savestate` — не бэкап: это пауза текущей машины, а не точка восстановления.

## Диагностика типовых проблем

| Симптом | Причина | Решение |
|---|---|---|
| «Something went wrong», `dispatcher is null` / `useContext of null` | два экземпляра React: смешение регистра путей Windows или stale-кэш Vite | нормализация root уже в `vite.config.ts`; удалите `web/node_modules/.vite`, оставьте один дев-сервер, перезапустите |
| 502 через прокси / «Cannot reach the API endpoint» | бэкенд выключен или неверный `VITE_API_TARGET` | запустите VM; проверьте `curl … apiinfo.version` напрямую |
| Дев-сервер поднялся на 5174 | порт 5173 занят вторым сервером | закройте лишний экземпляр |
| Сразу после входа выбрасывает на логин | серверная сессия истекла (`autologout`) или пароль сменили | войдите заново; проверьте профиль пользователя |
| Zabbix server не стартует: «unsupported MySQL database version» | Zabbix 8.0 требует MySQL ≥ 8.4 | используйте PostgreSQL (appliance) или MySQL 8.4+ |
| SSH `Permission denied (publickey)` | неверный ключ или cloud-init ещё не создал пользователя | дождитесь `cloud-init status --wait`; проверьте путь ключа и порт |
| Скрипт appliance падает на stderr ssh/apt | PS 5.1: redirect stderr нативных команд при `EAP=Stop` — terminating error | в скрипте уже изолировано; при правках сохраняйте локальный `EAP=Continue` |
| `ssh-keygen: Too many arguments` из PowerShell | PS 5.1 съедает пустой аргумент `-N ""` | передавайте `-N '""'` |
| Хост не достучится до VM после смены подсети NAT | ufw разрешает 22/80 только из `10.0.2.0/24` | обновите правила ufw под новую подсеть |
| Тесты не видят новый маршрут | устаревший `routeTree.gen.ts` | `npm run test`/`check` генерируют его сами; вручную — `npm run generate` |

## Удаление

Appliance:

```powershell
& $vbox controlvm Monitor acpipowerbutton
& $vbox unregistervm Monitor --delete     # удалит и диски VM
Remove-Item -Recurse -Force <WorkDir>     # образ, ключи, credentials
Unregister-ScheduledTask -TaskName MonitorVmAutoStart -Confirm:$false   # если создавали
```

SPA: удалите `web/node_modules`, `web/dist`, `web/.env.local`. Ярлыки рабочего стола
удалите вручную, если создавали.

## Чек-лист перед открытием наружу

- TLS на reverse proxy перед SPA и API; same-origin размещение.
- Сменены пароли Admin и БД; `credentials.json` защищён ACL.
- `-BindAddress` выставлен осознанно; ufw и пробросы портов проверены.
- Включены `unattended-upgrades`; настроены бэкапы БД и снапшоты перед обновлениями.
- Отключены/удалены демо-данные и тестовые учётные записи, если создавались.