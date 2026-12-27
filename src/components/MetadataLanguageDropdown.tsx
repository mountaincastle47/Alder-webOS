import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useI18n } from "../services/i18n";
import {
  findMetadataLanguage,
  formatMetadataLanguageLabel,
  METADATA_LANGUAGES,
} from "../services/languages";
import { focusInitialInScope, isBackKey } from "../services/tvNav";

interface Props {
  value: string;
  onChange: (tag: string) => void;
}

export const MetadataLanguageDropdown: React.FC<Props> = ({ value, onChange }) => {
  const { lang: appLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selected = useMemo(() => findMetadataLanguage(value), [value]);
  const selectedTag = selected?.tag || value.trim() || "en-US";

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      const menu = containerRef.current?.querySelector(".meta-lang-dropdown-menu");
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
      ? METADATA_LANGUAGES.filter(
          (l) =>
            l.name.toLowerCase().includes(q) ||
            l.koName.toLowerCase().includes(q) ||
            l.tag.toLowerCase().includes(q) ||
            l.aliases.some((a) => a.toLowerCase().includes(q))
        )
      : METADATA_LANGUAGES;
    return [...list].sort((a, b) => {
      if (a.tag.toLowerCase() === selectedTag.toLowerCase()) return -1;
      if (b.tag.toLowerCase() === selectedTag.toLowerCase()) return 1;
      const an = appLang === "ko" ? a.koName : a.name;
      const bn = appLang === "ko" ? b.koName : b.name;
      return an.localeCompare(bn);
    });
  }, [query, selectedTag, appLang]);

  return (
    <div ref={containerRef} style={{ position: "relative", minWidth: 340 }}>
      <button
        ref={triggerRef}
        type="button"
        className="tv-select-trigger"
        onClick={() => {
          setQuery("");
          setOpen((o) => !o);
        }}
      >
        <span className="tv-select-value">
          {formatMetadataLanguageLabel(value, appLang)}
        </span>
        {open ? <ChevronUp size={20} style={{ flexShrink: 0 }} /> : <ChevronDown size={20} style={{ flexShrink: 0 }} />}
      </button>

      {open && (
        <div
          className="meta-lang-dropdown-menu"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 8px)",
            width: 420,
            background: "#12100e",
            border: "1.5px solid var(--border-strong)",
            borderRadius: 14,
            boxShadow: "0 16px 40px rgba(0,0,0,0.85)",
            zIndex: 80,
            overflow: "hidden",
          }}
        >
          <div style={{ padding: 10, borderBottom: "1px solid var(--border)" }}>
            <input
              className="input-field"
              style={{ width: "100%", padding: "10px 14px", fontSize: 17, minHeight: 46 }}
              placeholder={t("sub.lang_search")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div style={{ maxHeight: 380, overflowY: "auto" }}>
            {filtered.map((lang) => {
              const isSelected = lang.tag.toLowerCase() === selectedTag.toLowerCase();
              const label = appLang === "ko" ? lang.koName : lang.name;
              return (
                <button
                  key={lang.tag}
                  type="button"
                  data-autofocus={isSelected ? "true" : undefined}
                  onClick={() => {
                    onChange(lang.tag);
                    setOpen(false);
                    setQuery("");
                    window.setTimeout(() => triggerRef.current?.focus(), 10);
                  }}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "13px 18px",
                    background: isSelected ? "rgba(88, 63, 148, 0.55)" : "transparent",
                    border: "none",
                    borderBottom: "1px solid rgba(255,255,255,0.05)",
                    color: "#fff",
                    fontSize: 18,
                    fontWeight: isSelected ? 600 : 400,
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginRight: 10 }}>
                    {label}
                  </span>
                  <span style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
                    <span style={{ fontSize: 14.5, color: "rgba(255,255,255,0.6)", marginRight: 8 }}>
                      {lang.tag}
                    </span>
                    {isSelected && (
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: "50%",
                          background: "#22c55e",
                          flexShrink: 0,
                        }}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
