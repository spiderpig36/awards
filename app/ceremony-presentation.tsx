"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Sparkles,
  X,
} from "lucide-react";
import type { Category, Entry } from "@/lib/types";
import { ceremonyPodium, quotePageCount } from "@/lib/podium";
import { useLanguage } from "./language";

const places = ["", "1st place", "2nd place", "3rd place"];
const confettiColors = ["#e9b6ff", "#f7cf76", "#ff9ebf", "#a2eee6", "#c5b9ff"];
const fireworkBursts = [
  { x: 18, y: 30, delay: 0.12, hue: 45 },
  { x: 80, y: 26, delay: 0.68, hue: 285 },
  { x: 65, y: 16, delay: 1.24, hue: 338 },
  { x: 31, y: 51, delay: 1.8, hue: 174 },
  { x: 87, y: 53, delay: 2.36, hue: 44 },
];

/** Renders the looping celebration for the revealed place.
 * @param props.place The revealed place in the category.
 * @returns Decorative fireworks for first place or confetti for the other places.
 */
function Celebration({ place }: { place: number }) {
  if (place === 1) {
    return (
      <div className="stage-celebration stage-fireworks" aria-hidden="true">
        {fireworkBursts.map(({ x, y, delay, hue }) => (
          <div
            className="firework-burst"
            key={x}
            style={
              {
                "--x": `${x}%`,
                "--y": `${y}%`,
                "--delay": `${delay}s`,
                "--hue": hue,
              } as CSSProperties
            }
          >
            {Array.from({ length: 24 }, (_, index) => (
              <span
                key={index}
                style={
                  {
                    "--angle": `${index * 15 + x}deg`,
                    "--distance": `${7 + ((index * 7) % 12)}vmin`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="stage-celebration stage-confetti" aria-hidden="true">
      {Array.from({ length: 76 }, (_, index) => (
        <span
          key={index}
          style={
            {
              "--origin": index % 2 === 0 ? "4%" : "96%",
              "--drift": `${(index % 2 === 0 ? 1 : -1) * (10 + ((index * 29) % 47))}vw`,
              "--height": `${-(28 + ((index * 23) % 59))}vh`,
              "--delay": `${(index * 71) % 1620}ms`,
              "--turn": `${300 + ((index * 61) % 780)}deg`,
              "--color": confettiColors[index % confettiColors.length],
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Starts a revealed clip with sound when allowed and retries muted if necessary.
 * @param video Newly mounted winner video, or null on detachment.
 * @returns Cleanup that stops playback when this result leaves the stage.
 */
function playWinnerVideo(video: HTMLVideoElement | null) {
  if (!video) return;
  void video.play().catch((error: unknown) => {
    if (
      video.isConnected &&
      error instanceof DOMException &&
      error.name === "NotAllowedError"
    ) {
      video.muted = true;
      void video.play().catch(() => {});
    }
  });
  return () => video.pause();
}

type PresentationProps = {
  name: string;
  categories: Category[];
  entries: Entry[];
  trophy: ReactNode;
  onClose: () => void;
};

/** Presents the voting results category by category with host-controlled reveals.
 * @param props Ceremony results, waiting artwork, and presentation controls.
 * @returns Fullscreen-ready ceremony stage.
 */
export function CeremonyPresentation({
  name,
  categories,
  entries,
  trophy,
  onClose,
}: PresentationProps) {
  const { t } = useLanguage();
  const [slide, setSlide] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [entryIndex, setEntryIndex] = useState(0);
  const [textPage, setTextPage] = useState(0);
  const [textPageCount, setTextPageCount] = useState(1);
  const stage = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const fullscreenLabel = fullscreen
    ? t("Exit fullscreen")
    : t("Enter fullscreen");
  const quote = useRef<HTMLQuoteElement>(null);
  const category = categories[slide];
  const podium = useMemo(
    () =>
      ceremonyPodium(
        entries.filter((entry) => entry.categoryId === category?.id),
      ),
    [entries, category?.id],
  );
  const revealed = podium[revealedCount - 1];
  const upcoming = podium[revealedCount];
  const entry = revealed?.entries[entryIndex];
  const asset = entry?.assets[0];
  const hasCaption = entry?.text || entry?.description;
  const hasNextPage = textPage + 1 < textPageCount;
  const hasNextEntry = entryIndex + 1 < (revealed?.entries.length ?? 0);
  const canGoNext =
    !upcoming && !hasNextPage && !hasNextEntry && slide + 1 < categories.length;
  const votes = revealed?.entries[0].votes ?? 0;
  const revealLabel = upcoming
    ? t("Reveal {place}", { place: t(places[upcoming.place]) })
    : null;
  const nextLabel = hasNextPage
    ? t("Next page")
    : hasNextEntry
      ? t("Next nominee")
      : revealLabel;
  const previousLabel = textPage
    ? t("Previous page")
    : entryIndex
      ? t("Previous nominee")
      : t("Previous category");

  /** Moves to another category and covers its results.
   * @param direction A step backward or forward in the category list.
   */
  const move = useCallback(
    (direction: -1 | 1) => {
      if (direction < 0 ? slide === 0 : !canGoNext) return;
      setSlide(slide + direction);
      setRevealedCount(0);
      setEntryIndex(0);
      setTextPage(0);
    },
    [slide, canGoNext],
  );

  /** Advances through text pages, tied nominees, places, and categories in order. */
  const advance = useCallback(() => {
    if (hasNextPage) {
      setTextPage((page) => Math.min(page + 1, textPageCount - 1));
    } else if (hasNextEntry) {
      setEntryIndex((index) => index + 1);
      setTextPage(0);
    } else if (revealedCount < podium.length) {
      setRevealedCount((count) => Math.min(count + 1, podium.length));
      setEntryIndex(0);
      setTextPage(0);
    } else {
      move(1);
    }
  }, [
    hasNextPage,
    hasNextEntry,
    textPageCount,
    revealedCount,
    podium.length,
    move,
  ]);

  /** Returns to the preceding text page, nominee, or category. */
  const previous = useCallback(() => {
    if (textPage > 0) {
      setTextPage(textPage - 1);
    } else if (entryIndex > 0) {
      setEntryIndex(entryIndex - 1);
    } else {
      move(-1);
    }
  }, [textPage, entryIndex, move]);

  useLayoutEffect(() => {
    const element = quote.current;
    if (!element) {
      setTextPageCount(1);
      return;
    }
    /** Counts only pages reached by the rendered text and keeps the current page in range. */
    function measureQuote() {
      if (!element?.clientWidth) return;
      const range = document.createRange();
      range.selectNodeContents(element);
      const lines = range.getClientRects();
      const pages = quotePageCount(
        element.getBoundingClientRect(),
        lines[lines.length - 1],
      );
      setTextPageCount(pages);
      setTextPage((page) => Math.min(page, pages - 1));
    }
    measureQuote();
    const observer = new ResizeObserver(measureQuote);
    observer.observe(element);
    return () => observer.disconnect();
  }, [entry?.id, entry?.text, entry?.description]);

  useEffect(() => {
    /** Syncs the toggle when the browser enters or exits fullscreen. */
    function syncFullscreen() {
      setFullscreen(document.fullscreenElement === stage.current);
      setFullscreenError(false);
    }
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () =>
      document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  /** Toggles fullscreen for the stage without changing the current result.
   * @returns Resolves when the browser finishes or declines the transition.
   */
  async function toggleFullscreen() {
    const element = stage.current;
    if (!element) return;
    try {
      if (document.fullscreenElement === element)
        await document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      setFullscreenError(true);
    }
  }

  useEffect(() => {
    /** Handles stage shortcuts and preserves native video controls.
     * @param event Keyboard event in the presentation.
     */
    function handleKey(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      if (event.key === "Escape" && !event.repeat) {
        onClose();
        return;
      }
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest("video")) return;
      if (event.key === " ") {
        event.preventDefault();
        if (!event.repeat) advance();
        return;
      }
      if (event.repeat) return;
      if (event.key === "ArrowLeft") previous();
      if (event.key === "ArrowRight") move(1);
      if (event.key === "Enter" && nextLabel && !target?.closest("button")) {
        event.preventDefault();
        advance();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, move, previous, nextLabel, advance]);

  return (
    <div className="presentation" ref={stage}>
      <div className="stage-lighting" aria-hidden="true">
        <span className="stage-light stage-light-left" />
        <span className="stage-light stage-light-right" />
      </div>
      {revealed && (
        <Celebration
          key={`${category?.id}-${revealed.place}`}
          place={revealed.place}
        />
      )}
      <div className="presentation-top">
        <span className="wordmark">
          <Sparkles size={23} /> Friendship Awards
        </span>
        <div className="presentation-actions">
          {fullscreenError && (
            <span role="alert">
              {t("Fullscreen is unavailable in this browser.")}
            </span>
          )}
          <button
            className="button ghost presentation-exit"
            aria-label={t("Exit presentation")}
            onClick={onClose}
          >
            <X size={17} />
            <span>{t("Exit presentation")}</span>
          </button>
          <button
            className="icon-button ghost"
            aria-label={fullscreenLabel}
            title={fullscreenLabel}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
          </button>
        </div>
      </div>
      <main className="presentation-content">
        <div className="presentation-heading">
          <p className="eyebrow">
            {name}
            {category && ` · ${slide + 1} / ${categories.length}`}
          </p>
          <h1>{category?.title ?? t("The Ceremony")}</h1>
        </div>
        <div className="presentation-result" aria-live="polite">
          {revealed && entry ? (
            <div
              className="winner-reveal"
              key={revealed.place}
              data-place={revealed.place}
            >
              <h2 className="winner-place">
                {t(places[revealed.place])}
                {revealed.entries.length > 1 && t(" · Tie")}
              </h2>
              <p className="winner-vote-count">
                {votes} {votes === 1 ? t("vote") : t("votes")}
              </p>
              <div className="winner" key={entry.id}>
                <div className="winner-heading">
                  <h3 className="winner-name">{entry.nominee}</h3>
                  {entry.title && <p className="winner-title">{entry.title}</p>}
                </div>
                <div
                  className={`winner-body${asset && hasCaption ? " has-caption" : ""}${entry.text ? " text-result" : ""}`}
                >
                  {asset && (
                    <div className="winner-media">
                      {asset.type.startsWith("image/") ? (
                        <img src={`/api/media/${asset.id}`} alt={asset.name} />
                      ) : (
                        <video
                          src={`/api/media/${asset.id}`}
                          aria-label={asset.name}
                          controls
                          playsInline
                          ref={playWinnerVideo}
                          autoPlay
                          loop
                        />
                      )}
                    </div>
                  )}
                  {hasCaption && (
                    <div className="winner-quote">
                      <blockquote
                        ref={quote}
                        style={{ translate: `${-100 * textPage}%` }}
                      >
                        {entry.text}
                        {entry.description && (
                          <span className="winner-description">
                            {entry.description}
                          </span>
                        )}
                      </blockquote>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="presentation-waiting">
              {trophy}
              {!upcoming && (
                <h2>
                  {category
                    ? t("No votes were cast")
                    : t("There are no categories to present")}
                </h2>
              )}
            </div>
          )}
        </div>
      </main>
      <footer className="presentation-controls">
        <div className="presentation-position" aria-live="polite">
          {revealed &&
            revealed.entries.length > 1 &&
            t("Nominee {current} of {total}", {
              current: entryIndex + 1,
              total: revealed.entries.length,
            })}
          {textPageCount > 1 && (
            <span>
              {t("Page {current} of {total}", {
                current: textPage + 1,
                total: textPageCount,
              })}
            </span>
          )}
        </div>
        <div className="presentation-navigation">
          <button
            className="button ghost presentation-secondary"
            aria-label={previousLabel}
            disabled={!textPage && !entryIndex && slide === 0}
            onClick={previous}
          >
            <ChevronLeft size={18} /> <span>{previousLabel}</span>
          </button>
          {nextLabel && (
            <button
              className="button reveal-button"
              aria-keyshortcuts="Space"
              onClick={advance}
            >
              <Sparkles size={18} /> {nextLabel}
            </button>
          )}
          <button
            className="button ghost presentation-secondary"
            aria-label={t("Next category")}
            disabled={!canGoNext}
            aria-keyshortcuts={canGoNext ? "Space" : undefined}
            onClick={advance}
          >
            <span>{t("Next category")}</span> <ChevronRight size={18} />
          </button>
        </div>
        {(nextLabel || canGoNext) && (
          <span className="presentation-shortcut">{t("Space to advance")}</span>
        )}
      </footer>
    </div>
  );
}
