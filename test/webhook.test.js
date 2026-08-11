const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMaxBotContext } = require("./helpers/gas");

function response(status, text) {
  return {
    getResponseCode: () => status,
    getContentText: () => text,
  };
}

function runtime() {
  const context = loadMaxBotContext(() => response(200, "{}"));
  const properties = context.PropertiesService.getScriptProperties();
  return { context, properties, bot: context.create("token") };
}

test("handleWebhook сверяет query secret с фиксированным Script Property до JSON parse", () => {
  const { properties, bot } = runtime();

  assert.throws(
    () => bot.handleWebhook({ parameter: { secret: "anything" }, postData: { contents: "not json" } }),
    (error) => !(error instanceof SyntaxError) && /secret/i.test(error.message)
  );

  properties.setProperty("MAX_WEBHOOK_SECRET", "expected-secret");
  assert.throws(
    () => bot.handleWebhook({ parameter: { secret: "wrong-secret" }, postData: { contents: "not json" } }),
    (error) => !(error instanceof SyntaxError) && /secret/i.test(error.message)
  );
});

test("handleWebhook требует postData.contents после успешной проверки секрета", () => {
  const { properties, bot } = runtime();
  properties.setProperty("MAX_WEBHOOK_SECRET", "expected-secret");

  for (const event of [
    { parameter: { secret: "expected-secret" } },
    { parameter: { secret: "expected-secret" }, postData: {} },
    { parameter: { secret: "expected-secret" }, postData: { contents: "" } },
  ]) {
    assert.throws(() => bot.handleWebhook(event), /postData|contents|body/i);
  }
});

test("handleWebhook парсит update, синхронно dispatch-ит и возвращает HtmlOutput OK", () => {
  const { properties, bot } = runtime();
  properties.setProperty("MAX_WEBHOOK_SECRET", "expected-secret");
  let seen = null;
  bot.on("message_created", (ctx) => { seen = ctx.update; });
  const update = { update_type: "message_created", message: { body: { text: "hello", mid: "m1" } } };

  const output = bot.handleWebhook({
    parameter: { secret: "expected-secret" },
    headers: { "X-Max-Bot-Api-Secret": "ignored-header" },
    postData: { contents: JSON.stringify(update) },
  });

  assert.deepEqual(JSON.parse(JSON.stringify(seen)), update);
  assert.equal(output.getContent(), "OK");
});

test("handleWebhook не ловит ошибки JSON, validation и handlers", () => {
  const { properties, bot } = runtime();
  properties.setProperty("MAX_WEBHOOK_SECRET", "expected-secret");

  assert.throws(
    () => bot.handleWebhook({ parameter: { secret: "expected-secret" }, postData: { contents: "not json" } }),
    SyntaxError
  );
  assert.throws(
    () => bot.handleWebhook({ parameter: { secret: "expected-secret" }, postData: { contents: "{}" } }),
    /update/i
  );

  const expected = new Error("handler failed");
  bot.on("*", () => { throw expected; });
  assert.throws(
    () => bot.handleWebhook({
      parameter: { secret: "expected-secret" },
      postData: { contents: '{"update_type":"future_update"}' },
    }),
    (error) => error === expected
  );
});
