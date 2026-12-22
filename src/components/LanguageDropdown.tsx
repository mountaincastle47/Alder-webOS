import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, X } from "lucide-react";
import { useI18n } from "../services/i18n";
import {
  formatLangPrefsLabel,
  getLanguageDisplayName,
  parseLangPrefs,
  serializeLangPrefs,
  WORLD_LANGUAGES,
} from "../services/languages";
import { focusInitialInScope, isBackKey } from "../services/tvNav";

interface Props {
  value: string;
  onChange: (serializedCsv: string) => void;
}

export const LanguageDropdown: React.FC<Props> = ({ value, onChange }) => {
  const { lang: appLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedCodes = useMemo(() => parseLangPrefs(value), [value]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      const menu = containerRef.current?.querySelector(".lang-dropdown-menu");
      if (menu) focusInitialInScope(menu);
    }, 25);
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (isBackKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        window.setTimeout(() => triggerRef.current?.focus(), 10);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? WORLD_LANGUAGES.filter(
          (l) =>
            l.name.toLowerCase().includes(q) ||
            l.koName.toLowerCase().includes(q) ||
            l.code.toLowerCase().includes(q) ||
            l.iso3.toLowerCase().includes(q)
        )
      : WORLD_LANGUAGES;
    return [...list].sort((a, b) => {
      const ia = selectedCodes.indexOf(a.code);
      const ib = selectedCodes.indexOf(b.code);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return getLanguageDisplayName(a, appLang).localeCompare(getLanguageDisplayName(b, appLang));
    });
  }, [query, selectedCodes, appLang]);

  const addCode = (code: string) => {
    if (selectedCodes.includes(code)) return;
    onChange(serializeLangPrefs([...selectedCodes, code]));
    window.requestAnimationFrame(() => {
      const btn = listRef.current?.querySelector(
        `[data-lang-action="up-${code}"]:not([disabled]), [data-lang-action="down-${code}"]:not([disabled]), [data-lang-action="main-${code}"]`
      ) as HTMLElement | null;
      if (btn) btn.focus();
    });
  };

  const removeCode = (code: string) => {
    if (selectedCodes.length <= 1) return;
    onChange(serializeLangPrefs(selectedCodes.filter((c) => c !== code)));
    window.requestAnimationFrame(() => {
      const first = listRef.current?.querySelector("button:not([disabled])") as HTMLElement | null;
      if (first) first.focus();
    });
  };

  const moveCode = (code: string, delta: -1 | 1) => {
    const idx = selectedCodes.indexOf(code);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= selectedCodes.length) return;
    const next = [...selectedCodes];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(serializeLangPrefs(next));
    // Keep focus on the same language's arrow button so user can press OK repeatedly!
    const preferredAction = delta === -1 ? `up-${code}` : `down-${code}`;
    const fallbackAction = delta === -1 ? `down-${code}` : `up-${code}`;
    window.requestAnimationFrame(() => {
      const targetBtn = listRef.current?.querySelector(
        `[data-lang-action="${preferredAction}"]:not([disabled]), [data-lang-action="${fallbackAction}"]:not([disabled])`
      ) as HTMLElement | null;
      if (targetBtn) targetBtn.focus();
    });
  };

  return (
    <div ref={containerRef} style={{ position: "relative", minWidth: 260 }}>
      <button
        ref={triggerRef}
        type="button"
        className="select-field"
        onClick={() => setOpen((o) => !o)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          textAlign: "left",
          cursor: "pointer",
          borderRadius: 20,
          padding: "8px 16px",
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginRight: 10 }}>
          {formatLangPrefsLabel(value, appLang)}
        </span>
        {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>

      {open && (
        <div
          className="lang-dropdown-menu"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 6px)",
            width: 320,
            background: "#0d0d10",
            border: "1px solid var(--border-strong)",
            borderRadius: 12,
            boxShadow: "0 12px 32px rgba(0,0,0,0.78)",
            zIndex: 60,
            overflow: "hidden",
          }}
        >
          <div style={{ padding: 8, borderBottom: "1px solid var(--border)" }}>
            <input
              className="input-field"
              style={{ width: "100%", padding: "7px 10px", fontSize: 13 }}
              placeholder={t("sub.lang_search")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div ref={listRef} style={{ maxHeight: 300, overflowY: "auto" }}>
            {filtered.map((lang) => {
              const selIdx = selectedCodes.indexOf(lang.code);
              const selected = selIdx !== -1;
              const displayName = getLanguageDisplayName(lang, appLang);
              return (
                <div
                  key={lang.code}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "4px 8px",
                    background: selected ? "rgba(88, 63, 148, 0.52)" : "transparent",
                    borderBottom: "1px solid rgba(255,255,255,0.04)",
                  }}
                >
                  <button
                    type="button"
                    data-lang-action={`main-${lang.code}`}
                    onClick={() => {
                      if (!selected) {
                        addCode(lang.code);
                      } else {
                        // Never accidentally delete a selected language when pressing Enter on its name!
                        const upBtn = listRef.current?.querySelector(
                          `[data-lang-action="up-${lang.code}"]:not([disabled]), [data-lang-action="down-${lang.code}"]:not([disabled])`
                        ) as HTMLElement | null;
                        if (upBtn) upBtn.focus();
                      }
                    }}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      alignItems: "center",
                      background: "transparent",
                      border: "none",
                      borderRadius: 8,
                      color: "#fff",
                      fontSize: 14,
                      fontWeight: selected ? 600 : 400,
                      padding: "7px 8px",
                      marginRight: 6,
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    {selected && (
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          color: "rgba(255,255,255,0.8)",
                          minWidth: 26,
                          marginRight: 6,
                          flexShrink: 0,
                        }}
                      >
                        #{selIdx + 1}
                      </span>
                    )}
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {displayName}
                    </span>
                  </button>

                  {selected && (
                    <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
                      <button
                        type="button"
                        data-lang-action={`up-${lang.code}`}
                        aria-label={`${displayName} ${t("common.move_up")}`}
                        disabled={selIdx === 0}
                        onClick={() => moveCode(lang.code, -1)}
                        style={{
                          background: "rgba(255,255,255,0.14)",
                          border: "none",
                          borderRadius: 7,
                          color: "#fff",
                          padding: 6,
                          marginRight: 4,
                          cursor: selIdx === 0 ? "default" : "pointer",
                          opacity: selIdx === 0 ? 0.25 : 1,
                          display: "inline-flex",
                        }}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        data-lang-action={`down-${lang.code}`}
                        aria-label={`${displayName} ${t("common.move_down")}`}
                        disabled={selIdx === selectedCodes.length - 1}
                        onClick={() => moveCode(lang.code, 1)}
                        style={{
                          background: "rgba(255,255,255,0.14)",
                          border: "none",
                          borderRadius: 7,
                          color: "#fff",
                          padding: 6,
                          marginRight: 4,
                          cursor: selIdx === selectedCodes.length - 1 ? "default" : "pointer",
                          opacity: selIdx === selectedCodes.length - 1 ? 0.25 : 1,
                          display: "inline-flex",
                        }}
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        data-lang-action={`rm-${lang.code}`}
                        aria-label={`${displayName} ${t("common.remove")}`}
                        disabled={selectedCodes.length <= 1}
                        onClick={() => removeCode(lang.code)}
                        style={{
                          background: "rgba(248,113,113,0.18)",
                          border: "none",
                          borderRadius: 7,
                          color: "#fca5a5",
                          padding: 6,
                          cursor: selectedCodes.length <= 1 ? "default" : "pointer",
                          opacity: selectedCodes.length <= 1 ? 0.25 : 1,
                          display: "inline-flex",
                        }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
