import React, { useMemo, useState } from "react";
import { Search as SearchIcon, X } from "lucide-react";
import { PosterCard } from "../components/PosterCard";
import { useI18n } from "../services/i18n";
import { addRecentSearch, getRecentSearches } from "../services/profiles";
import { fetchCatalog } from "../services/stremio";
import type { MetaPreview, StremioAddon } from "../services/types";

export interface SearchState {
  query: string;
  results: MetaPreview[];
  typeFilter: "all" | "movie" | "series";
}

interface Props {
  profileId: string;
  addons: StremioAddon[];
  hideRatings?: boolean;
  posterRatings?: boolean;
  rpdbApiKey?: string;
  state: SearchState;
  onChangeState: (next: SearchState) => void;
  onOpenDetails: (item: MetaPreview) => void;
  onPlayNow: (item: MetaPreview) => void;
}

export const SearchPage: React.FC<Props> = ({
  profileId,
  addons,
  hideRatings,
  posterRatings,
  rpdbApiKey,
  state,
  onChangeState,
  onOpenDetails,
  onPlayNow,
}) => {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => getRecentSearches(profileId));

  const runSearch = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setRecent(addRecentSearch(profileId, trimmed));
    try {
      const searchable = addons.flatMap((addon) =>
        (addon.manifest.catalogs || [])
          .filter((c) => c.extra?.some((e) => e.name === "search"))
          .map((c) => ({ addon, catalog: c }))
      );

      const targets =
        searchable.length > 0
          ? searchable
          : addons
              .filter((a) => a.manifest.id === "com.linvo.cinemeta")
              .flatMap((addon) => [
                { addon, catalog: { type: "movie", id: "top" } },
                { addon, catalog: { type: "series", id: "top" } },
              ]);

      const settled = await Promise.allSettled(
        targets.map(({ addon, catalog }) =>
          fetchCatalog(addon, catalog.type, catalog.id, { search: trimmed })
        )
      );

      const seen = new Set<string>();
      const merged: MetaPreview[] = [];
      for (const r of settled) {
        if (r.status === "fulfilled") {
          for (const item of r.value) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
        }
      }
      onChangeState({ ...state, query: q, results: merged });
    } finally {
      setLoading(false);
    }
  };

  const counts = useMemo(() => {
    let movies = 0;
    let series = 0;
    for (const item of state.results) {
      if (item.type === "movie") movies++;
      else if (item.type === "series") series++;
    }
    return { all: state.results.length, movie: movies, series };
  }, [state.results]);

  const filtered = useMemo(() => {
    if (state.typeFilter === "all") return state.results;
    return state.results.filter((it) => it.type === state.typeFilter);
  }, [state.results, state.typeFilter]);

  return (
    <div className="page-pad">
      <h1 className="page-heading">{t("search.title")}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch(state.query);
        }}
        style={{ display: "flex", maxWidth: 640, marginBottom: 18 }}
      >
        <div style={{ position: "relative", flex: 1, marginRight: 10 }}>
          <SearchIcon
            size={18}
            style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", opacity: 0.5 }}
          />
          <input
            className="input-field"
            style={{ width: "100%", paddingLeft: 42, paddingRight: 36, fontSize: 15 }}
            placeholder={t("search.placeholder")}
            value={state.query}
            onChange={(e) => onChangeState({ ...state, query: e.target.value })}
            autoFocus={!state.results.length}
          />
          {state.query && (
            <button
              type="button"
              onClick={() => onChangeState({ query: "", results: [], typeFilter: "all" })}
              title={t("common.clear_search")}
              style={{
                position: "absolute",
                right: 10,
                top: "50%",
                transform: "translateY(-50%)",
                background: "transparent",
                border: "none",
                color: "var(--text-muted)",
                cursor: "pointer",
                padding: 2,
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <button className="btn-primary" type="submit" disabled={loading}>
          {loading ? t("search.searching") : t("common.search")}
        </button>
      </form>

      {state.results.length > 0 && (
        <div className="settings-tabs" style={{ marginBottom: 22 }}>
          {(
            [
              { id: "all", label: t("search.all_count", { count: counts.all }) },
              { id: "movie", label: t("search.films_count", { count: counts.movie }) },
              { id: "series", label: t("search.series_count", { count: counts.series }) },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              className={`tab-btn ${state.typeFilter === f.id ? "active" : ""}`}
              onClick={() => onChangeState({ ...state, typeFilter: f.id })}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {recent.length > 0 && state.results.length === 0 && (
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 8 }}>
            {t("search.recent")}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap" }}>
            {recent.map((r) => (
              <button
                key={r}
                className="badge-chip"
                style={{ cursor: "pointer", marginRight: 8, marginBottom: 8 }}
                onClick={() => {
                  onChangeState({ ...state, query: r });
                  runSearch(r);
                }}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      )}

      {filtered.length > 0 ? (
        <div style={{ display: "flex", flexWrap: "wrap" }}>
          {filtered.map((item) => (
            <div key={item.id} style={{ marginRight: 20, marginBottom: 20 }}>
              <PosterCard
                item={item}
                hideRatings={hideRatings}
                posterRatings={posterRatings}
                rpdbApiKey={rpdbApiKey}
                onOpen={onOpenDetails}
                onPlay={onPlayNow}
              />
            </div>
          ))}
        </div>
      ) : (
        !loading &&
        state.query && (
          <div style={{ color: "var(--text-muted)", paddingTop: 24 }}>
            {t("search.empty", { query: state.query })}
          </div>
        )
      )}
    </div>
  );
};
