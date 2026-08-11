var properties = PropertiesService.getScriptProperties();
var bot = MaxBot.create(properties.getProperty("MAX_BOT_TOKEN"), {
  apiVersion: "v1",
  webhookSecret: properties.getProperty("MAX_WEBHOOK_SECRET"),
  parseMode: "markdown",
});

bot.command("start", function (ctx) {
  ctx.reply("Здравствуйте!", {
    keyboard: bot.keyboard
      .callback("Помощь", "help")
      .link("Открыть MAX", "https://max.ru")
      .build(),
  });
});

bot.hears(/привет/i, function (ctx) {
  ctx.reply("Привет!");
});

bot.action("help", function (ctx) {
  ctx.answerCallback({ notification: "Команды: /start" });
});

function doPost(e) { return bot.handleWebhook(e); }

function setupBot() {
  bot.setMyCommands([{ name: "start", description: "Запустить бота" }]);

  var url = "https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec?secret=" +
    encodeURIComponent(properties.getProperty("MAX_WEBHOOK_SECRET"));

  return bot.subscribe(url, {
    updateTypes: ["message_created", "message_callback"],
  });
}

function removeCommands() { return bot.deleteMyCommands(); }
function removeWebhook() { return bot.unsubscribe(getWebhookUrl_()); }

function getWebhookUrl_() {
  return "https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec?secret=" +
    encodeURIComponent(properties.getProperty("MAX_WEBHOOK_SECRET"));
}
