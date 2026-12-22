import React, { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { useI18n } from "../services/i18n";
import type { MetaPreview } from "../services/types";

interface Props {
  item: MetaPreview;
  hideRatings?: boolean;
  onOpen: (item: MetaPreview) => void;
  onPlay: (item: MetaPreview) => void;
}

/**
 * Lean TV-optimized PosterCard: zero hover portals, zero global scroll/wheel
 * listeners, CSS containment via `.poster-card`, clean broken-image fallback.
 */
export const PosterCard: React.FC<Props> = React.memo(({ item, hideRatings, onOpen, onPlay }) => {
  const { t } = useI18n();
  const [imgFailed, setImgFailed] = useState(false);
  const progressPct =
    item._progress && item._progress.duration > 0
      ? Math.min(100, Math.round((item._progress.timeOffset / item._progress.duration) * 100))
      : 0;

  useEffect(() => {
    setImgFailed(false);
  }, [item.poster]);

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
    </div>
  );
});
