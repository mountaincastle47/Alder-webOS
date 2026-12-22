import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { LanguageDropdown } from "../components/LanguageDropdown";
import { isWebOS } from "../services/http";
import { verifyMdblistApiKey, verifyTmdbApiKey } from "../services/metadata";
import { deleteProfile } from "../services/profiles";
import { checkForUpdate, CURRENT_VERSION, type UpdateCheckResult } from "../services/updater";
import type {
  AutoSkipMode,
  Profile,
  ProfileSettings,
  RatingsDisplay,
  StreamPreference,
  StreamSortOrder,
} from "../services/types";

interface Props {
  profile: Profile;
  onUpdateSettings: (patch: Partial<ProfileSettings>) => void;
  onUpdateProfile: (next: Profile) => void;
  onProfileDeleted: () => void;
}

export const SettingsPage: React.FC<Props> = ({
  profile,
  onUpdateSettings,
  onUpdateProfile,
  onProfileDeleted,
}) => {
  const [tab, setTab] = useState<"playback" | "appearance" | "system">("playback");

  const [tmdbDraft, setTmdbDraft] = useState(profile.settings.tmdbApiKey);
  const [mdblistDraft, setMdblistDraft] = useState(profile.settings.mdblistApiKey);
  const [tmdbMsg, setTmdbMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [mdblistMsg, setMdblistMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [verifyingTmdb, setVerifyingTmdb] = useState(false);
  const [verifyingMdblist, setVerifyingMdblist] = useState(false);

  const [nameDraft, setNameDraft] = useState(profile.name);
  const [nameSaved, setNameSaved] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);

  useEffect(() => {
    setTmdbDraft(profile.settings.tmdbApiKey);
    setMdblistDraft(profile.settings.mdblistApiKey);
    setNameDraft(profile.name);
  }, [profile.id, profile.name, profile.settings.tmdbApiKey, profile.settings.mdblistApiKey]);

  const s = profile.settings;
  const lunaActive = isWebOS();

  return (
    <div className="page-pad">
      <h1 className="page-heading">Settings</h1>

      <div className="settings-tabs">
        <button className={`tab-btn ${tab === "playback" ? "active" : ""}`} onClick={() => setTab("playback")}>
          Playback &amp; Subtitles
        </button>
        <button className={`tab-btn ${tab === "appearance" ? "active" : ""}`} onClick={() => setTab("appearance")}>
          Appearance &amp; Metadata
        </button>
        <button className={`tab-btn ${tab === "system" ? "active" : ""}`} onClick={() => setTab("system")}>
          Profile &amp; webOS
        </button>
      </div>

      {tab === "playback" && (
        <div className="settings-section">
          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>webOS Codec-Safe Stream Ranking</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Prioritizes H.264/HEVC + AAC/AC-3/E-AC-3 + HDR10 streams and avoids DTS/TrueHD/DV-only files on LG CineBeam Q
              </div>
            </div>
            <input
              type="checkbox"
              checked={s.webosCodecSafe !== false}
              onChange={(e) => onUpdateSettings({ webosCodecSafe: e.target.checked })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Stream Preference</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Alder ranks sources using plain words (no release jargon needed)
              </div>
            </div>
            <select
              className="select-field"
              value={s.streamPreference}
              onChange={(e) => onUpdateSettings({ streamPreference: e.target.value as StreamPreference })}
            >
              <option value="best_picture">Best picture (4K HDR10)</option>
              <option value="balanced">Balanced (1080p / 4K)</option>
              <option value="fast_start">Fast start (720p / 1080p)</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Stream Picking Order</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Prioritizes accurate title/episode, cached Debrid, and compatible codecs first
              </div>
            </div>
            <select
              className="select-field"
              value={s.streamSortOrder ?? "quality_size"}
              onChange={(e) => onUpdateSettings({ streamSortOrder: e.target.value as StreamSortOrder })}
            >
              <option value="quality_size">Cached → Highest Quality → Largest Size</option>
              <option value="size_quality">Cached → Largest Size → Highest Quality</option>
              <option value="quality_smallest">Cached → Highest Quality → Smallest Size</option>
              <option value="addon_order">Cached → Add-on Order</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Press Play, It Plays (Auto-Play &amp; Failover)</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Starts the best match immediately and switches streams automatically if playback fails
              </div>
            </div>
            <input
              type="checkbox"
              checked={s.autoPlayBest}
              onChange={(e) => onUpdateSettings({ autoPlayBest: e.target.checked })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Auto-Switch Stream on Heavy Buffering</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Automatically switches to the next stream after 3 stalls within 45 seconds
              </div>
            </div>
            <input
              type="checkbox"
              checked={s.autoSwitchOnBuffer !== false}
              onChange={(e) => onUpdateSettings({ autoSwitchOnBuffer: e.target.checked })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Disable P2P / Torrent Streaming</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Recommended on webOS: only show direct HTTP / Debrid streams (no local torrent engine on projector)
              </div>
            </div>
            <input
              type="checkbox"
              checked={s.disableP2P !== false}
              onChange={(e) => onUpdateSettings({ disableP2P: e.target.checked })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Preferred Audio Languages</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Select one or more audio languages in priority order
              </div>
            </div>
            <LanguageDropdown
              value={s.audioLangs}
              onChange={(csv) => onUpdateSettings({ audioLangs: csv })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Audio Dubbing Preference</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Choose original audio or your preferred dubbed language when multiple tracks exist
              </div>
            </div>
            <select
              className="select-field"
              value={s.audioDubPreference ?? "original"}
              onChange={(e) =>
                onUpdateSettings({ audioDubPreference: e.target.value as "original" | "dub" | "none" })
              }
            >
              <option value="original">Original audio first (automatic)</option>
              <option value="dub">Preferred / dubbed language first</option>
              <option value="none">No preference (file default)</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Preferred Subtitle Languages</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Priority order (#1 loaded first). Player subtitle list filters to your selected languages.
              </div>
            </div>
            <LanguageDropdown
              value={s.subLangs}
              onChange={(csv) => onUpdateSettings({ subLangs: csv })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Subtitle Auto-Sync (Reference Match)</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Automatically aligns external subtitles against a hash-matched reference subtitle
              </div>
            </div>
            <input
              type="checkbox"
              checked={s.autoSyncSubs !== false}
              onChange={(e) => onUpdateSettings({ autoSyncSubs: e.target.checked })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Rejected Subtitle Keywords</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Skip unwanted subtitle tracks matching these comma-separated words
              </div>
            </div>
            <input
              className="input-field"
              value={s.rejectSubWords}
              onChange={(e) => onUpdateSettings({ rejectSubWords: e.target.value })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Subtitle Vertical Position</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                0% = Top of screen, 100% = Bottom edge
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap" }}>
              {[
                { label: "Top", val: 12 },
                { label: "Upper", val: 25 },
                { label: "Raised", val: 80 },
                { label: "Default", val: 90 },
                { label: "Bottom", val: 96 },
              ].map((p) => (
                <button
                  key={p.label}
                  className={`tab-btn ${(s.subPos ?? 90) === p.val ? "active" : ""}`}
                  style={{ padding: "6px 12px", fontSize: 13, marginRight: 6 }}
                  onClick={() => onUpdateSettings({ subPos: p.val })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Subtitle Color</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Choose a high-contrast color for projection viewing
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              {[
                { label: "White", val: "#FFFFFF" },
                { label: "Yellow", val: "#FDE047" },
                { label: "Cyan", val: "#67E8F9" },
                { label: "Green", val: "#86EFAC" },
              ].map((c) => (
                <button
                  key={c.label}
                  className={`tab-btn ${(s.subColor || "#FFFFFF").toUpperCase() === c.val ? "active" : ""}`}
                  style={{ padding: "6px 12px", fontSize: 13, marginRight: 6 }}
                  onClick={() => onUpdateSettings({ subColor: c.val })}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Subtitle Size</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Adjust subtitle text scale for comfortable projection viewing
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              {[0.8, 1.0, 1.25, 1.5].map((scale) => (
                <button
                  key={scale}
                  className={`tab-btn ${(s.subScale ?? 1.0) === scale ? "active" : ""}`}
                  style={{ padding: "6px 12px", fontSize: 13, marginRight: 6 }}
                  onClick={() => onUpdateSettings({ subScale: scale })}
                >
                  {scale}x
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Auto-Skip Intros When Binge-Watching</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Netflix-style: automatically skip intros when advancing to the next episode
              </div>
            </div>
            <input
              type="checkbox"
              checked={s.autoSkipBinge !== false}
              onChange={(e) => onUpdateSettings({ autoSkipBinge: e.target.checked })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Always Auto-Skip Intros</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Automatically skip intros even on the first episode you start
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(s.autoSkipIntro)}
              onChange={(e) => onUpdateSettings({ autoSkipIntro: e.target.checked })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Auto-Skip Intro Source</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Verified IntroDB markers only, or include automatic intro detection
              </div>
            </div>
            <select
              className="select-field"
              value={s.autoSkipMode ?? "verified_only"}
              onChange={(e) => onUpdateSettings({ autoSkipMode: e.target.value as AutoSkipMode })}
            >
              <option value="verified_only">Verified Only (IntroDB)</option>
              <option value="verified_and_auto">Verified + Automatic</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Auto-Skip Outros When Binge-Watching</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Jump to the next episode automatically when end credits start during a binge
              </div>
            </div>
            <input
              type="checkbox"
              checked={s.autoSkipOutroBinge !== false}
              onChange={(e) => onUpdateSettings({ autoSkipOutroBinge: e.target.checked })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Always Auto-Skip Outros</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Automatically advance to the next episode on credits even on the first episode
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(s.autoSkipOutro)}
              onChange={(e) => onUpdateSettings({ autoSkipOutro: e.target.checked })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Auto-Skip Outro Source</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Verified IntroDB credits only, or include automatic end-credits detection
              </div>
            </div>
            <select
              className="select-field"
              value={s.autoSkipOutroMode ?? "verified_only"}
              onChange={(e) => onUpdateSettings({ autoSkipOutroMode: e.target.value as AutoSkipMode })}
            >
              <option value="verified_only">Verified Only (IntroDB)</option>
              <option value="verified_and_auto">Verified + Automatic</option>
            </select>
          </div>
        </div>
      )}

      {tab === "appearance" && (
        <div className="settings-section">
          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>OLED Pure Black Mode</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Deep true-black backgrounds for maximum contrast in dark rooms
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(s.oledMode)}
              onChange={(e) => onUpdateSettings({ oledMode: e.target.checked })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Hero Banner Source</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Choose what appears in the featured banner on Home (or disable it)
              </div>
            </div>
            <select
              className="select-field"
              value={s.heroSource}
              onChange={(e) =>
                onUpdateSettings({
                  heroSource: e.target.value as "cinemeta" | "anime_schedule" | "mdblist" | "off",
                })
              }
            >
              <option value="cinemeta">Popular (Cinemeta)</option>
              <option value="anime_schedule">Anime Schedule (Airing Today)</option>
              <option value="off">Disabled (Hide Hero Banner)</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Ratings Display</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Choose which rating badges appear on posters and details
              </div>
            </div>
            <select
              className="select-field"
              value={s.ratingsDisplay}
              onChange={(e) => onUpdateSettings({ ratingsDisplay: e.target.value as RatingsDisplay })}
            >
              <option value="off">Off (Hide all ratings)</option>
              <option value="imdb">IMDb only</option>
              <option value="both">IMDb + Letterboxd</option>
              <option value="all">All ratings (IMDb / Trakt / RT / MAL)</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>TMDB API Key (Optional)</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Enriches posters, localized titles, cast photos, and metadata
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              <input
                className="input-field"
                type="password"
                placeholder="Paste TMDB API key..."
                value={tmdbDraft}
                onChange={(e) => setTmdbDraft(e.target.value)}
                style={{ marginRight: 8 }}
              />
              <button
                className="btn-secondary"
                disabled={verifyingTmdb}
                onClick={async () => {
                  const key = tmdbDraft.trim();
                  if (!key) {
                    onUpdateSettings({ tmdbApiKey: "" });
                    setTmdbMsg({ ok: true, text: "Cleared" });
                    return;
                  }
                  setVerifyingTmdb(true);
                  const res = await verifyTmdbApiKey(key);
                  setVerifyingTmdb(false);
                  if (res.ok) {
                    onUpdateSettings({ tmdbApiKey: key });
                    setTmdbMsg({ ok: true, text: "Verified & saved" });
                  } else {
                    setTmdbMsg({ ok: false, text: res.error || "Invalid key" });
                  }
                }}
              >
                {verifyingTmdb ? "Checking..." : "Verify"}
              </button>
            </div>
          </div>
          {tmdbMsg && (
            <div style={{ fontSize: 12, color: tmdbMsg.ok ? "#4ade80" : "#f87171", marginBottom: 10 }}>
              TMDB: {tmdbMsg.text}
            </div>
          )}

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>MDBList API Key (Optional)</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Adds Letterboxd, Trakt, Rotten Tomatoes, and Metacritic ratings
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              <input
                className="input-field"
                type="password"
                placeholder="Paste MDBList API key..."
                value={mdblistDraft}
                onChange={(e) => setMdblistDraft(e.target.value)}
                style={{ marginRight: 8 }}
              />
              <button
                className="btn-secondary"
                disabled={verifyingMdblist}
                onClick={async () => {
                  const key = mdblistDraft.trim();
                  if (!key) {
                    onUpdateSettings({ mdblistApiKey: "" });
                    setMdblistMsg({ ok: true, text: "Cleared" });
                    return;
                  }
                  setVerifyingMdblist(true);
                  const res = await verifyMdblistApiKey(key);
                  setVerifyingMdblist(false);
                  if (res.ok) {
                    onUpdateSettings({ mdblistApiKey: key });
                    setMdblistMsg({ ok: true, text: "Verified & saved" });
                  } else {
                    setMdblistMsg({ ok: false, text: res.error || "Invalid key" });
                  }
                }}
              >
                {verifyingMdblist ? "Checking..." : "Verify"}
              </button>
            </div>
          </div>
          {mdblistMsg && (
            <div style={{ fontSize: 12, color: mdblistMsg.ok ? "#4ade80" : "#f87171", marginBottom: 10 }}>
              MDBList: {mdblistMsg.text}
            </div>
          )}
        </div>
      )}

      {tab === "system" && (
        <div className="settings-section">
          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Profile Name</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Rename the currently active profile
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              <input
                className="input-field"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                style={{ marginRight: 8 }}
              />
              <button
                className="btn-secondary"
                onClick={() => {
                  const trimmed = nameDraft.trim();
                  if (!trimmed) return;
                  onUpdateProfile({ ...profile, name: trimmed });
                  setNameSaved(true);
                  window.setTimeout(() => setNameSaved(false), 2000);
                }}
              >
                {nameSaved ? "Saved" : "Save"}
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>External Streaming Server URL (Optional)</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Only needed if P2P is enabled and you run Stremio Server on another device on your LAN
              </div>
            </div>
            <input
              className="input-field"
              value={s.streamingServerUrl}
              onChange={(e) => onUpdateSettings({ streamingServerUrl: e.target.value })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Platform Status</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Alder for webOS v{CURRENT_VERSION} · Target: LG CineBeam Q (HU710PB-GL, webOS 6.0 / Chromium 79)
              </div>
              {updateMsg && (
                <div style={{ fontSize: 12, color: updateInfo?.hasUpdate ? "#fbbf24" : "#4ade80", marginTop: 4 }}>
                  {updateMsg}
                </div>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              <button
                className="btn-secondary"
                disabled={checkingUpdate}
                style={{ marginRight: 10 }}
                onClick={async () => {
                  setCheckingUpdate(true);
                  setUpdateMsg(null);
                  try {
                    const res = await checkForUpdate();
                    setUpdateInfo(res);
                    setUpdateMsg(
                      res.hasUpdate
                        ? `Update available: v${res.latestVersion} on GitHub Releases`
                        : `You're up to date (v${CURRENT_VERSION})`
                    );
                  } catch {
                    setUpdateMsg("Could not reach GitHub right now");
                  } finally {
                    setCheckingUpdate(false);
                  }
                }}
              >
                {checkingUpdate ? "Checking..." : "Check for Updates"}
              </button>
              <span className="pill-badge" style={{ color: lunaActive ? "#4ade80" : "#fbbf24" }}>
                {lunaActive ? "Luna Proxy Active" : "Browser Mode"}
              </span>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>Developer Mode Reminder</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Remember to extend the LG Developer Mode session before it hits 0 hours so sideloaded apps stay installed.
              </div>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600, color: "#f87171" }}>Delete This Profile</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                Removes local profile settings and history from this device
              </div>
            </div>
            <button
              className="btn-secondary"
              style={{ color: "#f87171", borderColor: "rgba(248,113,113,0.4)" }}
              onClick={() => {
                deleteProfile(profile.id);
                onProfileDeleted();
              }}
            >
              <Trash2 size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
              Delete Profile
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
