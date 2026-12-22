"use client";

import {
  useCallback,
  useEffect,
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
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { Category, Entry } from "@/lib/types";
import type { Drumroll } from "@/lib/drumroll";
import { ceremonyPodium } from "@/lib/podium";
import { LanguageSelect, useLanguage } from "./language";

const places = ["", "1st place", "2nd place", "3rd place"];
const confettiColors = ["#e9b6ff", "#f7cf76", "#ff9ebf", "#a2eee6", "#c5b9ff"];
const fireworkBursts = [
  { x: 18, y: 30, delay: 0.22, hue: 45 },
  { x: 80, y: 26, delay: 0.46, hue: 285 },
  { x: 65, y: 16, delay: 0.8, hue: 338 },
  { x: 31, y: 51, delay: 0.98, hue: 174 },
  { x: 87, y: 53, delay: 1.25, hue: 44 },
];

/** Renders the one-shot celebration for the revealed place.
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
              "--delay": `${(index * 17) % 430}ms`,
              "--turn": `${300 + ((index * 61) % 780)}deg`,
              "--color": confettiColors[index % confettiColors.length],
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

type PresentationProps = {
  name: string;
  categories: Category[];
  entries: Entry[];
  trophy: ReactNode;
  drumroll: Drumroll | null;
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
  drumroll,
  onClose,
}: PresentationProps) {
  const { t } = useLanguage();
  const [slide, setSlide] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [muted, setMuted] = useState(false);
  const content = useRef<HTMLDivElement>(null);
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
  const canGoNext = !upcoming && slide + 1 < categories.length;
  const votes = revealed?.entries[0].votes ?? 0;
  const hasMedia = revealed?.entries.some((entry) => entry.assets.length > 0);

  /** Moves to another category and covers its results.
   * @param direction A step backward or forward in the category list.
   */
  const move = useCallback(
    (direction: -1 | 1) => {
      if (direction < 0 ? slide === 0 : !canGoNext) return;
      setSlide(slide + direction);
      setRevealedCount(0);
    },
    [slide, canGoNext],
  );

  /** Reveals the next place or moves to the next category after its final reveal. */
  const advance = useCallback(() => {
    if (revealedCount < podium.length) {
      setRevealedCount((count) => Math.min(count + 1, podium.length));
    } else {
      move(1);
    }
  }, [revealedCount, podium.length, move]);

  useEffect(() => {
    content.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [slide, revealedCount]);

  useEffect(() => {
    if (!drumroll || muted || revealedCount >= podium.length) return;
    if (revealedCount === 0) {
      drumroll.setPlaying(true);
      return () => drumroll.setPlaying(false);
    }
    const timer = window.setTimeout(() => drumroll.setPlaying(true), 2400);
    return () => {
      window.clearTimeout(timer);
      drumroll.setPlaying(false);
    };
  }, [slide, revealedCount, podium.length, muted, drumroll]);

  useEffect(() => {
    /** Handles stage shortcuts and preserves native video and language controls.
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
      if (target?.closest("video, select")) return;
      if (event.key === " ") {
        event.preventDefault();
        if (!event.repeat) advance();
        return;
      }
      if (event.repeat) return;
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === "ArrowRight") move(1);
      if (event.key === "Enter" && upcoming && !target?.closest("button")) {
        event.preventDefault();
        advance();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, move, upcoming, advance]);

  return (
    <div className="presentation">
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
          <LanguageSelect />
          {drumroll && (
            <button
              className="icon-button ghost"
              aria-label={muted ? t("Enable drumroll") : t("Mute drumroll")}
              title={muted ? t("Enable drumroll") : t("Mute drumroll")}
              onClick={() => setMuted(!muted)}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          )}
          <button className="button ghost" onClick={onClose}>
            <X size={17} />
            {" " + t("Exit presentation")}
          </button>
        </div>
      </div>
      <div
        className={`presentation-content ${hasMedia ? "has-media" : ""}`}
        ref={content}
      >
        <p className="eyebrow">
          {name}
          {category && ` · ${slide + 1} / ${categories.length}`}
        </p>
        <h1>{category?.title ?? t("The Ceremony")}</h1>
        <div className="presentation-line" />
        <div className="presentation-result" aria-live="polite">
          {revealed ? (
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
              {revealed.entries.map((entry) => (
                <div className="winner" key={entry.id}>
                  <h3 className="winner-name">{entry.nominee}</h3>
                  {entry.title && <p className="winner-title">{entry.title}</p>}
                  {entry.text && <blockquote>{entry.text}</blockquote>}
                  {entry.assets[0]?.type.startsWith("image/") && (
                    <img
                      src={`/api/media/${entry.assets[0].id}`}
                      alt={entry.assets[0].name}
                    />
                  )}
                  {entry.assets[0]?.type.startsWith("video/") && (
                    <video
                      src={`/api/media/${entry.assets[0].id}`}
                      aria-label={entry.assets[0].name}
                      controls
                      playsInline
                      preload="metadata"
                    />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <>
              {trophy}
              {!upcoming && (
                <h2>
                  {category
                    ? t("No votes were cast")
                    : t("There are no categories to present")}
                </h2>
              )}
            </>
          )}
        </div>
      </div>
      <div className="presentation-controls">
        <button
          className="button ghost"
          disabled={slide === 0}
          onClick={() => move(-1)}
        >
          <ChevronLeft size={18} />
          {" " + t("Previous category")}
        </button>
        {upcoming && (
          <button
            className="button reveal-button"
            aria-keyshortcuts="Space"
            onClick={advance}
          >
            <Sparkles size={18} />
            {t("Reveal {place}", { place: t(places[upcoming.place]) })}
          </button>
        )}
        <button
          className="button ghost"
          disabled={!canGoNext}
          aria-keyshortcuts={canGoNext ? "Space" : undefined}
          onClick={advance}
        >
          {t("Next category") + " "}
          <ChevronRight size={18} />
        </button>
        {(upcoming || canGoNext) && <span>{t("Space to advance")}</span>}
        <button
          className="icon-button"
          aria-label={t("Enter fullscreen")}
          title={t("Enter fullscreen")}
          onClick={() =>
            document.documentElement.requestFullscreen?.().catch(() => {})
          }
        >
          <Maximize2 size={19} />
        </button>
      </div>
    </div>
  );
}
