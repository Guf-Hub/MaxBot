var MaxBot = MaxBot || {};

MaxBot.serializeQuery = function (params) {
  if (!params) return "";

  return Object.keys(params)
    .filter(function (key) {
      return params[key] !== null && params[key] !== undefined;
    })
    .map(function (key) {
      return encodeURIComponent(key) + "=" + encodeURIComponent(params[key]);
    })
    .join("&");
};
