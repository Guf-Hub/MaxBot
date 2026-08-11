var bot = MaxBot.create(
  PropertiesService.getScriptProperties().getProperty("MAX_BOT_TOKEN")
);

function sendImage(chatId, imageBlob) {
  var image = bot.uploadMedia("image", imageBlob);
  return bot.sendMessageToChat(chatId, "Изображение", {
    attachments: [image],
  });
}

function sendFile(chatId, fileBlob) {
  var file = bot.uploadMedia("file", fileBlob);
  return bot.sendMessageToChat(chatId, "Файл", {
    attachments: [file],
  });
}
