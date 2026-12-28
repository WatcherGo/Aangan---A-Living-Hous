import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SarvamLanguageCode } from '../types/family';
import enStrings from './en.json';
import languageList from './languages.json';

export type I18nKey = keyof typeof enStrings;
export type I18nVars = Record<string, string | number>;

export interface UiLanguageOption {
  code: SarvamLanguageCode;
  nativeLabel: string;
}

export const UI_LANGUAGES: UiLanguageOption[] = languageList as UiLanguageOption[];

const SUPPORTED_UI_CODES = new Set<string>(UI_LANGUAGES.map((item) => item.code));
const UI_LANGUAGE_STORAGE_KEY = 'aangan_ui_language_v1';

const generatedModules = import.meta.glob<Record<string, string>>('./generated/*.json', {
  eager: true,
  import: 'default',
});

const DICTIONARIES: Record<string, Record<string, string>> = {
  'en-IN': enStrings,
};

for (const [modulePath, dict] of Object.entries(generatedModules)) {
  const match = modulePath.match(/\/([^/]+)\.json$/);
  if (match && match[1] && dict && typeof dict === 'object') {
    DICTIONARIES[match[1]] = dict;
  }
}

function readStoredUiLanguage(): SarvamLanguageCode | null {
  try {
    const raw = window.localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
    if (raw && SUPPORTED_UI_CODES.has(raw)) {
      return raw as SarvamLanguageCode;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function writeStoredUiLanguage(code: SarvamLanguageCode): void {
  try {
    window.localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, code);
  } catch {
    // Ignore storage access errors
  }
}

function interpolate(template: string, vars?: I18nVars): string {
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (full, key: string) => {
    if (Object.prototype.hasOwnProperty.call(vars, key)) {
      return String(vars[key]);
    }
    return full;
  });
}

export function translateKey(
  language: SarvamLanguageCode,
  key: I18nKey,
  vars?: I18nVars,
): string {
  const langDict = DICTIONARIES[language];
  const candidate = langDict?.[key];
  const template =
    typeof candidate === 'string' && candidate.trim().length > 0
      ? candidate
      : enStrings[key];
  return interpolate(template, vars);
}

interface I18nContextValue {
  language: SarvamLanguageCode;
  hasChosenLanguage: boolean;
  languages: UiLanguageOption[];
  setLanguage: (code: SarvamLanguageCode, markChosen?: boolean) => void;
  syncFromMemberLanguage: (code: string | null | undefined) => void;
  t: (key: I18nKey, vars?: I18nVars) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialStored] = useState<SarvamLanguageCode | null>(() => readStoredUiLanguage());
  const [language, setLanguageState] = useState<SarvamLanguageCode>(initialStored ?? 'en-IN');
  const [hasChosenLanguage, setHasChosenLanguage] = useState<boolean>(initialStored !== null);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((code: SarvamLanguageCode, markChosen = true) => {
    const safeCode: SarvamLanguageCode = SUPPORTED_UI_CODES.has(code) ? code : 'en-IN';
    setLanguageState(safeCode);
    if (markChosen) {
      writeStoredUiLanguage(safeCode);
      setHasChosenLanguage(true);
    }
  }, []);

  const syncFromMemberLanguage = useCallback((code: string | null | undefined) => {
    if (!code || !SUPPORTED_UI_CODES.has(code)) return;
    if (readStoredUiLanguage() !== null) return;
    setLanguageState(code as SarvamLanguageCode);
  }, []);

  const t = useCallback(
    (key: I18nKey, vars?: I18nVars) => translateKey(language, key, vars),
    [language],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      hasChosenLanguage,
      languages: UI_LANGUAGES,
      setLanguage,
      syncFromMemberLanguage,
      t,
    }),
    [language, hasChosenLanguage, setLanguage, syncFromMemberLanguage, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider.');
  }
  return ctx;
}
