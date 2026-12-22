import React from "react";
import {
  Bookmark,
  CalendarDays,
  Compass,
  Home,
  Puzzle,
  Search,
  Settings,
} from "lucide-react";
import { useI18n } from "../services/i18n";
import type { Profile } from "../services/types";

export type NavTab =
  | "home"
  | "discover"
  | "anime"
  | "library"
  | "search"
  | "addons"
  | "settings";

interface Props {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  profile: Profile;
  onSwitchProfile: () => void;
  autoHide: boolean;
}

export const NavRail: React.FC<Props> = ({
  activeTab,
  onSelectTab,
  profile,
  onSwitchProfile,
  autoHide,
}) => {
  const { t } = useI18n();
  const items: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: "home", label: t("nav.home"), icon: <Home size={20} /> },
    { id: "discover", label: t("nav.discover"), icon: <Compass size={20} /> },
    { id: "anime", label: t("nav.anime"), icon: <CalendarDays size={20} /> },
    { id: "library", label: t("nav.library"), icon: <Bookmark size={20} /> },
    { id: "search", label: t("nav.search"), icon: <Search size={20} /> },
    { id: "addons", label: t("nav.addons"), icon: <Puzzle size={20} /> },
    { id: "settings", label: t("nav.settings"), icon: <Settings size={20} /> },
  ];

  const switchLabel = t("nav.switch_profile", { name: profile.name });

  return (
    <aside className={`nav-rail ${autoHide ? "auto-hide" : ""}`}>
      <div className="nav-logo" title="Alder webOS">
        A
      </div>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className={`nav-btn ${activeTab === it.id ? "active" : ""}`}
          title={it.label}
          aria-label={it.label}
          onClick={() => onSelectTab(it.id)}
        >
          {it.icon}
        </button>
      ))}
      <div className="nav-spacer" />
      <button
        type="button"
        className="profile-dot"
        style={{ background: profile.color, border: "none" }}
        title={switchLabel}
        aria-label={switchLabel}
        onClick={onSwitchProfile}
      >
        {profile.name.slice(0, 1).toUpperCase()}
      </button>
    </aside>
  );
};
