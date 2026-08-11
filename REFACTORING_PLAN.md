# План рефакторинга MaxBot v2

## 1. Результат

MaxBot v2 — webhook-first библиотека для Google Apps Script V8 на нативном JavaScript. Потребитель подключает опубликованную GAS-библиотеку, создаёт клиента через `MaxBot.create(token, options)`, регистрирует обработчики и передаёт официальный объект `Update` в `handleUpdate`.

Версия v2 является намеренно несовместимой с v1. В runtime не будет npm-пакетов, TypeScript, сборки, полифилов или сторонних зависимостей. Node.js и встроенный `node:test` используются только локально для контрактных тестов.

Источники решений: [MAX Bot API](https://dev.max.ru/docs-api) для endpoints и schema; [Google Apps Script Web Apps](https://developers.google.com/apps-script/guides/web) для `doPost(e)`, `e.parameter`, `e.postData` и output; [Google Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas) для лимита URL Fetch POST 50 MB.

## 2. Жёсткие границы

Runtime — только GAS V8 и встроенные `UrlFetchApp`, `PropertiesService`, `HtmlService`; исходники — обычные `.js` с одним namespace `MaxBot`. Локально используется только `node --test`. Production-доставка — Webhook; `getUpdates` остаётся диагностическим low-level методом. Все методы синхронны; retry, backoff, rate limiting, polling loop, очередь и логирование токена отсутствуют.

## 3. Публичный API v2

### 3.1. Namespace и создание клиента

```javascript
const bot = MaxBot.create(token, { apiVersion, webhookSecret, parseMode });
```

`create(token, options)` проверяет, что token — непустая строка, и возвращает новый независимый экземпляр. `options.apiVersion` принимает только `"v1"` или `"v2"`; совместимый с GAS `v1` используется по умолчанию. `options.webhookSecret` хранит ожидаемый query-секрет, а `options.parseMode` задаёт `"markdown"` или `"html"` для сообщений по умолчанию. Токен и настройки хранятся только внутри экземпляра. `MaxBot.Bot` экспортируется для пользовательского наследования; каждый builder создаётся заново через getter клиента и не является singleton.

Публичные члены namespace:

- `MaxBot.create(token, options)`;
- `MaxBot.Bot`;
- `MaxBot.inlineKeyboard(rows)`;
- `MaxBot.button` с семью фабриками кнопок;
- `MaxBot.attachment` с фабриками вложений;
- `MaxBot.MaxError` для распознавания ошибок API.

Runtime объявляет `create`, `Bot`, `inlineKeyboard`, `button`, `attachment` и `MaxError` как enumerable globals. Apps Script выставляет их непосредственно на назначенном потребителем identifier библиотеки, поэтому вызов выглядит как `MaxBot.create(token)`, без вложенного `MaxBot.MaxBot`. `module.exports`, `require`, Node API и транспиляция в runtime-код не добавляются.

### 3.2. Прямые методы endpoints

Имена не маскируют несколько удалённых операций одним high-level методом. Аргументы query передаются объектом, где отсутствующим считается только `undefined`; значения `0`, `false` и пустая строка сохраняются.

| Метод v2 | HTTP-контракт |
|---|---|
| `getMe()` | `GET /me` |
| `getMyCommands()` | `GET /me`, возвращает `commands || []` |
| `setMyCommands(commands)` | `PATCH /me/commands`, body `{ commands }` |
| `deleteMyCommands()` | `PATCH /me/commands`, body `{ commands: [] }` |
| `getChat(chatId)` | `GET /chats/{chatId}` |
| `updateChat(chatId, patch)` | `PATCH /chats/{chatId}` |
| `sendChatAction(chatId, action)` | `POST /chats/{chatId}/actions`, body `{ action }` |
| `getPinnedMessage(chatId)` | `GET /chats/{chatId}/pin` |
| `pinMessage(chatId, messageId, notify)` | `PUT /chats/{chatId}/pin` |
| `unpinMessage(chatId)` | `DELETE /chats/{chatId}/pin` |
| `getMyChatMember(chatId)` | `GET /chats/{chatId}/members/me` |
| `leaveChat(chatId)` | `DELETE /chats/{chatId}/members/me` |
| `getChatAdmins(chatId)` | `GET /chats/{chatId}/members/admins` |
| `setChatAdmins(chatId, admins)` | `POST /chats/{chatId}/members/admins` |
| `deleteChatAdmin(chatId, userId)` | `DELETE /chats/{chatId}/members/admins/{userId}` |
| `getChatMembers(chatId, options)` | `GET /chats/{chatId}/members` |
| `addChatMembers(chatId, userIds)` | `POST /chats/{chatId}/members` |
| `removeChatMember(chatId, userId, block)` | `DELETE /chats/{chatId}/members` |
| `getSubscriptions()` | `GET /subscriptions` |
| `subscribe(url, options)` | `POST /subscriptions` |
| `unsubscribe(url)` | `DELETE /subscriptions?url=...` |
| `getUpdates(options)` | `GET /updates` |
| `getUploadUrl(type)` | `POST /uploads?type=...` |
| `uploadMedia(type, blob)` | `POST /uploads`, затем multipart upload |
| `getMessages(options)` | `GET /messages` |
| `sendMessage({ chatId, userId, text, options })` | `POST /messages` с ровно одним из query `chat_id`/`user_id` |
| `editMessage(messageId, body)` | `PUT /messages?message_id=...` |
| `deleteMessage(messageId)` | `DELETE /messages?message_id=...` |
| `getMessage(messageId)` | `GET /messages/{messageId}` |
| `getVideoInfo(videoToken)` | `GET /videos/{videoToken}` |
| `answerCallback(callbackId, answer)` | `POST /answers?callback_id=...` |

`subscribe(url, options)` принимает только `{ updateTypes, secret }` и переводит имена в официальные поля `update_types` и `secret`; устаревший `version` не отправляется. В чистом GAS параметр `secret` не используется, поскольку входящий заголовок нельзя прочитать; он остаётся low-level возможностью для endpoint за внешним proxy. `sendMessage` требует ровно один адресат: `chatId` или `userId`. Метод кладёт `disableLinkPreview` в query как `disable_link_preview`, преобразует `options.keyboard` в элемент `attachments`, а остальные options — в JSON body.

Удаляются без deprecated aliases:

- `updateMe`, `getChats`, `getChatByLink`, `deleteChat` как obsolete/invalid endpoints; `GET /chats` официально удалён с июня 2026;
- `getWebhooks`, `setWebhook`, `removeWebhook` в пользу терминов API `getSubscriptions`, `subscribe`, `unsubscribe`;
- `init`, прежний `createBot`, `withCustomHandlers` и переопределяемые `onMessage`/`onCallback`.

## 4. Transport и ошибки

Базовый URL `v1` по умолчанию — `https://platform-api.max.ru`; аргумент `"v2"` выбирает `https://platform-api2.max.ru`. Каждый API-запрос передаёт токен заголовком `Authorization: <token>`; query-параметр `access_token` запрещён. Для `v2` transport передаёт `validateHttpsCertificates: false`, для `v1` этот параметр не задаётся.

Единая внутренняя функция `request(method, path, query, body)`:

1. кодирует path-параметры и query без потери `0`/`false`;
2. добавляет `Content-Type: application/json` только при наличии JSON body;
3. вызывает `UrlFetchApp.fetch` с `muteHttpExceptions: true`;
4. принимает любой HTTP 2xx, возвращает parsed JSON, а для пустого тела — `null`;
5. на не-2xx бросает `MaxError` с `status`, `code`, `description`, `response`, `method`, `path`;
6. сетевые ошибки и ошибки разбора JSON не оборачивает и не подавляет.

Никаких неявных retry. Повтор небезопасного POST может дублировать сообщение, поэтому политика повторов остаётся у приложения.

## 5. Чистые helpers

Каждый helper возвращает новый plain object, не изменяет входы и исключает только поля со значением `undefined`.

```javascript
MaxBot.inlineKeyboard(rows)
// => { type: "inline_keyboard", payload: { buttons: rows } }

MaxBot.button.callback(text, payload)
// => { type: "callback", text, payload }
MaxBot.button.link(text, url)
// => { type: "link", text, url }
MaxBot.button.requestContact(text)
// => { type: "request_contact", text }
MaxBot.button.requestGeoLocation(text, quick)
// => { type: "request_geo_location", text, quick }
MaxBot.button.openApp(text, webApp, contactId)
// => { type: "open_app", text, web_app: webApp, contact_id: contactId }
MaxBot.button.message(text)
// => { type: "message", text }
MaxBot.button.clipboard(text, payload)
// => { type: "clipboard", text, payload }
```

Семь типов — полный поддерживаемый набор: callback, link, request_contact, request_geo_location, open_app, message, clipboard.

```javascript
MaxBot.attachment.image(payload)    // { type: "image", payload }
MaxBot.attachment.video(payload)    // { type: "video", payload }
MaxBot.attachment.audio(payload)    // { type: "audio", payload }
MaxBot.attachment.file(payload)     // { type: "file", payload }
MaxBot.attachment.sticker(code)     // { type: "sticker", payload: { code } }
MaxBot.attachment.contact(payload)  // { type: "contact", payload }
MaxBot.attachment.location(lat, lon)// { type: "location", latitude: lat, longitude: lon }
MaxBot.attachment.share(payload)    // { type: "share", payload }
```

Payload для media — официальный объект, обычно `{ token }`, а для image также допустим `{ url }`. Contact и share не получают выдуманных defaults: их официальный payload передаётся явно.

Для удобного создания вложений клиент предоставляет fluent builders. `bot.keyboard...build()` возвращает готовый `inline_keyboard`; `bot.photo`, `bot.video`, `bot.audio` и `bot.file` возвращают готовый `{ text, options }` fragment. Builders поддерживают `.url()`, `.blob()` и `.token()`; внешний URL изображения передаётся напрямую, а URL остальных типов сначала скачивается как Blob и загружается в MAX.

## 6. Загрузка media

`uploadMedia(type, blob)` принимает только `image`, `video`, `audio`, `file` и GAS `Blob`:

1. получает upload endpoint через `POST /uploads?type=...`;
2. отправляет `UrlFetchApp.fetch(upload.url, { method: "post", payload: { data: blob }, muteHttpExceptions: true })`, позволяя GAS сформировать multipart/form-data с частью `data`;
3. проверяет 2xx второго ответа;
4. для `video`/`audio` берёт token из ответа первого шага, для `image`/`file` — из ответа загрузки;
5. возвращает соответствующий объект `MaxBot.attachment.<type>({ token })`.

URL загрузки используется без изменения и без `Authorization`. Нет скрытого retry, ожидания обработки или повторного получения статуса. До вызова документируется ограничение GAS: URL Fetch POST не более 50 MB на вызов; это эффективный предел библиотеки, даже если MAX допускает более крупный media.

## 7. Registry и Context

Регистрация цепочная и сохраняет порядок вызовов:

```javascript
bot.on(updateType, handler)
bot.command(name, handler)
bot.hears(stringOrRegExp, handler)
bot.action(stringOrRegExp, handler)
bot.handleUpdate(update)
bot.handleWebhook(e)
```

- `on` сравнивает только официальный `update.update_type`; строка `"*"` означает любой вариант.
- `command("start")` совпадает с `/start` и `/start args` в начале текста `message_created`, без регистра; `ctx.match` — массив RegExp match, аргументы доступны в первом capture.
- `hears(string)` требует точного совпадения текста; `hears(RegExp)` использует regexp и кладёт match в `ctx.match`.
- `action` применяет те же правила к `update.callback.payload` только для `message_callback`.
- Один update проверяется против всех registrations; все совпавшие handlers вызываются синхронно в порядке регистрации.
- Исключение останавливает дальнейшие handlers и без обёртки выходит из `handleUpdate`.
- `handleUpdate` валидирует plain object и строковый `update_type`, создаёт один Context и возвращает его после dispatch.
- Для глобальных/sticky regexp перед каждым сравнением сбрасывается `lastIndex`, чтобы результат не зависел от прошлого update.

Context мал и вычисляется из variant-полей официального Update:

- `update`, `updateType`;
- `message = update.message || null`;
- `callback = update.callback || null`;
- `user = callback.user || message.sender || update.user || null`;
- `chatId`: сначала `update.chat_id`, затем chat id из message/callback message;
- `messageId`: `message.body.mid`, включая `update.message` для callback variant;
- `match`, по умолчанию `null`, отдельно устанавливается перед каждым matching handler;
- `reply(text, extra)` вызывает `sendMessage({ chatId, text, options: extra })` и ошибается, если chatId отсутствует;
- `answerCallback(answer)` вызывает client `answerCallback(callback.callback_id, answer)` и ошибается вне callback update.

Неизвестный `update_type` не является ошибкой: generic `on("*")` может его обработать. Registry не содержит закрытого enum/switch и тем самым принимает новые variant-типы MAX без релиза библиотеки.

## 8. Webhook для GAS

Пример v2 хранит `MAX_BOT_TOKEN` и `MAX_WEBHOOK_SECRET` в Script Properties. Секрет — длинная случайная URL-safe строка; subscription URL имеет вид `.../exec?secret=<secret>`. `.env.local` с теми же именами применяется только локальными тестами и никогда не читается GAS runtime.

Публичный `bot.handleWebhook(e)` выполняет строго следующий контракт:

1. сравнивает `e.parameter.secret` с `webhookSecret`, переданным при создании клиента;
2. при отсутствующем/неверном secret бросает ошибку до разбора body и не логирует значения;
3. проверяет `e.postData.contents`, выполняет `JSON.parse`;
4. вызывает `bot.handleUpdate(update)` без catch, чтобы ошибки handlers не превращались в ложный успех;
5. после успеха возвращает `HtmlService.createHtmlOutput("OK")`.

Потребительская точка входа остаётся однострочной: `function doPost(e) { return bot.handleWebhook(e); }`. URL для `subscribe` один раз формируется как `${ScriptApp.getService().getUrl()}?secret=${encodeURIComponent(MAX_WEBHOOK_SECRET)}` в setup-функции потребительского проекта; токен бота в URL не попадает.

Это осознанный обход ограничения GAS: `doPost(e)` не предоставляет request headers, поэтому присланный MAX header-secret нельзя надёжно прочитать. Секрет передаётся в query-параметре `secret`. Локальный mock не считается доказательством webhook-доставки.

## 9. Целевая структура

`bot/` состоит ровно из `errors.js`, `utils.js`, `helpers.js`, `bot.js` и `appsscript.json`. `bot.js` намеренно остаётся единым файлом клиента, registry и Context: разбиение на дополнительные runtime-модули не даёт отдельной ценности. Тесты находятся в `test/{client,helpers,registry,transport,upload,webhook}.test.js`, GAS mocks/VM loader — в `test/helpers/gas.js`; актуальные примеры — в `examples/{webhook,keyboard,media,inheritance}.js`. Приватный `package.json` содержит только script `test: "node --test"`, без dependencies.

Manifest оставляет `runtimeVersion: "V8"`, timezone/exception logging и единственный OAuth scope `https://www.googleapis.com/auth/script.external_request`. Drive, Sheets, UI, ScriptApp и email scopes удаляются.

## 10. Этапы и gates

### Этап 0. Зафиксировать контракт — выполнен локально

- Создать contract table endpoints: method, path, query, body, ответ, ошибка.
- Добавить fixtures официальных Update variants и ожидаемый Context.
- Gate: каждый публичный метод/helper из разделов 3–7 имеет тестовый контракт до замены v1.

### Этап 1. Transport и endpoints — выполнен локально

- Реализовать новый base URL, Authorization header, query/body serializer и MaxError.
- Перенести только endpoints из таблицы; реализовать subscriptions и PATCH `/me/commands`.
- Gate: mocked `UrlFetchApp` подтверждает URL/options для каждой строки, 0/false сохраняются, token отсутствует в URL, non-2xx и parse/network errors пробрасываются.

### Этап 2. Helpers и upload — выполнен локально

- Сохранить чистые фабрики и добавить fluent builders; добавить clipboard и все восемь типов вложений.
- Реализовать двухшаговый multipart `uploadMedia` без retry.
- Gate: exact deep equality JSON для каждого helper; Blob находится в multipart field `data`; ошибки каждого шага видимы вызывающему коду.

### Этап 3. Registry, Context, webhook — выполнен локально

- Реализовать generic registry и Context поверх `update_type`/variant fields.
- Реализовать `handleWebhook(e)` с query secret из настроек клиента; пример `doPost(e)` оставить однострочным.
- Gate: все совпадения идут по порядку; string/regexp match корректны; unknown update проходит в `*`; первая ошибка прекращает цепочку; Context и shortcuts используют правильные ids.

### Этап 4. Очистка и документация — выполнен локально

- Удалить obsolete API и ошибочные typedefs `type/payload` для Update; документировать builders и наследование через `MaxBot.Bot`.
- Сделать README единственным руководством, удалить дублирующие устаревшие `src/metods.md` и `src/structure.md`, оставить проверенные examples; удалить примеры скрытых retry и secrets в исходниках.
- Gate: поиск не находит `botapi.max.ru`, `access_token=`, старые factories/builders или `update.type`; все документированные примеры проходят syntax check/test loader.

### Этап 5. Реальная GAS проверка и выпуск — ожидает выполнения

- Развернуть отдельный smoke script, задать Script Properties, опубликовать Web App и подписать тестового бота на URL с query secret.
- Проверить HTTP-успех subscription, доставку `message_created` и `message_callback`, порядок двух handlers, `ctx.reply`, `ctx.answerCallback`, invalid-secret path и видимость ошибок execution log.
- Gate: облачный smoke фиксирует фактический статус ответа и delivery, а отдельный потребительский GAS-проект видит `MaxBot.create`, helpers и методы экземпляра через namespace библиотеки; локальные tests зелёные; затем создаётся новая immutable версия GAS-библиотеки и release notes v2.

## 11. Миграция и совместимость

v1 не получает compatibility shim. Рекомендуемый переход — закрепить старую GAS library version, мигрировать отдельную копию проекта и только затем переключить production deployment.

| v1 | v2 |
|---|---|
| `MaxBot.init(token)` | `MaxBot.create(token)` |
| `createBot` / property handlers | `MaxBot.create`, `MaxBot.Bot` и registry `on/command/hears/action` |
| `setMyCommands(xs)` / `deleteMyCommands()` | имена сохранены, transport исправлен на `PATCH /me/commands` |
| `getWebhooks/setWebhook/removeWebhook` | `getSubscriptions/subscribe/unsubscribe` |
| `keyboard.callback(...).row().build()` | `bot.keyboard.callback(...).row().build()` |
| media builders | `bot.photo/video/audio/file` с `.url/.blob/.token` |
| `update.type/update.payload` | `update.update_type` и variant fields через Context |

Major release notes должны перечислить каждый удалённый symbol, новый Authorization contract, ограничение 50 MB, новый webhook URL и обязательную ротацию query secret. Публикуется новый номер версии GAS-библиотеки; существующая v1 версия не перезаписывается.

## 12. Риски и меры

- **Изменение MAX schema.** Generic `on` не ограничен enum; official fixtures обновляются вместе с документацией.
- **GAS не раскрывает headers/status control.** Path secret и cloud smoke обязательны; отсутствие header validation явно документируется.
- **Утечка query secret через URL.** Secret не логируется библиотекой, хранится в Script Properties проекта бота, делается длинным и ротируется сменой subscription URL.
- **Большие media.** README фиксирует эффективный предел GAS URL Fetch POST 50 MB с учётом multipart overhead; библиотека не читает весь Blob повторно ради приблизительной предварительной проверки, а ошибка UrlFetchApp остаётся явной.
- **Дубли при ручном retry.** Библиотека не повторяет запросы; приложение принимает решение с учётом идемпотентности.
- **Breaking migration.** v1 остаётся доступна как закреплённая версия, v2 выпускается новым номером и с таблицей перехода.

## 13. Не-цели

- Поддержка Node.js как runtime, Deno, браузера, TypeScript declarations или npm publication.
- Long Polling daemon, scheduler, middleware/`next`, DI container или plugin system.
- Автоматические retry, rate limiter, очередь сообщений, persistence, telemetry и upload progress.
- Валидация всей MAX schema или закрытый список update types.
- Совместимость имён/поведения v1, автоматическая миграция пользовательского кода.
- Обход лимита GAS 50 MB, resumable/chunked uploads или внешнее media storage.
