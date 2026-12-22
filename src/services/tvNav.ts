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
  if (el.offsetParent === null && window.getComputedStyle(el).position !== "fixed") {
    return false;
  }
  const style = window.getComputedStyle(el);
  if (style.visibility === "hidden" || style.display === "none" || parseFloat(style.opacity || "1") === 0) {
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
  if (el.closest(".nav-rail")) {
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

/**
 * Moves focus to the best initial element inside the topmost active scope
 * (prefers `[data-autofocus="true"]`).
 */
export function focusInitialInScope(explicitRoot?: ParentNode): boolean {
  const root = explicitRoot || getActiveScopeRoot();
  const candidates = getFocusableElements(root);
  if (candidates.length === 0) return false;

  const auto = candidates.find((el) => el.getAttribute("data-autofocus") === "true");
  if (auto) {
    focusElement(auto);
    return true;
  }
  // Prefer main content over nav rail when at page root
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

  // For vertical moves (Up/Down), prioritize the NEXT row strongly over X alignment
  // so left-aligned tabs -> right-aligned setting controls NEVER skip a row!
  if (dir === "up" || dir === "down") {
    return primary * 3.0 + secondary * 0.25;
  }
  return primary + secondary * 2.6;
}

export function moveTvFocus(dir: TvDirection): boolean {
  const scope = getActiveScopeRoot();
  const candidates = getFocusableElements(scope);
  if (candidates.length === 0) return false;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !candidates.includes(active)) {
    return focusInitialInScope(scope);
  }

  recordFocusMemory(active);

  // Zone-aware navigation ONLY when at the main page scope (not inside modal/drawer/dropdown)
  if (scope === document) {
    const navRail = document.querySelector(".nav-rail") as HTMLElement | null;
    const inNav = Boolean(navRail && navRail.contains(active));

    // 1. Inside NavRail: Up/Down stays inside rail, Right restores main content
    if (inNav && navRail) {
      const navItems = getFocusableElements(navRail);
      const navIdx = navItems.indexOf(active);
      if (dir === "up" && navIdx > 0) {
        focusElement(navItems[navIdx - 1]);
        return true;
      }
      if (dir === "down" && navIdx >= 0 && navIdx < navItems.length - 1) {
        focusElement(navItems[navIdx + 1]);
        return true;
      }
      if (dir === "right") {
        if (lastMainFocus && isElementVisible(lastMainFocus) && !navRail.contains(lastMainFocus)) {
          focusElement(lastMainFocus);
          return true;
        }
        const main = document.querySelector(".main-content");
        if (main) {
          const mainItems = getFocusableElements(main);
          if (mainItems.length > 0) {
            focusElement(mainItems[0]);
            return true;
          }
        }
      }
      if (dir === "left" || dir === "up" || dir === "down") {
        return true; // clamp cleanly inside nav rail
      }
    }

    // 2. Inside a horizontal poster rail (.rail-scroll)
    const rail = active.closest(".rail-scroll") as HTMLElement | null;
    if (rail) {
      const railItems = getFocusableElements(rail);
      const idx = railItems.indexOf(active);
      if (dir === "right") {
        if (idx >= 0 && idx < railItems.length - 1) {
          focusElement(railItems[idx + 1], "center");
          return true;
        }
        return true; // stop cleanly at right edge of rail
      }
      if (dir === "left") {
        if (idx > 0) {
          focusElement(railItems[idx - 1], "center");
          return true;
        }
        // Pressing Left on first card jumps smoothly into NavRail!
        if (navRail) {
          const activeNav =
            (navRail.querySelector(".nav-btn.active") as HTMLElement | null) ||
            (lastNavFocus && isElementVisible(lastNavFocus) ? lastNavFocus : null) ||
            getFocusableElements(navRail)[0];
          if (activeNav) {
            focusElement(activeNav);
            return true;
          }
        }
        return true;
      }
      // Pressing Up/Down NEVER picks another card in the same horizontal rail!
      const curRect = active.getBoundingClientRect();
      let bestEl: HTMLElement | null = null;
      let bestScore = Infinity;
      for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i];
        if (el === active || rail.contains(el) || (navRail && navRail.contains(el))) continue;
        const score = scoreCandidate(curRect, el.getBoundingClientRect(), dir);
        if (score < bestScore) {
          bestScore = score;
          bestEl = el;
        }
      }
      if (bestEl) {
        focusElement(bestEl);
        return true;
      }
      return true;
    }
  }

  // 3. Geometric nearest-neighbor inside current scope.
  // When in .main-content at page scope, NEVER let Up/Down escape into .nav-rail!
  const navRail = scope === document ? (document.querySelector(".nav-rail") as HTMLElement | null) : null;
  const inMain = Boolean(scope === document && navRail && !navRail.contains(active));
  const pool =
    inMain && (dir === "up" || dir === "down") && navRail
      ? candidates.filter((el) => !navRail.contains(el))
      : candidates;

  const curRect = active.getBoundingClientRect();
  let bestEl: HTMLElement | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < pool.length; i++) {
    const el = pool[i];
    if (el === active) continue;
    const score = scoreCandidate(curRect, el.getBoundingClientRect(), dir);
    if (score < bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }

  if (bestEl) {
    focusElement(bestEl);
    return true;
  }

  // If moving Left from leftmost item in main content with nothing to its left, jump into NavRail
  if (scope === document && dir === "left" && navRail && !navRail.contains(active)) {
    const activeNav =
      (navRail.querySelector(".nav-btn.active") as HTMLElement | null) ||
      (lastNavFocus && isElementVisible(lastNavFocus) ? lastNavFocus : null) ||
      getFocusableElements(navRail)[0];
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

    // Enter activates non-native focusable elements (poster cards, episode cards, source rows)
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

    // Inside a text input: Up/Down ALWAYS escapes the input so TV users never get trapped!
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

  window.addEventListener("keydown", handler);
  return () => window.removeEventListener("keydown", handler);
}
