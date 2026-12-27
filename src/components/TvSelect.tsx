import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { focusInitialInScope, isBackKey } from "../services/tvNav";

export interface TvSelectOption {
  value: string;
  label: string;
}

interface Props {
  value: string;
  options: TvSelectOption[];
  onChange: (value: string) => void;
  style?: React.CSSProperties;
  ariaLabel?: string;
}

/**
 * TV-remote-safe replacement for native <select> (Chromium 79 safe).
 * Pressing Up/Down while focused on the closed trigger NEVER mutates the value;
 * spatial navigation moves cleanly to adjacent rows. Pressing OK/Enter opens
 * a large scrollable option menu with focus trapped inside until pick or Back.
 */
export const TvSelect: React.FC<Props> = ({ value, options, onChange, style, ariaLabel }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selected = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      const menu = containerRef.current?.querySelector(".tv-select-menu");
      if (menu) focusInitialInScope(menu);
    }, 20);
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

  return (
    <div ref={containerRef} className="tv-select-wrap" style={style}>
      <button
        ref={triggerRef}
        type="button"
        className="tv-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="tv-select-value">{selected ? selected.label : value}</span>
        {open ? <ChevronUp size={20} style={{ flexShrink: 0 }} /> : <ChevronDown size={20} style={{ flexShrink: 0 }} />}
      </button>

      {open && (
        <div className="tv-select-menu" role="listbox">
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-autofocus={isSelected ? "true" : undefined}
                className={`tv-select-option ${isSelected ? "selected" : ""}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  window.setTimeout(() => triggerRef.current?.focus(), 10);
                }}
              >
                <span className="tv-select-option-label">{opt.label}</span>
                {isSelected && <span className="tv-select-dot" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
