import type { Entry } from "./types";

type Placement = { place: number; entries: Entry[] };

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
