export interface HttpResponse {
  status: number;
  body: string;
  contentType?: string;
}

export interface OpenSubtitlesHashResult {
  hash: string;
  size: number;
  corsAllowed?: boolean;
}

const SERVICE_URI = __NO_P2P__
  ? "luna://com.mountaincastle47.alderdirect.service"
  : "luna://com.mountaincastle47.alder.service";

interface PalmServiceBridgeInstance {
  onservicecallback: ((msg: string) => void) | null;
  call: (uri: string, payload: string) => void;
  cancel?: () => void;
}

declare global {
  interface Window {
    PalmServiceBridge?: new () => PalmServiceBridgeInstance;
    WebOSServiceBridge?: new () => PalmServiceBridgeInstance;
    PalmSystem?: {
      platformBack?: () => void;
    };
    webOS?: {
      service?: {
        request: (
          uri: string,
          params: {
            method: string;
            parameters?: Record<string, any>;
            onSuccess?: (res: any) => void;
            onFailure?: (err: any) => void;
          }
        ) => any;
      };
      platformBack?: () => void;
    };
  }
}

export function getServiceBridgeCtor(): (new () => PalmServiceBridgeInstance) | null {
  if (typeof window === "undefined") return null;
  return window.PalmServiceBridge || window.WebOSServiceBridge || null;
}

export function isWebOS(): boolean {
  if (typeof window === "undefined") return false;
  if (getServiceBridgeCtor()) return true;
  return Boolean(window.webOS && window.webOS.service && typeof window.webOS.service.request === "function");
}

export function isWebOSRuntime(): boolean {
  if (isWebOS()) return true;
  if (typeof navigator !== "undefined") {
    return /web0s|webos|smarttv/i.test(navigator.userAgent || "");
  }
  return false;
}

export function platformBack(): boolean {
  if (typeof window === "undefined") return false;
  if (window.webOS && typeof window.webOS.platformBack === "function") {
    window.webOS.platformBack();
    return true;
  }
  if (window.PalmSystem && typeof window.PalmSystem.platformBack === "function") {
    window.PalmSystem.platformBack();
    return true;
  }
  return false;
}

/**
 * Calls the bundled Luna service using direct PalmServiceBridge / WebOSServiceBridge
 * first (no webOSTV.js dependency required on LG webOS 6.0 / HU710PB-GL), falling back
 * to window.webOS.service.request if present.
 */
export function callLunaFetch(
  url: string,
  options?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
    binaryBase64?: boolean;
    unpackSubtitle?: boolean;
  }
): Promise<{ status: number; body: string; contentType?: string }> {
  const params = {
    url,
    method: options?.method ?? "GET",
    headers: options?.headers ?? {},
    body: options?.body,
    timeoutMs: options?.timeoutMs ?? 12000,
    binaryBase64: Boolean(options?.binaryBase64),
    unpackSubtitle: Boolean(options?.unpackSubtitle),
  };

  const Bridge = getServiceBridgeCtor();
  if (Bridge) {
    return new Promise((resolve, reject) => {
      const bridge = new Bridge();
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          if (typeof bridge.cancel === "function") bridge.cancel();
        } catch {
          // ignore
        }
        reject(new Error("Luna fetch timeout"));
      }, (options?.timeoutMs ?? 12000) + 2500);

      bridge.onservicecallback = (msg: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        let res: any;
        try {
          res = JSON.parse(msg);
        } catch {
          reject(new Error("Invalid JSON from Luna service"));
          return;
        }
        if (res && res.returnValue) {
          resolve({
            status: typeof res.status === "number" ? res.status : 0,
            body: typeof res.body === "string" ? res.body : "",
            contentType: typeof res.contentType === "string" ? res.contentType : "",
          });
        } else {
          reject(new Error((res && res.errorText) || "Luna fetch failed"));
        }
      };

      try {
        bridge.call(`${SERVICE_URI}/fetch`, JSON.stringify(params));
      } catch (err: any) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error((err && err.message) || "PalmServiceBridge call failed"));
        }
      }
    });
  }

  return new Promise((resolve, reject) => {
    const svc = window.webOS?.service;
    if (!svc) {
      reject(new Error("webOS Luna service unavailable"));
      return;
    }
    svc.request(SERVICE_URI, {
      method: "fetch",
      parameters: params,
      onSuccess: (res: any) => {
        if (res && res.returnValue) {
          resolve({
            status: typeof res.status === "number" ? res.status : 0,
            body: typeof res.body === "string" ? res.body : "",
            contentType: typeof res.contentType === "string" ? res.contentType : "",
          });
        } else {
          reject(new Error(res?.errorText || "Luna fetch failed"));
        }
      },
      onFailure: (err: any) => {
        reject(new Error(err?.errorText || err?.message || "Luna service error"));
      },
    });
  });
}

export function callLunaOpenSubHash(
  url: string,
  options?: {
    headers?: Record<string, string>;
    timeoutMs?: number;
  }
): Promise<OpenSubtitlesHashResult> {
  const params = {
    url,
    headers: options?.headers ?? {},
    timeoutMs: options?.timeoutMs ?? 2500,
  };

  const Bridge = getServiceBridgeCtor();
  if (Bridge) {
    return new Promise((resolve, reject) => {
      const bridge = new Bridge();
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          if (typeof bridge.cancel === "function") bridge.cancel();
        } catch {
          // ignore
        }
        reject(new Error("Luna opensubHash timeout"));
      }, (options?.timeoutMs ?? 2500) + 1500);

      bridge.onservicecallback = (msg: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        let res: any;
        try {
          res = JSON.parse(msg);
        } catch {
          reject(new Error("Invalid JSON from Luna opensubHash"));
          return;
        }
        if (res && res.returnValue && typeof res.hash === "string" && typeof res.size === "number") {
          resolve({
            hash: res.hash,
            size: res.size,
            corsAllowed: Boolean(res.corsAllowed),
          });
        } else {
          reject(new Error((res && res.errorText) || "Luna opensubHash failed"));
        }
      };

      try {
        bridge.call(`${SERVICE_URI}/opensubHash`, JSON.stringify(params));
      } catch (err: any) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error((err && err.message) || "PalmServiceBridge call failed"));
        }
      }
    });
  }

  return new Promise((resolve, reject) => {
    const svc = window.webOS?.service;
    if (!svc) {
      reject(new Error("webOS Luna service unavailable"));
      return;
    }
    svc.request(SERVICE_URI, {
      method: "opensubHash",
      parameters: params,
      onSuccess: (res: any) => {
        if (res && res.returnValue && typeof res.hash === "string" && typeof res.size === "number") {
          resolve({
            hash: res.hash,
            size: res.size,
            corsAllowed: Boolean(res.corsAllowed),
          });
        } else {
          reject(new Error(res?.errorText || "Luna opensubHash failed"));
        }
      },
      onFailure: (err: any) => {
        reject(new Error(err?.errorText || err?.message || "Luna opensubHash error"));
      },
    });
  });
}

function computeOsHashBrowser(totalSize: number, head: Uint8Array, tail: Uint8Array): string {
  const chunk = 65536;
  let lo = totalSize >>> 0;
  let hi = Math.floor(totalSize / 4294967296) >>> 0;
  const addChunk = (buf: Uint8Array) => {
    const limit = Math.min(chunk, buf.length) - (Math.min(chunk, buf.length) % 8);
    for (let i = 0; i < limit; i += 8) {
      const clo = (buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16) | (buf[i + 3] << 24)) >>> 0;
      const chi = (buf[i + 4] | (buf[i + 5] << 8) | (buf[i + 6] << 16) | (buf[i + 7] << 24)) >>> 0;
      const nlo = lo + clo;
      const carry = nlo >= 4294967296 ? 1 : 0;
      lo = nlo >>> 0;
      hi = (hi + chi + carry) >>> 0;
    }
  };
  addChunk(head);
  addChunk(tail);
  return hi.toString(16).padStart(8, "0") + lo.toString(16).padStart(8, "0");
}

function parseContentRangeTotal(cr: string | null): number | null {
  if (!cr) return null;
  const slash = cr.lastIndexOf("/");
  if (slash === -1) return null;
  const tail = cr.slice(slash + 1).trim();
  if (!tail || tail === "*") return null;
  const n = parseInt(tail, 10);
  return n > 0 && Number.isFinite(n) ? n : null;
}

export async function computeOpenSubtitlesHash(
  url: string,
  options?: {
    headers?: Record<string, string>;
    timeoutMs?: number;
  }
): Promise<OpenSubtitlesHashResult | null> {
  if (!url || (!url.startsWith("http://") && !url.startsWith("https://"))) {
    return null;
  }
  const timeoutMs = options?.timeoutMs ?? 2500;
  if (isWebOS()) {
    try {
      return await callLunaOpenSubHash(url, { headers: options?.headers, timeoutMs });
    } catch {
      // Fallback to direct browser Range fetch below
    }
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const headRes = await fetch(url, {
      method: "GET",
      headers: { ...(options?.headers || {}), Range: "bytes=0-65535" },
      signal: controller ? controller.signal : undefined,
    });
    if (headRes.status !== 206) return null;
    const totalSize = parseContentRangeTotal(headRes.headers.get("content-range"));
    if (!totalSize || totalSize < 131072) return null;
    const headBuf = new Uint8Array(await headRes.arrayBuffer());
    if (headBuf.length < 65536) return null;

    const tailStart = totalSize - 65536;
    const tailEnd = totalSize - 1;
    const tailUrl = headRes.url || url;
    const tailRes = await fetch(tailUrl, {
      method: "GET",
      headers: { ...(options?.headers || {}), Range: `bytes=${tailStart}-${tailEnd}` },
      signal: controller ? controller.signal : undefined,
    });
    if (tailRes.status !== 206) return null;
    const tailBuf = new Uint8Array(await tailRes.arrayBuffer());
    if (tailBuf.length < 65536) return null;

    const corsAllowed = (headRes.headers.get("access-control-allow-origin") || "").trim() === "*";
    return {
      hash: computeOsHashBrowser(totalSize, headBuf.subarray(0, 65536), tailBuf.subarray(0, 65536)),
      size: totalSize,
      corsAllowed,
    };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export async function nativeFetch(
  url: string,
  options?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  }
): Promise<HttpResponse> {
  if (isWebOS()) {
    try {
      return await callLunaFetch(url, options);
    } catch {
      // Fallback to direct browser fetch if Luna service is unavailable
    }
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeout = options?.timeoutMs ?? 12000;
  let timer: any = null;
  if (controller) {
    timer = setTimeout(() => controller.abort(), timeout);
  }
  try {
    const res = await fetch(url, {
      method: options?.method ?? "GET",
      headers: options?.headers,
      body: options?.body,
      signal: controller ? controller.signal : undefined,
    });
    return {
      status: res.status,
      body: await res.text(),
      contentType: res.headers.get("content-type") || "",
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function nativeFetchBytes(
  url: string,
  options?: {
    method?: string;
    headers?: Record<string, string>;
    timeoutMs?: number;
    unpackSubtitle?: boolean;
  }
): Promise<{ status: number; bytes: Uint8Array; contentType?: string }> {
  if (isWebOS()) {
    try {
      const res = await callLunaFetch(url, {
        method: options?.method ?? "GET",
        headers: options?.headers,
        timeoutMs: options?.timeoutMs ?? 12000,
        binaryBase64: true,
        unpackSubtitle: options?.unpackSubtitle,
      });
      return {
        status: res.status,
        bytes: base64ToBytes(res.body),
        contentType: res.contentType,
      };
    } catch {
      // Fallback to browser fetch
    }
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeout = options?.timeoutMs ?? 12000;
  let timer: any = null;
  if (controller) {
    timer = setTimeout(() => controller.abort(), timeout);
  }
  try {
    const res = await fetch(url, {
      method: options?.method ?? "GET",
      headers: options?.headers,
      signal: controller ? controller.signal : undefined,
    });
    const buf = await res.arrayBuffer();
    return {
      status: res.status,
      bytes: new Uint8Array(buf),
      contentType: res.headers.get("content-type") || "",
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchJson<T = any>(
  url: string,
  options?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  }
): Promise<T> {
  const res = await nativeFetch(url, options);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return JSON.parse(res.body) as T;
}
