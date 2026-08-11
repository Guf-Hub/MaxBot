var MaxBot = MaxBot || {};

/** Creates an inline keyboard attachment. @param {Array<Array<Object>>} rows @return {Object} */
MaxBot.inlineKeyboard = function (rows) {
  return maxBotCopyDefined_({
    type: "inline_keyboard",
    payload: { buttons: rows },
  });
};

MaxBot.button = {
  /** Creates a callback button. @param {string} text @param {*} payload @return {Object} */
  callback: function (text, payload) {
    return maxBotCopyDefined_({ type: "callback", text: text, payload: payload });
  },
  /** Creates a URL button. @param {string} text @param {string} url @return {Object} */
  link: function (text, url) {
    return maxBotCopyDefined_({ type: "link", text: text, url: url });
  },
  /** Creates a contact-request button. @param {string} text @return {Object} */
  requestContact: function (text) {
    return maxBotCopyDefined_({ type: "request_contact", text: text });
  },
  /** Creates a location-request button. @param {string} text @param {boolean=} quick @return {Object} */
  requestGeoLocation: function (text, quick) {
    return maxBotCopyDefined_({ type: "request_geo_location", text: text, quick: quick });
  },
  /** Creates a mini-app button. @param {string} text @param {string=} webApp @param {number=} contactId @return {Object} */
  openApp: function (text, webApp, contactId) {
    return maxBotCopyDefined_({
      type: "open_app",
      text: text,
      web_app: webApp,
      contact_id: contactId,
    });
  },
  /** Creates a button that sends its text. @param {string} text @return {Object} */
  message: function (text) {
    return maxBotCopyDefined_({ type: "message", text: text });
  },
  /** Creates a clipboard button. @param {string} text @param {*} payload @return {Object} */
  clipboard: function (text, payload) {
    return maxBotCopyDefined_({ type: "clipboard", text: text, payload: payload });
  },
};

MaxBot.attachment = {
  /** Creates an image attachment. @param {Object} payload @return {Object} */
  image: function (payload) {
    return maxBotCopyDefined_({ type: "image", payload: payload });
  },
  /** Creates a video attachment. @param {Object} payload @return {Object} */
  video: function (payload) {
    return maxBotCopyDefined_({ type: "video", payload: payload });
  },
  /** Creates an audio attachment. @param {Object} payload @return {Object} */
  audio: function (payload) {
    return maxBotCopyDefined_({ type: "audio", payload: payload });
  },
  /** Creates a file attachment. @param {Object} payload @return {Object} */
  file: function (payload) {
    return maxBotCopyDefined_({ type: "file", payload: payload });
  },
  /** Creates a sticker attachment. @param {number|string} code @return {Object} */
  sticker: function (code) {
    return maxBotCopyDefined_({ type: "sticker", payload: { code: code } });
  },
  /** Creates a contact attachment. @param {Object} payload @return {Object} */
  contact: function (payload) {
    return maxBotCopyDefined_({ type: "contact", payload: payload });
  },
  /** Creates a location attachment. @param {number} latitude @param {number} longitude @return {Object} */
  location: function (latitude, longitude) {
    return maxBotCopyDefined_({ type: "location", latitude: latitude, longitude: longitude });
  },
  /** Creates a share attachment. @param {Object} payload @return {Object} */
  share: function (payload) {
    return maxBotCopyDefined_({ type: "share", payload: payload });
  },
};

/** Builds a MAX inline keyboard row by row. */
class MaxBotKeyboardBuilder_ {
  constructor() {
    this.rows_ = [[]];
  }

  /** Adds a callback button to the current row. @param {string} text @param {*} payload @return {MaxBotKeyboardBuilder_} */
  callback(text, payload) {
    return this.add_(MaxBot.button.callback(text, payload));
  }

  /** Adds a link button to the current row. @param {string} text @param {string} url @return {MaxBotKeyboardBuilder_} */
  link(text, url) {
    return this.add_(MaxBot.button.link(text, url));
  }

  /** Adds a contact-request button. @param {string} text @return {MaxBotKeyboardBuilder_} */
  requestContact(text) {
    return this.add_(MaxBot.button.requestContact(text));
  }

  /** Adds a location-request button. @param {string} text @param {boolean=} quick @return {MaxBotKeyboardBuilder_} */
  requestGeoLocation(text, quick) {
    return this.add_(MaxBot.button.requestGeoLocation(text, quick));
  }

  /** Adds a mini-app button. @param {string} text @param {string=} webApp @param {number=} contactId @return {MaxBotKeyboardBuilder_} */
  openApp(text, webApp, contactId) {
    return this.add_(MaxBot.button.openApp(text, webApp, contactId));
  }

  /** Adds a message button. @param {string} text @return {MaxBotKeyboardBuilder_} */
  message(text) {
    return this.add_(MaxBot.button.message(text));
  }

  /** Adds a clipboard button. @param {string} text @param {*} payload @return {MaxBotKeyboardBuilder_} */
  clipboard(text, payload) {
    return this.add_(MaxBot.button.clipboard(text, payload));
  }

  /** Starts a new keyboard row. @return {MaxBotKeyboardBuilder_} */
  row() {
    if (this.rows_[this.rows_.length - 1].length) this.rows_.push([]);
    return this;
  }

  /** Returns a ready inline_keyboard attachment. @return {Object} */
  build() {
    return MaxBot.inlineKeyboard(this.rows_.filter(function (row) { return row.length; }));
  }

  add_(button) {
    this.rows_[this.rows_.length - 1].push(button);
    return this;
  }
}

/** Builds a message fragment containing one media attachment. */
class MaxBotMediaBuilder_ {
  constructor(client, type) {
    this.client_ = client;
    this.type_ = type;
    this.source_ = null;
    this.caption_ = undefined;
    this.format_ = undefined;
    this.keyboard_ = undefined;
  }

  /** Uses an external URL. Images are sent directly; other media is uploaded. @param {string} url @return {MaxBotMediaBuilder_} */
  url(url) {
    this.source_ = { kind: "url", value: url };
    return this;
  }

  /** Uploads a Google Apps Script Blob. @param {GoogleAppsScript.Base.Blob} blob @return {MaxBotMediaBuilder_} */
  blob(blob) {
    this.source_ = { kind: "blob", value: blob };
    return this;
  }

  /** Reuses an existing MAX upload token. @param {string} token @return {MaxBotMediaBuilder_} */
  token(token) {
    this.source_ = { kind: "token", value: token };
    return this;
  }

  /** Sets the message caption. @param {string} text @return {MaxBotMediaBuilder_} */
  caption(text) {
    this.caption_ = text;
    return this;
  }

  /** Sets the caption format, for example markdown or html. @param {string} format @return {MaxBotMediaBuilder_} */
  format(format) {
    this.format_ = format;
    return this;
  }

  /** Adds a ready keyboard attachment after the media. @param {Object} keyboard @return {MaxBotMediaBuilder_} */
  keyboard(keyboard) {
    this.keyboard_ = keyboard;
    return this;
  }

  /** Returns a ready {text, options} fragment for sendMessage. @return {Object} */
  build() {
    if (!this.source_) throw new Error("Media source is required");

    var attachment;
    if (this.source_.kind === "token") {
      attachment = MaxBot.attachment[this.type_]({ token: this.source_.value });
    } else if (this.source_.kind === "blob") {
      attachment = this.client_.uploadMedia(this.type_, this.source_.value);
    } else if (this.type_ === "image") {
      attachment = MaxBot.attachment.image({ url: this.source_.value });
    } else {
      attachment = this.client_.uploadMedia(this.type_, maxBotDownloadBlob_(this.source_.value));
    }

    var attachments = [attachment];
    if (this.keyboard_ !== undefined) attachments.push(maxBotCopyDefined_(this.keyboard_));
    return maxBotCopyDefined_({
      text: this.caption_,
      options: { format: this.format_, attachments: attachments },
    });
  }
}

function maxBotDownloadBlob_(url) {
  var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  var status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw new Error("Unable to download media: HTTP " + status);
  }
  return response.getBlob();
}
