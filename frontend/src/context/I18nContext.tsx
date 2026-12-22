import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'

export type AppLanguage = 'en' | 'hi'

const STORAGE_KEY = 'dairytrack:lang'

const MESSAGES = {
  en: {
    'nav.dashboard': 'Dashboard',
    'nav.cows': 'Cows Register',
    'nav.milkEntry': 'Milking Session',
    'nav.records': 'Milk Records',
    'nav.analytics': 'Analytics',
    'nav.supply': 'Wholesale Supply',
    'nav.payments': 'Payments Ledger',
    'nav.store': 'Farm Store',
    'nav.expenses': 'Expenses',
    'nav.reports': 'Reports',
    'nav.assistant': 'AI Assistant',
    'nav.settings': 'Settings',
    'nav.signOut': 'Sign Out',
    'tab.home': 'Home',
    'tab.milk': 'Milk',
    'tab.cows': 'Cows',
    'tab.records': 'Records',
    'settings.title': 'Farm System Settings',
    'settings.language': 'Language',
    'settings.languageHint': 'Choose English or Hindi for primary navigation and barn screens.',
  },
  hi: {
    'nav.dashboard': 'डैशबोर्ड',
    'nav.cows': 'गाय रजिस्टर',
    'nav.milkEntry': 'दुग्ध संग्रह',
    'nav.records': 'दूध रिकॉर्ड',
    'nav.analytics': 'विश्लेषण',
    'nav.supply': 'थोक आपूर्ति',
    'nav.payments': 'भुगतान बही',
    'nav.store': 'फार्म स्टोर',
    'nav.expenses': 'खर्च',
    'nav.reports': 'रिपोर्ट',
    'nav.assistant': 'AI सहायक',
    'nav.settings': 'सेटिंग्स',
    'nav.signOut': 'साइन आउट',
    'tab.home': 'होम',
    'tab.milk': 'दूध',
    'tab.cows': 'गायें',
    'tab.records': 'रिकॉर्ड',
    'settings.title': 'फार्म सिस्टम सेटिंग्स',
    'settings.language': 'भाषा (Language)',
    'settings.languageHint': 'मुख्य नेविगेशन और फार्म स्क्रीन के लिए अंग्रेज़ी या हिंदी चुनें।',
  },
} as const

export type MessageKey = keyof typeof MESSAGES.en

interface I18nContextType {
  language: AppLanguage
  setLanguage: (lang: AppLanguage) => void
  t: (key: MessageKey) => string
}

const I18nContext = createContext<I18nContextType | undefined>(undefined)

function readSavedLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'hi' ? 'hi' : 'en'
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

  const t = useCallback((key: MessageKey) => MESSAGES[language][key] ?? MESSAGES.en[key], [language])

  return (
    <I18nContext.Provider value={{ language, setLanguage, t }}>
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
      t: (key: MessageKey) => MESSAGES.en[key],
    }
  }
  return ctx
}
