# MaxBot v2

Неофициальная webhook-first библиотека для вызова MAX Bot API из Google Apps Script V8. Версия v2 намеренно несовместима с v1: она использует `https://platform-api2.max.ru` и передаёт токен только в заголовке `Authorization`.

## Установка

Создайте проект Google Apps Script с V8 runtime, добавьте в него файлы в следующем порядке и используйте [`bot/appsscript.json`](bot/appsscript.json) как manifest:

```text
bot/errors.js  -> errors.gs
bot/utils.js   -> utils.gs
bot/helpers.js -> helpers.gs
bot/bot.js     -> bot.gs
```

В Script Properties задайте значения:

- `MAX_BOT_TOKEN` — токен бота;
- `MAX_WEBHOOK_SECRET` — длинный случайный URL-safe сегмент пути.

Не храните эти значения в исходниках. Файл `.env.local` предназначен только для локальной работы, игнорируется Git и не читается runtime-кодом GAS. Если вы всё же создаёте его локально, ограничьте доступ: `chmod 600 .env.local`.

Создайте клиента и зарегистрируйте handlers:

```javascript
var bot = MaxBot.create(
  PropertiesService.getScriptProperties().getProperty("MAX_BOT_TOKEN")
);

bot.command("start", function (ctx) {
  ctx.reply("Здравствуйте!");
});

bot.hears(/помощь/i, function (ctx) {
  ctx.reply("Команды: /start");
});

bot.action("confirm", function (ctx) {
  ctx.answerCallback({ notification: "Подтверждено" });
});
```

Доступны registry-методы `on`, `command`, `hears` и `action`. Все подходящие обработчики вызываются синхронно в порядке регистрации. В handler передаётся `ctx` с `update`, `updateType`, `message`, `callback`, `user`, `chatId`, `messageId`, `match`, а также shortcuts `reply()` и `answerCallback()`.

## Webhook

Точка входа web app остаётся однострочной:

```javascript
function doPost(e) { return bot.handleWebhook(e); }
```

После публикации web app подпишите бота на URL вида `https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec/<MAX_WEBHOOK_SECRET>`:

```javascript
function subscribeWebhook() {
  var secret = PropertiesService.getScriptProperties()
    .getProperty("MAX_WEBHOOK_SECRET");
  var webAppUrl = "https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec";

  return bot.subscribe(webAppUrl + "/" + secret, {
    updateTypes: ["message_created", "message_callback"],
  });
}
```

GAS не предоставляет произвольные request headers в `doPost(e)`, поэтому `handleWebhook` сверяет path secret с `e.pathInfo` до разбора тела. Не передавайте токен бота в URL или query string. При утечке path secret создайте новый, обновите Script Properties и подпишитесь на новый URL.

## Кнопки и вложения

Helpers возвращают новые обычные объекты и не изменяют входные данные:

```javascript
var keyboard = MaxBot.inlineKeyboard([[
  MaxBot.button.callback("Подтвердить", "confirm"),
  MaxBot.button.link("MAX", "https://max.ru"),
]]);

bot.sendMessageToChat(chatId, "Выберите действие", {
  attachments: [keyboard],
});
```

Доступны `MaxBot.button.callback`, `link`, `requestContact`, `requestGeoLocation`, `openApp`, `message`, `clipboard` и вложения `MaxBot.attachment.image`, `video`, `audio`, `file`, `sticker`, `contact`, `location`, `share`.

Для загрузки медиа передайте GAS Blob в `uploadMedia`, затем добавьте возвращённое вложение в сообщение:

```javascript
var image = bot.uploadMedia("image", imageBlob);
bot.sendMessageToChat(chatId, "Изображение", {
  attachments: [image],
});
```

`uploadMedia` принимает только `image`, `video`, `audio` и `file`; повторов запросов библиотека не выполняет.

## Методы, ошибки и ограничения

Клиент предоставляет прямые методы API: работа с профилем и командами, чатами и участниками, subscriptions, диагностическим `getUpdates`, сообщениями, callback-ответами и upload. Полный контракт методов и объектов helpers указан в [REFACTORING_PLAN.md](REFACTORING_PLAN.md).

Ответ HTTP вне диапазона 2xx выбрасывает `MaxBot.MaxError`; в нём доступны `status`, `code`, `description`, `response`, `responseText`, `method` и `path`. Ошибки сети, JSON и обработчиков не подавляются. Обрабатывайте их на границе вашего приложения, не логируя токены и секреты.

MAX ограничивает отправку до 2 сообщений или callback answers в секунду на target. Библиотека не ставит запросы в очередь и не реализует rate limiting. Практический предел multipart-загрузки через GAS — 50 MB на запрос с учётом multipart overhead.

## Миграция с v1

v1 не получает compatibility shim. Зафиксируйте прежнюю версию библиотеки для существующего проекта, перенесите отдельную копию на `MaxBot.create(token)`, registry и чистые helpers, затем переключите deployment. Устаревшие конструкторные и наследуемые API, изменяемые средства сборки объектов, прежняя пара полей update, token в query и устаревшие webhook-названия удалены.

| v1 | v2 |
|---|---|
| `MaxBot.init(token)` / `MaxBot.createBot(...)` | `MaxBot.create(token)` |
| `bot.onMessage` / `bot.onCallback` / `MaxBot.withCustomHandlers(...)` | `bot.on(...)` / `bot.command(...)` / `bot.hears(...)` / `bot.action(...)` |
| `update.type` / `update.payload` | `update.update_type` и variant fields в `ctx.message` / `ctx.callback` |
| `bot.getWebhooks()` / `bot.setWebhook(...)` / `bot.removeWebhook(...)` | `bot.getSubscriptions()` / `bot.subscribe(...)` / `bot.unsubscribe(...)` |
| `bot.keyboard.callback(...).row().build()` | `MaxBot.inlineKeyboard([[MaxBot.button.callback(...)]])` |
| `bot.photo` / `bot.video` / `bot.audio` / `bot.file` builders | `MaxBot.attachment.image(...)` / `video(...)` / `audio(...)` / `file(...)` |

## Перед выпуском

Локальные Node tests и syntax/load checks не заменяют проверку в облаке. Для cloud smoke нужны отдельный тестовый GAS-проект, Script Properties с тестовыми token/path secret, опубликованный Web App URL `/exec/<secret>`, тестовый бот и чат. Проверьте успешную subscription, доставку `message_created` и `message_callback`, порядок handlers, `ctx.reply`, `ctx.answerCallback`, ошибку неверного secret и execution log. Только затем публикуйте новую immutable версию GAS-библиотеки.

## Примеры и источники

- [Webhook](examples/webhook.js)
- [Клавиатура](examples/keyboard.js)
- [Media upload](examples/media.js)
- [MAX Bot API](https://dev.max.ru/docs-api)
- [Google Apps Script Web Apps](https://developers.google.com/apps-script/guides/web)

Проект распространяется по [MIT](src/LICENSE) и не является официальной библиотекой MAX.
