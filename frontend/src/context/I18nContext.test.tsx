import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nProvider, useI18n, LANGUAGES } from './I18nContext'

const Harness = () => {
  const { language, setLanguage, t } = useI18n()
  return (
    <div>
      <span data-testid="lang">{language}</span>
      <span data-testid="label">{t('nav.dashboard')}</span>
      <button onClick={() => setLanguage('hi')}>Switch Hindi</button>
      <button onClick={() => setLanguage('en')}>Switch English</button>
    </div>
  )
}

describe('I18nContext', () => {
  it('defaults to English and switches to Hindi', () => {
    localStorage.clear()
    render(
      <I18nProvider>
        <Harness />
      </I18nProvider>,
    )
    expect(screen.getByTestId('lang')).toHaveTextContent('en')
    expect(screen.getByTestId('label')).toHaveTextContent('Dashboard')

    fireEvent.click(screen.getByRole('button', { name: 'Switch Hindi' }))
    expect(screen.getByTestId('lang')).toHaveTextContent('hi')
    expect(screen.getByTestId('label')).toHaveTextContent('डैशबोर्ड')
    expect(document.documentElement.lang).toBe('hi')

    fireEvent.click(screen.getByRole('button', { name: 'Switch English' }))
    expect(screen.getByTestId('lang')).toHaveTextContent('en')
    expect(document.documentElement.lang).toBe('en')
  })

  it.each(LANGUAGES.map(l => l.code))('restores the saved language %s', code => {
    localStorage.setItem('dairytrack:lang', code)
    render(
      <I18nProvider>
        <Harness />
      </I18nProvider>,
    )
    expect(screen.getByTestId('lang')).toHaveTextContent(code)
  })
})
