/** Keeps only the invitation or ceremony selection from a URL query.
 * @param search Browser or callback URL query string.
 * @returns A query string preserving the selected invitation or ceremony.
 */
export function selectionQuery(search: string): string {
  const params = new URLSearchParams(search);
  const invite = params.get("invite");
  if (invite) return `?invite=${encodeURIComponent(invite)}`;
  const award = params.get("award");
  return award ? `?award=${encodeURIComponent(award)}` : "";
}

/** Extracts a valid invitation or legacy ceremony link without navigating away.
 * @param value Pasted invitation URL or invitation token.
 * @param origin Expected website origin.
 * @returns Validated selection query.
 * @throws Error When the link is invalid or belongs to another website.
 */
export function invitationQuery(value: string, origin: string): string {
  const trimmed = value.trim();
  if (/^[a-f0-9]{64}$/.test(trimmed)) return `?invite=${trimmed}`;
  let url: URL;
  try {
    url = new URL(trimmed, origin);
  } catch {
    throw new Error("Paste the invitation link your friend shared with you.");
  }
  if (url.origin !== origin || url.pathname !== "/")
    throw new Error(
      "Use an invitation link from this Friendship Awards website.",
    );
  const invite = url.searchParams.get("invite");
  if (invite && /^[a-f0-9]{64}$/.test(invite)) return `?invite=${invite}`;
  const award = url.searchParams.get("award");
  if (award && /^[1-9]\d*$/.test(award) && Number.isSafeInteger(Number(award)))
    return `?award=${award}`;
  throw new Error("Paste a complete invitation link from your friend.");
}
