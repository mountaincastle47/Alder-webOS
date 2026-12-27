"use strict";

var http = require("http");
var https = require("https");
var urlMod = require("url");
var zlib = require("zlib");

var MAX_REDIRECTS = 5;
var DEFAULT_TIMEOUT_MS = 12000;
var OS_HASH_CHUNK = 65536;
var OS_MIN_FILE_SIZE = 131072;

function computeOpenSubHashFromChunks(totalSize, headBuf, tailBuf) {
  if (!totalSize || totalSize < OS_MIN_FILE_SIZE) return null;
  if (!headBuf || headBuf.length < OS_HASH_CHUNK) return null;
  if (!tailBuf || tailBuf.length < OS_HASH_CHUNK) return null;
  var lo = totalSize >>> 0;
  var hi = Math.floor(totalSize / 4294967296) >>> 0;
  function addChunk(buf) {
    var limit = OS_HASH_CHUNK - (OS_HASH_CHUNK % 8);
    for (var i = 0; i < limit; i += 8) {
      var clo = (buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16) | (buf[i + 3] << 24)) >>> 0;
      var chi = (buf[i + 4] | (buf[i + 5] << 8) | (buf[i + 6] << 16) | (buf[i + 7] << 24)) >>> 0;
      var nlo = lo + clo;
      var carry = nlo >= 4294967296 ? 1 : 0;
      lo = nlo >>> 0;
      hi = (hi + chi + carry) >>> 0;
    }
  }
  function hex8(v) {
    var s = (v >>> 0).toString(16);
    while (s.length < 8) s = "0" + s;
    return s;
  }
  addChunk(headBuf);
  addChunk(tailBuf);
  return hex8(hi) + hex8(lo);
}

function parseContentRangeTotal(cr) {
  if (!cr || typeof cr !== "string") return null;
  var slash = cr.lastIndexOf("/");
  if (slash === -1) return null;
  var tail = cr.slice(slash + 1).trim();
  if (!tail || tail === "*") return null;
  var n = parseInt(tail, 10);
  return n > 0 && isFinite(n) ? n : null;
}

function unpackSubtitleBuffer(buf) {
  if (!buf || buf.length < 4) return buf;
  // Gzip magic: 0x1f 0x8b
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    try {
      return zlib.gunzipSync(buf);
    } catch (e) {
      return buf;
    }
  }
  // ZIP local file header: PK\x03\x04
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    try {
      var pos = 0;
      var bestSub = null;
      var bestSubLen = -1;
      var bestAny = null;
      var bestAnyLen = -1;
      var subExtRe = /\.(srt|vtt|ass|ssa|smi)$/i;
      while (pos + 30 <= buf.length) {
        if (buf[pos] !== 0x50 || buf[pos + 1] !== 0x4b || buf[pos + 2] !== 0x03 || buf[pos + 3] !== 0x04) {
          break;
        }
        var method = buf.readUInt16LE(pos + 8);
        var compSize = buf.readUInt32LE(pos + 18);
        var nameLen = buf.readUInt16LE(pos + 26);
        var extraLen = buf.readUInt16LE(pos + 28);
        var nameStart = pos + 30;
        var dataStart = nameStart + nameLen + extraLen;
        if (dataStart > buf.length || dataStart + compSize > buf.length || compSize === 0) {
          break;
        }
        var entryName = buf.slice(nameStart, nameStart + nameLen).toString("utf8");
        var isDir = entryName.length > 0 && entryName.charAt(entryName.length - 1) === "/";
        var compData = buf.slice(dataStart, dataStart + compSize);
        if (!isDir) {
          var extracted = null;
          if (method === 0) {
            extracted = compData;
          } else if (method === 8) {
            try {
              extracted = zlib.inflateRawSync(compData);
            } catch (e2) {
              extracted = null;
            }
          }
          if (extracted && extracted.length > 0) {
            if (subExtRe.test(entryName) && extracted.length > bestSubLen) {
              bestSub = extracted;
              bestSubLen = extracted.length;
            }
            if (extracted.length > bestAnyLen) {
              bestAny = extracted;
              bestAnyLen = extracted.length;
            }
          }
        }
        pos = dataStart + compSize;
      }
      if (bestSub) return bestSub;
      if (bestAny) return bestAny;
    } catch (e3) {
      return buf;
    }
  }
  return buf;
}

function fetchRangeChunk(targetUrl, rangeHeader, extraHeaders, timeoutMs, redirectCount, cb) {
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
  var headers = {};
  if (extraHeaders && typeof extraHeaders === "object") {
    var keys = Object.keys(extraHeaders);
    for (var i = 0; i < keys.length; i++) {
      headers[keys[i]] = String(extraHeaders[keys[i]]);
    }
  }
  if (!headers["User-Agent"] && !headers["user-agent"]) {
    headers["User-Agent"] = "Alder-webOS/1.0.0 (LG webOS)";
  }
  headers["Range"] = rangeHeader;
  headers["Accept-Encoding"] = "identity";

  var reqOpts = {
    protocol: parsed.protocol,
    hostname: parsed.hostname,
    port: parsed.port || (isHttps ? 443 : 80),
    path: parsed.path || "/",
    method: "GET",
    headers: headers,
    timeout: timeoutMs || 2500,
  };
  var client = isHttps ? https : http;
  var finished = false;
  function done(err, resObj) {
    if (finished) return;
    finished = true;
    cb(err, resObj);
  }

  var req = client.request(reqOpts, function (res) {
    var status = res.statusCode || 0;
    var loc = res.headers && res.headers.location;
    if (status >= 300 && status < 400 && loc && redirectCount < MAX_REDIRECTS) {
      res.resume();
      var nextUrl = urlMod.resolve(targetUrl, loc);
      fetchRangeChunk(nextUrl, rangeHeader, extraHeaders, timeoutMs, redirectCount + 1, done);
      return;
    }
    if (status !== 206) {
      res.destroy();
      try { req.abort(); } catch (e) {}
      done(new Error("Expected HTTP 206 for Range request, got " + status));
      return;
    }

    var chunks = [];
    var totalLen = 0;
    var capped = false;
    res.on("data", function (chunk) {
      if (finished || capped) return;
      var needed = OS_HASH_CHUNK - totalLen;
      if (chunk.length >= needed) {
        chunks.push(chunk.slice(0, needed));
        totalLen += needed;
        capped = true;
        try { res.destroy(); } catch (e) {}
        try { req.abort(); } catch (e2) {}
        var outHeaders = {};
        if (res.headers) {
          var hk = Object.keys(res.headers);
          for (var j = 0; j < hk.length; j++) {
            var v = res.headers[hk[j]];
            outHeaders[hk[j].toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v);
          }
        }
        done(null, {
          status: status,
          finalUrl: targetUrl,
          headers: outHeaders,
          buf: Buffer.concat(chunks),
        });
      } else {
        chunks.push(chunk);
        totalLen += chunk.length;
      }
    });
    res.on("end", function () {
      if (finished || capped) return;
      var outHeaders = {};
      if (res.headers) {
        var hk = Object.keys(res.headers);
        for (var j = 0; j < hk.length; j++) {
          var v = res.headers[hk[j]];
          outHeaders[hk[j].toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v);
        }
      }
      done(null, {
        status: status,
        finalUrl: targetUrl,
        headers: outHeaders,
        buf: Buffer.concat(chunks),
      });
    });
    res.on("error", function (err) {
      if (!capped) done(err);
    });
  });

  req.on("timeout", function () {
    try { req.abort(); } catch (e) {}
    done(new Error("Range request timeout"));
  });
  req.on("error", function (err) {
    done(err);
  });
  req.end();
}

function performOpenSubHash(opts, cb) {
  var targetUrl = opts && opts.url;
  if (!targetUrl || (targetUrl.indexOf("http://") !== 0 && targetUrl.indexOf("https://") !== 0)) {
    cb(new Error("Invalid URL for OpenSubtitles hash"));
    return;
  }
  var timeoutMs = (opts && opts.timeoutMs) || 2500;
  var extraHeaders = (opts && opts.headers) || {};
  fetchRangeChunk(targetUrl, "bytes=0-65535", extraHeaders, timeoutMs, 0, function (err, headRes) {
    if (err) {
      cb(err);
      return;
    }
    var totalSize = parseContentRangeTotal(headRes.headers["content-range"]);
    if (!totalSize || totalSize < OS_MIN_FILE_SIZE) {
      cb(new Error("Stream too small or missing Content-Range total"));
      return;
    }
    if (!headRes.buf || headRes.buf.length < OS_HASH_CHUNK) {
      cb(new Error("Incomplete head chunk"));
      return;
    }
    var tailStart = totalSize - OS_HASH_CHUNK;
    var tailEnd = totalSize - 1;
    var corsAllowed = (headRes.headers["access-control-allow-origin"] || "").trim() === "*";
    fetchRangeChunk(
      headRes.finalUrl || targetUrl,
      "bytes=" + tailStart + "-" + tailEnd,
      extraHeaders,
      timeoutMs,
      0,
      function (err2, tailRes) {
        if (err2) {
          cb(err2);
          return;
        }
        if (!tailRes.buf || tailRes.buf.length < OS_HASH_CHUNK) {
          cb(new Error("Incomplete tail chunk"));
          return;
        }
        var hash = computeOpenSubHashFromChunks(totalSize, headRes.buf, tailRes.buf);
        if (!hash) {
          cb(new Error("Failed to compute OpenSubtitles hash"));
          return;
        }
        cb(null, {
          hash: hash,
          size: totalSize,
          corsAllowed: corsAllowed,
        });
      }
    );
  });
}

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
          unpackSubtitle: opts.unpackSubtitle,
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
        var finalBuf = opts.unpackSubtitle ? unpackSubtitleBuffer(buf) : buf;
        var bodyOut = opts.binaryBase64 ? finalBuf.toString("base64") : finalBuf.toString("utf8");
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
  performOpenSubHash: performOpenSubHash,
  computeOpenSubHashFromChunks: computeOpenSubHashFromChunks,
  unpackSubtitleBuffer: unpackSubtitleBuffer,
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
        unpackSubtitle: Boolean(payload.unpackSubtitle),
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

  service.register("opensubHash", function (message) {
    var payload = message.payload || {};
    if (!payload.url || typeof payload.url !== "string") {
      message.respond({
        returnValue: false,
        errorText: "Missing required 'url' parameter",
      });
      return;
    }

    performOpenSubHash(
      {
        url: payload.url,
        headers: payload.headers || {},
        timeoutMs: payload.timeoutMs || 2500,
      },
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
          hash: result.hash,
          size: result.size,
          corsAllowed: Boolean(result.corsAllowed),
        });
      }
    );
  });
}
