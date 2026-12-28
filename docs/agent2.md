# Подключение Zabbix agent 2 к Monitor

Агент ставится на наблюдаемую машину и отдаёт данные в Monitor-appliance по
**LAN-IP хоста, где крутится VM** — не по 127.0.0.1. Работает с любой машины
локальной сети, включая сам хост с VM.

## Как это работает

- **Активные проверки** (рекомендуются): агент сам соединяется с сервером на порт
  **10051**. Путь: агент → LAN-IP хоста:10051 → NAT-проброс VirtualBox → Zabbix
  server внутри VM.
  - **Агент на самом хосте с VM** — исключение: установщик автоматически использует
    `127.0.0.1:10051`. Подключение хоста к собственному LAN-IP через NAT-проброс
    (hairpin) портит данные, поэтому для агента на хосте нужен loopback. Удалённые
    агенты продолжают использовать LAN-IP.
- **Пассивные проверки**: сервер сам ходит к агенту на порт **10050** — исходящие
  соединения из VM работают через NAT без проброса; нужен только firewall машины
  с агентом.
- Имя хоста в Zabbix должно **точно совпадать** с `Hostname` в конфиге агента.
- Версия агента — 8.0 (та же мажорная версия, что у сервера appliance).

## 1. Одноразовая настройка хоста Monitor

Узнайте LAN-IP хоста (подставьте его вместо примера `192.168.1.10` далее):

```powershell
ipconfig   # IPv4-адрес активного адаптера, например 192.168.1.10
```

Проброс порта агента, правило UFW в госте и правило брандмауэра Windows делает
скрипт appliance (идемпотентен, существующую VM не пересоздаёт):

```powershell
powershell -ExecutionPolicy Bypass -File infra\setup-monitor-vm.ps1 -AgentBindAddress 0.0.0.0
```

`0.0.0.0` — слушать все интерфейсы (переживёт смену DHCP-адреса); можно указать
конкретный LAN-IP. SSH и HTTP остаются на `127.0.0.1` — наружу открывается только
порт агента. Брандмауэр Windows скрипт настраивает сам (пуск TCP 10051 только из
`LocalSubnet`); если shell не elevated — он напечатает команду для ручного запуска.

Вручную то же самое:

```powershell
$vbox = 'C:\Program Files\Oracle\VirtualBox\VBoxManage.exe'
& $vbox controlvm Monitor natpf1 "agent-active,tcp,0.0.0.0,10051,,10051"

ssh -i "$env:LOCALAPPDATA\monitor-vm\vm_key" -p 2222 ubuntu@127.0.0.1 `
  "sudo ufw allow from 10.0.2.0/24 to any port 10051 proto tcp"

# от администратора:
New-NetFirewallRule -DisplayName "Monitor agent active (TCP 10051)" -Direction Inbound `
  -Protocol TCP -LocalPort 10051 -RemoteAddress LocalSubnet -Action Allow
```

UFW-правило ограничено NAT-подсетью `10.0.2.0/24`: проброшенный трафик всегда
приходит из неё, модель hardening appliance сохраняется.

## 2. Установка агента

### Windows: автоматический установщик (рекомендуется)

Проще всего — **`Monitor-Agent-Setup.exe` с вшитым IP**: серверный установщик
(`Monitor-Server-Setup.exe`) сам определяет LAN-IP хоста и кладёт такой exe на
рабочий стол. Скопируйте его на наблюдаемую машину и дважды кликните — нужен
только UAC, IP вводить не надо. Пересобрать: `infra\build-agent-installer.ps1
-ServerIP <LAN-IP хоста>`. Универсальный exe из `release/` спросит IP сервера.

Из каталога репозитория (скриптовый путь):

```powershell
powershell -ExecutionPolicy Bypass -File infra\install-monitor-agent.ps1 192.168.1.10
```

Либо двойной клик по `infra\install-monitor-agent.cmd` — скрипт спросит IP сервера.
Что делает скрипт (один запуск, UAC подтверждается один раз):

- скачивает MSI agent 2 8.0.1 с официального CDN Zabbix (кэш в `%TEMP%`);
- ставит службу молча: `Hostname` = имя компьютера, `Server`/`ServerActive` =
  указанный IP, порт 10051, автозапуск службы;
- создаёт узкое правило брандмауэра: входящий TCP 10050 только с IP сервера;
- перезапускает службу, проверяет `agent.ping` и доступность порта сервера.

Повторный запуск с другим IP переконфигурирует существующий агент. Параметры:
`-ServerPort` (10051), `-Hostname` (по умолчанию имя компьютера), `-Version` (8.0.1).
Далее — регистрация хоста (раздел 3).

### Windows: вручную (альтернатива)

1. Скачайте MSI **Zabbix agent 2** (Windows, amd64, версия 8.0):
   <https://www.zabbix.com/download_agents>.
2. Поля установщика:
   - **Host name**: уникальное имя, например `workstation-01`;
   - **Zabbix server IP/DNS address**: LAN-IP хоста с VM, например `192.168.1.10`;
   - **Server or Proxy port**: `10051`;
   - остальные поля по умолчанию.
3. Конфиг `C:\Program Files\Zabbix Agent 2\zabbix_agent2.conf`:

   ```ini
   Hostname=workstation-01
   Server=192.168.1.10
   ServerActive=192.168.1.10:10051
   ```

4. Перезапуск службы:

   ```powershell
   Restart-Service "Zabbix Agent 2"
   ```

### Linux (Ubuntu 24.04; другие дистрибутивы — пакет с той же страницы загрузки)

```sh
wget https://repo.zabbix.com/zabbix/8.0/release/ubuntu/pool/main/z/zabbix-release/zabbix-release_latest_8.0+ubuntu24.04_all.deb
sudo dpkg -i zabbix-release_latest_8.0+ubuntu24.04_all.deb
sudo apt update
sudo apt install zabbix-agent2
```

Конфиг `/etc/zabbix/zabbix_agent2.conf`:

```ini
Hostname=web-01
Server=192.168.1.10
ServerActive=192.168.1.10:10051
HostMetadata=Linux
```

```sh
sudo systemctl enable --now zabbix-agent2
```

`HostMetadata=Linux` нужен для авто-регистрации (раздел 3): сервер линкует
Linux-шаблон и группу.

`Server` разрешает пассивные проверки с адреса сервера (для агента в LAN это
LAN-IP хоста с VM — соединения из VM выходят через NAT этого хоста).

## 3. Регистрация хоста — автоматически

Ничего регистрировать вручную не нужно. Агент ставится с активными проверками
(`ServerActive`) и `HostMetadata=Windows` (Linux-агент — `Linux`). Серверный
установщик один раз настраивает **авто-регистрацию** (`setup-monitor-autoreg.ps1`):
как только агент подключается, сервер сам создаёт хост с именем `Hostname`,
кладёт его в группу `Windows servers` / `Linux servers` и линкует шаблон
`Windows/Linux by Zabbix agent active`.

Условия: агент использует активные проверки и доходит до сервера по 10051
(раздел 1). Хост появляется в Monitor в течение интервала обновления активных
проверок (обычно до 2 м).

Если нужна ручная регистрация (пассивные проверки, свой шаблон) — на хосте с VM:
`infra\register-monitor-host.ps1 -Hostname <имя> -AgentIp <ip> -Os Windows -Active`.

## 4. Проверка

1. Лог агента:
   - Linux: `/var/log/zabbix/zabbix_agent2.log`;
   - Windows: `C:\Program Files\Zabbix Agent 2\zabbix_agent2.log`.
   Успех: `active check configuration update from [192.168.1.10:10051] started`.
2. Локальный тест item: `zabbix_agent2 -t agent.ping` → `1`.
3. Доступность порта с машины с агентом:

   ```powershell
   Test-NetConnection 192.168.1.10 -Port 10051   # TcpTestSucceeded : True
   ```

4. В Monitor: **Latest data** — фильтр по имени хоста, значения появляются
   в течение интервалов items (обычно 1 м). Для пассивных проверок индикатор
   доступности в **Hosts** становится зелёным.

## Диагностика

| Симптом | Причина | Решение |
|---|---|---|
| `no active checks on server: host [X] not found` | хост не зарегистрирован или имя не совпадает | создайте хост с точным `Hostname` |
| `connection refused` / таймаут к 10051 | нет проброса, firewall хоста или гостя | раздел 1; проверьте `Test-NetConnection` |
| `i/o timeout` к 10051, источник соединения в логе `127.0.0.1` | антивирус/DLP на машине агента перехватывает исходящие соединения | исключения антивируса для агента (см. ниже) |
| пассивные checks: `Get value from agent failed` | сервер не достигает агента | интерфейс = LAN-IP агента (или `10.0.2.2` на самом хосте), firewall агента пускает 10050, `Server=` в конфиге |
| данные есть, но items `Not supported` | item требует прав/плагинов | текст ошибки в Latest data; доустановите зависимости плагинов agent 2 |
| с другой машины не работает, с хоста работает | проброс привязан к 127.0.0.1 | пересоздайте правило с `0.0.0.0` (раздел 1) |

### Антивирус перехватывает соединения (Dr.Web и аналоги)

Симптом: агент работает, но в логе `read tcp 127.0.0.1:...-><IP сервера>:10051:
i/o timeout`. Источник `127.0.0.1` означает, что исходящее соединение принимает
локальный прокси антивируса (Dr.Web SpIDer Gate, DLP-агенты), а данные до сервера
не доходят. TCP-тест порта при этом может показывать успех — установщик Monitor
дополнительно проверяет ответ сервера на уровне протокола Zabbix и предупреждает.

Лечение на машине агента:

1. Добавьте `C:\Program Files\Zabbix Agent 2\zabbix_agent2.exe` в исключения
   антивируса. Для Dr.Web: Центр безопасности → Исключения → Приложения —
   отключить проверку для этого файла компонентами SpIDer Gate и Брандмауэр.
   Централизованно управляемый Dr.Web Enterprise настраивается администратором
   через консоль управления.
2. Перезапустите службу:

   ```powershell
   Restart-Service 'Zabbix Agent 2'
   ```

Агент повторяет подключение сам (около минуты); хост регистрируется автоматически.

## Dev-вариант: только локально

Если агент нужен лишь на самом хосте с VM и наружу открываться ничего не должно:
запустите скрипт без `-AgentBindAddress` (привязка `127.0.0.1`) и укажите в конфиге
агента `Server=127.0.0.1`, `ServerActive=127.0.0.1:10051`. Пассивные проверки —
интерфейс `10.0.2.2`.

## Безопасность

- SSH/HTTP appliance остаются на loopback; `-AgentBindAddress 0.0.0.0` открывает
  только 10051, и брандмауэр Windows пускает лишь `LocalSubnet`.
- Не публикуйте 10051 в интернет. Для недоверенных сетей используйте TLS с PSK
  (`TLSConnect=psk`, `TLSAccept=psk`, `TLSPSKIdentity`, `TLSPSKFile` в конфиге
  агента и соответствующие поля хоста в Zabbix) — см. документацию Zabbix
  «Encryption using PSK».
- Секреты appliance (пароли, SSH-ключ) лежат в `%LOCALAPPDATA%\monitor-vm`
  с user-only ACL; не копируйте их в репозиторий.
