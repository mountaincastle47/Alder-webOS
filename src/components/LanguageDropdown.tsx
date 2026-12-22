import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp } from "lucide-react";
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

  const selectedCodes = useMemo(() => parseLangPrefs(value), [value]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      const menu = containerRef.current?.querySelector(".lang-dropdown-menu");
      if (menu) focusInitialInScope(menu);
    }, 30);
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

  const toggleCode = (code: string) => {
    if (selectedCodes.includes(code)) {
      if (selectedCodes.length === 1) return;
      onChange(serializeLangPrefs(selectedCodes.filter((c) => c !== code)));
    } else {
      onChange(serializeLangPrefs([...selectedCodes, code]));
    }
  };

  const moveCode = (code: string, delta: -1 | 1) => {
    const idx = selectedCodes.indexOf(code);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= selectedCodes.length) return;
    const next = [...selectedCodes];
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(serializeLangPrefs(next));
  };

  return (
    <div ref={containerRef} style={{ position: "relative", minWidth: 250 }}>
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
            width: 290,
            background: "#0d0d10",
            border: "1px solid var(--border-strong)",
            borderRadius: 12,
            boxShadow: "0 16px 40px rgba(0,0,0,0.75)",
            zIndex: 60,
            overflow: "hidden",
          }}
        >
          <div style={{ padding: 8, borderBottom: "1px solid var(--border)" }}>
            <input
              className="input-field"
              style={{ width: "100%", padding: "6px 10px", fontSize: 12.5 }}
              placeholder={t("sub.lang_search")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div style={{ maxHeight: 280, overflowY: "auto" }}>
            {filtered.map((lang) => {
              const selIdx = selectedCodes.indexOf(lang.code);
              const selected = selIdx !== -1;
              const displayName = getLanguageDisplayName(lang, appLang);
              return (
                <div
                  key={lang.code}
                  role="button"
                  tabIndex={0}
                  data-focusable="true"
                  onClick={() => toggleCode(lang.code)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      toggleCode(lang.code);
                    }
                  }}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "8px 10px 8px 14px",
                    background: selected ? "rgba(88, 63, 148, 0.55)" : "transparent",
                    color: "#fff",
                    fontSize: 13.5,
                    fontWeight: selected ? 600 : 400,
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", minWidth: 0, marginRight: 8 }}>
                    {selected && (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: "rgba(255,255,255,0.75)",
                          minWidth: 22,
                          marginRight: 6,
                        }}
                      >
                        #{selIdx + 1}
                      </span>
                    )}
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {displayName}
                    </span>
                  </span>
                  {selected && (
                    <span style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
                      <button
                        type="button"
                        aria-label={`${displayName} ${t("common.move_up")}`}
                        disabled={selIdx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveCode(lang.code, -1);
                        }}
                        style={{
                          background: "rgba(255,255,255,0.12)",
                          border: "none",
                          borderRadius: 6,
                          color: "#fff",
                          padding: 4,
                          marginRight: 4,
                          cursor: selIdx === 0 ? "default" : "pointer",
                          opacity: selIdx === 0 ? 0.3 : 1,
                          display: "inline-flex",
                        }}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={`${displayName} ${t("common.move_down")}`}
                        disabled={selIdx === selectedCodes.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveCode(lang.code, 1);
                        }}
                        style={{
                          background: "rgba(255,255,255,0.12)",
                          border: "none",
                          borderRadius: 6,
                          color: "#fff",
                          padding: 4,
                          cursor: selIdx === selectedCodes.length - 1 ? "default" : "pointer",
                          opacity: selIdx === selectedCodes.length - 1 ? 0.3 : 1,
                          display: "inline-flex",
                        }}
                      >
                        <ArrowDown size={13} />
                      </button>
                    </span>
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
