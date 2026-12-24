import type { AppState, Category } from "./types";

/** Calculates a voter's progress for one category from their current selections.
 * @param category Category identifier and configured vote allowance.
 * @param votes Entry selections grouped by category.
 * @returns Used and remaining votes and whether every vote has been cast.
 */
export function voteProgress(
  category: Pick<Category, "id" | "voteLimit">,
  votes: AppState["votes"],
) {
  const used = votes[category.id]?.length ?? 0;
  const remaining = Math.max(0, category.voteLimit - used);
  return { used, remaining, complete: remaining === 0 };
}
