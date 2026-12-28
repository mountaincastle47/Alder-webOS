import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Layers,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  SkipForward,
  Subtitles,
  X,
} from "lucide-react";
import { VolumeIcon } from "./VolumeIcon";
import {
  clampVolume,
  formatVolumeBarLabel,
  formatVolumeHudLabel,
  getVolumeTier,
  MAX_VOLUME,
  VOLUME_HUD_DURATION_MS,
  VOLUME_STEP,
  volumeFillPercent,
} from "../services/volume";
import { useI18n } from "../services/i18n";
import { findWorldLang, parseLangPrefs } from "../services/languages";
import {
  filterLanguageGroupsToPreferred,
  groupSubtitlesByLanguage,
  normalizeSubtitleLang,
  rankSubtitleCandidates,
} from "../services/stremio";
import { findActiveCues, type SubtitleCue } from "../services/subtitleSync";
import { focusInitialInScope, getDirectionFromEvent, isBackKey, WEBOS_KEY } from "../services/tvNav";
import type { AddonSubtitle, RankedStream, TimelineMarker } from "../services/types";

export interface EmbeddedTrackInfo {
  id: number;
  label: string;
  lang: string;
  selected: boolean;
}

interface Props {
  videoId?: string;
  title: string;
  subtitle?: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  streamUrl: string;
  crossOrigin?: "anonymous" | "use-credentials";
  activeCueLinesOverride?: string[];
  onHudVisibleChange?: (visible: boolean) => void;
  timePos: number;
  duration: number;
  bufferedEnd: number;
  paused: boolean;
  buffering: boolean;
  muted: boolean;
  volume: number;
  streams: RankedStream[];
  currentStreamIdx: number;
  addonSubtitles: AddonSubtitle[];
  addonSubsLoading: boolean;
  preferredSubLangs: string;
  rememberedSubLang?: string | null;
  activeSubLang?: string | null;
  activeSubSource?: "none" | "embedded" | "addon";
  activeSubCues: SubtitleCue[];
  activeSubLabel?: string;
  onCycleSameLangSub?: () => void;
  subDelaySec: number;
  subPos: number;
  subScale: number;
  subColor: string;
  subAutoSyncStatus: string;
  playbackSpeed: number;
  lowerQualityOfferLabel?: string | null;
  embeddedAudioTracks: EmbeddedTrackInfo[];
  embeddedTextTracks: EmbeddedTrackInfo[];
  markers: TimelineMarker[];
  notifySkipText: string;
  showNextEpCard?: boolean;
  failoverBanner: string | null;
  nextEpisodeTitle?: string;
  playbackError: string | null;
  onBack: () => void;
  onTogglePause: () => void;
  onSeek: (targetSec: number) => void;
  onToggleMute: () => void;
  onVolumeChange: (nextVol: number) => void;
  onSelectStream: (idx: number) => void;
  onSwitchNextStream: () => void;
  onAcceptLowerQuality?: () => void;
  onSelectAudioTrack: (idx: number) => void;
  onSelectEmbeddedSub: (idx: number | null) => void;
  onSelectAddonSubtitle: (sub: AddonSubtitle) => void;
  onSelectSubOff: () => void;
  onSubDelayChange: (deltaSec: number) => void;
  onSubDelaySet: (exactSec: number) => void;
  onSubDelayReset: () => void;
  onAutoSyncNow: () => void;
  onSubPosChange: (pos: number) => void;
  onSubScaleChange: (scale: number) => void;
  onSubColorChange: (color: string) => void;
  onSpeedChange: (speed: number) => void;
  onSkipActiveMarker: () => void;
  onDismissSkipPrompt?: () => void;
  onPlayNextEpisode?: () => void;
}

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export const PlayerOverlay: React.FC<Props> = React.memo(({
  videoId = "",
  title,
  subtitle,
  videoRef,
  streamUrl,
  crossOrigin,
  activeCueLinesOverride,
  onHudVisibleChange,
  timePos,
  duration,
  bufferedEnd,
  paused,
  buffering,
  muted,
  volume,
  streams,
  currentStreamIdx,
  addonSubtitles,
  addonSubsLoading,
  preferredSubLangs,
  rememberedSubLang,
  activeSubLang,
  activeSubSource = "none",
  activeSubCues,
  activeSubLabel,
  onCycleSameLangSub,
  subDelaySec,
  subPos,
  subScale,
  subColor,
  subAutoSyncStatus,
  playbackSpeed,
  lowerQualityOfferLabel,
  embeddedAudioTracks,
  embeddedTextTracks,
  markers,
  notifySkipText,
  showNextEpCard,
  failoverBanner,
  nextEpisodeTitle,
  playbackError,
  onBack,
  onTogglePause,
  onSeek,
  onToggleMute,
  onVolumeChange,
  onSelectStream,
  onSwitchNextStream,
  onAcceptLowerQuality,
  onSelectAudioTrack,
  onSelectEmbeddedSub,
  onSelectAddonSubtitle,
  onSelectSubOff,
  onSubDelayChange,
  onSubDelaySet,
  onSubDelayReset,
  onAutoSyncNow,
  onSubPosChange,
  onSubScaleChange,
  onSubColorChange,
  onSpeedChange,
  onSkipActiveMarker,
  onDismissSkipPrompt,
  onPlayNextEpisode,
}) => {
  const { lang, t, tLangName, formatClock } = useI18n();
  const [hudVisible, setHudVisible] = useState(true);
  const [drawer, setDrawer] = useState<"none" | "subs" | "sources">("none");
  const [expandedLangCode, setExpandedLangCode] = useState<string | null>(null);
  const [subFilter, setSubFilter] = useState("");
  const [editingDelay, setEditingDelay] = useState(false);
  const [delayDraft, setDelayDraft] = useState("");
  const [nowClock, setNowClock] = useState(() => new Date());
  const hideTimerRef = useRef<number | undefined>(undefined);
  const volumeHudTimerRef = useRef<number | undefined>(undefined);
  const [volumeHud, setVolumeHud] = useState<{ volume: number; muted: boolean; visible: boolean }>({
    volume: 100,
    muted: false,
    visible: false,
  });

  const showVolumeHud = (nextVol: number, nextMuted: boolean) => {
    setVolumeHud({
      volume: clampVolume(nextVol, MAX_VOLUME),
      muted: nextMuted,
      visible: true,
    });
    if (volumeHudTimerRef.current) window.clearTimeout(volumeHudTimerRef.current);
    volumeHudTimerRef.current = window.setTimeout(() => {
      setVolumeHud((prev) => ({ volume: prev.volume, muted: prev.muted, visible: false }));
    }, VOLUME_HUD_DURATION_MS);
  };

  useEffect(() => {
    return () => {
      if (volumeHudTimerRef.current) window.clearTimeout(volumeHudTimerRef.current);
    };
  }, []);

  const changeVolumeBy = (delta: number) => {
    const next = clampVolume(volume + delta, MAX_VOLUME);
    onVolumeChange(next);
    showVolumeHud(next, next === 0);
  };

  const toggleMuteWithHud = () => {
    const nextMuted = !muted;
    onToggleMute();
    showVolumeHud(volume, nextMuted);
  };

  const wakeHud = () => {
    setHudVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    if (drawer === "none" && !paused) {
      hideTimerRef.current = window.setTimeout(() => setHudVisible(false), 4200);
    }
  };

  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 10000);
    return () => window.clearInterval(id);
  }, []);

  const prevDrawerRef = useRef<"none" | "subs" | "sources">("none");

  useEffect(() => {
    if (drawer !== "none" || paused) {
      setHudVisible(true);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    } else {
      wakeHud();
    }
    if (drawer !== "none") {
      prevDrawerRef.current = drawer;
      const tId = window.setTimeout(() => focusInitialInScope(), 30);
      return () => {
        window.clearTimeout(tId);
        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      };
    }
    if (prevDrawerRef.current !== "none") {
      prevDrawerRef.current = "none";
      const tId = window.setTimeout(() => {
        const playBtn = document.querySelector(".primary-play-btn") as HTMLElement | null;
        if (playBtn) playBtn.focus();
      }, 30);
      return () => {
        window.clearTimeout(tId);
        if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      };
    }
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [drawer, paused]);

  useEffect(() => {
    if (!playbackError) return;
    const tId = window.setTimeout(() => {
      const btn = document.querySelector(".error-box button") as HTMLElement | null;
      if (btn) btn.focus();
    }, 30);
    return () => window.clearTimeout(tId);
  }, [playbackError]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && target.tagName.toLowerCase() === "input";
      if (inInput) {
        if (isBackKey(e)) {
          target.blur();
          e.preventDefault();
        }
        return;
      }

      if (isBackKey(e)) {
        if (drawer !== "none") {
          setDrawer("none");
        } else if (!hudVisible && (notifySkipText || showNextEpCard)) {
          if (onDismissSkipPrompt) onDismissSkipPrompt();
        } else if (hudVisible) {
          setHudVisible(false);
        } else {
          onBack();
        }
        e.preventDefault();
        return;
      }

      if (drawer !== "none") return;

      const dir = getDirectionFromEvent(e);
      if (e.key === "+" || e.key === "=" || e.key === "VolumeUp" || e.key === "AudioVolumeUp") {
        // Volume updates the centered Volume HUD without waking full bottom player controls
        changeVolumeBy(VOLUME_STEP);
        e.preventDefault();
        return;
      }
      if (e.key === "-" || e.key === "_" || e.key === "VolumeDown" || e.key === "AudioVolumeDown") {
        changeVolumeBy(-VOLUME_STEP);
        e.preventDefault();
        return;
      }
      if (e.key === "m" || e.key === "M" || e.key === "AudioVolumeMute") {
        toggleMuteWithHud();
        e.preventDefault();
        return;
      }
      if (e.key === " " || e.key === "MediaPlayPause") {
        wakeHud();
        onTogglePause();
        e.preventDefault();
      } else if (e.keyCode === WEBOS_KEY.PLAY) {
        wakeHud();
        if (paused) onTogglePause();
        e.preventDefault();
      } else if (e.keyCode === WEBOS_KEY.PAUSE) {
        wakeHud();
        if (!paused) onTogglePause();
        e.preventDefault();
      } else if (e.keyCode === WEBOS_KEY.STOP) {
        onBack();
        e.preventDefault();
      } else if (e.keyCode === WEBOS_KEY.REWIND) {
        wakeHud();
        onSeek(Math.max(0, timePos - 10));
        e.preventDefault();
      } else if (e.keyCode === WEBOS_KEY.FAST_FORWARD) {
        wakeHud();
        onSeek(Math.min(duration || timePos + 10, timePos + 10));
        e.preventDefault();
      } else if (e.key === "Tab") {
        if (notifySkipText) {
          onSkipActiveMarker();
          e.preventDefault();
        }
      } else if (!hudVisible && (dir === "left" || dir === "right")) {
        // Hidden HUD: Left/Right seeks immediately
        wakeHud();
        onSeek(dir === "left" ? Math.max(0, timePos - 10) : Math.min(duration || timePos + 10, timePos + 10));
        e.preventDefault();
      } else if (!hudVisible && (dir === "up" || dir === "down")) {
        // Hidden HUD: Up/Down wakes HUD and focuses Play/Pause button
        wakeHud();
        window.setTimeout(() => {
          const playBtn = document.querySelector(".primary-play-btn") as HTMLElement | null;
          if (playBtn) playBtn.focus();
        }, 30);
        e.preventDefault();
      } else if (!hudVisible && (e.key === "Enter" || e.keyCode === WEBOS_KEY.ENTER)) {
        if (notifySkipText) {
          onSkipActiveMarker();
        } else if (showNextEpCard && onPlayNextEpisode) {
          onPlayNextEpisode();
        } else {
          wakeHud();
          onTogglePause();
        }
        e.preventDefault();
      } else if (hudVisible && dir) {
        // Visible HUD: let global spatial D-pad navigate between HUD buttons cleanly
        wakeHud();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer, hudVisible, paused, volume, muted, timePos, duration, notifySkipText, showNextEpCard, onBack, onTogglePause, onSeek, onSkipActiveMarker, onDismissSkipPrompt, onPlayNextEpisode, onVolumeChange, onToggleMute]);

  useEffect(() => {
    if (onHudVisibleChange) onHudVisibleChange(hudVisible || drawer !== "none");
  }, [hudVisible, drawer, onHudVisibleChange]);

  const activeCueLines = useMemo(() => {
    if (activeCueLinesOverride !== undefined) return activeCueLinesOverride;
    if (activeSubCues.length === 0) return [];
    return findActiveCues(activeSubCues, timePos - subDelaySec);
  }, [activeCueLinesOverride, activeSubCues, timePos, subDelaySec]);

  const allGroups = useMemo(
    () => groupSubtitlesByLanguage(addonSubtitles, preferredSubLangs),
    [addonSubtitles, preferredSubLangs]
  );
  const preferredCodes = useMemo(() => parseLangPrefs(preferredSubLangs), [preferredSubLangs]);

  const langMatches = (raw: string, prefCode: string): boolean => {
    const n = normalizeSubtitleLang(raw).code;
    return n === prefCode || raw.toLowerCase().startsWith(prefCode.toLowerCase());
  };

  const visibleGroups = useMemo(() => {
    const q = subFilter.trim().toLowerCase();
    if (q) {
      return allGroups.filter((g) => {
        const localized = tLangName(g.code).toLowerCase();
        return g.name.toLowerCase().includes(q) || localized.includes(q) || g.code.toLowerCase().includes(q);
      });
    }
    return filterLanguageGroupsToPreferred(
      allGroups,
      preferredSubLangs,
      activeSubLang || rememberedSubLang || undefined
    );
  }, [allGroups, preferredSubLangs, subFilter, activeSubLang, rememberedSubLang, tLangName]);

  const visibleEmbeddedSubs = useMemo(() => {
    if (preferredCodes.length === 0) return embeddedTextTracks;
    const filtered = embeddedTextTracks.filter((tr) => {
      if (tr.selected) return true;
      return preferredCodes.some((p) => langMatches(tr.lang, p));
    });
    return filtered.length > 0 ? filtered : embeddedTextTracks;
  }, [embeddedTextTracks, preferredCodes]);

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (timePos / duration) * 100)) : 0;
  const bufferPct = duration > 0 ? Math.min(100, Math.max(0, (bufferedEnd / duration) * 100)) : 0;
  const remainingSec = Math.max(0, duration - timePos);
  const endClock = new Date(nowClock.getTime() + remainingSec * 1000);
  const curStream = streams[currentStreamIdx];
  const nextEpCardVisible = Boolean(showNextEpCard && nextEpisodeTitle && !notifySkipText);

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
    <div
      className="player-root"
      onMouseMove={wakeHud}
      onClick={() => {
        if (drawer !== "none") return;
        wakeHud();
      }}
    >
      <video
        ref={videoRef}
        src={streamUrl}
        crossOrigin={crossOrigin}
        className="player-video"
        autoPlay
        playsInline
        preload="auto"
      />

      {/* Custom HTML Subtitle Overlay */}
      {activeCueLines.length > 0 && (
        <div
          className="player-sub-overlay"
          style={{
            top: `${Math.max(4, Math.min(96, subPos))}%`,
            transform: "translate(-50%, -100%)",
          }}
        >
          {activeCueLines.map((line, i) => (
            <div
              key={i}
              className="player-sub-line"
              style={{
                color: subColor || "#FFFFFF",
                fontSize: `${Math.round(36 * (subScale || 1.0))}px`,
              }}
            >
              {line}
            </div>
          ))}
        </div>
      )}

      {/* Centered Stremio-Kai Volume HUD (visible even when player controls are hidden) */}
      <div
        className={`volume-hud ${volumeHud.visible ? "visible" : ""}`}
        data-volume-tier={getVolumeTier(volumeHud.volume, volumeHud.muted)}
        aria-live="polite"
      >
        <VolumeIcon volume={volumeHud.volume} muted={volumeHud.muted} size={44} />
        <div className="volume-hud-bar">
          <div
            className="volume-hud-fill"
            style={{ width: `${volumeFillPercent(volumeHud.volume, volumeHud.muted, MAX_VOLUME)}%` }}
          />
          <div
            className="volume-hud-dot"
            style={{ left: `${volumeFillPercent(volumeHud.volume, volumeHud.muted, MAX_VOLUME)}%` }}
          />
        </div>
        <div className="volume-hud-label">
          {formatVolumeHudLabel(volumeHud.volume, volumeHud.muted)}
        </div>
      </div>

      {/* Buffering Spinner */}
      {buffering && !playbackError && (
        <div className="player-center-status">
          <div className="spinner" />
          <div style={{ marginTop: 12, fontSize: 16, color: "#e5e7eb" }}>{t("player.buffering")}</div>
        </div>
      )}

      {/* Playback Error */}
      {playbackError && (
        <div className="player-center-status error-box">
          <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{t("player.error_title")}</div>
          <div style={{ fontSize: 14, color: "rgba(255,255,255,0.8)", marginBottom: 14 }}>
            {playbackError}
          </div>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <button className="btn-primary" style={{ marginRight: 10 }} onClick={onSwitchNextStream}>
              {t("player.try_next")}
            </button>
            <button className="btn-secondary" onClick={onBack}>
              {t("common.back")}
            </button>
          </div>
        </div>
      )}

      {/* Failover Toast */}
      {failoverBanner && (
        <div className="player-top-toast">{failoverBanner}</div>
      )}

      {/* Lower-Quality Buffering Offer */}
      {lowerQualityOfferLabel && onAcceptLowerQuality && (
        <div
          className="player-top-toast"
          style={{ top: failoverBanner ? 140 : 90, display: "flex", alignItems: "center" }}
        >
          <span style={{ marginRight: 12 }}>{t("player.buffering_repeat")}</span>
          <button
            className="btn-primary"
            style={{ padding: "5px 12px", fontSize: 13 }}
            onClick={onAcceptLowerQuality}
          >
            {t("player.switch_to", { quality: lowerQualityOfferLabel })}
          </button>
        </div>
      )}

      {/* Skip Intro / Outro Pill (auto-hides after 6s; × or Back dismisses immediately) */}
      {notifySkipText && (
        <div className="skip-pill-wrap">
          <button className="skip-pill" onClick={onSkipActiveMarker}>
            <SkipForward size={16} style={{ marginRight: 8 }} />
            {notifySkipText}
          </button>
          {onDismissSkipPrompt && (
            <button
              className="skip-pill-dismiss"
              aria-label={t("common.close")}
              title={t("common.close")}
              onClick={(e) => {
                e.stopPropagation();
                onDismissSkipPrompt();
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
      )}

      {/* Next Episode Card (auto-hides after 8s; mutually exclusive with skip pill) */}
      {nextEpCardVisible && onPlayNextEpisode && (
        <div className="next-ep-card-wrap">
          <button className="next-ep-card" onClick={onPlayNextEpisode}>
            <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 1, opacity: 0.7 }}>
              {t("player.up_next")}
            </div>
            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>{nextEpisodeTitle}</div>
          </button>
          {onDismissSkipPrompt && (
            <button
              className="next-ep-dismiss"
              aria-label={t("common.close")}
              title={t("common.close")}
              onClick={(e) => {
                e.stopPropagation();
                onDismissSkipPrompt();
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}

      {/* Top HUD — Alder calm minimalist bar */}
      <div className={`player-hud-top ${hudVisible ? "visible" : ""}`}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <button className="icon-btn" onClick={onBack} title={t("common.back")} style={{ marginRight: 14 }}>
            <ArrowLeft size={22} />
          </button>
          <div>
            <div style={{ fontFamily: "var(--font-serif)", fontSize: 28, fontWeight: 400, lineHeight: 1.08, color: "var(--text)" }}>
              {title}
            </div>
            {subtitle && (
              <div style={{ fontSize: 13.5, color: "var(--text-muted)", marginTop: 2 }}>{subtitle}</div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center" }}>
          <span className="pill-badge" style={{ marginRight: 10, fontVariantNumeric: "tabular-nums" }}>
            {duration > 0
              ? `${t("player.time_left", { time: fmtTime(remainingSec) })} · ${t("player.ends_at", { time: formatClock(endClock) })}`
              : formatClock(nowClock)}
          </span>
          {curStream && (
            <button
              type="button"
              className="pill-badge pill-badge-btn"
              title={t("player.change_stream")}
              onClick={() => setDrawer(drawer === "sources" ? "none" : "sources")}
            >
              <Layers size={14} style={{ marginRight: 6 }} />
              {curStream.quality}
              {curStream.hdr ? ` · ${curStream.hdr}` : ""}
              {curStream.audio ? ` · ${curStream.audio}` : ""}
              {` · ${t("common.sources")}`}
            </button>
          )}
        </div>
      </div>

      {/* Bottom HUD */}
      <div className={`player-hud-bottom ${hudVisible ? "visible" : ""}`}>
        <div className="seek-bar-wrap">
          <div className="seek-bar-bg">
            <div className="seek-bar-buffer" style={{ width: `${bufferPct}%` }} />
            <div className="seek-bar-fill" style={{ width: `${progressPct}%` }} />
            {markers.map((mk, idx) => {
              if (!duration) return null;
              const left = Math.min(100, Math.max(0, (mk.timeMs / 1000 / duration) * 100));
              return (
                <div
                  key={idx}
                  className="seek-marker-dot"
                  style={{ left: `${left}%` }}
                  title={mk.title}
                />
              );
            })}
          </div>
          <input
            type="range"
            className="seek-input"
            tabIndex={-1}
            data-tv-ignore="true"
            min={0}
            max={Math.max(1, duration)}
            step={1}
            value={Math.min(timePos, Math.max(1, duration))}
            onChange={(e) => onSeek(Number(e.target.value))}
          />
        </div>

        <div className="player-controls-row">
          <div style={{ display: "flex", alignItems: "center" }}>
            <button className="icon-btn" onClick={() => onSeek(Math.max(0, timePos - 10))} style={{ marginRight: 8 }}>
              <RotateCcw size={20} />
            </button>
            <button className="icon-btn primary-play-btn" onClick={onTogglePause} style={{ marginRight: 8 }}>
              {paused ? <Play size={22} /> : <Pause size={22} />}
            </button>
            <button
              className="icon-btn"
              onClick={() => onSeek(Math.min(duration || timePos + 10, timePos + 10))}
              style={{ marginRight: 12 }}
            >
              <RotateCw size={20} />
            </button>
            <div className="volume-control" style={{ marginRight: 14 }}>
              <button
                className="icon-btn"
                onClick={toggleMuteWithHud}
                title={`Volume: ${formatVolumeHudLabel(volume, muted)}`}
                aria-label={`Volume: ${formatVolumeHudLabel(volume, muted)}`}
                style={{ marginRight: 8 }}
              >
                <VolumeIcon volume={volume} muted={muted} size={20} />
              </button>
              <div className="volume-slider-wrap" style={{ marginRight: 8 }}>
                <input
                  type="range"
                  className="volume-slider"
                  tabIndex={-1}
                  data-tv-ignore="true"
                  min={0}
                  max={MAX_VOLUME}
                  value={muted ? 0 : clampVolume(volume, MAX_VOLUME)}
                  aria-label="Volume"
                  style={
                    {
                      background: `linear-gradient(to right, #ffffff 0%, #ffffff ${volumeFillPercent(volume, muted, MAX_VOLUME)}%, rgba(255,255,255,0.22) ${volumeFillPercent(volume, muted, MAX_VOLUME)}%, rgba(255,255,255,0.22) 100%)`,
                    } as React.CSSProperties
                  }
                  onChange={(e) => {
                    onVolumeChange(clampVolume(Number(e.target.value), MAX_VOLUME));
                  }}
                />
              </div>
              <span className="volume-pct">{formatVolumeBarLabel(volume, muted)}</span>
            </div>
            <span style={{ fontSize: 14.5, color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
              {fmtTime(timePos)}
              {duration > 0 ? ` · -${fmtTime(remainingSec)}` : ""}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center" }}>
            {onCycleSameLangSub && (
              <button
                type="button"
                data-testid="player-switch-sub-btn"
                className="btn-secondary"
                style={{ marginRight: 8 }}
                title={t("player.switch_sub")}
                onClick={onCycleSameLangSub}
              >
                <RefreshCw size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
                {t("player.switch_sub")}
              </button>
            )}
            <button
              type="button"
              data-testid="player-sources-btn"
              className="btn-secondary"
              style={{ marginRight: 8 }}
              onClick={() => setDrawer(drawer === "sources" ? "none" : "sources")}
            >
              <Layers size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
              {t("common.sources")}
            </button>
            <button
              type="button"
              data-testid="player-subs-btn"
              className="btn-secondary"
              onClick={() => setDrawer(drawer === "subs" ? "none" : "subs")}
            >
              <Subtitles size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
              {t("player.audio_subs")}
            </button>
          </div>
        </div>
      </div>

      {/* Audio & Subtitles Drawer */}
      {drawer === "subs" && (
        <div className="player-drawer">
          <div className="drawer-header">
            <div style={{ fontSize: 18, fontWeight: 700 }}>{t("player.audio_subs")}</div>
            <button className="icon-btn" aria-label={t("common.close")} onClick={() => setDrawer("none")}>
              <X size={20} />
            </button>
          </div>

          {embeddedAudioTracks.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <div className="drawer-section-label">{t("player.audio_track")}</div>
              {embeddedAudioTracks.map((tr) => (
                <button
                  key={tr.id}
                  className={`drawer-item ${tr.selected ? "active" : ""}`}
                  onClick={() => onSelectAudioTrack(tr.id)}
                >
                  <span>{tr.label || tLangName(tr.lang) || `#${tr.id + 1}`}</span>
                  <span style={{ fontSize: 12, opacity: 0.7 }}>{tr.lang}</span>
                </button>
              ))}
            </div>
          )}

          <div style={{ marginBottom: 18 }}>
            <div className="drawer-section-label">{t("player.subtitles")}</div>
            <button
              className={`drawer-item ${activeSubSource === "none" ? "active" : ""}`}
              onClick={onSelectSubOff}
            >
              <span>{t("common.off")}</span>
            </button>

            {visibleEmbeddedSubs.map((tr) => (
              <button
                key={`emb-${tr.id}`}
                className={`drawer-item ${activeSubSource === "embedded" && tr.selected ? "active" : ""}`}
                onClick={() => onSelectEmbeddedSub(tr.id)}
              >
                <span>{tr.label || tLangName(tr.lang) || `#${tr.id + 1}`}</span>
                <span style={{ fontSize: 12, opacity: 0.7 }}>{t("player.in_file")}</span>
              </button>
            ))}

            <input
              className="input-field"
              placeholder={t("player.search_all_langs")}
              value={subFilter}
              onChange={(e) => setSubFilter(e.target.value)}
              style={{ width: "100%", marginTop: 10, marginBottom: 8 }}
            />

            {addonSubsLoading && (
              <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "6px 0" }}>
                {t("player.loading_subs")}
              </div>
            )}

            {visibleGroups.map((g) => {
              const isSelected = activeSubSource === "addon" && Boolean(activeSubLang && langMatches(activeSubLang, g.code));
              const prioIdx = preferredCodes.findIndex((p) => p === g.code);
              const isExpanded = expandedLangCode === g.code;
              const foundLang = findWorldLang(g.code);
              const displayName = foundLang ? (lang === "ko" ? foundLang.koName : foundLang.name) : g.name;
              const rankedFiles = isExpanded
                ? rankSubtitleCandidates(g.candidates, { releaseText: curStream?.release || "", videoId, titleName: title })
                : [];
              return (
                <div key={g.code} style={{ marginBottom: 6 }}>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <button
                      className={`drawer-item ${isSelected ? "active" : ""}`}
                      style={{ flex: 1, marginBottom: 0, marginRight: 6 }}
                      onClick={() => {
                        const ranked = rankSubtitleCandidates(g.candidates, {
                          releaseText: curStream?.release || "",
                          videoId,
                          titleName: title,
                        });
                        if (ranked[0]) onSelectAddonSubtitle(ranked[0]);
                      }}
                    >
                      <span>
                        {prioIdx >= 0 ? `#${prioIdx + 1} ` : ""}
                        {displayName}
                      </span>
                      <span style={{ fontSize: 12, opacity: 0.7 }}>
                        {t("player.files_count", { count: g.count })}
                      </span>
                    </button>
                    <button
                      className="btn-secondary"
                      style={{ padding: "9px 10px", fontSize: 12 }}
                      onClick={() => setExpandedLangCode(isExpanded ? null : g.code)}
                    >
                      {isExpanded ? t("common.hide") : t("common.files")}
                    </button>
                  </div>
                  {isExpanded && (
                    <div style={{ paddingLeft: 10, paddingTop: 6 }}>
                      {rankedFiles.slice(0, 12).map((cand, fi) => (
                        <button
                          key={`${cand.id}-${fi}`}
                          className="drawer-item"
                          style={{ fontSize: 12, padding: "8px 10px", display: "block", textAlign: "left" }}
                          onClick={() => onSelectAddonSubtitle(cand)}
                        >
                          <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {cand.label || cand.releaseName || `${t("player.subtitles")} ${fi + 1}`}
                          </div>
                          <div style={{ opacity: 0.65, fontSize: 11, marginTop: 2 }}>
                            {cand.addonName}
                            {cand.matchType === "h" ? ` · ${t("player.hash_match")}` : ""}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
            <div className="drawer-section-label">{t("player.timing_appearance")}</div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 13 }}>
                {t("player.delay", { val: `${subDelaySec >= 0 ? "+" : ""}${subDelaySec.toFixed(2)}` })}
                {subAutoSyncStatus && (
                  <span style={{ marginLeft: 8, fontSize: 11, color: "var(--accent, #e8c99b)" }}>
                    {subAutoSyncStatus}
                  </span>
                )}
              </span>
              <div style={{ display: "flex", alignItems: "center" }}>
                <button className="btn-secondary" style={{ padding: "5px 10px", marginRight: 6 }} onClick={onAutoSyncNow}>
                  <RefreshCw size={13} style={{ marginRight: 4, verticalAlign: "middle" }} />
                  {t("player.auto_sync")}
                </button>
                <button
                  className="btn-secondary"
                  style={{
                    padding: "5px 10px",
                    color: Math.abs(subDelaySec) >= 0.01 ? "var(--accent, #f3d9b1)" : undefined,
                  }}
                  onClick={() => {
                    setEditingDelay(false);
                    onSubDelayReset();
                  }}
                >
                  {t("player.reset_delay")}
                </button>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <button className="btn-secondary" style={{ padding: "5px 9px" }} onClick={() => onSubDelayChange(-0.5)}>
                -0.5s
              </button>
              <button className="btn-secondary" style={{ padding: "5px 9px" }} onClick={() => onSubDelayChange(-0.1)}>
                -0.1s
              </button>
              {editingDelay ? (
                <input
                  autoFocus
                  className="input-field"
                  style={{ width: 82, padding: "4px 6px", fontSize: 13, textAlign: "center" }}
                  value={delayDraft}
                  placeholder="0.0"
                  onChange={(e) => setDelayDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const p = parseFloat(delayDraft.replace(",", "."));
                      if (Number.isFinite(p)) onSubDelaySet(p);
                      setEditingDelay(false);
                    } else if (isBackKey(e.nativeEvent)) {
                      e.stopPropagation();
                      setEditingDelay(false);
                    }
                  }}
                  onBlur={() => {
                    const p = parseFloat(delayDraft.replace(",", "."));
                    if (Number.isFinite(p)) onSubDelaySet(p);
                    setEditingDelay(false);
                  }}
                />
              ) : (
                <button
                  className="btn-secondary"
                  style={{ padding: "5px 10px", minWidth: 74, textAlign: "center", fontVariantNumeric: "tabular-nums" }}
                  title={t("player.type_delay_hint")}
                  onClick={() => {
                    setDelayDraft(subDelaySec === 0 ? "0" : subDelaySec.toFixed(2));
                    setEditingDelay(true);
                  }}
                >
                  {subDelaySec >= 0 ? `+${subDelaySec.toFixed(2)}` : subDelaySec.toFixed(2)}s
                </button>
              )}
              <button className="btn-secondary" style={{ padding: "5px 9px" }} onClick={() => onSubDelayChange(0.1)}>
                +0.1s
              </button>
              <button className="btn-secondary" style={{ padding: "5px 9px" }} onClick={() => onSubDelayChange(0.5)}>
                +0.5s
              </button>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 13 }}>{t("player.color")}</span>
              <div style={{ display: "flex" }}>
                {[
                  { label: t("sub.color_white"), val: "#FFFFFF" },
                  { label: t("sub.color_yellow"), val: "#FDE047" },
                  { label: t("sub.color_cyan"), val: "#67E8F9" },
                  { label: t("sub.color_green"), val: "#86EFAC" },
                ].map((c) => (
                  <button
                    key={c.val}
                    className={`tab-btn ${subColor.toUpperCase() === c.val ? "active" : ""}`}
                    style={{ padding: "4px 8px", fontSize: 12, marginLeft: 5 }}
                    onClick={() => onSubColorChange(c.val)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 13 }}>{t("player.position")}</span>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end" }}>
                {[
                  { label: t("sub.pos_top"), val: 12 },
                  { label: t("sub.pos_upper"), val: 25 },
                  { label: t("sub.pos_raised"), val: 80 },
                  { label: t("sub.pos_default"), val: 90 },
                  { label: t("sub.pos_bottom"), val: 96 },
                ].map((p) => (
                  <button
                    key={p.val}
                    className={`tab-btn ${subPos === p.val ? "active" : ""}`}
                    style={{ padding: "4px 8px", fontSize: 11.5, marginLeft: 4, marginBottom: 4 }}
                    onClick={() => onSubPosChange(p.val)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 13 }}>{t("player.size")}</span>
              <div style={{ display: "flex" }}>
                {[0.8, 1.0, 1.25, 1.5].map((sc) => (
                  <button
                    key={sc}
                    className={`tab-btn ${subScale === sc ? "active" : ""}`}
                    style={{ padding: "4px 9px", fontSize: 12, marginLeft: 5 }}
                    onClick={() => onSubScaleChange(sc)}
                  >
                    {sc}x
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <span style={{ fontSize: 13 }}>{t("player.speed")}</span>
              <div style={{ display: "flex" }}>
                {[0.75, 1.0, 1.25, 1.5, 2.0].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className={`tab-btn ${playbackSpeed === sp ? "active" : ""}`}
                    style={{ padding: "4px 8px", fontSize: 12, marginLeft: 5 }}
                    onClick={() => onSpeedChange(sp)}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="drawer-item"
              data-testid="drawer-change-stream-btn"
              onClick={() => setDrawer("sources")}
            >
              <span>
                <Layers size={15} style={{ marginRight: 8, verticalAlign: "middle" }} />
                {t("player.change_stream")} ({streams.length})
              </span>
              <span style={{ fontSize: 12, opacity: 0.7 }}>›</span>
            </button>
          </div>
        </div>
      )}

      {/* Sources Drawer */}
      {drawer === "sources" && (
        <div className="player-drawer">
          <div className="drawer-header">
            <div style={{ fontSize: 18, fontWeight: 700 }}>
              {t("common.sources")} ({streams.length})
            </div>
            <button className="icon-btn" aria-label={t("common.close")} onClick={() => setDrawer("none")}>
              <X size={20} />
            </button>
          </div>
          {streams.map((st, idx) => {
            const warn = formatWarning(st);
            return (
              <button
                key={idx}
                className={`drawer-item ${idx === currentStreamIdx ? "active" : ""}`}
                style={{ display: "block", textAlign: "left" }}
                onClick={() => {
                  onSelectStream(idx);
                  setDrawer("none");
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  {st.quality}
                  {st.hdr ? ` · ${st.hdr}` : ""}
                  {st.audio ? ` · ${st.audio}` : ""}
                  {st.sizeLabel !== "—" ? ` · ${st.sizeLabel}` : ""}
                </div>
                <div style={{ fontSize: 12, opacity: 0.7, marginTop: 2 }}>
                  {st.addonName} · {st.release}
                </div>
                {warn && (
                  <div style={{ fontSize: 11, color: "#fbbf24", marginTop: 3 }}>
                    ⚠ {warn}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});
