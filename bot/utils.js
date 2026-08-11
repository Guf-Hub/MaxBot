function maxBotSerializeQuery_(params) {
  if (!params) return "";

  return Object.keys(params)
    .filter(function (key) {
      return params[key] !== null && params[key] !== undefined;
    })
    .map(function (key) {
      return encodeURIComponent(key) + "=" + encodeURIComponent(params[key]);
    })
    .join("&");
}

function maxBotCopyDefined_(value) {
  if (Array.isArray(value)) {
    return value.map(function (item) {
      return maxBotCopyDefined_(item);
    });
  }

  if (value && typeof value === "object") {
    var copy = {};
    Object.keys(value).forEach(function (key) {
      if (value[key] !== undefined) {
        copy[key] = maxBotCopyDefined_(value[key]);
      }
    });
    return copy;
  }

  return value;
}

function maxBotMapOptions_(options, names) {
  var mapped = {};
  if (!options) return mapped;

  Object.keys(options).forEach(function (key) {
    if (Object.prototype.hasOwnProperty.call(names, key) && options[key] !== undefined) {
      mapped[names[key]] = maxBotCopyDefined_(options[key]);
    }
  });
  return mapped;
}
