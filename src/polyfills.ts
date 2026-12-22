// Polyfills for LG webOS 6.0 (Chromium 79) and older webOS TV browsers.
// Must be imported before any app module.

(function applyPolyfills() {
  if (typeof globalThis === "undefined") {
    var g: any =
      typeof window !== "undefined"
        ? window
        : typeof self !== "undefined"
          ? self
          : typeof global !== "undefined"
            ? global
            : {};
    g.globalThis = g;
  }

  if (typeof (String.prototype as any).replaceAll !== "function") {
    Object.defineProperty(String.prototype, "replaceAll", {
      value: function (search: string | RegExp, replacement: string | ((...args: any[]) => string)) {
        if (search instanceof RegExp) {
          if (!search.global) {
            throw new TypeError("replaceAll must be called with a global RegExp");
          }
          return this.replace(search, replacement as any);
        }
        return this.split(String(search)).join(String(replacement));
      },
      configurable: true,
      writable: true,
    });
  }

  if (typeof (Array.prototype as any).at !== "function") {
    Object.defineProperty(Array.prototype, "at", {
      value: function (index: number) {
        const len = this.length;
        const k = Math.trunc(index) || 0;
        const idx = k >= 0 ? k : len + k;
        if (idx < 0 || idx >= len) return undefined;
        return this[idx];
      },
      configurable: true,
      writable: true,
    });
  }

  if (typeof (Object as any).hasOwn !== "function") {
    Object.defineProperty(Object, "hasOwn", {
      value: function (obj: object, prop: PropertyKey) {
        return Object.prototype.hasOwnProperty.call(obj, prop);
      },
      configurable: true,
      writable: true,
    });
  }
})();

export {};
