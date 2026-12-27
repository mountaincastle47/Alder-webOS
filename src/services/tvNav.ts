export type TvDirection = "up" | "down" | "left" | "right";

export const WEBOS_KEY = {
  BACK: 461,
  PLAY: 415,
  PAUSE: 19,
  STOP: 413,
  REWIND: 412,
  FAST_FORWARD: 417,
  RED: 403,
  GREEN: 404,
  YELLOW: 405,
  BLUE: 406,
  ENTER: 13,
  ESCAPE: 27,
  BACKSPACE: 8,
  LEFT: 37,
  UP: 38,
  RIGHT: 39,
  DOWN: 40,
};

let lastMainFocus: HTMLElement | null = null;
let lastNavFocus: HTMLElement | null = null;

export function isBackKey(e: KeyboardEvent): boolean {
  return (
    e.keyCode === WEBOS_KEY.BACK ||
    e.keyCode === WEBOS_KEY.ESCAPE ||
    e.key === "Escape" ||
    e.key === "GoBack" ||
    e.key === "Back"
  );
}

export function getDirectionFromEvent(e: KeyboardEvent): TvDirection | null {
  if (e.key === "ArrowUp" || e.keyCode === WEBOS_KEY.UP) return "up";
  if (e.key === "ArrowDown" || e.keyCode === WEBOS_KEY.DOWN) return "down";
  if (e.key === "ArrowLeft" || e.keyCode === WEBOS_KEY.LEFT) return "left";
  if (e.key === "ArrowRight" || e.keyCode === WEBOS_KEY.RIGHT) return "right";
  return null;
}

export function getActiveScopeRoot(): ParentNode {
  return (
    (document.querySelector(".tv-select-menu") as HTMLElement | null) ||
    (document.querySelector(".meta-lang-dropdown-menu") as HTMLElement | null) ||
    (document.querySelector(".lang-dropdown-menu") as HTMLElement | null) ||
    (document.querySelector(".player-drawer") as HTMLElement | null) ||
    (document.querySelector(".modal-card") as HTMLElement | null) ||
    (document.querySelector(".player-root") as HTMLElement | null) ||
    document
  );
}

export function isElementVisible(el: HTMLElement | null): el is HTMLElement {
  if (!el || !el.isConnected) return false;
  if (el.getAttribute("data-tv-ignore") === "true") return false;
  if (el.getAttribute("tabindex") === "-1") return false;
  if ((el as HTMLButtonElement).disabled) return false;
  if (el.offsetParent === null && el.style.position !== "fixed") {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 1 && rect.height > 1;
}

export function getFocusableElements(root: ParentNode = document): HTMLElement[] {
  const selector =
    '[data-focusable="true"], button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const nodes = Array.prototype.slice.call(root.querySelectorAll(selector)) as HTMLElement[];
  return nodes.filter((el) => isElementVisible(el));
}

function recordFocusMemory(el: HTMLElement): void {
  if (el.closest(".top-bar")) {
    lastNavFocus = el;
  } else if (el.closest(".main-content") && !el.closest(".modal-card") && !el.closest(".player-drawer")) {
    lastMainFocus = el;
  }
}

function focusElement(el: HTMLElement, inlineMode: ScrollLogicalPosition = "nearest"): void {
  recordFocusMemory(el);
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
  if (typeof el.scrollIntoView === "function") {
    const inRail = Boolean(el.closest(".rail-scroll"));
    el.scrollIntoView({
      block: inRail ? "center" : "nearest",
      inline: inRail ? "center" : inlineMode,
      behavior: "auto",
    });
  }
}

export function focusInitialInScope(explicitRoot?: ParentNode): boolean {
  const root = explicitRoot || getActiveScopeRoot();
  const candidates = getFocusableElements(root);
  if (candidates.length === 0) return false;

  const auto = candidates.find((el) => el.getAttribute("data-autofocus") === "true");
  if (auto) {
    focusElement(auto);
    return true;
  }
  if (root === document) {
    const main = document.querySelector(".main-content");
    if (main) {
      const mainItems = getFocusableElements(main);
      if (mainItems.length > 0) {
        focusElement(mainItems[0]);
        return true;
      }
    }
  }
  focusElement(candidates[0]);
  return true;
}

function scoreCandidate(cur: DOMRect, cand: DOMRect, dir: TvDirection): number {
  const cx1 = cur.left + cur.width / 2;
  const cy1 = cur.top + cur.height / 2;
  const cx2 = cand.left + cand.width / 2;
  const cy2 = cand.top + cand.height / 2;

  const dx = cx2 - cx1;
  const dy = cy2 - cy1;

  if (dir === "right" && dx <= 4) return Infinity;
  if (dir === "left" && dx >= -4) return Infinity;
  if (dir === "down" && dy <= 4) return Infinity;
  if (dir === "up" && dy >= -4) return Infinity;

  const primary = dir === "left" || dir === "right" ? Math.abs(dx) : Math.abs(dy);
  const secondary = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);

  if (dir === "up" || dir === "down") {
    return primary * 3.0 + secondary * 0.25;
  }
  return primary + secondary * 2.6;
}

export function moveTvFocus(dir: TvDirection): boolean {
  const scope = getActiveScopeRoot();
  const active = document.activeElement as HTMLElement | null;

  // ---- O(1) FAST PATHS (avoids querying 100+ DOM nodes on every keypress on TV SoC!) ----
  if (scope === document && active) {
    const topBar = document.querySelector(".top-bar") as HTMLElement | null;
    if (topBar && topBar.contains(active)) {
      if (dir === "left" || dir === "right") {
        const navItems = Array.prototype.slice.call(topBar.querySelectorAll("button:not([disabled])")) as HTMLElement[];
        const idx = navItems.indexOf(active);
        const nextIdx = dir === "right" ? idx + 1 : idx - 1;
        if (nextIdx >= 0 && nextIdx < navItems.length) {
          focusElement(navItems[nextIdx]);
        }
        return true;
      }
      if (dir === "down") {
        if (lastMainFocus && isElementVisible(lastMainFocus) && !topBar.contains(lastMainFocus)) {
          focusElement(lastMainFocus);
          return true;
        }
        const main = document.querySelector(".main-content");
        if (main) {
          const autoMain = main.querySelector('[data-autofocus="true"]') as HTMLElement | null;
          if (autoMain && isElementVisible(autoMain)) {
            focusElement(autoMain);
            return true;
          }
          const firstMain = getFocusableElements(main)[0];
          if (firstMain) {
            focusElement(firstMain);
            return true;
          }
        }
      }
      return true;
    }

    const rail = active.closest(".rail-scroll") as HTMLElement | null;
    if (rail && (dir === "left" || dir === "right")) {
      const railCards = Array.prototype.slice.call(rail.querySelectorAll(".poster-card")) as HTMLElement[];
      const idx = railCards.indexOf(active);
      if (dir === "right") {
        if (idx >= 0 && idx < railCards.length - 1) {
          focusElement(railCards[idx + 1], "center");
        }
        return true;
      }
      if (dir === "left") {
        if (idx > 0) {
          focusElement(railCards[idx - 1], "center");
        }
        return true;
      }
    }
  }

  // ---- GENERAL GEOMETRIC SEARCH (with viewport culling for speed) ----
  const candidates = getFocusableElements(scope);
  if (candidates.length === 0) return false;

  if (!active || !candidates.includes(active)) {
    return focusInitialInScope(scope);
  }

  recordFocusMemory(active);

  const topBar = scope === document ? (document.querySelector(".top-bar") as HTMLElement | null) : null;
  const inMain = Boolean(scope === document && topBar && !topBar.contains(active));
  const curRail = scope === document ? (active.closest(".rail-scroll") as HTMLElement | null) : null;
  const pool =
    inMain && topBar
      ? candidates.filter((el) => !topBar.contains(el) && (!curRail || (dir !== "up" && dir !== "down") || !curRail.contains(el)))
      : candidates;

  const curRect = active.getBoundingClientRect();
  const minY = curRect.top - 900;
  const maxY = curRect.bottom + 900;
  let bestEl: HTMLElement | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < pool.length; i++) {
    const el = pool[i];
    if (el === active) continue;
    const rect = el.getBoundingClientRect();
    if (scope === document && (rect.bottom < minY || rect.top > maxY)) continue;
    const score = scoreCandidate(curRect, rect, dir);
    if (score < bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }

  if (bestEl) {
    focusElement(bestEl);
    return true;
  }

  if (scope === document && dir === "up" && topBar && !topBar.contains(active)) {
    const activeNav =
      (topBar.querySelector(".top-bar-tab.active") as HTMLElement | null) ||
      (topBar.querySelector(".top-bar-icon-btn.active") as HTMLElement | null) ||
      (lastNavFocus && isElementVisible(lastNavFocus) ? lastNavFocus : null) ||
      (topBar.querySelector("button:not([disabled])") as HTMLElement | null);
    if (activeNav) {
      focusElement(activeNav);
      return true;
    }
  }

  return false;
}

export function installGlobalTvNav(onBack?: () => boolean): () => void {
  const handler = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase() || "";
    const isTextInput = tag === "input" || tag === "textarea";
    const isRangeOrCheck =
      tag === "input" &&
      ["checkbox", "radio", "range", "button", "submit"].includes(
        ((target as HTMLInputElement).type || "").toLowerCase()
      );

    if (isBackKey(e)) {
      if (isTextInput && !isRangeOrCheck && e.keyCode !== WEBOS_KEY.BACK) {
        target?.blur();
        if (onBack && onBack()) {
          e.preventDefault();
        }
        return;
      }
      if (onBack && onBack()) {
        e.preventDefault();
        return;
      }
      return;
    }

    if (e.defaultPrevented) return;

    if (e.key === "Enter" || e.keyCode === WEBOS_KEY.ENTER) {
      if (
        target &&
        target.getAttribute &&
        target.getAttribute("data-focusable") === "true" &&
        tag !== "button" &&
        tag !== "a" &&
        tag !== "input" &&
        tag !== "select" &&
        tag !== "textarea"
      ) {
        target.click();
        e.preventDefault();
        return;
      }
    }

    const dir = getDirectionFromEvent(e);
    if (!dir) return;

    if (isTextInput && !isRangeOrCheck) {
      if (dir === "left" || dir === "right") {
        const inp = target as HTMLInputElement;
        const valLen = (inp.value || "").length;
        const start = inp.selectionStart ?? 0;
        const end = inp.selectionEnd ?? 0;
        if (valLen > 0) {
          if (dir === "left" && (start > 0 || end > 0)) return;
          if (dir === "right" && (start < valLen || end < valLen)) return;
        }
      }
    }

    if (moveTvFocus(dir)) {
      e.preventDefault();
    }
  };

  // Capture-phase guard: never let native <select> mutate its value when navigating Up/Down with a TV remote
  const captureGuard = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && target.tagName && target.tagName.toLowerCase() === "select") {
      const dir = getDirectionFromEvent(e);
      if (dir === "up" || dir === "down") {
        e.preventDefault();
        e.stopPropagation();
        moveTvFocus(dir);
      }
    }
  };

  window.addEventListener("keydown", captureGuard, true);
  window.addEventListener("keydown", handler);
  return () => {
    window.removeEventListener("keydown", captureGuard, true);
    window.removeEventListener("keydown", handler);
  };
}
