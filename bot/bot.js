var MaxBot = MaxBot || {};

var MAXBOT_BASE_URL_ = "https://platform-api2.max.ru";

function maxBotReadResponse_(response, method, path) {
  var status = response.getResponseCode();
  var text = response.getContentText();

  if (status < 200 || status >= 300) {
    throw new MaxBot.MaxError(status, text, method, path);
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
  ), method, path);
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

function maxBotIsPlainObject_(value) {
  if (value === null || Object.prototype.toString.call(value) !== "[object Object]") {
    return false;
  }

  var prototype = Object.getPrototypeOf(value);
  if (prototype === null) return true;
  var constructor = Object.prototype.hasOwnProperty.call(prototype, "constructor") &&
    prototype.constructor;
  return typeof constructor === "function" && constructor.prototype === prototype &&
    Function.prototype.toString.call(constructor) === Function.prototype.toString.call(Object);
}

function maxBotIsRegExp_(value) {
  return Object.prototype.toString.call(value) === "[object RegExp]";
}

function maxBotMatchText_(pattern, text) {
  if (typeof text !== "string") return null;

  if (typeof pattern === "string") {
    return pattern === text ? { match: null } : null;
  }

  if (!maxBotIsRegExp_(pattern)) return null;
  if (pattern.global || pattern.sticky) pattern.lastIndex = 0;
  var match = pattern.exec(text);
  return match ? { match: match } : null;
}

function maxBotEscapeRegExp_(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function maxBotChatId_(update, message, callback) {
  if (update.chat_id !== undefined && update.chat_id !== null) return update.chat_id;
  if (message && message.recipient && message.recipient.chat_id !== undefined &&
      message.recipient.chat_id !== null) {
    return message.recipient.chat_id;
  }
  if (callback && callback.message && callback.message.recipient &&
      callback.message.recipient.chat_id !== undefined &&
      callback.message.recipient.chat_id !== null) {
    return callback.message.recipient.chat_id;
  }
  return null;
}

var maxBotContextClients_ = new WeakMap();

class MaxBotContext_ {
  constructor(client, update) {
    this.update = update;
    this.updateType = update.update_type;
    this.message = update.message || null;
    this.callback = update.callback || null;
    this.user = (this.callback && this.callback.user) ||
      (this.message && this.message.sender) || update.user || null;
    this.chatId = maxBotChatId_(update, this.message, this.callback);
    this.messageId = this.message && this.message.body &&
      this.message.body.mid !== undefined ? this.message.body.mid : null;
    this.match = null;
    maxBotContextClients_.set(this, client);
  }

  reply(text, extra) {
    if (this.chatId === null || this.chatId === undefined) {
      throw new Error("Cannot reply without a chat id");
    }
    return maxBotContextClients_.get(this).sendMessageToChat(this.chatId, text, extra);
  }

  answerCallback(answer) {
    if (!this.callback || this.callback.callback_id === undefined ||
        this.callback.callback_id === null) {
      throw new Error("Cannot answer outside a callback");
    }
    return maxBotContextClients_.get(this).answerCallback(this.callback.callback_id, answer);
  }
}

class MaxBotClient_ {
  constructor(token) {
    this.token_ = token;
    this.registry_ = [];
  }

  on(updateType, handler) {
    this.registry_.push({ kind: "on", pattern: updateType, handler: handler });
    return this;
  }

  command(name, handler) {
    this.registry_.push({
      kind: "command",
      pattern: new RegExp("^/" + maxBotEscapeRegExp_(name) + "(?:\\s+(.*))?$", "i"),
      handler: handler,
    });
    return this;
  }

  hears(stringOrRegExp, handler) {
    this.registry_.push({ kind: "hears", pattern: stringOrRegExp, handler: handler });
    return this;
  }

  action(stringOrRegExp, handler) {
    this.registry_.push({ kind: "action", pattern: stringOrRegExp, handler: handler });
    return this;
  }

  handleUpdate(update) {
    if (!maxBotIsPlainObject_(update) || typeof update.update_type !== "string") {
      throw new Error("Update must be a plain object with a string update_type");
    }

    var context = new MaxBotContext_(this, update);
    this.registry_.forEach(function (registration) {
      var result = null;

      if (registration.kind === "on") {
        if (registration.pattern === "*" || registration.pattern === update.update_type) {
          result = { match: null };
        }
      } else if (registration.kind === "command" && update.update_type === "message_created") {
        result = maxBotMatchText_(registration.pattern,
          context.message && context.message.body && context.message.body.text);
      } else if (registration.kind === "hears" && update.update_type === "message_created") {
        result = maxBotMatchText_(registration.pattern,
          context.message && context.message.body && context.message.body.text);
      } else if (registration.kind === "action" && update.update_type === "message_callback") {
        result = maxBotMatchText_(registration.pattern,
          context.callback && context.callback.payload);
      }

      if (result) {
        context.match = result.match;
        registration.handler(context);
      }
    });
    return context;
  }

  handleWebhook(e) {
    var expectedSecret = PropertiesService.getScriptProperties()
      .getProperty("MAX_WEBHOOK_SECRET");
    if (!expectedSecret || !e || e.pathInfo !== expectedSecret) {
      throw new Error("Invalid webhook secret");
    }
    if (!e.postData || typeof e.postData.contents !== "string" ||
        e.postData.contents === "") {
      throw new Error("Webhook postData.contents is required");
    }

    this.handleUpdate(JSON.parse(e.postData.contents));
    return HtmlService.createHtmlOutput("OK");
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
    }), "post", upload.url);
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
