import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Play, Star } from "lucide-react";
import { useI18n } from "../services/i18n";
import type { MetaPreview } from "../services/types";

interface Props {
  item: MetaPreview;
  hideRatings?: boolean;
  onOpen: (item: MetaPreview) => void;
  onPlay: (item: MetaPreview) => void;
}

export const PosterCard: React.FC<Props> = React.memo(({ item, hideRatings, onOpen, onPlay }) => {
  const { t, tGenre } = useI18n();
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const progressPct =
    item._progress && item._progress.duration > 0
      ? Math.min(100, Math.round((item._progress.timeOffset / item._progress.duration) * 100))
      : 0;

  useEffect(() => {
    setImgFailed(false);
  }, [item.poster]);

  useEffect(() => {
    if (!hoverPos) return;
    const hide = () => setHoverPos(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("wheel", hide, { passive: true });
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("wheel", hide);
    };
  }, [hoverPos]);

  const typeLabel = item.type === "series" ? t("common.series") : t("common.films");

  return (
    <div
      className="poster-card"
      role="button"
      tabIndex={0}
      data-focusable="true"
      onClick={() => onOpen(item)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onOpen(item);
        }
      }}
      onMouseEnter={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = rect.right + 324 > window.innerWidth ? Math.max(16, rect.left - 322) : rect.right + 12;
        const y = Math.min(window.innerHeight - 230, Math.max(16, rect.top));
        setHoverPos({ x, y });
      }}
      onMouseLeave={() => setHoverPos(null)}
    >
      <div className="poster-img-wrap">
        {item.poster && !imgFailed ? (
          <img
            src={item.poster}
            alt={item.name}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div style={{ padding: 14, fontSize: 13, color: "var(--text-muted)" }}>{item.name}</div>
        )}
        <button
          type="button"
          className="poster-play-badge"
          tabIndex={-1}
          data-tv-ignore="true"
          title={t("common.play")}
          aria-label={t("common.play")}
          onClick={(e) => {
            e.stopPropagation();
            onPlay(item);
          }}
        >
          <Play size={16} fill="currentColor" />
        </button>
        {progressPct > 0 && (
          <div className="poster-progress">
            <div className="poster-progress-bar" style={{ width: `${progressPct}%` }} />
          </div>
        )}
      </div>
      <div className="poster-title">{item.name}</div>
      <div className="poster-sub">
        {item._progress?.season !== undefined && item._progress?.episode !== undefined
          ? `S${item._progress.season} · E${item._progress.episode}${progressPct > 0 ? ` · ${progressPct}%` : ""}`
          : item.releaseInfo || item.year || typeLabel}
        {!hideRatings && item.imdbRating ? ` · ★ ${item.imdbRating}` : ""}
      </div>

      {hoverPos &&
        (item.description || (!hideRatings && item.imdbRating)) &&
        createPortal(
          <div className="kai-hover-popup" style={{ left: hoverPos.x, top: hoverPos.y }}>
            <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 4 }}>{item.name}</div>
            <div style={{ display: "flex", alignItems: "center", fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
              {item.releaseInfo && <span style={{ marginRight: 8 }}>{item.releaseInfo}</span>}
              {!hideRatings && item.imdbRating && (
                <span className="rating-pill" style={{ marginRight: 8 }}>
                  <Star size={11} fill="#fbbf24" color="#fbbf24" /> {item.imdbRating}
                </span>
              )}
              {item.genres?.slice(0, 2).map((g) => (
                <span key={g} className="badge-chip" style={{ marginRight: 6 }}>
                  {tGenre(g)}
                </span>
              ))}
            </div>
            {item.description && (
              <div
                style={{
                  fontSize: 12.5,
                  lineHeight: 1.45,
                  color: "rgba(243,244,247,0.78)",
                  display: "-webkit-box",
                  WebkitLineClamp: 4,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {item.description.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
});
