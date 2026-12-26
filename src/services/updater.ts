import { fetchJson } from "./http";

export const CURRENT_VERSION = __APP_VERSION__;
const REPO = "mountaincastle47/Alder-webOS";
const IPK_PREFIX = __NO_P2P__
  ? "com.mountaincastle47.alderdirect_"
  : "com.mountaincastle47.alder_";

export interface UpdateCheckResult {
  hasUpdate: boolean;
  latestVersion: string;
  currentVersion: string;
  releaseUrl: string;
  ipkUrl?: string;
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va !== vb) return va - vb;
  }
  return 0;
}

export async function checkForUpdate(): Promise<UpdateCheckResult> {
  const data = await fetchJson<any>(`https://api.github.com/repos/${REPO}/releases/latest`, {
    timeoutMs: 6000,
    headers: { Accept: "application/vnd.github+json" },
  });
  const tag = String(data?.tag_name || CURRENT_VERSION).replace(/^v/i, "");
  const assets: any[] = Array.isArray(data?.assets) ? data.assets : [];
  const ipkAsset = assets.find((a) => {
    const name = String(a?.name || "");
    return name.startsWith(IPK_PREFIX) && name.endsWith(".ipk");
  });
  return {
    hasUpdate: compareSemver(tag, CURRENT_VERSION) > 0,
    latestVersion: tag,
    currentVersion: CURRENT_VERSION,
    releaseUrl: String(data?.html_url || `https://github.com/${REPO}/releases`),
    ipkUrl: ipkAsset ? String(ipkAsset.browser_download_url) : undefined,
  };
}
