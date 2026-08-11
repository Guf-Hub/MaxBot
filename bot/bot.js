var MAXBOT_BASE_URL_ = "https://platform-api.max.ru";
var MAXBOT_API2_BASE_URL_ = "https://platform-api2.max.ru";

function maxBotReadResponse_(response, method, path) {
  var status = response.getResponseCode();
  var text = response.getContentText();

  if (status < 200 || status >= 300) {
    throw new MaxError(status, text, method, path);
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
  if (client.baseUrl_ === MAXBOT_API2_BASE_URL_) options.validateHttpsCertificates = false;

  if (body !== null && body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.payload = JSON.stringify(body);
  }

  return maxBotReadResponse_(UrlFetchApp.fetch(
    client.baseUrl_ + path + (queryString ? "?" + queryString : ""),
    options
  ), method, path);
}

function maxBotPath_(value) {
  return encodeURIComponent(value);
}

function maxBotMessageBody_(text, options) {
  var body = { text: text };
  if (!options) return body;

  if (options.keyboard !== undefined) {
    body.attachments = (options.attachments ? maxBotCopyDefined_(options.attachments) : [])
      .concat([maxBotCopyDefined_(options.keyboard)]);
  }
  Object.keys(options).forEach(function (key) {
    if (key !== "disableLinkPreview" && key !== "keyboard" &&
        !(key === "attachments" && options.keyboard !== undefined) &&
        options[key] !== undefined) {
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

  /** Sends a message to the current chat. @param {string} text @param {Object=} extra @return {*} */
  reply(text, extra) {
    if (this.chatId === null || this.chatId === undefined) {
      throw new Error("Cannot reply without a chat id");
    }
    return maxBotContextClients_.get(this).sendMessage({
      chatId: this.chatId,
      text: text,
      options: extra,
    });
  }

  /** Answers the current callback. @param {Object} answer @return {*} */
  answerCallback(answer) {
    if (!this.callback || this.callback.callback_id === undefined ||
        this.callback.callback_id === null) {
      throw new Error("Cannot answer outside a callback");
    }
    return maxBotContextClients_.get(this).answerCallback(this.callback.callback_id, answer);
  }
}

class MaxBotClient_ {
  constructor(token, options) {
    this.token_ = token;
    var settings = typeof options === "string" ? { apiVersion: options } : options || {};
    if (!maxBotIsPlainObject_(settings)) {
      throw new Error("MAX bot options must be an object");
    }
    var apiVersion = settings.apiVersion;
    if (apiVersion !== undefined && ["v1", "v2"].indexOf(apiVersion) === -1) {
      throw new Error("MAX API version must be v1 or v2");
    }
    if (settings.webhookSecret !== undefined &&
        (typeof settings.webhookSecret !== "string" || settings.webhookSecret === "")) {
      throw new Error("MAX webhook secret must be a non-empty string");
    }
    if (settings.parseMode !== undefined &&
        ["markdown", "html"].indexOf(settings.parseMode) === -1) {
      throw new Error("MAX parseMode must be markdown or html");
    }
    this.baseUrl_ = apiVersion === "v2" ? MAXBOT_API2_BASE_URL_ : MAXBOT_BASE_URL_;
    this.webhookSecret_ = settings.webhookSecret;
    this.parseMode_ = settings.parseMode;
    this.registry_ = [];
  }

  /** Registers an update-type handler. @param {string} updateType @param {Function} handler @return {MaxBotClient_} */
  on(updateType, handler) {
    this.registry_.push({ kind: "on", pattern: updateType, handler: handler });
    return this;
  }

  /** Registers a slash-command handler. @param {string} name @param {Function} handler @return {MaxBotClient_} */
  command(name, handler) {
    this.registry_.push({
      kind: "command",
      pattern: new RegExp("^/" + maxBotEscapeRegExp_(name) + "(?:\\s+(.*))?$", "i"),
      handler: handler,
    });
    return this;
  }

  /** Registers a message-text handler. @param {string|RegExp} stringOrRegExp @param {Function} handler @return {MaxBotClient_} */
  hears(stringOrRegExp, handler) {
    this.registry_.push({ kind: "hears", pattern: stringOrRegExp, handler: handler });
    return this;
  }

  /** Registers a callback-payload handler. @param {string|RegExp} stringOrRegExp @param {Function} handler @return {MaxBotClient_} */
  action(stringOrRegExp, handler) {
    this.registry_.push({ kind: "action", pattern: stringOrRegExp, handler: handler });
    return this;
  }

  /** Dispatches one parsed MAX update. @param {Object} update @return {MaxBotContext_} */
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

  /** Validates and dispatches a Google Apps Script doPost event. @param {Object} e @return {GoogleAppsScript.HTML.HtmlOutput} */
  handleWebhook(e) {
    var actualSecret = e && e.parameter && e.parameter.secret;
    if (!this.webhookSecret_ || actualSecret !== this.webhookSecret_) {
      throw new Error("Invalid webhook secret");
    }
    if (!e.postData || typeof e.postData.contents !== "string" ||
        e.postData.contents === "") {
      throw new Error("Webhook postData.contents is required");
    }

    this.handleUpdate(JSON.parse(e.postData.contents));
    return HtmlService.createHtmlOutput("OK");
  }

  /** Returns the current bot profile. @return {Object} */
  getMe() {
    return maxBotRequest_(this, "get", "/me");
  }

  /** Returns the current bot command list. @return {Array<Object>} */
  getMyCommands() {
    return this.getMe().commands || [];
  }

  /** Replaces the bot command list. @param {Array<Object>} commands @return {Object} */
  setMyCommands(commands) {
    return maxBotRequest_(this, "patch", "/me/commands", null, { commands: commands });
  }

  /** Removes all bot commands. @return {Object} */
  deleteMyCommands() {
    return maxBotRequest_(this, "patch", "/me/commands", null, { commands: [] });
  }

  /** Returns a chat by id. @param {number|string} chatId @return {Object} */
  getChat(chatId) {
    return maxBotRequest_(this, "get", "/chats/" + maxBotPath_(chatId));
  }

  /** Updates a chat. @param {number|string} chatId @param {Object} patch @return {Object} */
  updateChat(chatId, patch) {
    return maxBotRequest_(this, "patch", "/chats/" + maxBotPath_(chatId), null, patch);
  }

  /** Sends a chat action. @param {number|string} chatId @param {string} action @return {Object} */
  sendChatAction(chatId, action) {
    return maxBotRequest_(this, "post", "/chats/" + maxBotPath_(chatId) + "/actions", null, { action: action });
  }

  /** Returns the pinned chat message. @param {number|string} chatId @return {Object} */
  getPinnedMessage(chatId) {
    return maxBotRequest_(this, "get", "/chats/" + maxBotPath_(chatId) + "/pin");
  }

  /** Pins a chat message. @param {number|string} chatId @param {string} messageId @param {boolean=} notify @return {Object} */
  pinMessage(chatId, messageId, notify) {
    return maxBotRequest_(this, "put", "/chats/" + maxBotPath_(chatId) + "/pin", null,
      maxBotCopyDefined_({ message_id: messageId, notify: notify }));
  }

  /** Unpins the current chat message. @param {number|string} chatId @return {Object} */
  unpinMessage(chatId) {
    return maxBotRequest_(this, "delete", "/chats/" + maxBotPath_(chatId) + "/pin");
  }

  /** Returns the bot membership in a chat. @param {number|string} chatId @return {Object} */
  getMyChatMember(chatId) {
    return maxBotRequest_(this, "get", "/chats/" + maxBotPath_(chatId) + "/members/me");
  }

  /** Makes the bot leave a chat. @param {number|string} chatId @return {Object} */
  leaveChat(chatId) {
    return maxBotRequest_(this, "delete", "/chats/" + maxBotPath_(chatId) + "/members/me");
  }

  /** Returns chat administrators. @param {number|string} chatId @return {Array<Object>} */
  getChatAdmins(chatId) {
    return maxBotRequest_(this, "get", "/chats/" + maxBotPath_(chatId) + "/members/admins");
  }

  /** Replaces chat administrators. @param {number|string} chatId @param {Array<Object>} admins @return {Object} */
  setChatAdmins(chatId, admins) {
    return maxBotRequest_(this, "post", "/chats/" + maxBotPath_(chatId) + "/members/admins", null, { admins: admins });
  }

  /** Removes one chat administrator. @param {number|string} chatId @param {number|string} userId @return {Object} */
  deleteChatAdmin(chatId, userId) {
    return maxBotRequest_(this, "delete", "/chats/" + maxBotPath_(chatId) + "/members/admins/" + maxBotPath_(userId));
  }

  /** Returns chat members. @param {number|string} chatId @param {Object=} options @return {Object} */
  getChatMembers(chatId, options) {
    return maxBotRequest_(this, "get", "/chats/" + maxBotPath_(chatId) + "/members",
      maxBotMapOptions_(options, { userIds: "user_ids", marker: "marker", count: "count" }));
  }

  /** Adds users to a chat. @param {number|string} chatId @param {Array<number|string>} userIds @return {Object} */
  addChatMembers(chatId, userIds) {
    return maxBotRequest_(this, "post", "/chats/" + maxBotPath_(chatId) + "/members", null, { user_ids: userIds });
  }

  /** Removes a user from a chat. @param {number|string} chatId @param {number|string} userId @param {boolean=} block @return {Object} */
  removeChatMember(chatId, userId, block) {
    return maxBotRequest_(this, "delete", "/chats/" + maxBotPath_(chatId) + "/members",
      maxBotCopyDefined_({ user_id: userId, block: block }));
  }

  /** Returns webhook subscriptions. @return {Array<Object>} */
  getSubscriptions() {
    return maxBotRequest_(this, "get", "/subscriptions");
  }

  /** Creates a webhook subscription. @param {string} url @param {Object=} options @return {Object} */
  subscribe(url, options) {
    var body = { url: url };
    var mapped = maxBotMapOptions_(options, { updateTypes: "update_types", secret: "secret" });
    Object.keys(mapped).forEach(function (key) {
      body[key] = mapped[key];
    });
    return maxBotRequest_(this, "post", "/subscriptions", null, body);
  }

  /** Removes a webhook subscription. @param {string} url @return {Object} */
  unsubscribe(url) {
    return maxBotRequest_(this, "delete", "/subscriptions", { url: url });
  }

  /** Polls updates for diagnostics. @param {Object=} options @return {Object} */
  getUpdates(options) {
    return maxBotRequest_(this, "get", "/updates",
      maxBotMapOptions_(options, { limit: "limit", timeout: "timeout", marker: "marker", types: "types" }));
  }

  /** Requests a media upload URL. @param {string} type @return {Object} */
  getUploadUrl(type) {
    return maxBotRequest_(this, "post", "/uploads", { type: type });
  }

  /** Uploads a GAS Blob and returns a ready attachment. @param {string} type @param {GoogleAppsScript.Base.Blob} blob @return {Object} */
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
    return attachment[type]({ token: token });
  }

  /** Returns a fresh inline keyboard builder. @return {MaxBotKeyboardBuilder_} */
  get keyboard() {
    return new MaxBotKeyboardBuilder_();
  }

  /** Returns a fresh photo builder. @return {MaxBotMediaBuilder_} */
  get photo() {
    return new MaxBotMediaBuilder_(this, "image");
  }

  /** Returns a fresh video builder. @return {MaxBotMediaBuilder_} */
  get video() {
    return new MaxBotMediaBuilder_(this, "video");
  }

  /** Returns a fresh audio builder. @return {MaxBotMediaBuilder_} */
  get audio() {
    return new MaxBotMediaBuilder_(this, "audio");
  }

  /** Returns a fresh file builder. @return {MaxBotMediaBuilder_} */
  get file() {
    return new MaxBotMediaBuilder_(this, "file");
  }

  /** Returns messages matching the filters. @param {Object=} options @return {Object} */
  getMessages(options) {
    return maxBotRequest_(this, "get", "/messages", maxBotMapOptions_(options, {
      chatId: "chat_id",
      messageIds: "message_ids",
      from: "from",
      to: "to",
      count: "count",
    }));
  }

  /** Sends a message to exactly one chat or user. @param {Object} message @return {Object} */
  sendMessage(message) {
    if (!maxBotIsPlainObject_(message)) {
      throw new Error("Message must be a plain object");
    }
    var hasChatId = message.chatId !== undefined && message.chatId !== null;
    var hasUserId = message.userId !== undefined && message.userId !== null;
    if (hasChatId === hasUserId) {
      throw new Error("Message requires exactly one of chatId or userId");
    }
    var options = message.options || {};
    var query = hasChatId ? { chat_id: message.chatId } : { user_id: message.userId };
    if (options && options.disableLinkPreview !== undefined) {
      query.disable_link_preview = options.disableLinkPreview;
    }
    var body = maxBotMessageBody_(message.text, options);
    if (body.format === undefined && this.parseMode_ !== undefined) {
      body.format = this.parseMode_;
    }
    return maxBotRequest_(this, "post", "/messages", query, body);
  }

  /** Edits a message. @param {string} messageId @param {Object} body @return {Object} */
  editMessage(messageId, body) {
    return maxBotRequest_(this, "put", "/messages", { message_id: messageId }, body);
  }

  /** Deletes a message. @param {string} messageId @return {Object} */
  deleteMessage(messageId) {
    return maxBotRequest_(this, "delete", "/messages", { message_id: messageId });
  }

  /** Returns a message by id. @param {string} messageId @return {Object} */
  getMessage(messageId) {
    return maxBotRequest_(this, "get", "/messages/" + maxBotPath_(messageId));
  }

  /** Returns video metadata by token. @param {string} videoToken @return {Object} */
  getVideoInfo(videoToken) {
    return maxBotRequest_(this, "get", "/videos/" + maxBotPath_(videoToken));
  }

  /** Answers a callback query. @param {string} callbackId @param {Object} answer @return {Object} */
  answerCallback(callbackId, answer) {
    return maxBotRequest_(this, "post", "/answers", { callback_id: callbackId }, answer);
  }
}

var Bot = MaxBotClient_;

/** Creates a MAX bot client. @param {string} token @param {Object|string=} options Client settings or legacy API version. @return {MaxBotClient_} */
function create(token, options) {
  if (typeof token !== "string" || token.trim() === "") {
    throw new Error("MAX bot token must be a non-empty string");
  }
  return new Bot(token, options);
}
