# 🧱 Структура проекта MaxBot

Этот документ объясняет, как устроен проект. Установка и готовые сценарии находятся в [README](../README.md), а сигнатуры публичного API — в [справочнике методов](metods.md).

## 📁 Дерево проекта

```text
MaxBot/
├── README.md                 # Установка и готовые примеры
├── package.json              # Локальный запуск тестов
├── bot/                      # Код, публикуемый как GAS-библиотека
│   ├── appsscript.json       # Manifest Google Apps Script
│   ├── bot.js                # Клиент, transport, handlers и webhook
│   ├── errors.js             # MaxError
│   ├── helpers.js            # Кнопки, attachments и builders
│   └── utils.js              # Query и копирование данных
├── examples/                 # Отдельные пользовательские сценарии
│   ├── webhook.js
│   ├── keyboard.js
│   ├── media.js
│   └── inheritance.js
├── src/
│   ├── LICENSE
│   ├── logo.jpg
│   ├── metods.md             # Полный справочник API
│   └── structure.md          # Этот документ
└── test/                     # Контрактные Node.js-тесты
    ├── client.test.js
    ├── helpers.test.js
    ├── registry.test.js
    ├── transport.test.js
    ├── upload.test.js
    ├── webhook.test.js
    └── helpers/gas.js
```

Локальный `.clasp.json` указывает `rootDir: "bot"`, поэтому в Apps Script отправляются только runtime-файлы из `bot/`. Документация, примеры и Node.js-тесты в GAS-проект не попадают.

## 🔧 Ответственность runtime-файлов

### [`bot/appsscript.json`](../bot/appsscript.json)

Manifest включает V8, часовой пояс `Europe/Moscow`, журналирование исключений и scope для внешних HTTP-запросов.

### [`bot/bot.js`](../bot/bot.js)

Основной runtime:

- создаёт независимые экземпляры клиента;
- отправляет синхронные запросы через `UrlFetchApp`;
- хранит registry обработчиков;
- проверяет и разбирает webhook;
- предоставляет методы MAX Bot API и context handlers;
- выдаёт свежие keyboard/media builders через getters.

### [`bot/errors.js`](../bot/errors.js)

Нормализует неуспешные HTTP-ответы в публичный `MaxError`, сохраняя статус, код, описание, тело ответа, HTTP-метод и API path.

### [`bot/helpers.js`](../bot/helpers.js)

Содержит фабрики кнопок и attachments, а также внутренние fluent builders клавиатур и media. Публичный доступ к ним идёт через globals `MaxBot.button`, `MaxBot.attachment`, `MaxBot.inlineKeyboard` и getters экземпляра.

### [`bot/utils.js`](../bot/utils.js)

Сериализует query-параметры, копирует определённые поля объектов и переводит публичные camelCase options в имена MAX API.

## 📦 Граница публичной библиотеки

После подключения с identifier `MaxBot` потребителю доступны только:

| Global | Ответственность |
|---|---|
| `MaxBot.create` | создание клиента |
| `MaxBot.Bot` | наследуемый класс клиента |
| `MaxBot.MaxError` | ошибка HTTP-ответа MAX |
| `MaxBot.inlineKeyboard` | ручная сборка inline-клавиатуры |
| `MaxBot.button` | фабрики кнопок |
| `MaxBot.attachment` | фабрики attachments |

Внутренние symbols заканчиваются на `_`, поэтому Apps Script не выставляет их пользователю библиотеки.

## 🌐 Поток webhook

```text
MAX
  → POST Web App URL?secret=...
  → пользовательский doPost(e)
  → bot.handleWebhook(e)
  → проверка e.parameter.secret
  → JSON.parse(e.postData.contents)
  → bot.handleUpdate(update)
  → Context + registry handlers
  → ctx.reply() / ctx.answerCallback() / методы bot
  → UrlFetchApp → MAX API
```

Dispatch синхронный. Все совпавшие handlers выполняются в порядке регистрации; первая ошибка останавливает цепочку и выходит в `doPost` без маскировки.

## 🔐 Граница Script Properties

Script Properties проекта бота и подключённой GAS-библиотеки — разные хранилища. Поэтому потребительский проект сам читает `MAX_BOT_TOKEN` и `MAX_WEBHOOK_SECRET`, затем передаёт значения в `MaxBot.create(token, options)`.

Библиотека не пытается получить свойства чужого проекта. `webhookSecret` хранится в экземпляре клиента и сравнивается с query-параметром входящего Web App URL.

## 🧠 Состояние экземпляра

Каждый клиент хранит только собственные:

- token и options (`apiVersion`, `webhookSecret`, `parseMode`);
- registry обработчиков;
- настройки transport.

Builders не являются singleton: каждый getter создаёт новый объект, поэтому цепочки разных сообщений не разделяют состояние.

Для доменных методов можно наследовать `MaxBot.Bot`; отдельные mixin или wrapper API библиотеке не нужны. Рабочий сценарий находится в [`examples/inheritance.js`](../examples/inheritance.js).

## 🧪 Проверка

`test/helpers/gas.js` загружает runtime в VM с минимальным окружением GAS. Остальные тесты фиксируют transport, публичный surface, handlers, webhook, builders, upload и ошибки.

```bash
npm test
```

## 🔗 Куда дальше

- [README: подключение и готовые сценарии](../README.md)
- [Полный справочник методов](metods.md)
- [Примеры](../examples)
- [MAX Bot API](https://dev.max.ru/docs-api)
