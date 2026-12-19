import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  LEGAL_COMPANY,
  LEGAL_UPDATED,
  PRIVACY_SECTIONS,
  TERMS_SECTIONS,
  TERMS_VERSION,
} from '../legal/legalContent'

interface LegalPageProps {
  kind: 'terms' | 'privacy'
}

/** Public Terms & Conditions / Privacy Policy page. Rendered inside the public layout. */
export const LegalPage: React.FC<LegalPageProps> = ({ kind }) => {
  const isTerms = kind === 'terms'
  const title = isTerms ? 'Terms & Conditions' : 'Privacy Policy'
  const sections = isTerms ? TERMS_SECTIONS : PRIVACY_SECTIONS

  useEffect(() => {
    const previous = document.title
    document.title = `${title} | Ruvessan`
    return () => {
      document.title = previous
    }
  }, [title])

  return (
    <article className="mx-auto max-w-3xl px-6 py-12 text-rv-ink">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rv-gold-text">{LEGAL_COMPANY}</p>
      <h1 className="rv-display mt-3 text-4xl sm:text-5xl">{title}</h1>
      <p className="mt-2 text-sm text-rv-ink-soft">
        Last updated {LEGAL_UPDATED} · Version {TERMS_VERSION}
      </p>

      {sections.map((section, index) => (
        <section key={section.heading} className="mt-8">
          <h2 className="rv-display text-2xl">
            {index + 1}. {section.heading}
          </h2>
          {section.body.map(paragraph => (
            <p key={paragraph} className="mt-3 leading-relaxed text-rv-ink-soft">
              {paragraph}
            </p>
          ))}
        </section>
      ))}

      <div className="mt-12 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
        <Link to={isTerms ? '/privacy' : '/terms'} className="text-rv-green hover:underline">
          {isTerms ? 'Read the Privacy Policy' : 'Read the Terms & Conditions'}
        </Link>
        <Link to="/login" className="text-rv-green hover:underline">
          Back to sign in
        </Link>
        <Link to="/register" className="text-rv-green hover:underline">
          Create an account
        </Link>
      </div>
    </article>
  )
}

export default LegalPage
