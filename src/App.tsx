import React, { useCallback, useEffect, useRef, useState } from "react";
import { TopBar, type NavTab } from "./components/TopBar";
import { PlayerOverlay, type EmbeddedTrackInfo } from "./components/PlayerOverlay";
import { ProfilePicker } from "./components/ProfilePicker";
import { SourcesModal } from "./components/SourcesModal";
import { AddonsPage } from "./pages/AddonsPage";
import { DetailsPage } from "./pages/DetailsPage";
import { DiscoverPage } from "./pages/DiscoverPage";
import { HomePage, type CatalogRail } from "./pages/HomePage";
import { LibraryPage } from "./pages/LibraryPage";
import { SearchPage, type SearchState } from "./pages/SearchPage";
import { SettingsPage } from "./pages/SettingsPage";
import { pickBestAudioTrackIndex } from "./services/audioSelector";
import { computeOpenSubtitlesHash, nativeFetchBytes, platformBack } from "./services/http";
import { useI18n } from "./services/i18n";
import { inferOriginalLanguage, parseLangPrefs } from "./services/languages";
import { fetchAnimeAiringSeason, fetchAnimeScheduleToday } from "./services/metadata";
import {
  canonicalTitleKey,
  getActiveProfileId,
  getTitleAudioLang,
  getTitleSpeed,
  getTitleSubLang,
  getWatchedVideoIds,
  loadProfiles,
  normalizeUiScale,
  setActiveProfileId,
  setTitleAudioLang,
  setTitleSpeed,
  setTitleSubLang,
  setWatchedVideoIds,
  updateProfile,
} from "./services/profiles";
import {
  buildStremioLibraryPutItem,
  computeSafeResumeSecs,
  dedupeContinueWatching,
  DEFAULT_CINEMETA_ADDON,
  extractImdbId,
  fetchAddonManifest,
  fetchCatalog,
  fetchMeta,
  fetchStreams,
  fetchSubtitles,
  findMatchingRawLibraryItems,
  findNextEpisode,
  getAddons,
  getLibrary,
  groupSubtitlesByLanguage,
  isNextEpisodePendingRaw,
  isSameLibraryTitle,
  normalizeLibraryTimeSec,
  parseVideoId,
  pickAutoSubtitleGroup,
  pickBestReferenceSubtitle,
  pickConsensusReferenceCandidates,
  rankSubtitleCandidates,
  resolveLibraryTargetId,
  saveLibraryItem,
  saveLibraryItems,
} from "./services/stremio";
import {
  FAILOVER_MAX_TRIES,
  FAILOVER_STALL_MS,
  findLowerQualityFallback,
  rankStreams,
} from "./services/streamsResolver";
import {
  applyScaleToCues,
  clearCachedSyncOffset,
  computeSubtitleOffset,
  decodeSubtitleBytes,
  extractEmbeddedTrackCues,
  findActiveCues,
  getCachedSyncEntry,
  LiveWebOsAudioVadSyncer,
  LiveWebOsCueSyncer,
  parseSubtitleText,
  rawSubtitleUrl,
  resolveConsensusReferenceCues,
  setCachedSyncEntry,
  validateTargetScript,
  type SubtitleCue,
} from "./services/subtitleSync";
import { checkForUpdate } from "./services/updater";
import {
  autoOutroWindowMs,
  createSkipPromptState,
  dismissSkipPrompt,
  fetchIntroDbSegments,
  mergeTimelineMarkers,
  NEXT_EP_CARD_DURATION_MS,
  resetSkipPromptOnSeek,
  shouldAutoSkipIntro,
  shouldAutoSkipOutro,
  SKIP_PROMPT_DURATION_MS,
  stepSkipPrompt,
} from "./services/timelineMarkers";
import { clearFocusMemory, focusInitialInScope, installGlobalTvNav } from "./services/tvNav";
import type {
  AddonSubtitle,
  MetaPreview,
  Profile,
  ProfileSettings,
  RankedStream,
  StremioAddon,
  TimelineMarker,
} from "./services/types";

interface PlaybackSession {
  item: MetaPreview;
  videoId: string;
  title: string;
  subtitle?: string;
  streams: RankedStream[];
  currentIdx: number;
  attempts: number;
  startSecs: number;
  isBinge?: boolean;
  videoHash?: string;
  videoSize?: number;
  streamCorsAllowed?: boolean;
}

export const App: React.FC = () => {
  const { setLang, t } = useI18n();
  const [profiles, setProfiles] = useState<Profile[]>(() => loadProfiles());
  const [activeProfile, setActiveProfile] = useState<Profile | null>(() => {
    const list = loadProfiles();
    const savedId = getActiveProfileId();
    return list.find((p) => p.id === savedId) ?? (list.length === 1 && !list[0].pinHash ? list[0] : null);
  });

  const [tab, setTab] = useState<NavTab>("home");
  const [selectedItem, setSelectedItem] = useState<MetaPreview | null>(null);
  const [addons, setAddons] = useState<StremioAddon[]>([DEFAULT_CINEMETA_ADDON]);
  const [rails, setRails] = useState<CatalogRail[]>([]);
  const [animeRails, setAnimeRails] = useState<CatalogRail[]>([]);
  const [libraryItems, setLibraryItems] = useState<MetaPreview[]>([]);
  const [continueWatching, setContinueWatching] = useState<MetaPreview[]>([]);
  const [continueMenuItem, setContinueMenuItem] = useState<MetaPreview | null>(null);
  const [loadingCatalogs, setLoadingCatalogs] = useState(false);
  const [searchState, setSearchState] = useState<SearchState>({
    query: "",
    results: [],
    typeFilter: "all",
  });

  const [sourcesModal, setSourcesModal] = useState<{
    item: MetaPreview;
    videoId: string;
    label?: string;
    rawStreams: Array<{ addonName: string; stream: any }>;
    streams: RankedStream[];
    loading: boolean;
  } | null>(null);

  const [session, setSession] = useState<PlaybackSession | null>(null);
  const [timePos, setTimePos] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [paused, setPaused] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [watchedTick, setWatchedTick] = useState(0);

  const [addonSubtitles, setAddonSubtitles] = useState<AddonSubtitle[]>([]);
  const [addonSubsLoading, setAddonSubsLoading] = useState(false);
  const [activeSubCues, setActiveSubCues] = useState<SubtitleCue[]>([]);
  const [activeCueLines, setActiveCueLines] = useState<string[]>([]);
  const [activeSubLang, setActiveSubLang] = useState<string | null>(null);
  const [activeSubLabel, setActiveSubLabel] = useState<string | undefined>(undefined);
  const [activeSubSource, setActiveSubSource] = useState<"none" | "embedded" | "addon">("none");
  const [triedSubUrls, setTriedSubUrls] = useState<string[]>([]);
  const [subDelaySec, setSubDelaySec] = useState(0);
  const [subAutoSyncStatus, setSubAutoSyncStatus] = useState("");
  const [embeddedAudioTracks, setEmbeddedAudioTracks] = useState<EmbeddedTrackInfo[]>([]);
  const [embeddedTextTracks, setEmbeddedTextTracks] = useState<EmbeddedTrackInfo[]>([]);

  const [markers, setMarkers] = useState<TimelineMarker[]>([]);
  const [notifySkipText, setNotifySkipText] = useState("");
  const [showNextEpCard, setShowNextEpCard] = useState(false);
  const [failoverBanner, setFailoverBanner] = useState<string | null>(null);
  const [lowerQualityOfferIdx, setLowerQualityOfferIdx] = useState<number | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [nextEpPreview, setNextEpPreview] = useState<{ videoId: string; label: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<PlaybackSession | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const timeUpdateUiRef = useRef(0);
  const progressSavedAtRef = useRef(0);
  const eofHandledRef = useRef(false);
  const introDbResolvedRef = useRef(false);
  const introAutoFallbackDoneRef = useRef(false);
  const outroAutoSkippedRef = useRef(false);
  const introAutoSkippedRef = useRef<Set<number>>(new Set());
  const skipPromptStateRef = useRef(createSkipPromptState());
  const activeSkipPromptKeyRef = useRef<string | null>(null);
  const startSeekAppliedRef = useRef(false);
  const bufferTimestampsRef = useRef<number[]>([]);
  const activeSubAutoSyncedRef = useRef(false);
  const subManualOverrideRef = useRef(false);
  const activeSubUrlRef = useRef<string | null>(null);
  const activeSubRef = useRef<AddonSubtitle | null>(null);
  const activeSubRawCuesRef = useRef<SubtitleCue[]>([]);
  const liveSyncerRef = useRef<LiveWebOsCueSyncer | null>(null);
  const liveTrackCleanupRef = useRef<(() => void) | null>(null);
  const vadSyncerRef = useRef<LiveWebOsAudioVadSyncer | null>(null);
  const vadTimerRef = useRef<number | undefined>(undefined);
  const audioGraphMapRef = useRef<WeakMap<HTMLVideoElement, { ctx: AudioContext; source: MediaElementAudioSourceNode; analyser: AnalyserNode }>>(new WeakMap());
  const hudVisibleRef = useRef(true);
  const activeSubCuesRef = useRef<SubtitleCue[]>([]);
  const subDelaySecRef = useRef(0);
  const lastCueKeyRef = useRef("");
  const streamSubGenRef = useRef(0);
  const rawLibraryMapRef = useRef<Map<string, any>>(new Map());
  const activeMarkerRef = useRef<TimelineMarker | null>(null);
  const hasRenderedVideoRef = useRef(false);
  const noVideoTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    activeSubCuesRef.current = activeSubCues;
  }, [activeSubCues]);

  useEffect(() => {
    subDelaySecRef.current = subDelaySec;
  }, [subDelaySec]);

  const cleanupLiveSync = useCallback(() => {
    if (vadTimerRef.current !== undefined) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = undefined;
    }
    vadSyncerRef.current = null;
    if (liveTrackCleanupRef.current) {
      try {
        liveTrackCleanupRef.current();
      } catch {
        // ignore
      }
      liveTrackCleanupRef.current = null;
    }
    liveSyncerRef.current = null;
  }, []);

  const startAudioVadSync = useCallback(
    (rawCues: SubtitleCue[], targetSub: AddonSubtitle | null, cacheKey: string): boolean => {
      if (vadTimerRef.current !== undefined) {
        window.clearInterval(vadTimerRef.current);
        vadTimerRef.current = undefined;
      }
      if (!activeProfile || activeProfile.settings.autoSyncSubs === false) return false;
      if (subManualOverrideRef.current || rawCues.length < 10) return false;
      const vid = videoRef.current;
      const sess = sessionRef.current;
      if (!vid || !sess) return false;
      const streamUrl = sess.streams[sess.currentIdx]?.url || "";
      let sameOrigin = false;
      try {
        sameOrigin = new URL(streamUrl, window.location.href).origin === window.location.origin;
      } catch {
        sameOrigin = false;
      }
      if (!sameOrigin && !sess.streamCorsAllowed) return false;

      const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return false;

      try {
        let graph = audioGraphMapRef.current.get(vid);
        if (!graph) {
          const ctx: AudioContext = new AudioCtx();
          const source = ctx.createMediaElementSource(vid);
          source.connect(ctx.destination);
          const filter = ctx.createBiquadFilter();
          filter.type = "bandpass";
          filter.frequency.value = 1200;
          filter.Q.value = 0.7;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(filter);
          filter.connect(analyser);
          graph = { ctx, source, analyser };
          audioGraphMapRef.current.set(vid, graph);
        }
        if (graph.ctx.state === "suspended") {
          graph.ctx.resume().catch(() => {});
        }
        const syncer = new LiveWebOsAudioVadSyncer();
        syncer.loadExternal(rawCues);
        vadSyncerRef.current = syncer;
        const buf = new Float32Array(graph.analyser.fftSize);
        const analyser = graph.analyser;

        vadTimerRef.current = window.setInterval(() => {
          if (
            subManualOverrideRef.current ||
            (targetSub && activeSubUrlRef.current !== targetSub.url) ||
            syncer.locked
          ) {
            if (vadTimerRef.current !== undefined) {
              window.clearInterval(vadTimerRef.current);
              vadTimerRef.current = undefined;
            }
            return;
          }
          if (!vid || vid.paused || vid.readyState < 2) return;
          analyser.getFloatTimeDomainData(buf);
          let sumSq = 0;
          for (let i = 0; i < buf.length; i++) sumSq += buf[i] * buf[i];
          const rms = Math.sqrt(sumSq / buf.length);
          const rmsDb = rms > 1e-5 ? 20 * Math.log10(rms) : -80;
          const hit = syncer.onAudioRms(vid.currentTime || 0, rmsDb);
          if (hit) {
            setSubDelaySec(hit.offsetSec);
            subDelaySecRef.current = hit.offsetSec;
            if (cacheKey) setCachedSyncEntry(cacheKey, hit.offsetSec, 1.0);
            activeSubAutoSyncedRef.current = true;
            setSubAutoSyncStatus(
              Math.abs(hit.offsetSec) < 0.08
                ? t("player.synced_in_sync")
                : t("player.synced_audio", { offset: `${hit.offsetSec >= 0 ? "+" : ""}${hit.offsetSec.toFixed(1)}` })
            );
            if (syncer.locked && vadTimerRef.current !== undefined) {
              window.clearInterval(vadTimerRef.current);
              vadTimerRef.current = undefined;
            }
          }
        }, 50);
        return true;
      } catch {
        return false;
      }
    },
    [activeProfile, t]
  );

  const buildSyncCacheKey = useCallback((sess: PlaybackSession | null, subUrl: string | null | undefined): string => {
    if (!sess || !subUrl) return "";
    const st = sess.streams[sess.currentIdx];
    const streamId = sess.videoHash || st?.release || st?.url || String(sess.currentIdx);
    return `${sess.videoId}:${streamId}:${subUrl}`;
  }, []);

  const teardownVideoElement = useCallback((vid: HTMLVideoElement | null) => {
    if (noVideoTimerRef.current) {
      window.clearTimeout(noVideoTimerRef.current);
      noVideoTimerRef.current = undefined;
    }
    if (!vid) return;
    try {
      vid.pause();
      vid.removeAttribute("src");
      vid.load();
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    document.body.classList.toggle("oled-mode", Boolean(activeProfile?.settings.oledMode));
  }, [activeProfile?.settings.oledMode]);

  useEffect(() => {
    const pct = normalizeUiScale(activeProfile?.settings.uiScale);
    const scale = pct / 100;
    const hudScale = Math.min(scale, 1.5);
    const root = document.documentElement;
    root.style.setProperty("--ui-scale", String(scale));
    root.style.setProperty("--ui-hud-scale", String(hudScale));
    root.style.setProperty("--ui-inv-scale", String(1 / scale));
    root.setAttribute("data-ui-scale", String(pct));
  }, [activeProfile?.settings.uiScale]);

  useEffect(() => {
    setSearchState({ query: "", results: [], typeFilter: "all" });
  }, [activeProfile?.id]);

  // Auto-focus first meaningful element whenever navigating between screens
  useEffect(() => {
    if (!activeProfile || session || sourcesModal) return;
    clearFocusMemory();
    const main = document.querySelector(".main-content") as HTMLElement | null;
    if (main) main.scrollTop = 0;
    const id = window.setTimeout(() => focusInitialInScope(), 60);
    return () => window.clearTimeout(id);
  }, [activeProfile?.id, tab, selectedItem?.id, Boolean(session), Boolean(sourcesModal)]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Non-blocking startup update check
  useEffect(() => {
    checkForUpdate()
      .then((res) => {
        if (res.hasUpdate) {
          showToast(t("settings.update_toast", { version: res.latestVersion }));
        }
      })
      .catch(() => {});
  }, [showToast, t]);

  // Global TV D-pad & LG Back button handling
  useEffect(() => {
    return installGlobalTvNav(() => {
      if (sessionRef.current) return false; // PlayerOverlay handles Back
      if (sourcesModal) {
        setSourcesModal(null);
        return true;
      }
      if (selectedItem) {
        setSelectedItem(null);
        return true;
      }
      if (tab !== "home") {
        const activeEl = document.activeElement as HTMLElement | null;
        const inTopBar = Boolean(activeEl && activeEl.closest(".top-bar"));
        if (!inTopBar && ["movies", "shows", "discover", "library", "anime"].includes(tab)) {
          const topActive = document.querySelector(".top-bar .top-bar-tab.active") as HTMLElement | null;
          if (topActive) {
            topActive.focus();
            return true;
          }
        }
        setTab("home");
        return true;
      }
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl && activeEl.closest(".main-content")) {
        const topActive = document.querySelector(".top-bar .top-bar-tab.active") as HTMLElement | null;
        if (topActive) {
          topActive.focus();
          return true;
        }
      }
      if (platformBack()) {
        return true;
      }
      return false;
    });
  }, [sourcesModal, selectedItem, tab]);

  // Load library, continue watching, addons, catalogs, and anime schedule
  useEffect(() => {
    if (!activeProfile) return;
    let cancelled = false;
    setLoadingCatalogs(true);

    const loadLibraryTask = (async () => {
      try {
        if (activeProfile.authKey) {
          const libRaw = await getLibrary(activeProfile.authKey);
          if (cancelled) return;
          const rawMap = new Map<string, any>();
          for (const x of libRaw) {
            if (x && x._id) rawMap.set(x._id, x);
          }
          rawLibraryMapRef.current = rawMap;

          const toPreview = (x: any): MetaPreview => {
            const parsed = parseVideoId(x.state?.video_id);
            const rawOffset = Number(x.state?.timeOffset || 0);
            const rawDur = Number(x.state?.duration || 0);
            const { timeOffsetSec, durationSec } = normalizeLibraryTimeSec(rawOffset, rawDur);
            const pendingNext = isNextEpisodePendingRaw(x);
            return {
              id: x._id,
              imdb_id: extractImdbId(x._id, x.imdb_id, x.state?.video_id),
              type: x.type || "movie",
              name: x.name,
              poster: x.poster,
              background: x.background,
              releaseInfo: x.year ? String(x.year) : undefined,
              _progress: pendingNext
                ? {
                    timeOffset: 0,
                    duration: durationSec,
                    videoId: x.state?.video_id,
                    season: parsed.season,
                    episode: parsed.episode,
                    nextEpisodePending: true,
                  }
                : timeOffsetSec >= 5 && durationSec > 0
                ? {
                    timeOffset: timeOffsetSec,
                    duration: durationSec,
                    videoId: x.state?.video_id,
                    season: parsed.season,
                    episode: parsed.episode,
                  }
                : undefined,
            };
          };

          const myLibrary = libRaw.filter((x) => !x.removed && x._id && x.name).map(toPreview);
          const cwList = dedupeContinueWatching(
            libRaw
              .filter((x) => x.type !== "other" && (!x.removed || x.temp) && x._id && x.name)
              .sort((a, b) => {
                const cmp = String(b.state?.lastWatched || "").localeCompare(
                  String(a.state?.lastWatched || "")
                );
                if (cmp !== 0) return cmp;
                const aImdb = /^tt\d+$/i.test(String(a._id || "")) ? 1 : 0;
                const bImdb = /^tt\d+$/i.test(String(b._id || "")) ? 1 : 0;
                return bImdb - aImdb;
              })
              .map(toPreview)
              .filter(
                (m) =>
                  m._progress &&
                  (m._progress.nextEpisodePending ||
                    (m._progress.duration > 0 && m._progress.timeOffset / m._progress.duration < 0.9))
              )
          );

          if (!cancelled) {
            setLibraryItems(myLibrary);
            setContinueWatching(cwList);
          }
        } else {
          const rawGuest = localStorage.getItem(`alder_guest_lib_${activeProfile.id}`);
          const guestItems: MetaPreview[] = rawGuest ? JSON.parse(rawGuest) : [];
          if (!cancelled) {
            setLibraryItems(guestItems);
            setContinueWatching(
              dedupeContinueWatching(
                guestItems.filter(
                  (m) =>
                    m._progress &&
                    m._progress.duration > 0 &&
                    m._progress.timeOffset / m._progress.duration < 0.92
                )
              )
            );
          }
        }
      } catch {
        // ignore startup library error
      }
    })();

    const loadCatalogsTask = (async () => {
      try {
        const otherSharers = profiles.filter(
          (p) => p.id !== activeProfile.id && p.shareStreams && p.authKey
        );
        const [primaryAddons, sharedResults] = await Promise.all([
          getAddons(activeProfile.authKey),
          Promise.allSettled(otherSharers.map((sharer) => getAddons(sharer.authKey))),
        ]);

        let userAddons = primaryAddons.length > 0 ? [...primaryAddons] : [DEFAULT_CINEMETA_ADDON];
        for (const res of sharedResults) {
          if (res.status !== "fulfilled") continue;
          for (const a of res.value) {
            if (!a.flags?.official && !userAddons.some((u) => u.transportUrl === a.transportUrl)) {
              userAddons.push(a);
            }
          }
        }
        if (cancelled) return;
        setAddons(userAddons);

        const catTargets = userAddons
          .flatMap((addon) =>
            (addon.manifest.catalogs || [])
              .filter((c) => !c.extra?.some((e) => e.isRequired))
              .map((c) => ({ addon, c }))
          )
          .slice(0, 6);

        const loadedRails = await Promise.all(
          catTargets.map(async ({ addon, c }) => {
            try {
              const items = await fetchCatalog(addon, c.type, c.id);
              return {
                title: c.name || `${addon.manifest.name} · ${c.type}`,
                items: items.slice(0, 14),
              };
            } catch {
              return { title: c.name || addon.manifest.name, items: [] };
            }
          })
        );
        if (!cancelled) {
          setRails(loadedRails.filter((r) => r.items.length > 0));
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setLoadingCatalogs(false);
      }
    })();

    const loadAnimeTask = (async () => {
      try {
        const [sched, season] = await Promise.all([
          fetchAnimeScheduleToday(),
          fetchAnimeAiringSeason(),
        ]);
        if (!cancelled) {
          const nextAnimeRails: CatalogRail[] = [];
          if (sched.length > 0) nextAnimeRails.push({ title: "Airing Today", items: sched });
          if (season.length > 0) nextAnimeRails.push({ title: "Popular Airing This Season", items: season });
          setAnimeRails(nextAnimeRails);
        }
      } catch {
        // ignore
      }
    })();

    void Promise.allSettled([loadLibraryTask, loadCatalogsTask, loadAnimeTask]);
    return () => {
      cancelled = true;
    };
  }, [activeProfile?.id]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<ProfileSettings>) => {
      if (!activeProfile) return;
      const updated: Profile = {
        ...activeProfile,
        settings: { ...activeProfile.settings, ...patch },
      };
      setActiveProfile(updated);
      updateProfile(updated);
      setProfiles(loadProfiles());
    },
    [activeProfile]
  );

  const handleUpdateProfile = useCallback((next: Profile) => {
    setActiveProfile(next);
    updateProfile(next);
    setProfiles(loadProfiles());
  }, []);

  const persistProgress = useCallback(
    async (sess: PlaybackSession, offsetSec: number, durSec: number, markNextPending = false) => {
      if (!activeProfile) return;
      if (durSec <= 0) return;

      const safeOffset = Math.max(0, Math.min(durSec, offsetSec));
      const isFinished = !markNextPending && safeOffset / durSec >= 0.9;
      if (!markNextPending && !isFinished && safeOffset < 5) return;

      const targetId = resolveLibraryTargetId(rawLibraryMapRef.current, sess.item, sess.videoId);
      const parsed = parseVideoId(sess.videoId);
      const updatedPreview: MetaPreview = {
        ...sess.item,
        id: targetId,
        imdb_id: extractImdbId(targetId, sess.item.imdb_id, sess.videoId),
        _progress: isFinished && sess.item.type === "movie"
          ? undefined
          : markNextPending
          ? { timeOffset: 0, duration: durSec, videoId: sess.videoId, season: parsed.season, episode: parsed.episode, nextEpisodePending: true }
          : { timeOffset: safeOffset, duration: durSec, videoId: sess.videoId, season: parsed.season, episode: parsed.episode },
      };

      const existingRaw = rawLibraryMapRef.current.get(targetId);
      const putItem = buildStremioLibraryPutItem(existingRaw, {
        id: targetId,
        type: sess.item.type,
        name: sess.item.name,
        poster: sess.item.poster,
        background: sess.item.background,
        videoId: sess.videoId,
        timeOffsetSec: isFinished && sess.item.type === "movie" ? 0 : safeOffset,
        durationSec: durSec,
        nextEpisodePending: markNextPending,
        finished: isFinished && sess.item.type === "movie",
      });
      rawLibraryMapRef.current.set(targetId, putItem);

      const clearedAliases = findMatchingRawLibraryItems(rawLibraryMapRef.current, updatedPreview)
        .filter((raw) => String(raw._id) !== targetId && Number(raw.state?.timeOffset || 0) > 0)
        .map((raw) => {
          const rewound = buildStremioLibraryPutItem(raw, {
            id: String(raw._id),
            type: raw.type || sess.item.type,
            name: raw.name || sess.item.name,
            poster: raw.poster,
            background: raw.background,
            clearProgress: true,
          });
          rawLibraryMapRef.current.set(String(raw._id), rewound);
          return rewound;
        });

      setLibraryItems((prev) => {
        const next = !putItem.removed
          ? [updatedPreview, ...prev.filter((x) => !isSameLibraryTitle(x, updatedPreview))]
          : prev.map((x) => (isSameLibraryTitle(x, updatedPreview) ? { ...x, _progress: updatedPreview._progress } : x));
        if (!activeProfile.authKey) {
          localStorage.setItem(`alder_guest_lib_${activeProfile.id}`, JSON.stringify(next));
        }
        return next;
      });

      setContinueWatching((prev) => {
        const rest = prev.filter((x) => !isSameLibraryTitle(x, updatedPreview));
        if (isFinished && sess.item.type === "movie") {
          return rest;
        }
        return [updatedPreview, ...rest];
      });

      if (activeProfile.authKey) {
        try {
          await saveLibraryItems(activeProfile.authKey, [putItem, ...clearedAliases]);
        } catch {
          // ignore network hiccup
        }
      }
    },
    [activeProfile]
  );

  const handleRemoveFromContinueWatching = useCallback(
    async (item: MetaPreview) => {
      if (!activeProfile) return;
      const matchingRaw = findMatchingRawLibraryItems(rawLibraryMapRef.current, item);
      const putItems =
        matchingRaw.length > 0
          ? matchingRaw.map((raw) => {
              const rewound = buildStremioLibraryPutItem(raw, {
                id: String(raw._id),
                type: raw.type || item.type,
                name: raw.name || item.name,
                poster: raw.poster || item.poster,
                background: raw.background || item.background,
                clearProgress: true,
              });
              rawLibraryMapRef.current.set(String(raw._id), rewound);
              return rewound;
            })
          : [
              buildStremioLibraryPutItem(undefined, {
                id: item.id,
                type: item.type,
                name: item.name,
                poster: item.poster,
                background: item.background,
                clearProgress: true,
              }),
            ];

      setContinueWatching((prev) => prev.filter((x) => !isSameLibraryTitle(x, item)));
      setLibraryItems((prev) => {
        const next = prev.map((x) =>
          isSameLibraryTitle(x, item) ? { ...x, _progress: undefined } : x
        );
        if (!activeProfile.authKey) {
          localStorage.setItem(`alder_guest_lib_${activeProfile.id}`, JSON.stringify(next));
        }
        return next;
      });
      setSelectedItem((prev) =>
        prev && isSameLibraryTitle(prev, item) ? { ...prev, _progress: undefined } : prev
      );
      setContinueMenuItem(null);

      if (activeProfile.authKey) {
        try {
          await saveLibraryItems(activeProfile.authKey, putItems);
        } catch {
          showToast(t("common.error_unexpected"));
          return;
        }
      }
      showToast(t("cw.removed_toast", { name: item.name }));
    },
    [activeProfile, showToast, t]
  );

  const refreshEmbeddedTracks = useCallback(() => {
    const vid = videoRef.current as any;
    if (!vid) return;

    const aTracks: EmbeddedTrackInfo[] = [];
    if (vid.audioTracks && vid.audioTracks.length > 0) {
      for (let i = 0; i < vid.audioTracks.length; i++) {
        const tr = vid.audioTracks[i];
        aTracks.push({
          id: i,
          label: tr.label || tr.language || `Track ${i + 1}`,
          lang: tr.language || "",
          selected: Boolean(tr.enabled),
        });
      }
    }
    setEmbeddedAudioTracks(aTracks);

    const tTracks: EmbeddedTrackInfo[] = [];
    if (vid.textTracks && vid.textTracks.length > 0) {
      for (let i = 0; i < vid.textTracks.length; i++) {
        const tr = vid.textTracks[i];
        tTracks.push({
          id: i,
          label: tr.label || tr.language || `Sub ${i + 1}`,
          lang: tr.language || "",
          selected: tr.mode === "showing",
        });
      }
    }
    setEmbeddedTextTracks(tTracks);
  }, []);

  const attachEmbeddedCueSync = useCallback(
    (rawCues: SubtitleCue[], targetSub: AddonSubtitle | null, cacheKey: string): boolean => {
      cleanupLiveSync();
      if (!activeProfile || activeProfile.settings.autoSyncSubs === false) return false;
      if (subManualOverrideRef.current || rawCues.length < 5) return false;
      const vid = videoRef.current;
      if (!vid || !vid.textTracks) return false;

      const list = vid.textTracks;
      const syncer = new LiveWebOsCueSyncer();
      syncer.loadExternal(rawCues);
      liveSyncerRef.current = syncer;

      let immediateMatched = false;
      const boundTracks: Array<{ tr: TextTrack; handler: () => void }> = [];

      const bindTrack = (tr: TextTrack): boolean => {
        if (tr.kind === "metadata" || tr.kind === "chapters") return false;
        if (boundTracks.some((b) => b.tr === tr)) return true;

        // If full cues are already buffered, run full-timeline correlation immediately
        const existingCues = extractEmbeddedTrackCues(tr);
        if (existingCues.length >= 8 && !immediateMatched && !subManualOverrideRef.current) {
          const fullRes = computeSubtitleOffset(rawCues, existingCues, 360);
          if (fullRes.applied) {
            immediateMatched = true;
            setActiveSubCues(
              Math.abs(fullRes.scale - 1.0) > 0.005
                ? applyScaleToCues(rawCues, fullRes.scale)
                : rawCues
            );
            setSubDelaySec(fullRes.offsetSec);
            if (cacheKey) setCachedSyncEntry(cacheKey, fullRes.offsetSec, fullRes.scale);
            activeSubAutoSyncedRef.current = true;
            setSubAutoSyncStatus(
              Math.abs(fullRes.offsetSec) < 0.08 && Math.abs(fullRes.scale - 1.0) <= 0.005
                ? t("player.synced_in_sync")
                : t("player.synced", { offset: `${fullRes.offsetSec >= 0 ? "+" : ""}${fullRes.offsetSec.toFixed(1)}` })
            );
            return true;
          }
        }

        if (tr.mode === "disabled") {
          tr.mode = "hidden";
        }
        const handler = () => {
          if (
            subManualOverrideRef.current ||
            (targetSub && activeSubUrlRef.current !== targetSub.url) ||
            syncer.locked
          ) {
            tr.removeEventListener("cuechange", handler);
            return;
          }
          const active = tr.activeCues;
          if (!active || active.length === 0) return;
          for (let ci = 0; ci < active.length; ci++) {
            const c = active[ci] as any;
            const hit = syncer.onEmbeddedCue(Number(c.startTime), Number(c.endTime));
            if (hit) {
              if (Math.abs(hit.scale - 1.0) > 0.005) {
                setActiveSubCues(applyScaleToCues(rawCues, hit.scale));
              }
              setSubDelaySec(hit.offsetSec);
              if (cacheKey) setCachedSyncEntry(cacheKey, hit.offsetSec, hit.scale);
              activeSubAutoSyncedRef.current = true;
              setSubAutoSyncStatus(
                Math.abs(hit.offsetSec) < 0.08 && Math.abs(hit.scale - 1.0) <= 0.005
                  ? t("player.synced_in_sync")
                  : t("player.synced", { offset: `${hit.offsetSec >= 0 ? "+" : ""}${hit.offsetSec.toFixed(1)}` })
              );
              if (syncer.locked) {
                cleanupLiveSync();
              }
              break;
            }
          }
        };
        tr.addEventListener("cuechange", handler);
        boundTracks.push({ tr, handler });
        return true;
      };

      // Prioritize non-forced tracks first
      const candidates: TextTrack[] = [];
      for (let i = 0; i < list.length; i++) candidates.push(list[i]);
      candidates.sort((a, b) => {
        const aForced = /forced|signs|songs/i.test(a.label || "") ? 1 : 0;
        const bForced = /forced|signs|songs/i.test(b.label || "") ? 1 : 0;
        return aForced - bForced;
      });
      for (let i = 0; i < candidates.length; i++) {
        bindTrack(candidates[i]);
        if (immediateMatched) {
          cleanupLiveSync();
          return true;
        }
      }

      const onAddTrack = (ev: Event) => {
        const tr = (ev as TrackEvent).track;
        if (tr) {
          if (bindTrack(tr) && !immediateMatched && !subManualOverrideRef.current) {
            setSubAutoSyncStatus(t("player.syncing"));
          }
          if (immediateMatched) cleanupLiveSync();
        }
      };
      if (typeof list.addEventListener === "function") {
        list.addEventListener("addtrack", onAddTrack);
      }

      liveTrackCleanupRef.current = () => {
        if (typeof list.removeEventListener === "function") {
          list.removeEventListener("addtrack", onAddTrack);
        }
        for (let i = 0; i < boundTracks.length; i++) {
          boundTracks[i].tr.removeEventListener("cuechange", boundTracks[i].handler);
        }
      };
      return boundTracks.length > 0;
    },
    [activeProfile, cleanupLiveSync, t]
  );

  const runAutoSyncAgainstRef = useCallback(
    async (
      rawCues: SubtitleCue[],
      targetSub: AddonSubtitle | null,
      allSubs: AddonSubtitle[],
      sessOverride?: PlaybackSession | null
    ): Promise<boolean> => {
      if (!activeProfile || activeProfile.settings.autoSyncSubs === false) return false;
      if (subManualOverrideRef.current) return false;
      if (rawCues.length < 8) return false;

      const curSess = sessOverride || sessionRef.current;
      const effSub = targetSub || activeSubRef.current;
      const cacheKey = buildSyncCacheKey(curSess, effSub?.url);
      if (cacheKey) {
        const cached = getCachedSyncEntry(cacheKey);
        if (cached !== null) {
          setActiveSubCues(
            Math.abs(cached.scale - 1.0) > 0.005
              ? applyScaleToCues(rawCues, cached.scale)
              : rawCues
          );
          setSubDelaySec(cached.offsetSec);
          activeSubAutoSyncedRef.current = true;
          setSubAutoSyncStatus(
            Math.abs(cached.offsetSec) < 0.08 && Math.abs(cached.scale - 1.0) <= 0.005
              ? t("player.synced_in_sync")
              : t("player.synced_cached", { offset: `${cached.offsetSec >= 0 ? "+" : ""}${cached.offsetSec.toFixed(1)}` })
          );
          return true;
        }
      }

      // If target subtitle itself is an exact hash match, avoid shifting against weaker refs
      if (effSub?.matchType?.toLowerCase() === "h") {
        const hasLive = attachEmbeddedCueSync(rawCues, effSub, cacheKey);
        if (!activeSubAutoSyncedRef.current) {
          setSubAutoSyncStatus(hasLive ? t("player.syncing") : t("player.synced_hash"));
        }
        return true;
      }

      const curRelease = curSess?.streams[curSess.currentIdx]?.release || "";
      const refSub = pickBestReferenceSubtitle(allSubs, effSub?.url || "", {
        releaseText: curRelease,
        videoId: curSess?.videoId,
      });

      setSubAutoSyncStatus(t("player.syncing"));
      try {
        let refCues: SubtitleCue[] = [];
        if (refSub && (!effSub || refSub.url !== effSub.url)) {
          const { url: refRaw, sencHint: refHint } = rawSubtitleUrl(refSub.url);
          const refRes = refRaw !== refSub.url
            ? await nativeFetchBytes(refRaw, { timeoutMs: 8000, unpackSubtitle: true }).catch(() =>
                nativeFetchBytes(refSub.url, { timeoutMs: 8000, unpackSubtitle: true })
              )
            : await nativeFetchBytes(refSub.url, { timeoutMs: 8000, unpackSubtitle: true });
          if (refRes.status >= 200 && refRes.status < 300) {
            refCues = parseSubtitleText(decodeSubtitleBytes(refRes.bytes, refSub.lang, refHint));
          }
        }
        // Fallback: correlate against any loaded embedded video.textTracks cues
        if (refCues.length < 8 && videoRef.current?.textTracks) {
          for (let i = 0; i < videoRef.current.textTracks.length; i++) {
            const c = extractEmbeddedTrackCues(videoRef.current.textTracks[i]);
            if (c.length >= 8) {
              refCues = c;
              break;
            }
          }
        }
        if (subManualOverrideRef.current) return false;
        if (refCues.length >= 8) {
          const res = computeSubtitleOffset(rawCues, refCues, 360);
          if (res.applied && !subManualOverrideRef.current) {
            cleanupLiveSync();
            setActiveSubCues(
              Math.abs(res.scale - 1.0) > 0.005
                ? applyScaleToCues(rawCues, res.scale)
                : rawCues
            );
            setSubDelaySec(res.offsetSec);
            if (cacheKey) setCachedSyncEntry(cacheKey, res.offsetSec, res.scale);
            activeSubAutoSyncedRef.current = true;
            setSubAutoSyncStatus(
              t("player.synced", { offset: `${res.offsetSec >= 0 ? "+" : ""}${res.offsetSec.toFixed(1)}` })
            );
            return true;
          }
          // Reference matched strongly at ~0s delay
          if (res.confidence >= 0.48 && !subManualOverrideRef.current) {
            cleanupLiveSync();
            setActiveSubCues(rawCues);
            setSubDelaySec(0);
            if (cacheKey) setCachedSyncEntry(cacheKey, 0, 1.0);
            activeSubAutoSyncedRef.current = true;
            setSubAutoSyncStatus(t("player.synced_in_sync"));
            return true;
          }
        }
        // Tier 1C: Multi-reference original-language consensus (e.g., Slow Horses Korean subs with no embedded track)
        const origLang = curSess ? inferOriginalLanguage(curSess.item as any) : "en";
        const consensusCands = pickConsensusReferenceCandidates(
          allSubs,
          effSub?.url || "",
          origLang ?? undefined,
          { releaseText: curRelease, videoId: curSess?.videoId }
        );
        if (consensusCands.length > 0 && !subManualOverrideRef.current) {
          const fetchedLists = await Promise.all(
            consensusCands.map(async (cSub) => {
              try {
                const { url: cRaw, sencHint: cHint } = rawSubtitleUrl(cSub.url);
                const r = cRaw !== cSub.url
                  ? await nativeFetchBytes(cRaw, { timeoutMs: 4500, unpackSubtitle: true }).catch(() =>
                      nativeFetchBytes(cSub.url, { timeoutMs: 4500, unpackSubtitle: true })
                    )
                  : await nativeFetchBytes(cSub.url, { timeoutMs: 4500, unpackSubtitle: true });
                return r.status >= 200 && r.status < 300
                  ? parseSubtitleText(decodeSubtitleBytes(r.bytes, cSub.lang, cHint))
                  : [];
              } catch {
                return [] as SubtitleCue[];
              }
            })
          );
          const resolved = resolveConsensusReferenceCues(fetchedLists);
          if (resolved && !subManualOverrideRef.current) {
            const minConf = resolved.consensus ? 0.45 : 0.52;
            const cRes = computeSubtitleOffset(rawCues, resolved.cues, 360);
            if (cRes.applied && cRes.confidence >= minConf) {
              cleanupLiveSync();
              setActiveSubCues(
                Math.abs(cRes.scale - 1.0) > 0.005
                  ? applyScaleToCues(rawCues, cRes.scale)
                  : rawCues
              );
              setSubDelaySec(cRes.offsetSec);
              if (cacheKey) setCachedSyncEntry(cacheKey, cRes.offsetSec, cRes.scale);
              activeSubAutoSyncedRef.current = true;
              setSubAutoSyncStatus(
                t("player.synced", { offset: `${cRes.offsetSec >= 0 ? "+" : ""}${cRes.offsetSec.toFixed(1)}` })
              );
              return true;
            }
            if (cRes.confidence >= minConf) {
              cleanupLiveSync();
              setActiveSubCues(rawCues);
              setSubDelaySec(0);
              if (cacheKey) setCachedSyncEntry(cacheKey, 0, 1.0);
              activeSubAutoSyncedRef.current = true;
              setSubAutoSyncStatus(t("player.synced_in_sync"));
              return true;
            }
          }
        }

        // Fall back to live embedded track cuechange + Tier 2 Audio-VAD speech sync
        const attached = attachEmbeddedCueSync(rawCues, effSub, cacheKey);
        const vadStarted = startAudioVadSync(rawCues, effSub, cacheKey);
        if (!activeSubAutoSyncedRef.current) {
          setSubAutoSyncStatus(
            vadStarted
              ? t("player.syncing_audio")
              : attached
              ? t("player.syncing")
              : t("player.sync_no_ref")
          );
        }
        return attached || vadStarted;
      } catch {
        const attached = attachEmbeddedCueSync(rawCues, effSub, cacheKey);
        const vadStarted = startAudioVadSync(rawCues, effSub, cacheKey);
        if (!activeSubAutoSyncedRef.current) {
          setSubAutoSyncStatus(
            vadStarted
              ? t("player.syncing_audio")
              : attached
              ? t("player.syncing")
              : t("player.sync_no_ref")
          );
        }
        return attached || vadStarted;
      }
    },
    [activeProfile, attachEmbeddedCueSync, buildSyncCacheKey, cleanupLiveSync, startAudioVadSync, t]
  );

  const loadAddonSubtitle = useCallback(
    async (
      sub: AddonSubtitle,
      allSubs?: AddonSubtitle[],
      persistLang = true,
      sessOverride?: PlaybackSession | null
    ) => {
      try {
        cleanupLiveSync();
        setSubAutoSyncStatus(t("player.loading_sub"));
        const pool = allSubs || addonSubtitles;
        const curSess = sessOverride || sessionRef.current;
        const cacheKey = buildSyncCacheKey(curSess, sub.url);
        const cached = cacheKey ? getCachedSyncEntry(cacheKey) : null;
        const isHashTarget = sub.matchType?.toLowerCase() === "h";
        const shouldPreSync =
          activeProfile?.settings.autoSyncSubs !== false &&
          cached === null &&
          !isHashTarget &&
          !activeSubAutoSyncedRef.current &&
          pool.length > 0;
        const refSub = shouldPreSync
          ? pickBestReferenceSubtitle(pool, sub.url, {
              releaseText: curSess?.streams[curSess.currentIdx]?.release || "",
              videoId: curSess?.videoId,
            })
          : undefined;

        const { url: rawUrl, sencHint } = rawSubtitleUrl(sub.url);
        const fetchTarget = rawUrl !== sub.url
          ? nativeFetchBytes(rawUrl, { timeoutMs: 8000, unpackSubtitle: true }).catch(() =>
              nativeFetchBytes(sub.url, { timeoutMs: 8000, unpackSubtitle: true })
            )
          : nativeFetchBytes(sub.url, { timeoutMs: 8000, unpackSubtitle: true });
        const fetchRef =
          refSub && refSub.url !== sub.url
            ? (() => {
                const { url: refRaw, sencHint: refHint } = rawSubtitleUrl(refSub.url);
                const p = refRaw !== refSub.url
                  ? nativeFetchBytes(refRaw, { timeoutMs: 4000, unpackSubtitle: true }).catch(() =>
                      nativeFetchBytes(refSub.url, { timeoutMs: 4000, unpackSubtitle: true })
                    )
                  : nativeFetchBytes(refSub.url, { timeoutMs: 4000, unpackSubtitle: true });
                return p
                  .then((r) =>
                    r.status >= 200 && r.status < 300
                      ? parseSubtitleText(decodeSubtitleBytes(r.bytes, refSub.lang, refHint))
                      : []
                  )
                  .catch(() => [] as SubtitleCue[]);
              })()
            : Promise.resolve([] as SubtitleCue[]);

        const [res, prefetchedRefCues] = await Promise.all([fetchTarget, fetchRef]);
        if (res.status < 200 || res.status >= 300) {
          showToast(t("player.sub_dl_fail"));
          setSubAutoSyncStatus("");
          return;
        }
        const text = decodeSubtitleBytes(res.bytes, sub.lang, sencHint);
        if (!validateTargetScript(text, sub.lang)) {
          showToast(t("player.sub_empty"));
          setSubAutoSyncStatus("");
          return;
        }
        const rawCues = parseSubtitleText(text);
        if (rawCues.length === 0) {
          showToast(t("player.sub_empty"));
          setSubAutoSyncStatus("");
          return;
        }

        subManualOverrideRef.current = false;
        activeSubUrlRef.current = sub.url;
        activeSubRef.current = sub;
        activeSubRawCuesRef.current = rawCues;

        let finalCues = rawCues;
        let preSynced = false;

        if (cached !== null) {
          if (Math.abs(cached.scale - 1.0) > 0.005) {
            finalCues = applyScaleToCues(rawCues, cached.scale);
          }
          setSubDelaySec(cached.offsetSec);
          setSubAutoSyncStatus(
            Math.abs(cached.offsetSec) < 0.08 && Math.abs(cached.scale - 1.0) <= 0.005
              ? t("player.synced_in_sync")
              : t("player.synced_cached", { offset: `${cached.offsetSec >= 0 ? "+" : ""}${cached.offsetSec.toFixed(1)}` })
          );
          preSynced = true;
          activeSubAutoSyncedRef.current = true;
        } else if (prefetchedRefCues.length >= 8 && activeProfile?.settings.autoSyncSubs !== false) {
          const syncRes = computeSubtitleOffset(rawCues, prefetchedRefCues, 360);
          if (syncRes.applied) {
            if (Math.abs(syncRes.scale - 1.0) > 0.005) {
              finalCues = applyScaleToCues(rawCues, syncRes.scale);
            }
            setSubDelaySec(syncRes.offsetSec);
            if (cacheKey) setCachedSyncEntry(cacheKey, syncRes.offsetSec, syncRes.scale);
            setSubAutoSyncStatus(
              t("player.synced", { offset: `${syncRes.offsetSec >= 0 ? "+" : ""}${syncRes.offsetSec.toFixed(1)}` })
            );
            preSynced = true;
            activeSubAutoSyncedRef.current = true;
          } else if (syncRes.confidence >= 0.48) {
            setSubDelaySec(0);
            if (cacheKey) setCachedSyncEntry(cacheKey, 0, 1.0);
            setSubAutoSyncStatus(t("player.synced_in_sync"));
            preSynced = true;
            activeSubAutoSyncedRef.current = true;
          }
        }

        setActiveSubCues(finalCues);
        setActiveSubLang(sub.lang);
        setActiveSubLabel(sub.label || sub.addonName);
        setActiveSubSource("addon");
        if (!preSynced) setSubDelaySec(0);
        if (videoRef.current?.textTracks) {
          for (let i = 0; i < videoRef.current.textTracks.length; i++) {
            if (videoRef.current.textTracks[i].mode === "showing") {
              videoRef.current.textTracks[i].mode = "hidden";
            }
          }
        }
        refreshEmbeddedTracks();

        if (persistLang && activeProfile && curSess) {
          setTitleSubLang(activeProfile.id, canonicalTitleKey(curSess.item.id, curSess.videoId), sub.lang);
        }

        if (!preSynced && activeProfile?.settings.autoSyncSubs !== false) {
          if (isHashTarget) {
            const hasLive = attachEmbeddedCueSync(rawCues, sub, cacheKey);
            if (!activeSubAutoSyncedRef.current) {
              setSubAutoSyncStatus(hasLive ? t("player.syncing") : t("player.synced_hash"));
            }
          } else {
            const attached = attachEmbeddedCueSync(rawCues, sub, cacheKey);
            if (!activeSubAutoSyncedRef.current) {
              setSubAutoSyncStatus(attached ? t("player.syncing") : t("player.sync_no_ref"));
            }
          }
        } else if (!preSynced) {
          setSubAutoSyncStatus("");
        }
      } catch {
        showToast(t("player.sub_err"));
        setSubAutoSyncStatus("");
      }
    },
    [activeProfile, addonSubtitles, attachEmbeddedCueSync, buildSyncCacheKey, cleanupLiveSync, refreshEmbeddedTracks, showToast, t]
  );

  const fetchSubtitlesForSession = useCallback(
    async (sess: PlaybackSession, preferredLangOverride?: string | null) => {
      if (!activeProfile) return;
      const gen = ++streamSubGenRef.current;
      const stream = sess.streams[sess.currentIdx];
      setAddonSubsLoading(true);
      try {
        const reqHeaders: Record<string, string> | undefined =
          stream?.raw?.behaviorHints?.proxyHeaders?.request;
        const osHash = stream?.url
          ? await Promise.race([
              computeOpenSubtitlesHash(stream.url, { headers: reqHeaders, timeoutMs: 2500 }).catch(() => null),
              new Promise<null>((res) => window.setTimeout(() => res(null), 2600)),
            ])
          : null;
        if (gen !== streamSubGenRef.current) return;

        if (osHash && sessionRef.current?.videoId === sess.videoId && sessionRef.current?.currentIdx === sess.currentIdx) {
          const withHash: PlaybackSession = {
            ...sessionRef.current,
            videoHash: osHash.hash,
            videoSize: osHash.size,
            streamCorsAllowed: osHash.corsAllowed,
          };
          sessionRef.current = withHash;
          setSession(withHash);
          sess = withHash;
        }

        const preferredCsv = activeProfile.settings.subLangs;
        const remembered = preferredLangOverride ?? getTitleSubLang(activeProfile.id, canonicalTitleKey(sess.item.id, sess.videoId));
        const preferredCodes =
          remembered && remembered !== "off"
            ? [remembered, ...parseLangPrefs(preferredCsv)].join(",")
            : preferredCsv;

        const subs = await fetchSubtitles(addons, sess.item.type, sess.videoId, {
          preferredLangs: preferredCodes,
          filename: stream?.raw?.behaviorHints?.filename || stream?.release,
          videoHash: osHash?.hash,
          videoSize: osHash?.size,
          inlineSubtitles: stream?.raw?.subtitles,
        });
        if (gen !== streamSubGenRef.current) return;

        setAddonSubsLoading(false);
        setAddonSubtitles(subs);
        if (remembered === "off" || subs.length === 0) return;

        // Embedded-first rule: if the stream has a non-forced embedded subtitle matching a
        // preferred/remembered language, use it and do NOT auto-download or auto-sync external subs!
        const vidEl = videoRef.current;
        if (vidEl && vidEl.textTracks && vidEl.textTracks.length > 0) {
          const prio = parseLangPrefs(preferredCodes);
          for (const prefCode of prio) {
            for (let i = 0; i < vidEl.textTracks.length; i++) {
              const tr = vidEl.textTracks[i];
              if (tr.kind === "metadata" || tr.kind === "chapters") continue;
              if (/forced|signs|songs/i.test(tr.label || "")) continue;
              const trLang = (tr.language || "").toLowerCase();
              if (trLang && trLang.startsWith(prefCode.toLowerCase())) {
                for (let j = 0; j < vidEl.textTracks.length; j++) {
                  vidEl.textTracks[j].mode = j === i ? "showing" : "disabled";
                }
                setActiveSubCues([]);
                setActiveSubLang(tr.language || prefCode);
                setActiveSubLabel(tr.label || tr.language || undefined);
                setActiveSubSource("embedded");
                setSubAutoSyncStatus("");
                refreshEmbeddedTracks();
                return;
              }
            }
          }
        }

        const groups = groupSubtitlesByLanguage(subs, preferredCodes);
        const autoGroup = pickAutoSubtitleGroup({
          langGroups: groups,
          preferredLangs: preferredCodes,
          rememberedSubLang: remembered || undefined,
        });
        if (autoGroup) {
          const ranked = rankSubtitleCandidates(autoGroup.candidates, {
            releaseText: stream?.release || "",
            videoId: sess.videoId,
            titleName: sess.item.name,
          });
          if (ranked[0]) {
            setTriedSubUrls([ranked[0].url]);
            void loadAddonSubtitle(ranked[0], subs, false, sess);
          }
        }
      } catch {
        if (gen === streamSubGenRef.current) setAddonSubsLoading(false);
      }
    },
    [activeProfile, addons, loadAddonSubtitle]
  );

  const startPlayback = useCallback(
    async (
      item: MetaPreview,
      videoId: string,
      streams: RankedStream[],
      startIdx: number,
      startSecs = 0,
      subtitle?: string,
      isBinge = false
    ) => {
      if (!activeProfile || streams.length === 0) {
        showToast(t("player.no_streams"));
        return;
      }

      const safeStart = computeSafeResumeSecs(
        startSecs > 0
          ? { timeOffset: startSecs, duration: item._progress?.duration || 0, videoId }
          : item._progress,
        videoId
      );
      const sess: PlaybackSession = {
        item,
        videoId,
        title: item.name,
        subtitle,
        streams,
        currentIdx: startIdx,
        attempts: 1,
        startSecs: safeStart,
        isBinge,
      };
      setSession(sess);
      sessionRef.current = sess;
      setTimePos(safeStart);
      setDuration(0);
      setBufferedEnd(0);
      setPaused(false);
      setBuffering(true);
      setPlaybackError(null);
      setFailoverBanner(null);
      setLowerQualityOfferIdx(null);
      setPlaybackSpeed(getTitleSpeed(activeProfile.id, canonicalTitleKey(item.id, videoId)));
      setAddonSubtitles([]);
      setActiveSubCues([]);
      setActiveSubLang(null);
      setActiveSubLabel(undefined);
      setActiveSubSource("none");
      setTriedSubUrls([]);
      setSubDelaySec(0);
      setSubAutoSyncStatus("");
      setMarkers([]);
      setNotifySkipText("");
      setShowNextEpCard(false);
      setNextEpPreview(null);
      resetSkipPromptOnSeek(skipPromptStateRef.current);
      activeSkipPromptKeyRef.current = null;
      eofHandledRef.current = false;
      introDbResolvedRef.current = false;
      introAutoFallbackDoneRef.current = false;
      outroAutoSkippedRef.current = false;
      introAutoSkippedRef.current = new Set();
      startSeekAppliedRef.current = false;
      bufferTimestampsRef.current = [];
      activeSubAutoSyncedRef.current = false;
      activeSubRawCuesRef.current = [];
      cleanupLiveSync();

      // Load IntroDB markers & next episode in parallel
      const parsed = parseVideoId(videoId);
      fetchIntroDbSegments(item.id, parsed.season, parsed.episode)
        .then((res) => {
          if (sessionRef.current?.videoId !== videoId) return;
          setMarkers(mergeTimelineMarkers([], res.segments, res.outroAtMs, 0));
        })
        .catch(() => {})
        .finally(() => {
          if (sessionRef.current?.videoId === videoId) {
            introDbResolvedRef.current = true;
          }
        });

      if (item.type === "series") {
        fetchMeta(addons, item.type, item.id)
          .then((meta) => {
            if (!meta || !meta.videos) return;
            const next = findNextEpisode(meta.videos, videoId);
            if (next) {
              const pNext = parseVideoId(next.id);
              const lbl = pNext.season && pNext.episode
                ? `S${pNext.season} E${pNext.episode}${next.title ? ` · ${next.title}` : ""}`
                : next.title || "Next Episode";
              setNextEpPreview({ videoId: next.id, label: lbl });
            }
          })
          .catch(() => {});
      }

      // Compute OpenSubtitles hash + fetch subtitles across installed addons + OpenSubtitles v3 fallback
      void fetchSubtitlesForSession(sess);

      // Avoid mutating <video crossOrigin> after playback starts (which flushes the HTML5 video buffer).
    },
    [activeProfile, addons, cleanupLiveSync, fetchSubtitlesForSession, showToast, t]
  );

  const handlePlayNextEpisode = useCallback(async () => {
    const sess = sessionRef.current;
    if (!sess || !activeProfile || !nextEpPreview) return;
    setFailoverBanner(t("player.loading_next", { label: nextEpPreview.label }));
    try {
      const raw = await fetchStreams(addons, sess.item.type, nextEpPreview.videoId);
      const ranked = rankStreams(
        raw,
        activeProfile.settings.streamPreference,
        __NO_P2P__ ? undefined : activeProfile.settings.streamingServerUrl,
        {
          ...(__NO_P2P__ ? {} : { disableP2P: activeProfile.settings.disableP2P !== false }),
          webosCodecSafe: activeProfile.settings.webosCodecSafe !== false,
          sortOrder: activeProfile.settings.streamSortOrder,
          videoId: nextEpPreview.videoId,
          titleName: sess.item.name,
        }
      );
      if (ranked.length === 0) {
        showToast(t("player.next_no_streams"));
        setFailoverBanner(null);
        return;
      }
      void startPlayback(sess.item, nextEpPreview.videoId, ranked, 0, 0, nextEpPreview.label, true);
    } catch {
      showToast(t("player.next_load_fail"));
      setFailoverBanner(null);
    }
  }, [activeProfile, addons, nextEpPreview, showToast, startPlayback]);

  const handleSwitchStream = useCallback(
    (idx: number, reason?: string) => {
      const sess = sessionRef.current;
      if (!sess || idx < 0 || idx >= sess.streams.length) return;
      const curT = videoRef.current?.currentTime || timePos;
      const resumeAt = curT > 2 ? curT : sess.startSecs;
      const prevSubLang = activeSubLang;
      cleanupLiveSync();
      activeSubAutoSyncedRef.current = false;
      setSubDelaySec(0);
      setSubAutoSyncStatus("");
      teardownVideoElement(videoRef.current);
      hasRenderedVideoRef.current = false;
      const nextSess: PlaybackSession = {
        ...sess,
        currentIdx: idx,
        attempts: sess.attempts + 1,
        startSecs: resumeAt,
        videoHash: undefined,
        videoSize: undefined,
        streamCorsAllowed: undefined,
      };
      setSession(nextSess);
      sessionRef.current = nextSess;
      setPlaybackError(null);
      setBuffering(true);
      startSeekAppliedRef.current = false;
      bufferTimestampsRef.current = [];
      if (reason) {
        setFailoverBanner(reason);
        window.setTimeout(() => setFailoverBanner(null), 4000);
      }
      void fetchSubtitlesForSession(nextSess, prevSubLang);
    },
    [activeSubLang, cleanupLiveSync, fetchSubtitlesForSession, teardownVideoElement, timePos]
  );

  const triggerFailover = useCallback(
    (silentReason?: string) => {
      const sess = sessionRef.current;
      if (!sess) return;
      if (sess.attempts < FAILOVER_MAX_TRIES && sess.currentIdx + 1 < sess.streams.length) {
        // Silent failover to next best stream at the exact same timestamp
        handleSwitchStream(sess.currentIdx + 1, silentReason);
        return;
      }
      // After 3 consecutive failures (or no backups left), tear down cleanly and open SourcesModal
      teardownVideoElement(videoRef.current);
      setSession(null);
      sessionRef.current = null;
      setBuffering(false);
      setPlaybackError(null);
      setSourcesModal({
        item: sess.item,
        videoId: sess.videoId,
        label: sess.subtitle,
        rawStreams: sess.streams.map((s) => ({ addonName: s.addonName, stream: s.raw })),
        streams: sess.streams,
        loading: false,
      });
      showToast(t("player.failover_3_picker"));
    },
    [handleSwitchStream, showToast, t, teardownVideoElement]
  );

  const handleSwitchNextStream = useCallback(() => {
    const sess = sessionRef.current;
    if (!sess || sess.streams.length <= 1) return;
    const nextIdx = (sess.currentIdx + 1) % sess.streams.length;
    handleSwitchStream(
      nextIdx,
      t("player.switched_to", {
        quality: sess.streams[nextIdx].quality,
        addon: sess.streams[nextIdx].addonName,
      })
    );
  }, [handleSwitchStream]);

  // Attach HTML5 <video> events for active session
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !session) return;

    const onLoadedMetadata = () => {
      const dur = Number.isFinite(vid.duration) ? vid.duration : 0;
      setDuration(dur);
      setPlaybackError(null);
      if (!startSeekAppliedRef.current && session.startSecs > 2 && (dur === 0 || session.startSecs < dur * 0.92)) {
        try {
          vid.currentTime = session.startSecs;
        } catch {
          // ignore
        }
        startSeekAppliedRef.current = true;
      }
      refreshEmbeddedTracks();
      if (
        activeSubRawCuesRef.current.length >= 5 &&
        activeSubRef.current &&
        !activeSubAutoSyncedRef.current &&
        !subManualOverrideRef.current
      ) {
        const ck = buildSyncCacheKey(sessionRef.current, activeSubRef.current.url);
        attachEmbeddedCueSync(activeSubRawCuesRef.current, activeSubRef.current, ck);
      }
      // Auto-select smart audio track on multi-track streams
      const vAny = vid as any;
      if (activeProfile && vAny.audioTracks && vAny.audioTracks.length > 1) {
        const candidates = [];
        for (let i = 0; i < vAny.audioTracks.length; i++) {
          candidates.push({
            id: i,
            lang: vAny.audioTracks[i].language || "",
            label: vAny.audioTracks[i].label || "",
          });
        }
        const origLang = inferOriginalLanguage(session.item as any);
        const bestIdx = pickBestAudioTrackIndex(candidates, {
          audioLangs: activeProfile.settings.audioLangs,
          dubPreference: activeProfile.settings.audioDubPreference,
          originalLang: origLang,
          rememberedAudioLang: getTitleAudioLang(activeProfile.id, session.item.id),
        });
        if (bestIdx !== null) {
          for (let i = 0; i < vAny.audioTracks.length; i++) {
            vAny.audioTracks[i].enabled = i === bestIdx;
          }
          refreshEmbeddedTracks();
        }
      }
      vid.playbackRate = playbackSpeed;
      vid.play().catch(() => {});
    };

    const onCanPlay = () => {
      setBuffering(false);
      if (vid.paused && !paused) {
        vid.play().catch(() => {});
      }
    };

    const onPlay = () => {
      setPaused(false);
      setBuffering(false);
    };

    const onPlaying = () => {
      hasRenderedVideoRef.current = true;
      if (noVideoTimerRef.current) {
        window.clearTimeout(noVideoTimerRef.current);
        noVideoTimerRef.current = undefined;
      }
      setPaused(false);
      setBuffering(false);
    };

    const onPause = () => {
      setPaused(true);
    };

    const onWaiting = () => {
      setBuffering(true);
      const now = Date.now();
      bufferTimestampsRef.current = bufferTimestampsRef.current.filter((t) => now - t <= 45000);
      bufferTimestampsRef.current.push(now);
      const sess = sessionRef.current;
      if (sess && bufferTimestampsRef.current.length >= 2) {
        const fallbackIdx = findLowerQualityFallback(sess.streams, sess.currentIdx);
        if (fallbackIdx !== null) setLowerQualityOfferIdx(fallbackIdx);
      }
      if (activeProfile?.settings.autoSwitchOnBuffer !== false) {
        if (
          bufferTimestampsRef.current.length >= 3 &&
          sess &&
          sess.attempts < FAILOVER_MAX_TRIES &&
          sess.currentIdx + 1 < sess.streams.length
        ) {
          handleSwitchStream(sess.currentIdx + 1, t("player.failover_buffer"));
        }
      }
    };

    const onTimeUpdate = () => {
      const cur = vid.currentTime || 0;
      const dur = Number.isFinite(vid.duration) ? vid.duration : 0;
      if (!hasRenderedVideoRef.current && cur > 0 && (vid.videoWidth > 0 || vid.readyState >= 2)) {
        hasRenderedVideoRef.current = true;
        if (noVideoTimerRef.current) {
          window.clearTimeout(noVideoTimerRef.current);
          noVideoTimerRef.current = undefined;
        }
      }
      const nowTick = Date.now();
      // Compute active subtitle cue directly without forcing full-App re-renders between lines
      const curCues = activeSubCuesRef.current;
      if (curCues.length > 0) {
        const lines = findActiveCues(curCues, cur - subDelaySecRef.current);
        const key = lines.join("\n");
        if (key !== lastCueKeyRef.current) {
          lastCueKeyRef.current = key;
          setActiveCueLines(lines);
        }
      } else if (lastCueKeyRef.current !== "") {
        lastCueKeyRef.current = "";
        setActiveCueLines([]);
      }
      // Only update time/duration/buffered React state while HUD is visible (0 periodic renders when hidden!)
      if (hudVisibleRef.current && (nowTick - timeUpdateUiRef.current >= 600 || Math.abs(cur - timePos) >= 2.0)) {
        timeUpdateUiRef.current = nowTick;
        setTimePos(cur);
        setDuration(dur);
        if (vid.buffered && vid.buffered.length > 0) {
          setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
        }
      }

      // Check intro / outro markers with pause-aware auto-hide (6s skip / 8s next-ep) and zero overlap
      const curMs = cur * 1000;
      const durMs = dur * 1000;
      const s = activeProfile?.settings;
      const curMarker = markers.find((m) => {
        if (m.type === "intro" || m.type === "recap") {
          const endMs = m.endMs || m.timeMs + 90000;
          return curMs >= m.timeMs && curMs < endMs - 1500;
        }
        if (m.type === "credits") {
          const endMs = m.endMs || durMs || m.timeMs + 90000;
          return curMs >= m.timeMs && curMs < endMs;
        }
        return false;
      });
      const hasVerifiedIntro = markers.some((m) => (m.type === "intro" || m.type === "recap") && m.endMs);
      const introDecision = shouldAutoSkipIntro({
        alwaysSkip: Boolean(s?.autoSkipIntro),
        bingeSkip: s?.autoSkipBinge !== false,
        isBinge: Boolean(sessionRef.current?.isBinge),
        mode: s?.autoSkipMode ?? "verified_only",
        hasVerifiedIntro,
      });

      if (
        curMarker &&
        introDecision === "verified" &&
        (curMarker.type === "intro" || curMarker.type === "recap") &&
        curMarker.endMs &&
        !introAutoSkippedRef.current.has(curMarker.timeMs)
      ) {
        introAutoSkippedRef.current.add(curMarker.timeMs);
        vid.currentTime = curMarker.endMs / 1000;
      } else if (
        introDecision === "auto" &&
        introDbResolvedRef.current &&
        !introAutoFallbackDoneRef.current &&
        dur > 180 &&
        cur >= 3 &&
        cur <= 20
      ) {
        introAutoFallbackDoneRef.current = true;
        vid.currentTime = Math.min(cur + 85, Math.max(0, dur - 5));
      }

      // Auto-skip outro if enabled
      const verifiedOutro = markers.find((m) => m.type === "credits");
      const autoOutroDurMs = autoOutroWindowMs(durMs);
      const outroDecision =
        !outroAutoSkippedRef.current && nextEpPreview && durMs > 180000 && s
          ? shouldAutoSkipOutro({
              alwaysSkip: Boolean(s.autoSkipOutro),
              bingeSkip: s.autoSkipOutroBinge !== false,
              isBinge: Boolean(sessionRef.current?.isBinge),
              mode: s.autoSkipOutroMode ?? "verified_only",
              hasVerifiedOutro: Boolean(verifiedOutro),
              hasNextEpisode: Boolean(nextEpPreview),
            })
          : "none";

      if (
        (outroDecision === "verified" && verifiedOutro && curMs >= verifiedOutro.timeMs) ||
        (outroDecision === "auto" && introDbResolvedRef.current && autoOutroDurMs > 0 && curMs >= durMs - autoOutroDurMs)
      ) {
        outroAutoSkippedRef.current = true;
        void handlePlayNextEpisode();
      } else {
        let candidateKey: string | null = null;
        let candidateKind: "none" | "skip" | "next_ep" = "none";
        let candidateLabel = "";
        let candidateDurationMs = SKIP_PROMPT_DURATION_MS;

        if (curMarker && (curMarker.type === "intro" || curMarker.type === "recap")) {
          activeMarkerRef.current = curMarker;
          candidateKey = `${curMarker.type}:${curMarker.timeMs}`;
          candidateKind = "skip";
          candidateLabel = curMarker.type === "recap" ? t("player.skip_recap") : t("player.skip_intro");
          candidateDurationMs = SKIP_PROMPT_DURATION_MS;
        } else if (
          (curMarker && curMarker.type === "credits") ||
          (durMs > 120000 &&
            ((verifiedOutro && curMs >= verifiedOutro.timeMs) ||
              (autoOutroDurMs > 0 && curMs >= durMs - autoOutroDurMs)))
        ) {
          activeMarkerRef.current = curMarker || verifiedOutro || null;
          if (nextEpPreview) {
            candidateKey = `next_ep:${sessionRef.current?.videoId || ""}`;
            candidateKind = "next_ep";
            candidateDurationMs = NEXT_EP_CARD_DURATION_MS;
          } else {
            candidateKey = `credits:${(curMarker || verifiedOutro)?.timeMs || Math.round(durMs - autoOutroDurMs)}`;
            candidateKind = "skip";
            candidateLabel = t("player.skip_credits");
            candidateDurationMs = SKIP_PROMPT_DURATION_MS;
          }
        } else {
          activeMarkerRef.current = null;
        }

        activeSkipPromptKeyRef.current = candidateKey;
        const visible = stepSkipPrompt(
          skipPromptStateRef.current,
          candidateKey,
          !vid.paused,
          Date.now(),
          candidateDurationMs
        );
        setNotifySkipText(candidateKind === "skip" && visible ? candidateLabel : "");
        setShowNextEpCard(candidateKind === "next_ep" && visible);
      }

      // Save progress every 10s
      const now = Date.now();
      if (dur > 20 && cur > 5 && now - progressSavedAtRef.current > 10000 && sessionRef.current) {
        progressSavedAtRef.current = now;
        void persistProgress(sessionRef.current, cur, dur, false);
      }
    };

    const onEnded = () => {
      if (eofHandledRef.current) return;
      eofHandledRef.current = true;
      const sess = sessionRef.current;
      const dur = Number.isFinite(vid.duration) ? vid.duration : duration;
      if (sess && activeProfile) {
        setWatchedVideoIds(activeProfile.id, sess.item.id, [sess.videoId], true);
        setWatchedTick((t) => t + 1);
        void persistProgress(sess, dur, dur, Boolean(nextEpPreview));
      }
      if (nextEpPreview) {
        void handlePlayNextEpisode();
      }
    };

    const onError = () => {
      const curSess = sessionRef.current;
      if (curSess && curSess.streamCorsAllowed && !hasRenderedVideoRef.current) {
        // Retry immediately without crossOrigin attribute so non-CORS servers still play
        const nextSess = { ...curSess, streamCorsAllowed: false };
        sessionRef.current = nextSess;
        setSession(nextSess);
        return;
      }
      triggerFailover();
    };

    // 12-second no-video watchdog: silently failover at exact timestamp if no frames render
    hasRenderedVideoRef.current = false;
    if (noVideoTimerRef.current) window.clearTimeout(noVideoTimerRef.current);
    noVideoTimerRef.current = window.setTimeout(() => {
      if (!hasRenderedVideoRef.current && sessionRef.current && !vid.paused) {
        triggerFailover();
      }
    }, FAILOVER_STALL_MS);

    const onLoadedData = () => {
      refreshEmbeddedTracks();
      if (
        activeSubRawCuesRef.current.length >= 5 &&
        activeSubRef.current &&
        !activeSubAutoSyncedRef.current &&
        !subManualOverrideRef.current
      ) {
        const ck = buildSyncCacheKey(sessionRef.current, activeSubRef.current.url);
        attachEmbeddedCueSync(activeSubRawCuesRef.current, activeSubRef.current, ck);
      }
    };

    vid.addEventListener("loadedmetadata", onLoadedMetadata);
    vid.addEventListener("loadeddata", onLoadedData);
    vid.addEventListener("canplay", onCanPlay);
    vid.addEventListener("play", onPlay);
    vid.addEventListener("playing", onPlaying);
    vid.addEventListener("pause", onPause);
    vid.addEventListener("waiting", onWaiting);
    vid.addEventListener("timeupdate", onTimeUpdate);
    vid.addEventListener("ended", onEnded);
    vid.addEventListener("error", onError);

    return () => {
      if (noVideoTimerRef.current) {
        window.clearTimeout(noVideoTimerRef.current);
        noVideoTimerRef.current = undefined;
      }
      vid.removeEventListener("loadedmetadata", onLoadedMetadata);
      vid.removeEventListener("loadeddata", onLoadedData);
      vid.removeEventListener("canplay", onCanPlay);
      vid.removeEventListener("play", onPlay);
      vid.removeEventListener("playing", onPlaying);
      vid.removeEventListener("pause", onPause);
      vid.removeEventListener("waiting", onWaiting);
      vid.removeEventListener("timeupdate", onTimeUpdate);
      vid.removeEventListener("ended", onEnded);
      vid.removeEventListener("error", onError);
    };
  }, [session, activeProfile, markers, nextEpPreview, paused, duration, handlePlayNextEpisode, handleSwitchStream, triggerFailover, persistProgress, refreshEmbeddedTracks]);

  const handleClosePlayer = useCallback(() => {
    const sess = sessionRef.current;
    const vid = videoRef.current;
    if (sess && vid && vid.currentTime > 5 && Number.isFinite(vid.duration) && vid.duration > 0) {
      void persistProgress(sess, vid.currentTime, vid.duration, false);
    }
    streamSubGenRef.current++;
    cleanupLiveSync();
    activeSubRawCuesRef.current = [];
    teardownVideoElement(vid);
    hasRenderedVideoRef.current = false;
    setSession(null);
    sessionRef.current = null;
  }, [cleanupLiveSync, persistProgress, teardownVideoElement]);

  const openPlayOrSources = useCallback(
    async (item: MetaPreview, videoId: string, forceSources = false, label?: string, startSecs = 0) => {
      if (!activeProfile) return;
      setSourcesModal({ item, videoId, label, rawStreams: [], streams: [], loading: true });
      try {
        const raw = await fetchStreams(addons, item.type, videoId);
        const ranked = rankStreams(
          raw,
          activeProfile.settings.streamPreference,
          __NO_P2P__ ? undefined : activeProfile.settings.streamingServerUrl,
          {
            ...(__NO_P2P__ ? {} : { disableP2P: activeProfile.settings.disableP2P !== false }),
            webosCodecSafe: activeProfile.settings.webosCodecSafe !== false,
            sortOrder: activeProfile.settings.streamSortOrder,
            videoId,
            titleName: item.name,
          }
        );

        if (!forceSources && activeProfile.settings.autoPlayBest && ranked.length > 0) {
          setSourcesModal(null);
          void startPlayback(item, videoId, ranked, 0, startSecs, label, false);
          return;
        }
        setSourcesModal({ item, videoId, label, rawStreams: raw, streams: ranked, loading: false });
      } catch {
        setSourcesModal({ item, videoId, label, rawStreams: [], streams: [], loading: false });
        showToast(t("player.streams_load_fail"));
      }
    },
    [activeProfile, addons, showToast, startPlayback, t]
  );

  const handleAddAddon = useCallback(
    async (url: string) => {
      if (!activeProfile) return;
      const addon = await fetchAddonManifest(url);
      if (!addons.some((a) => a.transportUrl === addon.transportUrl)) {
        setAddons((prev) => [...prev, addon]);
      }
      showToast(t("addons.added_toast", { name: addon.manifest.name }));
    },
    [activeProfile, addons, showToast]
  );

  const handleToggleWatched = useCallback(
    async (item: MetaPreview, videoIds: string[], watched: boolean) => {
      if (!activeProfile) return;
      setWatchedVideoIds(activeProfile.id, item.id, videoIds, watched);
      setWatchedTick((t) => t + 1);
      if (watched && videoIds.length === 1 && activeProfile.authKey) {
        try {
          const putItem = buildStremioLibraryPutItem(rawLibraryMapRef.current.get(item.id), {
            id: item.id,
            type: item.type,
            name: item.name,
            poster: item.poster,
            background: item.background,
            videoId: videoIds[0],
            timeOffsetSec: 3600,
            durationSec: 3600,
            finished: true,
            nextEpisodePending: item.type === "series",
          });
          rawLibraryMapRef.current.set(item.id, putItem);
          await saveLibraryItem(activeProfile.authKey, putItem);
        } catch {
          // ignore
        }
      }
      showToast(watched ? t("details.toast_watched") : t("details.toast_unwatched"));
    },
    [activeProfile, showToast]
  );

  if (!activeProfile) {
    return (
        <ProfilePicker
        profiles={profiles}
        onSelect={(p) => {
          setActiveProfile(p);
          setActiveProfileId(p.id);
          if (p.settings.appLanguage === "ko" || p.settings.appLanguage === "en") {
            setLang(p.settings.appLanguage);
          }
          setProfiles(loadProfiles());
        }}
        onProfilesChanged={() => setProfiles(loadProfiles())}
      />
    );
  }

  const activeStream = session ? session.streams[session.currentIdx] : null;
  const heroSource = activeProfile.settings.heroSource;
  const heroPool = heroSource === "anime_schedule" ? (animeRails[0]?.items || []) : (rails[0]?.items || []);
  const hideRatings = activeProfile.settings.ratingsDisplay === "off";
  const inLibrary = selectedItem ? libraryItems.some((l) => l.id === selectedItem.id) : false;

  const movieCw = continueWatching.filter((x) => x.type === "movie");
  const showCw = continueWatching.filter((x) => x.type === "series");
  const movieRails = rails
    .map((r) => ({ title: r.title, items: r.items.filter((x) => x.type === "movie") }))
    .filter((r) => r.items.length > 0);
  const showRails = rails
    .map((r) => ({ title: r.title, items: r.items.filter((x) => x.type === "series") }))
    .filter((r) => r.items.length > 0);

  return (
    <>
    <div className="app-shell">
      {/* Unmount TopBar & 100+ posters while fullscreen video plays for max CineBeam Q FPS */}
      {!session && (
        <>
          <TopBar
            activeTab={tab}
            profile={activeProfile}
            autoHide={activeProfile.settings.autoHideNav}
            onSelectTab={(next) => {
              setSelectedItem(null);
              setTab(next);
            }}
            onSwitchProfile={() => {
              setActiveProfile(null);
              setActiveProfileId(null);
            }}
          />

          <main className="main-content">
        {selectedItem ? (
          <DetailsPage
            preview={selectedItem}
            addons={addons}
            settings={activeProfile.settings}
            inLibrary={inLibrary}
            watchedVideoIds={getWatchedVideoIds(activeProfile.id, selectedItem.id)}
            onBack={() => setSelectedItem(null)}
            onToggleLibrary={async (it) => {
              const exists = libraryItems.some((l) => l.id === it.id);
              const nextLib = exists
                ? libraryItems.filter((l) => l.id !== it.id)
                : [it, ...libraryItems];
              setLibraryItems(nextLib);
              if (activeProfile.authKey) {
                const putObj = buildStremioLibraryPutItem(rawLibraryMapRef.current.get(it.id), {
                  id: it.id,
                  type: it.type,
                  name: it.name,
                  poster: it.poster,
                  background: it.background,
                  inLibrary: !exists,
                });
                rawLibraryMapRef.current.set(it.id, putObj);
                await saveLibraryItem(activeProfile.authKey, putObj).catch(() => {});
              } else {
                localStorage.setItem(`alder_guest_lib_${activeProfile.id}`, JSON.stringify(nextLib));
              }
              showToast(exists ? t("details.toast_lib_removed") : t("details.toast_lib_added"));
            }}
            onMarkWatched={(it, videoIds, watched) => handleToggleWatched(it, videoIds, watched)}
            onRemoveContinue={handleRemoveFromContinueWatching}
            onPlay={(it, videoId, episodeLabel) =>
              openPlayOrSources(it, videoId || it.id, false, episodeLabel, 0)
            }
            onShowSources={(it, videoId, episodeLabel) =>
              openPlayOrSources(it, videoId || it.id, true, episodeLabel, 0)
            }
          />
        ) : tab === "home" ? (
          <HomePage
            hero={heroPool[0] || null}
            heroItems={heroPool.slice(0, 6)}
            hideHero={heroSource === "off"}
            hideRatings={hideRatings}
            posterRatings={activeProfile.settings.posterRatings !== false}
            rpdbApiKey={activeProfile.settings.rpdbApiKey}
            continueWatching={continueWatching}
            rails={rails}
            loading={loadingCatalogs}
            onOpenDetails={(item) => setSelectedItem(item)}
            onPlayNow={(item) => {
              const vid = item._progress?.videoId || item.id;
              const start = item._progress?.nextEpisodePending ? 0 : (item._progress?.timeOffset || 0);
              void openPlayOrSources(item, vid, false, undefined, start);
            }}
            onShowSources={(item) => {
              const vid = item._progress?.videoId || item.id;
              void openPlayOrSources(item, vid, true, undefined, 0);
            }}
            onRemoveContinue={handleRemoveFromContinueWatching}
            onContinueMenu={setContinueMenuItem}
          />
        ) : tab === "movies" ? (
          <HomePage
            heading={t("nav.movies")}
            hero={(movieRails[0] && movieRails[0].items[0]) || null}
            hideHero={heroSource === "off"}
            hideRatings={hideRatings}
            posterRatings={activeProfile.settings.posterRatings !== false}
            rpdbApiKey={activeProfile.settings.rpdbApiKey}
            continueWatching={movieCw}
            rails={movieRails}
            loading={loadingCatalogs}
            onOpenDetails={(item) => setSelectedItem(item)}
            onPlayNow={(item) => {
              const vid = item._progress?.videoId || item.id;
              const start = item._progress?.nextEpisodePending ? 0 : (item._progress?.timeOffset || 0);
              void openPlayOrSources(item, vid, false, undefined, start);
            }}
            onShowSources={(item) => {
              const vid = item._progress?.videoId || item.id;
              void openPlayOrSources(item, vid, true, undefined, 0);
            }}
            onRemoveContinue={handleRemoveFromContinueWatching}
            onContinueMenu={setContinueMenuItem}
          />
        ) : tab === "shows" ? (
          <HomePage
            heading={t("nav.shows")}
            hero={(showRails[0] && showRails[0].items[0]) || null}
            hideHero={heroSource === "off"}
            hideRatings={hideRatings}
            posterRatings={activeProfile.settings.posterRatings !== false}
            rpdbApiKey={activeProfile.settings.rpdbApiKey}
            continueWatching={showCw}
            rails={showRails}
            loading={loadingCatalogs}
            onOpenDetails={(item) => setSelectedItem(item)}
            onPlayNow={(item) => {
              const vid = item._progress?.videoId || item.id;
              const start = item._progress?.nextEpisodePending ? 0 : (item._progress?.timeOffset || 0);
              void openPlayOrSources(item, vid, false, undefined, start);
            }}
            onShowSources={(item) => {
              const vid = item._progress?.videoId || item.id;
              void openPlayOrSources(item, vid, true, undefined, 0);
            }}
            onRemoveContinue={handleRemoveFromContinueWatching}
            onContinueMenu={setContinueMenuItem}
          />
        ) : tab === "anime" ? (
          <HomePage
            heading={t("nav.anime")}
            hero={animeRails[0]?.items[0] || null}
            heroItems={(animeRails[0]?.items || []).slice(0, 6)}
            hideHero={heroSource === "off"}
            hideRatings={hideRatings}
            posterRatings={activeProfile.settings.posterRatings !== false}
            rpdbApiKey={activeProfile.settings.rpdbApiKey}
            continueWatching={[]}
            rails={animeRails}
            loading={loadingCatalogs}
            onOpenDetails={(item) => setSelectedItem(item)}
            onPlayNow={(item) => void openPlayOrSources(item, item.id, false, undefined, 0)}
            onShowSources={(item) => void openPlayOrSources(item, item.id, true, undefined, 0)}
          />
        ) : tab === "discover" ? (
          <DiscoverPage
            addons={addons}
            hideRatings={hideRatings}
            posterRatings={activeProfile.settings.posterRatings !== false}
            rpdbApiKey={activeProfile.settings.rpdbApiKey}
            onOpenDetails={(item) => setSelectedItem(item)}
            onPlayNow={(item) => void openPlayOrSources(item, item.id, false, undefined, 0)}
          />
        ) : tab === "search" ? (
          <SearchPage
            profileId={activeProfile.id}
            addons={addons}
            hideRatings={hideRatings}
            posterRatings={activeProfile.settings.posterRatings !== false}
            rpdbApiKey={activeProfile.settings.rpdbApiKey}
            state={searchState}
            onChangeState={setSearchState}
            onOpenDetails={(item) => setSelectedItem(item)}
            onPlayNow={(item) => void openPlayOrSources(item, item.id, false, undefined, 0)}
          />
        ) : tab === "library" ? (
          <LibraryPage
            items={libraryItems}
            hideRatings={hideRatings}
            posterRatings={activeProfile.settings.posterRatings !== false}
            rpdbApiKey={activeProfile.settings.rpdbApiKey}
            onOpenDetails={(item) => setSelectedItem(item)}
            onPlayNow={(item) => void openPlayOrSources(item, item.id, false, undefined, 0)}
          />
        ) : tab === "addons" ? (
          <AddonsPage
            profile={activeProfile}
            addons={addons}
            onAddonsUpdated={(next) => setAddons(next)}
          />
        ) : (
          <SettingsPage
            profile={activeProfile}
            onUpdateSettings={handleUpdateSettings}
            onUpdateProfile={handleUpdateProfile}
            onProfileDeleted={() => {
              setProfiles(loadProfiles());
              setActiveProfile(null);
              setActiveProfileId(null);
            }}
          />
        )}
          </main>
        </>
      )}

      {continueMenuItem && (
        <div
          className="modal-backdrop"
          onClick={() => setContinueMenuItem(null)}
        >
          <div
            className="modal-card"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ fontSize: 20, marginBottom: 16 }}>{continueMenuItem.name}</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button
                type="button"
                className="btn-primary"
                data-autofocus="true"
                onClick={() => {
                  const target = continueMenuItem;
                  setContinueMenuItem(null);
                  const vid = target._progress?.videoId || target.id;
                  const start = target._progress?.nextEpisodePending ? 0 : (target._progress?.timeOffset || 0);
                  void openPlayOrSources(target, vid, false, undefined, start);
                }}
              >
                {t("common.resume")}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  const target = continueMenuItem;
                  setContinueMenuItem(null);
                  const vid = target._progress?.videoId || target.id;
                  void openPlayOrSources(target, vid, true, undefined, 0);
                }}
              >
                {t("details.choose_source")}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  const target = continueMenuItem;
                  setContinueMenuItem(null);
                  setSelectedItem(target);
                }}
              >
                {t("common.details")}
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ color: "#f87171", borderColor: "rgba(248, 113, 113, 0.45)" }}
                onClick={() => void handleRemoveFromContinueWatching(continueMenuItem)}
              >
                {t("cw.remove")}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setContinueMenuItem(null)}
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}

      {sourcesModal && (
        <SourcesModal
          title={sourcesModal.item.name}
          streams={sourcesModal.streams}
          loading={sourcesModal.loading}
          {...(__NO_P2P__
            ? {}
            : {
                disableP2P: activeProfile.settings.disableP2P !== false,
                onToggleP2P: () => {
                  const nextDisable = !(activeProfile.settings.disableP2P !== false);
                  handleUpdateSettings({ disableP2P: nextDisable });
                  const reRanked = rankStreams(
                    sourcesModal.rawStreams,
                    activeProfile.settings.streamPreference,
                    activeProfile.settings.streamingServerUrl,
                    {
                      disableP2P: nextDisable,
                      webosCodecSafe: activeProfile.settings.webosCodecSafe !== false,
                      sortOrder: activeProfile.settings.streamSortOrder,
                      videoId: sourcesModal.videoId,
                      titleName: sourcesModal.item.name,
                    }
                  );
                  setSourcesModal({ ...sourcesModal, streams: reRanked });
                },
              })}
          onClose={() => setSourcesModal(null)}
          onPick={(idx) => {
            const m = sourcesModal;
            setSourcesModal(null);
            void startPlayback(m.item, m.videoId, m.streams, idx, 0, m.label, false);
          }}
        />
      )}
    </div>

      {session && activeStream && activeStream.url && (
        <PlayerOverlay
          videoId={session.videoId}
          title={session.title}
          subtitle={session.subtitle}
          videoRef={videoRef}
          streamUrl={activeStream.url}
          crossOrigin={session.streamCorsAllowed ? "anonymous" : undefined}
          activeCueLinesOverride={activeCueLines}
          onHudVisibleChange={(v) => {
            hudVisibleRef.current = v;
            if (v && videoRef.current) {
              const cur = videoRef.current.currentTime || 0;
              const dur = Number.isFinite(videoRef.current.duration) ? videoRef.current.duration : 0;
              setTimePos(cur);
              setDuration(dur);
            }
          }}
          timePos={timePos}
          duration={duration}
          bufferedEnd={bufferedEnd}
          paused={paused}
          buffering={buffering}
          muted={muted}
          volume={volume}
          streams={session.streams}
          currentStreamIdx={session.currentIdx}
          addonSubtitles={addonSubtitles}
          addonSubsLoading={addonSubsLoading}
          preferredSubLangs={activeProfile.settings.subLangs}
          rememberedSubLang={getTitleSubLang(activeProfile.id, canonicalTitleKey(session.item.id, session.videoId))}
          activeSubLang={activeSubLang}
          activeSubSource={activeSubSource}
          activeSubCues={activeSubCues}
          activeSubLabel={activeSubLabel}
          onCycleSameLangSub={() => {
            const langCode =
              (activeSubLang ? activeSubLang.toLowerCase().split(/[-_]/)[0] : null) ||
              (getTitleSubLang(activeProfile.id, canonicalTitleKey(session.item.id, session.videoId)) || "").toLowerCase().split(/[-_]/)[0] ||
              parseLangPrefs(activeProfile.settings.subLangs)[0] ||
              "en";
            const groups = groupSubtitlesByLanguage(addonSubtitles, activeProfile.settings.subLangs);
            const grp = groups.find((g) => g.code.toLowerCase().startsWith(langCode));
            if (grp && grp.candidates.length > 0) {
              const ranked = rankSubtitleCandidates(grp.candidates, {
                releaseText: session.streams[session.currentIdx]?.release || "",
                videoId: session.videoId,
                titleName: session.item.name,
              });
              const pool = ranked.length > 0 ? ranked : grp.candidates;
              const curIdx = activeSubUrlRef.current ? pool.findIndex((c) => c.url === activeSubUrlRef.current) : -1;
              const nextIdx = (curIdx + 1) % pool.length;
              const nextSub = pool[nextIdx];
              setTriedSubUrls((prev) => (prev.includes(nextSub.url) ? prev : [...prev, nextSub.url]));
              void loadAddonSubtitle(nextSub, addonSubtitles, true);
              showToast(`${grp.name} (${nextIdx + 1}/${pool.length})`);
              return;
            }
            const vid = videoRef.current;
            if (vid && vid.textTracks && vid.textTracks.length > 1) {
              const sameEmb: number[] = [];
              for (let i = 0; i < vid.textTracks.length; i++) {
                if ((vid.textTracks[i].language || "").toLowerCase().startsWith(langCode)) {
                  sameEmb.push(i);
                }
              }
              if (sameEmb.length > 1) {
                const cur = sameEmb.findIndex((idx) => vid.textTracks[idx].mode === "showing");
                const nextTrackIdx = sameEmb[(cur + 1) % sameEmb.length];
                for (let i = 0; i < vid.textTracks.length; i++) {
                  vid.textTracks[i].mode = i === nextTrackIdx ? "showing" : "disabled";
                }
                setActiveSubSource("embedded");
                setActiveSubCues([]);
                setActiveSubLang(vid.textTracks[nextTrackIdx].language || langCode);
                setActiveSubLabel(vid.textTracks[nextTrackIdx].label || undefined);
                refreshEmbeddedTracks();
                showToast(`${vid.textTracks[nextTrackIdx].label || langCode.toUpperCase()} (${((cur + 1) % sameEmb.length) + 1}/${sameEmb.length})`);
                return;
              }
            }
            showToast(t("player.no_alt_subs"));
          }}
          subDelaySec={subDelaySec}
          subPos={activeProfile.settings.subPos ?? 90}
          subScale={activeProfile.settings.subScale ?? 1.0}
          subColor={activeProfile.settings.subColor || "#FFFFFF"}
          subAutoSyncStatus={subAutoSyncStatus}
          playbackSpeed={playbackSpeed}
          lowerQualityOfferLabel={
            lowerQualityOfferIdx !== null && session.streams[lowerQualityOfferIdx]
              ? session.streams[lowerQualityOfferIdx].quality
              : null
          }
          embeddedAudioTracks={embeddedAudioTracks}
          embeddedTextTracks={embeddedTextTracks}
          markers={markers}
          notifySkipText={notifySkipText}
          showNextEpCard={showNextEpCard}
          failoverBanner={failoverBanner}
          nextEpisodeTitle={nextEpPreview?.label}
          playbackError={playbackError}
          onBack={handleClosePlayer}
          onTogglePause={() => {
            const vid = videoRef.current;
            if (!vid) return;
            if (vid.paused) vid.play().catch(() => {});
            else vid.pause();
          }}
          onSeek={(sec) => {
            const vid = videoRef.current;
            if (!vid) return;
            resetSkipPromptOnSeek(skipPromptStateRef.current);
            liveSyncerRef.current?.onSeek();
            vadSyncerRef.current?.onSeek();
            vid.currentTime = Math.max(0, sec);
            setTimePos(vid.currentTime);
          }}
          onDismissSkipPrompt={() => {
            dismissSkipPrompt(skipPromptStateRef.current, activeSkipPromptKeyRef.current);
            setNotifySkipText("");
            setShowNextEpCard(false);
          }}
          onToggleMute={() => {
            const vid = videoRef.current;
            if (!vid) return;
            vid.muted = !vid.muted;
            setMuted(vid.muted);
          }}
          onVolumeChange={(nextVol) => {
            const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
            setVolume(clamped);
            const vid = videoRef.current;
            if (vid) {
              vid.volume = clamped / 100;
              if (clamped > 0 && vid.muted) {
                vid.muted = false;
                setMuted(false);
              } else if (clamped === 0 && !vid.muted) {
                vid.muted = true;
                setMuted(true);
              }
            }
          }}
          onSelectStream={(idx) => handleSwitchStream(idx)}
          onSwitchNextStream={handleSwitchNextStream}
          onAcceptLowerQuality={() => {
            if (lowerQualityOfferIdx !== null) {
              const target = lowerQualityOfferIdx;
              setLowerQualityOfferIdx(null);
              handleSwitchStream(
                target,
                t("player.switched_quality", { quality: session.streams[target].quality })
              );
            }
          }}
          onSelectAudioTrack={(idx) => {
            const vid = videoRef.current as any;
            if (!vid || !vid.audioTracks) return;
            for (let i = 0; i < vid.audioTracks.length; i++) {
              vid.audioTracks[i].enabled = i === idx;
            }
            const chosenLang = vid.audioTracks[idx]?.language;
            if (chosenLang) {
              setTitleAudioLang(activeProfile.id, session.item.id, chosenLang);
            }
            refreshEmbeddedTracks();
          }}
          onSelectEmbeddedSub={(idx) => {
            const vid = videoRef.current;
            cleanupLiveSync();
            activeSubRawCuesRef.current = [];
            activeSubUrlRef.current = null;
            activeSubRef.current = null;
            setActiveSubCues([]);
            setActiveSubLabel(undefined);
            setActiveSubSource(idx !== null ? "embedded" : "none");
            setSubAutoSyncStatus("");
            if (vid && vid.textTracks) {
              for (let i = 0; i < vid.textTracks.length; i++) {
                vid.textTracks[i].mode = idx === i ? "showing" : "disabled";
              }
              if (idx !== null && vid.textTracks[idx]) {
                const lang = vid.textTracks[idx].language || "";
                setActiveSubLang(lang || null);
                setTitleSubLang(activeProfile.id, canonicalTitleKey(session.item.id, session.videoId), lang || null);
              }
            }
            refreshEmbeddedTracks();
          }}
          onSelectAddonSubtitle={(sub) => {
            activeSubAutoSyncedRef.current = false;
            activeSubRawCuesRef.current = [];
            cleanupLiveSync();
            setTriedSubUrls((prev) => (prev.includes(sub.url) ? prev : [...prev, sub.url]));
            void loadAddonSubtitle(sub, addonSubtitles, true);
          }}
          onSelectSubOff={() => {
            cleanupLiveSync();
            activeSubRawCuesRef.current = [];
            activeSubUrlRef.current = null;
            activeSubRef.current = null;
            const vid = videoRef.current;
            if (vid && vid.textTracks) {
              for (let i = 0; i < vid.textTracks.length; i++) {
                vid.textTracks[i].mode = "disabled";
              }
            }
            setActiveSubCues([]);
            setActiveSubLang(null);
            setActiveSubLabel(undefined);
            setActiveSubSource("none");
            setSubAutoSyncStatus("");
            setTitleSubLang(activeProfile.id, canonicalTitleKey(session.item.id, session.videoId), "off");
            refreshEmbeddedTracks();
          }}
          onSubDelayChange={(delta) => {
            subManualOverrideRef.current = true;
            setSubDelaySec((d) => {
              const next = Math.max(-360, Math.min(360, Math.round((d + delta) * 100) / 100));
              setSubAutoSyncStatus(t("player.delay_manual", { offset: `${next >= 0 ? "+" : ""}${next.toFixed(2)}` }));
              return next;
            });
          }}
          onSubDelaySet={(exact) => {
            const clamped = Math.max(-360, Math.min(360, Math.round(exact * 100) / 100));
            subManualOverrideRef.current = true;
            cleanupLiveSync();
            setSubDelaySec(clamped);
            const curSess = sessionRef.current;
            const ck = buildSyncCacheKey(curSess, activeSubUrlRef.current);
            if (clamped === 0 && ck) {
              clearCachedSyncOffset(ck);
            }
            setSubAutoSyncStatus(t("player.delay_manual", { offset: `${clamped >= 0 ? "+" : ""}${clamped.toFixed(2)}` }));
          }}
          onSubDelayReset={() => {
            subManualOverrideRef.current = true;
            cleanupLiveSync();
            const curSess = sessionRef.current;
            const ck = buildSyncCacheKey(curSess, activeSubUrlRef.current);
            if (ck) {
              clearCachedSyncOffset(ck);
            }
            setSubDelaySec(0);
            setSubAutoSyncStatus(t("player.delay_reset_done"));
          }}
          onAutoSyncNow={() => {
            subManualOverrideRef.current = false;
            activeSubAutoSyncedRef.current = false;
            cleanupLiveSync();
            const curSess = sessionRef.current;
            const ck = buildSyncCacheKey(curSess, activeSubUrlRef.current);
            if (ck) {
              clearCachedSyncOffset(ck);
            }
            setSubDelaySec(0);
            const rawCues = activeSubRawCuesRef.current.length > 0 ? activeSubRawCuesRef.current : activeSubCues;
            if (rawCues.length > 0) {
              setActiveSubCues(rawCues);
              void runAutoSyncAgainstRef(rawCues, activeSubRef.current, addonSubtitles, curSess);
            } else {
              setSubAutoSyncStatus(t("player.sync_no_ref"));
            }
          }}
          onSubPosChange={(pos) => handleUpdateSettings({ subPos: pos })}
          onSubScaleChange={(scale) => handleUpdateSettings({ subScale: scale })}
          onSubColorChange={(color) => handleUpdateSettings({ subColor: color })}
          onSpeedChange={(sp) => {
            setPlaybackSpeed(sp);
            setTitleSpeed(activeProfile.id, canonicalTitleKey(session.item.id, session.videoId), sp);
            if (videoRef.current) videoRef.current.playbackRate = sp;
          }}
          onSkipActiveMarker={() => {
            const vid = videoRef.current;
            const mk = activeMarkerRef.current;
            dismissSkipPrompt(skipPromptStateRef.current, activeSkipPromptKeyRef.current);
            setNotifySkipText("");
            setShowNextEpCard(false);
            if (mk && mk.endMs && vid) {
              vid.currentTime = mk.endMs / 1000;
            } else if (nextEpPreview) {
              void handlePlayNextEpisode();
            }
          }}
          onPlayNextEpisode={nextEpPreview ? () => void handlePlayNextEpisode() : undefined}
        />
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </>
  );
};
