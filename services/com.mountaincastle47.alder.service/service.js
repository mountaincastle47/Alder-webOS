"use strict";

var http = require("http");
var https = require("https");
var urlMod = require("url");
var zlib = require("zlib");

var MAX_REDIRECTS = 5;
var DEFAULT_TIMEOUT_MS = 12000;

function performHttpFetch(opts, redirectCount, cb) {
  var targetUrl = opts.url;
  var method = (opts.method || "GET").toUpperCase();
  var headers = {};
  if (opts.headers && typeof opts.headers === "object") {
    var keys = Object.keys(opts.headers);
    for (var i = 0; i < keys.length; i++) {
      headers[keys[i]] = String(opts.headers[keys[i]]);
    }
  }
  if (!headers["User-Agent"] && !headers["user-agent"]) {
    headers["User-Agent"] = "Alder-webOS/1.0.0 (LG webOS)";
  }
  if (!headers["Accept-Encoding"] && !headers["accept-encoding"]) {
    headers["Accept-Encoding"] = "gzip, deflate";
  }

  var parsed;
  try {
    parsed = urlMod.parse(targetUrl);
  } catch (err) {
    cb(new Error("Invalid URL: " + targetUrl));
    return;
  }

  var isHttps = parsed.protocol === "https:";
  if (!isHttps && parsed.protocol !== "http:") {
    cb(new Error("Unsupported protocol: " + parsed.protocol));
    return;
  }

  var bodyBuf = null;
  if (opts.body !== undefined && opts.body !== null) {
    bodyBuf = Buffer.isBuffer(opts.body) ? opts.body : Buffer.from(String(opts.body), "utf8");
    if (!headers["Content-Length"] && !headers["content-length"]) {
      headers["Content-Length"] = String(bodyBuf.length);
    }
  }

  var reqOpts = {
    protocol: parsed.protocol,
    hostname: parsed.hostname,
    port: parsed.port || (isHttps ? 443 : 80),
    path: parsed.path || "/",
    method: method,
    headers: headers,
    timeout: opts.timeoutMs || DEFAULT_TIMEOUT_MS,
  };

  var client = isHttps ? https : http;
  var finished = false;
  function done(err, result) {
    if (finished) return;
    finished = true;
    cb(err, result);
  }

  var req = client.request(reqOpts, function (res) {
    var status = res.statusCode || 0;
    var loc = res.headers && res.headers.location;
    if (status >= 300 && status < 400 && loc && redirectCount < MAX_REDIRECTS) {
      res.resume();
      var nextUrl = urlMod.resolve(targetUrl, loc);
      var nextMethod = status === 307 || status === 308 ? method : "GET";
      var nextBody = nextMethod === "GET" ? null : opts.body;
      performHttpFetch(
        {
          url: nextUrl,
          method: nextMethod,
          headers: opts.headers,
          body: nextBody,
          timeoutMs: opts.timeoutMs,
          binaryBase64: opts.binaryBase64,
        },
        redirectCount + 1,
        done
      );
      return;
    }

    var chunks = [];
    res.on("data", function (chunk) {
      chunks.push(chunk);
    });
    res.on("end", function () {
      var raw = Buffer.concat(chunks);
      var encoding = ((res.headers && res.headers["content-encoding"]) || "").toLowerCase();

      function finishWithBuffer(buf) {
        var outHeaders = {};
        if (res.headers) {
          var hKeys = Object.keys(res.headers);
          for (var k = 0; k < hKeys.length; k++) {
            var val = res.headers[hKeys[k]];
            outHeaders[hKeys[k]] = Array.isArray(val) ? val.join(", ") : String(val);
          }
        }
        var contentType = outHeaders["content-type"] || "";
        var bodyOut = opts.binaryBase64 ? buf.toString("base64") : buf.toString("utf8");
        done(null, {
          status: status,
          body: bodyOut,
          contentType: contentType,
          headers: outHeaders,
        });
      }

      if (encoding.indexOf("gzip") !== -1) {
        zlib.gunzip(raw, function (err, decoded) {
          if (err) finishWithBuffer(raw);
          else finishWithBuffer(decoded);
        });
      } else if (encoding.indexOf("deflate") !== -1) {
        zlib.inflate(raw, function (err, decoded) {
          if (err) {
            zlib.inflateRaw(raw, function (err2, decoded2) {
              if (err2) finishWithBuffer(raw);
              else finishWithBuffer(decoded2);
            });
          } else {
            finishWithBuffer(decoded);
          }
        });
      } else {
        finishWithBuffer(raw);
      }
    });
    res.on("error", function (err) {
      done(err);
    });
  });

  req.on("timeout", function () {
    req.abort();
    done(new Error("Request timeout after " + (opts.timeoutMs || DEFAULT_TIMEOUT_MS) + "ms"));
  });

  req.on("error", function (err) {
    done(err);
  });

  if (bodyBuf && method !== "GET" && method !== "HEAD") {
    req.write(bodyBuf);
  }
  req.end();
}

// Export helper for local Node.js smoke tests
module.exports = {
  performHttpFetch: performHttpFetch,
};

// Register Luna bus handlers when running inside webOS JS service runtime
if (require.main === module) {
  var Service = require("webos-service");
  var service = new Service("com.mountaincastle47.alder.service");

  service.register("ping", function (message) {
    message.respond({
      returnValue: true,
      ok: true,
      nodeVersion: process.version,
    });
  });

  service.register("fetch", function (message) {
    var payload = message.payload || {};
    if (!payload.url || typeof payload.url !== "string") {
      message.respond({
        returnValue: false,
        errorText: "Missing required 'url' parameter",
      });
      return;
    }

    performHttpFetch(
      {
        url: payload.url,
        method: payload.method || "GET",
        headers: payload.headers || {},
        body: payload.body,
        timeoutMs: payload.timeoutMs || DEFAULT_TIMEOUT_MS,
        binaryBase64: Boolean(payload.binaryBase64),
      },
      0,
      function (err, result) {
        if (err) {
          message.respond({
            returnValue: false,
            errorText: err.message || String(err),
          });
          return;
        }
        message.respond({
          returnValue: true,
          status: result.status,
          body: result.body,
          contentType: result.contentType,
          headers: result.headers,
        });
      }
    );
  });
}
