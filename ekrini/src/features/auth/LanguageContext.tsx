import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import { I18nManager, Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { Language, translations } from "@/src/config/i18n";

const LANG_STORAGE_KEY = "ekrini_app_language";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
  isRTL: boolean;
}

const LanguageContext = createContext<LanguageContextType>({
  language: "en",
  setLanguage: () => {},
  t: (key: string) => key,
  isRTL: false,
});

export const useLanguage = () => useContext(LanguageContext);

export const LanguageProvider = ({ children }: { children: React.ReactNode }) => {
  const [language, setLanguageState] = useState<Language>("en");

  // Load persisted language on mount
  useEffect(() => {
    const loadSavedLanguage = async () => {
      try {
        let saved: string | null = null;
        if (Platform.OS === "web") {
          if (typeof window !== "undefined" && window.localStorage) {
            saved = window.localStorage.getItem(LANG_STORAGE_KEY);
          }
        } else {
          saved = await SecureStore.getItemAsync(LANG_STORAGE_KEY);
        }
        if (saved === "en" || saved === "fr" || saved === "ar") {
          setLanguageState(saved);
          if (Platform.OS !== "web") {
            I18nManager.forceRTL(saved === "ar");
            I18nManager.allowRTL(saved === "ar");
          }
        }
      } catch {}
    };
    loadSavedLanguage();
  }, []);

  const isRTL = language === "ar";

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    // Persist the selection
    try {
      if (Platform.OS === "web") {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem(LANG_STORAGE_KEY, lang);
        }
      } else {
        SecureStore.setItemAsync(LANG_STORAGE_KEY, lang).catch(() => {});
      }
    } catch {}
    // Set RTL for Arabic (only on native, causes white screen on web)
    if (Platform.OS !== "web") {
      I18nManager.forceRTL(lang === "ar");
      I18nManager.allowRTL(lang === "ar");
    }
  }, []);

  const t = useCallback(
    (key: string) => {
      return translations[language]?.[key] || translations.en[key] || key;
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, isRTL }}>
      {children}
    </LanguageContext.Provider>
  );
};
