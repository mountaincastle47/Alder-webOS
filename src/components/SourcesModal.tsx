import React, { useEffect } from "react";
import { Check, Play, X } from "lucide-react";
import { useI18n } from "../services/i18n";
import { focusInitialInScope } from "../services/tvNav";
import type { RankedStream } from "../services/types";

interface Props {
  title: string;
  streams: RankedStream[];
  loading: boolean;
  disableP2P?: boolean;
  onToggleP2P?: () => void;
  onPick: (index: number) => void;
  onClose: () => void;
}

export const SourcesModal: React.FC<Props> = (props) => {
  const { title, streams, loading, onPick, onClose } = props;
  const { t } = useI18n();

  useEffect(() => {
    const id = window.setTimeout(() => focusInitialInScope(), 30);
    return () => window.clearTimeout(id);
  }, [loading, streams.length]);

  const formatWarning = (s: RankedStream): string | null => {
    if (!s.codecWarningCode) return null;
    if (s.codecWarningCode === "both") {
      return `${t("sources.warn_audio", { audio: s.audio })} · ${t("sources.warn_dv")}`;
    }
    if (s.codecWarningCode === "unsupported_audio") {
      return t("sources.warn_audio", { audio: s.audio });
    }
    return t("sources.warn_dv");
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <div style={{ marginRight: 16 }}>
            <h2 style={{ margin: 0, fontFamily: "var(--font-serif)", fontSize: 30, fontWeight: 400 }}>
              {t("sources.title", { title })}
            </h2>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
              {t("sources.subtitle")}
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            {__NO_P2P__ ? (
              <span className="direct-only-badge" style={{ marginRight: 10 }}>
                <span className="status-dot" />
                {t("settings.direct_only_badge")}
              </span>
            ) : (
              <button
                type="button"
                data-autofocus={streams.length === 0 ? "true" : undefined}
                className={`p2p-toggle-btn ${props.disableP2P ? "off" : "on"}`}
                style={{ marginRight: 10 }}
                onClick={props.onToggleP2P}
              >
                <span className="status-dot" />
                {props.disableP2P ? t("p2p.off_label") : t("p2p.on_label")}
              </button>
            )}
            <button type="button" className="nav-btn" aria-label={t("common.close")} onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: "40px 0", textAlign: "center", color: "var(--text-muted)" }}>
            {t("sources.searching")}
          </div>
        ) : streams.length === 0 ? (
          <div style={{ padding: "40px 0", textAlign: "center", color: "var(--text-muted)" }}>
            <div>{t("sources.empty")}</div>
            {!__NO_P2P__ && props.disableP2P && (
              <div style={{ marginTop: 8, fontSize: 13, color: "#fbbf24" }}>
                {t("sources.empty_p2p_hint")}
              </div>
            )}
          </div>
        ) : (
          <table className="sources-table">
            <thead>
              <tr>
                <th>{t("sources.col_quality")}</th>
                <th>{t("sources.col_release")}</th>
                <th>{t("sources.col_size")}</th>
                <th>{t("sources.col_addon")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {streams.map((s, idx) => {
                const warn = formatWarning(s);
                return (
                  <tr
                    key={idx}
                    className="source-row"
                    role="button"
                    tabIndex={0}
                    data-focusable="true"
                    data-autofocus={idx === 0 ? "true" : undefined}
                    onClick={() => onPick(idx)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onPick(idx);
                      }
                    }}
                  >
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap" }}>
                        <span className="badge-chip" style={{ marginRight: 4, marginBottom: 4 }}>{s.quality}</span>
                        {s.hdr && <span className="badge-chip" style={{ marginRight: 4, marginBottom: 4 }}>{s.hdr}</span>}
                        {s.audio && <span className="badge-chip" style={{ marginRight: 4, marginBottom: 4 }}>{s.audio}</span>}
                        {!__NO_P2P__ && s.isP2P && (
                          <span
                            className="badge-chip"
                            style={{ marginRight: 4, marginBottom: 4, borderColor: "rgba(251,191,36,0.5)", color: "#fbbf24" }}
                          >
                            P2P
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis" }}>
                      <div style={{ fontWeight: 500 }}>{s.release}</div>
                      {s.isBestMatch && (
                        <span style={{ fontSize: 11, color: "#4ade80", display: "inline-flex", alignItems: "center" }}>
                          <Check size={12} style={{ marginRight: 3 }} /> {t("sources.best_match")}
                        </span>
                      )}
                      {warn && (
                        <div style={{ fontSize: 11, color: "#fbbf24", marginTop: 2 }}>
                          ⚠ {warn}
                        </div>
                      )}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{s.sizeLabel}</td>
                    <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>{s.addonName}</td>
                    <td>
                      <Play size={16} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
