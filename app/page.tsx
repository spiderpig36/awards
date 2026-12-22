import Awards from "./awards";
import { LanguageProvider } from "./language";

/** Renders the interactive ceremony application.
 * @returns Awards app.
 */
export default function Home() {
  return (
    <LanguageProvider>
      <Awards />
    </LanguageProvider>
  );
}
