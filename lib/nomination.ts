export const NOMINATION_KINDS = ["text", "image", "video"] as const;
export type NominationKind = (typeof NOMINATION_KINDS)[number];

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_MULTIPART_BYTES = MAX_FILE_BYTES + 1024 * 1024;

const MEDIA_FORMATS = {
  image: {
    "image/jpeg": ".jpg,.jpeg",
    "image/png": ".png",
    "image/gif": ".gif",
    "image/webp": ".webp",
  },
  video: { "video/mp4": ".mp4", "video/quicktime": ".mov" },
};

/** Lists supported file extensions for the category's upload picker.
 * @param types Allowed category formats.
 * @returns Comma-separated extensions, or an empty string for text only.
 */
export function uploadAccept(types: string[]): string {
  return Object.entries(MEDIA_FORMATS)
    .filter(([kind]) => types.includes(kind))
    .flatMap(([, formats]) => Object.values(formats))
    .join(",");
}

/** Resolves the nomination format from its attachment independently of category order.
 * @param mime Media MIME type, omitted for a written nomination.
 * @returns The format, or null for an unsupported upload.
 */
export function nominationKind(mime?: string): NominationKind | null {
  if (mime === undefined) return "text";
  if (Object.hasOwn(MEDIA_FORMATS.image, mime)) return "image";
  if (Object.hasOwn(MEDIA_FORMATS.video, mime)) return "video";
  return null;
}

/** Checks an attachment against the formats enabled for the category.
 * @param allowedTypes Formats accepted by the category.
 * @param mediaTypes MIME types of attached files.
 * @returns A validation message, or null when the file selection is valid.
 */
export function attachmentError(
  allowedTypes: string[],
  mediaTypes: string[],
): string | null {
  if (mediaTypes.length > 1)
    return "Upload exactly one file for this nomination.";
  const actual = nominationKind(mediaTypes[0]);
  if (actual === "text" && !allowedTypes.includes("text")) {
    if (allowedTypes.length === 1)
      return `Upload exactly one ${allowedTypes[0]} for this nomination.`;
    return "Upload exactly one image or video for this nomination.";
  }
  if (!actual || !allowedTypes.includes(actual))
    return "This file type is not allowed in this category.";
  return null;
}

/** Validates the required written content and the submitted file together.
 * @param allowedTypes Formats accepted by the category.
 * @param kind Declared nomination format, if provided.
 * @param text Nomination text or the combined title and nomination text.
 * @param mediaTypes MIME types of attached files.
 * @returns A visible validation message, or null for a valid nomination.
 */
export function nominationError(
  allowedTypes: string[],
  kind: unknown,
  text: string,
  mediaTypes: string[],
): string | null {
  const error = attachmentError(allowedTypes, mediaTypes);
  if (error) return error;
  if (kind !== undefined && kind !== nominationKind(mediaTypes[0]))
    return "The nomination format does not match the attachment.";
  if (allowedTypes.includes("text") && !text.trim())
    return allowedTypes.length > 1
      ? "Enter a title or nomination text."
      : "Write your nomination in the text field.";
  return null;
}
