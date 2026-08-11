const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMaxBot } = require("./helpers/gas");

function response(status, text) {
  return {
    getResponseCode: () => status,
    getContentText: () => text,
  };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

const endpointCases = [
  ["getMe", [], "get", "/me"],
  ["setMyCommands", [[{ name: "start", description: "Start" }]], "patch", "/me/commands", undefined, { commands: [{ name: "start", description: "Start" }] }],
  ["deleteMyCommands", [], "patch", "/me/commands", undefined, { commands: [] }],
  ["getChat", [42], "get", "/chats/42"],
  ["updateChat", [42, { title: "New" }], "patch", "/chats/42", undefined, { title: "New" }],
  ["sendChatAction", [42, "typing_on"], "post", "/chats/42/actions", undefined, { action: "typing_on" }],
  ["getPinnedMessage", [42], "get", "/chats/42/pin"],
  ["pinMessage", [42, "m/1", false], "put", "/chats/42/pin", undefined, { message_id: "m/1", notify: false }],
  ["unpinMessage", [42], "delete", "/chats/42/pin"],
  ["getMyChatMember", [42], "get", "/chats/42/members/me"],
  ["leaveChat", [42], "delete", "/chats/42/members/me"],
  ["getChatAdmins", [42], "get", "/chats/42/members/admins"],
  ["setChatAdmins", [42, [{ user_id: 7, permissions: [] }]], "post", "/chats/42/members/admins", undefined, { admins: [{ user_id: 7, permissions: [] }] }],
  ["deleteChatAdmin", [42, 7], "delete", "/chats/42/members/admins/7"],
  ["getChatMembers", [42, { userIds: [7, 8], marker: 0, count: 0 }], "get", "/chats/42/members", "user_ids=7%2C8&marker=0&count=0"],
  ["addChatMembers", [42, [7, 8]], "post", "/chats/42/members", undefined, { user_ids: [7, 8] }],
  ["removeChatMember", [42, 7, false], "delete", "/chats/42/members", "user_id=7&block=false"],
  ["getSubscriptions", [], "get", "/subscriptions"],
  ["subscribe", ["https://example.test/hook", { updateTypes: ["message_created"], secret: "abcde", version: "obsolete" }], "post", "/subscriptions", undefined, { url: "https://example.test/hook", update_types: ["message_created"], secret: "abcde" }],
  ["unsubscribe", ["https://example.test/hook?a=1"], "delete", "/subscriptions", "url=https%3A%2F%2Fexample.test%2Fhook%3Fa%3D1"],
  ["getUpdates", [{ limit: 0, timeout: 0, marker: 0, types: ["message_created", "message_callback"] }], "get", "/updates", "limit=0&timeout=0&marker=0&types=message_created%2Cmessage_callback"],
  ["getUploadUrl", ["image"], "post", "/uploads", "type=image"],
  ["getMessages", [{ messageIds: ["m1", "m2"], from: 0, to: 0, count: 0 }], "get", "/messages", "message_ids=m1%2Cm2&from=0&to=0&count=0"],
  ["editMessage", ["m/1", { text: "edited", notify: false }], "put", "/messages", "message_id=m%2F1", { text: "edited", notify: false }],
  ["deleteMessage", ["m/1"], "delete", "/messages", "message_id=m%2F1"],
  ["getMessage", ["m/1"], "get", "/messages/m%2F1"],
  ["getVideoInfo", ["v/1"], "get", "/videos/v%2F1"],
  ["answerCallback", ["cb/1", { notification: "Done" }], "post", "/answers", "callback_id=cb%2F1", { notification: "Done" }],
];

test("каждый endpoint формирует официальный HTTP-контракт", async (t) => {
  for (const [name, args, method, path, query, body] of endpointCases) {
    await t.test(name, () => {
      const calls = [];
      const MaxBot = loadMaxBot((url, options) => {
        calls.push({ url, options });
        return response(200, '{"ok":true}');
      });

      const result = MaxBot.create("token")[name](...args);
      const expectedOptions = {
        method,
        headers: { Authorization: "token" },
        muteHttpExceptions: true,
      };
      if (body !== undefined) {
        expectedOptions.headers["Content-Type"] = "application/json";
        expectedOptions.payload = JSON.stringify(body);
      }

      assert.deepEqual(result, { ok: true });
      assert.deepEqual(plain(calls), plain([{
        url: "https://platform-api.max.ru" + path + (query ? "?" + query : ""),
        options: expectedOptions,
      }]));
    });
  }
});

test("getMyCommands возвращает команды бота или новый пустой массив", () => {
  const responses = [
    response(200, '{"commands":[{"name":"start"}]}'),
    response(200, '{}'),
    response(200, '{}'),
  ];
  const MaxBot = loadMaxBot(() => responses.shift());
  const client = MaxBot.create("token");

  assert.deepEqual(client.getMyCommands(), [{ name: "start" }]);
  const first = client.getMyCommands();
  const second = client.getMyCommands();
  assert.deepEqual(plain(first), []);
  assert.deepEqual(plain(second), []);
  assert.notEqual(first, second);
});

test("sendMessage принимает один объект, один адресат и нормализует keyboard", () => {
  const calls = [];
  const MaxBot = loadMaxBot((url, options) => {
    calls.push({ url, options });
    return response(200, '{"ok":true}');
  });
  const bot = MaxBot.create("token");
  const keyboard = MaxBot.inlineKeyboard([[MaxBot.button.callback("OK", "ok")]]);

  bot.sendMessage({
    chatId: 0,
    text: "hello",
    options: { keyboard, disableLinkPreview: false, notify: false, ignored: undefined },
  });
  bot.sendMessage({ userId: 7, text: "private", options: { link: null } });

  assert.deepEqual(plain(calls), [
    {
      url: "https://platform-api.max.ru/messages?chat_id=0&disable_link_preview=false",
      options: {
        method: "post",
        headers: { Authorization: "token", "Content-Type": "application/json" },
        muteHttpExceptions: true,
        payload: JSON.stringify({ text: "hello", attachments: [keyboard], notify: false }),
      },
    },
    {
      url: "https://platform-api.max.ru/messages?user_id=7",
      options: {
        method: "post",
        headers: { Authorization: "token", "Content-Type": "application/json" },
        muteHttpExceptions: true,
        payload: JSON.stringify({ text: "private", link: null }),
      },
    },
  ]);
  assert.throws(() => bot.sendMessage({ text: "missing" }), /exactly one/i);
  assert.throws(() => bot.sendMessage({ chatId: 1, userId: 2, text: "both" }), /exactly one/i);
});

test("create options применяет parseMode как format сообщений по умолчанию", () => {
  const calls = [];
  const MaxBot = loadMaxBot((url, options) => {
    calls.push({ url, options });
    return response(200, '{"ok":true}');
  });

  MaxBot.create("token", { parseMode: "markdown" })
    .sendMessage({ chatId: 1, text: "hello" });

  assert.deepEqual(JSON.parse(calls[0].options.payload), {
    text: "hello",
    format: "markdown",
  });
});

test("options.format сообщения переопределяет parseMode экземпляра", () => {
  const calls = [];
  const MaxBot = loadMaxBot((url, options) => {
    calls.push({ url, options });
    return response(200, '{"ok":true}');
  });

  MaxBot.create("token", { parseMode: "markdown" }).sendMessage({
    chatId: 1,
    text: "hello",
    options: { format: "html" },
  });

  assert.deepEqual(JSON.parse(calls[0].options.payload), {
    text: "hello",
    format: "html",
  });
});

test("create и наследуемый MaxBot.Bot возвращают независимые клиенты с точным surface", () => {
  const MaxBot = loadMaxBot(() => response(200, "{}"));

  assert.throws(() => MaxBot.create(), /token/i);
  assert.throws(() => MaxBot.create("   "), /token/i);
  assert.throws(() => MaxBot.create("token", { parseMode: "text" }), /parse|markdown|html/i);

  const first = MaxBot.create("first");
  const second = MaxBot.create("second");
  class CustomBot extends MaxBot.Bot {
    customMethod() { return "custom"; }
  }
  const custom = new CustomBot("custom-token");

  assert.notEqual(first, second);
  assert.equal(first instanceof MaxBot.Bot, true);
  assert.equal(custom.customMethod(), "custom");
  assert.deepEqual(
    Object.getOwnPropertyNames(Object.getPrototypeOf(first)).sort(),
    ["action", "addChatMembers", "answerCallback", "audio", "command", "constructor", "deleteChatAdmin", "deleteMessage", "deleteMyCommands", "editMessage", "file", "getChat", "getChatAdmins", "getChatMembers", "getMe", "getMessage", "getMessages", "getMyChatMember", "getMyCommands", "getPinnedMessage", "getSubscriptions", "getUpdates", "getUploadUrl", "getVideoInfo", "handleUpdate", "handleWebhook", "hears", "keyboard", "leaveChat", "on", "photo", "pinMessage", "removeChatMember", "sendChatAction", "sendMessage", "setChatAdmins", "setMyCommands", "subscribe", "unpinMessage", "unsubscribe", "updateChat", "uploadMedia", "video"].sort()
  );
});
