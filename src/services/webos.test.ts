import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_RPDB_KEY, DEFAULT_TMDB_KEY, resolvePosterWithRatings } from "./metadata";
import { pickBestAudioTrackIndex } from "./audioSelector";
import { callLunaFetch, isWebOS } from "./http";
import { defaultSettings, normalizeUiScale, sha256HexFallback, UI_SCALE_OPTIONS } from "./profiles";
import { clearFocusMemory } from "./tvNav";
import {
  evaluateWebosCodecSafety,
  FAILOVER_MAX_TRIES,
  FAILOVER_STALL_MS,
  findLowerQualityFallback,
  rankStreams,
  resolveStreamUrl,
} from "./streamsResolver";
import { checkForUpdate, CURRENT_VERSION } from "./updater";
import {
  buildStremioLibraryPutItem,
  computeSafeResumeSecs,
  dedupeContinueWatching,
  filterLanguageGroupsToPreferred,
  findMatchingRawLibraryItems,
  findNextEpisode,
  groupSubtitlesByLanguage,
  isSameLibraryTitle,
  normalizeTitleKey,
  pickAutoSubtitleGroup,
  pickBestReferenceSubtitle,
  pickConsensusReferenceCandidates,
  resolveCanonicalMetaDetail,
  resolveLibraryTargetId,
} from "./stremio";
import {
  computeOpenSubHashFromChunks,
  computeSubtitleOffset,
  decodeSubtitleBytes,
  findActiveCues,
  getCachedSyncOffset,
  LiveWebOsAudioVadSyncer,
  LiveWebOsCueSyncer,
  parseAss,
  parseSmi,
  parseSrtOrVtt,
  resolveConsensusReferenceCues,
  sanitizeSrtOrVtt,
  parseSubtitleText,
  setCachedSyncOffset,
} from "./subtitleSync";
import {
  createSkipPromptState,
  dismissSkipPrompt,
  NEXT_EP_CARD_DURATION_MS,
  resetSkipPromptOnSeek,
  shouldAutoSkipIntro,
  shouldAutoSkipOutro,
  SKIP_PROMPT_DURATION_MS,
  stepSkipPrompt,
} from "./timelineMarkers";
import {
  formatLocalizedClock,
  formatMessage,
  TRANSLATIONS,
  translateCatalogTitle,
  translateGenre,
  type TranslationKey,
} from "./i18n";
import { WORLD_LANGUAGES } from "./languages";
import {
  clampVolume,
  formatVolumeBarLabel,
  formatVolumeHudLabel,
  getVolumeTier,
  volumeFillPercent,
} from "./volume";
import { getDirectionFromEvent, isBackKey, WEBOS_KEY } from "./tvNav";

afterEach(() => {
  delete (globalThis as any).window;
  vi.restoreAllMocks();
});

describe("PalmServiceBridge direct webOS invocation", () => {
  it("detects and invokes PalmServiceBridge without webOSTV.js", async () => {
    const mockCall = vi.fn(function (this: any, uri: string, payload: string) {
      const expectedUri = __NO_P2P__
        ? "luna://com.mountaincastle47.alderdirect.service/fetch"
        : "luna://com.mountaincastle47.alder.service/fetch";
      expect(uri).toBe(expectedUri);
      const parsed = JSON.parse(payload);
      expect(parsed.url).toBe("https://example.com/test.json");
      this.onservicecallback(
        JSON.stringify({ returnValue: true, status: 200, body: '{"ok":true}', contentType: "application/json" })
      );
    });
    class FakeBridge {
      onservicecallback: ((msg: string) => void) | null = null;
      call = mockCall;
    }
    (globalThis as any).window = { PalmServiceBridge: FakeBridge };

    expect(isWebOS()).toBe(true);
    const res = await callLunaFetch("https://example.com/test.json");
    expect(res.status).toBe(200);
    expect(res.body).toBe('{"ok":true}');
    expect(mockCall).toHaveBeenCalledTimes(1);
  });

  it("rejects cleanly when Luna service returns returnValue: false", async () => {
    class FailBridge {
      onservicecallback: ((msg: string) => void) | null = null;
      call() {
        this.onservicecallback?.(JSON.stringify({ returnValue: false, errorText: "ETIMEDOUT" }));
      }
    }
    (globalThis as any).window = { WebOSServiceBridge: FailBridge };
    await expect(callLunaFetch("https://example.com/fail")).rejects.toThrow("ETIMEDOUT");
  });
});

describe("webOS CineBeam Q codec-safe stream ranking & failover", () => {
  it("penalizes DTS/TrueHD/DV-only and prefers DD+/HDR10 cached Debrid", () => {
    expect(evaluateWebosCodecSafety("DTS-HD MA", "HDR10", "HEVC").tier).toBe(0);
    expect(evaluateWebosCodecSafety("DTS", "", "H.264").tier).toBe(0);
    expect(evaluateWebosCodecSafety("TrueHD Atmos", "Dolby Vision", "HEVC").tier).toBe(0);
    expect(evaluateWebosCodecSafety("DD+", "Dolby Vision", "HEVC").tier).toBe(1);
    expect(evaluateWebosCodecSafety("DD+", "HDR10", "HEVC").tier).toBe(2);
    expect(evaluateWebosCodecSafety("AAC", "", "H.264").tier).toBe(2);
  });

  it("ranks DV+HDR10 above DV-only and filters P2P & CAM/Sample", () => {
    const ranked = rankStreams(
      [
        {
          addonName: "A",
          stream: { name: "[RD+] 4K", title: "Dune.2021.2160p.DV.TrueHD.HEVC 60 GB", url: "https://e/dv-truehd" },
        },
        {
          addonName: "A",
          stream: { name: "[RD+] 4K", title: "Dune.2021.2160p.DV.HDR10.DDP5.1.HEVC 24 GB", url: "https://e/dvhdr" },
        },
        {
          addonName: "A",
          stream: { name: "[RD+] 4K", title: "Dune.2021.2160p.SAMPLE.DDP.HEVC 1 GB", url: "https://e/sample" },
        },
        {
          addonName: "A",
          stream: { name: "1080p P2P", title: "Dune.2021.1080p.AAC 4 GB", infoHash: "deadbeef", fileIdx: 0 },
        },
      ],
      "best_picture",
      "http://127.0.0.1:11470",
      { disableP2P: true, webosCodecSafe: true, titleName: "Dune" }
    );
    expect(ranked.length).toBe(3);
    expect(ranked[0].url).toBe("https://e/dvhdr");
    expect(ranked[2].url).toBe("https://e/sample");
  });

  it("supports all 4 sort orders (quality_size, size_quality, quality_smallest, addon_order)", () => {
    const items = [
      { addonName: "A", stream: { name: "[RD+]", title: "Show.S01E01.1080p.DDP.HEVC 10 GB", url: "https://e/1080-10" } },
      { addonName: "A", stream: { name: "[RD+]", title: "Show.S01E01.1080p.DDP.HEVC 4 GB", url: "https://e/1080-4" } },
      { addonName: "A", stream: { name: "[RD+]", title: "Show.S01E01.2160p.DDP.HEVC 25 GB", url: "https://e/4k-25" } },
    ];
    const rSmall = rankStreams(items, "balanced", undefined, { sortOrder: "quality_smallest", videoId: "tt1:1:1", titleName: "Show" });
    expect(rSmall[0].url).toBe("https://e/1080-4");

    const rSize = rankStreams(items, "best_picture", undefined, { sortOrder: "size_quality", videoId: "tt1:1:1", titleName: "Show" });
    expect(rSize[0].url).toBe("https://e/4k-25");

    const rOrder = rankStreams(items, "best_picture", undefined, { sortOrder: "addon_order", videoId: "tt1:1:1", titleName: "Show" });
    expect(rOrder[0].url).toBe("https://e/1080-10");
  });

  it("finds a lower-quality fallback stream when buffering occurs", () => {
    const streams = rankStreams(
      [
        { addonName: "A", stream: { name: "[RD+]", title: "Movie.2160p.HDR10.DDP.HEVC 30 GB", url: "https://e/4k" } },
        { addonName: "A", stream: { name: "[RD+]", title: "Movie.1080p.DDP.HEVC 6 GB", url: "https://e/1080" } },
      ],
      "best_picture"
    );
    expect(findLowerQualityFallback(streams, 0)).toBe(1);
  });
});

describe("Smart audio track selector", () => {
  const tracks = [
    { id: 0, lang: "eng", label: "English" },
    { id: 1, lang: "kor", label: "Korean" },
    { id: 2, lang: "jpn", label: "Japanese" },
  ];

  it("prefers original language when dubPreference is 'original'", () => {
    expect(
      pickBestAudioTrackIndex(tracks, { audioLangs: "eng,en", dubPreference: "original", originalLang: "ko" })
    ).toBe(1);
    expect(
      pickBestAudioTrackIndex(tracks, { audioLangs: "eng,en", dubPreference: "original", originalLang: "ja" })
    ).toBe(2);
  });

  it("prefers user's dubbed language when dubPreference is 'dub'", () => {
    expect(
      pickBestAudioTrackIndex(tracks, { audioLangs: "eng,en", dubPreference: "dub", originalLang: "ko" })
    ).toBe(0);
  });

  it("always honors per-title remembered audio language over defaults", () => {
    expect(
      pickBestAudioTrackIndex(tracks, {
        audioLangs: "eng,en",
        dubPreference: "dub",
        originalLang: "en",
        rememberedAudioLang: "ja",
      })
    ).toBe(2);
  });

  it("returns null when dubPreference is 'none'", () => {
    expect(pickBestAudioTrackIndex(tracks, { audioLangs: "kor", dubPreference: "none" })).toBeNull();
  });
});

describe("Subtitle parsing & encoding fallback", () => {
  it("parses SRT and VTT timestamps, strips HTML/ASS tags, and finds active cues", () => {
    const vtt = `WEBVTT

NOTE comment

00:00:02.000 --> 00:00:05.500 align:start
{\\an8}<i>Hello</i> world!

00:01:10.200 --> 00:01:13.000
Second line
`;
    const cues = parseSrtOrVtt(vtt);
    expect(cues.length).toBe(2);
    expect(cues[0].text).toBe("Hello world!");
    expect(findActiveCues(cues, 3.0)).toEqual(["Hello world!"]);
    expect(findActiveCues(cues, 50.0)).toEqual([]);
  });

  it("parses SAMI (.smi) Korean subtitles", () => {
    const smi = `<SAMI><BODY>
<SYNC Start=1000><P Class=KRCC>첫 번째 대사
<SYNC Start=3500><P Class=KRCC>&nbsp;
<SYNC Start=5000><P Class=KRCC>두 번째 대사
</BODY></SAMI>`;
    const cues = parseSubtitleText(smi);
    expect(cues.length).toBe(2);
    expect(cues[0].start).toBe(1);
    expect(cues[0].text).toBe("첫 번째 대사");
    expect(parseSmi(smi).length).toBe(2);
  });

  it("decodes UTF-8 BOM and falls back cleanly on invalid UTF-8 bytes", () => {
    expect(decodeSubtitleBytes(new Uint8Array([0xef, 0xbb, 0xbf, 0x48, 0x69]))).toBe("Hi");
    // EUC-KR bytes for "안녕" = C8 C8? Actually B0 A1 = "가"
    const eucKr = new Uint8Array([0xb0, 0xa1]);
    expect(decodeSubtitleBytes(eucKr).length).toBeGreaterThan(0);
  });
});

describe("Subtitle auto-sync cross-correlation stress tests", () => {
  // Deterministic non-periodic realistic dialogue timestamps
  const baseTimes: number[] = [];
  let acc = 4.2;
  for (let i = 0; i < 80; i++) {
    const gap = 2.1 + ((i * 37 + i * i * 13) % 19) * 0.73;
    acc += gap;
    baseTimes.push(Number(acc.toFixed(2)));
  }
  const ref = baseTimes.map((t, i) => ({ start: t, end: t + 2.2, text: `R${i}` }));

  it("recovers +71.5s, -18.4s, +250s, +0.15s, and 0s offsets in <100ms", () => {
    const plus71 = baseTimes.map((t, i) => ({ start: t - 71.5, end: t - 69.0, text: `T${i}` }));
    const r1 = computeSubtitleOffset(plus71, ref);
    expect(r1.applied).toBe(true);
    expect(Math.abs(r1.offsetSec - 71.5)).toBeLessThanOrEqual(0.05);
    expect(r1.elapsedMs).toBeLessThan(100);

    const minus18 = baseTimes.map((t, i) => ({ start: t + 18.4, end: t + 20.35, text: `T${i}` }));
    const r2 = computeSubtitleOffset(minus18, ref);
    expect(r2.applied).toBe(true);
    expect(Math.abs(r2.offsetSec - -18.4)).toBeLessThanOrEqual(0.05);

    const refLate = baseTimes.map((t, i) => ({ start: t + 300, end: t + 302.2, text: `R${i}` }));
    const plus250 = refLate.map((c, i) => ({ start: c.start - 250, end: c.end - 250 + 0.25, text: `T${i}` }));
    const rBig = computeSubtitleOffset(plus250, refLate);
    expect(rBig.applied).toBe(true);
    expect(Math.abs(rBig.offsetSec - 250)).toBeLessThanOrEqual(0.05);

    const plusSmall = baseTimes.map((t, i) => ({ start: t - 0.15, end: t + 2.05, text: `T${i}` }));
    const rSmall = computeSubtitleOffset(plusSmall, ref);
    expect(rSmall.applied).toBe(true);
    expect(Math.abs(rSmall.offsetSec - 0.15)).toBeLessThanOrEqual(0.05);

    const synced = baseTimes.map((t, i) => ({ start: t, end: t + 2.2, text: `T${i}` }));
    const r3 = computeSubtitleOffset(synced, ref);
    expect(r3.applied).toBe(false);
    expect(Math.abs(r3.offsetSec)).toBeLessThanOrEqual(0.05);
  });

  it("handles noisy extra cues without losing lock", () => {
    const noisy = [
      ...baseTimes.map((t, i) => ({ start: t - 14.0, end: t - 12.0, text: `T${i}` })),
      ...Array.from({ length: 15 }, (_, i) => ({ start: 2.5 + i * 33.1, end: 4.0 + i * 33.1, text: `N${i}` })),
    ].sort((a, b) => a.start - b.start);
    const r = computeSubtitleOffset(noisy, ref);
    expect(r.applied).toBe(true);
    expect(Math.abs(r.offsetSec - 14.0)).toBeLessThanOrEqual(0.25);
  });

  it("skips safely on too few cues", () => {
    const res = computeSubtitleOffset(ref.slice(0, 3), ref.slice(0, 3));
    expect(res.applied).toBe(false);
    expect(res.offsetSec).toBe(0);
  });

  it("caches and restores sync offset via localStorage", () => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    };
    setCachedSyncOffset("tt0477348:https://sub/kor", -3.45);
    expect(getCachedSyncOffset("tt0477348:https://sub/kor")).toBe(-3.45);
    expect(getCachedSyncOffset("missing")).toBeNull();
  });
});

describe("Preferred subtitle filtering, priority auto-load, resume & skip logic", () => {
  const sampleSubs = [
    { id: "1", url: "https://a/en", lang: "eng", addonName: "OS" },
    { id: "2", url: "https://a/ko", lang: "kor", addonName: "OS" },
    { id: "3", url: "https://a/fr", lang: "fra", addonName: "OS" },
    { id: "4", url: "https://a/de", lang: "deu", addonName: "OS" },
  ];

  it("filters displayed groups and picks in priority order (or suppresses on 'off')", () => {
    const groups = groupSubtitlesByLanguage(sampleSubs, "ko,fr,en");
    expect(filterLanguageGroupsToPreferred(groups, "ko,fr").map((g) => g.code)).toEqual(["ko", "fr"]);
    expect(pickAutoSubtitleGroup({ langGroups: groups, preferredLangs: "fr,ko,en" })?.code).toBe("fr");
    expect(
      pickAutoSubtitleGroup({ langGroups: groups, preferredLangs: "fr,ko,en", rememberedSubLang: "off" })
    ).toBeNull();
  });

  it("finds next episode across season boundary", () => {
    const videos = [
      { id: "tt1:1:1", season: 1, episode: 1, title: "S1E1" },
      { id: "tt1:1:2", season: 1, episode: 2, title: "S1E2" },
      { id: "tt1:2:1", season: 2, episode: 1, title: "S2E1" },
    ];
    expect(findNextEpisode(videos, "tt1:1:2")?.id).toBe("tt1:2:1");
    expect(findNextEpisode(videos, "tt1:2:1")).toBeNull();
  });

  it("never resumes near the end of a video (>=90%)", () => {
    expect(computeSafeResumeSecs({ timeOffset: 950, duration: 1000, videoId: "tt1" }, "tt1")).toBe(0);
    expect(computeSafeResumeSecs({ timeOffset: 420, duration: 1000, videoId: "tt1" }, "tt1")).toBe(420);
    expect(computeSafeResumeSecs({ timeOffset: 420, duration: 1000, videoId: "tt1:1:1" }, "tt1:1:2")).toBe(0);
  });

  it("evaluates intro & outro auto-skip policies accurately", () => {
    expect(shouldAutoSkipIntro({ alwaysSkip: false, bingeSkip: true, isBinge: true, mode: "verified_only", hasVerifiedIntro: true })).toBe("verified");
    expect(shouldAutoSkipIntro({ alwaysSkip: false, bingeSkip: true, isBinge: true, mode: "verified_only", hasVerifiedIntro: false })).toBe("none");
    expect(shouldAutoSkipIntro({ alwaysSkip: true, bingeSkip: false, isBinge: false, mode: "verified_and_auto", hasVerifiedIntro: false })).toBe("auto");
    expect(shouldAutoSkipOutro({ alwaysSkip: true, hasVerifiedOutro: true, hasNextEpisode: false })).toBe("none");
    expect(shouldAutoSkipOutro({ alwaysSkip: true, hasVerifiedOutro: true, hasNextEpisode: true })).toBe("verified");
  });

  it("auto-hides skip prompts after 6s, next-ep cards after 8s, pauses countdown when paused, and resets on seek", () => {
    const s = createSkipPromptState();
    expect(SKIP_PROMPT_DURATION_MS).toBe(6000);
    expect(NEXT_EP_CARD_DURATION_MS).toBe(8000);

    expect(stepSkipPrompt(s, "intro:500", true, 0)).toBe(true);
    for (let t = 1000; t <= 5000; t += 1000) {
      expect(stepSkipPrompt(s, "intro:500", true, t)).toBe(true);
    }
    // Paused for 10s must not expire
    for (let t = 6000; t <= 15000; t += 1000) {
      expect(stepSkipPrompt(s, "intro:500", false, t)).toBe(true);
    }
    expect(stepSkipPrompt(s, "intro:500", true, 16000)).toBe(false);
    expect(stepSkipPrompt(s, "intro:500", true, 17000)).toBe(false);

    expect(stepSkipPrompt(s, "next_ep:ep1", true, 20000, NEXT_EP_CARD_DURATION_MS)).toBe(true);
    for (let t = 21000; t <= 27000; t += 1000) {
      expect(stepSkipPrompt(s, "next_ep:ep1", true, t, NEXT_EP_CARD_DURATION_MS)).toBe(true);
    }
    expect(stepSkipPrompt(s, "next_ep:ep1", true, 28000, NEXT_EP_CARD_DURATION_MS)).toBe(false);

    resetSkipPromptOnSeek(s);
    expect(stepSkipPrompt(s, "intro:500", true, 30000)).toBe(true);
    dismissSkipPrompt(s, "intro:500");
    expect(stepSkipPrompt(s, "intro:500", true, 31000)).toBe(false);
  });

  it("maps volume levels to 4 Stremio-Kai icon tiers and formats labels", () => {
    expect(getVolumeTier(0, false)).toBe("muted");
    expect(getVolumeTier(80, true)).toBe("muted");
    expect(getVolumeTier(15, false)).toBe("low");
    expect(getVolumeTier(50, false)).toBe("medium");
    expect(getVolumeTier(90, false)).toBe("high");
    expect(clampVolume(-5)).toBe(0);
    expect(clampVolume(140)).toBe(100);
    expect(formatVolumeHudLabel(0, false)).toBe("Muted");
    expect(formatVolumeHudLabel(60, true)).toBe("Muted");
    expect(formatVolumeHudLabel(60, false)).toBe("60%");
    expect(formatVolumeBarLabel(60, true)).toBe("0%");
    expect(formatVolumeBarLabel(100, false)).toBe("100%");
    expect(volumeFillPercent(50, false, 100)).toBe(50);
    expect(volumeFillPercent(50, true, 100)).toBe(0);
  });

  it("exports built-in DEFAULT_TMDB_KEY fallback so metadata language works out of the box", () => {
    expect(DEFAULT_TMDB_KEY.length).toBeGreaterThan(10);
  });
});

describe("Pure-JS SHA-256 fallback (Chromium 79 file://)", () => {
  it("matches standard SHA-256 digests", () => {
    expect(sha256HexFallback("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    expect(sha256HexFallback("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
  });
});

describe("Complete Korean (한국어) i18n anti-leakage & P2P toggle tests", () => {
  const extractPlaceholders = (s: string) =>
    (s.match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(",");

  it("has 100% key parity and matching {placeholders} between en and ko", () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const koKeys = Object.keys(TRANSLATIONS.ko).sort();
    expect(koKeys).toEqual(enKeys);

    for (const k of enKeys as TranslationKey[]) {
      const enVal = TRANSLATIONS.en[k];
      const koVal = TRANSLATIONS.ko[k];
      expect(koVal.trim().length, `Empty ko value for ${k}`).toBeGreaterThan(0);
      expect(extractPlaceholders(koVal), `Placeholder mismatch for ${k}`).toBe(
        extractPlaceholders(enVal)
      );
      // Every Korean string must actually contain Hangul (no untranslated English copy)
      expect(/[가-힣]/.test(koVal), `Missing Hangul in ko string ${k}: "${koVal}"`).toBe(true);
    }
  });

  it("has Korean names for every world language entry", () => {
    for (const l of WORLD_LANGUAGES) {
      expect(l.koName.trim().length, `Missing koName for ${l.code}`).toBeGreaterThan(0);
      expect(/[가-힣]/.test(l.koName), `koName for ${l.code} missing Hangul: ${l.koName}`).toBe(true);
    }
  });

  it("translates genres, catalog titles, messages, and clocks naturally into Korean", () => {
    expect(translateGenre("Sci-Fi", "ko")).toBe("SF");
    expect(translateGenre("Action", "ko")).toBe("액션");
    expect(translateGenre("Drama", "ko")).toBe("드라마");
    expect(translateCatalogTitle("Popular Movies", "ko")).toBe("인기 영화");
    expect(translateCatalogTitle("Airing Today", "ko")).toBe("오늘 방영 애니");
    expect(formatMessage("ko", "player.ends_at", { time: "오후 6:53" })).toBe("오후 6:53 종료");
    if (__NO_P2P__) {
      expect(formatMessage("ko", "settings.direct_only_badge")).toBe("직접 스트림 전용");
    } else {
      expect(formatMessage("ko", "p2p.off_label")).toBe("P2P 꺼짐 · 직접 스트림만");
      expect(formatMessage("ko", "p2p.on_label")).toBe("P2P 켜짐 · 토렌트 허용");
    }
    expect(formatLocalizedClock(new Date(2026, 0, 1, 18, 53), "ko")).toBe("오후 6:53");
    expect(formatLocalizedClock(new Date(2026, 0, 1, 9, 5), "ko")).toBe("오전 9:05");
  });

  it("enforces flavor stream resolution (standard P2P toggle vs NoP2P strict HTTP-only)", () => {
    const items = [
      { addonName: "Direct", stream: { name: "[RD+] 1080p", title: "Film.1080p.DDP.H.264 2 GB", url: "https://d/1" } },
      { addonName: "Torrent", stream: { name: "1080p P2P", title: "Film.1080p.AAC 3 GB", infoHash: "abc123", fileIdx: 0 } },
      { addonName: "Mag", stream: { name: "1080p mag", title: "Film.1080p.AAC 3 GB", url: "magnet:?xt=urn:btih:abc" } },
      { addonName: "Bad", stream: { name: "[RD+] 4K", title: "Film.2160p.DV.TrueHD 50 GB", url: "https://d/2" } },
    ];
    if (__NO_P2P__) {
      expect(resolveStreamUrl({ infoHash: "abc123", fileIdx: 0 }).url).toBeNull();
      expect(resolveStreamUrl({ url: "magnet:?xt=urn:btih:abc123" }).url).toBeNull();
      expect(resolveStreamUrl({ url: "udp://tracker.example.com:6969" }).url).toBeNull();
      expect(resolveStreamUrl({ url: "bittorrent://foo/bar" }).url).toBeNull();
      expect(resolveStreamUrl({ url: "https://cdn.example.com/movie.mp4" }).url).toBe("https://cdn.example.com/movie.mp4");

      const ranked = rankStreams(items, "best_picture", undefined, { webosCodecSafe: true });
      expect(ranked.length).toBe(2);
      expect(ranked.every((s) => /^https?:\/\//i.test(s.url || "") && !s.isP2P)).toBe(true);
      expect(ranked[1].codecWarningCode).toBe("both");
    } else {
      const offList = rankStreams(items, "best_picture", "http://127.0.0.1:11470", { disableP2P: true, webosCodecSafe: true });
      expect(offList.length).toBe(3); // direct + bad + mag (direct url)
      expect(offList.every((s) => !s.isP2P)).toBe(true);
      expect(offList.find((s) => s.url === "https://d/2")?.codecWarningCode).toBe("both");

      const onList = rankStreams(items, "best_picture", "http://127.0.0.1:11470", { disableP2P: false, webosCodecSafe: true });
      expect(onList.some((s) => s.isP2P)).toBe(true);
    }
  });

  it("checks GitHub releases for the matching flavor IPK asset", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      text: async () =>
        JSON.stringify({
          tag_name: "v9.9.9",
          html_url: "https://github.com/mountaincastle47/Alder-webOS/releases/tag/v9.9.9",
          assets: [
            {
              name: "com.mountaincastle47.alder_9.9.9_all.ipk",
              browser_download_url: "https://example.com/com.mountaincastle47.alder_9.9.9_all.ipk",
            },
            {
              name: "com.mountaincastle47.alderdirect_9.9.9_all.ipk",
              browser_download_url: "https://example.com/com.mountaincastle47.alderdirect_9.9.9_all.ipk",
            },
          ],
        }),
    } as Response);

    const res = await checkForUpdate();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(res.currentVersion).toBe(CURRENT_VERSION);
    expect(res.hasUpdate).toBe(true);
    expect(res.ipkUrl).toBe(
      __NO_P2P__
        ? "https://example.com/com.mountaincastle47.alderdirect_9.9.9_all.ipk"
        : "https://example.com/com.mountaincastle47.alder_9.9.9_all.ipk"
    );
  });

  it("handles LG IR remote key codes (461 Back, 37-40 D-pad, 27 Escape)", () => {
    expect(isBackKey({ keyCode: WEBOS_KEY.BACK, key: "GoBack" } as KeyboardEvent)).toBe(true);
    expect(isBackKey({ keyCode: 27, key: "Escape" } as KeyboardEvent)).toBe(true);
    expect(isBackKey({ keyCode: 13, key: "Enter" } as KeyboardEvent)).toBe(false);
    expect(getDirectionFromEvent({ keyCode: 37, key: "" } as KeyboardEvent)).toBe("left");
    expect(getDirectionFromEvent({ keyCode: 38, key: "" } as KeyboardEvent)).toBe("up");
    expect(getDirectionFromEvent({ keyCode: 39, key: "" } as KeyboardEvent)).toBe("right");
    expect(getDirectionFromEvent({ keyCode: 40, key: "" } as KeyboardEvent)).toBe("down");
  });

  it("enforces 12s silent failover threshold, 3-try picker cap, and zero +85s shortcut", () => {
    expect(FAILOVER_MAX_TRIES).toBe(3);
    expect(FAILOVER_STALL_MS).toBe(12_000);
    for (const val of [...Object.values(TRANSLATIONS.en), ...Object.values(TRANSLATIONS.ko)]) {
      expect(val.includes("+85"), `Forbidden +85 shortcut text found: ${val}`).toBe(false);
    }
  });

  it("sanitizes glued inline timestamps and malformed arrows in SRT/VTT subtitles", () => {
    const glued = "476\n00:38:05,766 --> 00:38:08,401\n묻지도 마십쇼00:39:09,664 --> 00:39:13,133기다려봐\n";
    const fixed = sanitizeSrtOrVtt(glued);
    expect(fixed).toContain("묻지도 마십쇼\n\n00:39:09,664 --> 00:39:13,133\n기다려봐");

    const parsed = parseSrtOrVtt("1\n42:00.1 >>> 42:02.1\nHello world\n");
    expect(parsed).toHaveLength(1);
    expect(parsed[0].text).toBe("Hello world");
    expect(parsed[0].start).toBeCloseTo(2520.1, 1);
  });

  it("fast 2000-cue computeSubtitleOffset and LiveWebOsCueSyncer converge quickly", () => {
    const refCues = [];
    const shiftedCues = [];
    let t = 30;
    for (let i = 0; i < 2000; i++) {
      const gap = i % 7 === 0 ? 5.5 + ((i * 137) % 60) / 10 : 0.3 + ((i * 97) % 17) / 10;
      t += gap;
      const dur = 1.4 + ((i * 193) % 22) / 10;
      refCues.push({ start: t, end: t + dur, text: `R${i}` });
      const ts = t - 32.83;
      if (ts > 0) shiftedCues.push({ start: ts, end: ts + dur, text: `T${i}` });
      t += dur;
    }
    const t0 = performance.now();
    const res = computeSubtitleOffset(shiftedCues, refCues);
    const elapsed = performance.now() - t0;
    expect(res.applied).toBe(true);
    expect(Math.abs(res.offsetSec - 32.83)).toBeLessThanOrEqual(0.2);
    expect(elapsed).toBeLessThan(120);

    const live = new LiveWebOsCueSyncer();
    live.loadExternal(shiftedCues);
    let lockedAt = -1;
    for (let i = 40; i < 50; i++) {
      const hit = live.onEmbeddedCue(refCues[i].start, refCues[i].end);
      if (hit && lockedAt < 0) lockedAt = i - 39;
    }
    expect(lockedAt).toBeGreaterThanOrEqual(2);
    expect(lockedAt).toBeLessThanOrEqual(5);
    expect(Math.abs(live.offsetSec - 32.83)).toBeLessThanOrEqual(0.3);

    const liveSynced = new LiveWebOsCueSyncer();
    liveSynced.loadExternal(refCues);
    for (let i = 40; i < 50; i++) liveSynced.onEmbeddedCue(refCues[i].start, refCues[i].end);
    expect(liveSynced.offsetSec).toBe(0);
  });

  it("recovers positive, negative, and fine offsets in LiveWebOsCueSyncer and handles onSeek & PAL->NTSC", () => {
    const refCues = [];
    let t = 40;
    for (let i = 0; i < 120; i++) {
      const gap = i % 5 === 0 ? 4.2 + ((i * 19) % 13) * 0.35 : 0.4 + ((i * 11) % 9) * 0.22;
      t += gap;
      const dur = 1.6 + ((i * 17) % 15) * 0.14;
      refCues.push({ start: Number(t.toFixed(2)), end: Number((t + dur).toFixed(2)), text: `R${i}` });
      t += dur;
    }

    // Negative shift (-18.45s needed -> external is +18.45s ahead)
    const lateExt = refCues.map((c) => ({ start: c.start + 18.45, end: c.end + 18.45, text: c.text }));
    const sNeg = new LiveWebOsCueSyncer();
    sNeg.loadExternal(lateExt);
    for (let i = 20; i < 32; i++) sNeg.onEmbeddedCue(refCues[i].start, refCues[i].end);
    expect(sNeg.appliedOffset).not.toBeNull();
    expect(Math.abs(sNeg.offsetSec - -18.45)).toBeLessThanOrEqual(0.2);

    // Fine shift (+0.35s)
    const fineExt = refCues.map((c) => ({ start: c.start - 0.35, end: c.end - 0.35, text: c.text }));
    const sFine = new LiveWebOsCueSyncer();
    sFine.loadExternal(fineExt);
    for (let i = 15; i < 27; i++) sFine.onEmbeddedCue(refCues[i].start, refCues[i].end);
    expect(sFine.appliedOffset).not.toBeNull();
    expect(Math.abs(sFine.offsetSec - 0.35)).toBeLessThanOrEqual(0.15);

    // onSeek preserves applied offset while resetting cue buffer
    sFine.onSeek();
    expect(sFine.appliedOffset).not.toBeNull();

    // PAL 25fps -> NTSC 23.976fps drift detection
    const palExt = refCues.map((c) => ({
      start: c.start * (23.976 / 25.0),
      end: c.end * (23.976 / 25.0),
      text: c.text,
    }));
    const sPal = new LiveWebOsCueSyncer();
    sPal.loadExternal(palExt);
    for (let i = 40; i < 54; i++) sPal.onEmbeddedCue(refCues[i].start, refCues[i].end);
    expect(Math.abs(sPal.scale - 25.0 / 23.976)).toBeLessThanOrEqual(0.01);
  });

  it("locks onset-flux Pearson correlation in LiveWebOsAudioVadSyncer", () => {
    const cues = [
      { start: 5.0, end: 7.2, text: "1" },
      { start: 9.0, end: 11.4, text: "2" },
      { start: 13.5, end: 15.8, text: "3" },
      { start: 18.2, end: 20.5, text: "4" },
      { start: 23.0, end: 25.2, text: "5" },
      { start: 27.5, end: 30.0, text: "6" },
      { start: 33.0, end: 35.4, text: "7" },
      { start: 38.0, end: 40.2, text: "8" },
      { start: 42.5, end: 45.0, text: "9" },
      { start: 47.0, end: 49.5, text: "10" },
    ];
    const shift = 4.2; // audio speech happens 4.2s later than external cue
    const vad = new LiveWebOsAudioVadSyncer();
    vad.loadExternal(cues);
    let lockedOffset: number | null = null;
    for (let tick = 0; tick < 600; tick++) {
      const pos = tick * 0.05;
      const inSpeech = cues.some((c) => pos >= c.start + shift && pos <= c.end + shift);
      const db = inSpeech ? -14 : -58;
      const hit = vad.onAudioRms(pos, db);
      if (hit) lockedOffset = hit.offsetSec;
    }
    expect(lockedOffset).not.toBeNull();
    expect(Math.abs((lockedOffset as number) - shift)).toBeLessThanOrEqual(0.25);
  });

  it("parses ASS/SSA dialogue events cleanly", () => {
    const ass = `[Script Info]\nTitle: Test\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.50,0:00:04.25,Default,,0,0,0,,{\\an8}First\\Nline\nDialogue: 0,0:00:06.00,0:00:08.50,Default,,0,0,0,,안녕하세요\n`;
    const cues = parseAss(ass);
    expect(cues).toHaveLength(2);
    expect(cues[0].text).toBe("First\nline");
    expect(cues[0].start).toBeCloseTo(1.5, 2);
    expect(parseSubtitleText(ass)).toHaveLength(2);
  });

  it("computes bit-exact OpenSubtitles 64-bit hash without BigInt", () => {
    const head = new Uint8Array(65536);
    const tail = new Uint8Array(65536);
    head[0] = 0x11;
    tail[65535] = 0x22;
    const h = computeOpenSubHashFromChunks(131072, head, tail);
    expect(h).toMatch(/^[0-9a-f]{16}$/);
    expect(h).toBe("2200000000020011");
  });

  it("prioritizes hash -> Stream -> exact release-group+source in pickBestReferenceSubtitle", () => {
    const subs = [
      { id: "1", url: "https://s/target", lang: "kor", addonName: "OS", label: "Movie.1080p.WEBRip.YTS.srt", matchType: "i" },
      { id: "2", url: "https://s/mismatch", lang: "eng", addonName: "OS", label: "Movie.1080p.BluRay.SPARKS.srt", matchType: "i" },
      { id: "3", url: "https://s/exact", lang: "eng", addonName: "OS", label: "Movie.1080p.WEB-DL.NTb.srt", matchType: "i" },
    ];
    expect(
      pickBestReferenceSubtitle(subs, "https://s/target", { releaseText: "Movie.2160p.WEB-DL.NTb.mkv" })?.url
    ).toBe("https://s/exact");
    expect(
      pickBestReferenceSubtitle(subs, "https://s/target", { releaseText: "Movie.1080p.WEB-DL.UNKNOWN.mkv" })
    ).toBeUndefined();
    expect(
      pickBestReferenceSubtitle(
        [...subs, { id: "4", url: "https://s/hash", lang: "eng", addonName: "OS", matchType: "h" }],
        "https://s/target",
        { releaseText: "Movie.2160p.WEB-DL.NTb.mkv" }
      )?.url
    ).toBe("https://s/hash");
  });
});

describe("Continue Watching Deduplication & Removal", () => {
  it("collapses tmdb + tt aliases for the same movie and backfills missing art", () => {
    const items = [
      {
        id: "tmdb:1368337",
        type: "movie",
        name: "The Odyssey",
        poster: "https://rpdb.example/odyssey.jpg",
        _progress: { timeOffset: 1200, duration: 7200 },
      },
      {
        id: "tt33764258",
        imdb_id: "tt33764258",
        type: "movie",
        name: "The Odyssey",
        background: "https://bg.example/odyssey.jpg",
        _progress: { timeOffset: 600, duration: 7200 },
      },
    ];
    const deduped = dedupeContinueWatching(items);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].id).toBe("tmdb:1368337");
    expect(deduped[0].poster).toBe("https://rpdb.example/odyssey.jpg");
    expect(deduped[0].background).toBe("https://bg.example/odyssey.jpg");
    expect(deduped[0].imdb_id).toBe("tt33764258");
  });

  it("never merges distinct remakes with different IMDb IDs or different media types", () => {
    expect(
      isSameLibraryTitle(
        { id: "tt0087182", type: "movie", name: "Dune", releaseInfo: "1984" },
        { id: "tt1160419", type: "movie", name: "Dune", releaseInfo: "2021" }
      )
    ).toBe(false);
    expect(
      isSameLibraryTitle(
        { id: "tt0070909", type: "movie", name: "Westworld" },
        { id: "tt0475784", type: "series", name: "Westworld" }
      )
    ).toBe(false);
    expect(
      isSameLibraryTitle(
        { id: "tt0475784", type: "series", name: "Westworld" },
        { id: "tmdb:63247", type: "series", name: "Westworld" }
      )
    ).toBe(true);
  });

  it("preserves Unicode letters for Hangul/CJK titles", () => {
    expect(normalizeTitleKey("오징어 게임")).toBe("오징어 게임");
    expect(
      isSameLibraryTitle(
        { id: "tmdb:93405", type: "series", name: "오징어 게임" },
        { id: "tt10919420", type: "series", name: "기생충" }
      )
    ).toBe(false);
    expect(
      isSameLibraryTitle(
        { id: "tmdb:93405", type: "series", name: "오징어 게임" },
        { id: "kitsu:999", type: "series", name: "오징어  게임!" }
      )
    ).toBe(true);
  });

  it("rewinds timeOffset cleanly with clearProgress and resolves canonical alias IDs", () => {
    const rawMap = new Map<string, any>([
      ["tmdb:1368337", { _id: "tmdb:1368337", type: "movie", name: "The Odyssey", removed: false, state: { timeOffset: 900000, duration: 7200000 } }],
      ["tt33764258", { _id: "tt33764258", type: "movie", name: "The Odyssey", removed: true, temp: true, state: { timeOffset: 400000, duration: 7200000, watched: "bf" } }],
    ]);
    expect(resolveLibraryTargetId(rawMap, { id: "tmdb:1368337", type: "movie", name: "The Odyssey" })).toBe("tt33764258");
    const matches = findMatchingRawLibraryItems(rawMap, { id: "tmdb:1368337", type: "movie", name: "The Odyssey" });
    expect(matches).toHaveLength(2);
    const rewound = buildStremioLibraryPutItem(rawMap.get("tt33764258"), {
      id: "tt33764258",
      type: "movie",
      name: "The Odyssey",
      clearProgress: true,
    });
    expect(rewound.state.timeOffset).toBe(0);
    expect(rewound.state.watched).toBe("bf");
    expect(rewound.removed).toBe(true);

    const stable = resolveCanonicalMetaDetail(
      { id: "tt33764258", type: "movie", name: "The Odyssey" },
      { id: "tmdb:1368337", type: "movie", name: "The Odyssey" }
    );
    expect(stable.id).toBe("tt33764258");
  });
});

describe("Universal RPDB Poster Ratings", () => {
  it("rewrites IMDb and TMDB posters to RPDB with clean fallback when enabled", () => {
    const imdb = resolvePosterWithRatings(
      { id: "tt1160419", type: "movie", poster: "https://images.metahub.space/poster/medium/tt1160419/img" },
      { enabled: true }
    );
    expect(imdb.src).toBe(`https://api.ratingposterdb.com/${DEFAULT_RPDB_KEY}/imdb/poster-default/tt1160419.jpg`);
    expect(imdb.fallback).toBe("https://images.metahub.space/poster/medium/tt1160419/img");

    const tmdbSeries = resolvePosterWithRatings(
      { id: "tmdb:63247", type: "series", poster: "https://image.tmdb.org/t/p/w500/abc.jpg" },
      { enabled: true, apiKey: "custom-key" }
    );
    expect(tmdbSeries.src).toBe("https://api.ratingposterdb.com/custom-key/tmdb/poster-default/series-63247.jpg");
    expect(tmdbSeries.fallback).toBe("https://image.tmdb.org/t/p/w500/abc.jpg");
  });

  it("strips existing RPDB poster URLs to clean MetaHub posters when disabled", () => {
    const clean = resolvePosterWithRatings(
      {
        id: "tt33764258",
        type: "movie",
        poster: "https://api.ratingposterdb.com/t0-free-rpdb/imdb/poster-default/tt33764258.jpg",
      },
      { enabled: false }
    );
    expect(clean.src).toBe("https://images.metahub.space/poster/medium/tt33764258/img");
    expect(clean.fallback).toBe("https://api.ratingposterdb.com/t0-free-rpdb/imdb/poster-default/tt33764258.jpg");
  });
});

describe("UI Scale", () => {
  it("exposes Windows-10-style scale steps with 100% default", () => {
    expect(UI_SCALE_OPTIONS).toEqual([75, 85, 100, 125, 150, 175, 200, 225]);
    expect(defaultSettings().uiScale).toBe(100);
  });

  it("normalizes and clamps invalid UI scale values", () => {
    expect(normalizeUiScale(undefined)).toBe(100);
    expect(normalizeUiScale(NaN)).toBe(100);
    expect(normalizeUiScale(40)).toBe(75);
    expect(normalizeUiScale(124.6)).toBe(125);
    expect(normalizeUiScale(300)).toBe(225);
  });

  it("exports clearFocusMemory for deterministic screen transitions", () => {
    expect(typeof clearFocusMemory).toBe("function");
    expect(() => clearFocusMemory()).not.toThrow();
  });
});

describe("No-Base-Subtitle Auto-Sync (Tier 1C Consensus + Tier 2 Audio-VAD)", () => {
  it("picks top clean original-language refs for Slow Horses Korean sub with no hash match", () => {
    const subs = [
      { id: "ko1", url: "https://sub/ko1.srt", lang: "kor", addonName: "OpenSubtitles", releaseName: "Slow.Horses.S04E01" },
      { id: "en-cam", url: "https://sub/en-cam.srt", lang: "eng", addonName: "OpenSubtitles", releaseName: "Slow.Horses.S04E01.CAM" },
      { id: "en-forced", url: "https://sub/en-forced.srt", lang: "eng", addonName: "OpenSubtitles", label: "English Forced" },
      { id: "en1", url: "https://sub/en1.srt", lang: "eng", addonName: "OpenSubtitles", releaseName: "Slow.Horses.S04E01.ATVP.WEB-DL" },
      { id: "en2", url: "https://sub/en2.srt", lang: "eng", addonName: "OpenSubtitles", releaseName: "Slow.Horses.S04E01.WEB-DL" },
      { id: "en3", url: "https://sub/en3.srt", lang: "eng", addonName: "OpenSubtitles", releaseName: "Slow.Horses.S04E01.1080p" },
      { id: "en4", url: "https://sub/en4.srt", lang: "eng", addonName: "OpenSubtitles", releaseName: "Slow.Horses.S04E01.720p" },
    ];
    const cands = pickConsensusReferenceCandidates(subs as any, "https://sub/ko1.srt", "en", {
      releaseText: "Slow.Horses.S04E01.2160p.ATVP.WEB-DL.DDP5.1-FLUX",
      videoId: "tt5875444:4:1",
    });
    expect(cands.length).toBe(3);
    expect(cands.map((c) => c.id)).not.toContain("ko1");
    expect(cands.map((c) => c.id)).not.toContain("en-cam");
    expect(cands.map((c) => c.id)).not.toContain("en-forced");
    expect(cands[0].id).toBe("en1");

    // Disabled when target language matches original language
    expect(
      pickConsensusReferenceCandidates(subs as any, "https://sub/en1.srt", "en", {
        releaseText: "Slow.Horses.S04E01",
      })
    ).toEqual([]);
  });

  it("prefers agreeing pair in resolveConsensusReferenceCues over an outlier track", () => {
    const base = Array.from({ length: 16 }, (_, i) => ({
      start: 10 + i * 5,
      end: 12.2 + i * 5,
      text: `Line ${i}`,
    }));
    const agreeing = base.map((c) => ({ start: c.start + 0.1, end: c.end + 0.1, text: c.text }));
    const outlier = base.map((c) => ({ start: c.start + 12.5, end: c.end + 12.5, text: c.text }));
    const res = resolveConsensusReferenceCues([outlier, base, agreeing]);
    expect(res).not.toBeNull();
    expect(res!.consensus).toBe(true);
    expect(res!.cues[0].start).toBeCloseTo(10, 1);
  });

  it("locks LiveWebOsAudioVadSyncer onto shifted cues using only speech RMS envelope", () => {
    const shift = 4.2;
    const refBursts = [
      { s: 1.0, e: 2.4 },
      { s: 4.0, e: 5.1 },
      { s: 7.0, e: 8.6 },
      { s: 10.5, e: 12.0 },
      { s: 14.0, e: 15.8 },
      { s: 17.5, e: 19.0 },
      { s: 21.0, e: 22.8 },
      { s: 24.5, e: 26.0 },
      { s: 28.0, e: 29.8 },
      { s: 31.5, e: 33.0 },
    ];
    // External target cues are shifted by -shift (so offset needed is +shift)
    const extCues = refBursts.map((b, i) => ({
      start: b.s + 10 - shift,
      end: b.e + 10 - shift,
      text: `한국어 ${i}`,
    }));
    const vad = new LiveWebOsAudioVadSyncer();
    vad.loadExternal(extCues);
    let lockedOffset: number | null = null;
    for (let step = 0; step < 560; step++) {
      const t = step * 0.05;
      const inSpeech = refBursts.some((b) => t >= b.s + 10 && t <= b.e + 10);
      const db = inSpeech ? -14 : -58;
      const hit = vad.onAudioRms(t, db);
      if (hit) {
        lockedOffset = hit.offsetSec;
        if (vad.locked) break;
      }
    }
    expect(lockedOffset).not.toBeNull();
    expect(Math.abs(lockedOffset! - shift)).toBeLessThanOrEqual(0.35);
  });
});
