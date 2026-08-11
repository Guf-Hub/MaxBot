# MaxBot

Библиотека для работы с [MAX Bot API](https://dev.max.ru/docs-api) из Google Apps Script на нативном JavaScript.

## Подключение

Добавьте опубликованную версию библиотеки в проект Google Apps Script и задайте идентификатор `MaxBot`. В Script Properties проекта бота добавьте:

- `MAX_BOT_TOKEN` — токен бота;
- `MAX_WEBHOOK_SECRET` — случайная строка для защиты URL webhook.

## Готовый бот

Скопируйте пример, замените `<DEPLOYMENT_ID>`, опубликуйте проект бота как Web App и один раз запустите `setupBot()` из редактора Apps Script.

```javascript
var properties = PropertiesService.getScriptProperties();
var bot = MaxBot.create(properties.getProperty("MAX_BOT_TOKEN"), {
  apiVersion: "v1",
  webhookSecret: properties.getProperty("MAX_WEBHOOK_SECRET"),
  parseMode: "markdown",
});

bot.command("start", function (ctx) {
  ctx.reply("Здравствуйте!", {
    keyboard: bot.keyboard
      .callback("Помощь", "help")
      .link("Открыть MAX", "https://max.ru")
      .build(),
  });
});

bot.hears(/привет/i, function (ctx) {
  ctx.reply("Привет!");
});

bot.action("help", function (ctx) {
  ctx.answerCallback({ notification: "Команды: /start" });
});

function doPost(e) { return bot.handleWebhook(e); }

function setupBot() {
  bot.setMyCommands([
    { name: "start", description: "Запустить бота" },
  ]);

  var url = "https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec?secret=" +
    encodeURIComponent(properties.getProperty("MAX_WEBHOOK_SECRET"));

  return bot.subscribe(url, {
    updateTypes: ["message_created", "message_callback"],
  });
}
```

По умолчанию используется API `v1` (`https://platform-api.max.ru`) с обычной проверкой HTTPS-сертификата. Новый адрес можно выбрать явно:

```javascript
var bot = MaxBot.create(properties.getProperty("MAX_BOT_TOKEN"), {
  apiVersion: "v2",
});
```

`apiVersion` принимает только `"v1"` или `"v2"`. `parseMode` задаёт формат всех сообщений по умолчанию (`"markdown"` или `"html"`), а `options.format` отдельного сообщения переопределяет его. В Google Apps Script `v2` может завершиться `SSL Error` из-за сертификата Минцифры.

Webhook URL содержит query-параметр `secret`, потому что Google Apps Script не передаёт произвольные входящие HTTP-заголовки в `doPost(e)`. Библиотека получает ожидаемый секрет через `webhookSecret` при создании клиента и проверяет `e.parameter.secret` до обработки тела запроса. Это важно: Script Properties проекта бота недоступны внутри подключённой GAS-библиотеки.

Обработчики `on`, `command`, `hears` и `action` выполняются синхронно в порядке регистрации. В `ctx` доступны `update`, `updateType`, `message`, `callback`, `user`, `chatId`, `messageId`, `match`, `reply()` и `answerCallback()`.

## Сообщения

Один метод отправляет сообщение в чат или пользователю. Передайте ровно одно из полей `chatId` и `userId`:

```javascript
var result = bot.sendMessage({
  chatId: 123,
  text: "Выберите действие",
  options: {
    notify: false,
    keyboard: bot.keyboard
      .callback("Кнопка 1", "btn1")
      .callback("Кнопка 2", "btn2")
      .row()
      .link("MAX", "https://max.ru")
      .build(),
  },
});

console.log(JSON.stringify(result, null, 2));
```

Все API-методы возвращают распарсенный ответ MAX. `console.log()` выводит его в журнал выполнения Apps Script; `return result` позволяет вернуть ответ вызывающей функции. ID отправленного сообщения доступен как `result.message.body.mid`:

```javascript
console.log("Message ID:", result.message.body.mid);
return result;
```

`bot.keyboard...build()` возвращает готовое вложение `inline_keyboard`. Его можно передать как `options.keyboard`; библиотека сама добавит клавиатуру к `attachments`.

Доступные кнопки: `callback`, `link`, `requestContact`, `requestGeoLocation`, `openApp`, `message`, `clipboard`. Для ручной сборки также доступны `MaxBot.inlineKeyboard()`, `MaxBot.button.*` и `MaxBot.attachment.*`.

## Фото, видео, аудио и файлы

Media builder возвращает готовый фрагмент `{ text, options }`, который можно сразу объединить с адресатом:

```javascript
bot.sendMessage({
  chatId: 123,
  ...bot.photo
    .url("https://example.com/photo.jpg")
    .caption("Красивое фото!")
    .format("markdown")
    .build(),
});
```

Для изображения внешний URL передаётся в MAX напрямую. Для видео, аудио и файла библиотека скачивает URL как GAS Blob и загружает его в MAX:

```javascript
bot.sendMessage({
  chatId: 123,
  ...bot.video.url("https://example.com/video.mp4").caption("Видео").build(),
});
```

Можно передать уже имеющийся Blob или повторно использовать upload token:

```javascript
bot.sendMessage({ chatId: 123, ...bot.file.blob(fileBlob).caption("Документ").build() });
bot.sendMessage({ chatId: 123, ...bot.audio.token("UPLOAD_TOKEN").build() });
```

Google Apps Script ограничивает размер HTTP-запроса, поэтому большой файл может не поместиться в multipart upload.

## Команды бота

```javascript
function installCommands() {
  return bot.setMyCommands([
    { name: "start", description: "Запустить бота" },
    { name: "help", description: "Показать помощь" },
  ]);
}

function removeCommands() { return bot.deleteMyCommands(); }
```

## Собственный класс бота

```javascript
class ShopBot extends MaxBot.Bot {
  sendOrder(chatId, orderId) {
    return this.sendMessage({ chatId: chatId, text: "Заказ №" + orderId });
  }
}

var shopBot = new ShopBot(
  PropertiesService.getScriptProperties().getProperty("MAX_BOT_TOKEN")
);
```

## Ошибки и лимиты

HTTP-ответ вне диапазона 2xx выбрасывает `MaxBot.MaxError` с полями `status`, `code`, `description`, `response`, `responseText`, `method` и `path`. Библиотека не скрывает сетевые ошибки и не выполняет автоматические повторы запросов.

MAX ограничивает отправку до двух сообщений или callback answers в секунду на получателя. Очередь и rate limiting остаются ответственностью приложения.

## Примеры

- [Полный webhook-бот](examples/webhook.js)
- [Клавиатура](examples/keyboard.js)
- [Медиа](examples/media.js)
- [Наследование](examples/inheritance.js)

Проект распространяется по [MIT](src/LICENSE) и не является официальной библиотекой MAX.
