var bot = MaxBot.create(
  PropertiesService.getScriptProperties().getProperty("MAX_BOT_TOKEN")
);

bot.command("start", function (ctx) {
  var keyboard = MaxBot.inlineKeyboard([[
    MaxBot.button.callback("Показать приветствие", "hello"),
    MaxBot.button.link("MAX", "https://max.ru"),
  ]]);

  ctx.reply("Выберите действие", { attachments: [keyboard] });
});

bot.action("hello", function (ctx) {
  ctx.answerCallback({ notification: "Готово" });
  ctx.reply("Здравствуйте!");
});
