import React, { useCallback, useEffect, useState } from "react";
import { Info, ListFilter, Play, Star, X } from "lucide-react";
import { PosterCard } from "../components/PosterCard";
import { useI18n } from "../services/i18n";
import type { MetaPreview } from "../services/types";

export interface CatalogRail {
  title: string;
  items: MetaPreview[];
}

interface Props {
  heading?: string;
  hero: MetaPreview | null;
  heroItems?: MetaPreview[];
  hideHero?: boolean;
  hideRatings?: boolean;
  posterRatings?: boolean;
  rpdbApiKey?: string;
  continueWatching: MetaPreview[];
  rails: CatalogRail[];
  loading: boolean;
  onOpenDetails: (item: MetaPreview) => void;
  onPlayNow: (item: MetaPreview) => void;
  onShowSources: (item: MetaPreview) => void;
  onRemoveContinue?: (item: MetaPreview) => void;
  onContinueMenu?: (item: MetaPreview) => void;
}

export const HomePage: React.FC<Props> = ({
  heading,
  hero,
  hideHero,
  hideRatings,
  posterRatings,
  rpdbApiKey,
  continueWatching,
  rails,
  loading,
  onOpenDetails,
  onPlayNow,
  onShowSources,
  onRemoveContinue,
  onContinueMenu,
}) => {
  const { lang, t, tGenre, tCatalogTitle } = useI18n();
  const fmtRuntime = (rt?: string) => (rt && lang === "ko" ? rt.replace(/\s*min(?:utes?|s)?\b/gi, "분") : rt);

  const firstItem = continueWatching[0] || (rails[0] && rails[0].items[0]) || hero || null;
  const [focusedItem, setFocusedItem] = useState<MetaPreview | null>(firstItem);
  const [backdropUrl, setBackdropUrl] = useState<string | undefined>(
    firstItem ? firstItem.background || firstItem.poster : undefined
  );

  useEffect(() => {
    setFocusedItem((prev) => {
      if (prev) {
        const stillInCw = continueWatching.some((x) => x.id === prev.id);
        const stillInRails = rails.some((r) => r.items.some((x) => x.id === prev.id));
        if (stillInCw || stillInRails) return prev;
      }
      return firstItem;
    });
  }, [heading, firstItem?.id, continueWatching.length, rails.length]);

  const activeHero = hideHero ? null : focusedItem || firstItem;
  const desiredBackdrop = activeHero ? activeHero.background || activeHero.poster : undefined;

  // Debounce backdrop image decode by 220ms so rapid D-pad holds stay silky smooth on TV SoCs
  useEffect(() => {
    if (!desiredBackdrop) {
      setBackdropUrl(undefined);
      return;
    }
    const id = window.setTimeout(() => {
      setBackdropUrl(desiredBackdrop);
    }, 220);
    return () => window.clearTimeout(id);
  }, [desiredBackdrop]);

  const handleFocusItem = useCallback((item: MetaPreview) => {
    setFocusedItem(item);
  }, []);

  const hasAnyCards = continueWatching.length > 0 || rails.some((r) => r.items.length > 0);

  return (
    <div className="browse-stage-root">
      {!hideHero && (
        <div className="browse-backdrop" aria-hidden="true">
          {backdropUrl && (
            <img
              className="browse-backdrop-img"
              src={backdropUrl}
              alt=""
              decoding="async"
            />
          )}
          <div className="browse-backdrop-shade" />
        </div>
      )}

      {activeHero ? (
        <section className="browse-hero">
          <div className="hero-info">
            {heading && <div className="hero-kicker">{heading}</div>}
            <div className="hero-brand-slot">
              {activeHero.logo ? (
                <img className="hero-logo" src={activeHero.logo} alt={activeHero.name} decoding="async" />
              ) : (
                <h1 className="hero-title">{activeHero.name}</h1>
              )}
            </div>
            <div className="hero-meta">
              {activeHero.releaseInfo && <span>{activeHero.releaseInfo}</span>}
              {activeHero.runtime && <span>· {fmtRuntime(activeHero.runtime)}</span>}
              {!hideRatings && activeHero.imdbRating && (
                <span className="rating-pill">
                  <Star size={12} fill="#F3D9B1" color="#F3D9B1" /> IMDb {activeHero.imdbRating}
                </span>
              )}
              {activeHero.genres &&
                activeHero.genres.slice(0, 3).map((g) => (
                  <span key={g} className="badge-chip">
                    {tGenre(g)}
                  </span>
                ))}
            </div>
            <p className="hero-desc">
              {activeHero.description
                ? activeHero.description.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")
                : "\u00A0"}
            </p>
            <div className="btn-row">
              <button type="button" className="btn-primary" onClick={() => onPlayNow(activeHero)}>
                <Play size={15} fill="currentColor" />
                {activeHero._progress ? t("common.resume") : t("common.play")}
              </button>
              <button type="button" className="btn-secondary" onClick={() => onShowSources(activeHero)}>
                <ListFilter size={15} /> {t("common.sources")}
              </button>
              <button type="button" className="btn-secondary" onClick={() => onOpenDetails(activeHero)}>
                <Info size={15} /> {t("common.details")}
              </button>
              {activeHero._progress && onRemoveContinue && (
                <button type="button" className="btn-secondary" onClick={() => onRemoveContinue(activeHero)}>
                  <X size={15} /> {t("cw.remove")}
                </button>
              )}
              <span className="browse-hero-hint">{t("home.ok_to_open")}</span>
            </div>
          </div>
        </section>
      ) : (
        <div style={{ padding: "96px 56px 12px", position: "relative", zIndex: 2 }}>
          <h1 className="page-heading">{heading || t("nav.home")}</h1>
        </div>
      )}

      <CatalogRailsSection
        continueWatching={continueWatching}
        rails={rails}
        loading={loading}
        hasAnyCards={hasAnyCards}
        hideRatings={hideRatings}
        posterRatings={posterRatings}
        rpdbApiKey={rpdbApiKey}
        onFocusItem={handleFocusItem}
        onOpenDetails={onOpenDetails}
        onPlayNow={onPlayNow}
        onShowSources={onShowSources}
        onRemoveContinue={onRemoveContinue}
        onContinueMenu={onContinueMenu}
        t={t}
        tCatalogTitle={tCatalogTitle}
      />
    </div>
  );
};

interface RailsSectionProps {
  continueWatching: MetaPreview[];
  rails: CatalogRail[];
  loading: boolean;
  hasAnyCards: boolean;
  hideRatings?: boolean;
  posterRatings?: boolean;
  rpdbApiKey?: string;
  onFocusItem: (item: MetaPreview) => void;
  onOpenDetails: (item: MetaPreview) => void;
  onPlayNow: (item: MetaPreview) => void;
  onShowSources: (item: MetaPreview) => void;
  onRemoveContinue?: (item: MetaPreview) => void;
  onContinueMenu?: (item: MetaPreview) => void;
  t: (k: any, v?: any) => string;
  tCatalogTitle: (title: string) => string;
}

const CatalogRailsSection: React.FC<RailsSectionProps> = React.memo(
  ({
    continueWatching,
    rails,
    loading,
    hasAnyCards,
    hideRatings,
    posterRatings,
    rpdbApiKey,
    onFocusItem,
    onOpenDetails,
    onPlayNow,
    onShowSources,
    onRemoveContinue,
    onContinueMenu,
    t,
    tCatalogTitle,
  }) => (
    <div className="rails-container">
      {loading && !hasAnyCards && (
        <div style={{ color: "var(--text-muted)", padding: "24px 0" }}>
          {t("home.loading_catalogs")}
        </div>
      )}

      {continueWatching.length > 0 && (
        <div>
          <div className="rail-header">
            <h2 className="rail-title">{t("home.continue_watching")}</h2>
          </div>
          <div className="rail-scroll">
            {continueWatching.slice(0, 20).map((item, idx) => (
              <PosterCard
                key={`cw-${item.id}`}
                item={item}
                wide={true}
                autoFocus={idx === 0}
                hideRatings={hideRatings}
                posterRatings={posterRatings}
                rpdbApiKey={rpdbApiKey}
                onFocusItem={onFocusItem}
                onOpen={onOpenDetails}
                onPlay={onPlayNow}
                onLongPress={onContinueMenu || onShowSources}
                onRemoveContinue={onRemoveContinue}
              />
            ))}
          </div>
        </div>
      )}

      {rails.map((rail, rIdx) => (
        <div key={`${rail.title}-${rIdx}`}>
          <div className="rail-header">
            <h2 className="rail-title">{tCatalogTitle(rail.title)}</h2>
          </div>
          <div className="rail-scroll">
            {rail.items.slice(0, 20).map((item, cIdx) => (
              <PosterCard
                key={`${rIdx}-${item.id}`}
                item={item}
                autoFocus={continueWatching.length === 0 && rIdx === 0 && cIdx === 0}
                hideRatings={hideRatings}
                posterRatings={posterRatings}
                rpdbApiKey={rpdbApiKey}
                onFocusItem={onFocusItem}
                onOpen={onOpenDetails}
                onPlay={onPlayNow}
                onLongPress={onShowSources}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
);
