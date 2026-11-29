import { createContext, useContext, type ReactNode } from "react";

import type { Language } from "./i18n";

const LanguageContext = createContext<Language>("English");

/** Makes the chosen language available to every screen without passing it down by hand. */
export function LanguageProvider({
  language,
  children,
}: {
  language: Language;
  children: ReactNode;
}) {
  return <LanguageContext.Provider value={language}>{children}</LanguageContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLang(): Language {
  return useContext(LanguageContext);
}
