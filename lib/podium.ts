import type { Entry } from "./types";

type Placement = { place: number; entries: Entry[] };
type HorizontalBounds = Pick<DOMRectReadOnly, "left" | "width">;

/** Counts quote columns through the one containing the center of the last line.
 * @param column The first text column, including any current page translation.
 * @param lastLine The final rendered text fragment in viewport coordinates.
 * @returns At least one page, ignoring minor overflow beyond a column edge.
 */
export function quotePageCount(
  column: HorizontalBounds,
  lastLine?: HorizontalBounds,
): number {
  if (!column.width || !lastLine) return 1;
  const offset = lastLine.left - column.left + lastLine.width / 2;
  return Math.max(1, 1 + Math.floor(offset / column.width));
}

/** Ranks entries with votes, sharing places for ties and skipping occupied ranks.
 * @param entries Entries in a single category.
 * @returns Podium places in reveal order, from third through first.
 */
export function ceremonyPodium(entries: readonly Entry[]): Placement[] {
  const ranked = entries
    .filter((entry) => (entry.votes ?? 0) > 0)
    .sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0));
  const podium: Placement[] = [];
  for (const [index, entry] of ranked.entries()) {
    const previous = podium.at(-1);
    if (previous && previous.entries[0].votes === entry.votes) {
      previous.entries.push(entry);
    } else {
      const place = index + 1;
      if (place > 3) break;
      podium.push({ place, entries: [entry] });
    }
  }
  return podium.reverse();
}
