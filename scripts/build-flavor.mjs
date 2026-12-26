import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const noP2p = process.argv.includes("--no-p2p") || process.env.VITE_NO_P2P === "1";
const root = process.cwd();
const bundlePath = path.join(root, "dist", "assets", "alder.js");

const FORBIDDEN_NOP2P_PATTERNS = [
  /\binfoHash\b/i,
  /\bdisableP2P\b/i,
  /\bstreamingServerUrl\b/i,
  /127\.0\.0\.1:11470/i,
  /Torrent Enabled/i,
  /토렌트 허용/,
  /P2P ON/i,
  /P2P OFF/i,
  /P2P 꺼짐/,
  /P2P 켜짐/,
  /magnet:/i,
  /bittorrent:/i,
];

export function auditBundle(filePath, expectNoP2p) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Built bundle missing: ${filePath}`);
  }
  const code = fs.readFileSync(filePath, "utf8");
  if (expectNoP2p) {
    if (!code.includes("com.mountaincastle47.alderdirect.service")) {
      throw new Error("No-P2P bundle audit failed: missing com.mountaincastle47.alderdirect.service URI");
    }
    if (code.includes("com.mountaincastle47.alder.service")) {
      throw new Error("No-P2P bundle audit failed: unexpected com.mountaincastle47.alder.service URI found");
    }
    const hits = [];
    for (const re of FORBIDDEN_NOP2P_PATTERNS) {
      const m = code.match(re);
      if (m) hits.push(`${re} -> "${m[0]}"`);
    }
    if (hits.length > 0) {
      throw new Error(`No-P2P bundle audit failed! Forbidden patterns found:\n  - ${hits.join("\n  - ")}`);
    }
    console.log(`AUDIT_OK [no-p2p]: Zero P2P/torrent strings found in ${filePath} (${(code.length / 1024).toFixed(1)} KiB)`);
  } else {
    if (!code.includes("com.mountaincastle47.alder.service")) {
      throw new Error("Standard bundle audit failed: missing com.mountaincastle47.alder.service URI");
    }
    console.log(`AUDIT_OK [standard]: Verified standard service URI in ${filePath} (${(code.length / 1024).toFixed(1)} KiB)`);
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isDirectRun) {
  const env = { ...process.env, VITE_NO_P2P: noP2p ? "1" : "0" };
  console.log(`Building flavor: ${noP2p ? "Alder Direct (--no-p2p)" : "Alder (standard)"}`);
  execSync("npx tsc", { stdio: "inherit", env });
  execSync("npx vite build", { stdio: "inherit", env });
  auditBundle(bundlePath, noP2p);
}
