# Документация Monitor

Monitor — форк Zabbix 8.0.0 с веб-интерфейсом на React вместо PHP. Серверная часть
(Zabbix server на C, база данных, JSON-RPC API) остаётся от Zabbix; SPA в `web/`
работает через `api_jsonrpc.php`.

## Разделы

| Документ | Содержание |
|---|---|
| [getting-started.md](getting-started.md) | Установка и первый запуск: бэкенд (appliance или существующий Zabbix), SPA, проверки, продакшен-размещение |
| [configuration.md](configuration.md) | Справка по настройке: переменные окружения SPA, параметры appliance, конфиги гостя, секреты |
| [operations.md](operations.md) | Эксплуатация: запуск/остановка, логи, обновления, бэкапы, диагностика проблем, удаление |
| [agent2.md](agent2.md) | Подключение Zabbix agent 2: установка, проброс портов appliance, регистрация хоста, проверка |
| [../infra/README.md](../infra/README.md) | Справка по скрипту appliance для Windows-хостов |
| [../AGENTS.md](../AGENTS.md) | Хартия проекта: архитектура, контракт API, конвенции, роадмап |

## Текущее состояние интерфейса

Готово: аутентификация (логин/логаут, сессия), оболочка с навигацией, **15 цветовых
тем** (Default, Dracula, One Dark Pro, Catppuccin, Gruvbox, Ayu) и **локализация
EN/RU** с переключателями в шапке; **Problems** (полный фильтр: группа хостов, хост,
имя, теги с операторами, severity, acknowledgement; детали проблемы с историей
действий, acknowledge, смена severity, закрытие при разрешённом manual close),
**Hosts** (поиск, availability, группы, статусы), **Host groups** (список с поиском
и счётчиками хостов), **Latest data** (фильтры, subfilters со счётчиками, Execute now,
значения с units и value maps, change, interval, теги), **графики items** (uPlot,
history/trends, пресеты периода). Остальные разделы меню — заглушки паритета,
включаются по мере реализации (роадмап в AGENTS.md).