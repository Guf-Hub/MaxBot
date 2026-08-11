var MaxBot = MaxBot || {};

MaxBot.MaxError = class MaxError extends Error {
  constructor(status, responseText) {
    let response;

    try {
      response = JSON.parse(responseText);
    } catch (error) {
      response = {
        code: "HTTP_" + status,
        message: responseText || "HTTP Error " + status,
      };
    }

    super(status + ": " + response.message);
    this.name = "MaxError";
    this.status = status;
    this.responseText = responseText;
    this.response = response;
  }
};
