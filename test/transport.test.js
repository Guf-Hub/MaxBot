const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMaxBot } = require("./helpers/gas");

function response(status, text) {
  return {
    getResponseCode: () => status,
    getContentText: () => text,
  };
}

test("экспортирует v2 API через глобальный namespace MaxBot", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));

  assert.deepEqual(Object.keys(MaxBot).sort(), [
    "MaxError",
    "attachment",
    "button",
    "create",
    "inlineKeyboard",
  ]);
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
    },
  }]);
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
      error.responseText === '{"code":"rate_limited","message":"Slow down"}' &&
      error.response.code === "rate_limited" &&
      error.message === "429: Slow down"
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
