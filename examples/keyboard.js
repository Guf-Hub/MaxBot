var bot = MaxBot.create(
  PropertiesService.getScriptProperties().getProperty("MAX_BOT_TOKEN")
);

bot.command("start", function (ctx) {
  ctx.reply("Выберите действие", {
    keyboard: bot.keyboard
      .callback("Кнопка 1", "btn1")
      .callback("Кнопка 2", "btn2")
      .row()
      .link("MAX", "https://max.ru")
      .build(),
  });
});

bot.action(/^btn(1|2)$/, function (ctx) {
  ctx.answerCallback({ notification: "Нажата кнопка " + ctx.match[1] });
});
