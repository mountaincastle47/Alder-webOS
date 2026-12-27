import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { LanguageDropdown } from "../components/LanguageDropdown";
import { MetadataLanguageDropdown } from "../components/MetadataLanguageDropdown";
import { TvSelect } from "../components/TvSelect";
import { isWebOS } from "../services/http";
import { useI18n } from "../services/i18n";
import { verifyMdblistApiKey, verifyRpdbApiKey, verifyTmdbApiKey } from "../services/metadata";
import { deleteProfile, normalizeUiScale, UI_SCALE_OPTIONS } from "../services/profiles";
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

/**
 * Defined at module scope so toggling never unmounts the button or drops TV D-pad focus!
 */
const TvSwitch: React.FC<{ checked: boolean; lang: "ko" | "en"; onToggle: () => void }> = ({
  checked,
  lang,
  onToggle,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    className={`tv-switch ${checked ? "on" : "off"}`}
    onClick={onToggle}
  >
    <span className="sw-dot" />
    {checked ? (lang === "ko" ? "켜짐" : "ON") : lang === "ko" ? "꺼짐" : "OFF"}
  </button>
);

export const SettingsPage: React.FC<Props> = ({
  profile,
  onUpdateSettings,
  onUpdateProfile,
  onProfileDeleted,
}) => {
  const { lang, setLang, t } = useI18n();
  const [tab, setTab] = useState<"playback" | "appearance" | "system">("playback");

  const [tmdbDraft, setTmdbDraft] = useState(profile.settings.tmdbApiKey);
  const [mdblistDraft, setMdblistDraft] = useState(profile.settings.mdblistApiKey);
  const [rpdbDraft, setRpdbDraft] = useState(profile.settings.rpdbApiKey || "");
  const [tmdbMsg, setTmdbMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [mdblistMsg, setMdblistMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [rpdbMsg, setRpdbMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [verifyingTmdb, setVerifyingTmdb] = useState(false);
  const [verifyingMdblist, setVerifyingMdblist] = useState(false);
  const [verifyingRpdb, setVerifyingRpdb] = useState(false);

  const [nameDraft, setNameDraft] = useState(profile.name);
  const [nameSaved, setNameSaved] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);

  useEffect(() => {
    setTmdbDraft(profile.settings.tmdbApiKey);
    setMdblistDraft(profile.settings.mdblistApiKey);
    setRpdbDraft(profile.settings.rpdbApiKey || "");
    setNameDraft(profile.name);
  }, [profile.id, profile.name, profile.settings.tmdbApiKey, profile.settings.mdblistApiKey, profile.settings.rpdbApiKey]);

  const s = profile.settings;
  const lunaActive = isWebOS();
  const p2pOff = !__NO_P2P__ && s.disableP2P !== false;

  const handleAppLangChange = (next: "ko" | "en") => {
    setLang(next);
    const patch: Partial<ProfileSettings> = { appLanguage: next };
    if (next === "ko" && s.metadataLanguage === "en-US") {
      patch.metadataLanguage = "ko-KR";
    } else if (next === "en" && s.metadataLanguage === "ko-KR") {
      patch.metadataLanguage = "en-US";
    }
    onUpdateSettings(patch);
  };

  return (
    <div className="page-pad">
      <h1 className="page-heading">{t("settings.title")}</h1>

      <div className="settings-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "playback"}
          data-tab="playback"
          data-autofocus={tab === "playback" ? "true" : undefined}
          className={`tab-btn ${tab === "playback" ? "active" : ""}`}
          onClick={() => setTab("playback")}
          onFocus={() => setTab("playback")}
        >
          {t("settings.tab_playback")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "appearance"}
          data-tab="appearance"
          data-autofocus={tab === "appearance" ? "true" : undefined}
          className={`tab-btn ${tab === "appearance" ? "active" : ""}`}
          onClick={() => setTab("appearance")}
          onFocus={() => setTab("appearance")}
        >
          {t("settings.tab_appearance")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "system"}
          data-tab="system"
          data-autofocus={tab === "system" ? "true" : undefined}
          className={`tab-btn ${tab === "system" ? "active" : ""}`}
          onClick={() => setTab("system")}
          onFocus={() => setTab("system")}
        >
          {t("settings.tab_system")}
        </button>
      </div>

      {tab === "playback" && (
        <div className="settings-section">
          {__NO_P2P__ ? (
            <div className="setting-row">
              <div>
                <div style={{ fontWeight: 600 }}>{t("settings.direct_only_title")}</div>
                <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                  {t("settings.direct_only_desc")}
                </div>
              </div>
              <span className="direct-only-badge">
                <span className="status-dot" />
                {t("settings.direct_only_badge")}
              </span>
            </div>
          ) : (
            <div className="setting-row">
              <div>
                <div style={{ fontWeight: 600 }}>{t("p2p.setting_title")}</div>
                <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                  {t("p2p.setting_desc")}
                </div>
              </div>
              <button
                type="button"
                className={`p2p-toggle-btn ${p2pOff ? "off" : "on"}`}
                onClick={() => onUpdateSettings({ disableP2P: !p2pOff })}
              >
                <span className="status-dot" />
                {p2pOff ? t("p2p.off_label") : t("p2p.on_label")}
              </button>
            </div>
          )}

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.codec_safe_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.codec_safe_desc")}
              </div>
            </div>
            <TvSwitch
              lang={lang}
              checked={s.webosCodecSafe !== false}
              onToggle={() => onUpdateSettings({ webosCodecSafe: s.webosCodecSafe === false })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.stream_pref_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.stream_pref_desc")}
              </div>
            </div>
            <TvSelect
              value={s.streamPreference}
              ariaLabel={t("settings.stream_pref_title")}
              options={[
                { value: "best_picture", label: t("profile.pref_best") },
                { value: "balanced", label: t("profile.pref_balanced") },
                { value: "fast_start", label: t("profile.pref_fast") },
              ]}
              onChange={(val) => onUpdateSettings({ streamPreference: val as StreamPreference })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.stream_order_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.stream_order_desc")}
              </div>
            </div>
            <TvSelect
              value={s.streamSortOrder ?? "quality_size"}
              ariaLabel={t("settings.stream_order_title")}
              options={[
                { value: "quality_size", label: t("settings.order_quality_size") },
                { value: "size_quality", label: t("settings.order_size_quality") },
                { value: "quality_smallest", label: t("settings.order_quality_smallest") },
                { value: "addon_order", label: t("settings.order_addon") },
              ]}
              onChange={(val) => onUpdateSettings({ streamSortOrder: val as StreamSortOrder })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.autoplay_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.autoplay_desc")}
              </div>
            </div>
            <TvSwitch
              lang={lang}
              checked={Boolean(s.autoPlayBest)}
              onToggle={() => onUpdateSettings({ autoPlayBest: !s.autoPlayBest })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.autoswitch_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.autoswitch_desc")}
              </div>
            </div>
            <TvSwitch
              lang={lang}
              checked={s.autoSwitchOnBuffer !== false}
              onToggle={() => onUpdateSettings({ autoSwitchOnBuffer: s.autoSwitchOnBuffer === false })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.audio_langs_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.audio_langs_desc")}
              </div>
            </div>
            <LanguageDropdown
              value={s.audioLangs}
              onChange={(csv) => onUpdateSettings({ audioLangs: csv })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.audio_dub_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.audio_dub_desc")}
              </div>
            </div>
            <TvSelect
              value={s.audioDubPreference ?? "original"}
              ariaLabel={t("settings.audio_dub_title")}
              options={[
                { value: "original", label: t("settings.dub_original") },
                { value: "dub", label: t("settings.dub_preferred") },
                { value: "none", label: t("settings.dub_none") },
              ]}
              onChange={(val) =>
                onUpdateSettings({ audioDubPreference: val as "original" | "dub" | "none" })
              }
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.sub_langs_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.sub_langs_desc")}
              </div>
            </div>
            <LanguageDropdown
              value={s.subLangs}
              onChange={(csv) => onUpdateSettings({ subLangs: csv })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.autosync_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.autosync_desc")}
              </div>
            </div>
            <TvSwitch
              lang={lang}
              checked={s.autoSyncSubs !== false}
              onToggle={() => onUpdateSettings({ autoSyncSubs: s.autoSyncSubs === false })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.reject_subs_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.reject_subs_desc")}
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
              <div style={{ fontWeight: 600 }}>{t("settings.sub_pos_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.sub_pos_desc")}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap" }}>
              {[
                { label: t("sub.pos_top"), val: 12 },
                { label: t("sub.pos_upper"), val: 25 },
                { label: t("sub.pos_raised"), val: 80 },
                { label: t("sub.pos_default"), val: 90 },
                { label: t("sub.pos_bottom"), val: 96 },
              ].map((p) => (
                <button
                  key={p.val}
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
              <div style={{ fontWeight: 600 }}>{t("settings.sub_color_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.sub_color_desc")}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              {[
                { label: t("sub.color_white"), val: "#FFFFFF" },
                { label: t("sub.color_yellow"), val: "#FDE047" },
                { label: t("sub.color_cyan"), val: "#67E8F9" },
                { label: t("sub.color_green"), val: "#86EFAC" },
              ].map((c) => (
                <button
                  key={c.val}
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
              <div style={{ fontWeight: 600 }}>{t("settings.sub_size_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.sub_size_desc")}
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
              <div style={{ fontWeight: 600 }}>{t("settings.skip_intro_binge_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.skip_intro_binge_desc")}
              </div>
            </div>
            <TvSwitch
              lang={lang}
              checked={s.autoSkipBinge !== false}
              onToggle={() => onUpdateSettings({ autoSkipBinge: s.autoSkipBinge === false })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.skip_intro_always_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.skip_intro_always_desc")}
              </div>
            </div>
            <TvSwitch
              lang={lang}
              checked={Boolean(s.autoSkipIntro)}
              onToggle={() => onUpdateSettings({ autoSkipIntro: !s.autoSkipIntro })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.skip_intro_mode_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.skip_intro_mode_desc")}
              </div>
            </div>
            <TvSelect
              value={s.autoSkipMode ?? "verified_only"}
              ariaLabel={t("settings.skip_intro_mode_title")}
              options={[
                { value: "verified_only", label: t("settings.skip_mode_verified") },
                { value: "verified_and_auto", label: t("settings.skip_mode_auto") },
              ]}
              onChange={(val) => onUpdateSettings({ autoSkipMode: val as AutoSkipMode })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.skip_outro_binge_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.skip_outro_binge_desc")}
              </div>
            </div>
            <TvSwitch
              lang={lang}
              checked={s.autoSkipOutroBinge !== false}
              onToggle={() => onUpdateSettings({ autoSkipOutroBinge: s.autoSkipOutroBinge === false })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.skip_outro_always_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.skip_outro_always_desc")}
              </div>
            </div>
            <TvSwitch
              lang={lang}
              checked={Boolean(s.autoSkipOutro)}
              onToggle={() => onUpdateSettings({ autoSkipOutro: !s.autoSkipOutro })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.skip_outro_mode_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.skip_outro_mode_desc")}
              </div>
            </div>
            <TvSelect
              value={s.autoSkipOutroMode ?? "verified_only"}
              ariaLabel={t("settings.skip_outro_mode_title")}
              options={[
                { value: "verified_only", label: t("settings.skip_mode_verified") },
                { value: "verified_and_auto", label: t("settings.skip_mode_auto") },
              ]}
              onChange={(val) => onUpdateSettings({ autoSkipOutroMode: val as AutoSkipMode })}
            />
          </div>
        </div>
      )}

      {tab === "appearance" && (
        <div className="settings-section">
          <div className="setting-row">
            <div>
              <div className="setting-title">{t("settings.app_lang_title")}</div>
              <div className="setting-desc">
                {t("settings.app_lang_desc")}
              </div>
            </div>
            <div className="lang-switcher">
              <button
                type="button"
                className={lang === "ko" ? "active" : ""}
                onClick={() => handleAppLangChange("ko")}
              >
                한국어
              </button>
              <button
                type="button"
                className={lang === "en" ? "active" : ""}
                onClick={() => handleAppLangChange("en")}
              >
                English
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">{t("settings.meta_lang_title")}</div>
              <div className="setting-desc">
                {t("settings.meta_lang_desc")}
              </div>
            </div>
            <MetadataLanguageDropdown
              value={s.metadataLanguage}
              onChange={(tag) => onUpdateSettings({ metadataLanguage: tag })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">{t("settings.ui_scale_title")}</div>
              <div className="setting-desc">
                {t("settings.ui_scale_desc")}
              </div>
            </div>
            <TvSelect
              value={String(normalizeUiScale(s.uiScale))}
              ariaLabel={t("settings.ui_scale_title")}
              options={UI_SCALE_OPTIONS.map((pct) => ({
                value: String(pct),
                label: pct === 100 ? t("settings.ui_scale_recommended") : `${pct}%`,
              }))}
              onChange={(val) => onUpdateSettings({ uiScale: normalizeUiScale(Number(val)) })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.oled_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.oled_desc")}
              </div>
            </div>
            <TvSwitch
              lang={lang}
              checked={Boolean(s.oledMode)}
              onToggle={() => onUpdateSettings({ oledMode: !s.oledMode })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.hero_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.hero_desc")}
              </div>
            </div>
            <TvSelect
              value={s.heroSource}
              ariaLabel={t("settings.hero_title")}
              options={[
                { value: "cinemeta", label: t("settings.hero_cinemeta") },
                { value: "anime_schedule", label: t("settings.hero_anime") },
                { value: "off", label: t("settings.hero_off") },
              ]}
              onChange={(val) =>
                onUpdateSettings({
                  heroSource: val as "cinemeta" | "anime_schedule" | "mdblist" | "off",
                })
              }
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.ratings_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.ratings_desc")}
              </div>
            </div>
            <TvSelect
              value={s.ratingsDisplay}
              ariaLabel={t("settings.ratings_title")}
              options={[
                { value: "off", label: t("settings.ratings_off") },
                { value: "imdb", label: t("settings.ratings_imdb") },
                { value: "both", label: t("settings.ratings_both") },
                { value: "all", label: t("settings.ratings_all") },
              ]}
              onChange={(val) => onUpdateSettings({ ratingsDisplay: val as RatingsDisplay })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.poster_ratings_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.poster_ratings_desc")}
              </div>
            </div>
            <TvSwitch
              lang={lang}
              checked={s.posterRatings !== false && s.ratingsDisplay !== "off"}
              onToggle={() => onUpdateSettings({ posterRatings: !(s.posterRatings !== false) })}
            />
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.rpdb_key_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.rpdb_key_desc")}
              </div>
              {rpdbMsg && (
                <div style={{ fontSize: 12, color: rpdbMsg.ok ? "#4ade80" : "#f87171", marginTop: 4 }}>
                  {rpdbMsg.text}
                </div>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              <input
                className="input-field"
                type="password"
                placeholder={t("settings.rpdb_placeholder")}
                value={rpdbDraft}
                onChange={(e) => {
                  setRpdbDraft(e.target.value);
                  setRpdbMsg(null);
                }}
                style={{ marginRight: 8 }}
              />
              <button
                className="btn-secondary"
                disabled={verifyingRpdb}
                onClick={async () => {
                  const key = rpdbDraft.trim();
                  if (!key) {
                    onUpdateSettings({ rpdbApiKey: "" });
                    setRpdbMsg({ ok: true, text: t("common.clear") });
                    return;
                  }
                  setVerifyingRpdb(true);
                  const res = await verifyRpdbApiKey(key);
                  setVerifyingRpdb(false);
                  if (res.ok) {
                    onUpdateSettings({ rpdbApiKey: key });
                    setRpdbMsg({ ok: true, text: t("common.verified_saved") });
                  } else {
                    setRpdbMsg({ ok: false, text: res.error || t("common.invalid_key") });
                  }
                }}
              >
                {verifyingRpdb ? t("common.checking") : t("common.verify")}
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.tmdb_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.tmdb_desc")}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              <input
                className="input-field"
                type="password"
                placeholder={t("settings.tmdb_placeholder")}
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
                    setTmdbMsg({ ok: true, text: t("common.clear") });
                    return;
                  }
                  setVerifyingTmdb(true);
                  const res = await verifyTmdbApiKey(key);
                  setVerifyingTmdb(false);
                  if (res.ok) {
                    onUpdateSettings({ tmdbApiKey: key });
                    setTmdbMsg({ ok: true, text: t("common.verified_saved") });
                  } else {
                    setTmdbMsg({ ok: false, text: res.error || t("common.invalid_key") });
                  }
                }}
              >
                {verifyingTmdb ? t("common.checking") : t("common.verify")}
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
              <div style={{ fontWeight: 600 }}>{t("settings.mdblist_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.mdblist_desc")}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              <input
                className="input-field"
                type="password"
                placeholder={t("settings.mdblist_placeholder")}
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
                    setMdblistMsg({ ok: true, text: t("common.clear") });
                    return;
                  }
                  setVerifyingMdblist(true);
                  const res = await verifyMdblistApiKey(key);
                  setVerifyingMdblist(false);
                  if (res.ok) {
                    onUpdateSettings({ mdblistApiKey: key });
                    setMdblistMsg({ ok: true, text: t("common.verified_saved") });
                  } else {
                    setMdblistMsg({ ok: false, text: res.error || t("common.invalid_key") });
                  }
                }}
              >
                {verifyingMdblist ? t("common.checking") : t("common.verify")}
              </button>
            </div>
          </div>
          {mdblistMsg && (
            <div style={{ fontSize: 15, color: mdblistMsg.ok ? "#4ade80" : "#f87171", marginBottom: 10 }}>
              MDBList: {mdblistMsg.text}
            </div>
          )}
        </div>
      )}

      {tab === "system" && (
        <div className="settings-section">
          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.profile_name_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.profile_name_desc")}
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
                {nameSaved ? t("common.saved") : t("common.save")}
              </button>
            </div>
          </div>

          {!__NO_P2P__ && (
            <div className="setting-row">
              <div>
                <div style={{ fontWeight: 600 }}>{t("settings.server_url_title")}</div>
                <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                  {t("settings.server_url_desc")}
                </div>
              </div>
              <input
                className="input-field"
                value={s.streamingServerUrl || ""}
                onChange={(e) => onUpdateSettings({ streamingServerUrl: e.target.value })}
              />
            </div>
          )}

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.platform_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.platform_desc", { version: CURRENT_VERSION })}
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
                        ? t("settings.update_available", { version: res.latestVersion })
                        : t("settings.update_latest", { version: CURRENT_VERSION })
                    );
                  } catch {
                    setUpdateMsg(t("settings.update_err"));
                  } finally {
                    setCheckingUpdate(false);
                  }
                }}
              >
                {checkingUpdate ? t("common.checking") : t("settings.check_updates")}
              </button>
              <span className="pill-badge" style={{ color: lunaActive ? "#4ade80" : "#fbbf24" }}>
                {lunaActive ? t("settings.luna_active") : t("settings.browser_mode")}
              </span>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600 }}>{t("settings.devmode_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.devmode_desc")}
              </div>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 600, color: "#f87171" }}>{t("settings.delete_profile_title")}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                {t("settings.delete_profile_desc")}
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
              {t("settings.delete_profile_btn")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
