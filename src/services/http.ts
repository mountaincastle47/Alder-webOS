export interface HttpResponse {
  status: number;
  body: string;
  contentType?: string;
}

const SERVICE_URI = "luna://com.mountaincastle47.alder.service";

declare global {
  interface Window {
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

export function isWebOS(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.webOS && window.webOS.service && typeof window.webOS.service.request === "function")
  );
}

export function isWebOSRuntime(): boolean {
  if (isWebOS()) return true;
  if (typeof navigator !== "undefined") {
    return /web0s|webos|smarttv/i.test(navigator.userAgent || "");
  }
  return false;
}

function callLunaFetch(
  url: string,
  options?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
    binaryBase64?: boolean;
  }
): Promise<{ status: number; body: string; contentType?: string }> {
  return new Promise((resolve, reject) => {
    const svc = window.webOS?.service;
    if (!svc) {
      reject(new Error("webOS Luna service unavailable"));
      return;
    }
    svc.request(SERVICE_URI, {
      method: "fetch",
      parameters: {
        url,
        method: options?.method ?? "GET",
        headers: options?.headers ?? {},
        body: options?.body,
        timeoutMs: options?.timeoutMs ?? 12000,
        binaryBase64: Boolean(options?.binaryBase64),
      },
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
  }
): Promise<{ status: number; bytes: Uint8Array; contentType?: string }> {
  if (isWebOS()) {
    try {
      const res = await callLunaFetch(url, {
        method: options?.method ?? "GET",
        headers: options?.headers,
        timeoutMs: options?.timeoutMs ?? 12000,
        binaryBase64: true,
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
