import { execSync } from "node:child_process";

const flavors = [
  { name: "standard", env: { ...process.env, VITE_NO_P2P: "0" } },
  { name: "no-p2p", env: { ...process.env, VITE_NO_P2P: "1" } },
];

for (const flavor of flavors) {
  console.log(`\n=== Running Vitest suite [${flavor.name}] ===`);
  execSync("npx vitest run", { stdio: "inherit", env: flavor.env });
}
