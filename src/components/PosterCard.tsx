import React, { useEffect, useState } from "react";
import { Play, X } from "lucide-react";
import { useI18n } from "../services/i18n";
import { resolvePosterWithRatings } from "../services/metadata";
import type { MetaPreview } from "../services/types";

interface Props {
  item: MetaPreview;
  wide?: boolean;
  autoFocus?: boolean;
  hideRatings?: boolean;
  posterRatings?: boolean;
  rpdbApiKey?: string;
  onFocusItem?: (item: MetaPreview) => void;
  onOpen: (item: MetaPreview) => void;
  onPlay: (item: MetaPreview) => void;
  onLongPress?: (item: MetaPreview) => void;
  onRemoveContinue?: (item: MetaPreview) => void;
}

/**
 * Alder TV "House Lights" media card:
 * - Portrait 2:3 for catalog rows
 * - Wide 16:9 with bottom title scrim and tungsten progress bar for Continue Watching
 * - Triggers focus-driven hero updates on D-pad focus / mouse hover
 * - Hold OK/Enter (>= 600ms) opens SourcesModal when onLongPress is provided
 */
export const PosterCard: React.FC<Props> = React.memo(
  ({ item, wide, autoFocus, hideRatings, posterRatings, rpdbApiKey, onFocusItem, onOpen, onPlay, onLongPress, onRemoveContinue }) => {
    const { t } = useI18n();
    const [useFallback, setUseFallback] = useState(false);
    const [imgFailed, setImgFailed] = useState(false);
    const holdTimerRef = React.useRef<number | undefined>(undefined);
    const holdFiredRef = React.useRef(false);
    const resolvedPoster = resolvePosterWithRatings(item, {
      enabled: !hideRatings && posterRatings !== false,
      apiKey: rpdbApiKey,
    });
    const primarySrc = wide ? item.background || resolvedPoster.src : resolvedPoster.src || item.background;
    const fallbackSrc = wide
      ? item.background
        ? resolvedPoster.src || resolvedPoster.fallback
        : resolvedPoster.fallback
      : resolvedPoster.fallback;
    const imgSrc = useFallback && fallbackSrc ? fallbackSrc : primarySrc;
    const progressPct =
      item._progress && item._progress.duration > 0
        ? Math.min(100, Math.round((item._progress.timeOffset / item._progress.duration) * 100))
        : 0;

    useEffect(() => {
      setUseFallback(false);
      setImgFailed(false);
    }, [primarySrc, fallbackSrc]);

    const typeLabel = item.type === "series" ? t("common.series") : t("common.films");
    const subLine =
      item._progress &&
      item._progress.season !== undefined &&
      item._progress.episode !== undefined
        ? `S${item._progress.season} · E${item._progress.episode}${progressPct > 0 ? ` · ${progressPct}%` : ""}`
        : `${item.releaseInfo || item.year || typeLabel}${
            !hideRatings && item.imdbRating ? ` · ★ ${item.imdbRating}` : ""
          }`;

    return (
      <div
        className={`poster-card ${wide ? "wide" : ""}`}
        role="button"
        tabIndex={0}
        data-focusable="true"
        data-autofocus={autoFocus ? "true" : undefined}
        onFocus={() => {
          if (onFocusItem) onFocusItem(item);
        }}
        onMouseEnter={() => {
          if (onFocusItem) onFocusItem(item);
        }}
        onClick={() => {
          if (holdFiredRef.current) {
            holdFiredRef.current = false;
            return;
          }
          onOpen(item);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.keyCode === 13) {
            e.preventDefault();
            if (e.repeat) return;
            holdFiredRef.current = false;
            if (onLongPress) {
              if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
              holdTimerRef.current = window.setTimeout(() => {
                holdFiredRef.current = true;
                onLongPress(item);
              }, 600);
            }
          } else if (e.keyCode === 415) {
            e.preventDefault();
            onPlay(item);
          }
        }}
        onKeyUp={(e) => {
          if (e.key === "Enter" || e.keyCode === 13) {
            if (holdTimerRef.current) {
              window.clearTimeout(holdTimerRef.current);
              holdTimerRef.current = undefined;
            }
            if (!holdFiredRef.current) {
              e.preventDefault();
              onOpen(item);
            }
            holdFiredRef.current = false;
          }
        }}
        onBlur={() => {
          if (holdTimerRef.current) {
            window.clearTimeout(holdTimerRef.current);
            holdTimerRef.current = undefined;
          }
          holdFiredRef.current = false;
        }}
      >
        <div className="poster-img-wrap">
          {imgSrc && !imgFailed ? (
            <img
              src={imgSrc}
              alt={item.name}
              loading="lazy"
              decoding="async"
              onError={() => {
                if (!useFallback && fallbackSrc && fallbackSrc !== imgSrc) {
                  setUseFallback(true);
                } else {
                  setImgFailed(true);
                }
              }}
            />
          ) : (
            <div style={{ padding: 14, fontSize: 13, color: "var(--text-muted)" }}>{item.name}</div>
          )}

          {wide && <div className="poster-wide-scrim" />}
          {wide && (
            <div className="poster-wide-meta">
              <div className="poster-wide-title">{item.name}</div>
              <div className="poster-wide-sub">{subLine}</div>
            </div>
          )}

          {onRemoveContinue && (
            <button
              type="button"
              className="poster-remove-btn"
              tabIndex={-1}
              data-tv-ignore="true"
              aria-label={t("cw.remove")}
              onClick={(e) => {
                e.stopPropagation();
                onRemoveContinue(item);
              }}
            >
              <X size={14} />
            </button>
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

        {!wide && (
          <>
            <div className="poster-title">{item.name}</div>
            <div className="poster-sub">{subLine}</div>
          </>
        )}

        <div className="poster-focus-bar" aria-hidden="true" />
      </div>
    );
  }
);
