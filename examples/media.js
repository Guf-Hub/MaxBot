var bot = MaxBot.create(
  PropertiesService.getScriptProperties().getProperty("MAX_BOT_TOKEN")
);

function sendImageFromUrl(chatId) {
  return bot.sendMessage({
    chatId: chatId,
    ...bot.photo.url("https://example.com/photo.jpg").caption("Фото").build(),
  });
}

function sendVideoFromUrl(chatId) {
  return bot.sendMessage({
    chatId: chatId,
    ...bot.video.url("https://example.com/video.mp4").caption("Видео").build(),
  });
}

function sendFileBlob(chatId, fileBlob) {
  return bot.sendMessage({
    chatId: chatId,
    ...bot.file.blob(fileBlob).caption("Файл").build(),
  });
}
