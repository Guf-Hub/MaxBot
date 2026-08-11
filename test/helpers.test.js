const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMaxBot } = require("./helpers/gas");

function response() {
  return { getResponseCode: () => 200, getContentText: () => "{}" };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

test("button helpers возвращают точные свежие JSON-объекты", () => {
  const MaxBot = loadMaxBot(() => response());
  const cases = [
    ["callback", ["Call", null], { type: "callback", text: "Call", payload: null }],
    ["link", ["Link", ""], { type: "link", text: "Link", url: "" }],
    ["requestContact", ["Contact"], { type: "request_contact", text: "Contact" }],
    ["requestGeoLocation", ["Geo", false], { type: "request_geo_location", text: "Geo", quick: false }],
    ["openApp", ["App", "https://app.test", 0], { type: "open_app", text: "App", web_app: "https://app.test", contact_id: 0 }],
    ["message", ["Message"], { type: "message", text: "Message" }],
    ["clipboard", ["Copy", false], { type: "clipboard", text: "Copy", payload: false }],
  ];

  assert.deepEqual(Object.keys(MaxBot.button).sort(), cases.map(([name]) => name).sort());
  for (const [name, args, expected] of cases) {
    const first = MaxBot.button[name](...args);
    const second = MaxBot.button[name](...args);
    assert.deepEqual(plain(first), expected, name);
    assert.notEqual(first, second, name);
  }

  assert.deepEqual(plain(MaxBot.button.requestGeoLocation("Geo")), { type: "request_geo_location", text: "Geo" });
  assert.deepEqual(plain(MaxBot.button.openApp("App", undefined, null)), { type: "open_app", text: "App", contact_id: null });
});

test("attachment helpers возвращают точные свежие JSON-объекты", () => {
  const MaxBot = loadMaxBot(() => response());
  const payload = { token: "t", nested: { keep: false, omit: undefined } };
  const cases = [
    ["image", [payload], { type: "image", payload: { token: "t", nested: { keep: false } } }],
    ["video", [payload], { type: "video", payload: { token: "t", nested: { keep: false } } }],
    ["audio", [payload], { type: "audio", payload: { token: "t", nested: { keep: false } } }],
    ["file", [payload], { type: "file", payload: { token: "t", nested: { keep: false } } }],
    ["sticker", [0], { type: "sticker", payload: { code: 0 } }],
    ["contact", [null], { type: "contact", payload: null }],
    ["location", [0, false], { type: "location", latitude: 0, longitude: false }],
    ["share", [{ url: "", token: undefined }], { type: "share", payload: { url: "" } }],
  ];

  assert.deepEqual(Object.keys(MaxBot.attachment).sort(), cases.map(([name]) => name).sort());
  for (const [name, args, expected] of cases) {
    const first = MaxBot.attachment[name](...args);
    const second = MaxBot.attachment[name](...args);
    assert.deepEqual(plain(first), expected, name);
    assert.notEqual(first, second, name);
  }

  const image = MaxBot.attachment.image(payload);
  image.payload.nested.keep = true;
  assert.equal(payload.nested.keep, false);
});

test("inlineKeyboard копирует rows и не изменяет вход", () => {
  const MaxBot = loadMaxBot(() => response());
  const rows = [[{ type: "callback", text: "A", payload: { id: 0, omit: undefined } }]];

  const keyboard = MaxBot.inlineKeyboard(rows);

  assert.deepEqual(plain(keyboard), {
    type: "inline_keyboard",
    payload: { buttons: [[{ type: "callback", text: "A", payload: { id: 0 } }]] },
  });
  assert.notEqual(keyboard.payload.buttons, rows);
  keyboard.payload.buttons[0][0].payload.id = 1;
  assert.equal(rows[0][0].payload.id, 0);
});

test("VM loader загружает v2 helpers до client runtime", () => {
  const MaxBot = loadMaxBot(() => response());

  assert.equal(typeof MaxBot.inlineKeyboard, "function");
  assert.equal(typeof MaxBot.button.callback, "function");
  assert.equal(typeof MaxBot.attachment.image, "function");
  assert.equal(typeof MaxBot.create, "function");
});
