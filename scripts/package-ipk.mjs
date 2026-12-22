import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = process.cwd();
const distDir = path.join(root, "dist");
const webosDir = path.join(root, "webos");
const serviceDir = path.join(root, "services", "com.mountaincastle47.alder.service");
const releaseDir = path.join(root, "release");

if (!fs.existsSync(distDir)) {
  throw new Error("dist/ does not exist. Run npm run build first.");
}

for (const file of ["appinfo.json", "icon.png", "largeIcon.png", "splashBackground.png"]) {
  const src = path.join(webosDir, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing ${src}. Run npm run icons first.`);
  }
  fs.copyFileSync(src, path.join(distDir, file));
}

fs.mkdirSync(releaseDir, { recursive: true });
for (const f of fs.readdirSync(releaseDir)) {
  if (f.endsWith(".ipk")) fs.unlinkSync(path.join(releaseDir, f));
}

const cmd = `npx ares-package "${distDir}" "${serviceDir}" -o "${releaseDir}"`;
console.log("Running:", cmd);
execSync(cmd, { stdio: "inherit" });

const ipks = fs.readdirSync(releaseDir).filter((f) => f.endsWith(".ipk"));
if (ipks.length === 0) {
  throw new Error("ares-package did not produce an .ipk file.");
}
const ipkPath = path.join(releaseDir, ipks[0]);
const stat = fs.statSync(ipkPath);
if (stat.size < 1024) {
  throw new Error(`Generated .ipk is unexpectedly small (${stat.size} bytes).`);
}
console.log(`Packaged: ${ipkPath} (${(stat.size / 1024).toFixed(1)} KiB)`);
