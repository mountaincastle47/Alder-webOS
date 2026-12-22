import { describe, expect, it } from "vitest";
import { sha256HexFallback } from "./profiles";
import { evaluateWebosCodecSafety, rankStreams } from "./streamsResolver";
import {
  filterLanguageGroupsToPreferred,
  groupSubtitlesByLanguage,
  pickAutoSubtitleGroup,
} from "./stremio";
import {
  computeSubtitleOffset,
  decodeSubtitleBytes,
  findActiveCues,
  parseSmi,
  parseSrtOrVtt,
  parseSubtitleText,
} from "./subtitleSync";

describe("webOS CineBeam Q codec-safe stream ranking", () => {
  it("penalizes DTS/TrueHD/DV-only and prefers DD+/HDR10 cached Debrid", () => {
    const dtsCheck = evaluateWebosCodecSafety("DTS-HD MA", "HDR10", "HEVC");
    expect(dtsCheck.tier).toBe(0);
    expect(dtsCheck.warning).toContain("DTS-HD MA");

    const dvOnly = evaluateWebosCodecSafety("DD+", "Dolby Vision", "HEVC");
    expect(dvOnly.tier).toBe(1);
    expect(dvOnly.warning).toContain("Dolby Vision");

    const safe = evaluateWebosCodecSafety("DD+", "HDR10", "HEVC");
    expect(safe.tier).toBe(2);
    expect(safe.warning).toBeUndefined();

    const ranked = rankStreams(
      [
        {
          addonName: "Torrentio",
          stream: {
            name: "[RD+] 4K",
            title: "Dune.2021.2160p.UHD.BluRay.REMUX.TrueHD.Atmos.7.1.DV.HEVC 65 GB",
            url: "https://debrid.example/dts",
          },
        },
        {
          addonName: "Torrentio",
          stream: {
            name: "[RD+] 4K",
            title: "Dune.2021.2160p.WEB-DL.DDP5.1.HDR10.H.265 22 GB",
            url: "https://debrid.example/safe",
          },
        },
        {
          addonName: "Torrentio",
          stream: {
            name: "1080p P2P",
            title: "Dune.2021.1080p.WEB-DL.AAC 4 GB",
            infoHash: "deadbeef1234567890",
            fileIdx: 0,
          },
        },
      ],
      "best_picture",
      "http://127.0.0.1:11470",
      { disableP2P: true, webosCodecSafe: true, titleName: "Dune" }
    );

    expect(ranked.length).toBe(2);
    expect(ranked[0].url).toBe("https://debrid.example/safe");
    expect(ranked[0].isBestMatch).toBe(true);
    expect(ranked[1].codecWarning).toBeTruthy();
  });
});

describe("Subtitle parsing & encoding fallback", () => {
  it("parses SRT and VTT timestamps and finds active cues", () => {
    const srt = `1
00:00:02,000 --> 00:00:05,500
Hello world!

2
00:01:10,200 --> 00:01:13,000
<i>Second line</i>
`;
    const cues = parseSrtOrVtt(srt);
    expect(cues.length).toBe(2);
    expect(cues[0].start).toBe(2);
    expect(cues[1].text).toBe("Second line");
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
    expect(cues[1].start).toBe(5);
    expect(parseSmi(smi).length).toBe(2);
  });

  it("decodes UTF-8 BOM cleanly", () => {
    const raw = new Uint8Array([0xef, 0xbb, 0xbf, 0x48, 0x69]);
    expect(decodeSubtitleBytes(raw)).toBe("Hi");
  });
});

describe("Subtitle-to-subtitle auto-sync cross-correlation", () => {
  it("recovers positive and negative offsets accurately", () => {
    const baseTimes = [
      5, 11.2, 18.4, 24.9, 31.0, 38.7, 45.1, 52.3, 60.8, 68.2,
      74.5, 83.0, 91.6, 99.4, 107.1, 115.8, 123.3, 130.5, 141.2, 149.7,
    ];
    const ref = baseTimes.map((t, i) => ({ start: t, end: t + 2.0, text: `R${i}` }));
    const shiftedPos = baseTimes.map((t, i) => ({ start: t + 12.5, end: t + 14.5, text: `T${i}` }));
    const shiftedNeg = baseTimes.map((t, i) => ({ start: t - 4.0 + 10, end: t - 2.0 + 10, text: `N${i}` }));

    const r1 = computeSubtitleOffset(shiftedPos, ref);
    expect(r1.applied).toBe(true);
    expect(Math.abs(r1.offsetSec - -12.5)).toBeLessThanOrEqual(0.15);

    const r2 = computeSubtitleOffset(shiftedNeg, ref);
    expect(r2.applied).toBe(true);
    expect(Math.abs(r2.offsetSec - -6.0)).toBeLessThanOrEqual(0.15);
  });
});

describe("Preferred subtitle language filtering and priority auto-load", () => {
  const sampleSubs = [
    { id: "1", url: "https://a/en", lang: "eng", addonName: "OS" },
    { id: "2", url: "https://a/ko", lang: "kor", addonName: "OS" },
    { id: "3", url: "https://a/fr", lang: "fra", addonName: "OS" },
    { id: "4", url: "https://a/de", lang: "deu", addonName: "OS" },
  ];

  it("filters displayed groups to preferred languages and picks by priority order", () => {
    const groups = groupSubtitlesByLanguage(sampleSubs, "ko,fr,en");
    const filtered = filterLanguageGroupsToPreferred(groups, "ko,fr");
    expect(filtered.map((g) => g.code)).toEqual(["ko", "fr"]);

    const auto = pickAutoSubtitleGroup({
      langGroups: groups,
      preferredLangs: "fr,ko,en",
    });
    expect(auto?.code).toBe("fr");

    const off = pickAutoSubtitleGroup({
      langGroups: groups,
      preferredLangs: "fr,ko,en",
      rememberedSubLang: "off",
    });
    expect(off).toBeNull();
  });
});

describe("Pure-JS SHA-256 fallback (Chromium 79 file://)", () => {
  it("matches standard SHA-256 digest for 'abc'", () => {
    expect(sha256HexFallback("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });
});
