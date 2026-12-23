export type NominationKind = "text" | "image" | "video";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_MULTIPART_BYTES = MAX_FILE_BYTES + 1024 * 1024;

/** Validates a nomination's selected type, text, and exact media count.
 * @param allowedTypes Formats accepted by the category.
 * @param kind Selected nomination format.
 * @param text Nomination text or optional media caption.
 * @param mediaTypes MIME types of attached files.
 * @returns A visible validation message, or null for a valid nomination.
 */
export function nominationError(
  allowedTypes: string[],
  kind: string,
  text: string,
  mediaTypes: string[],
): string | null {
  if (
    allowedTypes.length !== 1 ||
    !["text", "image", "video"].includes(kind) ||
    allowedTypes[0] !== kind
  )
    return "The nomination must use this category's single entry type.";
  if (kind === "text") {
    if (!text.trim()) return "Write your nomination in the text field.";
    if (mediaTypes.length)
      return "Text categories accept written nominations without a file.";
    return null;
  }
  if (mediaTypes.length !== 1)
    return `Upload exactly one ${kind} for this nomination.`;
  if (!mediaTypes[0].startsWith(`${kind}/`))
    return `This nomination requires an ${kind === "image" ? "image" : "uploaded video"} file.`;
  return null;
}
