import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { findWorldLang, getLanguageDisplayName } from "./languages";

export type AppLang = "ko" | "en";

const APP_LANG_STORAGE_KEY = "alder_app_lang_v1";

export function detectDefaultAppLang(): AppLang {
  try {
    const saved = localStorage.getItem(APP_LANG_STORAGE_KEY);
    if (saved === "ko" || saved === "en") return saved;
  } catch {
    // ignore
  }
  if (typeof navigator !== "undefined" && (navigator.language || "").toLowerCase().startsWith("ko")) {
    return "ko";
  }
  return "en";
}

export function saveAppLang(lang: AppLang): void {
  try {
    localStorage.setItem(APP_LANG_STORAGE_KEY, lang);
  } catch {
    // ignore
  }
}

const EN_COMMON = {
    // Common
    "common.back": "Back",
    "common.cancel": "Cancel",
    "common.close": "Close",
    "common.save": "Save",
    "common.saved": "Saved",
    "common.clear": "Cleared",
    "common.verify": "Verify",
    "common.checking": "Checking…",
    "common.loading": "Loading…",
    "common.off": "Off",
    "common.all": "All",
    "common.films": "Films",
    "common.series": "Series",
    "common.hide": "Hide",
    "common.files": "Files",
    "common.remove": "Remove",
    "common.move_up": "Move up",
    "common.move_down": "Move down",
    "common.play": "Play",
    "common.resume": "Resume",
    "common.sources": "Sources",
    "common.details": "Details",
    "common.search": "Search",
    "common.clear_search": "Clear search",
    "common.reload": "Reload Alder",
    "common.error_title": "Something went wrong",
    "common.error_unexpected": "Unexpected render error",
    "common.verified_saved": "Verified & saved",
    "common.invalid_key": "Invalid API key",

    // TopBar
    "nav.home": "Home",
    "nav.movies": "Movies",
    "nav.shows": "Shows",
    "nav.discover": "Discover",
    "nav.anime": "Anime Schedule",
    "nav.library": "My Alder",
    "nav.search": "Search",
    "nav.addons": "Addons",
    "nav.settings": "Settings",
    "nav.switch_profile": "{name} — Switch Profile",

    // Home
    "home.featured_tonight": "Featured Tonight",
    "home.continue_watching": "Continue Watching",
    "settings.poster_ratings_title": "Poster Ratings Bar (RPDB)",
    "settings.poster_ratings_desc": "Show IMDb, Metacritic, and Rotten Tomatoes badges on every poster",
    "settings.rpdb_key_title": "RPDB API Key (Optional)",
    "settings.rpdb_key_desc": "Leave blank to use the free built-in rating posters, or enter your own RPDB key",
    "settings.rpdb_placeholder": "Optional RPDB key (free tier built-in)",
    "cw.remove": "Remove from Continue Watching",
    "cw.removed_toast": "Removed “{name}” from Continue Watching",
    "cw.menu_hint": "Hold OK for options",
    "home.loading_catalogs": "Loading catalogs from your addons…",
    "home.airing_today": "Airing Today",
    "home.airing_season": "Popular Airing This Season",
    "home.ok_to_open": "Press OK for details",

    // Discover
    "discover.title": "Discover",
    "discover.genre_all": "Genre: All",
    "discover.loading": "Loading catalog…",
    "discover.empty": "No items found for this filter.",
    "discover.load_more": "Load More",

    // Search
    "search.title": "Search",
    "search.placeholder": "Search films, series, anime across all addons…",
    "search.searching": "Searching…",
    "search.recent": "Recent searches",
    "search.empty": "No results found for “{query}”.",
    "search.all_count": "All ({count})",
    "search.films_count": "Films ({count})",
    "search.series_count": "Series ({count})",

    // Library
    "library.title": "My Alder",
    "library.placeholder": "Search My Alder…",
    "library.genre_prefix": "Genre: {genre}",
    "library.decade_prefix": "Decade: {decade}",
    "library.empty": "Nothing saved matching these filters yet.",

    // Addons
    "addons.title": "Addons",
    "addons.desc": "Synced directly with your Stremio account. Reordering prioritizes which addon's streams and catalogs appear first.",
    "addons.placeholder": "Paste addon manifest URL (https://.../manifest.json or stremio://...)",
    "addons.install": "Install Addon",
    "addons.installing": "Installing…",
    "addons.configure": "Configure",
    "addons.uninstall": "Uninstall",
    "addons.load_error": "Could not load addon manifest",
    "addons.added_toast": "Added {name}",
    "addons.removed_toast": "Addon removed",

    // Details
    "details.choose_source": "Choose Source",
    "details.in_library": "In My Alder",
    "details.add_library": "Add to Library",
    "details.watched": "Watched",
    "details.mark_watched": "Mark as Watched",
    "details.mark_season_watched": "Mark Season Watched",
    "details.mark_season_unwatched": "Unmark Season",
    "details.episodes": "Episodes",
    "details.specials": "Specials",
    "details.season_n": "Season {n}",
    "details.search_episodes": "Search episodes (e.g. S2E5 or title)…",
    "details.no_episodes_match": "No episodes match “{query}”.",
    "details.stopped_here": "Stopped here",
    "details.cast": "Cast",
    "details.network": "Network: {name}",
    "details.studio": "Studio: {name}",
    "details.resume_ep": "Resume S{s} · E{e} ({time})",
    "details.resume_time": "Resume ({time})",
    "details.toast_lib_added": "Added to library",
    "details.toast_lib_removed": "Removed from library",
    "details.toast_watched": "Marked as watched",
    "details.toast_unwatched": "Marked as unwatched",

    // Sources Modal
    "sources.title": "Sources — {title}",
    "sources.subtitle": "Ranked by your stream preference. Direct/Debrid sources are prioritized first.",
    "sources.searching": "Searching your installed addons…",
    "sources.empty": "No playable streams found from your installed addons.",
    "sources.col_quality": "Quality",
    "sources.col_release": "Release",
    "sources.col_size": "Size",
    "sources.col_addon": "Addon",
    "sources.best_match": "Best Match",
    "sources.warn_audio": "{audio} unsupported on webOS",
    "sources.warn_dv": "Dolby Vision only",

    // Player Overlay
    "player.buffering": "Buffering…",
    "player.error_title": "Playback Issue",
    "player.error_msg": "Could not play this stream on webOS. Try another source.",
    "player.try_next": "Try Next Stream",
    "player.switch_stream": "Switch Stream",
    "player.buffering_repeat": "Buffering repeatedly",
    "player.switch_to": "Switch to {quality}",
    "player.up_next": "Up Next",
    "player.next_episode": "Next Episode",
    "player.skip_intro": "Skip Intro",
    "player.skip_recap": "Skip Recap",
    "player.skip_credits": "Skip Credits",
    "player.audio_subs": "Audio & Subs",
    "player.audio_track": "Audio Track",
    "player.subtitles": "Subtitles",
    "player.in_file": "In-file",
    "player.search_all_langs": "Search all languages…",
    "player.loading_subs": "Loading addon subtitles…",
    "player.files_count": "{count} files",
    "player.hash_match": "Hash match",
    "player.timing_appearance": "Timing & Appearance",
    "player.delay": "Delay: {val}s",
    "player.auto_sync": "Auto-Sync",
    "player.reset_delay": "Reset",
    "player.type_delay_hint": "Click to type exact delay (e.g. -2.5 or 10.3)",
    "player.delay_manual": "Manual: {offset}s",
    "player.delay_reset_done": "Delay reset (0.0s)",
    "player.color": "Color",
    "player.position": "Position",
    "player.size": "Size",
    "player.speed": "Speed",
    "player.ends_at": "Ends {time}",
    "player.time_left": "{time} left",
    "player.failover_3_picker": "3 streams failed — choose another source",
    "player.syncing": "Syncing…",
    "player.loading_sub": "Loading sub…",
    "player.synced": "Synced {offset}s",
    "player.synced_cached": "Synced {offset}s (cached)",
    "player.synced_in_sync": "In sync",
    "player.synced_hash": "Hash-matched",
    "player.sync_no_ref": "No reference track",
    "player.change_stream": "Change Stream",
    "player.switch_sub": "Next Sub",
    "player.no_alt_subs": "No alternate subtitles in this language",
    "player.syncing_audio": "Listening to audio to auto-sync…",
    "player.synced_audio": "Auto-synced from audio ({offset}s)",
    "player.sub_dl_fail": "Failed to download subtitle",
    "player.sub_empty": "Subtitle file had no readable lines",
    "player.sub_err": "Subtitle download error",
    "player.no_streams": "No playable streams found",
    "player.failover_buffer": "Buffering detected — switching to backup stream",
    "player.failover_error": "Stream codec/network error — trying next source",
    "player.switched_to": "Switched to {quality} · {addon}",
    "player.switched_quality": "Switched to {quality}",
    "player.loading_next": "Loading {label}…",
    "player.next_no_streams": "No playable streams for next episode",
    "player.next_load_fail": "Failed to load next episode",
    "player.streams_load_fail": "Failed to load streams",

    // Subtitle presets & colors
    "sub.pos_top": "Top",
    "sub.pos_upper": "Upper",
    "sub.pos_raised": "Raised",
    "sub.pos_default": "Default",
    "sub.pos_bottom": "Bottom",
    "sub.color_white": "White",
    "sub.color_yellow": "Yellow",
    "sub.color_cyan": "Cyan",
    "sub.color_green": "Green",
    "sub.lang_search": "Search language…",

    // Profile Picker & Wizard
    "profile.heading": "Who's Watching?",
    "profile.subtitle": "Choose a profile or sign in with your Stremio account.",
    "profile.add": "Add Profile",
    "profile.rename": "Rename Profile",
    "profile.rename_btn": "Rename",
    "profile.enter_pin": "Enter PIN",
    "profile.pin_wrong": "Incorrect PIN",
    "profile.pin_desc": "Enter the 4-digit PIN for {name}.",
    "profile.create_title": "Add a Profile",
    "profile.name_label": "Profile Name",
    "profile.name_placeholder": "e.g. Living Room, Parents",
    "profile.tab_qr": "QR Code",
    "profile.tab_password": "Email & Password",
    "profile.tab_key": "Auth Key",
    "profile.tab_guest": "Local / Guest",
    "profile.qr_desc": "Scan this QR code or open the link below to connect your Stremio account.",
    "profile.qr_waiting": "Waiting for approval…",
    "profile.email_placeholder": "Stremio email",
    "profile.password_placeholder": "Password",
    "profile.authkey_placeholder": "Paste Stremio authKey…",
    "profile.guest_desc": "Use Alder locally without a Stremio account. You can install addons manually.",
    "profile.pin_optional": "Optional 4-digit PIN",
    "profile.share_addons": "Share installed addons with other profiles on this TV",
    "profile.connect": "Create Profile",
    "profile.connecting": "Connecting…",
    "profile.wizard_badge": "First-Time Setup",
    "profile.wizard_welcome": "Welcome, {name}",
    "profile.wizard_desc": "Tune how Alder picks CineBeam-compatible streams and enriches metadata.",
    "profile.wizard_finish": "Start Watching",
    "profile.wizard_verifying": "Verifying keys…",
    "profile.pref_best": "Best picture (4K / HDR10)",
    "profile.pref_balanced": "Balanced (1080p–4K, modest size)",
    "profile.pref_fast": "Fast start (Compact & instant)",
    "profile.color_label": "Profile Color",

    // Settings
    "settings.title": "Settings",
    "settings.tab_playback": "Playback & Subtitles",
    "settings.tab_appearance": "Appearance & Language",
    "settings.tab_system": "Profile & webOS",
    "settings.app_lang_title": "App Language",
    "settings.app_lang_desc": "Switch the entire interface immediately between Korean and English",
    "settings.codec_safe_title": "webOS Codec-Safe Stream Ranking",
    "settings.codec_safe_desc": "Prioritizes H.264/HEVC + AAC/AC-3/E-AC-3 + HDR10 on LG CineBeam Q (avoids DTS/TrueHD/DV-only)",
    "settings.stream_pref_title": "Stream Preference",
    "settings.stream_pref_desc": "Alder ranks sources using plain words (no release jargon needed)",
    "settings.stream_order_title": "Stream Picking Order",
    "settings.stream_order_desc": "Prioritizes accurate title/episode, cached Debrid, and compatible codecs first",
    "settings.order_quality_size": "Cached → Highest Quality → Largest Size",
    "settings.order_size_quality": "Cached → Largest Size → Highest Quality",
    "settings.order_quality_smallest": "Cached → Highest Quality → Smallest Size",
    "settings.order_addon": "Cached → Add-on Order",
    "settings.autoplay_title": "Press Play, It Plays (Auto-Play & Failover)",
    "settings.autoplay_desc": "Starts the best match immediately and switches streams automatically if playback fails",
    "settings.autoswitch_title": "Auto-Switch Stream on Heavy Buffering",
    "settings.autoswitch_desc": "Automatically switches to the next stream after 3 stalls within 45 seconds",
    "settings.audio_langs_title": "Preferred Audio Languages",
    "settings.audio_langs_desc": "Select one or more audio languages in priority order",
    "settings.audio_dub_title": "Audio Dubbing Preference",
    "settings.audio_dub_desc": "Choose original audio or your preferred dubbed language when multiple tracks exist",
    "settings.dub_original": "Original audio first (automatic)",
    "settings.dub_preferred": "Preferred / dubbed language first",
    "settings.dub_none": "No preference (file default)",
    "settings.sub_langs_title": "Preferred Subtitle Languages",
    "settings.sub_langs_desc": "Priority order (#1 loaded first). Player subtitle list filters to your selected languages.",
    "settings.autosync_title": "Subtitle Auto-Sync (Reference Match)",
    "settings.autosync_desc": "Automatically aligns external subtitles against a hash-matched reference subtitle",
    "settings.reject_subs_title": "Rejected Subtitle Keywords",
    "settings.reject_subs_desc": "Skip unwanted subtitle tracks matching these comma-separated words",
    "settings.sub_pos_title": "Subtitle Vertical Position",
    "settings.sub_pos_desc": "0% = Top of screen, 100% = Bottom edge",
    "settings.sub_color_title": "Subtitle Color",
    "settings.sub_color_desc": "Choose a high-contrast color for projection viewing",
    "settings.sub_size_title": "Subtitle Size",
    "settings.sub_size_desc": "Adjust subtitle text scale for comfortable projection viewing",
    "settings.skip_intro_binge_title": "Auto-Skip Intros When Binge-Watching",
    "settings.skip_intro_binge_desc": "Netflix-style: automatically skip intros when advancing to the next episode",
    "settings.skip_intro_always_title": "Always Auto-Skip Intros",
    "settings.skip_intro_always_desc": "Automatically skip intros even on the first episode you start",
    "settings.skip_intro_mode_title": "Auto-Skip Intro Source",
    "settings.skip_intro_mode_desc": "Verified IntroDB markers only, or include automatic intro detection",
    "settings.skip_outro_binge_title": "Auto-Skip Outros When Binge-Watching",
    "settings.skip_outro_binge_desc": "Jump to the next episode automatically when end credits start during a binge",
    "settings.skip_outro_always_title": "Always Auto-Skip Outros",
    "settings.skip_outro_always_desc": "Automatically advance to the next episode on credits even on the first episode",
    "settings.skip_outro_mode_title": "Auto-Skip Outro Source",
    "settings.skip_outro_mode_desc": "Verified IntroDB credits only, or include automatic end-credits detection",
    "settings.skip_mode_verified": "Verified Only (IntroDB)",
    "settings.skip_mode_auto": "Verified + Automatic",
    "settings.oled_title": "OLED Pure Black Mode",
    "settings.oled_desc": "Deep true-black backgrounds for maximum contrast in dark rooms",
    "settings.hero_title": "Hero Banner Source",
    "settings.hero_desc": "Choose what appears in the featured banner on Home (or disable it)",
    "settings.hero_cinemeta": "Popular (Cinemeta)",
    "settings.hero_anime": "Anime Schedule (Airing Today)",
    "settings.hero_off": "Disabled (Hide Hero Banner)",
    "settings.ratings_title": "Ratings Display",
    "settings.ratings_desc": "Choose which rating badges appear on posters and details",
    "settings.ratings_off": "Off (Hide all ratings)",
    "settings.ratings_imdb": "IMDb only",
    "settings.ratings_both": "IMDb + Letterboxd",
    "settings.ratings_all": "All ratings (IMDb / Trakt / RT / MAL)",
    "settings.tmdb_title": "TMDB API Key (Optional)",
    "settings.tmdb_desc": "Enriches posters, localized titles, cast photos, and metadata",
    "settings.tmdb_placeholder": "Paste TMDB API key…",
    "settings.mdblist_title": "MDBList API Key (Optional)",
    "settings.mdblist_desc": "Adds Letterboxd, Trakt, Rotten Tomatoes, and Metacritic ratings",
    "settings.meta_lang_title": "Metadata Language",
    "settings.meta_lang_desc": "Language used for TMDB titles, overviews, and cast metadata",
    "settings.ui_scale_title": "UI Scale",
    "settings.ui_scale_desc": "Change the size of text, apps, and other items",
    "settings.ui_scale_recommended": "100% (Recommended)",
    "settings.mdblist_placeholder": "Paste MDBList API key…",
    "settings.profile_name_title": "Profile Name",
    "settings.profile_name_desc": "Rename the currently active profile",
    "settings.platform_title": "Platform Status",
    "settings.check_updates": "Check for Updates",
    "settings.update_available": "Update available: v{version} on GitHub Releases",
    "settings.update_latest": "You're up to date (v{version})",
    "settings.update_err": "Could not reach GitHub right now",
    "settings.update_toast": "Update available: v{version} — check Settings → Profile & webOS",
    "settings.luna_active": "Luna Proxy Active",
    "settings.browser_mode": "Browser Mode",
    "settings.devmode_title": "Developer Mode Reminder",
    "settings.devmode_desc": "Remember to extend the LG Developer Mode session before it hits 0 hours so sideloaded apps stay installed.",
    "settings.delete_profile_title": "Delete This Profile",
    "settings.delete_profile_desc": "Removes local profile settings and history from this device",
    "settings.delete_profile_btn": "Delete Profile",
} as const;

const KO_COMMON = {
    // 공통
    "common.back": "뒤로",
    "common.cancel": "취소",
    "common.close": "닫기",
    "common.save": "저장",
    "common.saved": "저장됨",
    "common.clear": "삭제됨",
    "common.verify": "확인",
    "common.checking": "확인 중…",
    "common.loading": "불러오는 중…",
    "common.off": "끄기",
    "common.all": "전체",
    "common.films": "영화",
    "common.series": "시리즈",
    "common.hide": "숨기기",
    "common.files": "파일",
    "common.remove": "삭제",
    "common.move_up": "위로 이동",
    "common.move_down": "아래로 이동",
    "common.play": "재생",
    "common.resume": "이어서 보기",
    "common.sources": "소스 선택",
    "common.details": "상세 정보",
    "common.search": "검색",
    "common.clear_search": "검색어 지우기",
    "common.reload": "Alder 다시 불러오기",
    "common.error_title": "문제가 발생했습니다",
    "common.error_unexpected": "화면 표시 중 예기치 않은 오류가 발생했습니다",
    "common.verified_saved": "확인 및 저장 완료",
    "common.invalid_key": "유효하지 않은 API 키입니다",

    // 왼쪽 메뉴
    "nav.home": "홈",
    "nav.discover": "탐색",
    "nav.anime": "애니 편성표",
    "nav.library": "내 보관함",
    "nav.search": "검색",
    "nav.addons": "애드온",
    "nav.settings": "설정",
    "nav.movies": "영화",
    "nav.shows": "시리즈",
    "nav.switch_profile": "{name} — 프로필 전환",

    // 홈
    "home.featured_tonight": "오늘의 추천",
    "home.continue_watching": "이어서 보기",
    "settings.poster_ratings_title": "포스터 평점 바 (RPDB)",
    "settings.poster_ratings_desc": "모든 포스터 하단에 IMDb·메타크리틱·로튼 토마토 평점을 표시합니다",
    "settings.rpdb_key_title": "RPDB API 키 (선택)",
    "settings.rpdb_key_desc": "비워두면 무료 기본 평점 포스터를 사용하며, 개인 RPDB 키를 입력할 수도 있습니다",
    "settings.rpdb_placeholder": "선택 입력 (무료 기본 키 내장)",
    "cw.remove": "이어서 보기에서 제거",
    "cw.removed_toast": "“{name}”을(를) 이어서 보기에서 제거했습니다",
    "cw.menu_hint": "OK 길게 눌러 옵션 열기",
    "home.loading_catalogs": "애드온에서 목록을 불러오는 중…",
    "home.airing_today": "오늘 방영 애니",
    "home.airing_season": "이번 분기 인기 애니",
    "home.ok_to_open": "확인 키로 상세 보기",

    // 탐색
    "discover.title": "탐색",
    "discover.genre_all": "장르: 전체",
    "discover.loading": "카탈로그를 불러오는 중…",
    "discover.empty": "선택한 조건에 맞는 콘텐츠가 없습니다.",
    "discover.load_more": "더 보기",

    // 검색
    "search.title": "검색",
    "search.placeholder": "영화, 시리즈, 애니메이션 검색…",
    "search.searching": "검색 중…",
    "search.recent": "최근 검색어",
    "search.empty": "“{query}” 검색 결과가 없습니다.",
    "search.all_count": "전체 ({count})",
    "search.films_count": "영화 ({count})",
    "search.series_count": "시리즈 ({count})",

    // 내 보관함
    "library.title": "내 보관함",
    "library.placeholder": "내 보관함에서 검색…",
    "library.genre_prefix": "장르: {genre}",
    "library.decade_prefix": "연대: {decade}",
    "library.empty": "조건에 맞는 저장된 콘텐츠가 아직 없습니다.",

    // 애드온
    "addons.title": "애드온",
    "addons.desc": "Stremio 계정과 자동으로 동기화됩니다. 순서를 바꾸면 위쪽 애드온의 스트림과 목록이 먼저 표시됩니다.",
    "addons.placeholder": "애드온 주소 붙여넣기 (https://.../manifest.json 또는 stremio://...)",
    "addons.install": "애드온 설치",
    "addons.installing": "설치 중…",
    "addons.configure": "설정하기",
    "addons.uninstall": "삭제",
    "addons.load_error": "애드온 정보를 불러오지 못했습니다",
    "addons.added_toast": "{name} 추가됨",
    "addons.removed_toast": "애드온 삭제됨",

    // 상세 정보
    "details.choose_source": "소스 선택",
    "details.in_library": "보관함에 있음",
    "details.add_library": "보관함에 추가",
    "details.watched": "시청 완료",
    "details.mark_watched": "시청 완료로 표시",
    "details.mark_season_watched": "시즌 전체 시청 완료",
    "details.mark_season_unwatched": "시즌 시청 해제",
    "details.episodes": "에피소드",
    "details.specials": "스페셜",
    "details.season_n": "시즌 {n}",
    "details.search_episodes": "에피소드 검색 (예: S2E5 또는 제목)…",
    "details.no_episodes_match": "“{query}”에 해당하는 에피소드가 없습니다.",
    "details.stopped_here": "시청 중",
    "details.cast": "출연진",
    "details.network": "방송사: {name}",
    "details.studio": "제작사: {name}",
    "details.resume_ep": "이어서 보기 S{s} · E{e} ({time})",
    "details.resume_time": "이어서 보기 ({time})",
    "details.toast_lib_added": "보관함에 추가했습니다",
    "details.toast_lib_removed": "보관함에서 제거했습니다",
    "details.toast_watched": "시청 완료로 표시했습니다",
    "details.toast_unwatched": "미시청으로 변경했습니다",

    // 소스 선택 창
    "sources.title": "소스 선택 — {title}",
    "sources.subtitle": "설정한 선호도에 따라 정렬됩니다. 직접 스트림과 디브리드 캐시가 우선 표시됩니다.",
    "sources.searching": "설치된 애드온에서 스트림을 찾는 중…",
    "sources.empty": "재생 가능한 스트림을 찾지 못했습니다.",
    "sources.col_quality": "화질",
    "sources.col_release": "파일 정보",
    "sources.col_size": "용량",
    "sources.col_addon": "애드온",
    "sources.best_match": "추천 스트림",
    "sources.warn_audio": "webOS 미지원 오디오 ({audio})",
    "sources.warn_dv": "돌비 비전 전용 (HDR10 없음)",

    // 플레이어 화면
    "player.buffering": "버퍼링 중…",
    "player.error_title": "재생 오류",
    "player.error_msg": "webOS에서 이 스트림을 재생할 수 없습니다. 다른 소스를 선택해 주세요.",
    "player.try_next": "다음 스트림 시도",
    "player.switch_stream": "스트림 전환",
    "player.buffering_repeat": "버퍼링이 반복됩니다",
    "player.switch_to": "{quality} 화질로 전환",
    "player.up_next": "다음 회차",
    "player.next_episode": "다음 화 재생",
    "player.skip_intro": "오프닝 건너뛰기",
    "player.skip_recap": "지난 이야기 건너뛰기",
    "player.skip_credits": "엔딩 건너뛰기",
    "player.audio_subs": "오디오 및 자막",
    "player.audio_track": "오디오 트랙",
    "player.subtitles": "자막",
    "player.in_file": "내장",
    "player.search_all_langs": "전체 언어 검색…",
    "player.loading_subs": "자막을 불러오는 중…",
    "player.files_count": "{count}개 파일",
    "player.hash_match": "해시 일치",
    "player.timing_appearance": "싱크 및 표시 설정",
    "player.delay": "지연: {val}초",
    "player.auto_sync": "자동 싱크",
    "player.reset_delay": "초기화",
    "player.type_delay_hint": "클릭하여 지연 시간(초) 직접 입력 (예: -2.5, 10.3)",
    "player.delay_manual": "수동: {offset}초",
    "player.delay_reset_done": "지연 초기화됨 (0.0초)",
    "player.color": "색상",
    "player.position": "위치",
    "player.size": "크기",
    "player.speed": "배속",
    "player.ends_at": "{time} 종료",
    "player.time_left": "{time} 남음",
    "player.failover_3_picker": "3개 스트림 재생 실패 — 다른 소스를 선택해 주세요",
    "player.syncing": "싱크 맞추는 중…",
    "player.loading_sub": "자막 받는 중…",
    "player.synced": "싱크 {offset}초 적용",
    "player.synced_cached": "싱크 {offset}초 적용 (저장됨)",
    "player.synced_in_sync": "싱크 일치",
    "player.synced_hash": "해시 일치",
    "player.sync_no_ref": "기준 자막 없음",
    "player.change_stream": "스트림 변경",
    "player.switch_sub": "자막 전환",
    "player.no_alt_subs": "이 언어의 다른 자막이 없습니다",
    "player.syncing_audio": "음성을 분석해 자동 싱크 중…",
    "player.synced_audio": "음성 기반 자동 싱크 완료 ({offset}초)",
    "player.sub_dl_fail": "자막 다운로드에 실패했습니다",
    "player.sub_empty": "자막 파일에 표시할 대사가 없습니다",
    "player.sub_err": "자막 다운로드 오류",
    "player.no_streams": "재생 가능한 스트림이 없습니다",
    "player.failover_buffer": "버퍼링 감지로 백업 스트림으로 전환합니다",
    "player.failover_error": "재생 오류로 다음 스트림을 시도합니다",
    "player.switched_to": "{quality} · {addon} 스트림으로 전환됨",
    "player.switched_quality": "{quality} 화질로 전환됨",
    "player.loading_next": "{label} 불러오는 중…",
    "player.next_no_streams": "다음 화 스트림을 찾지 못했습니다",
    "player.next_load_fail": "다음 화를 불러오지 못했습니다",
    "player.streams_load_fail": "스트림 목록을 불러오지 못했습니다",

    // 자막 위치 및 색상
    "sub.pos_top": "상단",
    "sub.pos_upper": "위쪽",
    "sub.pos_raised": "조금 위",
    "sub.pos_default": "기본",
    "sub.pos_bottom": "하단",
    "sub.color_white": "흰색",
    "sub.color_yellow": "노란색",
    "sub.color_cyan": "하늘색",
    "sub.color_green": "초록색",
    "sub.lang_search": "언어 검색…",

    // 프로필 선택 및 초기 설정
    "profile.heading": "누가 시청하나요?",
    "profile.subtitle": "프로필을 선택하거나 Stremio 계정으로 로그인하세요.",
    "profile.add": "프로필 추가",
    "profile.rename": "프로필 이름 변경",
    "profile.rename_btn": "이름 변경",
    "profile.enter_pin": "비밀번호 입력",
    "profile.pin_wrong": "비밀번호가 틀렸습니다",
    "profile.pin_desc": "{name} 프로필의 4자리 비밀번호를 입력하세요.",
    "profile.create_title": "프로필 추가",
    "profile.name_label": "프로필 이름",
    "profile.name_placeholder": "예: 거실, 부모님",
    "profile.tab_qr": "QR 코드",
    "profile.tab_password": "이메일 로그인",
    "profile.tab_key": "인증 키",
    "profile.tab_guest": "계정 없이 사용",
    "profile.qr_desc": "스마트폰으로 QR 코드를 스캔하거나 아래 링크에서 Stremio 계정을 연결하세요.",
    "profile.qr_waiting": "승인 대기 중…",
    "profile.email_placeholder": "Stremio 이메일",
    "profile.password_placeholder": "비밀번호",
    "profile.authkey_placeholder": "Stremio 인증 키 붙여넣기…",
    "profile.guest_desc": "Stremio 로그인 없이 로컬 프로필로 사용합니다. 애드온을 직접 추가할 수 있습니다.",
    "profile.pin_optional": "4자리 비밀번호 (선택)",
    "profile.share_addons": "설치한 애드온을 다른 프로필과 공유",
    "profile.connect": "프로필 만들기",
    "profile.connecting": "연결 중…",
    "profile.wizard_badge": "처음 설정",
    "profile.wizard_welcome": "{name} 환영합니다",
    "profile.wizard_desc": "시네빔 Q에 최적화된 화질 선택 및 화면 설정을 맞춰보세요.",
    "profile.wizard_finish": "시청 시작하기",
    "profile.wizard_verifying": "키 확인 중…",
    "profile.pref_best": "최고 화질 (4K / HDR10)",
    "profile.pref_balanced": "균형 (1080p~4K, 적당한 용량)",
    "profile.pref_fast": "빠른 재생 (가볍고 즉시 시작)",
    "profile.color_label": "프로필 색상",

    // 설정
    "settings.title": "설정",
    "settings.tab_playback": "재생 및 자막",
    "settings.tab_appearance": "화면 및 언어",
    "settings.tab_system": "프로필 및 기기 정보",
    "settings.app_lang_title": "앱 언어",
    "settings.app_lang_desc": "앱 전체 화면의 언어를 한국어 또는 영어로 즉시 변경합니다",
    "settings.codec_safe_title": "webOS 코덱 안전 스트림 우선 선택",
    "settings.codec_safe_desc": "LG 시네빔 Q에서 잘 재생되는 H.264/HEVC · AAC/AC-3/E-AC-3 · HDR10을 우선 선택하고 DTS/TrueHD/돌비 비전 전용 파일은 피합니다",
    "settings.stream_pref_title": "화질 선호도",
    "settings.stream_pref_desc": "어려운 용어 없이 원하는 화질 기준으로 스트림을 정렬합니다",
    "settings.stream_order_title": "스트림 정렬 순서",
    "settings.stream_order_desc": "정확한 회차, 캐시된 디브리드, 호환 코덱을 항상 먼저 고릅니다",
    "settings.order_quality_size": "캐시 → 고화질 → 큰 용량순",
    "settings.order_size_quality": "캐시 → 큰 용량 → 고화질순",
    "settings.order_quality_smallest": "캐시 → 고화질 → 작은 용량순",
    "settings.order_addon": "캐시 → 애드온 순서대로",
    "settings.autoplay_title": "바로 재생 및 자동 전환",
    "settings.autoplay_desc": "재생 버튼을 누르면 최적 스트림을 바로 시작하고, 오류가 나면 자동으로 다음 스트림으로 바꿉니다",
    "settings.autoswitch_title": "심한 버퍼링 시 자동 스트림 전환",
    "settings.autoswitch_desc": "45초 안에 버퍼링이 3번 발생하면 다음 스트림으로 자동 전환합니다",
    "settings.audio_langs_title": "선호 오디오 언어",
    "settings.audio_langs_desc": "우선순위에 따라 오디오 언어를 선택하세요",
    "settings.audio_dub_title": "더빙 및 원어 선호 설정",
    "settings.audio_dub_desc": "오디오 트랙이 여러 개일 때 원어 또는 선호 더빙 중 선택합니다",
    "settings.dub_original": "원어 오디오 우선 (자동)",
    "settings.dub_preferred": "선호 언어 / 더빙 우선",
    "settings.dub_none": "설정 안 함 (파일 기본값)",
    "settings.sub_langs_title": "선호 자막 언어",
    "settings.sub_langs_desc": "#1 순서대로 자동 불러오며, 플레이어 자막 목록에도 선택한 언어만 표시됩니다",
    "settings.autosync_title": "자막 자동 싱크",
    "settings.autosync_desc": "해시 일치 기준 자막과 비교해 외부 자막 타이밍을 자동으로 맞춥니다",
    "settings.reject_subs_title": "제외할 자막 키워드",
    "settings.reject_subs_desc": "쉼표로 구분된 단어가 포함된 원치 않는 자막을 건너뜁니다",
    "settings.sub_pos_title": "자막 세로 위치",
    "settings.sub_pos_desc": "0% = 화면 맨 위, 100% = 화면 맨 아래",
    "settings.sub_color_title": "자막 색상",
    "settings.sub_color_desc": "프로젝터 시청 시 잘 보이는 색상을 선택하세요",
    "settings.sub_size_title": "자막 크기",
    "settings.sub_size_desc": "편하게 읽을 수 있도록 자막 글자 크기를 조절합니다",
    "settings.skip_intro_binge_title": "연속 시청 시 오프닝 자동 건너뛰기",
    "settings.skip_intro_binge_desc": "다음 화로 넘어갈 때 오프닝을 자동으로 건너뜁니다",
    "settings.skip_intro_always_title": "항상 오프닝 자동 건너뛰기",
    "settings.skip_intro_always_desc": "첫 회차를 볼 때도 오프닝을 자동으로 건너뜁니다",
    "settings.skip_intro_mode_title": "오프닝 자동 건너뛰기 기준",
    "settings.skip_intro_mode_desc": "검증된 IntroDB 정보만 사용할지, 자동 감지도 포함할지 선택합니다",
    "settings.skip_outro_binge_title": "연속 시청 시 엔딩 자동 건너뛰기",
    "settings.skip_outro_binge_desc": "연속 시청 중 엔딩 크레딧이 시작되면 다음 화로 자동 이동합니다",
    "settings.skip_outro_always_title": "항상 엔딩 자동 건너뛰기",
    "settings.skip_outro_always_desc": "첫 회차에서도 엔딩 크레딧이 시작되면 다음 화로 이동합니다",
    "settings.skip_outro_mode_title": "엔딩 자동 건너뛰기 기준",
    "settings.skip_outro_mode_desc": "검증된 IntroDB 정보만 사용할지, 자동 감지도 포함할지 선택합니다",
    "settings.skip_mode_verified": "검증된 정보만 (IntroDB)",
    "settings.skip_mode_auto": "검증된 정보 + 자동 감지",
    "settings.oled_title": "OLED 리얼 블랙 모드",
    "settings.oled_desc": "어두운 방에서 시청할 때 눈부심을 줄이는 완전한 검은색 배경",
    "settings.hero_title": "홈 상단 추천 배너",
    "settings.hero_desc": "홈 화면 맨 위 큰 배너에 표시할 내용을 선택하거나 숨깁니다",
    "settings.hero_cinemeta": "인기 콘텐츠 (Cinemeta)",
    "settings.hero_anime": "애니 편성표 (오늘 방영)",
    "settings.hero_off": "끄기 (배너 숨김)",
    "settings.ratings_title": "평점 표시",
    "settings.ratings_desc": "포스터와 상세 화면에 표시할 평점을 선택합니다",
    "settings.ratings_off": "끄기 (평점 모두 숨김)",
    "settings.ratings_imdb": "IMDb만 표시",
    "settings.ratings_both": "IMDb + 레터박스드",
    "settings.ratings_all": "모든 평점 표시",
    "settings.tmdb_title": "TMDB API 키 (선택)",
    "settings.tmdb_desc": "한국어 제목, 줄거리, 출연진 사진, 포스터 정보를 불러옵니다",
    "settings.tmdb_placeholder": "TMDB API 키 입력…",
    "settings.mdblist_title": "MDBList API 키 (선택)",
    "settings.mdblist_desc": "Letterboxd, Trakt, 로튼 토마토 등 추가 평점을 표시합니다",
    "settings.meta_lang_title": "메타데이터 언어",
    "settings.meta_lang_desc": "TMDB 제목, 줄거리 및 출연진 정보에 사용할 언어",
    "settings.ui_scale_title": "UI 크기 (배율)",
    "settings.ui_scale_desc": "텍스트, 앱 및 기타 항목의 크기를 변경합니다",
    "settings.ui_scale_recommended": "100% (권장)",
    "settings.mdblist_placeholder": "MDBList API 키 입력…",
    "settings.profile_name_title": "프로필 이름",
    "settings.profile_name_desc": "현재 사용 중인 프로필의 이름을 바꿉니다",
    "settings.platform_title": "기기 및 버전 정보",
    "settings.check_updates": "업데이트 확인",
    "settings.update_available": "새 버전이 있습니다: v{version} (GitHub Releases)",
    "settings.update_latest": "최신 버전입니다 (v{version})",
    "settings.update_err": "지금은 GitHub에 연결할 수 없습니다",
    "settings.update_toast": "새 업데이트 v{version} — 설정 → 프로필 및 기기 정보에서 확인하세요",
    "settings.luna_active": "Luna 프록시 활성",
    "settings.browser_mode": "브라우저 모드",
    "settings.devmode_title": "개발자 모드 연장 안내",
    "settings.devmode_desc": "사이드로드한 앱이 지워지지 않도록 LG 개발자 모드 시간이 0시간이 되기 전에 연장해 주세요.",
    "settings.delete_profile_title": "이 프로필 삭제",
    "settings.delete_profile_desc": "이 기기에 저장된 프로필 설정과 기록을 삭제합니다",
    "settings.delete_profile_btn": "프로필 삭제",
} as const;

const EN_STANDARD = {
  "p2p.off_label": "P2P OFF · Direct Only",
  "p2p.on_label": "P2P ON · Torrent Enabled",
  "p2p.setting_title": "P2P / Torrent Streaming",
  "p2p.setting_desc": "Recommended on webOS: keep P2P off to show only direct HTTP / Debrid streams",
  "sources.empty_p2p_hint": "P2P is currently off. Turn on P2P above to check torrent streams.",
  "settings.server_url_title": "External Streaming Server URL (Optional)",
  "settings.server_url_desc": "Only needed if P2P is enabled and you run Stremio Server on another device on your LAN",
  "settings.platform_desc": "Alder for webOS v{version} · Target: LG CineBeam Q (HU710PB-GL, webOS 6.0 / Chromium 79)",
} as const;

const EN_NOP2P = {
  "settings.direct_only_title": "Direct HTTP/HTTPS Streams Only",
  "settings.direct_only_desc": "This edition ships without any peer-to-peer streaming engine or settings",
  "settings.direct_only_badge": "Direct Only",
  "settings.platform_desc": "Alder Direct for webOS v{version} · Target: LG CineBeam Q (HU710PB-GL, webOS 6.0 / Chromium 79)",
} as const;

const KO_STANDARD = {
  "p2p.off_label": "P2P 꺼짐 · 직접 스트림만",
  "p2p.on_label": "P2P 켜짐 · 토렌트 허용",
  "p2p.setting_title": "P2P / 토렌트 스트리밍",
  "p2p.setting_desc": "webOS 권장: P2P를 꺼두면 안정적인 직접 HTTP / 디브리드 스트림만 표시합니다",
  "sources.empty_p2p_hint": "현재 P2P가 꺼져 있습니다. 토렌트 스트림도 보려면 위에서 P2P를 켜주세요.",
  "settings.server_url_title": "외부 스트리밍 서버 주소 (선택)",
  "settings.server_url_desc": "P2P를 켜고 다른 PC/NAS에서 Stremio 서버를 돌릴 때만 필요합니다",
  "settings.platform_desc": "Alder webOS v{version} · 대상 기기: LG 시네빔 Q (HU710PB-GL, webOS 6.0 / Chromium 79)",
} as const;

const KO_NOP2P = {
  "settings.direct_only_title": "직접 HTTP/HTTPS 스트림 전용",
  "settings.direct_only_desc": "이 버전은 안전한 시청을 위해 직접 스트림만 지원하며, 관련 설정이 아예 포함되지 않습니다",
  "settings.direct_only_badge": "직접 스트림 전용",
  "settings.platform_desc": "Alder Direct webOS v{version} · 대상 기기: LG 시네빔 Q (HU710PB-GL, webOS 6.0 / Chromium 79)",
} as const;

export const TRANSLATIONS: Record<"en" | "ko", Record<string, string>> = {
  en: __NO_P2P__ ? { ...EN_COMMON, ...EN_NOP2P } : { ...EN_COMMON, ...EN_STANDARD },
  ko: __NO_P2P__ ? { ...KO_COMMON, ...KO_NOP2P } : { ...KO_COMMON, ...KO_STANDARD },
};

export type TranslationKey =
  | keyof typeof EN_COMMON
  | keyof typeof EN_STANDARD
  | keyof typeof EN_NOP2P;

const GENRE_KO: Record<string, string> = {
  all: "전체",
  action: "액션",
  adventure: "어드벤처",
  animation: "애니메이션",
  anime: "애니메이션",
  biography: "전기",
  comedy: "코미디",
  crime: "범죄",
  documentary: "다큐멘터리",
  drama: "드라마",
  family: "가족",
  fantasy: "판타지",
  "film-noir": "누아르",
  history: "역사",
  horror: "공포",
  music: "음악",
  musical: "뮤지컬",
  mystery: "미스터리",
  news: "뉴스",
  reality: "리얼리티",
  "reality-tv": "리얼리티",
  romance: "로맨스",
  "sci-fi": "SF",
  "science fiction": "SF",
  short: "단편",
  sport: "스포츠",
  sports: "스포츠",
  talk: "토크쇼",
  "talk-show": "토크쇼",
  thriller: "스릴러",
  war: "전쟁",
  western: "서부",
};

export function translateGenre(genre: string, lang: AppLang): string {
  if (lang !== "ko") return genre;
  return GENRE_KO[genre.trim().toLowerCase()] || genre;
}

export function translateCatalogTitle(title: string, lang: AppLang): string {
  if (lang !== "ko") return title;
  const trimmed = title.trim();
  const exact: Record<string, string> = {
    "Popular": "인기",
    "Top": "인기",
    "Featured": "추천",
    "New": "신작",
    "Popular Movies": "인기 영화",
    "Popular Series": "인기 시리즈",
    "New Movies": "신작 영화",
    "New Series": "신작 시리즈",
    "Top Movies": "인기 영화",
    "Top Series": "인기 시리즈",
    "Airing Today": "오늘 방영 애니",
    "Popular Airing This Season": "이번 분기 인기 애니",
    "Continue Watching": "이어서 보기",
  };
  if (exact[trimmed]) return exact[trimmed];
  return trimmed
    .replace(/\bPopular\b/gi, "인기")
    .replace(/\bFeatured\b/gi, "추천")
    .replace(/\bNew\b/gi, "신작")
    .replace(/\bMovies\b/gi, "영화")
    .replace(/\bFilms\b/gi, "영화")
    .replace(/\bSeries\b/gi, "시리즈")
    .replace(/\bmovie\b/gi, "영화")
    .replace(/\bseries\b/gi, "시리즈");
}

export function formatLocalizedClock(d: Date, lang: AppLang): string {
  let h = d.getHours();
  const m = d.getMinutes();
  const isPm = h >= 12;
  h = h % 12;
  if (h === 0) h = 12;
  const mm = String(m).padStart(2, "0");
  if (lang === "ko") {
    return `${isPm ? "오후" : "오전"} ${h}:${mm}`;
  }
  return `${h}:${mm} ${isPm ? "PM" : "AM"}`;
}

export function formatMessage(
  lang: AppLang,
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
  let out: string = dict[key] ?? TRANSLATIONS.en[key] ?? key;
  if (vars) {
    const keys = Object.keys(vars);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      out = out.split(`{${k}}`).join(String(vars[k]));
    }
  }
  return out;
}

interface I18nContextValue {
  lang: AppLang;
  setLang: (next: AppLang) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  tGenre: (genre: string) => string;
  tCatalogTitle: (title: string) => string;
  tLangName: (codeOrName: string) => string;
  formatClock: (d: Date) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  setLang: () => {},
  t: (k, v) => formatMessage("en", k, v),
  tGenre: (g) => g,
  tCatalogTitle: (title) => title,
  tLangName: (c) => c,
  formatClock: (d) => formatLocalizedClock(d, "en"),
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLang>(() => detectDefaultAppLang());

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    saveAppLang(next);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => formatMessage(lang, key, vars),
    [lang]
  );

  const tGenre = useCallback((genre: string) => translateGenre(genre, lang), [lang]);
  const tCatalogTitle = useCallback((title: string) => translateCatalogTitle(title, lang), [lang]);
  const tLangName = useCallback(
    (codeOrName: string) => {
      const found = findWorldLang(codeOrName);
      if (found) return getLanguageDisplayName(found, lang);
      return codeOrName;
    },
    [lang]
  );
  const formatClock = useCallback((d: Date) => formatLocalizedClock(d, lang), [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang, t, tGenre, tCatalogTitle, tLangName, formatClock }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
