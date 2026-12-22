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
};

export function isBackKey(e: KeyboardEvent): boolean {
  return (
    e.keyCode === WEBOS_KEY.BACK ||
    e.keyCode === WEBOS_KEY.ESCAPE ||
    e.key === "Escape" ||
    e.key === "GoBack" ||
    e.key === "Back"
  );
}

function getFocusableElements(root: ParentNode = document): HTMLElement[] {
  const selector =
    '[data-focusable="true"], button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const nodes = Array.prototype.slice.call(root.querySelectorAll(selector)) as HTMLElement[];
  return nodes.filter((el) => {
    if (!el || el.offsetParent === null) return false;
    const style = window.getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none" || parseFloat(style.opacity || "1") === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

function scoreCandidate(
  cur: DOMRect,
  cand: DOMRect,
  dir: TvDirection
): number {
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

  // Favor elements aligned on the same row/column
  return primary + secondary * 2.2;
}

export function moveTvFocus(dir: TvDirection): boolean {
  const active = document.activeElement as HTMLElement | null;
  // Scope to topmost modal/overlay if open
  const modalRoot =
    (document.querySelector(".player-drawer") as HTMLElement | null) ||
    (document.querySelector(".modal-card") as HTMLElement | null) ||
    (document.querySelector(".player-root") as HTMLElement | null) ||
    document;

  const candidates = getFocusableElements(modalRoot);
  if (candidates.length === 0) return false;

  if (!active || !candidates.includes(active)) {
    candidates[0].focus();
    candidates[0].scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  }

  const curRect = active.getBoundingClientRect();
  let bestEl: HTMLElement | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i];
    if (el === active) continue;
    const score = scoreCandidate(curRect, el.getBoundingClientRect(), dir);
    if (score < bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }

  if (bestEl) {
    bestEl.focus();
    if (typeof bestEl.scrollIntoView === "function") {
      bestEl.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    return true;
  }
  return false;
}

export function installGlobalTvNav(onBack?: () => boolean): () => void {
  const handler = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName?.toLowerCase() || "";
    const isTextInput = tag === "input" || tag === "textarea";

    if (isBackKey(e)) {
      if (isTextInput && e.keyCode !== WEBOS_KEY.BACK) {
        target?.blur();
        e.preventDefault();
        return;
      }
      if (onBack && onBack()) {
        e.preventDefault();
        return;
      }
      return;
    }

    // Don't hijack arrow keys inside active text input or when player overlay handles them
    if (isTextInput && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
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

    if (e.key === "ArrowUp") {
      if (moveTvFocus("up")) e.preventDefault();
    } else if (e.key === "ArrowDown") {
      if (moveTvFocus("down")) e.preventDefault();
    } else if (e.key === "ArrowLeft") {
      if (moveTvFocus("left")) e.preventDefault();
    } else if (e.key === "ArrowRight") {
      if (moveTvFocus("right")) e.preventDefault();
    }
  };

  window.addEventListener("keydown", handler);
  return () => window.removeEventListener("keydown", handler);
}
