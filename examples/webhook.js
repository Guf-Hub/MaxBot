var bot = MaxBot.create(
  PropertiesService.getScriptProperties().getProperty("MAX_BOT_TOKEN")
);

bot.on("message_created", function (ctx) {
  ctx.reply("Сообщение получено");
});

function doPost(e) { return bot.handleWebhook(e); }

function subscribeWebhook() {
  var properties = PropertiesService.getScriptProperties();
  var secret = properties.getProperty("MAX_WEBHOOK_SECRET");
  var webAppUrl = "https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec";

  return bot.subscribe(webAppUrl + "/" + secret, {
    updateTypes: ["message_created", "message_callback"],
  });
}
