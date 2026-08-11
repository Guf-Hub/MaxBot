# Структура проекта MaxBot

## 📁 Обзор структуры

Ниже — рабочая структура v2: код библиотеки для Google Apps Script, примеры её подключения и Node.js-тесты.

```text
MaxBot/
├── README.md                 # Основная документация и быстрый старт
├── package.json              # Команда запуска тестов
├── .clasp.json               # Связь clasp с GAS-проектом, rootDir: bot
├── bot/                      # Публикуемая GAS-библиотека
│   ├── appsscript.json       # Manifest Apps Script
│   ├── bot.js                # Клиент MAX API, handlers и webhook runtime
│   ├── errors.js             # Ошибка MaxError
│   ├── helpers.js            # Кнопки, attachments и fluent builders
│   └── utils.js              # Сериализация и безопасное копирование данных
├── examples/                 # Готовые сценарии для проекта-потребителя
│   ├── webhook.js            # Web App, handlers и подписка webhook
│   ├── keyboard.js           # Inline-клавиатура и callback
│   ├── media.js              # Фото, видео и файл
│   └── inheritance.js        # Собственный класс поверх MaxBot.Bot
├── test/                     # Контрактные тесты на node:test
│   ├── client.test.js        # Методы клиента и сообщения
│   ├── helpers.test.js       # Helpers и builders
│   ├── registry.test.js      # Registry, context и dispatch
│   ├── transport.test.js     # HTTP transport, версии API и ошибки
│   ├── upload.test.js        # Загрузка media
│   ├── webhook.test.js       # Query secret и webhook pipeline
│   └── helpers/gas.js        # Минимальная GAS-среда для тестов
└── src/                      # Материалы проекта
    ├── LICENSE               # Текст MIT License
    ├── logo.jpg              # Логотип
    ├── metods.md             # Полный справочник публичного API
    └── structure.md          # Этот документ
```

## 🔧 Код библиотеки

### [`bot/appsscript.json`](../bot/appsscript.json)

Manifest публикуемого Apps Script-проекта:

- включает runtime `V8`;
- задаёт часовой пояс `Europe/Moscow`;
- отправляет исключения в Stackdriver;
- разрешает внешние HTTP-запросы через scope `script.external_request`.

Именно внешний HTTP-доступ нужен `UrlFetchApp` для запросов к MAX API и загрузки media.

### [`bot/bot.js`](../bot/bot.js)

Центр библиотеки. Здесь находятся:

- HTTP transport к `https://platform-api.max.ru` и `https://platform-api2.max.ru`;
- класс клиента, доступный потребителю как `MaxBot.Bot`;
- фабрика `MaxBot.create(token, options)`;
- registry обработчиков `on`, `command`, `hears`, `action`;
- разбор webhook через `handleWebhook()` и dispatch через `handleUpdate()`;
- методы чатов, сообщений, подписок, callback answers и загрузки media;
- контекст handler-а с `reply()` и `answerCallback()`.

HTTP-вызовы синхронны: transport собирает path, query и JSON body, добавляет токен в `Authorization`, вызывает `UrlFetchApp.fetch()` и возвращает разобранный ответ MAX.

### [`bot/errors.js`](../bot/errors.js)

Содержит публичный класс `MaxError`. Он создаётся для любого HTTP-ответа вне диапазона `2xx` и сохраняет полезную диагностику:

- `status`, `code`, `description`;
- разобранный `response` и исходный `responseText`;
- HTTP `method` и API `path`.

Сетевые ошибки и ошибки разбора JSON не маскируются.

### [`bot/helpers.js`](../bot/helpers.js)

Здесь живут JSON-фабрики и оба fluent builder-а:

- `button.*` создаёт callback-, link-, contact-, location-, mini-app-, message- и clipboard-кнопки;
- `attachment.*` создаёт image, video, audio, file, sticker, contact, location и share attachments;
- `inlineKeyboard(rows)` собирает готовый `inline_keyboard`;
- внутренний keyboard builder доступен через `bot.keyboard`;
- внутренний media builder доступен через `bot.photo`, `bot.video`, `bot.audio` и `bot.file`.

Каждый getter возвращает свежий builder, поэтому цепочки не делят состояние между сообщениями.

### [`bot/utils.js`](../bot/utils.js)

Небольшие служебные функции:

- сериализуют query-параметры с `encodeURIComponent`;
- рекурсивно копируют объекты и массивы, пропуская только `undefined`;
- переводят публичные camelCase options в поля MAX API, например `updateTypes` → `update_types`.

## 🌐 Архитектурный поток webhook

```text
MAX Bot API
    │ POST <Web App URL>?secret=...
    ▼
GAS Web App
    │ вызывает пользовательский doPost(e)
    ▼
bot.handleWebhook(e)
    │ проверяет e.parameter.secret
    │ читает и JSON.parse(e.postData.contents)
    ▼
bot.handleUpdate(update)
    │ создаёт ctx и проходит registry по порядку
    ▼
on / command / hears / action handlers
    │ ctx.reply(), ctx.answerCallback() или методы bot
    ▼
HTTP transport → MAX Bot API
```

Функция `doPost(e)` находится в проекте бота-потребителя. Она остаётся короткой:

```javascript
function doPost(e) {
  return bot.handleWebhook(e);
}
```

`handleWebhook()` сначала сверяет secret, затем проверяет `postData.contents`, разбирает update и передаёт его в `handleUpdate()`. После успешного синхронного dispatch возвращается `HtmlOutput` со строкой `OK`.

`handleUpdate()` вызывает **все** совпавшие handlers в общем порядке регистрации. Первая выброшенная ошибка останавливает цепочку и выходит наружу без дополнительной обёртки.

## 📦 Публичные globals GAS-библиотеки

После подключения библиотеки с identifier `MaxBot` доступны ровно эти globals:

| Global | Назначение |
|---|---|
| `MaxBot.create(token, options)` | Создать независимый клиент |
| `MaxBot.Bot` | Базовый класс клиента для наследования |
| `MaxBot.MaxError` | Ошибка неуспешного HTTP-ответа MAX |
| `MaxBot.inlineKeyboard(rows)` | Собрать inline-клавиатуру вручную |
| `MaxBot.button` | Фабрики кнопок |
| `MaxBot.attachment` | Фабрики attachments |

Внутренние функции и классы заканчиваются на `_` и не входят в публичный surface библиотеки.

## ⚙️ Создание и конфигурация клиента

Рекомендуемый вариант — объект options:

```javascript
var properties = PropertiesService.getScriptProperties();
var bot = MaxBot.create(properties.getProperty("MAX_BOT_TOKEN"), {
  apiVersion: "v1",
  webhookSecret: properties.getProperty("MAX_WEBHOOK_SECRET"),
  parseMode: "markdown",
});
```

| Option | Значения | По умолчанию | Что делает |
|---|---|---|---|
| `apiVersion` | `"v1"`, `"v2"` | `"v1"` | Выбирает адрес MAX API; для v2 transport отключает проверку HTTPS-сертификата |
| `webhookSecret` | непустая строка | отсутствует | Ожидаемое значение `e.parameter.secret` |
| `parseMode` | `"markdown"`, `"html"` | отсутствует | Формат сообщений по умолчанию |

Формат конкретного сообщения в `options.format` имеет приоритет над `parseMode`. Версия API передаётся свойством объекта: `MaxBot.create(token, { apiVersion: "v2" })`.

Токен обязателен и должен быть непустой строкой. Каждый вызов `create()` возвращает отдельный клиент со своим token, options и registry handlers.

## 🔐 Script Properties и query secret

Script Properties читаются **в проекте-потребителе**, а полученные значения явно передаются в `MaxBot.create()`. Это важно из-за границы GAS-библиотеки: код подключённой библиотеки не получает Script Properties проекта бота как собственные.

```javascript
var properties = PropertiesService.getScriptProperties();
var bot = MaxBot.create(
  properties.getProperty("MAX_BOT_TOKEN"),
  { webhookSecret: properties.getProperty("MAX_WEBHOOK_SECRET") }
);
```

Для webhook секрет добавляется в URL как query-параметр:

```javascript
var webhookUrl = "https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec?secret=" +
  encodeURIComponent(properties.getProperty("MAX_WEBHOOK_SECRET"));
```

Причина проста: GAS Web App не передаёт произвольный входящий заголовок MAX в `doPost(e)` как надёжно доступное поле. Поэтому `handleWebhook()` сравнивает `e.parameter.secret` с `webhookSecret` экземпляра **до** разбора JSON body.

Полный сценарий регистрации показан в [`examples/webhook.js`](../examples/webhook.js).

## 🧱 Builders

### Клавиатура

```javascript
var keyboard = bot.keyboard
  .callback("Да", "yes")
  .callback("Нет", "no")
  .row()
  .link("Открыть MAX", "https://max.ru")
  .build();
```

Метод `row()` начинает новую строку, а `build()` возвращает готовый attachment типа `inline_keyboard`. Его можно передать как `options.keyboard`; клиент добавит клавиатуру к `attachments` сообщения.

### Media

```javascript
bot.sendMessage({
  chatId: 123,
  ...bot.photo.url("https://example.com/photo.jpg").caption("Фото").build(),
});
```

Media builder принимает `url()`, GAS `blob()` или готовый upload `token()`, а `build()` возвращает фрагмент `{ text, options }` для `sendMessage()`.

- Image URL помещается в attachment напрямую.
- URL видео, аудио или файла сначала скачивается как Blob, затем загружается в MAX.
- Blob загружается в MAX сразу.
- Готовый token не требует загрузки.

## 🧬 Наследование

`MaxBot.Bot` — публичный базовый класс с тем же конструктором и API, что у клиента из `MaxBot.create()`. Наследование удобно, когда доменные операции должны стать методами бота:

```javascript
class ShopBot extends MaxBot.Bot {
  sendOrder(chatId, orderId) {
    return this.sendMessage({ chatId: chatId, text: "Заказ №" + orderId });
  }
}

var bot = new ShopBot(token, { parseMode: "markdown" });
```

Рабочий минимальный пример: [`examples/inheritance.js`](../examples/inheritance.js).

## 📚 Примеры

- [`examples/webhook.js`](../examples/webhook.js) — полный Web App: конфигурация, handlers, `doPost`, команды и подписка.
- [`examples/keyboard.js`](../examples/keyboard.js) — fluent keyboard и regexp action handler.
- [`examples/media.js`](../examples/media.js) — image URL, video URL и GAS Blob.
- [`examples/inheritance.js`](../examples/inheritance.js) — собственный метод в наследнике `MaxBot.Bot`.

## 🧪 Тесты

Тесты запускаются встроенным runner-ом Node.js:

```bash
npm test
```

- [`test/client.test.js`](../test/client.test.js) фиксирует endpoint-контракты, `sendMessage()` и публичные методы клиента.
- [`test/helpers.test.js`](../test/helpers.test.js) проверяет фабрики, копирование входных данных и fluent builders.
- [`test/registry.test.js`](../test/registry.test.js) проверяет порядок handlers, matching и поля context.
- [`test/transport.test.js`](../test/transport.test.js) проверяет globals библиотеки, HTTP transport, версии API и `MaxError`.
- [`test/upload.test.js`](../test/upload.test.js) проверяет двухшаговую загрузку media и источники builder-а.
- [`test/webhook.test.js`](../test/webhook.test.js) проверяет query secret, JSON parsing и dispatch webhook.
- [`test/helpers/gas.js`](../test/helpers/gas.js) загружает файлы `bot/` в VM с минимальными mock-объектами GAS.

## 🖼️ Материалы проекта

- [`src/LICENSE`](LICENSE) — MIT License.
- [`src/logo.jpg`](logo.jpg) — логотип, используемый в документации проекта.
- [`src/metods.md`](metods.md) — справочник публичных методов и builders.
- [`src/structure.md`](structure.md) — актуальная карта v2.

## 🔗 Ссылки

- [Основная документация MaxBot](../README.md)
- [MAX Bot API](https://dev.max.ru/docs-api)
- [Google Apps Script](https://script.google.com/)
- [Репозиторий MaxBot](https://github.com/Guf-Hub/MaxBot)
