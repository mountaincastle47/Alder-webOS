> [!IMPORTANT]
> **This repository has been archived and superseded by [Vesper (`mountaincastle47/Vesper`)](https://github.com/mountaincastle47/Vesper).**
>
> All five platforms (Windows, LG webOS Standard & Direct Zero-P2P, Android TV, and Android Mobile) are now unified in a single monorepo with shared core logic and unified releases.
> Download the latest installers, IPKs, and APKs at **[Vesper Releases](https://github.com/mountaincastle47/Vesper/releases/latest)**.

# Alder for LG webOS

A calm, remote-friendly **Stremio client for LG webOS TVs and CineBeam projectors**, built to match the Alder experience on Windows, Android Mobile, and Android TV.

Targeted and tuned for **LG CineBeam Q (`HU710PB-GL`, software `03.00.30` / webOS 6.0 / Chromium 79)** and compatible with LG webOS 5 through webOS 24.

> ☕ Enjoying Alder? [Support the project on Buy Me a Coffee](https://buymeacoffee.com/fdjs3tizpw)

---

## Two Editions (Single Repo)

Both editions are built from this single repository and can be installed **side-by-side** on the same LG TV / projector:

| Edition | IPK Artifact | App / Service ID | Behavior |
|---|---|---|---|
| **Alder (Standard)** | `com.mountaincastle47.alder_<version>_all.ipk` | `com.mountaincastle47.alder` | Includes P2P toggle (off by default) & optional external streaming server URL |
| **Alder Direct (`--no-p2p`)** | `com.mountaincastle47.alderdirect_<version>_all.ipk` | `com.mountaincastle47.alderdirect` | **Zero-P2P build** — all P2P/torrent/streaming-server code is stripped at build time and audited in CI. Unconditionally rejects `infoHash`, `magnet:`, `udp://`, `bittorrent://`, and non-HTTP(S) URLs. |

*(Previously maintained separately as `mountaincastle47/Alder-webOS-NoP2P`, now consolidated here.)*

---

## Features

- **Complete Korean (`한국어`) & English UI:** Instant `한국어 / English` switcher on both the Profile Picker and Settings. 100% localized screens, menus, genres, language names, codec warnings, toasts, and player overlay — plus auto-defaulting `#1 한국어` subtitles when creating a profile in Korean mode.
- **Tactile P2P Streaming Toggle Button:** Clearly shows **`P2P OFF · Direct Only`** / **`P2P 꺼짐 · 직접 스트림만`** when off and **`P2P ON · Torrent Enabled`** / **`P2P 켜짐 · 토렌트 허용`** when on, right inside both **Settings** and the **Sources** modal.
- **Full Stremio Account & Multi-Profile Support:** Sign in with password, QR link code, or authKey. Up to 5 profiles with PIN lock (includes pure-JS SHA-256 fallback for `file://` origins in Chromium 79), profile renaming, and addon sharing.
- **CORS-Free Bundled Luna Service:** Ships with `com.mountaincastle47.alder.service` (strict Node.js v10/v12 CommonJS) invoked directly via native `PalmServiceBridge` / `WebOSServiceBridge` (no `webOSTV.js` required) to fetch Stremio addons, metadata, and subtitles without browser CORS restrictions, with automatic redirect handling and gzip/deflate decompression.
- **webOS / CineBeam Q Codec-Safe Stream Ranking:** Prioritizes cached Debrid HTTPS streams with **H.264/HEVC + AAC/AC-3/E-AC-3 + HDR10**, and penalizes **DTS / DTS-HD MA / TrueHD / Dolby Vision-only** files that fail or play silently on the HU710PB hardware decoder. P2P/torrent streams are disabled by default on webOS.
- **Smart Subtitles & Priority Ordering:**
  - Preferred multi-language `#1 / #2 / #3` priority selector with automatic OpenSubtitles v3 supplement (`opensubtitles-v3.strem.io`).
  - Player subtitle list filters to your preferred languages (with a search box to browse all available languages).
  - Remembers your chosen subtitle language per title across app restarts and next episodes.
  - Custom HTML subtitle overlay supporting `.srt`, `.vtt`, and `.smi` (SAMI) with UTF-8 & Korean `EUC-KR` / `Windows-949` decoding, adjustable position, size, color (`White`/`Yellow`/`Cyan`/`Green`), delay reset (`0s`), and **individual subtitle file browsing**.
  - Fast pure-JS subtitle-to-subtitle **Auto-Sync** against hash-matched reference subtitles with 0ms `localStorage` resume cache.
- **Smart Audio Track Selection & Playback Controls:** Auto-selects original language or preferred dub on multi-track streams, remembers manual audio track choices per title, and supports playback speed (`0.75x`–`2.0x`).
- **In-App Update Checker:** Non-blocking GitHub Releases check + manual **Check for Updates** button in Settings → Profile & webOS.
- **Binge & TV Ergonomics:**
  - IntroDB intro/outro skip markers with configurable binge auto-skip and always auto-skip.
  - Cross-season **Next Episode** auto-advance, mark-as-watched, and buffering failover with manual **Switch Stream**.
  - Spatial D-pad navigation for standard LG remotes + full Magic Remote pointer support + LG media/Back keys.
  - **OLED Pure Black mode**, toggleable Hero Banner, and customizable Ratings display.

---

## Known webOS Platform Limitations

- **No local P2P/torrent engine** on the projector itself (use Debrid / direct HTTPS streams, or point Settings → External Streaming Server URL at a Stremio server on your LAN).
- **Audio-VAD Auto-Sync** is unavailable because webOS HTML5 `<video>` does not expose raw PCM audio. Reference-subtitle cross-correlation auto-sync works natively in JS.
- **Embedded PGS/VOBSUB bitmap subtitles** cannot be rendered by HTML5 `<video>` (external addon subtitles work great).
- **LG Developer Mode Expiry:** Sideloaded apps stay installed while Developer Mode is active (typically up to **1,000 hours / ~41 days**). Extend the session inside the **Developer Mode** app before it reaches 0 hours, or use an automated renewal script on a PC/NAS/router.

---

## Sideloading on LG CineBeam / webOS TV

1. Download **`com.mountaincastle47.alder_<version>_all.ipk`** from the [Releases](https://github.com/mountaincastle47/Alder-webOS/releases/latest) page.
2. Create a free account at [developer.lge.com](https://developer.lge.com/).
3. On your LG CineBeam/TV, install **Developer Mode** from the LG Content Store, sign in, and turn **Dev Mode Status** and **Key Server** **ON**. Note the **IP Address** and **Passphrase**.
4. **Option A — GUI (recommended):** Install [webOS Dev Manager](https://github.com/webosbrew/dev-manager-desktop/releases), add your projector, and install the `.ipk`.
5. **Option B — CLI:**
   ```bash
   npm install -g @webos-tools/cli
   ares-setup-device -a cinebeam -i "<TV_IP_ADDRESS>" -p 9922 -u prisoner
   ares-get-key -d cinebeam
   ares-install -d cinebeam com.mountaincastle47.alder_<version>_all.ipk
   ```

---

## Build from Source

```bash
npm install
npm test                  # Runs unit tests for BOTH standard and --no-p2p flavors
npm run package:ipk       # Builds Standard (.ipk) -> release/com.mountaincastle47.alder_<version>_all.ipk
npm run package:ipk:nop2p # Builds Zero-P2P (.ipk) -> release/com.mountaincastle47.alderdirect_<version>_all.ipk
npm run package:ipk:all   # Builds & audits BOTH .ipk artifacts
npm run test:ipk          # Unpacks & virtually runs Standard .ipk with PalmServiceBridge + test MP4
npm run test:ipk:nop2p    # Unpacks & virtually runs Zero-P2P .ipk + audits extracted bundle
```

The packaged `.ipk` files are output to `release/`.

---

## Sibling Alder Projects

- [Alder for Windows](https://github.com/mountaincastle47/alder-windows)
- [Alder Mobile (Android)](https://github.com/mountaincastle47/Alder-Mobile)
- [Alder TV (Android TV)](https://github.com/mountaincastle47/Alder)

## Credits

Built with inspiration and features from:
- [aradhyas8/Alder](https://github.com/aradhyas8/Alder)
- [Zaarrg/stremio-community-v5](https://github.com/Zaarrg/stremio-community-v5)
- [allecsc/Stremio-Kai](https://github.com/allecsc/Stremio-Kai)
- [mountaincastle47/Stremio-Kai-RTX-VSR](https://github.com/mountaincastle47/Stremio-Kai-RTX-VSR)
