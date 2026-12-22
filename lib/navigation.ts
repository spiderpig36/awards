/** Returns the ceremony views available to an administrator or participant.
 * @param admin Whether the account administers this ceremony.
 * @param phase Effective ceremony phase.
 * @returns Allowed view identifiers in menu order.
 */
export function ceremonyViews(admin: boolean, phase: string): string[] {
  const views =
    phase === "nominations"
      ? ["categories", "entries"]
      : [phase === "voting" ? "voting" : "ceremony"];
  return admin ? [...views, "admin"] : views;
}
