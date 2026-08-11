const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMaxBot, loadMaxBotLibrary } = require("./helpers/gas");

function response(status, text) {
  return {
    getResponseCode: () => status,
    getContentText: () => text,
  };
}

test("GAS-библиотека экспортирует точный API прямо через назначенный identifier", () => {
  const library = loadMaxBotLibrary(() => response(200, "{}"));

  assert.deepEqual(Object.keys(library).sort(), [
    "Bot",
    "MaxError",
    "attachment",
    "button",
    "create",
    "inlineKeyboard",
  ]);
  assert.equal(typeof library.create, "function");
  assert.equal(typeof library.create("token").sendMessage, "function");
});

test("отправляет GET на v2 URL с сырым токеном только в Authorization", () => {
  const calls = [];
  const MaxBot = loadMaxBot((url, options) => {
    calls.push({ url, options: JSON.parse(JSON.stringify(options)) });
    return response(200, '{"ok":true}');
  });

  const result = MaxBot.create("raw token").getUpdates({ marker: 0, timeout: 0 });

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(calls, [{
    url: "https://platform-api2.max.ru/updates?marker=0&timeout=0",
    options: {
      method: "get",
      headers: { Authorization: "raw token" },
      muteHttpExceptions: true,
      validateHttpsCertificates: false,
    },
  }]);
});

test("старый официальный baseUrl использует обычную проверку HTTPS-сертификата", () => {
  const calls = [];
  const MaxBot = loadMaxBot((url, options) => {
    calls.push({ url, options: JSON.parse(JSON.stringify(options)) });
    return response(200, '{"ok":true}');
  });

  MaxBot.create("token", { baseUrl: "https://platform-api.max.ru" }).getMe();

  assert.deepEqual(calls, [{
    url: "https://platform-api.max.ru/me",
    options: {
      method: "get",
      headers: { Authorization: "token" },
      muteHttpExceptions: true,
    },
  }]);
  assert.throws(
    () => MaxBot.create("token", { baseUrl: "https://example.com" }),
    /baseUrl|official/i
  );
});

test("передаёт JSON payload только когда body существует", () => {
  const calls = [];
  const MaxBot = loadMaxBot((url, options) => {
    calls.push({ url, options: JSON.parse(JSON.stringify(options)) });
    return response(201, '{"id":1}');
  });

  const result = MaxBot.create("token").setMyCommands([]);

  assert.deepEqual(result, { id: 1 });
  assert.deepEqual(calls[0].options, {
    method: "patch",
    headers: { Authorization: "token", "Content-Type": "application/json" },
    payload: '{"commands":[]}',
    muteHttpExceptions: true,
    validateHttpsCertificates: false,
  });
});

test("возвращает null для пустого 2xx-ответа", () => {
  const MaxBot = loadMaxBot(() => response(204, ""));

  assert.equal(MaxBot.create("token").deleteMessage("message-1"), null);
});

test("неуспешный HTTP-ответ выбрасывает MaxError с HTTP metadata", () => {
  const MaxBot = loadMaxBot(() => response(429, '{"code":"rate_limited","message":"Slow down"}'));

  assert.throws(
    () => MaxBot.create("token").getMe(),
    (error) => error instanceof MaxBot.MaxError &&
      error.status === 429 &&
      error.code === "rate_limited" &&
      error.description === "Slow down" &&
      error.responseText === '{"code":"rate_limited","message":"Slow down"}' &&
      error.response.code === "rate_limited" &&
      error.method === "get" &&
      error.path === "/me" &&
      error.message === "429: Slow down"
  );
});

test("MaxError нормализует null, scalar и пустой неуспешный ответ", async (t) => {
  const cases = [
    ["null JSON", "null", "HTTP Error 500"],
    ["scalar JSON", '"temporarily unavailable"', "temporarily unavailable"],
    ["empty body", "", "HTTP Error 500"],
  ];

  for (const [name, body, description] of cases) {
    await t.test(name, () => {
      const MaxBot = loadMaxBot(() => response(500, body));

      assert.throws(
        () => MaxBot.create("token").getMe(),
        (error) => error instanceof MaxBot.MaxError &&
          error.status === 500 &&
          error.code === "HTTP_500" &&
          error.description === description &&
          error.response.code === "HTTP_500" &&
          error.response.message === description &&
          error.method === "get" &&
          error.path === "/me" &&
          error.message === "500: " + description
      );
    });
  }
});

test("query сериализует null и остальные определённые falsy-значения", () => {
  const calls = [];
  const MaxBot = loadMaxBot((url) => {
    calls.push(url);
    return response(200, "{}");
  });

  MaxBot.create("token").getUpdates({ marker: null, timeout: 0, limit: false, types: "" });

  assert.equal(
    calls[0],
    "https://platform-api2.max.ru/updates?marker=null&timeout=0&limit=false&types="
  );
});

test("пробрасывает ошибку невалидного JSON успешного ответа", () => {
  const MaxBot = loadMaxBot(() => response(200, "not json"));

  assert.throws(() => MaxBot.create("token").getMe(), SyntaxError);
});

test("пробрасывает сетевую ошибку", () => {
  const networkError = new Error("network unavailable");
  const MaxBot = loadMaxBot(() => { throw networkError; });

  assert.throws(() => MaxBot.create("token").getMe(), (error) => error === networkError);
});
