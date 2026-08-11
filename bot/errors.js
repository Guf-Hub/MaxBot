var MaxBot = MaxBot || {};

MaxBot.MaxError = class MaxError extends Error {
  constructor(status, responseText, method, path) {
    let response;
    var parsedSuccessfully = true;

    try {
      response = JSON.parse(responseText);
    } catch (error) {
      response = null;
      parsedSuccessfully = false;
    }

    if (response === null || typeof response !== "object" || Array.isArray(response)) {
      var parsedDescription = response !== null && response !== undefined ? String(response) : "";
      response = {
        code: "HTTP_" + status,
        message: parsedDescription || (!parsedSuccessfully && responseText) ||
          "HTTP Error " + status,
      };
    }

    var code = response.code !== null && response.code !== undefined ?
      response.code : "HTTP_" + status;
    var description = response.message !== null && response.message !== undefined &&
      response.message !== "" ? response.message : "HTTP Error " + status;
    response.code = code;
    response.message = description;

    super(status + ": " + description);
    this.name = "MaxError";
    this.status = status;
    this.code = code;
    this.description = description;
    this.responseText = responseText;
    this.response = response;
    this.method = method;
    this.path = path;
  }
};
