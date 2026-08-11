const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMaxBot } = require("./helpers/gas");

function response(status, text) {
  return {
    getResponseCode: () => status,
    getContentText: () => text,
  };
}

for (const type of ["image", "file", "video", "audio"]) {
  test("uploadMedia загружает " + type + " через multipart data и выбирает официальный token", () => {
    const calls = [];
    const blob = {
      getBytes() {
        throw new Error("Blob не должен предварительно читаться");
      },
    };
    const firstToken = "first-" + type;
    const uploadedToken = "uploaded-" + type;
    const MaxBot = loadMaxBot((url, options) => {
      calls.push({ url, options });
      if (calls.length === 1) {
        return response(200, JSON.stringify({ url: "https://upload.test/raw?key=1", token: firstToken }));
      }
      return response(200, JSON.stringify({ token: uploadedToken, retval: 1 }));
    });

    const result = MaxBot.create("token").uploadMedia(type, blob);

    assert.deepEqual(JSON.parse(JSON.stringify(result)), {
      type,
      payload: { token: type === "video" || type === "audio" ? firstToken : uploadedToken },
    });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, "https://platform-api2.max.ru/uploads?type=" + type);
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0].options)), {
      method: "post",
      headers: { Authorization: "token" },
      muteHttpExceptions: true,
    });
    assert.equal(calls[1].url, "https://upload.test/raw?key=1");
    assert.equal(calls[1].options.method, "post");
    assert.equal(calls[1].options.muteHttpExceptions, true);
    assert.deepEqual(Object.keys(calls[1].options).sort(), ["method", "muteHttpExceptions", "payload"]);
    assert.deepEqual(Object.keys(calls[1].options.payload), ["data"]);
    assert.equal(calls[1].options.payload.data, blob);
  });
}

test("uploadMedia отклоняет неподдерживаемый type до HTTP-запроса", () => {
  let calls = 0;
  const MaxBot = loadMaxBot(() => {
    calls += 1;
    return response(200, "{}");
  });

  assert.throws(
    () => MaxBot.create("token").uploadMedia("photo", {}),
    (error) => error.message === "Unsupported media type: photo"
  );
  assert.equal(calls, 0);
});

test("uploadMedia пробрасывает MaxError второго шага без retry", () => {
  let calls = 0;
  const MaxBot = loadMaxBot(() => {
    calls += 1;
    if (calls === 1) return response(200, '{"url":"https://upload.test/raw"}');
    return response(413, '{"code":"too_large","message":"Too large"}');
  });

  assert.throws(
    () => MaxBot.create("token").uploadMedia("image", {}),
    (error) => error instanceof MaxBot.MaxError && error.status === 413 && error.response.code === "too_large"
  );
  assert.equal(calls, 2);
});

test("uploadMedia пробрасывает ошибку разбора ответа загрузки", () => {
  let calls = 0;
  const MaxBot = loadMaxBot(() => {
    calls += 1;
    if (calls === 1) return response(200, '{"url":"https://upload.test/raw"}');
    return response(200, "not json");
  });

  assert.throws(() => MaxBot.create("token").uploadMedia("file", {}), SyntaxError);
  assert.equal(calls, 2);
});
