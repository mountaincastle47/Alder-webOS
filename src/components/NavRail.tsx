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
  const items: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: "home", label: "Home", icon: <Home size={20} /> },
    { id: "discover", label: "Discover", icon: <Compass size={20} /> },
    { id: "anime", label: "Anime Schedule", icon: <CalendarDays size={20} /> },
    { id: "library", label: "My Alder", icon: <Bookmark size={20} /> },
    { id: "search", label: "Search", icon: <Search size={20} /> },
    { id: "addons", label: "Addons", icon: <Puzzle size={20} /> },
    { id: "settings", label: "Settings", icon: <Settings size={20} /> },
  ];

  return (
    <aside className={`nav-rail ${autoHide ? "auto-hide" : ""}`}>
      <div className="nav-logo" title="Alder for webOS">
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
        title={`${profile.name} — Switch Profile`}
        aria-label={`Switch profile (${profile.name})`}
        onClick={onSwitchProfile}
      >
        {profile.name.slice(0, 1).toUpperCase()}
      </button>
    </aside>
  );
};
