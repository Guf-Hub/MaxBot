# MaxBot

Неофициальная библиотека на нативном JavaScript для вызова MAX Bot API из Google Apps Script.

> [!WARNING]
> Текущая реализация v1 несовместима с актуальным MAX API и не рекомендуется для production. Она сохранена для аудита и подготовки миграции. Рабочий публичный API v2 ещё не реализован; актуальный план работ находится в [REFACTORING_PLAN.md](REFACTORING_PLAN.md).

## Статус v1

Аудит исходников выявил несколько блокирующих несовместимостей:

- `bot/bot.js` отправляет запросы на устаревший домен `botapi.max.ru` и добавляет `access_token` в query string. Актуальная документация требует `platform-api2.max.ru` и заголовок `Authorization`.
- Тип `Update` описан через `update_type` и поля конкретного события, однако `handleUpdate()` читает `update.type` и передаёт обработчикам `update.payload`. Поэтому текущая диспетчеризация не соответствует фактическому webhook payload.
- Показанные ранее методы `handleWebhook()` и `deleteWebhook()` в библиотеке отсутствуют. В коде есть `handleUpdate()` и `removeWebhook(url)`, но первый ожидает неверную модель события, а работоспособность второго блокируется общей ошибкой транспорта v1.
- Медиа-builders возвращают плоские поля вроде `photo`, `video` и `file`, а `sendMessage()` передаёт их как верхнеуровневые поля. Актуальный API ожидает массив `attachments`; для медиа используются типы вложений и, как правило, токен после `POST /uploads`. Для изображений актуальный тип — `image`, не `photo`.
- Часть endpoints удалена или изменилась. Например, `GET /chats` больше не поддерживается, а команды бота редактируются через `PATCH /me/commands`, тогда как v1 вызывает `PATCH /me`.
- Примеры в `examples/` относятся к старому контракту и не являются подтверждением совместимости с текущим API.

Полный перечень изменений и критерии готовности v2: [REFACTORING_PLAN.md](REFACTORING_PLAN.md). Изменения платформы следует дополнительно сверять с [историей MAX API](https://dev.max.ru/docs-api/changelog-api).

## Установка для аудита и миграции

Установка v1 не делает её совместимой с актуальным MAX API. Используйте один из вариантов ниже только для изучения кода, локальных проверок или участия в миграции.

### Как библиотека Apps Script

В проекте исторически указан следующий ID библиотеки:

```text
1dUzlK1qVuXOB8OOKgWazEBtCSbFRqIUv9F0-yQXM4K9xk6UlH-Ks2aOU
```

<!-- VERIFY: доступность и опубликованные версии ID библиотеки в Google Apps Script -->

1. Откройте проект в [Google Apps Script](https://script.google.com/).
2. Нажмите `+` рядом с разделом «Библиотеки» и вставьте ID.
3. Выберите доступную версию и задайте идентификатор `MaxBot`.

ID взят из истории этого репозитория; опубликованная версия и её доступность не подтверждают совместимость с текущим MAX API. Общий порядок подключения описан в [документации Google по библиотекам Apps Script](https://developers.google.com/apps-script/guides/libraries).

### Копированием исходников

Создайте проект Apps Script с V8 runtime и перенесите содержимое файлов:

```text
bot/utils.js    -> utils.gs
bot/types.js    -> types.gs
bot/builders.js -> builders.gs
bot/errors.js   -> errors.gs
bot/bot.js      -> bot.gs
```

Манифест проекта находится в `bot/appsscript.json`. Он включает scope `script.external_request`, необходимый для `UrlFetchApp`, но содержит и дополнительные scopes — перед использованием проверьте, какие из них действительно нужны вашему проекту.

## Конфигурация

### Локальные проверки: `.env.local`

Файл `.env.local` предназначен только для локальных скриптов и ручных проверок вне Apps Script. Репозиторий использует имена:

```dotenv
MAX_BOT_TOKEN=...
MAX_CHAT_ID=...
MAX_GROUP_CHAT_ID=...
MAX_WEBHOOK_SECRET=...
```

Файл исключён через `.gitignore`. Google Apps Script не загружает `.env.local`, поэтому эти значения автоматически не попадут в runtime.
Для локального файла с реальными секретами рекомендуются права только владельцу: `chmod 600 .env.local`.

### Runtime: Script Properties

Для развёрнутого Apps Script храните токен и webhook-секрет в Script Properties, а не в исходном коде:

```javascript
const properties = PropertiesService.getScriptProperties();
const token = properties.getProperty("MAX_BOT_TOKEN");
const webhookPathSecret = properties.getProperty("MAX_WEBHOOK_SECRET");
```

Значения можно добавить в настройках проекта Apps Script. Подробности: [Properties Service](https://developers.google.com/apps-script/guides/properties).

## Целевая архитектура v2: webhook-first

MAX рекомендует webhook для production; Long Polling подходит только для разработки и тестирования. Целевой поток для чистого Google Apps Script:

```text
MAX -> HTTPS POST -> Apps Script Web App /exec/<секрет>
    -> doPost(e) проверяет e.pathInfo
    -> JSON.parse(e.postData.contents)
    -> диспетчеризация по update.update_type
    -> вызов MAX API через UrlFetchApp
       с Authorization и platform-api2.max.ru
```

Это описание целевой v2, а не уже существующий API библиотеки. В частности, не вызывайте отсутствующий `handleWebhook()`.

### Ограничение заголовка webhook-секрета в Apps Script

При подписке MAX может отправлять секрет в заголовке `X-Max-Bot-Api-Secret`. Однако документированное событие `doPost(e)` Google Apps Script не предоставляет произвольные request headers, поэтому чистый GAS web app не может проверить этот заголовок. Доступные поля события, включая `pathInfo` и `postData`, перечислены в [документации Google по web apps](https://developers.google.com/apps-script/guides/web).

Целевой вариант без внешнего reverse proxy — добавить отдельный случайный секрет в путь webhook URL и сравнивать его с `e.pathInfo` до разбора события. URL в такой схеме имеет вид `https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec/<СЛУЧАЙНЫЙ_СЕКРЕТ>`. Не используйте здесь токен бота; создайте отдельное длинное случайное значение, храните его в Script Properties и меняйте при возможной утечке. Это практический компромисс чистого GAS: официальный `X-Max-Bot-Api-Secret` можно полноценно проверить только перед Apps Script, например на контролируемом HTTPS proxy.

Параметры подписки и формат webhook-запросов описаны в [POST `/subscriptions`](https://dev.max.ru/docs-api/methods/POST/subscriptions), а актуальные варианты событий — в объекте [Update](https://dev.max.ru/docs-api/objects/Update).

## Быстрый старт

Рабочего quick start для текущей v1 нет: первый реальный запрос формируется несовместимым способом. До завершения v2 безопасный порядок такой:

1. Не подключать v1 к production-боту.
2. Изучить [план рефакторинга](REFACTORING_PLAN.md).
3. При локальном аудите использовать отдельного тестового бота и тестовый чат.
4. Перед каждым интеграционным тестом сверять запрос с [актуальной документацией MAX API](https://dev.max.ru/docs-api).

## Документация и источники

- [Обзор MAX API](https://dev.max.ru/docs-api)
- [История изменений MAX API](https://dev.max.ru/docs-api/changelog-api)
- [Webhook: `POST /subscriptions`](https://dev.max.ru/docs-api/methods/POST/subscriptions)
- [Объект Update](https://dev.max.ru/docs-api/objects/Update)
- [Google Apps Script Web Apps](https://developers.google.com/apps-script/guides/web)
- [Google Apps Script Properties Service](https://developers.google.com/apps-script/guides/properties)

## Лицензия

Проект распространяется по лицензии [MIT](src/LICENSE).

Проект не является официальной библиотекой MAX и не связан с командой MAX.
