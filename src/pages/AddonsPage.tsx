import React, { useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useI18n } from "../services/i18n";
import { fetchAddonManifest, setAddons } from "../services/stremio";
import type { Profile, StremioAddon } from "../services/types";

interface Props {
  profile: Profile;
  addons: StremioAddon[];
  onAddonsUpdated: (next: StremioAddon[]) => void;
}

export const AddonsPage: React.FC<Props> = ({ profile, addons, onAddonsUpdated }) => {
  const { t } = useI18n();
  const [urlInput, setUrlInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const persist = async (next: StremioAddon[]) => {
    onAddonsUpdated(next);
    if (profile.authKey) {
      await setAddons(profile.authKey, next);
    }
  };

  const handleInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim().replace(/^stremio:\/\//i, "https://");
    if (!raw) return;
    setError("");
    setBusy(true);
    try {
      const addon = await fetchAddonManifest(raw);
      const filtered = addons.filter((a) => a.transportUrl !== addon.transportUrl);
      await persist([...filtered, addon]);
      setUrlInput("");
    } catch (err: any) {
      setError(err.message || t("addons.load_error"));
    } finally {
      setBusy(false);
    }
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= addons.length) return;
    const copy = [...addons];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    await persist(copy);
  };

  const remove = async (idx: number) => {
    const copy = addons.filter((_, i) => i !== idx);
    await persist(copy);
  };

  return (
    <div className="page-pad">
      <h1 className="page-heading">{t("addons.title")}</h1>
      <p style={{ color: "var(--text-muted)", marginTop: -10, marginBottom: 22, fontSize: 14 }}>
        {t("addons.desc")}
      </p>

      <form onSubmit={handleInstall} style={{ display: "flex", maxWidth: 680, marginBottom: 22 }}>
        <input
          className="input-field"
          style={{ flex: 1, marginRight: 10 }}
          placeholder={t("addons.placeholder")}
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
        />
        <button className="btn-primary" type="submit" disabled={busy}>
          <Plus size={16} /> {busy ? t("addons.installing") : t("addons.install")}
        </button>
      </form>
      {error && <div style={{ color: "#f87171", marginBottom: 14 }}>{error}</div>}

      <div style={{ display: "flex", flexDirection: "column", maxWidth: 880 }}>
        {addons.map((a, idx) => {
          const configurable = a.manifest.behaviorHints?.configurable;
          const configUrl = a.transportUrl.replace(/\/manifest\.json$/i, "/configure");
          return (
            <div
              key={a.transportUrl}
              className="settings-section"
              style={{ marginBottom: 10, display: "flex", alignItems: "center", justifyContent: "space-between" }}
            >
              <div style={{ marginRight: 16 }}>
                <div style={{ fontWeight: 600, fontSize: 15 }}>
                  {a.manifest.name}{" "}
                  <span style={{ fontSize: 12, color: "var(--text-dim)" }}>v{a.manifest.version || "1.0"}</span>
                </div>
                {a.manifest.description && (
                  <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 2 }}>
                    {a.manifest.description}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center" }}>
                {configurable && (
                  <a
                    href={configUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary"
                    style={{ padding: "6px 12px", fontSize: 12.5, textDecoration: "none", marginRight: 6 }}
                  >
                    <ExternalLink size={13} style={{ marginRight: 4 }} /> {t("addons.configure")}
                  </a>
                )}
                <button
                  className="nav-btn"
                  title={t("common.move_up")}
                  style={{ marginRight: 6 }}
                  onClick={() => move(idx, -1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  className="nav-btn"
                  title={t("common.move_down")}
                  style={{ marginRight: 6 }}
                  onClick={() => move(idx, 1)}
                >
                  <ArrowDown size={16} />
                </button>
                {!a.flags?.protected && (
                  <button className="nav-btn" title={t("addons.uninstall")} onClick={() => remove(idx)}>
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
