import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  FastForward,
  Layers,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { findWorldLang, parseLangPrefs } from "../services/languages";
import {
  filterLanguageGroupsToPreferred,
  groupSubtitlesByLanguage,
  normalizeSubtitleLang,
  rankSubtitleCandidates,
} from "../services/stremio";
import { findActiveCues, type SubtitleCue } from "../services/subtitleSync";
import { isBackKey, WEBOS_KEY } from "../services/tvNav";
import type { AddonSubtitle, RankedStream, TimelineMarker } from "../services/types";

export interface EmbeddedTrackInfo {
  id: number;
  label: string;
  lang: string;
  selected: boolean;
}

interface Props {
  title: string;
  subtitle?: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  streamUrl: string;
  timePos: number;
  duration: number;
  bufferedEnd: number;
  paused: boolean;
  buffering: boolean;
  muted: boolean;
  streams: RankedStream[];
  currentStreamIdx: number;
  addonSubtitles: AddonSubtitle[];
  addonSubsLoading: boolean;
  preferredSubLangs: string;
  rememberedSubLang?: string | null;
  activeSubLang?: string | null;
  activeSubCues: SubtitleCue[];
  activeSubLabel?: string;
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
  failoverBanner: string | null;
  nextEpisodeTitle?: string;
  playbackError: string | null;
  onBack: () => void;
  onTogglePause: () => void;
  onSeek: (targetSec: number) => void;
  onToggleMute: () => void;
  onSelectStream: (idx: number) => void;
  onSwitchNextStream: () => void;
  onAcceptLowerQuality?: () => void;
  onSelectAudioTrack: (idx: number) => void;
  onSelectEmbeddedSub: (idx: number | null) => void;
  onSelectAddonSubtitle: (sub: AddonSubtitle) => void;
  onSelectSubOff: () => void;
  onSubDelayChange: (deltaSec: number) => void;
  onSubDelayReset: () => void;
  onAutoSyncNow: () => void;
  onSubPosChange: (pos: number) => void;
  onSubScaleChange: (scale: number) => void;
  onSubColorChange: (color: string) => void;
  onSpeedChange: (speed: number) => void;
  onSkipActiveMarker: () => void;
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

function formatClock(d: Date): string {
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${String(m).padStart(2, "0")} ${ampm}`;
}

export const PlayerOverlay: React.FC<Props> = ({
  title,
  subtitle,
  videoRef,
  streamUrl,
  timePos,
  duration,
  bufferedEnd,
  paused,
  buffering,
  muted,
  streams,
  currentStreamIdx,
  addonSubtitles,
  addonSubsLoading,
  preferredSubLangs,
  rememberedSubLang,
  activeSubLang,
  activeSubCues,
  activeSubLabel,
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
  failoverBanner,
  nextEpisodeTitle,
  playbackError,
  onBack,
  onTogglePause,
  onSeek,
  onToggleMute,
  onSelectStream,
  onSwitchNextStream,
  onAcceptLowerQuality,
  onSelectAudioTrack,
  onSelectEmbeddedSub,
  onSelectAddonSubtitle,
  onSelectSubOff,
  onSubDelayChange,
  onSubDelayReset,
  onAutoSyncNow,
  onSubPosChange,
  onSubScaleChange,
  onSubColorChange,
  onSpeedChange,
  onSkipActiveMarker,
  onPlayNextEpisode,
}) => {
  const [hudVisible, setHudVisible] = useState(true);
  const [drawer, setDrawer] = useState<"none" | "subs" | "sources">("none");
  const [expandedLangCode, setExpandedLangCode] = useState<string | null>(null);
  const [subFilter, setSubFilter] = useState("");
  const [nowClock, setNowClock] = useState(() => new Date());
  const hideTimerRef = useRef<number | undefined>(undefined);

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

  useEffect(() => {
    if (drawer !== "none" || paused) {
      setHudVisible(true);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    } else {
      wakeHud();
    }
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [drawer, paused]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      wakeHud();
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
        } else {
          onBack();
        }
        e.preventDefault();
        return;
      }

      if (drawer !== "none") return;

      if (e.key === " " || e.key === "MediaPlayPause") {
        onTogglePause();
        e.preventDefault();
      } else if (e.keyCode === WEBOS_KEY.PLAY) {
        if (paused) onTogglePause();
        e.preventDefault();
      } else if (e.keyCode === WEBOS_KEY.PAUSE) {
        if (!paused) onTogglePause();
        e.preventDefault();
      } else if (e.keyCode === WEBOS_KEY.STOP) {
        onBack();
        e.preventDefault();
      } else if (e.key === "ArrowLeft" || e.keyCode === WEBOS_KEY.REWIND) {
        onSeek(Math.max(0, timePos - 10));
        e.preventDefault();
      } else if (e.key === "ArrowRight" || e.keyCode === WEBOS_KEY.FAST_FORWARD) {
        onSeek(Math.min(duration || timePos + 10, timePos + 10));
        e.preventDefault();
      } else if (e.key === "Tab") {
        if (notifySkipText) {
          onSkipActiveMarker();
          e.preventDefault();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer, paused, timePos, duration, notifySkipText, onBack, onTogglePause, onSeek, onSkipActiveMarker]);

  const activeCueLines = useMemo(() => {
    if (activeSubCues.length === 0) return [];
    return findActiveCues(activeSubCues, timePos - subDelaySec);
  }, [activeSubCues, timePos, subDelaySec]);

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
      return allGroups.filter(
        (g) => g.name.toLowerCase().includes(q) || g.code.toLowerCase().includes(q)
      );
    }
    return filterLanguageGroupsToPreferred(
      allGroups,
      preferredSubLangs,
      activeSubLang || rememberedSubLang || undefined
    );
  }, [allGroups, preferredSubLangs, subFilter, activeSubLang, rememberedSubLang]);

  const visibleEmbeddedSubs = useMemo(() => {
    if (preferredCodes.length === 0) return embeddedTextTracks;
    const filtered = embeddedTextTracks.filter((t) => {
      if (t.selected) return true;
      return preferredCodes.some((p) => langMatches(t.lang, p));
    });
    return filtered.length > 0 ? filtered : embeddedTextTracks;
  }, [embeddedTextTracks, preferredCodes]);

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (timePos / duration) * 100)) : 0;
  const bufferPct = duration > 0 ? Math.min(100, Math.max(0, (bufferedEnd / duration) * 100)) : 0;
  const remainingSec = Math.max(0, duration - timePos);
  const endClock = new Date(nowClock.getTime() + remainingSec * 1000);
  const curStream = streams[currentStreamIdx];

  const showNextEpCard = Boolean(nextEpisodeTitle && duration > 120 && remainingSec <= 90 && remainingSec > 0);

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

      {/* Buffering Spinner */}
      {buffering && !playbackError && (
        <div className="player-center-status">
          <div className="spinner" />
          <div style={{ marginTop: 12, fontSize: 16, color: "#e5e7eb" }}>Buffering…</div>
        </div>
      )}

      {/* Playback Error */}
      {playbackError && (
        <div className="player-center-status error-box">
          <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Playback Issue</div>
          <div style={{ fontSize: 14, color: "rgba(255,255,255,0.8)", marginBottom: 14 }}>
            {playbackError}
          </div>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <button className="btn-primary" style={{ marginRight: 10 }} onClick={onSwitchNextStream}>
              Try Next Stream
            </button>
            <button className="btn-secondary" onClick={onBack}>
              Back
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
        <div className="player-top-toast" style={{ top: failoverBanner ? 140 : 90, display: "flex", alignItems: "center" }}>
          <span style={{ marginRight: 12 }}>Buffering repeatedly</span>
          <button
            className="btn-primary"
            style={{ padding: "5px 12px", fontSize: 13 }}
            onClick={onAcceptLowerQuality}
          >
            Switch to {lowerQualityOfferLabel}
          </button>
        </div>
      )}

      {/* Skip Intro / Outro Pill */}
      {notifySkipText && (
        <button className="skip-pill" onClick={onSkipActiveMarker}>
          <SkipForward size={16} style={{ marginRight: 8 }} />
          {notifySkipText}
        </button>
      )}

      {/* Next Episode Card */}
      {showNextEpCard && onPlayNextEpisode && (
        <button className="next-ep-card" onClick={onPlayNextEpisode}>
          <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 1, opacity: 0.7 }}>
            Up Next
          </div>
          <div style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>{nextEpisodeTitle}</div>
        </button>
      )}

      {/* Top HUD */}
      <div className={`player-hud-top ${hudVisible ? "visible" : ""}`}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <button className="icon-btn" onClick={onBack} title="Back" style={{ marginRight: 14 }}>
            <ArrowLeft size={22} />
          </button>
          <div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{title}</div>
            {subtitle && (
              <div style={{ fontSize: 14, color: "rgba(243,244,247,0.75)", marginTop: 2 }}>{subtitle}</div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center" }}>
          <span className="pill-badge" style={{ marginRight: 10 }}>
            {formatClock(nowClock)}
            {duration > 0 ? ` · Ends ${formatClock(endClock)}` : ""}
          </span>
          {curStream && (
            <span className="pill-badge">
              {curStream.quality}
              {curStream.hdr ? ` · ${curStream.hdr}` : ""}
              {curStream.audio ? ` · ${curStream.audio}` : ""}
            </span>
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
            <button className="icon-btn" onClick={onToggleMute} style={{ marginRight: 14 }}>
              {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>
            <span style={{ fontSize: 15, fontVariantNumeric: "tabular-nums" }}>
              {fmtTime(timePos)} / {fmtTime(duration)}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center" }}>
            {subAutoSyncStatus && (
              <span className="pill-badge" style={{ marginRight: 10, fontSize: 12 }}>
                {subAutoSyncStatus}
              </span>
            )}
            <button
              className="btn-secondary"
              style={{ marginRight: 8 }}
              onClick={onSwitchNextStream}
              title="Switch to next stream"
            >
              <FastForward size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
              Switch Stream
            </button>
            <button
              className="btn-secondary"
              style={{ marginRight: 8 }}
              onClick={() => setDrawer(drawer === "sources" ? "none" : "sources")}
            >
              <Layers size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
              Sources
            </button>
            <button
              className="btn-secondary"
              onClick={() => setDrawer(drawer === "subs" ? "none" : "subs")}
            >
              <Subtitles size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
              Audio &amp; Subs
            </button>
          </div>
        </div>
      </div>

      {/* Audio & Subtitles Drawer */}
      {drawer === "subs" && (
        <div className="player-drawer">
          <div className="drawer-header">
            <div style={{ fontSize: 18, fontWeight: 700 }}>Audio &amp; Subtitles</div>
            <button className="icon-btn" onClick={() => setDrawer("none")}>
              <X size={20} />
            </button>
          </div>

          {embeddedAudioTracks.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <div className="drawer-section-label">Audio Track</div>
              {embeddedAudioTracks.map((t) => (
                <button
                  key={t.id}
                  className={`drawer-item ${t.selected ? "active" : ""}`}
                  onClick={() => onSelectAudioTrack(t.id)}
                >
                  <span>{t.label || findWorldLang(t.lang)?.name || `Track ${t.id + 1}`}</span>
                  <span style={{ fontSize: 12, opacity: 0.7 }}>{t.lang}</span>
                </button>
              ))}
            </div>
          )}

          <div style={{ marginBottom: 18 }}>
            <div className="drawer-section-label">Subtitles</div>
            <button
              className={`drawer-item ${!activeSubLabel && !activeSubLang ? "active" : ""}`}
              onClick={onSelectSubOff}
            >
              <span>Off</span>
            </button>

            {visibleEmbeddedSubs.map((t) => (
              <button
                key={`emb-${t.id}`}
                className={`drawer-item ${t.selected ? "active" : ""}`}
                onClick={() => onSelectEmbeddedSub(t.id)}
              >
                <span>{t.label || findWorldLang(t.lang)?.name || `Embedded ${t.id + 1}`}</span>
                <span style={{ fontSize: 12, opacity: 0.7 }}>In-file</span>
              </button>
            ))}

            <input
              className="input-field"
              placeholder="Search all languages..."
              value={subFilter}
              onChange={(e) => setSubFilter(e.target.value)}
              style={{ width: "100%", marginTop: 10, marginBottom: 8 }}
            />

            {addonSubsLoading && (
              <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "6px 0" }}>
                Loading addon subtitles…
              </div>
            )}

            {visibleGroups.map((g) => {
              const isSelected = Boolean(activeSubLang && langMatches(activeSubLang, g.code));
              const prioIdx = preferredCodes.findIndex((p) => p === g.code);
              const isExpanded = expandedLangCode === g.code;
              const rankedFiles = isExpanded
                ? rankSubtitleCandidates(g.candidates, { releaseText: curStream?.release || "" })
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
                        });
                        if (ranked[0]) onSelectAddonSubtitle(ranked[0]);
                      }}
                    >
                      <span>
                        {prioIdx >= 0 ? `#${prioIdx + 1} ` : ""}
                        {findWorldLang(g.code)?.name || g.name}
                      </span>
                      <span style={{ fontSize: 12, opacity: 0.7 }}>{g.count} files</span>
                    </button>
                    <button
                      className="btn-secondary"
                      style={{ padding: "9px 10px", fontSize: 12 }}
                      onClick={() => setExpandedLangCode(isExpanded ? null : g.code)}
                      title="Browse individual subtitle files"
                    >
                      {isExpanded ? "Hide" : "Files"}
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
                            {cand.label || cand.releaseName || `Subtitle ${fi + 1}`}
                          </div>
                          <div style={{ opacity: 0.65, fontSize: 11, marginTop: 2 }}>
                            {cand.addonName}{cand.matchType === "h" ? " · Hash match" : ""}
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
            <div className="drawer-section-label">Timing &amp; Appearance</div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 13 }}>Delay: {subDelaySec >= 0 ? "+" : ""}{subDelaySec.toFixed(1)}s</span>
              <div style={{ display: "flex", alignItems: "center" }}>
                <button className="btn-secondary" style={{ padding: "5px 10px", marginRight: 6 }} onClick={onAutoSyncNow}>
                  <RefreshCw size={13} style={{ marginRight: 4, verticalAlign: "middle" }} />
                  Auto-Sync
                </button>
                <button className="btn-secondary" style={{ padding: "5px 10px", marginRight: 6 }} onClick={onSubDelayReset}>
                  0s
                </button>
                <button className="btn-secondary" style={{ padding: "5px 10px", marginRight: 6 }} onClick={() => onSubDelayChange(-0.5)}>
                  -0.5s
                </button>
                <button className="btn-secondary" style={{ padding: "5px 10px" }} onClick={() => onSubDelayChange(0.5)}>
                  +0.5s
                </button>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 13 }}>Color</span>
              <div style={{ display: "flex" }}>
                {[
                  { label: "White", val: "#FFFFFF" },
                  { label: "Yellow", val: "#FDE047" },
                  { label: "Cyan", val: "#67E8F9" },
                  { label: "Green", val: "#86EFAC" },
                ].map((c) => (
                  <button
                    key={c.label}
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
              <span style={{ fontSize: 13 }}>Position</span>
              <div style={{ display: "flex" }}>
                {[
                  { label: "Top", val: 12 },
                  { label: "Raised", val: 80 },
                  { label: "Default", val: 90 },
                ].map((p) => (
                  <button
                    key={p.label}
                    className={`tab-btn ${subPos === p.val ? "active" : ""}`}
                    style={{ padding: "4px 9px", fontSize: 12, marginLeft: 5 }}
                    onClick={() => onSubPosChange(p.val)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 13 }}>Size</span>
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
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13 }}>Speed</span>
              <div style={{ display: "flex" }}>
                {[0.75, 1.0, 1.25, 1.5, 2.0].map((sp) => (
                  <button
                    key={sp}
                    className={`tab-btn ${playbackSpeed === sp ? "active" : ""}`}
                    style={{ padding: "4px 8px", fontSize: 12, marginLeft: 5 }}
                    onClick={() => onSpeedChange(sp)}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sources Drawer */}
      {drawer === "sources" && (
        <div className="player-drawer">
          <div className="drawer-header">
            <div style={{ fontSize: 18, fontWeight: 700 }}>Sources ({streams.length})</div>
            <button className="icon-btn" onClick={() => setDrawer("none")}>
              <X size={20} />
            </button>
          </div>
          {streams.map((st, idx) => (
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
              {st.codecWarning && (
                <div style={{ fontSize: 11, color: "#fbbf24", marginTop: 3 }}>
                  ⚠ {st.codecWarning}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
