class ShopBot extends MaxBot.Bot {
  sendOrder(chatId, orderId) {
    return this.sendMessage({ chatId: chatId, text: "Заказ №" + orderId });
  }
}

var bot = new ShopBot(
  PropertiesService.getScriptProperties().getProperty("MAX_BOT_TOKEN")
);
