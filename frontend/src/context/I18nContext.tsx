import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import en, { type MessageKey, type Messages } from '../i18n/en'
import hi from '../i18n/hi'
import bn from '../i18n/bn'
import mni from '../i18n/mni'
import ta from '../i18n/ta'
import phrases from '../i18n/phrases'

export type AppLanguage = 'en' | 'hi' | 'bn' | 'mni' | 'ta'
export type { MessageKey }
type Vars = Record<string, string | number>

// eslint-disable-next-line react-refresh/only-export-components
export const LANGUAGES: { code: AppLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिंदी' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'mni', label: 'ꯃꯤꯇꯩꯂꯣꯟ' },
  { code: 'ta', label: 'தமிழ்' },
]

const STORAGE_KEY = 'dairytrack:lang'
const MESSAGES: Record<AppLanguage, Messages> = { en, hi, bn, mni, ta }

function translate(language: AppLanguage, key: MessageKey, vars?: Vars): string {
  const text = MESSAGES[language][key] || en[key]
  return vars ? text.replace(/\{(\w+)\}/g, (match, name) => String(vars[name] ?? match)) : text
}

const PHRASE_COLUMN = { hi: 0, bn: 1, mni: 2, ta: 3 } as const

// Matching ignores letter case and extra spaces.
const normalise = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase()
const LOOKUP = new Map(Object.entries(phrases).map(([k, v]) => [normalise(k), v]))

/** Translate screen text by its English wording; unknown text stays English. */
function translatePhrase(language: AppLanguage, english: string, vars?: Vars): string {
  const text = (language === 'en' ? undefined : (phrases[english] ?? LOOKUP.get(normalise(english)))?.[PHRASE_COLUMN[language]]) || english
  return vars ? text.replace(/\{(\w+)\}/g, (match, name) => String(vars[name] ?? match)) : text
}

interface I18nContextType {
  tx: (english: string, vars?: Vars) => string
  language: AppLanguage
  setLanguage: (lang: AppLanguage) => void
  t: (key: MessageKey, vars?: Vars) => string
}

const I18nContext = createContext<I18nContextType | undefined>(undefined)

function readSavedLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return LANGUAGES.find(l => l.code === saved)?.code ?? 'en'
  } catch {
    return 'en'
  }
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(readSavedLanguage)

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang)
    try {
      localStorage.setItem(STORAGE_KEY, lang)
    } catch {
      /* ignore storage errors */
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const t = useCallback((key: MessageKey, vars?: Vars) => translate(language, key, vars), [language])

  const tx = useCallback((english: string, vars?: Vars) => translatePhrase(language, english, vars), [language])

  return (
    <I18nContext.Provider value={{ language, setLanguage, t, tx }}>
      {children}
    </I18nContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useI18n = () => {
  const ctx = useContext(I18nContext)
  if (!ctx) {
    return {
      language: 'en' as AppLanguage,
      setLanguage: () => {},
      tx: (english: string, vars?: Vars) => translatePhrase('en', english, vars),
      t: (key: MessageKey, vars?: Vars) => translate('en', key, vars),
    }
  }
  return ctx
}
