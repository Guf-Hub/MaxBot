var MaxBot = MaxBot || {};

var MAXBOT_BASE_URL_ = "https://platform-api2.max.ru";

function maxBotReadResponse_(response) {
  var status = response.getResponseCode();
  var text = response.getContentText();

  if (status < 200 || status >= 300) {
    throw new MaxBot.MaxError(status, text);
  }

  return text ? JSON.parse(text) : null;
}

function maxBotRequest_(client, method, path, query, body) {
  var queryString = maxBotSerializeQuery_(query);
  var options = {
    method: method.toLowerCase(),
    headers: { Authorization: client.token_ },
    muteHttpExceptions: true,
  };

  if (body !== null && body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.payload = JSON.stringify(body);
  }

  return maxBotReadResponse_(UrlFetchApp.fetch(
    MAXBOT_BASE_URL_ + path + (queryString ? "?" + queryString : ""),
    options
  ));
}

function maxBotPath_(value) {
  return encodeURIComponent(value);
}

function maxBotMessageBody_(text, options) {
  var body = { text: text };
  if (!options) return body;

  Object.keys(options).forEach(function (key) {
    if (key !== "disableLinkPreview" && options[key] !== undefined) {
      body[key] = maxBotCopyDefined_(options[key]);
    }
  });
  return body;
}

class MaxBotClient_ {
  constructor(token) {
    this.token_ = token;
  }

  getMe() {
    return maxBotRequest_(this, "get", "/me");
  }

  getMyCommands() {
    return this.getMe().commands || [];
  }

  setMyCommands(commands) {
    return maxBotRequest_(this, "patch", "/me/commands", null, { commands: commands });
  }

  deleteMyCommands() {
    return maxBotRequest_(this, "patch", "/me/commands", null, { commands: [] });
  }

  getChat(chatId) {
    return maxBotRequest_(this, "get", "/chats/" + maxBotPath_(chatId));
  }

  updateChat(chatId, patch) {
    return maxBotRequest_(this, "patch", "/chats/" + maxBotPath_(chatId), null, patch);
  }

  sendChatAction(chatId, action) {
    return maxBotRequest_(this, "post", "/chats/" + maxBotPath_(chatId) + "/actions", null, { action: action });
  }

  getPinnedMessage(chatId) {
    return maxBotRequest_(this, "get", "/chats/" + maxBotPath_(chatId) + "/pin");
  }

  pinMessage(chatId, messageId, notify) {
    return maxBotRequest_(this, "put", "/chats/" + maxBotPath_(chatId) + "/pin", null,
      maxBotCopyDefined_({ message_id: messageId, notify: notify }));
  }

  unpinMessage(chatId) {
    return maxBotRequest_(this, "delete", "/chats/" + maxBotPath_(chatId) + "/pin");
  }

  getMyChatMember(chatId) {
    return maxBotRequest_(this, "get", "/chats/" + maxBotPath_(chatId) + "/members/me");
  }

  leaveChat(chatId) {
    return maxBotRequest_(this, "delete", "/chats/" + maxBotPath_(chatId) + "/members/me");
  }

  getChatAdmins(chatId) {
    return maxBotRequest_(this, "get", "/chats/" + maxBotPath_(chatId) + "/members/admins");
  }

  setChatAdmins(chatId, admins) {
    return maxBotRequest_(this, "post", "/chats/" + maxBotPath_(chatId) + "/members/admins", null, { admins: admins });
  }

  deleteChatAdmin(chatId, userId) {
    return maxBotRequest_(this, "delete", "/chats/" + maxBotPath_(chatId) + "/members/admins/" + maxBotPath_(userId));
  }

  getChatMembers(chatId, options) {
    return maxBotRequest_(this, "get", "/chats/" + maxBotPath_(chatId) + "/members",
      maxBotMapOptions_(options, { userIds: "user_ids", marker: "marker", count: "count" }));
  }

  addChatMembers(chatId, userIds) {
    return maxBotRequest_(this, "post", "/chats/" + maxBotPath_(chatId) + "/members", null, { user_ids: userIds });
  }

  removeChatMember(chatId, userId, block) {
    return maxBotRequest_(this, "delete", "/chats/" + maxBotPath_(chatId) + "/members",
      maxBotCopyDefined_({ user_id: userId, block: block }));
  }

  getSubscriptions() {
    return maxBotRequest_(this, "get", "/subscriptions");
  }

  subscribe(url, options) {
    var body = { url: url };
    var mapped = maxBotMapOptions_(options, { updateTypes: "update_types", secret: "secret" });
    Object.keys(mapped).forEach(function (key) {
      body[key] = mapped[key];
    });
    return maxBotRequest_(this, "post", "/subscriptions", null, body);
  }

  unsubscribe(url) {
    return maxBotRequest_(this, "delete", "/subscriptions", { url: url });
  }

  getUpdates(options) {
    return maxBotRequest_(this, "get", "/updates",
      maxBotMapOptions_(options, { limit: "limit", timeout: "timeout", marker: "marker", types: "types" }));
  }

  getUploadUrl(type) {
    return maxBotRequest_(this, "post", "/uploads", { type: type });
  }

  uploadMedia(type, blob) {
    if (["image", "video", "audio", "file"].indexOf(type) === -1) {
      throw new Error("Unsupported media type: " + type);
    }

    var upload = this.getUploadUrl(type);
    var uploaded = maxBotReadResponse_(UrlFetchApp.fetch(upload.url, {
      method: "post",
      payload: { data: blob },
      muteHttpExceptions: true,
    }));
    var token = type === "video" || type === "audio" ? upload.token : uploaded.token;
    return MaxBot.attachment[type]({ token: token });
  }

  getMessages(options) {
    return maxBotRequest_(this, "get", "/messages", maxBotMapOptions_(options, {
      chatId: "chat_id",
      messageIds: "message_ids",
      from: "from",
      to: "to",
      count: "count",
    }));
  }

  sendMessageToChat(chatId, text, options) {
    var query = { chat_id: chatId };
    if (options && options.disableLinkPreview !== undefined) {
      query.disable_link_preview = options.disableLinkPreview;
    }
    return maxBotRequest_(this, "post", "/messages", query, maxBotMessageBody_(text, options));
  }

  sendMessageToUser(userId, text, options) {
    var query = { user_id: userId };
    if (options && options.disableLinkPreview !== undefined) {
      query.disable_link_preview = options.disableLinkPreview;
    }
    return maxBotRequest_(this, "post", "/messages", query, maxBotMessageBody_(text, options));
  }

  editMessage(messageId, body) {
    return maxBotRequest_(this, "put", "/messages", { message_id: messageId }, body);
  }

  deleteMessage(messageId) {
    return maxBotRequest_(this, "delete", "/messages", { message_id: messageId });
  }

  getMessage(messageId) {
    return maxBotRequest_(this, "get", "/messages/" + maxBotPath_(messageId));
  }

  getVideoInfo(videoToken) {
    return maxBotRequest_(this, "get", "/videos/" + maxBotPath_(videoToken));
  }

  answerCallback(callbackId, answer) {
    return maxBotRequest_(this, "post", "/answers", { callback_id: callbackId }, answer);
  }
}

MaxBot.create = function (token) {
  if (typeof token !== "string" || token.trim() === "") {
    throw new Error("MAX bot token must be a non-empty string");
  }
  return new MaxBotClient_(token);
};
