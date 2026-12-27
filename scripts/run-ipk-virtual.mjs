import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFileSync, execSync } from "node:child_process";
import { createRequire } from "node:module";
import { auditBundle } from "./build-flavor.mjs";

const require = createRequire(import.meta.url);

// Parse CLI args
const args = process.argv.slice(2);
const noP2p = args.includes("--no-p2p") || process.env.VITE_NO_P2P === "1";
const portIdx = args.indexOf("--port");
const PORT = portIdx >= 0 ? parseInt(args[portIdx + 1], 10) || 4174 : 4174;
const checkOnly = args.includes("--check-only");

const expectedAppId = noP2p ? "com.mountaincastle47.alderdirect" : "com.mountaincastle47.alder";
const expectedSvcId = `${expectedAppId}.service`;
const ipkPrefix = `${expectedAppId}_`;

const root = process.cwd();
const releaseDir = path.join(root, "release");
const ipks = fs.existsSync(releaseDir)
  ? fs
      .readdirSync(releaseDir)
      .filter((f) => f.startsWith(ipkPrefix) && f.endsWith(".ipk"))
      .sort()
      .reverse()
  : [];

if (ipks.length === 0) {
  throw new Error(
    `No ${ipkPrefix}*_all.ipk found in release/. Run ${noP2p ? "npm run package:ipk:nop2p" : "npm run package:ipk"} first.`
  );
}
const ipkPath = path.join(releaseDir, ipks[0]);
const tmpDir = path.join(os.tmpdir(), noP2p ? "alder-webos-nop2p-virtual-ipk" : "alder-webos-virtual-ipk");
fs.rmSync(tmpDir, { recursive: true, force: true });
fs.mkdirSync(tmpDir, { recursive: true });

// 1. Parse Debian 'ar' archive format manually (100% portable, no external 'ar' binary needed)
const arBuf = fs.readFileSync(ipkPath);
const magic = arBuf.subarray(0, 8).toString("ascii");
if (magic !== "!<arch>\n") {
  throw new Error(`Invalid .ipk archive magic: ${JSON.stringify(magic)}`);
}

const members = {};
let offset = 8;
while (offset + 60 <= arBuf.length) {
  const header = arBuf.subarray(offset, offset + 60);
  const name = header.subarray(0, 16).toString("ascii").trim().replace(/\/$/, "");
  const sizeStr = header.subarray(48, 58).toString("ascii").trim();
  const size = parseInt(sizeStr, 10);
  const dataStart = offset + 60;
  const dataEnd = dataStart + size;
  members[name] = arBuf.subarray(dataStart, dataEnd);
  offset = dataEnd + (size % 2);
}

for (const req of ["debian-binary", "control.tar.gz", "data.tar.gz"]) {
  if (!members[req]) throw new Error(`Missing required .ipk member: ${req}`);
}
const debBin = members["debian-binary"].toString("ascii").trim();
if (debBin !== "2.0") throw new Error(`Unexpected debian-binary version: ${debBin}`);

fs.writeFileSync(path.join(tmpDir, "control.tar.gz"), members["control.tar.gz"]);
fs.writeFileSync(path.join(tmpDir, "data.tar.gz"), members["data.tar.gz"]);

const extractDir = path.join(tmpDir, "rootfs");
fs.mkdirSync(extractDir, { recursive: true });
execSync(`tar -xzf "${path.join(tmpDir, "data.tar.gz")}" -C "${extractDir}"`);

const appDir = path.join(extractDir, "usr", "palm", "applications", expectedAppId);
const svcDir = path.join(extractDir, "usr", "palm", "services", expectedSvcId);

if (!fs.existsSync(appDir)) throw new Error(`Extracted app dir missing: ${appDir}`);
if (!fs.existsSync(svcDir)) throw new Error(`Extracted service dir missing: ${svcDir}`);

// 2. Validate appinfo.json, services.json, package.json, and PNG icons
const appInfo = JSON.parse(fs.readFileSync(path.join(appDir, "appinfo.json"), "utf8"));
const svcJson = JSON.parse(fs.readFileSync(path.join(svcDir, "services.json"), "utf8"));
const svcPkg = JSON.parse(fs.readFileSync(path.join(svcDir, "package.json"), "utf8"));
if (appInfo.id !== expectedAppId) {
  throw new Error(`Expected appinfo.id=${expectedAppId}, got ${appInfo.id}`);
}
if (svcJson.id !== expectedSvcId) {
  throw new Error(`Expected services.json id=${expectedSvcId}, got ${svcJson.id}`);
}
auditBundle(path.join(appDir, "assets", "alder.js"), noP2p);

function readPngSize(filePath) {
  const b = fs.readFileSync(filePath);
  const sig = b.subarray(0, 8).toString("hex");
  if (sig !== "89504e470d0a1a0a") throw new Error(`Invalid PNG signature in ${filePath}`);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length };
}

const iconSize = readPngSize(path.join(appDir, appInfo.icon));
const largeIconSize = readPngSize(path.join(appDir, appInfo.largeIcon));
const splashSize = readPngSize(path.join(appDir, appInfo.splashBackground));

if (iconSize.w !== 80 || iconSize.h !== 80) throw new Error(`icon.png must be 80x80, got ${iconSize.w}x${iconSize.h}`);
if (largeIconSize.w !== 130 || largeIconSize.h !== 130) throw new Error(`largeIcon.png must be 130x130, got ${largeIconSize.w}x${largeIconSize.h}`);
if (splashSize.w !== 1920 || splashSize.h !== 1080) throw new Error(`splashBackground.png must be 1920x1080, got ${splashSize.w}x${splashSize.h}`);

// Check HTML referenced assets exist inside extracted IPK
const rawIndexHtml = fs.readFileSync(path.join(appDir, appInfo.main), "utf8");
const assetMatches = rawIndexHtml.match(/(?:src|href)=["'](\.\/[^"']+)["']/g) || [];
for (const m of assetMatches) {
  const rel = m.replace(/^(?:src|href)=["']\.\//, "").replace(/["']$/, "");
  if (!fs.existsSync(path.join(appDir, rel))) {
    throw new Error(`index.html references missing file inside .ipk: ${rel}`);
  }
}

// Check fonts exist inside extracted IPK
for (const font of ["instrument_serif.ttf", "inter.ttf"]) {
  if (!fs.existsSync(path.join(appDir, "fonts", font))) {
    throw new Error(`Missing font inside .ipk: fonts/${font}`);
  }
}

// Load the ACTUAL extracted Luna Node.js service!
const svcPath = path.join(svcDir, svcPkg.main);
execFileSync(process.execPath, ["--check", svcPath]);
const extractedService = require(svcPath);

console.log(`IPK_VALIDATED: ${ipks[0]} (${(arBuf.length / 1024).toFixed(1)} KiB)`);
console.log(`APP_ID: ${appInfo.id} v${appInfo.version} | SERVICE: ${svcJson.id}`);
console.log(`PNGS: icon=${iconSize.w}x${iconSize.h} largeIcon=${largeIconSize.w}x${largeIconSize.h} splash=${splashSize.w}x${splashSize.h}`);
console.log(`ASSETS_CHECKED: ${assetMatches.length} index refs + 2 fonts OK`);

if (checkOnly) {
  process.exit(0);
}

// 3. Generate a real 16-second H.264/AAC MP4 sample clip via ffmpeg for live player + skip auto-hide testing
const sampleMp4Path = path.join(tmpDir, "alder-test.mp4");
const ffmpegBin = fs.existsSync("C:\\ffmpeg\\bin\\ffmpeg.exe") ? "C:\\ffmpeg\\bin\\ffmpeg.exe" : "ffmpeg";
execFileSync(
  ffmpegBin,
  [
    "-y",
    "-f", "lavfi", "-i", "testsrc=duration=16:size=1280x720:rate=24",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=16",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
    "-c:a", "aac", "-b:a", "128k",
    "-movflags", "+faststart",
    sampleMp4Path,
  ],
  { stdio: "ignore" }
);
const mp4Bytes = fs.readFileSync(sampleMp4Path);
const mp4Hash =
  mp4Bytes.length >= 131072
    ? extractedService.computeOpenSubHashFromChunks(
        mp4Bytes.length,
        mp4Bytes.subarray(0, 65536),
        mp4Bytes.subarray(mp4Bytes.length - 65536)
      )
    : null;
console.log(
  `TEST_MP4_READY: ${(mp4Bytes.length / 1024).toFixed(1)} KiB (16s 720p H.264 + AAC) | OS_HASH=${mp4Hash || "NONE"}`
);

// 4. Prepare reference English SRT and shifted Korean SMI (+4.0s offset for live Auto-Sync test!)
const enRefSrt = [
  [1, 3], [3.5, 5.2], [5.8, 7.1], [7.6, 9.0], [9.4, 10.9], [11.2, 12.0],
  [13.0, 14.5], [15.2, 16.8], [17.4, 19.0], [20.1, 22.0],
]
  .map(([s, e], i) => {
    const fmt = (t) => {
      const hh = String(Math.floor(t / 3600)).padStart(2, "0");
      const mm = String(Math.floor((t % 3600) / 60)).padStart(2, "0");
      const ss = String(Math.floor(t % 60)).padStart(2, "0");
      const ms = String(Math.round((t % 1) * 1000)).padStart(3, "0");
      return `${hh}:${mm}:${ss},${ms}`;
    };
    return `${i + 1}\n${fmt(s)} --> ${fmt(e)}\nReference dialogue line ${i + 1}`;
  })
  .join("\n\n");

// Shifted +4.18s relative to reference with realistic duration jitter so Auto-Sync should compute ~ -4.18s!
const koLines = [
  "안녕하세요, Alder webOS 테스트 자막입니다.",
  "한국어 SMI 자막이 정상적으로 표시됩니다.",
  "자동 싱크가 -4.18초 보정을 완료했습니다.",
  "시네빔 Q 프로젝터에서도 선명하게 보입니다.",
  "P2P 토글 버튼 테스트 완료!",
  "다섯 번째 한국어 자막 대사입니다.",
  "여섯 번째 테스트 대사입니다.",
  "일곱 번째 테스트 대사입니다.",
  "여덟 번째 테스트 대사입니다.",
  "아홉 번째 테스트 대사입니다.",
];
const koSmi =
  "<SAMI><HEAD><TITLE>Korean Test</TITLE></HEAD><BODY>\n" +
  [
    [5.18, 7.05], [7.68, 9.50], [9.98, 11.15], [11.78, 13.30], [13.58, 15.00],
    [15.38, 16.25], [17.18, 18.80], [19.38, 20.90], [21.58, 23.25], [24.28, 26.05],
  ]
    .map(
      ([s, e], i) =>
        `<SYNC Start=${Math.round(s * 1000)}><P Class=KRCC>${koLines[i]}\n` +
        `<SYNC Start=${Math.round(e * 1000)}><P Class=KRCC>&nbsp;`
    )
    .join("\n") +
  "\n</BODY></SAMI>";

// Build mock poster SVG data URL (no external dependency)
const posterSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450"><rect width="100%" height="100%" fill="#161b2e"/><circle cx="150" cy="180" r="64" fill="#6b8aff" opacity="0.35"/><text x="150" y="195" text-anchor="middle" fill="#f3f4f7" font-family="sans-serif" font-size="64" font-weight="700">A</text><text x="150" y="310" text-anchor="middle" fill="#f3f4f7" font-family="sans-serif" font-size="22" font-weight="600">Alder Test Film</text><text x="150" y="340" text-anchor="middle" fill="#9ca3af" font-family="sans-serif" font-size="14">1080p H.264 · AAC</text></svg>`;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".mp4": "video/mp4",
  ".srt": "text/plain; charset=utf-8",
  ".smi": "text/plain; charset=utf-8",
};

// Inject virtual webOS PalmServiceBridge shim pointing directly at extracted service.js
const bridgeShim = `<script>
(function(){
  window.PalmSystem = {
    platformBack: function() { window.history.back(); }
  };
  window.PalmServiceBridge = function() {
    this.onservicecallback = null;
    this.cancelled = false;
  };
  window.PalmServiceBridge.prototype.cancel = function() {
    this.cancelled = true;
  };
  window.PalmServiceBridge.prototype.call = function(uri, payloadStr) {
    var self = this;
    var endpoint = uri.indexOf("/ping") !== -1
      ? "/__luna__/ping"
      : uri.indexOf("/opensubHash") !== -1
      ? "/__luna__/opensubHash"
      : "/__luna__/fetch";
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payloadStr || "{}"
    })
    .then(function(r){ return r.text(); })
    .then(function(txt){
      if (!self.cancelled && typeof self.onservicecallback === "function") {
        self.onservicecallback(txt);
      }
    })
    .catch(function(err){
      if (!self.cancelled && typeof self.onservicecallback === "function") {
        self.onservicecallback(JSON.stringify({ returnValue: false, errorText: String(err) }));
      }
    });
  };
})();
</script>`;

function readReqBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];

  // Virtual Luna Service endpoints -> invokes EXACT extracted service.js
  if (urlPath === "/__luna__/ping" && req.method === "POST") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ returnValue: true, ok: true, nodeVersion: process.version, virtual: true }));
    return;
  }

  if (urlPath === "/__luna__/opensubHash" && req.method === "POST") {
    try {
      const payload = JSON.parse(await readReqBody(req));
      extractedService.performOpenSubHash(
        {
          url: payload.url,
          headers: payload.headers || {},
          timeoutMs: payload.timeoutMs || 2500,
        },
        (err, result) => {
          res.writeHead(200, { "Content-Type": "application/json" });
          if (err) {
            res.end(JSON.stringify({ returnValue: false, errorText: err.message || String(err) }));
          } else {
            res.end(
              JSON.stringify({
                returnValue: true,
                hash: result.hash,
                size: result.size,
                corsAllowed: Boolean(result.corsAllowed),
              })
            );
          }
        }
      );
    } catch (err) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ returnValue: false, errorText: String(err) }));
    }
    return;
  }

  if (urlPath === "/__luna__/fetch" && req.method === "POST") {
    try {
      const payload = JSON.parse(await readReqBody(req));
      if (typeof payload.url === "string" && payload.url.includes("api.introdb.app/segments")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            returnValue: true,
            status: 200,
            body: JSON.stringify({
              intro: { start_sec: 0.5, end_sec: 14.0 },
            }),
            contentType: "application/json",
            headers: {},
          })
        );
        return;
      }
      extractedService.performHttpFetch(
        {
          url: payload.url,
          method: payload.method || "GET",
          headers: payload.headers || {},
          body: payload.body,
          timeoutMs: payload.timeoutMs || 12000,
          binaryBase64: Boolean(payload.binaryBase64),
          unpackSubtitle: Boolean(payload.unpackSubtitle),
        },
        0,
        (err, result) => {
          res.writeHead(200, { "Content-Type": "application/json" });
          if (err) {
            res.end(JSON.stringify({ returnValue: false, errorText: err.message || String(err) }));
          } else {
            res.end(
              JSON.stringify({
                returnValue: true,
                status: result.status,
                body: result.body,
                contentType: result.contentType,
                headers: result.headers,
              })
            );
          }
        }
      );
    } catch (err) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ returnValue: false, errorText: String(err) }));
    }
    return;
  }

  // Mock Stremio Addon for live P2P toggle + MP4 playback + Korean SMI Auto-Sync testing
  const baseUrl = `http://localhost:${PORT}`;
  if (urlPath === "/mock-addon/manifest.json") {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(
      JSON.stringify({
        id: "com.alder.virtualtest",
        version: "1.0.0",
        name: "Alder Virtual Test Addon",
        description: "Local MP4 + P2P + Korean SMI Auto-Sync test addon",
        resources: ["catalog", "meta", "stream", "subtitles"],
        types: ["movie", "series"],
        idPrefixes: ["tt9999"],
        catalogs: [
          { type: "movie", id: "virtual_test", name: "Virtual Test Films" },
          { type: "series", id: "virtual_test_series", name: "Virtual Test Series" },
        ],
      })
    );
    return;
  }
  if (urlPath.startsWith("/mock-addon/catalog/movie/virtual_test")) {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(
      JSON.stringify({
        metas: [
          {
            id: "tt9999999",
            type: "movie",
            name: "Alder Test Film",
            poster: `${baseUrl}/mock-media/poster.svg`,
            background: `${baseUrl}/mock-media/poster.svg`,
            releaseInfo: "2026",
            imdbRating: "9.5",
            genres: ["Sci-Fi", "Drama"],
            description: "Local 720p H.264/AAC test film with shifted Korean SMI subtitles for virtual IPK verification.",
          },
        ],
      })
    );
    return;
  }
  if (urlPath.startsWith("/mock-addon/catalog/series/virtual_test_series")) {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(
      JSON.stringify({
        metas: [
          {
            id: "tt9999998",
            type: "series",
            name: "Alder Test Series",
            poster: `${baseUrl}/mock-media/poster.svg`,
            background: `${baseUrl}/mock-media/poster.svg`,
            releaseInfo: "2026",
            imdbRating: "9.4",
            genres: ["Sci-Fi", "Drama"],
            description: "Local 720p series episode for live Skip Intro auto-hide (6s) and dismissal verification.",
          },
        ],
      })
    );
    return;
  }
  if (urlPath === "/mock-addon/meta/series/tt9999998.json") {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(
      JSON.stringify({
        meta: {
          id: "tt9999998",
          type: "series",
          name: "Alder Test Series",
          poster: `${baseUrl}/mock-media/poster.svg`,
          background: `${baseUrl}/mock-media/poster.svg`,
          releaseInfo: "2026",
          imdbRating: "9.4",
          genres: ["Sci-Fi", "Drama"],
          description: "Local 720p series episode for live Skip Intro auto-hide (6s) and dismissal verification.",
          videos: [
            { id: "tt9999998:1:1", title: "Pilot", season: 1, episode: 1, released: "2026-01-01T00:00:00Z" },
            { id: "tt9999998:1:2", title: "Second Act", season: 1, episode: 2, released: "2026-01-08T00:00:00Z" },
          ],
        },
      })
    );
    return;
  }
  if (urlPath.startsWith("/mock-addon/stream/series/tt9999998")) {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(
      JSON.stringify({
        streams: [
          {
            name: "[RD+] 1080p",
            title: "Alder.Test.Series.S01E01.1080p.WEB-DL.AAC.H.264 1.2 GB",
            url: `${baseUrl}/mock-media/test.mp4`,
          },
        ],
      })
    );
    return;
  }
  if (urlPath.startsWith("/mock-addon/subtitles/series/tt9999998")) {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(
      JSON.stringify({
        subtitles: [
          { id: "en-ref", url: `${baseUrl}/mock-media/ref-en.srt`, lang: "eng", m: "h" },
          { id: "ko-shifted", url: `${baseUrl}/mock-media/shifted-ko.smi`, lang: "kor", m: "i" },
        ],
      })
    );
    return;
  }
  if (urlPath === "/mock-addon/meta/movie/tt9999999.json") {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(
      JSON.stringify({
        meta: {
          id: "tt9999999",
          type: "movie",
          name: "Alder Test Film",
          poster: `${baseUrl}/mock-media/poster.svg`,
          background: `${baseUrl}/mock-media/poster.svg`,
          releaseInfo: "2026",
          runtime: "1 min",
          imdbRating: "9.5",
          genres: ["Sci-Fi", "Drama"],
          description: "Local 720p H.264/AAC test film with shifted Korean SMI subtitles for virtual IPK verification.",
        },
      })
    );
    return;
  }
  if (urlPath === "/mock-addon/stream/movie/tt9999999.json") {
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(
      JSON.stringify({
        streams: [
          {
            name: "[RD+] 1080p",
            title: "Alder.Test.Film.2026.1080p.WEB-DL.AAC.H.264 2.4 GB",
            url: `${baseUrl}/mock-media/test.mp4`,
          },
          {
            name: "1080p P2P",
            title: "Alder.Test.Film.2026.1080p.Torrent.P2P.AAC 3.1 GB",
            infoHash: "0123456789abcdef0123456789abcdef01234567",
            fileIdx: 0,
          },
        ],
      })
    );
    return;
  }
  if (urlPath.startsWith("/mock-addon/subtitles/movie/tt9999999")) {
    const hashMatched = Boolean(mp4Hash && urlPath.includes(`videoHash=${mp4Hash}`));
    res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
    res.end(
      JSON.stringify({
        subtitles: [
          {
            id: "en-ref",
            url: `${baseUrl}/mock-media/ref-en.srt`,
            lang: "eng",
            m: hashMatched ? "h" : "i",
          },
          { id: "ko-shifted", url: `${baseUrl}/mock-media/shifted-ko.smi`, lang: "kor", m: "i" },
        ],
      })
    );
    return;
  }
  if (urlPath === "/mock-media/poster.svg") {
    res.writeHead(200, { "Content-Type": "image/svg+xml", "Access-Control-Allow-Origin": "*" });
    res.end(posterSvg);
    return;
  }
  if (urlPath === "/mock-media/ref-en.srt") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Access-Control-Allow-Origin": "*" });
    res.end(enRefSrt);
    return;
  }
  if (urlPath === "/mock-media/shifted-ko.smi") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Access-Control-Allow-Origin": "*" });
    res.end(koSmi);
    return;
  }
  if (urlPath === "/mock-media/test.mp4") {
    const range = req.headers.range;
    const total = mp4Bytes.length;
    if (range) {
      const m = range.match(/bytes=(\d+)-(\d*)/);
      const start = m ? parseInt(m[1], 10) : 0;
      const end = m && m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${total}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Content-Type": "video/mp4",
        "Access-Control-Allow-Origin": "*",
      });
      res.end(mp4Bytes.subarray(start, end + 1));
    } else {
      res.writeHead(200, {
        "Content-Length": total,
        "Accept-Ranges": "bytes",
        "Content-Type": "video/mp4",
        "Access-Control-Allow-Origin": "*",
      });
      res.end(mp4Bytes);
    }
    return;
  }

  // Static files served from the EXACT extracted IPK app dir
  let filePath = path.join(appDir, urlPath === "/" ? "index.html" : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(appDir, "index.html");
  }
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") {
    const html = fs.readFileSync(filePath, "utf8").replace("</head>", `${bridgeShim}</head>`);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`VIRTUAL_WEBOS_IPK_RUNNING: http://localhost:${PORT}/`);
  console.log(`MOCK_ADDON_URL: http://localhost:${PORT}/mock-addon/manifest.json`);
});
