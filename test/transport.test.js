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

  assert.equal(typeof MaxBot, "object");
  assert.equal(typeof MaxBot.Bot, "function");
  assert.equal(typeof MaxBot.MaxError, "function");
  assert.equal(typeof MaxBot.serializeQuery, "function");
});

test("сериализует query и сохраняет значения 0 и false", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));

  assert.equal(
    MaxBot.serializeQuery({ offset: 0, enabled: false, ignored: null }),
    "offset=0&enabled=false"
  );
});

test("отправляет GET на v2 URL с сырым токеном только в Authorization", () => {
  const calls = [];
  const MaxBot = loadMaxBot((url, options) => {
    calls.push({ url, options: JSON.parse(JSON.stringify(options)) });
    return response(200, '{"ok":true}');
  });

  const result = new MaxBot.Bot("raw token").request("/updates", "GET", null, { offset: 0, active: false });

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(calls, [{
    url: "https://platform-api2.max.ru/updates?offset=0&active=false",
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

  const result = new MaxBot.Bot("token").request("/items", "POST", { enabled: false });

  assert.deepEqual(result, { id: 1 });
  assert.deepEqual(calls[0].options, {
    method: "post",
    headers: { Authorization: "token", "Content-Type": "application/json" },
    payload: '{"enabled":false}',
    muteHttpExceptions: true,
  });
});

test("возвращает null для пустого 2xx-ответа", () => {
  const MaxBot = loadMaxBot(() => response(204, ""));

  assert.equal(new MaxBot.Bot("token").request("/items/1", "DELETE"), null);
});

test("неуспешный HTTP-ответ выбрасывает MaxError с HTTP metadata", () => {
  const MaxBot = loadMaxBot(() => response(429, '{"code":"rate_limited","message":"Slow down"}'));

  assert.throws(
    () => new MaxBot.Bot("token").request("/items"),
    (error) => error instanceof MaxBot.MaxError &&
      error.status === 429 &&
      error.responseText === '{"code":"rate_limited","message":"Slow down"}' &&
      error.response.code === "rate_limited" &&
      error.message === "429: Slow down"
  );
});

test("пробрасывает ошибку невалидного JSON успешного ответа", () => {
  const MaxBot = loadMaxBot(() => response(200, "not json"));

  assert.throws(() => new MaxBot.Bot("token").request("/items"), SyntaxError);
});

test("пробрасывает сетевую ошибку", () => {
  const networkError = new Error("network unavailable");
  const MaxBot = loadMaxBot(() => { throw networkError; });

  assert.throws(() => new MaxBot.Bot("token").request("/items"), (error) => error === networkError);
});
