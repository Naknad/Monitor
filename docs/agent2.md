# Подключение Zabbix agent 2 к Monitor

Инструкция: установить Zabbix agent 2 на наблюдаемую машину и направить его данные
в Monitor-appliance. Агент ставится и проверяется вами вручную; команды ниже —
для Windows-хоста с appliance и для отдельной машины в LAN.

## Как это работает

- Agent 2 сам соединяется с сервером (**активные проверки**, порт сервера **10051**)
  и/или принимает соединения сервера (**пассивные проверки**, порт агента **10050**).
  Активные проверки проще с NAT и firewall — рекомендуются для начала.
- Appliance — VM за VirtualBox NAT: снаружи видны только проброшенные порты
  (по умолчанию SSH 2222 и HTTP 8080 на 127.0.0.1). Для агента нужно пробросить
  порт 10051, а для пассивных проверок — обеспечить доступ сервера к агенту.
- Имя хоста в Zabbix должно **точно совпадать** с `Hostname` в конфиге агента.

Версия агента — 8.0 (та же мажорная версия, что у сервера appliance).

## Сценарий A: агент на том же Windows-хосте, что и VM

### 1. Проброс порта активных проверок

```powershell
$vbox = 'C:\Program Files\Oracle\VirtualBox\VBoxManage.exe'
& $vbox controlvm Monitor natpf1 "agent-active,tcp,127.0.0.1,10051,,10051"
```

Правило сохраняется в конфигурации VM и переживает перезапуск. Порт привязан к
loopback — из сети он не виден.

### 2. Установка агента (Windows)

1. Скачайте MSI **Zabbix agent 2** (Windows, amd64, версия 8.0) со страницы
   <https://www.zabbix.com/download_agents>.
2. При установке укажите:
   - Host name: уникальное имя, например `workstation-01`;
   - Zabbix server IP/DNS: `127.0.0.1`;
   - Server port: `10051`;
   - остальные поля по умолчанию.
   Либо установите с параметрами по умолчанию и затем отредактируйте конфиг.
3. Конфиг: `C:\Program Files\Zabbix Agent 2\zabbix_agent2.conf`:

   ```ini
   Hostname=workstation-01
   Server=127.0.0.1
   ServerActive=127.0.0.1
   ```

4. Перезапуск службы:

   ```powershell
   Restart-Service "Zabbix Agent 2"
   ```

### 3. Пассивные проверки (опционально)

Сервер внутри VM обращается к хосту через NAT-алиас **10.0.2.2**. Проброс порта
для этого не нужен:

- в Zabbix у хоста укажите интерфейс Agent с IP `10.0.2.2`, порт `10050`;
- разрешите входящий TCP 10050 в брандмауэре Windows (агент слушает все интерфейсы).

## Сценарий B: агент на отдельной машине в LAN

Appliance по умолчанию доступен только с localhost; открытие портов в LAN —
осознанное решение (см. «Безопасность» ниже).

### 1. Проброс порта на LAN-адрес хоста

```powershell
$vbox = 'C:\Program Files\Oracle\VirtualBox\VBoxManage.exe'
# вместо 0.0.0.0 можно указать конкретный LAN-IP хоста
& $vbox controlvm Monitor natpf1 "agent-active,tcp,0.0.0.0,10051,,10051"
```

### 2. Firewall гостя

Проброшенный трафик приходит в гостя из NAT-подсети, поэтому штатная модель
hardening сохраняется — добавьте только порт:

```powershell
ssh -i "$env:LOCALAPPDATA\monitor-vm\vm_key" -p 2222 ubuntu@127.0.0.1 `
  "sudo ufw allow from 10.0.2.0/24 to any port 10051 proto tcp"
```

### 3. Firewall Windows-хоста

Разрешите входящий TCP 10051 с LAN-подсети (пример для PowerShell от администратора):

```powershell
New-NetFirewallRule -DisplayName "Monitor agent active" -Direction Inbound `
  -Protocol TCP -LocalPort 10051 -RemoteAddress LocalSubnet -Action Allow
```

### 4. Установка агента на наблюдаемой машине

**Linux (Ubuntu 24.04; для других дистрибутивов возьмите пакет на
<https://www.zabbix.com/download_agents>):**

```sh
wget https://repo.zabbix.com/zabbix/8.0/release/ubuntu/pool/main/z/zabbix-release/zabbix-release_latest_8.0+ubuntu24.04_all.deb
sudo dpkg -i zabbix-release_latest_8.0+ubuntu24.04_all.deb
sudo apt update
sudo apt install zabbix-agent2
```

Конфиг `/etc/zabbix/zabbix_agent2.conf`:

```ini
Hostname=web-01
Server=<LAN-IP хоста с VM>
ServerActive=<LAN-IP хоста с VM>:10051
```

```sh
sudo systemctl enable --now zabbix-agent2
sudo systemctl restart zabbix-agent2
```

**Windows** — как в сценарии A, но `Server`/`ServerActive` = LAN-IP хоста с VM.

Пассивные проверки в LAN: интерфейс хоста в Zabbix = LAN-IP машины с агентом,
порт 10050; firewall машины с агентом должен пускать сервер (исходящие соединения
гостя идут через NAT хоста).

## Регистрация хоста в Monitor

Создание хостов в SPA пока не реализовано — используйте PHP-интерфейс appliance:
**http://127.0.0.1:8080/zabbix** → *Data collection → Hosts → Create host*.

| Поле | Значение |
|---|---|
| Host name | точно совпадает с `Hostname` агента |
| Templates | `Linux by Zabbix agent` / `Windows by Zabbix agent` (пассивные) или `... by Zabbix agent active` (активные) |
| Host groups | например `Linux servers` / `Windows servers` |
| Interfaces | Agent: сценарий A пассивный — `10.0.2.2:10050`; LAN — IP машины с агентом; только активные — любой интерфейс (активные items его не используют) |

## Проверка

1. Лог агента:
   - Linux: `/var/log/zabbix/zabbix_agent2.log`;
   - Windows: `C:\Program Files\Zabbix Agent 2\zabbix_agent2.log`.
   Успех: `active check configuration update from [127.0.0.1:10051] started`.
2. Локальный тест item: `zabbix_agent2 -t agent.ping` → `1`.
3. В Monitor: **Latest data** — фильтр по имени хоста, значения появляются
   в течение интервалов items (обычно 1 м). Для пассивных проверок индикатор
   доступности хоста в **Hosts** становится зелёным.

## Диагностика

| Симптом | Причина | Решение |
|---|---|---|
| `no active checks on server: host [X] not found` | хост не зарегистрирован или имя не совпадает | создайте хост с точным `Hostname` |
| `connection refused` / таймаут к 10051 | нет проброса порта или firewall | сценарий A шаг 1 / сценарий B шаги 1–3 |
| пассивные checks: `Get value from agent failed` | сервер не достигает агента | интерфейс `10.0.2.2` (сценарий A), firewall агента, `Server=` в конфиге |
| данные есть, но items `Not supported` | item требует прав/плагинов | смотрите текст ошибки в Latest data; для плагинов agent 2 доустановите зависимости |
| `cannot connect to [[...]:10051]: [13] Permission denied` | SELinux/firewall на машине с агентом | разрешите исходящий 10051 |

## Безопасность

- По умолчанию все пробросы appliance привязаны к `127.0.0.1` — агент из сети
  недоступен, пока вы осознанно не откроете порт (сценарий B).
- Не публикуйте 10051 в интернет. Для недоверенных сетей используйте TLS с PSK
  (`TLSConnect=psk`, `TLSAccept=psk`, `TLSPSKIdentity`, `TLSPSKFile` в конфиге
  агента и соответствующие поля хоста в Zabbix) — см. документацию Zabbix
  «Encryption using PSK».
- Секреты appliance (пароли, SSH-ключ) лежат в `%LOCALAPPDATA%\monitor-vm`
  с user-only ACL; не копируйте их в репозиторий.
