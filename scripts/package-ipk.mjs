import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, execSync } from "node:child_process";
import { auditBundle } from "./build-flavor.mjs";

const args = process.argv.slice(2);
const noP2p = args.includes("--no-p2p") || process.env.VITE_NO_P2P === "1";
const skipBuild = args.includes("--skip-build");

const root = process.cwd();
const distDir = path.join(root, "dist");
const webosDir = path.join(root, "webos");
const baseServiceDir = path.join(root, "services", "com.mountaincastle47.alder.service");
const releaseDir = path.join(root, "release");

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const baseAppInfo = JSON.parse(fs.readFileSync(path.join(webosDir, "appinfo.json"), "utf8"));

const appId = noP2p ? "com.mountaincastle47.alderdirect" : "com.mountaincastle47.alder";
const appTitle = noP2p ? "Alder Direct" : "Alder";
const serviceId = `${appId}.service`;
const ipkPrefix = `${appId}_`;

if (!skipBuild) {
  execFileSync(process.execPath, [path.join(root, "scripts", "generate-icons.mjs")], {
    stdio: "inherit",
  });
  const buildArgs = [path.join(root, "scripts", "build-flavor.mjs")];
  if (noP2p) buildArgs.push("--no-p2p");
  execFileSync(process.execPath, buildArgs, {
    stdio: "inherit",
    env: { ...process.env, VITE_NO_P2P: noP2p ? "1" : "0" },
  });
}

if (!fs.existsSync(distDir)) {
  throw new Error("dist/ does not exist. Run npm run build first.");
}

// Re-audit built bundle right before packaging
auditBundle(path.join(distDir, "assets", "alder.js"), noP2p);

// Copy static icon/splash assets and write flavor-specific dist/appinfo.json
for (const file of ["icon.png", "largeIcon.png", "splashBackground.png"]) {
  const src = path.join(webosDir, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing ${src}. Run npm run icons first.`);
  }
  fs.copyFileSync(src, path.join(distDir, file));
}

const flavorAppInfo = {
  ...baseAppInfo,
  id: appId,
  version: pkg.version,
  title: appTitle,
};
fs.writeFileSync(path.join(distDir, "appinfo.json"), JSON.stringify(flavorAppInfo, null, 2) + "\n", "utf8");

// Stage flavor-specific Luna service directory in temp without mutating tracked files
const stageRoot = path.join(os.tmpdir(), `alder-webos-svc-${noP2p ? "nop2p" : "std"}`);
const stagedServiceDir = path.join(stageRoot, serviceId);
fs.rmSync(stageRoot, { recursive: true, force: true });
fs.mkdirSync(stagedServiceDir, { recursive: true });

try {
  const svcPkg = JSON.parse(fs.readFileSync(path.join(baseServiceDir, "package.json"), "utf8"));
  svcPkg.name = serviceId;
  svcPkg.version = pkg.version;
  fs.writeFileSync(path.join(stagedServiceDir, "package.json"), JSON.stringify(svcPkg, null, 2) + "\n", "utf8");

  const svcJson = JSON.parse(fs.readFileSync(path.join(baseServiceDir, "services.json"), "utf8"));
  svcJson.id = serviceId;
  svcJson.description = `${appTitle} CORS-free HTTP proxy service for Stremio addons and subtitles`;
  svcJson.services = [{ name: serviceId }];
  fs.writeFileSync(path.join(stagedServiceDir, "services.json"), JSON.stringify(svcJson, null, 2) + "\n", "utf8");

  const svcJs = fs
    .readFileSync(path.join(baseServiceDir, "service.js"), "utf8")
    .replace(/"com\.mountaincastle47\.alder\.service"/g, `"${serviceId}"`);
  const stagedSvcJsPath = path.join(stagedServiceDir, "service.js");
  fs.writeFileSync(stagedSvcJsPath, svcJs, "utf8");
  execFileSync(process.execPath, ["--check", stagedSvcJsPath]);

  fs.mkdirSync(releaseDir, { recursive: true });
  for (const f of fs.readdirSync(releaseDir)) {
    if (f.startsWith(ipkPrefix) && f.endsWith(".ipk")) {
      fs.unlinkSync(path.join(releaseDir, f));
    }
  }

  const cmd = `npx ares-package "${distDir}" "${stagedServiceDir}" -o "${releaseDir}"`;
  console.log("Running:", cmd);
  execSync(cmd, { stdio: "inherit" });

  const expectedIpk = `${appId}_${pkg.version}_all.ipk`;
  const ipkPath = path.join(releaseDir, expectedIpk);
  if (!fs.existsSync(ipkPath)) {
    const found = fs.readdirSync(releaseDir).filter((f) => f.startsWith(ipkPrefix) && f.endsWith(".ipk"));
    throw new Error(`Expected ${expectedIpk} not found. Matching files: ${found.join(", ") || "none"}`);
  }
  const stat = fs.statSync(ipkPath);
  if (stat.size < 1024) {
    throw new Error(`Generated .ipk is unexpectedly small (${stat.size} bytes).`);
  }
  console.log(`Packaged: ${ipkPath} (${(stat.size / 1024).toFixed(1)} KiB)`);
} finally {
  fs.rmSync(stageRoot, { recursive: true, force: true });
}
