"use client";

import {
  useCallback,
  useEffect,
  useMemo,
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
  const [slide, setSlide] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [muted, setMuted] = useState(false);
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

  /** Uncovers the next available place in the active category. */
  const revealNext = useCallback(() => {
    setRevealedCount((count) => Math.min(count + 1, podium.length));
  }, [podium.length]);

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
    /** Handles stage shortcuts, leaving native controls to accept their own keystrokes.
     * @param event Keyboard event in the presentation.
     */
    function handleKey(event: KeyboardEvent) {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey)
        return;
      if (event.key === "Escape") onClose();
      if (event.target instanceof HTMLElement && event.target.closest("video"))
        return;
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === "ArrowRight") move(1);
      if (event.key !== " " && event.key !== "Enter") return;
      if (event.target instanceof HTMLElement && event.target.closest("button"))
        return;
      if (revealedCount < podium.length) {
        event.preventDefault();
        revealNext();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, move, revealedCount, podium.length, revealNext]);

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
          {drumroll && (
            <button
              className="icon-button ghost"
              aria-label={muted ? "Enable drumroll" : "Mute drumroll"}
              title={muted ? "Enable drumroll" : "Mute drumroll"}
              onClick={() => setMuted(!muted)}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          )}
          <button className="button ghost" onClick={onClose}>
            <X size={17} /> Exit presentation
          </button>
        </div>
      </div>
      <div className="presentation-content">
        <p className="eyebrow">
          {name}
          {category && ` · ${slide + 1} / ${categories.length}`}
        </p>
        <h1>{category?.title ?? "The Ceremony"}</h1>
        <div className="presentation-line" />
        <div className="presentation-result" aria-live="polite">
          {revealed ? (
            <div
              className="winner-reveal"
              key={revealed.place}
              data-place={revealed.place}
            >
              <p className="eyebrow">
                {places[revealed.place]}
                {revealed.entries.length > 1 && " · Tie"}
              </p>
              {revealed.entries.map((entry) => (
                <div className="winner" key={entry.id}>
                  <h2>{entry.nominee}</h2>
                  <h3>{entry.title}</h3>
                  <p>
                    {entry.votes} {entry.votes === 1 ? "vote" : "votes"}
                  </p>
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
                    ? "No votes were cast"
                    : "There are no categories to present"}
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
          <ChevronLeft size={18} /> Previous category
        </button>
        {upcoming && (
          <button className="button reveal-button" onClick={revealNext}>
            <Sparkles size={18} /> Reveal {places[upcoming.place]}
          </button>
        )}
        <button
          className="button ghost"
          disabled={!canGoNext}
          onClick={() => move(1)}
        >
          Next category <ChevronRight size={18} />
        </button>
        <button
          className="icon-button"
          aria-label="Enter fullscreen"
          title="Enter fullscreen"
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
