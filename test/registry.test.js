const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMaxBot } = require("./helpers/gas");

function response(status, text) {
  return {
    getResponseCode: () => status,
    getContentText: () => text,
  };
}

function messageUpdate(text, overrides = {}) {
  return {
    update_type: "message_created",
    message: {
      sender: { user_id: 7 },
      recipient: { chat_id: 42 },
      body: { mid: "m-1", text },
    },
    ...overrides,
  };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

test("регистрации цепочны и вызывают все совпадения в глобальном порядке", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));
  const bot = MaxBot.create("token");
  const calls = [];
  const contexts = [];

  const chain = bot
    .on("message_created", (ctx) => { calls.push("on"); contexts.push(ctx); })
    .hears("hello", (ctx) => { calls.push("hears"); contexts.push(ctx); })
    .on("other_update", () => calls.push("other"))
    .on("*", (ctx) => { calls.push("star"); contexts.push(ctx); });

  const returned = bot.handleUpdate(messageUpdate("hello"));

  assert.equal(chain, bot);
  assert.deepEqual(calls, ["on", "hears", "star"]);
  assert.ok(contexts.every((ctx) => ctx === returned));
  assert.equal(returned.match, null);
});

test("command совпадает только в начале message_created без учёта регистра и отдаёт аргументы", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));
  const bot = MaxBot.create("token");
  const matches = [];
  bot.command("start", (ctx) => matches.push(plain(ctx.match)));

  bot.handleUpdate(messageUpdate("/START alpha beta"));
  bot.handleUpdate(messageUpdate("/start"));
  bot.handleUpdate(messageUpdate("prefix /start"));
  bot.handleUpdate(messageUpdate("/starter"));
  bot.handleUpdate({ update_type: "message_edited", message: messageUpdate("/start").message });

  assert.deepEqual(matches, [
    ["/START alpha beta", "alpha beta"],
    ["/start", null],
  ]);
});

test("hears различает точную строку и regexp и сбрасывает global/sticky lastIndex", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));
  const bot = MaxBot.create("token");
  const calls = [];
  const globalPattern = /hello/g;
  const stickyPattern = /hello/y;
  globalPattern.lastIndex = 5;
  stickyPattern.lastIndex = 5;

  bot
    .hears("hello", () => calls.push("string"))
    .hears(globalPattern, (ctx) => calls.push("global:" + ctx.match[0]))
    .hears(stickyPattern, (ctx) => calls.push("sticky:" + ctx.match[0]));

  bot.handleUpdate(messageUpdate("hello"));
  bot.handleUpdate(messageUpdate("hello"));
  bot.handleUpdate(messageUpdate("hello!"));

  assert.deepEqual(calls, [
    "string", "global:hello", "sticky:hello",
    "string", "global:hello", "sticky:hello",
    "global:hello", "sticky:hello",
  ]);
});

test("action проверяет payload только у message_callback по строке или regexp", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));
  const bot = MaxBot.create("token");
  const calls = [];
  const itemPattern = /^item:(\d+)$/g;

  bot
    .action("save", (ctx) => calls.push(["save", ctx.match]))
    .action(itemPattern, (ctx) => calls.push(["item", ctx.match[1]]));

  bot.handleUpdate({ update_type: "message_callback", callback: { callback_id: "c1", payload: "save", user: {} } });
  bot.handleUpdate({ update_type: "message_callback", callback: { callback_id: "c2", payload: "item:17", user: {} } });
  bot.handleUpdate({ update_type: "message_callback", callback: { callback_id: "c3", payload: "item:17", user: {} } });
  bot.handleUpdate({ update_type: "message_created", callback: { callback_id: "c4", payload: "save", user: {} } });

  assert.deepEqual(plain(calls), [["save", null], ["item", "17"], ["item", "17"]]);
});

test("Context имеет точный surface, приоритеты полей и рабочие shortcuts", () => {
  const requests = [];
  const MaxBot = loadMaxBot((url, options) => {
    requests.push({ url, options });
    return response(200, '{"ok":true}');
  });
  const bot = MaxBot.create("token");
  const callbackUser = { user_id: 1 };
  const update = {
    update_type: "message_callback",
    chat_id: 0,
    user: { user_id: 3 },
    callback: { callback_id: "cb/1", payload: "go", user: callbackUser },
    message: {
      sender: { user_id: 2 },
      recipient: { chat_id: 99 },
      body: { mid: "mid/1", text: "ignored" },
    },
  };

  const ctx = bot.handleUpdate(update);

  assert.deepEqual(Object.keys(ctx).sort(), [
    "callback", "chatId", "match", "message", "messageId", "update", "updateType", "user",
  ]);
  assert.deepEqual(
    Object.getOwnPropertyNames(Object.getPrototypeOf(ctx)).sort(),
    ["answerCallback", "constructor", "reply"]
  );
  assert.equal(ctx.update, update);
  assert.equal(ctx.updateType, "message_callback");
  assert.equal(ctx.message, update.message);
  assert.equal(ctx.callback, update.callback);
  assert.equal(ctx.user, callbackUser);
  assert.equal(ctx.chatId, 0);
  assert.equal(ctx.messageId, "mid/1");
  assert.equal(ctx.match, null);
  assert.deepEqual(ctx.reply("hello", { notify: false }), { ok: true });
  assert.deepEqual(ctx.answerCallback({ notification: "done" }), { ok: true });
  assert.deepEqual(plain(requests), [
    {
      url: "https://platform-api2.max.ru/messages?chat_id=0",
      options: {
        method: "post",
        headers: { Authorization: "token", "Content-Type": "application/json" },
        muteHttpExceptions: true,
        validateHttpsCertificates: false,
        payload: '{"text":"hello","notify":false}',
      },
    },
    {
      url: "https://platform-api2.max.ru/answers?callback_id=cb%2F1",
      options: {
        method: "post",
        headers: { Authorization: "token", "Content-Type": "application/json" },
        muteHttpExceptions: true,
        validateHttpsCertificates: false,
        payload: '{"notification":"done"}',
      },
    },
  ]);
});

test("Context вычисляет fallback-поля и запрещает shortcuts без нужного адресата", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));
  const bot = MaxBot.create("token");
  const updateUser = { user_id: 30 };
  const messageCtx = bot.handleUpdate(messageUpdate("hello", {
    message: {
      recipient: { chat_id: 77 },
      body: { mid: "m-77", text: "hello" },
    },
    user: updateUser,
  }));
  const callbackMessageCtx = bot.handleUpdate({
    update_type: "message_callback",
    callback: {
      callback_id: "cb-2",
      payload: "x",
      message: { recipient: { chat_id: 88 } },
    },
  });
  const emptyCtx = bot.handleUpdate({ update_type: "new_update" });

  assert.equal(messageCtx.user, updateUser);
  assert.equal(messageCtx.chatId, 77);
  assert.equal(messageCtx.messageId, "m-77");
  assert.equal(callbackMessageCtx.message, null);
  assert.equal(callbackMessageCtx.chatId, 88);
  assert.equal(callbackMessageCtx.messageId, null);
  assert.throws(() => emptyCtx.reply("no chat"), /chat/i);
  assert.throws(() => emptyCtx.answerCallback({}), /callback/i);
});

test("Context пропускает null chat_id сообщения и использует callback message fallback", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));
  const bot = MaxBot.create("token");
  const ctx = bot.handleUpdate({
    update_type: "message_callback",
    message: {
      recipient: { chat_id: null },
      body: { mid: "m-null" },
    },
    callback: {
      callback_id: "cb-null",
      payload: "fallback",
      message: { recipient: { chat_id: 89 } },
    },
  });

  assert.equal(ctx.chatId, 89);
  assert.deepEqual(ctx.reply("fallback reply"), {});
});

test("handleUpdate принимает только plain object со строковым update_type, включая неизвестный", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));
  const bot = MaxBot.create("token");
  const seen = [];
  bot.on("*", (ctx) => seen.push(ctx.updateType));
  class CustomUpdate {
    constructor() { this.update_type = "custom"; }
  }

  const ctx = bot.handleUpdate({ update_type: "future_update" });

  assert.equal(ctx.updateType, "future_update");
  assert.deepEqual(seen, ["future_update"]);
  const inheritedUpdate = Object.create({});
  inheritedUpdate.update_type = "custom";
  const nullPrototypeAncestorUpdate = Object.create(Object.create(null));
  nullPrototypeAncestorUpdate.update_type = "custom";
  for (const invalid of [
    null,
    [],
    new Date(),
    new CustomUpdate(),
    inheritedUpdate,
    nullPrototypeAncestorUpdate,
    {},
    { update_type: 1 },
  ]) {
    assert.throws(() => bot.handleUpdate(invalid), /update/i);
  }
});

test("первая ошибка handler останавливает dispatch и выходит без обёртки", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));
  const bot = MaxBot.create("token");
  const expected = new Error("handler failed");
  let after = false;
  bot
    .on("message_created", () => { throw expected; })
    .on("*", () => { after = true; });

  assert.throws(() => bot.handleUpdate(messageUpdate("hello")), (error) => error === expected);
  assert.equal(after, false);
});
