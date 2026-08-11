# 📚 Методы и билдеры MaxBot

Полная справка по публичному API GAS-библиотеки. Через идентификатор `MaxBot` доступны только:

```javascript
MaxBot.create
MaxBot.Bot
MaxBot.inlineKeyboard
MaxBot.button
MaxBot.attachment
MaxBot.MaxError
```

> 🧭 Все API-методы выполняются синхронно. Успешный JSON-ответ возвращается как объект, пустой 2xx-ответ — как `null`, а HTTP-ошибка выбрасывает `MaxBot.MaxError`. Сетевые ошибки и ошибки JSON не перехватываются.

## 🤖 Bot и `create`

### `MaxBot.create(token, options?) → MaxBot.Bot`

- `token` — непустая строка с токеном бота.
- `options.apiVersion` — `"v1"` или `"v2"`; по умолчанию `"v1"`.
- `options.webhookSecret` — непустая строка, с которой `handleWebhook()` сравнит `e.parameter.secret`.
- `options.parseMode` — формат исходящих сообщений по умолчанию: `"markdown"` или `"html"`.

```javascript
var bot = MaxBot.create(token, {
  apiVersion: "v1",
  webhookSecret: webhookSecret,
  parseMode: "markdown",
});
```

`v1` использует `https://platform-api.max.ru`, `v2` — `https://platform-api2.max.ru`. Версия задаётся свойством `options.apiVersion`. Для `v2` текущий runtime отключает проверку HTTPS-сертификата в `UrlFetchApp`, но GAS всё равно может вернуть `SSL Error` из-за сертификата Минцифры.

### `new MaxBot.Bot(token, options?) → Bot`

Публичный класс клиента. Нужен прежде всего для наследования; набор `options` тот же, что у `create()`.

```javascript
class ShopBot extends MaxBot.Bot {
  sendOrder(chatId, orderId) {
    return this.sendMessage({
      chatId: chatId,
      text: "Заказ №" + orderId,
    });
  }
}

var shopBot = new ShopBot(token, { parseMode: "html" });
```

## 🎯 Обработчики и webhook

Методы регистрации возвращают тот же `bot`, поэтому их можно сцеплять. Все совпавшие обработчики вызываются синхронно в порядке регистрации.

### `bot.on(updateType, handler) → bot`

- `updateType` — строка `update.update_type`; `"*"` ловит любой тип.
- `handler(ctx)` — функция, получающая `Context`.

### `bot.command(name, handler) → bot`

Ловит `/name` только в `message_created`, с начала текста и без учёта регистра. `name` передаётся без `/`; в `ctx.match[1]` попадает строка аргументов.

```javascript
bot.command("order", function (ctx) {
  var orderId = ctx.match[1];
  return ctx.reply("Ищу заказ " + orderId);
});
```

### `bot.hears(stringOrRegExp, handler) → bot`

Ловит текст `message.body.text` в `message_created`. Строка требует полного точного совпадения; `RegExp` работает как обычно и кладёт массив совпадения в `ctx.match`. Для строки `ctx.match === null`.

### `bot.action(stringOrRegExp, handler) → bot`

Та же логика совпадения, но для `callback.payload` и только в `message_callback`.

```javascript
bot
  .hears(/^товар:(\d+)$/i, function (ctx) {
    return ctx.reply("Товар " + ctx.match[1]);
  })
  .action("buy", function (ctx) {
    return ctx.answerCallback({ notification: "Добавлено в корзину" });
  })
  .on("*", function (ctx) {
    console.log(ctx.updateType);
  });
```

### `bot.handleUpdate(update) → Context`

- `update` — обычный JavaScript-объект со строкой `update_type`.
- Создаёт один `Context`, пропускает его через все совпавшие регистрации и возвращает.
- Первая ошибка handler-а останавливает диспетчер и выходит наружу без обёртки.

### `bot.handleWebhook(e) → HtmlOutput`

Обрабатывает Google Apps Script `doPost(e)`:

1. Сравнивает query-параметр `e.parameter.secret` с `webhookSecret` клиента.
2. Читает JSON из `e.postData.contents`.
3. Вызывает `handleUpdate()` и возвращает `HtmlService.createHtmlOutput("OK")`.

```javascript
function doPost(e) {
  return bot.handleWebhook(e);
}

function setupWebhook() {
  var url = "https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec?secret=" +
    encodeURIComponent(webhookSecret);

  return bot.subscribe(url, {
    updateTypes: ["bot_started", "message_created", "message_callback"],
  });
}
```

> 🔐 Секрет должен быть именно в query-параметре `secret`: `handleWebhook()` не читает заголовок webhook. `options.secret` метода `subscribe()` — отдельное поле тела API-запроса и не заменяет query-секрет.

## 📨 Сообщения

### `bot.getMessages(options?) → Object`

Получает сообщения по фильтрам:

- `options.chatId` → `chat_id`;
- `options.messageIds` → `message_ids`;
- `options.from`, `options.to`, `options.count` передаются как query-параметры.

```javascript
var page = bot.getMessages({
  chatId: 123,
  from: 0,
  to: Date.now(),
  count: 50,
});
```

### `bot.sendMessage(message) → Object`

Отправляет сообщение. `message` — один object-options:

- ровно одно из `chatId` и `userId` — адресат;
- `text` — текст;
- `options.disableLinkPreview` — query-параметр `disable_link_preview`;
- `options.keyboard` — готовая inline-клавиатура; библиотека добавит её в `attachments`;
- остальные определённые поля `options`, включая `format`, `attachments` и `notify`, попадают в JSON-тело.

```javascript
var result = bot.sendMessage({
  chatId: 123,
  text: "<b>Выберите</b>",
  options: {
    format: "html",
    disableLinkPreview: true,
    notify: false,
    keyboard: bot.keyboard
      .callback("Готово", "done")
      .build(),
  },
});
```

> 🎨 Если у клиента задан `parseMode`, он попадёт в `format` автоматически. Явный `message.options.format` всегда его переопределяет.

### `bot.editMessage(messageId, body) → Object`

- `messageId` — ID сообщения.
- `body` — готовое тело изменения, например `{ text: "Новый текст", notify: false }`.

### `bot.deleteMessage(messageId) → Object|null`

Удаляет сообщение. Пустой успешный ответ вернёт `null`.

### `bot.getMessage(messageId) → Object`

Возвращает одно сообщение по ID.

### `bot.getVideoInfo(videoToken) → Object`

Возвращает метаданные видео по upload token.

### `bot.answerCallback(callbackId, answer) → Object`

- `callbackId` — ID callback-события.
- `answer` — готовое тело ответа, например `{ notification: "Готово" }`.

## 🏠 Чаты и участники

### Профиль бота и команды

- `bot.getMe() → Object` — возвращает текущий профиль бота.
- `bot.getMyCommands() → Array<Object>` — возвращает `getMe().commands`; если поля нет, вернёт новый пустой массив.
- `bot.setMyCommands(commands) → Object` — заменяет список команд; `commands` — массив объектов.
- `bot.deleteMyCommands() → Object` — заменяет список команд пустым массивом.

```javascript
bot.setMyCommands([
  { name: "start", description: "Запустить бота" },
  { name: "help", description: "Показать помощь" },
]);
```

### Чаты

- `bot.getChat(chatId) → Object` — возвращает чат по ID.
- `bot.updateChat(chatId, patch) → Object` — передаёт `patch` как тело изменения чата.
- `bot.sendChatAction(chatId, action) → Object` — отправляет строку `action` в чат.
- `bot.getPinnedMessage(chatId) → Object` — возвращает закреплённое сообщение.
- `bot.pinMessage(chatId, messageId, notify?) → Object` — закрепляет `messageId`; необязательный `notify` — boolean.
- `bot.unpinMessage(chatId) → Object|null` — снимает текущее закрепление.

```javascript
bot.updateChat(123, { title: "Новое имя" });
bot.sendChatAction(123, "typing_on");
bot.pinMessage(123, "mid.123", false);
```

### Участники

- `bot.getMyChatMember(chatId) → Object` — возвращает членство бота в чате.
- `bot.leaveChat(chatId) → Object|null` — выводит бота из чата.
- `bot.getChatAdmins(chatId) → Array<Object>` — возвращает администраторов.
- `bot.setChatAdmins(chatId, admins) → Object` — заменяет администраторов массивом `admins`.
- `bot.deleteChatAdmin(chatId, userId) → Object|null` — убирает роль администратора у `userId`.
- `bot.getChatMembers(chatId, options?) → Object` — возвращает участников; `options` содержит `userIds`, `marker`, `count`.
- `bot.addChatMembers(chatId, userIds) → Object` — добавляет массив ID пользователей.
- `bot.removeChatMember(chatId, userId, block?) → Object|null` — удаляет участника; `block` — необязательный boolean.

```javascript
var members = bot.getChatMembers(123, {
  userIds: [7, 8],
  marker: 0,
  count: 50,
});
```

## 🔔 Подписки и обновления

- `bot.getSubscriptions() → Object` — возвращает ответ MAX с массивом в поле `subscriptions`.
- `bot.subscribe(url, options?) → Object` — создаёт подписку; допустимые поля `options`: `updateTypes` и `secret`.
- `bot.unsubscribe(url) → Object|null` — удаляет подписку по её URL.
- `bot.getUpdates(options?) → Object` — запрашивает обновления для диагностики; поля `options`: `limit`, `timeout`, `marker`, `types`.

```javascript
bot.subscribe(webhookUrl, {
  updateTypes: ["message_created", "message_callback"],
  secret: "api-subscription-secret",
});

var updates = bot.getUpdates({
  limit: 50,
  timeout: 30,
  marker: 0,
  types: ["message_created"],
});
```

> 🧹 Лишние поля в object-options этих методов не передаются API. Например, `subscribe(..., { version: "v2" })` не переключает версию; для этого служит `create(..., { apiVersion: "v2" })`.

## 📤 Upload и media builders

### `bot.getUploadUrl(type) → Object`

Запрашивает URL загрузки. `type` передаётся API как query-параметр.

### `bot.uploadMedia(type, blob) → Object`

- `type` — только `"image"`, `"video"`, `"audio"` или `"file"`.
- `blob` — Google Apps Script `Blob`.
- Метод получает upload URL, загружает Blob и возвращает готовое attachment с token.

```javascript
var blob = DriveApp.getFileById(fileId).getBlob();
var media = bot.uploadMedia("file", blob);

bot.sendMessage({
  chatId: 123,
  text: "Документ",
  options: { attachments: [media] },
});
```

### `bot.photo`, `bot.video`, `bot.audio`, `bot.file`

Это getter-ы: каждое обращение возвращает новый media builder нужного типа. У всех четырёх одинаковые методы:

- `.url(url) → builder` — задаёт внешний URL. Фото попадает в attachment напрямую; видео, аудио и файл сначала скачиваются в Blob, затем загружаются в MAX.
- `.blob(blob) → builder` — задаёт готовый GAS Blob и загружает его через `uploadMedia()` при `build()`.
- `.token(token) → builder` — повторно использует готовый upload token без загрузки.
- `.caption(text) → builder` — задаёт текст фрагмента.
- `.format(format) → builder` — задаёт формат подписи, например `"markdown"` или `"html"`.
- `.keyboard(keyboard) → builder` — добавляет готовую клавиатуру после media attachment.
- `.build() → { text?, options }` — собирает фрагмент для `sendMessage()`; без `.url()`, `.blob()` или `.token()` выбросит ошибку.

```javascript
bot.sendMessage({
  chatId: 123,
  ...bot.photo
    .url("https://example.com/photo.jpg")
    .caption("**Улыбаемся!**")
    .format("markdown")
    .keyboard(bot.keyboard.callback("👍", "like").build())
    .build(),
});

bot.sendMessage({
  chatId: 123,
  ...bot.video.blob(videoBlob).caption("Видео").build(),
});

bot.sendMessage({
  chatId: 123,
  ...bot.audio.token("UPLOAD_TOKEN").build(),
});
```

> 🎨 `.format()` кладёт `options.format` в собранный фрагмент. Поэтому при передаче в `sendMessage()` он переопределяет `parseMode` клиента.

## 🧩 `Context`

`Context` создаётся внутри `handleUpdate()` и передаётся в handler как `ctx`.

### Поля

- `ctx.update` — исходное update.
- `ctx.updateType` — `update.update_type`.
- `ctx.message` — `update.message` или `null`.
- `ctx.callback` — `update.callback` или `null`.
- `ctx.user` — первое доступное из `callback.user`, `message.sender`, `update.user`; иначе `null`.
- `ctx.chatId` — первое не-`null` значение из `update.chat_id`, `message.recipient.chat_id`, `callback.message.recipient.chat_id`.
- `ctx.messageId` — `message.body.mid` или `null`.
- `ctx.match` — массив текущего RegExp-совпадения или `null`.

### `ctx.reply(text, extra?) → Object`

Вызывает `bot.sendMessage({ chatId: ctx.chatId, text, options: extra })`. Если `chatId` нет, выбрасывает ошибку.

```javascript
bot.on("message_created", function (ctx) {
  return ctx.reply("Получено!", {
    notify: false,
    format: "markdown",
  });
});
```

### `ctx.answerCallback(answer) → Object`

Вызывает `bot.answerCallback(ctx.callback.callback_id, answer)`. Вне callback-обновления выбрасывает ошибку.

## ⌨️ Клавиатура и кнопки

### `bot.keyboard → KeyboardBuilder`

Каждое обращение возвращает новый builder. Все методы кнопок добавляют кнопку в текущий ряд и возвращают builder.

- `.callback(text, payload) → builder` — callback-кнопка.
- `.link(text, url) → builder` — ссылка.
- `.requestContact(text) → builder` — запрос контакта.
- `.requestGeoLocation(text, quick?) → builder` — запрос геолокации; `quick` — необязательный boolean.
- `.openApp(text, webApp?, contactId?) → builder` — кнопка mini-app; неопределённые поля опускаются.
- `.message(text) → builder` — кнопка, отправляющая свой текст.
- `.clipboard(text, payload) → builder` — кнопка копирования.
- `.row() → builder` — начинает новый ряд, если текущий не пуст.
- `.build() → Object` — возвращает готовое attachment типа `inline_keyboard`.

```javascript
var keyboard = bot.keyboard
  .callback("Да", "yes")
  .callback("Нет", "no")
  .row()
  .link("Открыть MAX", "https://max.ru")
  .build();
```

### `MaxBot.inlineKeyboard(rows) → Object`

Собирает attachment `{ type: "inline_keyboard", payload: { buttons: rows } }`. `rows` — массив рядов, каждый ряд — массив кнопок.

### `MaxBot.button.*`

- `MaxBot.button.callback(text, payload) → Object`
- `MaxBot.button.link(text, url) → Object`
- `MaxBot.button.requestContact(text) → Object`
- `MaxBot.button.requestGeoLocation(text, quick?) → Object`
- `MaxBot.button.openApp(text, webApp?, contactId?) → Object`
- `MaxBot.button.message(text) → Object`
- `MaxBot.button.clipboard(text, payload) → Object`

Каждый helper возвращает новый JSON-объект соответствующего типа: `callback`, `link`, `request_contact`, `request_geo_location`, `open_app`, `message` или `clipboard`.

```javascript
var manualKeyboard = MaxBot.inlineKeyboard([
  [
    MaxBot.button.callback("OK", "ok"),
    MaxBot.button.link("Сайт", "https://max.ru"),
  ],
]);
```

## 🧱 Attachment helpers

Это простые фабрики JSON-объектов, а не отдельные builder-ы:

- `MaxBot.attachment.image(payload) → Object` — image attachment.
- `MaxBot.attachment.video(payload) → Object` — video attachment.
- `MaxBot.attachment.audio(payload) → Object` — audio attachment.
- `MaxBot.attachment.file(payload) → Object` — file attachment.
- `MaxBot.attachment.sticker(code) → Object` — sticker attachment с `payload.code`; `code` — число или строка.
- `MaxBot.attachment.contact(payload) → Object` — contact attachment.
- `MaxBot.attachment.location(latitude, longitude) → Object` — location attachment с координатами в полях `latitude` и `longitude`.
- `MaxBot.attachment.share(payload) → Object` — share attachment.

```javascript
bot.sendMessage({
  chatId: 123,
  text: "Мы здесь!",
  options: {
    attachments: [
      MaxBot.attachment.location(55.7558, 37.6173),
      MaxBot.attachment.sticker("STICKER_CODE"),
    ],
  },
});
```

> 💡 Для координат используйте `MaxBot.attachment.location()`.

## ❌ `MaxError`

### `new MaxBot.MaxError(status, responseText, method, path)`

Обычно этот класс не нужно создавать вручную: любой HTTP-ответ вне 2xx уже превращается в `MaxBot.MaxError`.

- `name` — `"MaxError"`.
- `message` — `"<status>: <description>"`.
- `status` — HTTP-статус.
- `code` — `response.code` или fallback `"HTTP_<status>"`.
- `description` — `response.message` или fallback-описание.
- `responseText` — исходное тело ответа строкой.
- `response` — разобранный и нормализованный объект ошибки.
- `method` — HTTP-метод запроса в нижнем регистре.
- `path` — путь вызванного endpoint.

```javascript
try {
  bot.getMe();
} catch (error) {
  if (error instanceof MaxBot.MaxError) {
    console.log(error.status, error.code, error.description);
    console.log(error.method, error.path, error.response);
  }
  throw error;
}
```
