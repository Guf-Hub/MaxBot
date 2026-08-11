const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createGasContext(fetch) {
  const properties = new Map();
  const context = {
    console,
    JSON,
    Map,
    Error,
    encodeURIComponent,
    UrlFetchApp: { fetch },
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty: (key) => properties.get(key) || null,
          setProperty: (key, value) => properties.set(key, value),
        };
      },
    },
    HtmlService: {
      createHtmlOutput: (content) => ({ getContent: () => content }),
    },
  };
  context.globalThis = context;
  return vm.createContext(context);
}

function loadMaxBotContext(fetch) {
  const context = createGasContext(fetch);
  ["errors.js", "utils.js", "helpers.js", "bot.js"].forEach((file) => {
    const source = fs.readFileSync(path.join(__dirname, "../../bot", file), "utf8");
    vm.runInContext(source, context, { filename: file });
  });
  return context;
}

function loadMaxBot(fetch) {
  return loadMaxBotLibrary(fetch);
}

function loadMaxBotLibrary(fetch) {
  const context = createGasContext(fetch);
  const builtIns = new Set(Object.keys(context));
  ["errors.js", "utils.js", "helpers.js", "bot.js"].forEach((file) => {
    const source = fs.readFileSync(path.join(__dirname, "../../bot", file), "utf8");
    vm.runInContext(source, context, { filename: file });
  });

  return Object.fromEntries(Object.keys(context)
    .filter((key) => !builtIns.has(key) && !key.endsWith("_"))
    .map((key) => [key, context[key]]));
}

module.exports = { createGasContext, loadMaxBot, loadMaxBotContext, loadMaxBotLibrary };
