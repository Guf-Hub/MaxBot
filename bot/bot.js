var MaxBot = MaxBot || {};

MaxBot.Bot = class Bot {
  constructor(accessToken) {
    this.accessToken = accessToken;
    this.baseUrl = "https://platform-api2.max.ru";
  }

  request(endpoint, method, body, query) {
    var queryString = MaxBot.serializeQuery(query);
    var url = this.baseUrl + endpoint + (queryString ? (endpoint.indexOf("?") === -1 ? "?" : "&") + queryString : "");
    var options = {
      method: (method || "GET").toLowerCase(),
      headers: { Authorization: this.accessToken },
      muteHttpExceptions: true,
    };

    if (body !== null && body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.payload = JSON.stringify(body);
    }

    var response = UrlFetchApp.fetch(url, options);
    var status = response.getResponseCode();
    var text = response.getContentText();

    if (status < 200 || status >= 300) {
      throw new MaxBot.MaxError(status, text);
    }

    return text ? JSON.parse(text) : null;
  }
};
