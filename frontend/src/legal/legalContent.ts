// Legal copy for the Terms & Conditions and Privacy Policy pages.
// Edit the constants below (contact email, dates) and the section text as your lawyer advises.
// Bump TERMS_VERSION here AND in backend/apps/accounts/serializers.py when the text changes materially.

export const TERMS_VERSION = '2026-12'
export const LEGAL_UPDATED = '19 December 2026'
export const LEGAL_COMPANY = 'Ruvesaan Agro & Animal Husbandry Private Limited'
export const LEGAL_CONTACT_EMAIL = 'support@example.com' // TODO: replace with your real contact email
export const TERMS_ACCEPTED_KEY = 'ruvessan_terms_accepted'

export interface LegalSection {
  heading: string
  body: string[]
}

export function hasAcceptedTerms(): boolean {
  try {
    return localStorage.getItem(TERMS_ACCEPTED_KEY) === TERMS_VERSION
  } catch {
    return false
  }
}

export function rememberTermsAccepted(): void {
  try {
    localStorage.setItem(TERMS_ACCEPTED_KEY, TERMS_VERSION)
  } catch {
    // Private mode or storage disabled: the checkbox will simply be shown again next time.
  }
}

export const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: 'About these terms',
    body: [
      `These Terms & Conditions ("Terms") govern your use of the Ruvessan website and app (the "Service"), operated by ${LEGAL_COMPANY} ("Ruvessan", "we", "us").`,
      'By creating an account or signing in you agree to these Terms and to our Privacy Policy. If you do not agree, please do not use the Service.',
    ],
  },
  {
    heading: 'Who can use the Service',
    body: [
      'You must be at least 18 years old, or have the consent of a parent or legal guardian, to create an account.',
      'Staff accounts (Administrator, Recorder and staff Viewer) are created by the farm administrator. Public accounts (Viewer and Buyer) can be created by anyone who meets the age requirement.',
    ],
  },
  {
    heading: 'Account types and access',
    body: [
      'A public Viewer or Buyer account lets you sign in and manage your own account details. It does not include access to the farm\'s internal records, such as herd data, milk production, payments, expenses, analytics or reports.',
      'We may add, change or remove features of any account type at any time.',
    ],
  },
  {
    heading: 'Your account',
    body: [
      'Give accurate information when you register and keep it up to date.',
      'Keep your password private. You are responsible for activity on your account, so tell us straight away if you think someone else has used it.',
    ],
  },
  {
    heading: 'Acceptable use',
    body: [
      'Do not try to access data or areas of the Service that your account is not allowed to use, probe or test the Service for weaknesses, or interfere with its operation.',
      'Do not use automated tools to scrape the Service, bypass rate limits, impersonate another person, or use the Service for anything unlawful.',
    ],
  },
  {
    heading: 'Buyers, products and orders',
    body: [
      'Having a Buyer account does not by itself create a purchase or supply contract. Product availability, prices, quantities, delivery and payment terms are agreed separately with Ruvessan, for example in a written quotation or invoice.',
      'Dairy products are perishable. Any delivery and handling conditions we communicate to you form part of the arrangement for that order.',
    ],
  },
  {
    heading: 'Our content and intellectual property',
    body: [
      'The Ruvessan name, logo, design and software are owned by us or our licensors. You may not copy, modify or reuse them without our written permission, except as the law allows.',
    ],
  },
  {
    heading: 'Suspension and termination',
    body: [
      'We may suspend or close an account if these Terms are broken, if we suspect misuse or a security risk, or if the law requires it. You can ask us to close your account at any time using the contact details below.',
    ],
  },
  {
    heading: 'Disclaimers',
    body: [
      'We work to keep the Service available and accurate, but it is provided "as is". We do not promise that it will be uninterrupted or free of errors.',
    ],
  },
  {
    heading: 'Limitation of liability',
    body: [
      'To the extent the law permits, Ruvessan is not liable for indirect or consequential losses arising from your use of the Service. Nothing in these Terms limits liability that cannot be limited by law.',
    ],
  },
  {
    heading: 'Governing law',
    body: [
      'These Terms are governed by the laws of India. Disputes will be handled by the courts that have jurisdiction over our registered office.',
    ],
  },
  {
    heading: 'Changes to these terms',
    body: [
      `We may update these Terms. The version and date are shown at the top of this page (current version ${TERMS_VERSION}). If a change is material we will ask you to accept the new version. Continuing to use the Service after a change means you accept it.`,
    ],
  },
  {
    heading: 'Contact',
    body: [`Questions about these Terms? Email us at ${LEGAL_CONTACT_EMAIL}.`],
  },
]

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: 'Who we are',
    body: [
      `This Privacy Policy explains how ${LEGAL_COMPANY} ("Ruvessan", "we", "us") collects and uses personal data when you use the Ruvessan website and app.`,
    ],
  },
  {
    heading: 'What we collect',
    body: [
      'Details you give us when you register: first name, last name, username, email address, password and the account type you choose (Viewer or Buyer).',
      'A record of your consent: the time you accepted the Terms & Conditions and Privacy Policy, and which version you accepted.',
      'Technical and security data: IP address, browser and device information, and sign-in attempts, which we use to keep accounts safe.',
      'Staff accounts also work with farm business records (such as milk, herd and payment records). Those are business data entered by staff and are handled under the farm\'s own policies.',
    ],
  },
  {
    heading: 'How we use it',
    body: [
      'To create and run your account and let you sign in.',
      'To protect the Service, for example by limiting repeated sign-in attempts and detecting misuse.',
      'To send you messages about your account or the Service, and to meet our legal obligations.',
    ],
  },
  {
    heading: 'Why we may do this',
    body: [
      'We process your personal data with your consent, which you give when you register, and where needed to provide the Service securely or to comply with the law, in line with India\'s Digital Personal Data Protection Act, 2023. You can withdraw consent at any time (see "Your rights").',
    ],
  },
  {
    heading: 'Sharing',
    body: [
      'We do not sell your personal data.',
      'We share it only with infrastructure providers that host and run the Service on our behalf, and with authorities when the law requires us to.',
    ],
  },
  {
    heading: 'Passwords and security',
    body: [
      'Passwords are stored in a scrambled (hashed) form, never in plain text. We use rate limits and lockouts against guessing attacks.',
      'No online service is perfectly secure, so please choose a strong, unique password.',
    ],
  },
  {
    heading: 'Cookies and browser storage',
    body: [
      'The app stores your sign-in session and a few preferences (such as light or dark theme and that you accepted these terms) in your browser\'s local storage so you stay signed in.',
      'We do not currently use advertising trackers.',
    ],
  },
  {
    heading: 'How long we keep it',
    body: [
      'We keep account data while your account is active. After you ask us to close it, we delete or anonymise your personal data unless we must keep some of it for legal or security reasons.',
    ],
  },
  {
    heading: 'Your rights',
    body: [
      'You can ask to see the personal data we hold about you, correct it, have it erased, or withdraw your consent. You can also raise a complaint or grievance with us.',
      `To do any of these, email ${LEGAL_CONTACT_EMAIL}. If you are not satisfied with our response, you may approach the Data Protection Board of India where applicable.`,
    ],
  },
  {
    heading: 'Children',
    body: [
      'The Service is not meant for people under 18 acting alone. If you believe a child has registered without a parent\'s or guardian\'s consent, tell us and we will remove the account.',
    ],
  },
  {
    heading: 'Changes to this policy',
    body: [
      'We may update this policy. The date and version are shown at the top of this page. If a change is material we will ask you to review and accept it.',
    ],
  },
  {
    heading: 'Contact and grievances',
    body: [`Privacy questions or complaints: ${LEGAL_CONTACT_EMAIL}.`],
  },
]
