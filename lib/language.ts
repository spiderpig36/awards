import { german } from "./german";

export type Language = "en" | "de";
export type MessageValues = Record<string, string | number>;

/** Finds the first supported browser preference, falling back to English.
 * @param preferred Ordered browser language tags.
 * @returns Supported interface language.
 */
export function browserLanguage(preferred: readonly string[]): Language {
  for (const locale of preferred) {
    const base = locale.toLowerCase().split("-")[0];
    if (base === "de" || base === "en") return base;
  }
  return "en";
}

/** Translates an interface message and fills placeholders with unmodified user values.
 * @param language Target interface language.
 * @param message English message or template.
 * @param values Named values for interpolation.
 * @returns Translated message, with English used for unrecognized messages.
 */
export function translate(
  language: Language,
  message: string,
  values?: MessageValues,
): string {
  const template =
    language === "de" && Object.hasOwn(german, message)
      ? german[message]
      : message;
  return values
    ? template.replace(/\{(\w+)\}/g, (placeholder, key) =>
        String(values[key] ?? placeholder),
      )
    : template;
}

/** Localizes API and form errors, including validation messages with dynamic limits.
 * @param language Target interface language.
 * @param message Error received from the server or form validation.
 * @returns Localized error text.
 */
export function translateError(language: Language, message: string): string {
  if (language === "en") return message;
  const limits = /^(.+) must be between (\d+) and (\d+) characters\.$/.exec(
    message,
  );
  if (!limits) return translate(language, message);
  const [, label, min, max] = limits;
  return translate(
    language,
    "{label} must be between {min} and {max} characters.",
    {
      label: translate(language, label),
      min,
      max,
    },
  );
}
