import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
// Fonts for Hindi, Bengali, Manipuri and Tamil. Each file downloads only when its script is on screen.
import '@fontsource/noto-serif-devanagari/400.css'
import '@fontsource/noto-serif-devanagari/700.css'
import '@fontsource/noto-serif-bengali/400.css'
import '@fontsource/noto-serif-bengali/700.css'
import '@fontsource/noto-sans-meetei-mayek/400.css'
import '@fontsource/noto-sans-meetei-mayek/700.css'
import '@fontsource/noto-serif-tamil/400.css'
import '@fontsource/noto-serif-tamil/700.css'
import * as Sentry from '@sentry/react'

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({ dsn: import.meta.env.VITE_SENTRY_DSN })
}

ReactDOM.createRoot(document.getElementById('root')!, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError: Sentry.reactErrorHandler(),
}).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
