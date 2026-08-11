var MaxBot = MaxBot || {};

// Pure factories exposed through the MaxBot namespace.

MaxBot.inlineKeyboard = function (rows) {
  return maxBotCopyDefined_({
    type: "inline_keyboard",
    payload: { buttons: rows },
  });
};

MaxBot.button = {
  callback: function (text, payload) {
    return maxBotCopyDefined_({ type: "callback", text: text, payload: payload });
  },
  link: function (text, url) {
    return maxBotCopyDefined_({ type: "link", text: text, url: url });
  },
  requestContact: function (text) {
    return maxBotCopyDefined_({ type: "request_contact", text: text });
  },
  requestGeoLocation: function (text, quick) {
    return maxBotCopyDefined_({ type: "request_geo_location", text: text, quick: quick });
  },
  openApp: function (text, webApp, contactId) {
    return maxBotCopyDefined_({
      type: "open_app",
      text: text,
      web_app: webApp,
      contact_id: contactId,
    });
  },
  message: function (text) {
    return maxBotCopyDefined_({ type: "message", text: text });
  },
  clipboard: function (text, payload) {
    return maxBotCopyDefined_({ type: "clipboard", text: text, payload: payload });
  },
};

MaxBot.attachment = {
  image: function (payload) {
    return maxBotCopyDefined_({ type: "image", payload: payload });
  },
  video: function (payload) {
    return maxBotCopyDefined_({ type: "video", payload: payload });
  },
  audio: function (payload) {
    return maxBotCopyDefined_({ type: "audio", payload: payload });
  },
  file: function (payload) {
    return maxBotCopyDefined_({ type: "file", payload: payload });
  },
  sticker: function (code) {
    return maxBotCopyDefined_({ type: "sticker", payload: { code: code } });
  },
  contact: function (payload) {
    return maxBotCopyDefined_({ type: "contact", payload: payload });
  },
  location: function (latitude, longitude) {
    return maxBotCopyDefined_({ type: "location", latitude: latitude, longitude: longitude });
  },
  share: function (payload) {
    return maxBotCopyDefined_({ type: "share", payload: payload });
  },
};
