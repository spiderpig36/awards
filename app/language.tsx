"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Globe } from "lucide-react";
import {
  browserLanguage,
  translate,
  type Language,
  type MessageValues,
} from "@/lib/language";

const preferenceKey = "friendship-awards-language";
const preferenceChanged = "friendship-awards-language-change";
const LanguageContext = createContext<Language>("en");
let currentPreference: Language | undefined;

/** Resolves the current selection from the browser or an explicit choice.
 * @returns Active interface language.
 */
function readLanguage(): Language {
  let saved = currentPreference;
  try {
    const value = localStorage.getItem(preferenceKey);
    if (!saved && (value === "en" || value === "de")) saved = value;
  } catch {}
  return (
    saved ??
    browserLanguage(
      navigator.languages?.length ? navigator.languages : [navigator.language],
    )
  );
}

/** Listens for browser language and app preference changes.
 * @param notify Callback for updates to the active language.
 * @returns Listener cleanup.
 */
function subscribeLanguage(notify: () => void) {
  window.addEventListener(preferenceChanged, notify);
  window.addEventListener("languagechange", notify);
  return () => {
    window.removeEventListener(preferenceChanged, notify);
    window.removeEventListener("languagechange", notify);
  };
}

/** Supplies a stable language for the server-rendered shell.
 * @returns Default interface language before browser preferences are available.
 */
function serverLanguage(): Language {
  return "en";
}

/** Shares the active language and updates the document language for assistive technology.
 * @param props.children Application content.
 * @returns Localized application context.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const language = useSyncExternalStore(
    subscribeLanguage,
    readLanguage,
    serverLanguage,
  );
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return (
    <LanguageContext.Provider value={language}>
      {children}
    </LanguageContext.Provider>
  );
}

/** Supplies the current language and a translator for interface messages.
 * @returns Active language and its translation function.
 */
export function useLanguage() {
  const language = useContext(LanguageContext);
  return {
    language,
    /** Looks up a message and fills its named placeholders.
     * @param message English message or template.
     * @param values Values for named placeholders.
     * @returns Message in the current language.
     */
    t(message: string, values?: MessageValues) {
      return translate(language, message, values);
    },
  };
}

/** Displays the English and German selector used in each app header.
 * @param props.disabled Whether the application is still loading.
 * @returns Language selector with native option labels.
 */
export function LanguageSelect({ disabled = false }: { disabled?: boolean }) {
  const { language, t } = useLanguage();
  return (
    <label className="language-select">
      <Globe size={16} aria-hidden="true" />
      <select
        aria-label={t("Language")}
        disabled={disabled}
        value={language}
        onChange={(event) => {
          const next = event.currentTarget.value === "de" ? "de" : "en";
          currentPreference = next;
          try {
            localStorage.setItem(preferenceKey, next);
          } catch {}
          window.dispatchEvent(new Event(preferenceChanged));
        }}
      >
        <option value="en" lang="en">
          English
        </option>
        <option value="de" lang="de">
          Deutsch
        </option>
      </select>
    </label>
  );
}
