import React, { useEffect, useState } from "react";
import { Puzzle, Search, Settings } from "lucide-react";
import { useI18n } from "../services/i18n";
import type { Profile } from "../services/types";

export type NavTab =
  | "home"
  | "movies"
  | "shows"
  | "library"
  | "discover"
  | "anime"
  | "search"
  | "addons"
  | "settings";

interface Props {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  profile: Profile;
  onSwitchProfile: () => void;
  autoHide?: boolean;
}

function formatClock(now: Date): string {
  const hh = now.getHours();
  const mm = now.getMinutes();
  return `${hh < 10 ? "0" : ""}${hh}:${mm < 10 ? "0" : ""}${mm}`;
}

export const TopBar: React.FC<Props> = ({
  activeTab,
  onSelectTab,
  profile,
  onSwitchProfile,
}) => {
  const { t } = useI18n();
  const [clock, setClock] = useState<string>(() => formatClock(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(formatClock(new Date()));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const tabs: Array<{ id: NavTab; label: string }> = [
    { id: "home", label: t("nav.home") },
    { id: "movies", label: t("nav.movies") },
    { id: "shows", label: t("nav.shows") },
    { id: "library", label: t("nav.library") },
    { id: "discover", label: t("nav.discover") },
    { id: "anime", label: t("nav.anime") },
  ];

  const switchLabel = t("nav.switch_profile", { name: profile.name });

  return (
    <header className="top-bar" role="navigation" aria-label="Alder">
      <div className="top-bar-brand">Alder</div>

      <nav className="top-bar-tabs">
        {tabs.map((it) => (
          <button
            key={it.id}
            type="button"
            className={`top-bar-tab ${activeTab === it.id ? "active" : ""}`}
            aria-current={activeTab === it.id ? "page" : undefined}
            onClick={() => onSelectTab(it.id)}
          >
            <span>{it.label}</span>
            {activeTab === it.id && <span className="top-bar-underline" />}
          </button>
        ))}
      </nav>

      <div className="top-bar-spacer" />

      <div className="top-bar-actions">
        <button
          type="button"
          className={`top-bar-icon-btn ${activeTab === "search" ? "active" : ""}`}
          title={t("nav.search")}
          aria-label={t("nav.search")}
          onClick={() => onSelectTab("search")}
        >
          <Search size={19} />
        </button>
        <button
          type="button"
          className={`top-bar-icon-btn ${activeTab === "addons" ? "active" : ""}`}
          title={t("nav.addons")}
          aria-label={t("nav.addons")}
          onClick={() => onSelectTab("addons")}
        >
          <Puzzle size={19} />
        </button>
        <button
          type="button"
          className={`top-bar-icon-btn ${activeTab === "settings" ? "active" : ""}`}
          title={t("nav.settings")}
          aria-label={t("nav.settings")}
          onClick={() => onSelectTab("settings")}
        >
          <Settings size={19} />
        </button>
        <button
          type="button"
          className="profile-dot top-bar-avatar"
          style={{ background: profile.color, border: "none" }}
          title={switchLabel}
          aria-label={switchLabel}
          onClick={onSwitchProfile}
        >
          {profile.name.slice(0, 1).toUpperCase()}
        </button>
        <span className="top-bar-clock" aria-hidden="true">
          {clock}
        </span>
      </div>
    </header>
  );
};
